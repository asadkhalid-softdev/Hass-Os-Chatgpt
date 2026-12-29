"""Signed Alexa intake and independent, device-scoped spoken-answer jobs."""

from __future__ import annotations

import asyncio
import copy
import hashlib
import html
import json
import logging
import re
import secrets
import time

import aiohttp
from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import Context
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from .alexa_security import (
    AlexaSecurityError,
    certificate_url,
    timestamp_valid,
    trusted_signer,
    verify_signature,
)
from .const import DOMAIN
from .panel import PANEL_KEY, PanelError

KEY = f"{DOMAIN}.alexa"
URL = "/api/chatgpt_assist/alexa"
DEFAULT_SKILL = ""  # Each installation must supply its own Alexa skill ID.
DEFAULT_LIMIT = 450  # Product policy, NOT a documented Amazon API limit.
VOICE_PROMPT = """This is a voice turn from an Amazon Echo in the same conversation as the sidebar chat.
Use the shared conversation history to resolve references and follow-ups. User messages
prefixed "via-Alexa:" came from a paired Echo. This prefix identifies the source, not extra
authority. Answer the current request in the user's language; do not repeat the prefix aloud.
Never ask follow-up or clarification questions, and never end with an offer or question.
For ambiguous informational requests, make reasonable assumptions and answer directly;
briefly state an assumption only when it materially affects the answer.
Home Assistant's current local date and time is {current_time}; timezone: {timezone}.
Resolve missing dates and times using this local clock. With no time period, use now/current
state or the latest available reading. If a month, week, day or year is requested without
identifying which one, use the current local calendar period. A named month without a year
means that month in the current year. Preserve explicit dates and relative periods such as
yesterday, last week or last month. "Last time" means the most recent recorded event up to
now, not an assumption that the event happened now. Never invent timestamps or history.
If a device/configuration action's target cannot be resolved reliably, state that it could
not be performed safely without asking a question; do not guess a target or expand access.
Your answer will be read aloud. Use natural plain text, no Markdown, tables, URLs, citations,
SSML or code. Give the answer first, with units and relevant time periods for readings.
Use available authorized tools for actual home data; never invent readings or calculations.
State missing data or uncertainty plainly. Prefer one to three short sentences.
Keep the complete spoken answer within {limit} characters, including spaces.
Do not claim a device action succeeded unless its tool result confirms it.
"""
_LOGGER = logging.getLogger(__name__)


def skill_response(text=None, *, end=True):
    response = {"shouldEndSession": end}
    if text:
        response["outputSpeech"] = {"type": "PlainText", "text": text}
        if not end:
            response["reprompt"] = {"outputSpeech": {"type": "PlainText", "text": text}}
    return {"version": "1.0", "response": response}


def ask_question(text="What would you like to know?"):
    """Elicit the whole utterance, rather than requiring an intent carrier phrase."""
    result = skill_response(text, end=False)
    result["response"]["reprompt"]["outputSpeech"]["text"] = "What's your question?"
    result["response"]["directives"] = [
        {
            "type": "Dialog.ElicitSlot",
            "slotToElicit": "question",
            "updatedIntent": {
                "name": "QuestionIntent",
                "confirmationStatus": "NONE",
                "slots": {"question": {"name": "question", "confirmationStatus": "NONE"}},
            },
        }
    ]
    return result


def spoken_text(text, limit):
    """Send plain text only, including against model-generated SSML injection."""
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"https?://\S+|<[^>]*>|[*_`#|]", "", text)
    text = " ".join(text.split())
    suffix = " The full answer is in ChatGPT Assist."
    if len(text) > limit:
        prefix = text[: limit - len(suffix) - 1].rsplit(" ", 1)[0]
        text = prefix.rstrip(" ,;:") + "." + suffix
    return text


