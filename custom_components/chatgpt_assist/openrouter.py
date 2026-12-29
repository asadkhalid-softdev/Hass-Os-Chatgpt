"""OpenRouter only. No fallback to a different account or endpoint."""

import json
import re

import aiohttp

from .api import ModelError
from .auth import AuthError, ConnectionError
from .const import MAX_INPUT_BYTES, MAX_RESPONSE_BYTES, NAMESPACE, REASONING_EFFORTS

ROOT = "https://openrouter.ai/api/v1"


async def request(session, key, path, payload=None):
    try:
        async with session.request(
            "GET" if payload is None else "POST",
            ROOT + path,
            headers={"Authorization": "Bearer " + key},
            allow_redirects=False,
            timeout=aiohttp.ClientTimeout(total=30 if payload is None else 90),
            **({"json": payload} if payload is not None else {}),
        ) as reply:
            if reply.status == 401:
                raise AuthError("Invalid OpenRouter key.")
            if reply.status != 200:
                reason = {
                    402: "Check OpenRouter credits.",
                    403: "Check key permissions and provider policies.",
                    429: "Rate limited. Try again later.",
                }.get(reply.status, "Check model compatibility and retry.")
                raise ModelError(f"OpenRouter HTTP {reply.status}. {reason}")
            raw = bytearray()
            async for part in reply.content.iter_chunked(65536):
                raw.extend(part)
                if len(raw) > (12_000_000 if path == "/models/user" else MAX_RESPONSE_BYTES):
                    raise ModelError("OpenRouter response too large.")
            data = json.loads(raw)
            if not isinstance(data, dict) or data.get("error"):
                raise ModelError("OpenRouter could not complete this request.")
            return data
    except (aiohttp.ClientError, TimeoutError, ValueError, RecursionError):
        raise ConnectionError("Could not read the OpenRouter response.") from None


async def models(session, key, *, verify=False):
    if verify:
        if not re.fullmatch(r"sk-or-[A-Za-z0-9._-]{12,500}", key):
            raise AuthError("Invalid OpenRouter key.")
        if not isinstance((await request(session, key, "/key")).get("data"), dict):
            raise AuthError("Invalid OpenRouter key.")
    rows = (await request(session, key, "/models/user")).get("data")
    result = {}
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, dict) or not isinstance(row.get("architecture"), dict):
            continue
        model = row.get("id")
        arch = row["architecture"]
        inputs = arch.get("input_modalities")
        outputs = arch.get("output_modalities")
        if (
            isinstance(model, str)
            and re.fullmatch(r"[a-zA-Z0-9_./:+-]{1,200}", model)
            and isinstance(inputs, list)
            and "text" in inputs
            and "image" in inputs
            and isinstance(outputs, list)
            and "text" in outputs
        ):
            params = row.get("supported_parameters")
            reasoning = row.get("reasoning")
            efforts = []
            if isinstance(reasoning, dict) and "supported_efforts" in reasoning:
                efforts = reasoning["supported_efforts"]
            elif isinstance(params, list) and "reasoning" in params:
                # Older catalogs expose only the normalized reasoning parameter.
                efforts = ["low", "medium", "high"]
            result[model] = {
                "efforts": efforts,
                "value": model,
                "label": str(row.get("name") or model)[:160],
                "tools": isinstance(params, list) and "tools" in params,
            }
    if not result:
        raise ModelError("No OpenRouter text and image models available.")
    return sorted(result.values(), key=lambda m: m["label"].casefold())


async def response(session, token, model, inputs, tools, *, reasoning_effort="default"):
    # The Responses endpoint uses flat function names. Only reattach the local
    # namespace on inbound calls, which still pass the normal HA allowlist.
    messages = []
    for item in inputs:
        if item.get("type") == "function_call":
            item = {k: item[k] for k in ("type", "name", "call_id", "arguments")}
        if item.get("type") == "reasoning":
            continue
        if item.get("type") == "message":
            item = {
                "role": "assistant",
                "content": "\n".join(p["text"] for p in item["content"] if p["type"] == "output_text"),
            }
        messages.append(item)
    payload = {"model": model, "input": messages, "stream": False, "store": False}
    functions = [f for group in tools if group.get("name") == NAMESPACE for f in group["tools"]]
    if functions:
        payload.update(tools=functions, parallel_tool_calls=False)
    if reasoning_effort != "default":
        if reasoning_effort not in REASONING_EFFORTS:
            raise ModelError("Invalid reasoning effort. Choose Model default in Model & access.")
        payload["reasoning"] = {"effort": reasoning_effort}
    extra = sum(
        len(json.dumps(m["content"][1:]).encode())
        for m in messages
        if m.get("role") == "user" and isinstance(m.get("content"), list)
    )
    if extra > 3900000 or len(json.dumps(payload).encode()) > MAX_INPUT_BYTES + extra:
        raise ModelError("Conversation is too long. Clear history and try again.")
    data = await request(session, token, "/responses", payload)
    output = data.get("output")
    if (
        data.get("status") != "completed"
        or not isinstance(output, list)
        or len(output) > 128
        or any(
            not isinstance(item, dict) or item.get("status", "completed") != "completed" for item in output
        )
    ):
        raise ModelError("OpenRouter returned an incomplete response.")
    for item in output:
        if item.get("type") == "function_call":
            if item.get("namespace") not in (None, NAMESPACE):
                raise ModelError("Unexpected tool namespace.")
            item["namespace"] = NAMESPACE
    return data
