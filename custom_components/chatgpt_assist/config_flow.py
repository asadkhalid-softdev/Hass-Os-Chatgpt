"""User setup, account reauthentication, and least-privilege options."""

from __future__ import annotations

import json
import re
import secrets
import time
from uuid import uuid4

from homeassistant.config_entries import ConfigFlow, OptionsFlow
from homeassistant.core import callback
from homeassistant.data_entry_flow import section
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.http import current_request
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.selector import (
    BooleanSelector,
    SelectSelector,
    SelectSelectorConfig,
    SelectSelectorMode,
    TextSelector,
    TextSelectorConfig,
    TextSelectorType,
)
from homeassistant.helpers.storage import Store

from . import codex, openrouter
from .administration import AdministrationError, scopes
from .api import ModelError, available_models
from .auth import AuthError, ConnectionError, exchange, new_attempt, validate_import
from .compat import schema as vol
from .const import DOMAIN, REASONING_EFFORTS, STANDARD_REASONING_EFFORTS, reasoning_efforts
from .history import choices as history_choices

SETTINGS_SECTIONS = {
    "automations": {
        "automation_ids",
        "automation_apply",
        "select_all_automations",
        "select_none_automations",
        "new_automation_ids",
    },
    "dashboards": {"dashboard_paths", "select_all_dashboards", "select_none_dashboards"},
    "sensors": {"history_entity_ids", "select_all_history", "select_none_history"},
}


def _group_settings(values):
    """Group only the form fields; persisted options remain flat for compatibility."""
    grouped = dict(values)
    for name, fields in SETTINGS_SECTIONS.items():
        grouped[name] = {field: grouped.pop(field) for field in fields if field in grouped}
    return grouped


def _flatten_settings(values):
    """Unpack native sections before validating grants and one-shot bulk actions."""
    flat = dict(values)
    for name, fields in SETTINGS_SECTIONS.items():
        nested = flat.pop(name, {})
        flat.update({field: value for field, value in nested.items() if field in fields})
    return flat


def _sectioned_schema(flat_schema, opened):
    """Keep general settings visible and permission checklists collapsed initially."""
    fields = flat_schema.schema
    grouped_fields = set().union(*SETTINGS_SECTIONS.values())
    top = {key: value for key, value in fields.items() if key.schema not in grouped_fields}
    for name, members in SETTINGS_SECTIONS.items():
        top[vol.Required(name)] = section(
            vol.Schema({key: value for key, value in fields.items() if key.schema in members}),
            {"collapsed": name not in opened},
        )
    return vol.Schema(top)


CREDENTIAL_SCHEMA = vol.Schema(
    {vol.Required("credentials"): TextSelector(TextSelectorConfig(type=TextSelectorType.PASSWORD))}
)


def account_id(record):
    return record["client_id"] + ":" + record["subject"]


async def chatgpt_record(hass, raw, host_id=None):
    if len(raw) > 32000:
        raise ValueError
    parsed = json.loads(raw)
    if not isinstance(parsed, dict):
        raise ValueError
    record = await validate_import(async_get_clientsession(hass), parsed)
    return {**record, "ext_agent_host_id": host_id or await local_host_id(hass)}


def pairing_owner():
    request = current_request.get()
    user = request.get("hass_user") if request is not None else None
    token = request.get("hass_refresh_token_id") if request is not None else None
    if not user or not user.is_admin or not user.is_active or not token:
        return None
    return (user.id, token)


async def local_host_id(hass):
    store = Store(hass, 1, DOMAIN + ".host")
    host = await store.async_load()
    if not host:
        host = {"id": "urn:uuid:" + str(uuid4())}
        await store.async_save(host)
    return host["id"]


def effort_map(rows, provider):
    """Limit posted choices to known values and the selected model's capabilities."""
    result = {}
    for row in rows:
        model = row["value"]
        desktop = provider not in ("codex", "openrouter")
        allowed = reasoning_efforts(model) if desktop else REASONING_EFFORTS
        advertised = row.get("efforts", STANDARD_REASONING_EFFORTS if desktop else [])
        if not isinstance(advertised, (tuple, list)):
            advertised = []
        result[model] = [e for e in allowed if e == "default" or e in advertised]
    return result


