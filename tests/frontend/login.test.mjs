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

test("HTTPS settings to real loopback helper and back without credential copy", {timeout:30000}, async()=>{
  const helper=spawn("python",["-u","-c",`
import asyncio
from scripts import chatgpt_login as h
def show(url):
    print(url)
    return True
h.webbrowser.open=show
print(h.new_attempt("urn:uuid:"+str(h.uuid4()),h.CALLBACK)["url"])
original = h.authorize_url
def simulate(raw):
    target,state=original(raw)
    return h.CALLBACK+"?state="+state+"&code=demo&client_id=example",state
h.authorize_url=simulate
asyncio.run(h.relay(None))
`],{stdio:["ignore","pipe","inherit"]});
  const lines=createInterface({input:helper.stdout})[Symbol.asyncIterator]();
  const exit=once(helper,"exit");
  const browser=await chromium.launch();
  try{
    const authorize=(await lines.next()).value;
    assert.ok((await lines.next()).value.startsWith("Ready"));
    const context=await browser.newContext();
    await context.grantPermissions(["local-network-access"],{origin:"https://home.example"});
    const page=await context.newPage();
    page.setDefaultTimeout(5000);
    await context.route("https://home.example/**",route=>route.fulfill({contentType:"text/html",body:"<div id='settings'></div>"}));

    await page.goto("https://home.example/chatgpt-assist/settings");
    const {readFile}=await import("node:fs/promises");
    const script=await readFile(new URL("../../custom_components/chatgpt_assist/frontend/settings.js",import.meta.url),"utf8");
    await page.evaluate(async({script,authorize})=>{
      const {setup}=await import(URL.createObjectURL(new Blob([script],{type:"text/javascript"})));
      const hass={callApi:async(method,url,data)=>{
        if(data.handler)return {flow_id:"demo",menu_options:["connect"]};
        if(data.next_step_id)return {step_id:"connect"};
        if(data.credentials==="begin-local-pairing")return {step_id:"pair",description_placeholders:{authorize}};
        const value=JSON.parse(data.credentials);
        if(value.code!=="demo"||value.client_id!=="example"||Object.keys(value).length!==3)throw Error();
        return {step_id:"model",data_schema:[{name:"model",selector:{select:{options:[{label:"Vision",value:"vision"}]}}}]};
      }};
      setup(document.querySelector("#settings"),hass,[{title:"Demo",entry_id:"one",provider:"pending"}]);
    },{script,authorize});
    await page.getByText("Use a desktop helper").click();
    await page.getByText("Use a running helper").click();
    await page.getByText(/Confirm your Home Assistant address/).waitFor({timeout:6000});
    const address=(await lines.next()).value;
    assert.ok(address.startsWith("http://127.0.0.1:14551/confirm/"));
    const popup=await context.newPage();
    await popup.goto(address);
    await popup.getByText("https://home.example",{exact:true}).waitFor();
    await popup.getByText("Continue to ChatGPT").click();
    await popup.getByText("Return to Home Assistant").waitFor({timeout:4000});
    await page.getByText("Save connection").waitFor({timeout:6000});
    assert.equal((await exit)[0],0);
  }finally{if(helper.exitCode===null)helper.kill();await browser.close()}
});
