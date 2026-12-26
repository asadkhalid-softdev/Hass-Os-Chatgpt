"""Exercise the real loopback server without a provider account."""

import asyncio
import json
import re
from types import SimpleNamespace
from urllib.parse import parse_qs, urlsplit

import aiohttp
import pytest

from scripts import chatgpt_login as helper


@pytest.mark.parametrize("outcome", ["ok", "denied", "storage"])
async def test_callback_transfer(tmp_path, monkeypatch, capsys, outcome):
    output = tmp_path / "account.json"
    args = SimpleNamespace(output=output, no_browser=False, host_id=None)
    loop = asyncio.get_running_loop()
    opened = loop.create_future()
    record = {"access_token": "fixture-only</script>", "subject": "example"}
    write = helper.atomic_private_write

    def save(path, data):
        if path == output and outcome == "storage":
            raise OSError("test failure")
        write(path, data)

    async def exchange(*args):
        if outcome == "denied":
            raise helper.AuthError("denied")
        return record

    def launch(url):
        loop.call_soon_threadsafe(opened.set_result, url)
        return True

    monkeypatch.setattr(helper.webbrowser, "open", launch)
    monkeypatch.setattr(helper, "exchange", exchange)
    monkeypatch.setattr(helper, "atomic_private_write", save)
    task = asyncio.create_task(helper.login(args))
    params = parse_qs(urlsplit(await asyncio.wait_for(opened, 5)).query)
    callback = params["redirect_uri"][0]
    state = params["state"][0]
    origin = callback.removesuffix("/auth/callback")
    target = origin + "/credentials"
    async with aiohttp.ClientSession() as session:
        assert (await session.post(target)).status == 403
        assert (await session.get(callback + "?state=wrong")).status == 400
        assert (await session.head(callback + "?state=" + state)).status == 405
        url = callback + "?state=" + state + "&code=example"
        assert (await session.get(url + "&state=")).status == 400
        assert (await session.get(url, headers={"Host": "example.org"})).status == 400
        page = await session.get(url)
        assert page.status == 200 and page.headers["Cache-Control"] == "no-store"
        assert "frame-ancestors 'none'" in page.headers["Content-Security-Policy"]
        html = await page.text()
        assert "fixture-only" not in html and state not in html
        assert (await session.get(url)).status == 409
        key = re.search(r'"X-Transfer":"([^"]+)"', html)[1]
        headers = {"X-Transfer": key, "Origin": origin}
        assert (await session.post(target, headers={"Origin": origin})).status == 403
        assert (
            await session.post(target, headers={**headers, "Origin": "https://example.org"})
        ).status == 403
        result = await session.post(target, headers=headers)
        assert result.headers["Cache-Control"] == "no-store"
        if outcome == "ok":
            assert await result.json() == record == json.loads(output.read_text())
            await task
        else:
            assert result.status == 400 and not output.exists()
            assert "fixture-only" not in await result.text()
            with pytest.raises(helper.AuthError if outcome == "denied" else OSError):
                await task
    assert "fixture-only" not in capsys.readouterr().out
