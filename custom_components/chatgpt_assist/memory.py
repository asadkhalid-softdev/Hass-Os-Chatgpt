"""Per-account memories. Only the authenticated settings UI can share notes."""

from __future__ import annotations

import asyncio
import copy
import re
import secrets

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store

from .const import DOMAIN


class MemoryErrorResponse(HomeAssistantError):
    """Displayable validation failure."""


def words(text):
    return set(re.findall(r"\w+", text.casefold())) - set(
        "i you we a an is are the of it my in on to what do can for and please".split()
    )


def recall(items, query, limit=6, *, strict=False):
    """Prefer overlapping terms, then newer notes. Include short preference lists."""
    terms = words(query)
    matches = [(len(terms & words(note["text"])), note) for note in reversed(items)]
    matches.sort(key=lambda pair: pair[0], reverse=True)
    return [note for score, note in matches if score or not query or (not strict and len(items) <= limit)][
        :limit
    ]


class Memories:
    def __init__(self, hass):
        self.hass = hass
        self.store = Store(hass, 1, f"{DOMAIN}.memories", private=True, atomic_writes=True)
        self.data = {}
        self.lock = asyncio.Lock()

    async def load(self):
        self.data = await self.store.async_load() or {}

    async def remove(self, entry_id):
        async with self.lock:
            if entry_id in self.data:
                updated = {key: value for key, value in self.data.items() if key != entry_id}
                await self.store.async_save(updated)
                self.data = updated

    def enabled(self, entry_id, owner):
        return bool(owner and self.data.get(entry_id, {}).get(owner, {}).get("enabled"))

    async def access(
        self,
        entry_id,
        owner,
        action="list",
        *,
        note_id="",
        text="",
        shared=False,
        enabled=None,
        automatic=None,
        model=False,
    ):
        async with self.lock:
            user = await self.hass.auth.async_get_user(owner) if owner else None
            if not user or not user.is_active or user.system_generated:
                raise MemoryErrorResponse("An active Home Assistant account is required.")
            if shared and (model or not user.is_admin):
                raise MemoryErrorResponse("Only administrators can change household memories in the sidebar.")
            if model and not self.enabled(entry_id, owner):
                raise MemoryErrorResponse("Memory is disabled.")
            if model and action == "settings":
                raise MemoryErrorResponse("Change memory settings in the sidebar.")
            entry = self.data.get(entry_id, {})
            personal = entry.get(owner, {})
            if action != "list":
                entry = copy.deepcopy(entry)
                personal = entry.setdefault(owner, {})
                if action == "settings":
                    if not isinstance(enabled, bool) or not isinstance(automatic, bool):
                        raise MemoryErrorResponse("Choose both memory settings.")
                    personal.update(enabled=enabled, automatic=automatic and enabled)
                else:
                    notes = (entry.setdefault("_household", {}) if shared else personal).setdefault(
                        "notes", []
                    )
                    existing = next((item for item in notes if item["id"] == note_id), None)
                    if action in ("delete", "update") and not existing:
                        raise MemoryErrorResponse("Memory not found. Refresh the list.")
                    if action == "delete":
                        notes.remove(existing)
                    elif action in ("save", "update"):
                        text = " ".join(text.split())
                        if not text or len(text) > 400:
                            raise MemoryErrorResponse("Use 1–400 characters per memory.")
                        if action == "save":
                            existing = next(
                                (n for n in notes if n["text"].casefold() == text.casefold()), None
                            )
                            if existing is None:
                                if len(notes) >= 100:
                                    raise MemoryErrorResponse("Memory is full. Delete an old note first.")
                                existing = {"id": secrets.token_hex(8), "shared": shared}
                                notes.append(existing)
                        existing["text"] = text
                    else:
                        raise MemoryErrorResponse("Unknown memory action.")
                updated = {**self.data, entry_id: entry}
                await self.store.async_save(updated)
                self.data = updated
            return {
                "enabled": personal.get("enabled", False),
                "automatic": personal.get("automatic", False),
                "admin": user.is_admin,
                "items": copy.deepcopy(
                    personal.get("notes", []) + entry.get("_household", {}).get("notes", [])
                ),
            }
