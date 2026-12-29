#!/usr/bin/env python3
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "aiohttp>=3.13.3,<4",
#     "PyJWT[crypto]==2.10.1",
#     "pywin32==312; sys_platform == 'win32'",
# ]
# ///
"""Complete documented ChatGPT OSS OAuth in a local browser, without HA secrets."""

from __future__ import annotations

import argparse
import asyncio
import base64
import html
import importlib.util
import json
import os
import re
import secrets
import shutil
import sys
import tempfile
import time
import webbrowser
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from uuid import uuid4

import aiohttp
from aiohttp import web

# Load only shared OAuth modules, bypassing the HA package initializer.
ROOT = Path(sys._MEIPASS) if getattr(sys, "frozen", False) else Path(__file__).resolve().parents[1]
PACKAGE = "_chatgpt_oauth"
spec = importlib.util.spec_from_file_location(
    PACKAGE,
    ROOT / "custom_components/chatgpt_assist/const.py",
    submodule_search_locations=[str(ROOT / "custom_components/chatgpt_assist")],
)
module = importlib.util.module_from_spec(spec)
sys.modules[PACKAGE] = module
spec.loader.exec_module(module)
from _chatgpt_oauth.auth import AuthError, ConnectionError, exchange, new_attempt  # noqa: E402
from _chatgpt_oauth.const import API_URL, AUTHORIZE_URL, NAME, SCOPES  # noqa: E402


def _protect_windows_file(path: str) -> None:
    """Remove inherited access and grant only the current Windows account access."""
    try:
        import ntsecuritycon
        import pywintypes
        import win32api
        import win32con
        import win32security
    except ImportError:
        raise OSError("Windows credential protection requires pywin32. Run this helper with uv.") from None
    try:
        token = win32security.OpenProcessToken(win32api.GetCurrentProcess(), win32con.TOKEN_QUERY)
        try:
            sid = win32security.GetTokenInformation(token, win32security.TokenUser)[0]
        finally:
            token.Close()
        dacl = win32security.ACL()
        dacl.AddAccessAllowedAce(win32security.ACL_REVISION, ntsecuritycon.FILE_ALL_ACCESS, sid)
        win32security.SetNamedSecurityInfo(
            path,
            win32security.SE_FILE_OBJECT,
            win32security.DACL_SECURITY_INFORMATION | win32security.PROTECTED_DACL_SECURITY_INFORMATION,
            None,
            None,
            dacl,
            None,
        )
        security = win32security.GetNamedSecurityInfo(
            path, win32security.SE_FILE_OBJECT, win32security.DACL_SECURITY_INFORMATION
        )
        actual = security.GetSecurityDescriptorDacl()
        control = security.GetSecurityDescriptorControl()[0]
        if (
            not control & win32security.SE_DACL_PROTECTED
            or actual is None
            or actual.GetAceCount() != 1
            or actual.GetAce(0)[2] != sid
        ):
            raise OSError("Windows did not enforce private credential permissions.")
    except pywintypes.error:
        raise OSError("Could not protect credentials. Use a private folder on an NTFS drive.") from None


