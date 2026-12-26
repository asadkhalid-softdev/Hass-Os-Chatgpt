"""Check memory permissions and download ownership using HA's actual chat loop."""

import base64
import io
import json
import zipfile
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from homeassistant.components import conversation
from homeassistant.components.conversation import agent_manager
from homeassistant.components.conversation.const import DATA_COMPONENT
from homeassistant.core import Context
from homeassistant.helpers import entity_registry as er

from custom_components.chatgpt_assist import chat_files, chat_tools, panel
from custom_components.chatgpt_assist import conversation as agent_module
from custom_components.chatgpt_assist.const import DOMAIN, NAMESPACE
from custom_components.chatgpt_assist.memory import Memories, MemoryErrorResponse, recall
from tests.test_panel import chat  # noqa: F401


async def test_memory_permissions_and_retention(chat):  # noqa: F811
    hass, backend, entry, users, _ = chat
    memory = backend.memories
    assert not memory.enabled("account", "one")
    with pytest.raises(MemoryErrorResponse):
        await memory.access("account", "one", "save", model=True, text="Disabled")
    with pytest.raises(MemoryErrorResponse):
        await memory.access("account", "one", "save", shared=True, text="No sharing")
    await memory.access("account", "one", "settings", enabled=True, automatic=False)
    state = await memory.access("account", "one", "save", text="Office is study", model=True)
    key = state["items"][0]["id"]
    await memory.access("account", "admin", "save", shared=True, text="Kitchen is downstairs")
    with pytest.raises(MemoryErrorResponse):
        await memory.access("account", "two", "delete", note_id=key)
    assert len((await memory.access("account", "two"))["items"]) == 1
    assert not (await memory.access("second", "one"))["items"]
    assert len((await memory.access("account", "one", "save", text="Office is study"))["items"]) == 2
    await memory.access("account", "one", "update", note_id=key, text="Office is upstairs")
    await backend.clear("one", "account")
    restored = Memories(hass)
    await restored.load()
    assert restored.enabled("account", "one")
    state = await restored.access("account", "one")
    assert recall(state["items"], "office", strict=True)[0]["text"] == "Office is upstairs"
    await restored.access("account", "one", "delete", note_id=key)
    users["one"].is_active = False
    with pytest.raises(MemoryErrorResponse):
        await restored.access("account", "one")
    await restored.remove(entry.entry_id)
    assert not restored.data


@pytest.mark.parametrize(
    "name,data",
    [
        ("../a.txt", b"a"),
        ("file.exe", b"b"),
        ("a.txt", b"\x00"),
        ("bad.jpg", b"abc"),
        ("a.txt", b"x" * 131073),
    ],
)
def test_bad_files(name, data):
    with pytest.raises(chat_files.FileProblem):
        chat_files.uploads([{"name": name, "data": base64.b64encode(data).decode()}])


def test_docx_and_files():
    turn = {"reply": {}}
    chat_files.create(turn, "notes.docx", "alpha & beta\n<hello>")
    doc = chat_files.download(turn["reply"]["files"][0])
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(doc["data"]))) as z:
        assert b"&lt;hello&gt;" in z.read("word/document.xml")
    for name, value in [
        ("bad.csv", "name,=SUM(1)"),
        ("bad.json", "{"),
        ("bad.html", "text"),
        ("bad.txt", "x" * 48001),
    ]:
        with pytest.raises(chat_files.FileProblem):
            chat_files.create(turn, name, value)
    for name, data, kind in [("a.pdf", b"%PDF-1.4", "input_file"), ("a.jpg", b"\xff\xd8\xff", "input_image")]:
        _, parts = chat_files.uploads([{"name": name, "data": base64.b64encode(data).decode()}])
        assert parts[0]["type"] == kind


async def test_real_tools_and_files(chat, monkeypatch):  # noqa: F811
    hass, backend, entry, users, _ = chat
    for user in users.values():
        user.name = user.id
    entry.options["control"] = False
    entry.runtime_data = SimpleNamespace(session=None, access_token=AsyncMock(return_value="test"))
    entity = agent_module.ChatGPTConversation(entry)
    entity.hass = hass
    entity.entity_id = er.async_get(hass).async_get_entity_id("conversation", DOMAIN, entry.entry_id)
    hass.data[DATA_COMPONENT] = SimpleNamespace(get_entity=lambda identifier: entity)
    monkeypatch.setattr(entity, "async_write_ha_state", lambda: None)
    monkeypatch.setattr(conversation, "async_converse", agent_manager.async_converse)
    await backend.memories.access("account", "one", "settings", enabled=True, automatic=False)

    def call(name, **args):
        return {
            "output": [
                {
                    "type": "function_call",
                    "namespace": NAMESPACE,
                    "name": name,
                    "call_id": "c" + name,
                    "arguments": json.dumps(args),
                }
            ]
        }

    done = {
        "output": [
            {"type": "message", "role": "assistant", "content": [{"type": "output_text", "text": "Done"}]}
        ]
    }
    provider = AsyncMock(
        side_effect=[
            call("memory_save", text="Office is the study"),
            call("create_file", filename="notes.md", content="Hello"),
            done,
            done,
        ]
    )
    monkeypatch.setattr(agent_module, "response", provider)
    result = await backend.send(
        "one",
        "account",
        "Remember the office and create notes",
        "one",
        Context(user_id="one"),
        attachments=[{"name": "log.txt", "data": "cHJpdmF0ZSBmaWxl"}],
    )
    first = provider.call_args_list[0].args
    assert "private file" in str(first[3]) and "memory_search" in first[3][0]["content"]
    assert set(chat_tools.TOOLS) <= {tool["name"] for tool in first[4][0]["tools"]}
    reply = result["messages"][-1]
    assert reply["status"] == "complete", provider.call_args_list
    assert reply["changes"] == ["save"]
    item = reply["files"][0]
    assert "_content" not in item and "private file" not in str(backend.records)
    restored = panel.SidebarChat(hass)
    await restored.load()
    restored.entries = backend.entries
    assert base64.b64decode((await restored.download("one", "account", item["id"]))["data"]) == b"Hello"
    with pytest.raises(panel.PanelError):
        await backend.download("two", "account", item["id"])
    await backend.clear("one", "account")
    with pytest.raises(panel.PanelError):
        await backend.download("one", "account", item["id"])
    await backend.send("one", "account", "Where is my office?", "two", Context(user_id="one"))
    assert "Office is the study" in str(provider.call_args.args[3])
    assert "private file" not in str(provider.call_args.args[3])

    note_id = (await backend.memories.access("account", "one"))["items"][0]["id"]
    provider.side_effect = [
        call("memory_search", query="office"),
        call("memory_update", note_id=note_id, text="Office is the loft"),
        done,
        call("memory_list"),
        call("memory_delete", note_id=note_id),
        done,
        done,
    ]
    await backend.send("one", "account", "Update my office", "three", Context(user_id="one"))
    assert (await backend.memories.access("account", "one"))["items"][0]["text"] == "Office is the loft"
    await backend.send("one", "account", "Forget my office", "four", Context(user_id="one"))
    assert not (await backend.memories.access("account", "one"))["items"]
    await backend.memories.access("account", "one", "settings", enabled=False, automatic=False)
    await backend.send("one", "account", "Where is my office?", "five", Context(user_id="one"))
    assert "Office is the loft" not in str(provider.call_args.args[3])
    assert not any(tool["name"].startswith("memory_") for tool in provider.call_args.args[4][0]["tools"])
