import {test} from "node:test";
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createInterface} from "node:readline";

test("verified loopback handoff, manual fallback and expiry", {timeout:30000}, async () => {
  const browser = await chromium.launch();
  const helper = spawn("python", ["-u", "-c", `
import asyncio, tempfile, pathlib, types
from urllib.parse import parse_qs, urlsplit
from scripts import chatgpt_login as helper
async def mock(*args):
    return {"access_token": "fixture</script>", "subject": "demo"}
def launch(url):
    q = parse_qs(urlsplit(url).query)
    print(q["redirect_uri"][0] + "?state=" + q["state"][0] + "&code=example")
    return True
helper.exchange = mock
helper.webbrowser.open = launch
with tempfile.TemporaryDirectory() as d:
    asyncio.run(helper.login(types.SimpleNamespace(output=pathlib.Path(d)/"account.json", host_id=None, no_browser=False)))
`], {stdio:["ignore","pipe","inherit"]});
  const lines = createInterface({input:helper.stdout});
  const exit = once(helper,"exit");
  try {
    const page = await browser.newPage({viewport:{width:375,height:720}});
    await page.clock.install();
    // Never touch the machine's clipboard during testing.
    await page.addInitScript(() => Object.defineProperty(navigator,"clipboard",{value:{
      writeText: async value => {if (window.blocked) throw Error(); window.copied = value;}
    }}));

    let callback;
    for await (const line of lines) {
      if (line.startsWith("http://127.0.0.1:")) { callback = line; break; }
    }
    assert.ok(callback);
    await page.goto(callback);
    await page.getByText("You’re signed in").waitFor({timeout:5000});
    assert.equal(new URL(page.url()).search, "");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const field = page.getByLabel("Credential JSON");
    assert.ok(!(await field.inputValue()).includes("fixture"));
    await page.getByText("Copy credentials", {exact:true}).click();
    await page.getByText(/Copied successfully/).waitFor({timeout:3000});
    const copied = await page.evaluate(() => window.copied);
    assert.deepEqual(JSON.parse(copied),{access_token:"fixture</script>",subject:"demo"});
    await page.evaluate(()=>window.blocked=true);
    await page.getByText("Copy credentials",{exact:true}).click();
    await page.getByText(/Clipboard blocked/).waitFor();
    await page.getByRole("button",{name:"Show JSON"}).click();
    assert.equal(await field.inputValue(), copied);
    await page.clock.fastForward(301000);
    assert.equal(await field.inputValue(), "");
    assert.ok(await page.getByText("Credentials cleared").isVisible());
    assert.equal((await exit)[0],0);
  } finally {
    if (helper.exitCode === null) helper.kill();
    await browser.close();
  }
});
