"""Exercise actual Home Assistant flow forms and safe defaults."""

import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

from homeassistant.config_entries import ConfigEntries
from homeassistant.core import HomeAssistant

from custom_components.chatgpt_assist import config_flow as flow_module
from custom_components.chatgpt_assist.auth import AuthError


async def test_account_flow_models_and_default_no_control(tmp_path, monkeypatch):
    hass = HomeAssistant(str(tmp_path))
    hass.config_entries = ConfigEntries(hass, {})
    entry = SimpleNamespace(entry_id="service", data={"provider": "pending"}, options={})
    flow = flow_module.ChatGPTOptionsFlow()
    monkeypatch.setattr(flow_module.ChatGPTOptionsFlow, "config_entry", property(lambda self: entry))
    update = Mock()
    monkeypatch.setattr(hass.config_entries, "async_update_entry", update)
    flow.hass = hass
    flow.handler = "chatgpt_assist"
    flow.context = {"source": "user"}
    monkeypatch.setattr(flow_module, "async_get_clientsession", lambda hass: None)
    record = {
        "client_id": "issued",
        "subject": "sub",
        "ext_agent_host_id": "laptop",
        "access_token": "signed",
    }
    monkeypatch.setattr(flow_module, "validate_import", AsyncMock(return_value=record))
    monkeypatch.setattr(
        flow_module, "available_models", AsyncMock(return_value=[{"value": "eligible", "label": "Eligible"}])
    )
    try:
        start = flow_module.ChatGPTFlow()
        start.hass = hass
        start.handler = "chatgpt_assist"
        initial = await start.async_step_user()
        assert (await start.async_step_user({"name": "Kitchen"}))["data"] == {"provider": "pending"}
        assert (await flow.async_step_init())["menu_options"] == ["connect"]
        assert initial["step_id"] == "user"
        models = await flow.async_step_connect(
            {"provider": "chatgpt", "credentials": json.dumps({"access_token": "signed"})}
        )
        assert models["step_id"] == "model"
        assert flow.record["ext_agent_host_id"].startswith("urn:uuid:")
        rejected = await flow.async_step_model({"model": "not-available"})
        assert rejected["errors"]["base"] == "invalid_model"
        created = await flow.async_step_model({"model": "eligible"})
        assert created["reason"] == "connected"
        assert update.call_args.kwargs["options"] == {
            "model": "eligible",
            "control": False,
            "reasoning_effort": "default",
        }
    finally:
        await hass.async_stop()


async def test_invalid_import_never_discovers_models(tmp_path, monkeypatch):
    hass = HomeAssistant(str(tmp_path))
    hass.config_entries = ConfigEntries(hass, {})
    entry = SimpleNamespace(entry_id="service", data={"provider": "pending"}, options={})
    flow = flow_module.ChatGPTOptionsFlow()
    monkeypatch.setattr(flow_module.ChatGPTOptionsFlow, "config_entry", property(lambda self: entry))
    update = Mock()
    monkeypatch.setattr(hass.config_entries, "async_update_entry", update)
    flow.hass = hass
    flow.handler = "chatgpt_assist"
    flow.context = {"source": "user"}
    monkeypatch.setattr(flow_module, "async_get_clientsession", lambda hass: None)
    monkeypatch.setattr(flow_module, "validate_import", AsyncMock(side_effect=AuthError("invalid")))
    models = AsyncMock()
    monkeypatch.setattr(flow_module, "available_models", models)
    try:
        result = await flow.async_step_connect({"provider": "chatgpt", "credentials": "{}"})
        assert result["errors"]["base"] == "invalid_auth"
        models.assert_not_awaited()
    finally:
        await hass.async_stop()


async def test_single_use_pair_bound_to_admin_session(tmp_path, monkeypatch):
    from urllib.parse import parse_qs, urlsplit

    hass = HomeAssistant(str(tmp_path))
    hass.config_entries = ConfigEntries(hass, {})
    entry = SimpleNamespace(entry_id="demo", data={"provider": "pending"}, options={})
    monkeypatch.setattr(flow_module.ChatGPTOptionsFlow, "config_entry", property(lambda self: entry))
    monkeypatch.setattr(flow_module, "async_get_clientsession", lambda hass: None)
    record = {"client_id": "issued", "subject": "demo", "access_token": "synthetic"}
    exchange = AsyncMock(return_value=record)
    monkeypatch.setattr(flow_module, "exchange", exchange)
    monkeypatch.setattr(flow_module, "validate_import", AsyncMock(return_value=dict(record)))
    monkeypatch.setattr(
        flow_module, "available_models", AsyncMock(return_value=[{"value": "demo", "label": "Vision"}])
    )
    req = {
        "hass_user": SimpleNamespace(id="owner", is_admin=True, is_active=True),
        "hass_refresh_token_id": "session",
    }
    handle = flow_module.current_request.set(req)
    try:
        for failure in ("expired", "session", "admin", "ok"):
            flow = flow_module.ChatGPTOptionsFlow()
            flow.hass = hass
            flow.handler = "demo"
            step = await flow.async_step_connect(
                {"provider": "chatgpt", "credentials": "begin-local-pairing"}
            )
            assert step["step_id"] == "pair"
            params = parse_qs(urlsplit(step["description_placeholders"]["authorize"]).query)
            assert "code_verifier" not in params
            reply = {
                "credentials": json.dumps(
                    {"state": params["state"][0], "client_id": "issued", "code": "demo"}
                )
            }
            if failure == "expired":
                flow.deadline = 0
            if failure == "session":
                req["hass_refresh_token_id"] = "other"
            if failure == "admin":
                req["hass_user"].is_admin = False
            result = await flow.async_step_pair(reply)
            req["hass_refresh_token_id"] = "session"
            req["hass_user"].is_admin = True
            if failure == "ok":
                assert result["step_id"] == "model" and "synthetic" not in str(result)
            else:
                assert result["reason"] == "pair_failed"
            assert (await flow.async_step_pair(reply))["reason"] == "pair_failed"
        exchange.assert_awaited_once()
    finally:
        flow_module.current_request.reset(handle)
        await hass.async_stop()
