"""Synthetic fixtures only. No account data or live network access."""

from types import MappingProxyType, SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from homeassistant.config_entries import ConfigEntries, ConfigEntry
from homeassistant.core import HomeAssistant

from custom_components.chatgpt_assist import Account, api, config_flow, diagnostics
from custom_components.chatgpt_assist import openrouter as router
from custom_components.chatgpt_assist.auth import AuthError
from custom_components.chatgpt_assist.const import DOMAIN, NAMESPACE


async def test_two_modalities_required(monkeypatch):
    chat = AsyncMock(
        return_value={
            "models": [
                {"visibility": "list", "slug": slug, "input_modalities": types}
                for slug, types in [
                    ("vision", ["image", "text"]),
                    ("text", ["text"]),
                    ("unknown", None),
                    ("other", ["image"]),
                ]
            ]
        }
    )
    monkeypatch.setattr(api, "request_json", chat)
    assert await api.available_models(None, "example") == [{"label": "vision", "value": "vision"}]
    rows = [
        {
            "id": slug,
            "architecture": {"input_modalities": types, "output_modalities": out},
            "supported_parameters": params,
        }
        for slug, types, out, params in [
            ("a", ["text", "image"], ["text"], ["tools", "reasoning"]),
            ("b", ["text"], ["text"], []),
            ("c", ["image", "text"], ["image"], []),
            ("d", ["image", "text"], ["text"], []),
        ]
    ]
    request = AsyncMock(side_effect=[{"data": {}}, {"data": rows}])
    monkeypatch.setattr(router, "request", request)
    with pytest.raises(AuthError):
        await router.models(None, "{}", verify=True)
    found = await router.models(None, "sk-or-" + "x" * 20, verify=True)
    assert [(m["value"], m["tools"]) for m in found] == [("a", True), ("d", False)]
    assert found[0]["efforts"] == ["low", "medium", "high"]
    assert found[1]["efforts"] == []
    assert [c.args[2] for c in request.call_args_list] == ["/key", "/models/user"]


async def test_reported_efforts_override_generic_choices(monkeypatch):
    chat_model = {
        "visibility": "list",
        "slug": "vision",
        "input_modalities": ["text", "image"],
        "supported_reasoning_levels": [{"effort": "minimal"}, "medium"],
    }
    monkeypatch.setattr(api, "request_json", AsyncMock(return_value={"models": [chat_model]}))
    rows = await api.available_models(None, "demo")
    assert config_flow.effort_map(rows, "chatgpt") == {"vision": ["default", "minimal", "medium"]}
    router_model = {
        "id": "vision",
        "architecture": {"input_modalities": ["text", "image"], "output_modalities": ["text"]},
        "supported_parameters": ["reasoning"],
        "reasoning": {"supported_efforts": ["high", "none"]},
    }
    monkeypatch.setattr(router, "request", AsyncMock(return_value={"data": [router_model]}))
    rows = await router.models(None, "demo")
    assert config_flow.effort_map(rows, "openrouter") == {"vision": ["default", "none", "high"]}


async def test_pending_entry_and_private_key(tmp_path, monkeypatch):
    hass = HomeAssistant(str(tmp_path))
    hass.config_entries = ConfigEntries(hass, {})
    entry = ConfigEntry(
        domain=DOMAIN,
        title="Demo",
        data={"provider": "pending"},
        options={},
        version=1,
        minor_version=1,
        source="user",
        unique_id=None,
        subentries_data=(),
        discovery_keys=MappingProxyType({}),
    )
    hass.config_entries._entries[entry.entry_id] = entry
    flow = config_flow.ChatGPTOptionsFlow()
    flow.hass = hass
    flow.handler = entry.entry_id
    monkeypatch.setattr(config_flow, "async_get_clientsession", lambda hass: None)
    monkeypatch.setattr(
        router,
        "models",
        AsyncMock(return_value=[{"value": "vision", "label": "Vision", "tools": True, "efforts": ["low"]}]),
    )
    try:
        menu = await flow.async_step_init()
        assert entry.entry_id in menu["description_placeholders"]["url"]
        secret = "synthetic credential"
        step = await flow.async_step_connect({"provider": "openrouter", "credentials": secret})
        assert secret not in str(step) and "api_key" not in entry.data
        assert (await flow.async_step_model({"model": "other"}))["errors"]
        assert (await flow.async_step_model({"model": "vision", "reasoning_effort": "high"}))["errors"]
        assert (await flow.async_step_model({"model": "vision", "reasoning_effort": "low"}))[
            "reason"
        ] == "connected"
        assert entry.options["reasoning_effort"] == "low"
        assert entry.data["api_key"] == secret and entry.options["model_tools"]
        assert not entry.options["control"]
        assert secret not in str(entry.options)
        assert secret not in str(await diagnostics.async_get_config_entry_diagnostics(hass, entry))
        account = object.__new__(Account)
        account.tokens = dict(entry.data)
        assert await account.access_token() == secret
        assert (await flow.async_step_connect({"provider": "chatgpt", "credentials": "{}"}))["errors"]
    finally:
        await hass.async_stop()


async def test_tool_adapter(monkeypatch):
    call = {"type": "function_call", "arguments": "{}", "call_id": "c", "name": "read"}
    request = AsyncMock(
        side_effect=[
            {"status": "completed", "output": [call]},
            {"status": "completed", "output": []},
            {"status": "incomplete", "output": [call]},
        ]
    )
    monkeypatch.setattr(router, "request", request)
    tools = [{"type": "namespace", "name": NAMESPACE, "tools": [{"type": "function", "name": "read"}]}]
    args = (
        None,
        "fake",
        "demo",
        [
            {
                "role": "user",
                "content": [
                    {"type": "input_text", "text": "read"},
                    {"type": "input_image", "image_url": "example"},
                ],
            }
        ],
        tools,
    )
    result = await router.response(*args)
    assert result["output"][0]["namespace"] == NAMESPACE
    sent = request.call_args.args[3]
    assert "reasoning" not in sent
    await router.response(*args, reasoning_effort="medium")
    assert request.call_args.args[3]["reasoning"] == {"effort": "medium"}
    assert sent["tools"] == tools[0]["tools"] and not sent["store"]
    assert sent["input"][0]["content"][1]["type"] == "input_image"
    with pytest.raises(api.ModelError):
        await router.response(*args)


@pytest.mark.parametrize("status", [401, 402, 403, 429, 500, 302])
async def test_fixed_destination_and_redaction(status):
    session = Mock()
    session.request.return_value.__aenter__ = AsyncMock(return_value=SimpleNamespace(status=status))
    session.request.return_value.__aexit__ = AsyncMock(return_value=False)
    with pytest.raises((AuthError, api.ModelError)) as exc:
        await router.request(session, "sample-value", "/key")
    assert "sample-value" not in str(exc.value)
    assert session.request.call_args.args == ("GET", "https://openrouter.ai/api/v1/key")
    assert session.request.call_args.kwargs["allow_redirects"] is False