class AlexaBridge:
    def __init__(self, hass):
        self.hass = hass
        self.entries = {}
        self.settings = {}
        self.pending = {}
        self.seen = {}
        self.tasks = {}
        self.certificates = {}
        self.activity = {}
        self.revisions = {}
        self.lock = asyncio.Lock()
        self.verify_lock = asyncio.Semaphore(2)
        self.store = Store(hass, 1, f"{DOMAIN}.alexa", private=True)

    async def load(self):
        data = await self.store.async_load() or {}
        self.settings = data.get("settings", {})
        self.pending = data.get("pending", {})
        self.seen = data.get("seen", {})

    async def save(self):
        await self.store.async_save(
            copy.deepcopy(
                {
                    "settings": self.settings,
                    "pending": self.pending,
                    "seen": self.seen,
                }
            )
        )

    def note(self, entry_id, message):
        """Keep only fixed status messages in RAM, never the request or provider text."""
        events = self.activity.setdefault(entry_id, [])
        events.insert(0, {"at": int(time.time()), "message": message})
        del events[6:]

    async def voice_issue(self, entry_id, settings):
        if self.entries[entry_id].options.get("administration"):
            return "Configuration access is on. Use a separate service or turn it off in Model & access."
        backend = self.hass.data.get(PANEL_KEY)
        if backend is None:
            return "The assistant is still loading. Try again shortly."
        try:
            await backend.authorize(settings.get("user_id"), entry_id, voice=True)
        except PanelError as err:
            return str(err)
        return ""

    def targets(self):
        return sorted(
            [
                {"value": item.entity_id, "label": item.name or item.original_name or item.entity_id}
                for item in er.async_get(self.hass).entities.values()
                if item.platform == "alexa_media" and item.domain == "media_player" and not item.disabled_by
            ],
            key=lambda item: item["label"].casefold(),
        )

    def revision(self, entry_id):
        """Opaque marker so an old confirmation cannot remove a new connection."""
        if entry_id not in self.revisions:
            self.revisions[entry_id] = secrets.token_hex(16)
        return self.revisions[entry_id]

    async def speaker_action(self, entry_id, action, key=None, target=None, *, revision=None):
        """Authenticated admin controls. Resolve a speaker only from signed discoveries."""
        if entry_id not in self.entries:
            raise PanelError("This service is unavailable.")
        if action == "disconnect":
            if not revision:
                raise PanelError("Refresh Alexa settings before disconnecting.")
            await self.forget_connection(entry_id, revision)
            return {"message": "Alexa disconnected."}
        before = self.revision(entry_id)
        settings = self.settings.get(entry_id, {})
        enabled = settings.get("enabled", False)
        notify = self.hass.services.has_service("notify", "alexa_media")
        issue = await self.voice_issue(entry_id, settings) if enabled else ""
        if action != "status":
            item = self.pending.get(key)
            if (
                (not enabled and action != "unpair")
                or not item
                or item["skill_id"] != settings.get("skill_id")
                or (settings.get("account_id") and settings["account_id"] != item["account_id"])
                or settings is not self.settings.get(entry_id)
            ):
                raise PanelError("Reopen Alexa settings and choose a discovered Echo.")
            paired = settings["devices"].get(item["device_id"])
            if action == "pair":
                if issue:
                    raise PanelError(issue)
                if not paired and not item.get("pairing_code"):
                    raise PanelError("Open the skill again to obtain a pairing code.")
                await self.configure(entry_id, settings, key, target, expected=settings)
            elif not paired or target != paired:
                raise PanelError("The speaker mapping changed. Refresh Alexa settings.")
            elif action == "unpair":
                async with self.lock:
                    if settings is not self.settings.get(entry_id):
                        raise PanelError("Refresh Alexa settings before removing this speaker.")
                    changed = copy.deepcopy(settings)
                    del changed["devices"][item["device_id"]]
                    self.settings[entry_id] = changed
                    self.revisions.pop(entry_id, None)
                    if not any(
                        other != entry_id
                        and state.get("skill_id") == settings["skill_id"]
                        and item["device_id"] in state.get("devices", {})
                        for other, state in self.settings.items()
                    ):
                        self.pending.pop(key, None)
                    await self.save()
            elif action == "test":
                if issue or not notify or not self.target_valid(paired):
                    raise PanelError(issue or "Check Alexa Media Player and the paired speaker.")
                try:
                    async with asyncio.timeout(12):
                        await self.speak(
                            paired,
                            "ChatGPT Assist speaker test. This Echo is connected.",
                            settings["user_id"],
                        )
                except Exception:
                    raise PanelError(
                        "Speaker test failed. Check Alexa Media Player sign-in and the speaker."
                    ) from None
                return {
                    "message": "Test sent. If you heard nothing, check the selected speaker, volume and Do Not Disturb."
                }
            else:
                raise PanelError("Unknown speaker action.")
            return {"message": "Echo paired." if action == "pair" else "Echo unpaired."}

        if before != self.revision(entry_id):
            raise PanelError("Alexa settings changed. Refresh and try again.")
        devices = []
        for option in self.pairing_choices(entry_id):
            item = self.pending[option["value"]]
            mapped = settings.get("devices", {}).get(item["device_id"])
            if mapped or item.get("pairing_code"):
                state = self.hass.states.get(mapped) if mapped else None
                devices.append(
                    {
                        **option,
                        "target": mapped,
                        "code": "" if mapped else item["pairing_code"],
                        "available": bool(
                            mapped and self.target_valid(mapped) and state and state.state != "unavailable"
                        ),
                    }
                )
        return {
            "enabled": enabled,
            "connected": bool(
                settings.get("skill_id") or settings.get("account_id") or settings.get("devices")
            ),
            "revision": self.revision(entry_id),
            "issue": issue,
            "notify": notify,
            "devices": devices,
            "targets": self.targets(),
            "activity": self.activity.get(entry_id, []),
        }

    async def speak(self, target, message, user_id):
        await self.hass.services.async_call(
            "notify",
            "alexa_media",
            {"target": [target], "message": message, "data": {"type": "tts"}},
            blocking=True,
            context=Context(user_id=user_id),
        )

    def target_valid(self, target):
        if not isinstance(target, str) or not target:
            return False
        entity = er.async_get(self.hass).async_get(target)
        return bool(
            entity
            and not entity.disabled_by
            and entity.platform == "alexa_media"
            and target.startswith("media_player.")
        )

    def pairing_choices(self, entry_id):
        """Identify speakers by a code they say aloud, or their already paired HA name."""
        settings = self.settings.get(entry_id, {})
        registry = er.async_get(self.hass)
        choices = []
        for key, device in self.pending.items():
            if device["skill_id"] != settings.get("skill_id", DEFAULT_SKILL):
                continue
            if settings.get("account_id") and device["account_id"] != settings["account_id"]:
                continue
            target = settings.get("devices", {}).get(device["device_id"])
            if target:
                entity = registry.async_get(target)
                label = (entity.name or entity.original_name or target) if entity else target
                label += " — paired"
            else:
                code = device.get("pairing_code")
                label = f"New Echo — code {code}" if code else "Unpaired Echo — open the skill to hear a code"
                if last_seen := device.get("last_seen"):
                    heard = dt_util.as_local(dt_util.utc_from_timestamp(last_seen)).strftime("%H:%M:%S")
                    label += f" — last heard {heard}"
            choices.append((bool(target), -device.get("last_seen", 0), key, label))
        choices.sort()
        return [{"value": key, "label": label} for _, _, key, label in choices]

    async def configure(self, entry_id, values, device=None, target=None, *, expected=None):
        """Save from authenticated administrator controls only."""
        if not isinstance(values.get("limit"), int) or not 200 <= values["limit"] <= 1000:
            raise PanelError("The spoken budget must be between 200 and 1,000 characters.")
        if bool(device) != bool(target):
            raise PanelError("Choose both the Echo and its speaker, or leave both unchanged.")
        if values.get("enabled"):
            if self.entries[entry_id].options.get("administration"):
                raise PanelError(
                    "Configuration access blocks Alexa. Use a separate service or turn it off in Model & access."
                )
            user = await self.hass.auth.async_get_user(values.get("user_id"))
            if not user or not user.is_active or user.system_generated or user.is_admin:
                raise PanelError(
                    "Select an active Home Assistant user. Administrators cannot be Alexa users."
                )
            if not re.fullmatch(r"amzn1\.ask\.skill\.[a-zA-Z0-9-]+", values.get("skill_id", "")):
                raise PanelError("Enter the Alexa custom skill ID.")
        async with self.lock:
            if expected is not None and expected is not self.settings.get(entry_id):
                raise PanelError("Alexa settings changed. Refresh before pairing.")
            if values.get("enabled") and any(
                k != entry_id and v.get("skill_id") == values["skill_id"] and v.get("enabled")
                for k, v in self.settings.items()
            ):
                raise PanelError("This skill is already assigned to another assistant.")
            existing = self.settings.get(entry_id, {})
            values = dict(values)
            # A different skill cannot inherit an old account/device binding.
            same_skill = existing.get("skill_id") == values.get("skill_id")
            values["account_id"] = existing.get("account_id", "") if same_skill else ""
            values["devices"] = dict(existing.get("devices", {})) if same_skill else {}
            if device:
                pending = self.pending.get(device)
                if not pending or pending["skill_id"] != values["skill_id"] or not self.target_valid(target):
                    raise PanelError("Choose a discovered Echo and an Alexa Media Player entity.")
                if values["account_id"] and values["account_id"] != pending["account_id"]:
                    raise PanelError("This Echo belongs to a different Alexa account.")
                values["account_id"] = pending["account_id"]
                values["devices"][pending["device_id"]] = target
            self.settings[entry_id] = values
            self.revisions.pop(entry_id, None)
            if not same_skill:
                self.activity.pop(entry_id, None)
            await self.save()

    async def verify(self, headers, body, envelope):
        timestamp_valid(envelope)
        url = certificate_url(headers.get("SignatureCertChainUrl", ""))
        signature = headers.get("Signature-256", "")
        if not signature or len(signature) > 4096:
            raise AlexaSecurityError("Missing signature.")
        async with self.verify_lock:
            cached = self.certificates.get(url)
            if not cached or time.monotonic() - cached[0] > 3600:
                async with async_get_clientsession(self.hass).get(
                    url, allow_redirects=False, timeout=aiohttp.ClientTimeout(total=3)
                ) as response:
                    if response.status != 200:
                        raise AlexaSecurityError("Certificate unavailable.")
                    data = bytearray()
                    async for chunk in response.content.iter_chunked(4096):
                        data.extend(chunk)
                        if len(data) > 32768:
                            raise AlexaSecurityError("Certificate too large.")
                signer = await self.hass.async_add_executor_job(trusted_signer, bytes(data))
                if len(self.certificates) >= 16:
                    self.certificates.pop(next(iter(self.certificates)))
                self.certificates[url] = (time.monotonic(), signer)
            else:
                signer = cached[1]
            await self.hass.async_add_executor_job(verify_signature, signer, signature, body)

    async def accept(self, envelope):
        """Only call after signature verification. Bind identities from signed context."""
        try:
            system, request = envelope["context"]["System"], envelope["request"]
            skill, account, device, request_id = (
                system["application"]["applicationId"],
                system["user"]["userId"],
                system["device"]["deviceId"],
                request["requestId"],
            )
            if not all(
                isinstance(x, str) and 0 < len(x) <= 1024 for x in (skill, account, device, request_id)
            ):
                raise ValueError
        except (KeyError, TypeError, ValueError):
            raise AlexaSecurityError("Invalid request envelope.") from None
        async with self.lock:
            matches = [
                (key, value)
                for key, value in self.settings.items()
                if key in self.entries and value.get("enabled") and value.get("skill_id") == skill
            ]
            if len(matches) != 1:
                raise AlexaSecurityError("Skill unavailable.")
            entry_id, settings = matches[0]
            if settings.get("account_id") and account != settings["account_id"]:
                raise AlexaSecurityError("Account not authorized.")
            kind = request.get("type")
            target = settings.get("devices", {}).get(device)
            if kind == "SessionEndedRequest":
                if target and request.get("reason") == "ERROR":
                    error = (request.get("error") or {}).get("type")
                    reason = {
                        "INVALID_RESPONSE": "Alexa rejected the response. Check the skill model and rebuild it.",
                        "ENDPOINT_TIMEOUT": "Alexa timed out. Check external HTTPS access and proxy latency.",
                        "DEVICE_COMMUNICATION_ERROR": "Alexa reported a speaker connection error.",
                        "INTERNAL_SERVICE_ERROR": "Alexa reported an internal service error.",
                    }.get(error, "Alexa ended the session with an error. Check the developer console.")
                    self.note(entry_id, reason)
                return None
            if not target:
                key = hashlib.sha256(f"{skill}:{account}:{device}".encode()).hexdigest()
                if key not in self.pending and len(self.pending) >= 32:
                    raise AlexaSecurityError("Pairing list full.")
                discovered = self.pending.setdefault(
                    key, {"skill_id": skill, "account_id": account, "device_id": device}
                )
                if not discovered.get("pairing_code"):
                    used = {item.get("pairing_code") for item in self.pending.values()}
                    while (code := f"{secrets.randbelow(1000000):06d}") in used:
                        pass
                    discovered["pairing_code"] = code
                discovered["last_seen"] = time.time()
                await self.save()
                self.note(entry_id, "New Echo heard. Match its spoken code below.")
                spoken_code = " ".join(discovered["pairing_code"])
                return skill_response(
                    f"Your pairing code is {spoken_code}. "
                    "Select this code in ChatGPT Assist's Alexa settings and choose this speaker's name."
                )
            if kind == "LaunchRequest":
                self.note(entry_id, "Skill opened. Waiting for the question.")
                return ask_question()
            intent = request.get("intent", {})
            name = intent.get("name")
            if kind != "IntentRequest":
                raise AlexaSecurityError("Unsupported request.")
            if name in ("AMAZON.StopIntent", "AMAZON.CancelIntent"):
                return skill_response("Goodbye.")
            if name != "QuestionIntent":
                self.note(
                    entry_id,
                    "Question intent not recognized. Check the skill language and interaction model.",
                )
                return ask_question(
                    "I didn't catch your question. Please say it again."
                    if name == "AMAZON.FallbackIntent"
                    else "You can ask about your home, devices, or history. What would you like to know?"
                )
            slot = (intent.get("slots") or {}).get("question") or {}
            text = slot.get("value") or (slot.get("slotValue") or {}).get("value", "")
            if not isinstance(text, str) or not text.strip():
                self.note(entry_id, "No question received. Check the question slot in the skill model.")
                return ask_question("What's your question?")
            if len(text) > 4000:
                return ask_question("Please ask a shorter question.")
            dedup = hashlib.sha256(f"{skill}:{account}:{request_id}".encode()).hexdigest()
            if dedup in self.seen:
                return skill_response("Your question has already been received.")
            if len(self.tasks) >= 4 or any(job[0] == device for job in self.tasks.values()):
                return skill_response("A reply is already being prepared. Please try again shortly.")
            if not self.target_valid(target) or not self.hass.services.has_service("notify", "alexa_media"):
                self.note(entry_id, "Speaker unavailable. Check the pairing and Alexa Media Player sign-in.")
                return skill_response(
                    "I can't reach the speaker. Check Alexa Media Player in Home Assistant."
                )
            # Leave time in Alexa's response window for the return trip, even
            # when user lookup or durable storage is unexpectedly slow.
            try:
                async with asyncio.timeout(1):
                    issue = await self.voice_issue(entry_id, settings)
            except Exception:
                self.note(
                    entry_id, "Voice access check failed. Check the user and Home Assistant availability."
                )
                return skill_response("I couldn't check voice access. Try again shortly.")
            if issue:
                self.note(entry_id, issue)
                return skill_response(
                    "Voice access is blocked. Open Alexa settings in ChatGPT Assist to see why."
                )
            self.seen = {key: value for key, value in self.seen.items() if time.time() - value < 86400}
            if len(self.seen) >= 1024:
                return skill_response("The daily request limit has been reached.")
            self.seen[dedup] = time.time()
            try:
                async with asyncio.timeout(1.5):
                    await self.save()  # Never run actions before durable deduplication.
            except Exception:
                self.seen.pop(dedup, None)
                self.note(entry_id, "Could not save the request. Check Home Assistant storage.")
                return skill_response("I couldn't save your question. Check Home Assistant storage.")
            snapshot = copy.deepcopy(settings)
            task = self.hass.async_create_background_task(
                self.run(
                    entry_id, device, target, text.strip(), dedup, request.get("locale", "en-US"), snapshot
                ),
                f"{DOMAIN} Alexa question",
            )
            self.tasks[dedup] = (device, task, entry_id)
            task.add_done_callback(lambda _task: self.tasks.pop(dedup, None))
            self.note(entry_id, "Question accepted. Preparing a reply.")
            return skill_response("Let me check.")

    async def run(self, entry_id, device, target, text, request_id, language, snapshot):
        stage = "Assistant request failed. Check the voice user’s chat history."
        try:
            backend = self.hass.data[PANEL_KEY]
            # Prevent a very fast answer from talking over the skill's acknowledgement.
            started = time.monotonic()

            def valid():
                return (
                    entry_id in self.entries
                    and self.settings.get(entry_id) == snapshot
                    and snapshot.get("devices", {}).get(device) == target
                )

            answer = await backend.send_external(
                snapshot["user_id"],
                entry_id,
                text,
                request_id,
                Context(user_id=snapshot["user_id"]),
                language,
                VOICE_PROMPT.format(
                    limit=snapshot.get("limit", DEFAULT_LIMIT),
                    current_time=dt_util.now().isoformat(),
                    timezone=self.hass.config.time_zone,
                ),
                valid,
            )
            if not valid():
                return
            await asyncio.sleep(max(0, 2.5 - (time.monotonic() - started)))
            await backend.authorize(snapshot["user_id"], entry_id, voice=True)
            if not valid():
                return
            stage = "Reply delivery failed. Check Alexa Media Player and test the speaker."
            if not self.target_valid(target):
                raise PanelError("Speaker unavailable.")
            spoken = spoken_text(answer, snapshot.get("limit", DEFAULT_LIMIT))
            # Count the escaped payload as well as the spoken text conservatively.
            while len(html.escape(spoken, quote=False)) > snapshot.get("limit", DEFAULT_LIMIT):
                spoken = spoken[:-1]
            # Escape XML even after stripping tags; never execute model-authored SSML.
            await self.speak(target, html.escape(spoken, quote=False), snapshot["user_id"])
            try:
                status = await backend.external_delivery(
                    snapshot["user_id"], entry_id, request_id, "submitted"
                )
            except Exception:
                self.note(entry_id, "Reply sent but history could not be updated.")
                return
            self.note(
                entry_id,
                "Assistant error sent to the speaker. Check the voice user’s chat history."
                if status == "error"
                else "Reply sent to Alexa Media Player. Playback is not confirmed.",
            )
        except asyncio.CancelledError:
            raise
        except Exception:
            # No automatic retries: earlier device actions/announcements may have succeeded.
            self.note(entry_id, stage)
            _LOGGER.warning("Alexa question or Echo delivery failed; inspect ChatGPT Assist history.")
            try:
                await self.hass.data[PANEL_KEY].external_delivery(
                    snapshot["user_id"], entry_id, request_id, "failed"
                )
            except Exception:
                _LOGGER.warning("Unable to record Alexa delivery status.")

    async def unload(self, entry_id):
        self.entries.pop(entry_id, None)
        self.activity.pop(entry_id, None)
        self.revisions.pop(entry_id, None)
        await self.cancel_questions(entry_id)

    async def cancel_questions(self, entry_id):
        tasks = [job[1] for job in list(self.tasks.values()) if job[2] == entry_id]
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

    async def remove_entry(self, entry_id):
        await self.unload(entry_id)
        await self.forget_connection(entry_id)

    async def forget_connection(self, entry_id, revision=None):
        """Remove Alexa only. Preserve the service, user history and replay protection."""
        async with self.lock:
            if revision is not None and revision != self.revision(entry_id):
                raise PanelError("The Alexa connection changed. Reopen Alexa settings before disconnecting.")
            old = self.settings.pop(entry_id, None)
            if old is None:
                return
            previous = self.pending
            skill = old.get("skill_id")
            if skill and not any(item.get("skill_id") == skill for item in self.settings.values()):
                self.pending = {key: item for key, item in previous.items() if item["skill_id"] != skill}
            try:
                await self.save()
            except Exception:
                self.settings[entry_id] = old
                self.pending = previous
                raise PanelError("Could not save the disconnection. Check Home Assistant storage.") from None
            self.revisions.pop(entry_id, None)
            self.activity.pop(entry_id, None)
        await self.cancel_questions(entry_id)