def effort_selector(efforts):
    # HA validates the whole submitted form before calling the step. The union
    # permits changing both fields together. The step checks the specific pair.
    labels = {"default": "Model default", "xhigh": "Extra high", "max": "Maximum"}
    return SelectSelector(
        SelectSelectorConfig(
            options=[
                {"value": e, "label": labels.get(e, e.capitalize())}
                for e in REASONING_EFFORTS
                if any(e in values for values in efforts.values())
            ],
            mode=SelectSelectorMode.DROPDOWN,
        )
    )


def selectors(models):
    return [
        {"value": m["value"], "label": m["label"] + (" · Chat only" if not m.get("tools", True) else "")}
        for m in models
    ]


class ChatGPTFlow(ConfigFlow, domain=DOMAIN):
    """Import an independently verified local OAuth grant over the HA admin UI."""

    VERSION = 1

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            title = user_input["name"].strip()
            if 1 <= len(title) <= 64 and not title.startswith(("sk-", "{")):
                return self.async_create_entry(title=title, data={"provider": "pending"})
            errors["name"] = "invalid_name"
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({vol.Required("name", default="Home assistant"): str}),
            errors=errors,
        )

    async def async_step_reauth(self, entry_data):
        return await self.async_step_credentials()

    async def async_step_credentials(self, user_input=None):
        errors = {}
        if user_input is not None:
            try:
                entry = self._get_reauth_entry()
                record = await chatgpt_record(
                    self.hass, user_input["credentials"], entry.data["ext_agent_host_id"]
                )
                if entry.unique_id != account_id(record):
                    return self.async_abort(reason="wrong_account")
                return self.async_update_reload_and_abort(entry, data_updates=record)
            except (ValueError, AuthError):
                errors["base"] = "invalid_auth"
            except ConnectionError:
                errors["base"] = "cannot_connect"
        return self.async_show_form(step_id="credentials", data_schema=CREDENTIAL_SCHEMA, errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return ChatGPTOptionsFlow()


class ChatGPTOptionsFlow(OptionsFlow):
    """Review is protected by HA's authenticated administrator options endpoints."""

    async def async_step_init(self, user_input=None):
        entry = self.config_entry
        provider = getattr(entry, "data", {}).get("provider", "chatgpt")
        menu = [] if provider == "pending" else ["settings", "review", "alexa"]
        if provider in ("pending", "openrouter"):
            menu.append("connect")
        return self.async_show_menu(
            step_id="init",
            menu_options=menu,
            description_placeholders={"url": f"/chatgpt-assist/settings?entry={entry.entry_id}"},
        )

    async def async_step_connect(self, user_input=None):
        entry = self.config_entry
        current = entry.data.get("provider", "chatgpt")
        providers = ["chatgpt", "openrouter", "codex"] if current == "pending" else ["openrouter"]
        if current not in ("pending", "openrouter"):
            return self.async_abort(reason="wrong_provider")
        errors = {}
        if user_input is not None:
            provider = user_input["provider"]
            raw = user_input["credentials"].strip()
            session = async_get_clientsession(self.hass)
            try:
                if provider not in providers:
                    raise ValueError
                if provider == "codex":
                    if raw != "begin-device-login" or not (owner := pairing_owner()):
                        return self.async_abort(reason="pair_failed")
                    self.owner = owner
                    self.previous = current
                    self.device_session = secrets.token_hex(32)
                    self.deadline = time.monotonic() + 570
                    try:
                        self.device_code = await codex.start(self.device_session)
                    except codex.DeviceError as err:
                        return self.async_abort(reason="device_" + err.reason)
                    return await self.async_step_device()
                if provider == "chatgpt" and raw == "begin-local-pairing":
                    self.owner = pairing_owner()
                    if not self.owner:
                        return self.async_abort(reason="pair_failed")
                    self.previous = current
                    self.host_id = await local_host_id(self.hass)
                    self.deadline = time.monotonic() + 300
                    self.attempt = new_attempt(self.host_id, "http://127.0.0.1:14551/auth/callback")
                    return await self.async_step_pair()
                if provider == "openrouter":
                    self.models = await openrouter.models(session, raw, verify=True)
                    self.record = {"provider": "openrouter", "api_key": raw}
                else:
                    self.record = await chatgpt_record(self.hass, raw)
                    self.models = await available_models(session, self.record["access_token"])
            except (ValueError, AuthError, RecursionError):
                errors["base"] = "invalid_auth"
            except ConnectionError:
                errors["base"] = "cannot_connect"
            except ModelError:
                errors["base"] = "no_models"
            else:
                self.previous = current
                return await self.async_step_model()
        return self.async_show_form(
            step_id="connect",
            data_schema=vol.Schema(
                {
                    vol.Required("provider", default=providers[0]): SelectSelector(
                        SelectSelectorConfig(
                            options=[
                                {
                                    "value": v,
                                    "label": {
                                        "chatgpt": "ChatGPT",
                                        "openrouter": "OpenRouter",
                                        "codex": "ChatGPT via Codex (use Open settings)",
                                    }[v],
                                }
                                for v in providers
                            ]
                        )
                    ),
                    **CREDENTIAL_SCHEMA.schema,
                }
            ),
            errors=errors,
        )

    async def async_step_device(self, user_input=None):
        if not self.owner or self.owner != pairing_owner() or time.monotonic() >= self.deadline:
            return self.async_abort(reason="device_expired")
        if user_input is not None:
            action = user_input.get("action")
            if action not in ("poll", "cancel"):
                return self.async_abort(reason="pair_failed")
            try:
                if action == "cancel":
                    await codex.call(self.device_session, "delete")
                    return self.async_abort(reason="device_cancelled")
                reply = await codex.call(self.device_session, "poll")
                if not reply.get("waiting"):
                    self.models = codex.choices(reply)
                    self.record = {"provider": "codex", "device_session": self.device_session}
                    return await self.async_step_model()
            except codex.DeviceError as err:
                return self.async_abort(reason="device_" + err.reason)
        return self.async_show_form(
            step_id="device",
            data_schema=vol.Schema({vol.Required("action", default="poll"): vol.In(["poll", "cancel"])}),
            description_placeholders={"code": self.device_code},
        )

    async def async_step_pair(self, user_input=None):
        """Exchange only within the original administrator session. Never send tokens to the panel."""
        if user_input is None:
            return self.async_show_form(
                step_id="pair",
                data_schema=CREDENTIAL_SCHEMA,
                description_placeholders={"authorize": self.attempt["url"]},
            )
        attempt, self.attempt = self.attempt, None
        if not attempt or self.owner != pairing_owner() or time.monotonic() >= self.deadline:
            return self.async_abort(reason="pair_failed")
        try:
            raw = user_input["credentials"]
            if len(raw) > 8192:
                raise ValueError
            query = json.loads(raw)
            if (
                not isinstance(query, dict)
                or set(query) != {"state", "code", "client_id"}
                or not all(isinstance(v, str) and v.isascii() for v in query.values())
            ):
                raise ValueError
            session = async_get_clientsession(self.hass)
            record = await exchange(session, attempt, query, self.host_id)
            self.record = await validate_import(session, record)
            self.record["ext_agent_host_id"] = self.host_id
            self.models = await available_models(session, self.record["access_token"])
        except (ValueError, AuthError, ConnectionError, RecursionError):
            return self.async_abort(reason="pair_failed")
        except ModelError:
            return self.async_abort(reason="models_unavailable")
        return await self.async_step_model()

    async def async_step_model(self, user_input=None):
        if hasattr(self, "owner") and self.owner != pairing_owner():
            return self.async_abort(reason="pair_failed")
        entry = self.config_entry
        errors = {}
        choices = {m["value"]: m for m in self.models}
        efforts = effort_map(self.models, self.record.get("provider"))
        selected = entry.options.get("model")
        if selected not in choices:
            selected = next(iter(choices))
        effort = entry.options.get("reasoning_effort", "default")
        if user_input is not None:
            model = user_input["model"]
            if model not in choices:
                errors["base"] = "invalid_model"
            elif user_input.get("reasoning_effort", "default") not in efforts[model]:
                selected, effort = model, "default"
                errors["reasoning_effort"] = "unsupported_reasoning_effort"
            elif entry.data.get("provider", "chatgpt") != self.previous:
                return self.async_abort(reason="wrong_provider")
            else:
                uid = None
                options = {**entry.options, "model": model, "control": entry.options.get("control", False)}
                options["reasoning_effort"] = user_input.get("reasoning_effort", "default")
                if self.record.get("provider") == "codex":
                    if time.monotonic() >= self.deadline:
                        return self.async_abort(reason="device_expired")
                    try:
                        await codex.call(self.device_session, "commit")
                        if entry.data.get("provider") != self.previous:
                            await codex.call(self.device_session, "delete")
                            return self.async_abort(reason="wrong_provider")
                    except codex.DeviceError as err:
                        return self.async_abort(reason="device_" + err.reason)
                    options.update(model_tools=True, web_search=False)
                elif self.record.get("provider") == "openrouter":
                    options.update(model_tools=choices[model]["tools"], web_search=False)
                else:
                    uid = account_id(self.record)
                    if any(e.unique_id == uid for e in self.hass.config_entries.async_entries(DOMAIN)):
                        return self.async_abort(reason="already_configured")
                self.hass.config_entries.async_update_entry(
                    entry, data=self.record, unique_id=uid, options=options
                )
                self.record = None
                return self.async_abort(reason="connected")
        return self.async_show_form(
            step_id="model",
            description_placeholders={"efforts": json.dumps(efforts)},
            data_schema=vol.Schema(
                {
                    vol.Required(
                        "model",
                        default=selected,
                    ): SelectSelector(SelectSelectorConfig(options=selectors(self.models))),
                    vol.Required(
                        "reasoning_effort", default=effort if effort in efforts[selected] else "default"
                    ): effort_selector(efforts),
                }
            ),
            errors=errors,
        )

    async def async_step_alexa(self, user_input=None):
        """Voice bridge settings are separate from stable model/chat options."""
        from .alexa import DEFAULT_LIMIT, DEFAULT_SKILL, KEY, URL

        bridge = self.hass.data[KEY]
        entry_id = self.config_entry.entry_id
        settings = bridge.settings.get(entry_id, {})
        errors = {}
        failure = ""
        if user_input is not None:
            request = current_request.get()
            actor = request.get("hass_user") if request is not None else None
            if not actor or not actor.is_admin or not actor.is_active:
                return self.async_abort(reason="alexa_admin_required")
            try:
                values = {key: user_input[key] for key in ("enabled", "skill_id", "user_id", "limit")}
                values["skill_id"] = values["skill_id"].strip()
                await bridge.configure(entry_id, values, user_input.get("device"), user_input.get("target"))
                return self.async_abort(reason="alexa_saved")
            except (ValueError, HomeAssistantError) as err:
                errors["base"] = "alexa_invalid"
                failure = str(err)
        users = [
            {"value": user.id, "label": user.name or user.id}
            for user in await self.hass.auth.async_get_users()
            if user.is_active and not user.system_generated and not user.is_admin
        ]
        devices = bridge.pairing_choices(entry_id)
        targets = bridge.targets()
        try:
            external = get_url(
                self.hass, require_ssl=True, allow_internal=False, allow_ip=False, prefer_external=True
            )
        except NoURLAvailableError:
            external = ""
        if not any(item["value"] == settings.get("user_id") for item in users):
            users.insert(0, {"label": "Choose a non-administrator account", "value": ""})
        fields = {
            vol.Required("enabled", default=settings.get("enabled", False)): BooleanSelector(),
            vol.Required("skill_id", default=settings.get("skill_id", DEFAULT_SKILL)): str,
            vol.Required(
                "user_id", default=settings.get("user_id", users[0]["value"] if users else "")
            ): SelectSelector(SelectSelectorConfig(options=users)),
            vol.Required("limit", default=settings.get("limit", DEFAULT_LIMIT)): vol.All(
                vol.Coerce(int), vol.Range(min=200, max=1000)
            ),
        }
        if devices and targets:
            fields[vol.Optional("device")] = SelectSelector(SelectSelectorConfig(options=devices))
            fields[vol.Optional("target")] = SelectSelector(SelectSelectorConfig(options=targets))
        return self.async_show_form(
            step_id="alexa",
            data_schema=vol.Schema(fields),
            errors=errors,
            description_placeholders={
                "endpoint": URL,
                "external": external.rstrip("/") + URL if external else "",
                "blocked": "yes" if self.config_entry.options.get("administration") else "",
                "configured": "yes" if settings.get("enabled") else "",
                "failure": failure,
                "paired": str(len(settings.get("devices", {}))),
            },
        )

    async def async_step_review(self, user_input=None):
        manager = self.config_entry.runtime_data.administration
        if user_input is not None:
            self.proposal_id = user_input["proposal_id"]
            self.rollback = user_input.get("rollback", False)
            return await self.async_step_confirm()
        options = [
            {"value": key, "label": f"{r['kind']} {r['target']} ({r['status']}) · {key}"}
            for key, r in manager.records.items()
        ]
        if not options:
            return self.async_abort(reason="no_proposals")
        return self.async_show_form(
            step_id="review",
            data_schema=vol.Schema(
                {
                    vol.Required("proposal_id"): SelectSelector(SelectSelectorConfig(options=options)),
                    vol.Required("rollback", default=False): BooleanSelector(),
                }
            ),
        )

    async def async_step_confirm(self, user_input=None):
        manager = self.config_entry.runtime_data.administration
        errors = {}
        if user_input is not None and user_input.get("approve"):
            try:
                request = current_request.get()
                reviewer = request.get("hass_user") if request is not None else None
                if not reviewer or not reviewer.is_admin:
                    raise AdministrationError(
                        "Approval requires the authenticated administrator settings UI."
                    )
                await manager.apply_from_options(
                    self.proposal_id, reviewer_id=reviewer.id, rollback=self.rollback
                )
            except AdministrationError as err:
                errors["base"] = "administration_failed"
                self.failure = str(err)
            except Exception:
                errors["base"] = "administration_failed"
                self.failure = "Validation or storage failed. Check the configuration before retrying."
            else:
                return self.async_abort(
                    reason="configuration_restored" if self.rollback else "configuration_applied"
                )
        try:
            preview = manager.review(self.proposal_id, rollback=self.rollback)
        except AdministrationError:
            return self.async_abort(reason="no_proposals")
        return self.async_show_form(
            step_id="confirm",
            data_schema=vol.Schema(
                {
                    vol.Required("approve", default=False): BooleanSelector(),
                }
            ),
            errors=errors,
            description_placeholders={
                "preview": preview,
                "operation": "Restore saved backup" if self.rollback else "Apply proposed configuration",
                "failure": getattr(self, "failure", ""),
            },
        )

    async def async_step_settings(self, user_input=None):
        errors = {}
        provider = getattr(self.config_entry, "data", {}).get("provider")
        router = provider in ("openrouter", "codex")
        selected_model = self.config_entry.options["model"]
        choices, notice = await self.config_entry.runtime_data.administration.choices()
        choices["history"] = history_choices(self.hass, self.config_entry.options)
        bulk_fields = {
            "automation_ids": ("select_all_automations", "select_none_automations", "automation"),
            "dashboard_paths": ("select_all_dashboards", "select_none_dashboards", "dashboard"),
            "history_entity_ids": ("select_all_history", "select_none_history", "history"),
        }
        bulk_requested = False
        opened = set()
        if user_input is not None:
            user_input = _flatten_settings(user_input)
            selected_model = user_input.get("model", selected_model)
            if user_input.get("reasoning_effort", "default") not in REASONING_EFFORTS:
                errors["reasoning_effort"] = "invalid_reasoning_effort"
            elif user_input.get("reasoning_effort", "default") not in getattr(self, "model_efforts", {}).get(
                selected_model, ("default",)
            ):
                errors["reasoning_effort"] = "unsupported_reasoning_effort"
            for field, (select_all, select_none, kind) in bulk_fields.items():
                if user_input.get(select_all) and user_input.get(select_none):
                    errors[select_none] = "conflicting_bulk_selection"
                elif user_input.get(select_all) or user_input.get(select_none):
                    bulk_requested = True
                    opened.update(name for name, fields in SETTINGS_SECTIONS.items() if field in fields)
                    user_input[field] = (
                        sorted(item["value"] for item in choices[kind]) if user_input.get(select_all) else []
                    )
                    if kind == "automation" and user_input.get(select_none):
                        user_input["new_automation_ids"] = ""
            if not errors:
                for select_all, select_none, _ in bulk_fields.values():
                    user_input.pop(select_all, None)
                    user_input.pop(select_none, None)
            reserved = [
                value.strip()
                for value in user_input.get("new_automation_ids", "").split(",")
                if value.strip()
            ]
            if any(not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", value) for value in reserved):
                errors["new_automation_ids"] = "invalid_automation_id"
            elif not errors and not bulk_requested:
                options = dict(user_input)
                options.pop("new_automation_ids", None)
                options["automation_ids"] = sorted(scopes(options, "automation") | set(reserved))
                options["dashboard_paths"] = sorted(scopes(options, "dashboard"))
                options["history_entity_ids"] = sorted(set(options.get("history_entity_ids", [])))
                if router:
                    if selected_model not in getattr(self, "router_models", {}):
                        return self.async_abort(reason="invalid_model")
                    options.update(
                        model_tools=self.router_models[selected_model],
                        web_search=False,
                        reasoning_effort=user_input.get("reasoning_effort", "default"),
                    )
                return self.async_create_entry(title="", data=options)
        try:
            if provider != "codex":
                token = await self.config_entry.runtime_data.access_token()
            if router:
                if provider == "codex":
                    rows = codex.choices(await codex.call(self.config_entry.data["device_session"], "models"))
                else:
                    rows = await openrouter.models(async_get_clientsession(self.hass), token)
                self.router_models = {m["value"]: m["tools"] for m in rows}
            else:
                rows = await available_models(async_get_clientsession(self.hass), token)
            self.model_efforts = effort_map(rows, provider)
            models = selectors(rows)
        except codex.DeviceError as err:
            return self.async_abort(reason="device_" + err.reason)
        except (ConnectionError, AuthError, ModelError):
            return self.async_abort(reason="router_offline" if router else "models_unavailable")
        section_errors = {}
        for field, reason in errors.items():
            group = next((name for name, fields in SETTINGS_SECTIONS.items() if field in fields), field)
            section_errors[group] = reason
            opened.add(group)
        suggested = (
            user_input
            if user_input is not None
            else {
                **self.config_entry.options,
                "automation_ids": sorted(scopes(self.config_entry.options, "automation")),
                "dashboard_paths": sorted(scopes(self.config_entry.options, "dashboard")),
            }
        )
        if suggested.get("reasoning_effort", "default") not in self.model_efforts.get(selected_model, ()):
            suggested = {**suggested, "reasoning_effort": "default"}
        return self.async_show_form(
            step_id="settings",
            data_schema=self.add_suggested_values_to_schema(
                _sectioned_schema(
                    vol.Schema(
                        {
                            vol.Required("model", default=self.config_entry.options["model"]): SelectSelector(
                                SelectSelectorConfig(options=models)
                            ),
                            vol.Required(
                                "reasoning_effort",
                                default=suggested.get("reasoning_effort", "default"),
                            ): effort_selector(self.model_efforts),
                            vol.Required(
                                "control", default=self.config_entry.options.get("control", False)
                            ): BooleanSelector(),
                            vol.Required(
                                "web_search", default=self.config_entry.options.get("web_search", False)
                            ): BooleanSelector(),
                            vol.Required(
                                "administration",
                                default=self.config_entry.options.get("administration", False),
                            ): BooleanSelector(),
                            vol.Required(
                                "automation_apply",
                                default=self.config_entry.options.get("automation_apply", False),
                            ): BooleanSelector(),
                            vol.Optional("select_all_automations", default=False): BooleanSelector(),
                            vol.Optional("select_none_automations", default=False): BooleanSelector(),
                            vol.Required(
                                "automation_ids",
                                default=sorted(scopes(self.config_entry.options, "automation")),
                            ): SelectSelector(
                                SelectSelectorConfig(
                                    options=choices["automation"], multiple=True, mode=SelectSelectorMode.LIST
                                )
                            ),
                            vol.Optional("select_all_dashboards", default=False): BooleanSelector(),
                            vol.Optional("select_none_dashboards", default=False): BooleanSelector(),
                            vol.Required(
                                "dashboard_paths",
                                default=sorted(scopes(self.config_entry.options, "dashboard")),
                            ): SelectSelector(
                                SelectSelectorConfig(
                                    options=choices["dashboard"], multiple=True, mode=SelectSelectorMode.LIST
                                )
                            ),
                            vol.Optional("new_automation_ids", default=""): TextSelector(),
                            vol.Required(
                                "logs_access", default=self.config_entry.options.get("logs_access", False)
                            ): BooleanSelector(),
                            vol.Required(
                                "history_access",
                                default=self.config_entry.options.get("history_access", False),
                            ): BooleanSelector(),
                            vol.Optional("select_all_history", default=False): BooleanSelector(),
                            vol.Optional("select_none_history", default=False): BooleanSelector(),
                            vol.Required(
                                "history_entity_ids",
                                default=self.config_entry.options.get("history_entity_ids", []),
                            ): SelectSelector(
                                SelectSelectorConfig(
                                    options=choices["history"], multiple=True, mode=SelectSelectorMode.LIST
                                )
                            ),
                        }
                    ),
                    opened,
                ),
                _group_settings(suggested),
            ),
            errors=section_errors,
            description_placeholders={"discovery_notice": notice, "efforts": json.dumps(self.model_efforts)},
        )
