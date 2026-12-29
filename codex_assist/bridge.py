"""Private HA OS sidecar for Codex-managed device authorization and inference."""

import asyncio
import hashlib
import json
import os
import re
import shutil
import signal
import socket
import stat
import struct
import time
from pathlib import Path

SOCKET = Path("/share/.chatgpt-assist.sock")
BASE = Path("/data/sessions")
BIN = "/usr/local/bin/assist-codex"
SIZE = 4_500_000
SLOTS = asyncio.Semaphore(3)
PENDING = {}
BUSY = set()
TTL = 600


class Failure(Exception):
    """Only fixed error identifiers may cross the socket."""


def check_limits(data):
    limits = data.get("rateLimits") or {}
    credits = limits.get("credits") or {}
    for bucket in [limits, *(data.get("rateLimitsByLimitId") or {}).values()]:
        balance = bucket.get("credits") or {}
        if (
            balance.get("hasCredits")
            or balance.get("unlimited")
            or (
                balance.get("balance") is not None
                and not re.fullmatch(r"0+(?:\.0+)?", str(balance["balance"]))
            )
        ):
            raise Failure("credits")
    if (
        credits.get("hasCredits") is not False
        or credits.get("unlimited") is not False
        or data.get("ordinaryUsageAllowed") is not True
        or limits.get("rateLimitReachedType")
        or limits.get("spendControlReached")
        or any((limits.get(k) or {}).get("usedPercent", 0) >= 100 for k in ("primary", "secondary"))
    ):
        raise Failure("quota")