def atomic_private_write(path: Path, data: dict) -> None:
    """Write credentials atomically, protecting the empty file before writing secrets."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, temporary = tempfile.mkstemp(prefix=".chatgpt-", dir=path.parent)
    try:
        with os.fdopen(fd, "w") as stream:
            if os.name == "nt":
                _protect_windows_file(temporary)
            else:
                os.fchmod(stream.fileno(), 0o600)
            json.dump(data, stream, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


async def login(args) -> None:
    path = args.output.expanduser().resolve()
    saved = json.loads(path.read_text()) if path.exists() else None
    host_path = path.with_suffix(".host.json")
    if args.host_id:
        host_id = args.host_id
    elif host_path.exists():
        host_id = json.loads(host_path.read_text())["id"]
    else:
        host_id = "urn:uuid:" + str(uuid4())
    # Persist before authorization; keep it separate from account registrations.
    atomic_private_write(host_path, {"id": host_id})
    completed = asyncio.get_running_loop().create_future()
    delivered = asyncio.Event()
    verified = asyncio.get_running_loop().create_future()
    transfer = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    icon = (ROOT / "custom_components/chatgpt_assist/brand/icon.png").read_bytes()
    page = (
        (ROOT / "scripts/sign_in.html")
        .read_text(encoding="utf-8")
        .replace("__ICON__", base64.b64encode(icon).decode())
        .replace("__NONCE__", nonce)
        .replace("__TRANSFER__", transfer)
    )
    headers = {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": (
            "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; "
            f"script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; img-src data:; connect-src 'self'"
        ),
    }
    pending = {}

    async def callback(request):
        if (
            request.host != pending.get("host")
            or request.headers.get("Sec-Fetch-Dest", "document") != "document"
        ):
            return web.Response(status=400, text="Invalid callback.")
        values = request.query
        if any(len(values.getall(k)) != 1 for k in values):
            return web.Response(status=400, text="Duplicate callback parameters.")
        query = dict(values)
        if not secrets.compare_digest(query.get("state", "").encode(), pending["attempt"]["state"].encode()):
            return web.Response(status=400, text="Invalid sign-in state.")
        if completed.done():
            return web.Response(status=409, text="Callback already used.")
        completed.set_result(query)
        return web.Response(text=page, content_type="text/html", headers=headers)

    async def credentials(request):
        # Only the original callback document holds this single-use capability.
        nonlocal transfer
        if (
            not transfer
            or not completed.done()
            or request.host != pending.get("host")
            or request.headers.get("Origin") != f"http://{request.host}"
            or not secrets.compare_digest(request.headers.get("X-Transfer", "").encode(), transfer.encode())
        ):
            return web.Response(status=403, headers=headers)
        transfer = None
        record = await asyncio.shield(verified)
        response = (
            web.json_response(record, headers=headers)
            if record
            else web.Response(status=400, headers=headers)
        )
        try:
            await response.prepare(request)
            await response.write_eof()
        finally:
            delivered.set()
        return response

    app = web.Application(client_max_size=8192)
    app.router.add_get("/auth/callback", callback, allow_head=False)
    app.router.add_post("/credentials", credentials)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    try:
        site = web.TCPSite(runner, "127.0.0.1", 0)
        await site.start()
        port = site._server.sockets[0].getsockname()[1]
        pending["host"] = f"127.0.0.1:{port}"
        attempt = new_attempt(host_id, f"http://127.0.0.1:{port}/auth/callback", saved)
        pending["attempt"] = attempt
        print("Continue with ChatGPT: opening your browser. Complete sign-in and consent there.")
        if args.no_browser:
            # Returning URLs contain an ID-token hint. Never print that credential.
            url = attempt["url"]
            if saved:
                parsed = urlsplit(url)
                from urllib.parse import urlencode

                query = parse_qs(parsed.query)
                query.pop("id_token_hint", None)
                url = parsed._replace(query=urlencode({k: v[0] for k, v in query.items()})).geturl()
            print(url)
        else:
            opened = await asyncio.to_thread(webbrowser.open, attempt["url"])
            if not opened:
                raise AuthError("No browser opened. Run again with --no-browser on your browser's computer.")
        query = await asyncio.wait_for(completed, 300)
        async with aiohttp.ClientSession() as session:
            record = await exchange(session, attempt, query, host_id, saved)
        atomic_private_write(path, record)
        verified.set_result(record)
        print(f"Sign-in verified. Protected credentials saved to: {path}")
        print("Choose Copy credentials in your browser and paste into Home Assistant over HTTPS.")
        print("After import, let Home Assistant own refreshes. Do not share or log this file.")
    finally:
        if not verified.done():
            verified.set_result(None)
        if completed.done() and not completed.cancelled():
            # A script-disabled browser can still use the protected file.
            try:
                await asyncio.wait_for(delivered.wait(), 10)
            except TimeoutError:
                pass
        await runner.cleanup()


LOOP = "127.0.0.1:14551"
CALLBACK = f"http://{LOOP}/auth/callback"
TICKET = re.compile(r"[a-f0-9]{64}")


def launch_ticket(uri):
    match = re.fullmatch(r"chatgpt-assist://pair/([0-9]{13})/([a-f0-9]{64})/?", uri)
    if not match or not -5 <= time.time() - int(match[1]) / 1000 <= 90:
        raise AuthError("Expired or invalid sign-in link. Return to settings and try again.")
    return match[2]


def authorize_url(raw):
    """Only allow the documented new-registration request and fixed loopback."""
    if not isinstance(raw, str) or len(raw) > 4096 or not raw.startswith(AUTHORIZE_URL + "?"):
        raise ValueError
    fields = parse_qs(raw.split("?", 1)[1], strict_parsing=True, keep_blank_values=True)
    fixed = {
        "redirect_uri": CALLBACK,
        "client_id": "dynamic_agent_client",
        "response_type": "code",
        "scope": SCOPES,
        "resource": API_URL,
        "code_challenge_method": "S256",
        "agent_name_hint": NAME,
    }
    if set(fields) != set(fixed) | {"state", "nonce", "code_challenge", "ext_agent_host_id"}:
        raise ValueError
    if any(len(v) != 1 for v in fields.values()) or any(fields[k] != [v] for k, v in fixed.items()):
        raise ValueError
    values = {k: v[0] for k, v in fields.items()}
    for k in ("nonce", "state", "code_challenge"):
        if not re.fullmatch(r"[a-zA-Z0-9_-]{43,64}", values[k]):
            raise ValueError
    if not re.fullmatch(r"urn:uuid:[a-f0-9-]{36}", values["ext_agent_host_id"]):
        raise ValueError
    return AUTHORIZE_URL + "?" + urlencode(values), values["state"]


def pairing_app(ticket, finished):
    """One local relay per process. No credential exchange or files here."""
    origin = None
    state = None
    target = None
    result = None
    approved = False
    capability = secrets.token_urlsafe(32)
    script_nonce = secrets.token_urlsafe(32)
    expires = time.monotonic() + 300
    headers = {
        "Cache-Control": "no-store",
        "Referrer-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": f"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; style-src 'unsafe-inline'; form-action 'self'; script-src 'nonce-{script_nonce}'",
        "Cross-Origin-Opener-Policy": "same-origin",
    }
    app = web.Application(client_max_size=8192)

    def valid(req):
        return req.host == LOOP and not finished.is_set() and time.monotonic() < expires

    async def poll(req):
        nonlocal origin, ticket, state, target, result
        caller = req.headers.get("Origin", "")
        if (
            not valid(req)
            or not re.fullmatch(r"https://(?:[a-zA-Z0-9.-]+|\[[0-9a-f:]+\])(?::\d{1,5})?", caller)
            or origin
            and origin != caller
        ):
            return web.Response(status=403)
        cors = {
            **headers,
            "Access-Control-Allow-Origin": caller,
            "Vary": "Origin",
            "Access-Control-Allow-Methods": "POST",
            "Access-Control-Allow-Headers": "content-type,x-pair",
            "Access-Control-Allow-Private-Network": "true",
        }
        if req.method == "OPTIONS":
            return web.Response(status=204, headers=cors)
        supplied = req.headers.get("X-Pair", "")
        if not TICKET.fullmatch(supplied) or req.content_type != "application/json":
            return web.Response(status=403)
        try:
            data = await req.json()
            if data == "cancel" and origin == caller and ticket and secrets.compare_digest(ticket, supplied):
                finished.set()
                return web.Response(status=204, headers=cors)
            url, received = authorize_url(data)
        except (ValueError, TypeError, RecursionError):
            return web.Response(status=400)
        if (ticket and not secrets.compare_digest(ticket, supplied)) or (
            origin and (origin != caller or target != url)
        ):
            return web.Response(status=403)
        if not valid(req):
            return web.Response(status=403)
        if not origin:
            origin, ticket, state, target = caller, supplied, received, url
            opened = await asyncio.to_thread(webbrowser.open, f"http://{LOOP}/confirm/{capability}")
            if not opened:
                result = {"cancelled": True}
        if result is None:
            return web.Response(status=202, headers=cors)
        response = web.json_response(result, headers=cors)
        result = None
        finished.set()
        return response

    def page(text):
        return web.Response(
            content_type="text/html",
            headers=headers,
            text="""<!doctype html><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>ChatGPT Assist</title>
