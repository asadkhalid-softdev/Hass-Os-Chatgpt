"""Device authorization, usage gates and the HA tool boundary."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from homeassistant.config_entries import ConfigEntries
from homeassistant.core import HomeAssistant

from codex_assist import bridge
from custom_components.chatgpt_assist import codex
from custom_components.chatgpt_assist import config_flow as flows

CLEAR = {"hasCredits": False, "unlimited": False, "balance": "0.00"}
OK = {"ordinaryUsageAllowed": True, "rateLimits": {"credits": CLEAR}}
MODEL = {"model": "vision", "inputModalities": ["image", "text"]}


@pytest.mark.parametrize(
    "snapshot",
    [
        {},
        {"rateLimits": {"credits": CLEAR}},
        {**OK, "ordinaryUsageAllowed": False},
        {"ordinaryUsageAllowed": True, "rateLimits": {}},
        {**OK, "rateLimits": {"credits": CLEAR, "secondary": {"usedPercent": 100}}},
        {**OK, "rateLimits": {"credits": {**CLEAR, "hasCredits": True}}},
        {**OK, "rateLimits": {"credits": {**CLEAR, "unlimited": True}}},
        {**OK, "rateLimitsByLimitId": {"codex": {"credits": {"balance": "1.0"}}}},
    ],
)
async def test_quota_refusal_before_inference(snapshot):
    server = bridge.Server(None)
    server.models = AsyncMock(return_value=[{"value": "vision"}])
    server.rpc = AsyncMock(return_value=snapshot)
    with pytest.raises(bridge.Failure, match="credits|quota"):
        await server.generate({"model": "vision"})
    server.rpc.assert_awaited_once_with("account/rateLimits/read", {})


@pytest.mark.parametrize("account", [None, {"type": "apiKey"}, {"type": "chatgpt", "planType": "business"}])
async def test_require_personal_chatgpt(account):
    server = bridge.Server(None)
    server.rpc = AsyncMock(return_value={"account": account})
    with pytest.raises(bridge.Failure, match="signed_out|plan"):
        await server.models()
    assert server.rpc.await_count == 1


@pytest.mark.parametrize("effort", [None, "high", "ultra"])
async def test_ephemeral_codex_request(effort):
    server = bridge.Server(None)
    server.rpc = AsyncMock(
        side_effect=[
            {"account": {"type": "chatgpt", "planType": "plus"}},
            {
                "data": [
                    {
                        **MODEL,
                        "supportedReasoningEfforts": [
                            {"reasoningEffort": "high"},
                            {"reasoningEffort": "ultra"},
                        ],
                    },
                    {**MODEL, "model": "hidden", "hidden": True},
                    {"model": "text", "inputModalities": ["text"]},
                ]
            },
            OK,
            {"thread": {"id": "a"}},
            {"turn": {"id": "b"}},
        ]
    )
    server.events = [
        {
            "method": "item/completed",
            "params": {
                "threadId": "a",
                "turnId": "b",
                "item": {"type": "agentMessage", "text": '{"text":"hello","tool":"","arguments":""}'},
            },
        },
        {"method": "turn/completed", "params": {"threadId": "a", "turn": {"id": "b", "status": "completed"}}},
    ]
    payload = codex.build_turn("vision", [{"role": "user", "content": "hi"}], [])
    if effort:
        payload["effort"] = effort
    result = await server.generate(payload)
    params = server.rpc.await_args.args[1]
    assert params.get("effort") == effort
    assert ("effort" in params) == bool(effort)
    assert result["answer"]["text"] == "hello"
    thread = server.rpc.await_args_list[3].args[1]
    assert thread["ephemeral"] and thread["sandbox"] == "read-only" and thread["approvalPolicy"] == "never"
    assert not server.rpc.await_args.args[1]["outputSchema"]["additionalProperties"]


async def test_device_rejects_stale_level_before_sending():
    server = bridge.Server(None)
    server.models = AsyncMock(return_value=[{"value": "vision", "efforts": ["low"]}])
    server.rpc = AsyncMock()
    with pytest.raises(bridge.Failure, match="effort"):
        await server.generate({"model": "vision", "effort": "high"})
    server.rpc.assert_not_called()


async def test_device_client_passes_effort(monkeypatch):
    rpc = AsyncMock(return_value={"answer": {"text": "ok", "arguments": "", "tool": ""}})
    monkeypatch.setattr(codex, "call", rpc)
    await codex.response("demo", "vision", [], [], reasoning_effort="low")
    assert rpc.await_args.args[2]["effort"] == "low"
    await codex.response("demo", "vision", [], [])
    assert "effort" not in rpc.await_args.args[2]


async def test_tool_allowlist_and_image(monkeypatch):
    tools = [{"name": codex.NAMESPACE, "tools": [{"name": "read_sensor"}]}]
    args = {"text": "", "tool": "read_sensor", "arguments": "{}"}
    rpc = AsyncMock(return_value={"answer": args})
    monkeypatch.setattr(codex, "call", rpc)
    image = "data:image/png;base64,AAAA"
    result = await codex.response(
        "demo",
        "vision",
        [
            {"role": "developer", "content": "rules"},
            {"role": "user", "content": [{"type": "input_image", "image_url": image}]},
        ],
        tools,
    )
    assert result["output"][0]["namespace"] == codex.NAMESPACE
    assert rpc.await_args.args[2]["input"][-1] == {"type": "image", "url": image}
    args["tool"] = "unlisted"
    with pytest.raises(codex.DeviceError, match="unsupported"):
        await codex.response("demo", "vision", [], tools)
    with pytest.raises(codex.ModelError, match="images and text"):
        codex.build_turn("vision", [{"role": "user", "content": [{"type": "input_file"}]}], [])


async def test_device_login_bound_to_admin_and_service(tmp_path, monkeypatch):
    hass = HomeAssistant(str(tmp_path))
    hass.config_entries = ConfigEntries(hass, {})
    entry = SimpleNamespace(entry_id="demo", data={"provider": "pending"}, options={})
    monkeypatch.setattr(flows.ChatGPTOptionsFlow, "config_entry", property(lambda self: entry))
    monkeypatch.setattr(flows, "async_get_clientsession", lambda hass: None)
    owner = Mock(return_value=("owner", "session"))
    monkeypatch.setattr(flows, "pairing_owner", owner)
    update = Mock()
    monkeypatch.setattr(hass.config_entries, "async_update_entry", update)
    rpc = AsyncMock(
        side_effect=[
            {"url": codex.VERIFY, "code": "DEMO-1234"},
            {"waiting": True},
            {"models": [{"value": "vision", "label": "Vision", "efforts": ["low"]}]},
            {},
        ]
    )
    monkeypatch.setattr(codex, "call", rpc)
    try:
        flow = flows.ChatGPTOptionsFlow()
        flow.hass = hass
        flow.handler = "demo"
        step = await flow.async_step_connect({"provider": "codex", "credentials": "begin-device-login"})
        assert step["description_placeholders"] == {"code": "DEMO-1234"}
        assert flow.device_session not in str(step)
        owner.return_value = ("owner", "other")
        assert (await flow.async_step_device({"action": "poll"}))["reason"] == "device_expired"
        owner.return_value = ("owner", "session")
        assert (await flow.async_step_device({"action": "poll"}))["step_id"] == "device"
        assert (await flow.async_step_device({"action": "poll"}))["step_id"] == "model"
        update.assert_not_called()
        assert (await flow.async_step_model({"model": "vision", "reasoning_effort": "high"}))["errors"]
        update.assert_not_called()
        assert (await flow.async_step_model({"model": "vision", "reasoning_effort": "low"}))[
            "reason"
        ] == "connected"
        assert update.call_args.kwargs["options"]["reasoning_effort"] == "low"
        assert update.call_args.kwargs["data"] == {"provider": "codex", "device_session": flow.device_session}
        assert not update.call_args.kwargs["options"]["control"]
        rpc.assert_awaited_with(flow.device_session, "commit")
    finally:
        await hass.async_stop()


async def test_untrusted_verification_url(monkeypatch):
    monkeypatch.setattr(
        codex, "call", AsyncMock(return_value={"url": "https://example.org", "code": "DEMO-1234"})
    )
    with pytest.raises(codex.DeviceError, match="Device sign-in failed"):
        await codex.start("demo")