class Server:
    """One private app-server per operation. Do not inherit host credentials."""

    def __init__(self, home):
        self.home = home
        self.seq = 0
        self.events = []

    async def __aenter__(self):
        args = [BIN, "app-server", "--listen", "stdio://"]
        for setting in (
            'forced_login_method="chatgpt"',
            'cli_auth_credentials_store="file"',
            'sandbox_mode="read-only"',
            'approval_policy="never"',
            'web_search="disabled"',
            "features.shell_tool=false",
            "features.unified_exec=false",
            "features.image_generation=false",
            "features.multi_agent=false",
            "features.apps=false",
            "features.plugins=false",
            "features.view_image=false",
            "features.browser_use=false",
            "features.computer_use=false",
            "features.shell_snapshot=false",
            "features.code_mode_host=false",
            "features.memories=false",
            'history.persistence="none"',
        ):
            args.extend(["-c", setting])
        self.proc = await asyncio.create_subprocess_exec(
            *args,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            limit=SIZE,
            cwd="/var/empty",
            start_new_session=True,
            user=65532,
            group=65532,
            extra_groups=(),
            env={
                "HOME": str(self.home),
                "CODEX_HOME": str(self.home),
                "PATH": "/usr/local/bin:/usr/bin:/bin",
                "LANG": "C.UTF-8",
            },
        )
        try:
            await self.rpc(
                "initialize",
                {"clientInfo": {"name": "chatgpt_assist", "title": "ChatGPT Assist", "version": "0.14.1"}},
            )
            await self.send({"method": "initialized"})
        except BaseException:
            await self.close()
            raise
        return self

    async def close(self):
        if self.proc.returncode is None:
            try:
                os.killpg(self.proc.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
        await self.proc.wait()

    async def __aexit__(self, *args):
        await self.close()

    async def send(self, value):
        self.proc.stdin.write(json.dumps(value, ensure_ascii=False).encode() + b"\n")
        await self.proc.stdin.drain()

    async def read(self):
        line = await self.proc.stdout.readline()
        if not line:
            raise Failure("server")
        obj = json.loads(line)
        if "id" in obj and "method" in obj:
            raise Failure("unsafe_tool")
        return obj

    async def rpc(self, method, params):
        self.seq += 1
        await self.send({"method": method, "params": params, "id": self.seq})
        while True:
            obj = await self.read()
            if obj.get("id") == self.seq:
                if "error" in obj:
                    raise Failure("quota" if method == "account/rateLimits/read" else "server")
                return obj["result"]
            if obj.get("method") in ("account/login/completed", "turn/completed", "item/completed"):
                if len(self.events) > 64:
                    raise Failure("server")
                self.events.append(obj)

    async def event(self):
        return self.events.pop(0) if self.events else await self.read()

    async def account(self):
        account = (await self.rpc("account/read", {"refreshToken": False})).get("account") or {}
        if account.get("type") != "chatgpt":
            raise Failure("signed_out")
        if account.get("planType") not in {"plus", "pro", "prolite", "promax"}:
            raise Failure("plan")

    async def models(self):
        await self.account()
        rows = (await self.rpc("model/list", {"limit": 100})).get("data", [])
        found = []
        for row in rows:
            name = row.get("model")
            modes = row.get("inputModalities") or []
            if (
                not row.get("hidden")
                and "text" in modes
                and "image" in modes
                and isinstance(name, str)
                and re.fullmatch(r"[a-zA-Z0-9._-]{1,128}", name)
            ):
                efforts = [
                    option["reasoningEffort"]
                    for option in (row.get("supportedReasoningEfforts") or [])
                    if isinstance(option, dict) and isinstance(option.get("reasoningEffort"), str)
                ]
                found.append(
                    {
                        "value": name,
                        "label": row.get("displayName") or name,
                        "tools": True,
                        "efforts": efforts,
                    }
                )
        if not found:
            raise Failure("models")
        return found

    async def generate(self, payload):
        models = {row["value"]: row for row in await self.models()}
        if payload["model"] not in models:
            raise Failure("models")
        turn_options = {}
        if "effort" in payload:
            if payload["effort"] not in models[payload["model"]]["efforts"]:
                raise Failure("effort")
            turn_options["effort"] = payload["effort"]
        check_limits(await self.rpc("account/rateLimits/read", {}))
        thread = (
            await self.rpc(
                "thread/start",
                {
                    "model": payload["model"],
                    "modelProvider": "openai",
                    "ephemeral": True,
                    "approvalPolicy": "never",
                    "sandbox": "read-only",
                    "cwd": "/var/empty",
                    "baseInstructions": payload["instructions"],
                },
            )
        )["thread"]["id"]
        turn = (
            await self.rpc(
                "turn/start",
                {
                    "threadId": thread,
                    "input": payload["input"],
                    "outputSchema": payload["schema"],
                    **turn_options,
                },
            )
        )["turn"]["id"]
        last = None
        while True:
            event = await self.event()
            info = event.get("params") or {}
            if info.get("threadId") != thread:
                continue
            if event.get("method") == "item/completed" and info.get("turnId") == turn:
                item = info["item"]
                if item["type"] == "agentMessage":
                    last = item["text"]
                elif item["type"] not in {"userMessage", "reasoning", "plan", "contextCompaction"}:
                    raise Failure("unsafe_tool")
            if event.get("method") == "turn/completed" and info["turn"]["id"] == turn:
                if info["turn"]["status"] != "completed" or not last or len(last) > 250000:
                    raise Failure("incomplete")
                return {"answer": json.loads(last)}


async def login(home, ready):
    try:
        async with asyncio.timeout(TTL), Server(home) as server:
            result = await server.rpc("account/login/start", {"type": "chatgptDeviceCode"})
            if result.get("type") != "chatgptDeviceCode":
                raise Failure("login")
            ready.set_result({"url": result["verificationUrl"], "code": result["userCode"]})
            while True:
                obj = await server.event()
                info = obj.get("params") or {}
                if (
                    obj.get("method") == "account/login/completed"
                    and info.get("loginId") == result["loginId"]
                ):
                    if not info.get("success"):
                        raise Failure("login")
                    return {"models": await server.models()}
    except Exception:
        if not ready.done():
            ready.set_result({"error": "login"})
        raise


def remove(home):
    if home.exists():
        shutil.rmtree(home)


async def cancel(home):
    pending = PENDING.pop(home, None)
    if pending:
        task = pending[1]
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        remove(home)


async def dispatch(home, op, body):
    if op == "start":
        if home.exists() or len(PENDING) >= 4:
            raise Failure("busy")
        home.mkdir(mode=0o700)
        os.chown(home, 65532, 65532)
        ready = asyncio.get_running_loop().create_future()
        task = asyncio.create_task(login(home, ready))
        PENDING[home] = (time.monotonic(), task)
        return await ready
    if op == "delete":
        await cancel(home)
        remove(home)
        return {}
    if op in ("poll", "commit"):
        pending = PENDING.get(home)
        if not pending or time.monotonic() - pending[0] >= TTL:
            raise Failure("expired")
        task = pending[1]
        if not task.done():
            if op == "poll":
                return {"waiting": True}
            raise Failure("login")
        result = task.result()
        if op == "commit":
            (home / "connected").touch(mode=0o600)
            PENDING.pop(home)
            return {}
        return result
    if not (home / "connected").is_file():
        raise Failure("signed_out")
    async with Server(home) as server:
        if op == "models":
            return {"models": await server.models()}
        if op == "chat":
            return await server.generate(body)
        raise Failure("invalid")


async def handle(reader, writer):
    try:
        async with asyncio.timeout(110), SLOTS:
            peer = writer.get_extra_info("socket").getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12)
            if struct.unpack("3i", peer)[1] != 0:
                raise Failure("invalid")
            request = json.loads(await asyncio.wait_for(reader.readline(), 10))
            token = request["session"]
            if not re.fullmatch("[a-f0-9]{64}", token):
                raise Failure("invalid")
            home = BASE / hashlib.sha256(token.encode()).hexdigest()
            if home in BUSY:
                raise Failure("busy")
            BUSY.add(home)
            try:
                reply = await dispatch(home, request["op"], request.get("body"))
            finally:
                BUSY.discard(home)
    except Failure as err:
        reply = {"error": str(err)}
    except Exception:
        reply = {"error": "server"}
    try:
        writer.write(json.dumps(reply).encode() + b"\n")
        await writer.drain()
    except OSError:
        pass
    finally:
        writer.close()


async def main():
    os.umask(0o077)
    BASE.parent.chmod(0o711)
    BASE.mkdir(exist_ok=True)
    BASE.chmod(0o711)
    for home in BASE.iterdir():
        if re.fullmatch("[a-f0-9]{64}", home.name) and not (home / "connected").is_file():
            remove(home)
    if SOCKET.is_socket() and stat.S_ISSOCK(SOCKET.lstat().st_mode):
        SOCKET.unlink()
    server = await asyncio.start_unix_server(handle, path=str(SOCKET), limit=SIZE)
    async with server:
        while True:
            await asyncio.sleep(10)
            for home, (started, _) in list(PENDING.items()):
                if home not in BUSY and time.monotonic() - started >= TTL:
                    await cancel(home)


if __name__ == "__main__":
    asyncio.run(main())