<style>body{font:16px/1.6 system-ui;color:#222;max-width:450px;margin:12vh auto;padding:24px;overflow-wrap:anywhere}button{border:none;background:#191919;color:white;font:inherit;border-radius:28px;padding:12px 22px;cursor:pointer}button+button{background:#eee;color:#222;margin-left:10px}strong{display:block;background:#f4f4f4;padding:16px;border-radius:12px}</style>
ChatGPT Assist"""
            + text,
        )

    async def confirm(req):
        nonlocal approved, result
        if not valid(req) or not origin or approved or result or req.match_info["cap"] != capability:
            return web.Response(status=403)
        if req.method == "GET":
            return page(
                "<h2>Connect to Home Assistant?</h2>Check that this is your Home Assistant address.<strong>"
                + html.escape(origin)
                + "</strong><p>Only continue if you started this request. This server will be able to use your ChatGPT plan.</p><form method=post><button name=choice value=yes>Continue to ChatGPT</button><button name=choice value=no>Cancel</button></form>"
            )
        if req.headers.get("Origin") != "http://" + LOOP:
            return web.Response(status=403)
        choice = (await req.post()).get("choice")
        if approved or result or not valid(req):
            return web.Response(status=403)
        if choice != "yes":
            result = {"cancelled": True}
            return page("<h2>Sign-in cancelled</h2>Return to your settings tab.")
        approved = True
        # Leave the local confirmation page before the identity provider redirects.
        return page(
            f'<script nonce="{script_nonce}">location.replace({json.dumps(target)})</script>Opening ChatGPT…'
        )

    async def callback(req):
        nonlocal result
        q = req.query
        if (
            not valid(req)
            or not approved
            or result
            or req.headers.get("Sec-Fetch-Dest", "document") != "document"
            or any(len(q.getall(k)) != 1 for k in q)
            or not secrets.compare_digest(q.get("state", "").encode(), state.encode())
        ):
            return web.Response(status=400)
        scrub = f'<script nonce="{script_nonce}">history.replaceState(null,"","/auth/callback")</script>'
        if "error" in q or not q.get("client_id") or not q.get("code"):
            result = {"cancelled": True}
            return page(scrub + "<h2>Sign-in incomplete</h2>Return to settings and try again.")
        result = {k: q[k] for k in ("code", "state", "client_id")}
        return page(
            scrub
            + "<h2>Return to Home Assistant</h2>Your original settings tab will verify the sign-in and load available models. You can close this tab."
        )

    app.router.add_options("/pair", poll)
    app.router.add_post("/pair", poll)
    app.router.add_get("/confirm/{cap}", confirm, allow_head=False)
    app.router.add_post("/confirm/{cap}", confirm)
    app.router.add_get("/auth/callback", callback, allow_head=False)
    return app


async def relay(ticket):
    finished = asyncio.Event()
    runner = web.AppRunner(pairing_app(ticket, finished), access_log=None)
    await runner.setup()
    try:
        await web.TCPSite(runner, "127.0.0.1", 14551).start()
        print("Ready. Choose Sign in with ChatGPT in Home Assistant within five minutes.")
        await asyncio.wait_for(finished.wait(), 300)
    finally:
        await runner.cleanup()


def install_windows():
    """Register only for the current Windows user, after explicit installation."""
    import winreg

    if not getattr(sys, "frozen", False):
        raise AuthError("Use the packaged Windows helper to register the sign-in link.")
    path = Path(os.environ["LOCALAPPDATA"]) / "ChatGPT Assist" / "ChatGPT-Assist-Login.exe"
    path.parent.mkdir(parents=True, exist_ok=True)
    if Path(sys.executable).resolve() != path.resolve():
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
            with open(sys.executable, "rb") as src:
                shutil.copyfileobj(src, tmp)
        os.replace(tmp.name, path)
    key = r"Software\Classes\chatgpt-assist"
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as root:
        winreg.SetValueEx(root, "", 0, winreg.REG_SZ, "URL:ChatGPT Assist")
        winreg.SetValueEx(root, "URL Protocol", 0, winreg.REG_SZ, "")
        with winreg.CreateKey(root, r"shell\open\command") as command:
            winreg.SetValueEx(command, "", 0, winreg.REG_SZ, f'"{path}" --pair "%1"')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output", type=Path, default=Path.home() / ".config/chatgpt-assist/chatgpt-account.json"
    )
    parser.add_argument("--host-id", help="HA host ID from diagnostics, for reauthorization")
    parser.add_argument(
        "--no-browser", action="store_true", help="Print the authorization URL for manual opening"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--listen", action="store_true", help="Wait for a sign-in from the settings page")
    mode.add_argument("--pair", help=argparse.SUPPRESS)
    mode.add_argument("--install", action="store_true", help="Register Windows sign-in links for this user")
    mode.add_argument("--manual", action="store_true", help="Use manual credential transfer")
    args = parser.parse_args()
    try:
        if args.pair is not None:
            if len(sys.argv) != 3 or sys.argv[1] != "--pair":
                raise AuthError("Invalid launch.")
            asyncio.run(relay(launch_ticket(args.pair)))
        elif args.listen:
            asyncio.run(relay(None))
        elif os.name == "nt" and (args.install or (len(sys.argv) == 1 and getattr(sys, "frozen", False))):
            from ctypes import windll

            alert = windll.user32.MessageBoxW
            choice = (
                6
                if args.install
                else alert(
                    None,
                    "Install ChatGPT Assist sign-in links for this Windows user? Choose No for manual JSON sign-in.",
                    "ChatGPT Assist",
                    3,
                )
            )
            if choice == 6:
                install_windows()
                alert(None, "Return to Home Assistant and choose Sign in with ChatGPT.", "Ready", 0)
            elif choice == 7:
                asyncio.run(login(args))
        elif args.install:
            raise AuthError("Use --listen on this platform.")
        else:
            asyncio.run(login(args))
    except (AuthError, ConnectionError) as err:
        parser.exit(1, str(err) + "\n")
    except TimeoutError:
        parser.exit(1, "Sign-in timed out. Run the helper again.\n")
    except KeyboardInterrupt:
        parser.exit(1, "Sign-in cancelled.\n")
    except (ValueError, OSError, KeyError):
        parser.exit(
            1,
            "Could not read or save protected credentials. Check permissions and use a local NTFS folder on Windows.\n",
        )


if __name__ == "__main__":
    main()