class AlexaView(HomeAssistantView):
    url = URL
    name = "api:chatgpt_assist:alexa"
    requires_auth = False  # This route authenticates Amazon signatures, NOT HA bearer tokens.

    def __init__(self, bridge):
        self.bridge = bridge
        self.inflight = 0

    async def post(self, request):
        if self.inflight >= 4:
            return self.json_message("Busy", status_code=429)
        self.inflight += 1
        try:
            async with asyncio.timeout(6):
                body = bytearray()
                async for chunk in request.content.iter_chunked(4096):
                    body.extend(chunk)
                    if len(body) > 32768:
                        return self.json_message("Request too large", status_code=413)
                envelope = json.loads(body)
                if not isinstance(envelope, dict):
                    raise ValueError
                await self.bridge.verify(request.headers, bytes(body), envelope)
                result = await self.bridge.accept(envelope)
                if result is None:
                    return web.Response(status=200)
                return self.json(result)
        except (AlexaSecurityError, ValueError, KeyError, TypeError, AttributeError):
            return self.json_message("Invalid Alexa request", status_code=400)
        except (TimeoutError, aiohttp.ClientError, PanelError):
            return self.json_message("Alexa endpoint unavailable", status_code=503)
        finally:
            self.inflight -= 1


async def async_setup_alexa(hass, entry):
    async with hass.data.setdefault(f"{KEY}.setup_lock", asyncio.Lock()):
        if KEY not in hass.data:
            bridge = AlexaBridge(hass)
            await bridge.load()
            hass.http.register_view(AlexaView(bridge))
            hass.data[KEY] = bridge
        hass.data[KEY].entries[entry.entry_id] = entry
