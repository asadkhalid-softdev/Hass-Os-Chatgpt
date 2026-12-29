import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

let browser, server, origin;
before(async () => {
  await mkdir("test-results", {recursive: true});
  const script = await readFile(new URL("../../custom_components/chatgpt_assist/frontend/panel.js", import.meta.url));
  const settings = await readFile(new URL("../../custom_components/chatgpt_assist/frontend/settings.js", import.meta.url));
  const markdown = await readFile(new URL("../../custom_components/chatgpt_assist/frontend/vendor/marked.js", import.meta.url));
  server = createServer((request, response) => {
    if (request.url.startsWith("/vendor/marked.js")) { response.writeHead(200, {"Content-Type": "text/javascript"}); response.end(markdown); }
    else if (request.url.startsWith("/settings.js")) { response.writeHead(200, {"Content-Type": "text/javascript"}); response.end(settings); }
    else if (request.url === "/panel.js") { response.writeHead(200, {"Content-Type": "text/javascript"}); response.end(script); }
    else { response.writeHead(200, {"Content-Type": "text/html"}); response.end('<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;height:100%;font-family:system-ui}</style></head><body><script type="module" src="/panel.js"></script></body></html>'); }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
});
after(async () => { await browser?.close(); await new Promise((resolve) => server?.close(resolve)); });

async function fixture(width = 1200, messages = []) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  await page.goto(origin);
  await page.waitForFunction(() => customElements.get("chatgpt-assist-panel"));
  await page.evaluate((history) => {
    window.sent = [];
    window.historyMessages = history;
    window.blockReply = false;
    const element = document.createElement("chatgpt-assist-panel");
    document.body.append(element);
    element.hass = {
      user: { id: "user-one", is_admin: true }, language: "en", connection: {},
      callWS: async (message) => {
        window.sent.push(message);
        if (message.operation === "agents") return {agents: [{entry_id: "account", title: "My ChatGPT", model: "GPT-6.1 Sol", web_search: true}]};
        if (message.operation === "history") return {messages: window.historyMessages, busy: false};
        if (message.operation === "clear") { window.historyMessages = []; return {messages: [], busy: false}; }
        if (message.operation === "memory") {
          const state = window.mem ||= {enabled:false,automatic:false,admin:true,items:[]};
          if (message.action==="settings") Object.assign(state,{enabled:message.enabled,automatic:message.automatic});
          if (message.action==="save") state.items.push({id:"note",shared:message.shared,text:message.text});
          if (message.action==="update") state.items[0].text=message.text;
          if (message.action==="delete") state.items=[];
          return structuredClone(state);
        }
        if (message.operation === "download") return {name:"plan.md",data:btoa("# Kitchen")};
        if (message.operation === "send") {
          window.historyMessages.push({role: "user", content: message.text, time: Date.now()/1000});
          if (window.blockReply) await new Promise((resolve) => { window.finishReply = resolve; });
          window.historyMessages.push({role: "assistant", content: "An answer with a citation. [1](<https://example.com/news>)", time: Date.now()/1000});
          return {messages: window.historyMessages, busy: false};
        }
      }
    };
  }, messages);
  await page.waitForFunction(() => document.querySelector("chatgpt-assist-panel")._ready);
  return page;
}

test("Enter sends once; Shift+Enter and IME preserve composing text", async () => {
  const page = await fixture();
  try {
    const input = page.getByRole("textbox", {name: "Your message"});
    await input.fill("First line");
    await input.press("Shift+Enter");
    await input.press("a");
    assert.equal(await input.inputValue(), "First line\na");
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "send").length), 0);
    await input.dispatchEvent("keydown", {key: "Enter", isComposing: true});
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "send").length), 0);
    await input.press("Enter");
    await page.waitForFunction(() => !document.querySelector("chatgpt-assist-panel")._busy);
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "send").length), 1);
    assert.equal(await input.inputValue(), "");
    assert.equal(await page.getByRole("link", {name: "1", exact: true}).getAttribute("href"), "https://example.com/news");
    assert.equal(await page.getByRole("button", {name: /new conversation/i}).count(), 0);
  } finally { await page.close(); }
});

test("history renders safely and menu clear requires confirmation", async () => {
  const page = await fixture(1200, [
    {role: "user", content: "Previous question", time: 1700000000},
    {role: "assistant", content: '<img src=x onerror="window.pwned=true">\n\n[unsafe](javascript:alert(1))\n\n```yaml\nalias: Example\n```', time: 1700000001}
  ]);
  try {
    assert.equal(await page.locator("chatgpt-assist-panel .bubble img").count(), 0);
    assert.equal(await page.getByRole("link", {name: "unsafe"}).count(), 0);
    assert.match(await page.locator("chatgpt-assist-panel pre").textContent(), /alias: Example/);
    await page.getByLabel("Chat options").click();
    await page.getByRole("button", {name: "Clear message history"}).click();
    await page.getByRole("button", {name: "Cancel", exact: true}).click();
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "clear").length), 0);
    await page.getByLabel("Chat options").click();
    await page.getByRole("button", {name: "Clear message history"}).click();
    await page.getByRole("button", {name: "Clear history", exact: true}).click();
    await page.waitForFunction(() => document.querySelector("chatgpt-assist-panel")._messages.length === 0);
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "clear").length), 1);
    assert.equal(await page.evaluate(() => window.pwned), undefined);
  } finally { await page.close(); }
});

test("mobile layout, pending state and duplicate-submit prevention", async () => {
  const page = await fixture(390);
  try {
    await page.evaluate(() => { window.blockReply = true; });
    const input = page.getByRole("textbox", {name: "Your message"});
    await input.fill("Turn on the kitchen light");
    await input.press("Enter");
    await page.waitForFunction(() => window.finishReply);
    assert.equal(await page.getByText("Thinking…", {exact: true}).count(), 1);
    await input.fill("Next message");
    await input.press("Enter");
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "send").length), 1);
    await page.getByLabel("Chat options").click();
    assert.equal(await page.getByRole("button", {name: "Clear message history"}).isDisabled(), true);
    await page.getByLabel("Chat options").click();
    const bounds = await input.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    await page.screenshot({path: process.env.PANEL_MOBILE_SCREENSHOT || "/tmp/chatgpt-assist-mobile.png", fullPage: true});
    await page.evaluate(() => window.finishReply());
    await page.waitForFunction(() => !document.querySelector("chatgpt-assist-panel")._busy);
    assert.equal(await input.inputValue(), "Next message");
  } finally { await page.close(); }
});

test("desktop chat survives reopening and account identity changes clear visible state", async () => {
  const page = await fixture(1280, [{role: "user", content: "Read my automation", time: 1700000000}, {role: "assistant", content: "**Morning lights** starts at 07:00.\n\nRead the documentation. [1](<https://www.home-assistant.io/docs/automation/>)", time: 1700000001}]);
  try {
    await page.screenshot({path: process.env.PANEL_DESKTOP_SCREENSHOT || "/tmp/chatgpt-assist-desktop.png", fullPage: true});
    await page.evaluate(() => {
      const element = document.querySelector("chatgpt-assist-panel");
      element.remove(); document.body.append(element);
    });
    await page.waitForFunction(() => document.querySelector("chatgpt-assist-panel")._ready);
    assert.match(await page.locator("chatgpt-assist-panel .messages").textContent(), /Morning lights/);
    await page.evaluate(() => {
      const element = document.querySelector("chatgpt-assist-panel");
      window.historyMessages = [];
      element.hass = {...element._hass, user: {id: "another-user", is_admin: false}};
    });
    await page.waitForFunction(() => document.querySelector("chatgpt-assist-panel")._ready);
    assert.doesNotMatch(await page.locator("chatgpt-assist-panel .messages").textContent(), /Morning lights/);
    assert.equal(await page.getByRole("link", {name: "Settings & review"}).isVisible(), false);
  } finally { await page.close(); }
});

test("identity switch clears visible private content and draft before network response", async () => {
  const page = await fixture(1200, [{role: "assistant", content: "Private administrator configuration", time: 1700000000}]);
  try {
    await page.getByRole("textbox", {name: "Your message"}).fill("Private draft");
    await page.evaluate(() => {
      const element = document.querySelector("chatgpt-assist-panel");
      element.hass = {...element._hass, user: {id: "guest", is_admin: false}, callWS: () => new Promise(() => {})};
    });
    assert.doesNotMatch(await page.locator("chatgpt-assist-panel .messages").textContent(), /Private/);
    assert.equal(await page.getByRole("textbox", {name: "Your message"}).inputValue(), "");
    assert.equal(await page.getByRole("textbox", {name: "Your message"}).isDisabled(), true);
  } finally { await page.close(); }
});

test("GFM tables and rich Markdown render semantically with safe nested content", async () => {
  const content = [
    "## Temperature report", "", "| Sensor | Average | Note |", "| :--- | ---: | :---: |",
    "| **Bedroom** | 20.5 °C | [Source](https://example.com/data) |",
    "| Kitchen | 21 °C | escaped \\| pipe |", "",
    "1. First step", "   - Nested *detail* with ~~old~~ text", "2. Second step", "",
    "- [x] Completed", "- [ ] Pending", "", "> **Summary:** stable &amp; comfortable.", "",
    "---", "", "```yaml", "alias: Example", "# <script> is literal code", "```"
  ].join("\n");
  const page = await fixture(1200, [{role: "assistant", content, time: 1700000000}]);
  try {
    assert.equal(await page.getByRole("heading", {name: "Temperature report"}).count(), 1);
    assert.equal(await page.getByRole("table").count(), 1);
    assert.equal(await page.getByRole("columnheader").count(), 3);
    assert.equal(await page.getByRole("row").count(), 3);
    assert.equal(await page.getByRole("cell", {name: "escaped | pipe", exact: true}).count(), 1);
    assert.equal(await page.getByRole("columnheader", {name: "Average"}).evaluate((el) => getComputedStyle(el).textAlign), "right");
    assert.equal(await page.locator("chatgpt-assist-panel ol > li ul > li em").textContent(), "detail");
    assert.equal(await page.locator("chatgpt-assist-panel del").textContent(), "old");
    assert.match(await page.locator("chatgpt-assist-panel blockquote").textContent(), /stable & comfortable/);
    assert.equal(await page.getByRole("checkbox", {name: "Completed task"}).isChecked(), true);
    assert.equal(await page.getByRole("checkbox", {name: "Incomplete task"}).isDisabled(), true);
    assert.doesNotMatch(await page.locator("chatgpt-assist-panel .bubble").textContent(), /\[x\]|\[ \]/);
    assert.equal(await page.locator("chatgpt-assist-panel hr").count(), 1);
    assert.equal(await page.locator("chatgpt-assist-panel .code-language").textContent(), "yaml");
    assert.match(await page.locator("chatgpt-assist-panel pre code").textContent(), /<script>/);
    assert.equal(await page.getByRole("link", {name: "Source"}).getAttribute("rel"), "noopener noreferrer");
    await page.screenshot({path: "/tmp/chatgpt-assist-markdown-desktop.png", fullPage: true});
  } finally { await page.close(); }
});

test("appearance follows HA mode only, overrides survive reload and never touch conversation state",async()=>{
  const page = await fixture(390,[
    {role:"user",content:"How warm is the bedroom?",time:1700000000},
    {role:"assistant",content:"The bedroom is **21 °C**.",time:1700000001}
  ]);
  const shell=page.locator(".shell");
  const bg=()=>shell.evaluate(n=>getComputedStyle(n).backgroundColor);
  const dark="rgb(33, 33, 33)",light="rgb(255, 255, 255)";
  const switchMode=(darkMode)=>page.evaluate(darkMode=>{
    const panel=document.querySelector("chatgpt-assist-panel");
    panel.style.setProperty("--card-background-color","hotpink");
    panel.style.setProperty("--primary-text-color","lime");
    panel.hass={...panel._hass,themes:{darkMode}};
  },darkMode);
  try{
    await switchMode(false);
    assert.equal(await bg(), light);
    const input=page.getByRole("textbox",{name:"Your message"});
    await input.fill("Keep this draft");
    await switchMode(true);
    assert.equal(await bg(), dark);
    assert.equal(await shell.evaluate(n=>getComputedStyle(n).color),"rgb(236, 236, 236)");
    await page.getByLabel("Chat options").click();
    assert.ok(await page.getByRole("radio",{name:"Automatic"}).isChecked());
    await page.getByRole("radio",{name:"ChatGPT Light"}).check();
    await switchMode(true);
    assert.equal(await bg(), light);
    await page.getByRole("radio",{name:"ChatGPT Dark"}).check();
    await switchMode(false);
    assert.equal(await bg(),dark);
    assert.equal(await input.inputValue(),"Keep this draft");
    await page.screenshot({path:"test-results/appearance.png"});
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("radio").count(),0);
    assert.deepEqual(await page.evaluate(()=>Object.entries(localStorage)),[["chatgpt_assist.appearance","dark"]]);
    assert.equal(await page.evaluate(()=>sent.some(m=>m.operation==="send"||m.operation==="clear")),false);
    await page.reload();
    await page.waitForFunction(()=>customElements.get("chatgpt-assist-panel"));
    await page.evaluate(()=>{
      const panel=document.createElement("chatgpt-assist-panel");
      document.body.append(panel);
      panel.hass={themes:{darkMode:false},user:{id:"example",is_admin:false},connection:{},callWS:async()=>({agents:[],servers:[]})};
    });
    assert.equal(await bg(),dark);
    await page.getByLabel("Chat options").click();
    await page.getByRole("radio",{name:"Automatic"}).check();
    assert.equal(await bg(),light);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await page.evaluate(()=>{
      const panel=document.querySelector("chatgpt-assist-panel");
      panel.hass={...panel._hass,themes:{}};
    });
    await page.emulateMedia({colorScheme:"dark"});
    await page.waitForFunction(()=>document.querySelector("chatgpt-assist-panel").dataset.appearance==="dark");
    assert.equal(await bg(),dark);
  }finally{await page.close()}
});

test("wide tables scroll inside mobile messages in light and dark themes", async () => {
  const content = "| Sensor | Minimum | Maximum | Average | Source |\n| --- | ---: | ---: | ---: | --- |\n| Bedroom | 18 °C | 23 °C | 20.5 °C | sensor.bedroom_temperature |\n| Kitchen | 19 °C | 24 °C | 21 °C | sensor.kitchen_temperature |";
  const page = await fixture(390, [{role: "assistant", content, time: 1700000000}]);
  try {
    const scroll = page.getByRole("region", {name: "Scrollable response table"});
    assert.equal(await scroll.evaluate((el) => el.scrollWidth > el.clientWidth), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    const bounds = await scroll.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390);
    await scroll.focus(); await scroll.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector("chatgpt-assist-panel").shadowRoot.querySelector(".table-scroll").scrollLeft > 0);
    await page.screenshot({path: "/tmp/chatgpt-assist-markdown-mobile.png", fullPage: true});
    await page.evaluate(() => {
      const panel = document.querySelector("chatgpt-assist-panel");
      panel.hass = {...panel._hass, themes:{darkMode:true}};
      for (const [key, value] of Object.entries({"--primary-background-color":"#111827", "--card-background-color":"#1f2937", "--secondary-background-color":"#283548", "--primary-text-color":"#f3f4f6", "--secondary-text-color":"#b8c1d1", "--divider-color":"#435166"})) panel.style.setProperty(key, value);
    });
    assert.equal(await page.getByRole("columnheader", {name: "Sensor"}).evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(48, 48, 48)");
    await page.screenshot({path: "/tmp/chatgpt-assist-markdown-dark.png", fullPage: true});
  } finally { await page.close(); }
});

test("Markdown cannot execute HTML, embed images, or create unsafe links", async () => {
  const content = [
    "| Payload | Link |", "| --- | --- |",
    '| <img src="https://attacker.invalid/pixel" onerror="window.pwned=1"> | [unsafe](javascript:alert%281%29) |', "",
    '<script>window.pwned=2</script>', "", '<iframe src="https://attacker.invalid/iframe"></iframe>', "",
    '![tracker](https://attacker.invalid/image)', "", '[data](data:text/html,evil)', "",
    '[credentials](https://user:password@example.com/)', "", '[encoded](javascript&#58;alert%281%29)', "",
    '&lt;img src=x onerror=window.pwned=3&gt;', "", '[safe **bold**](https://example.com/?a=1&b=2)', "",
    '```html', '<img src=x onerror="window.pwned=4">', '```'
  ].join("\n");
  const page = await fixture(1200, [{role: "assistant", content, time: 1700000000}]);
  try {
    assert.equal(await page.locator("chatgpt-assist-panel .bubble img, chatgpt-assist-panel .bubble iframe, chatgpt-assist-panel .bubble script").count(), 0);
    assert.equal(await page.locator("chatgpt-assist-panel .bubble a").count(), 1);
    assert.equal(await page.getByRole("link", {name: "safe bold"}).getAttribute("href"), "https://example.com/?a=1&b=2");
    assert.equal(await page.evaluate(() => window.pwned), undefined);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").some((item) => item.name.includes("attacker.invalid"))), false);
    assert.match(await page.locator("chatgpt-assist-panel .bubble").textContent(), /<img src=x/);
  } finally { await page.close(); }
});

test("bundled Markdown parser matches the pinned dependency and includes its license", async () => {
  const source = (await readFile(new URL("../../node_modules/marked/lib/marked.esm.js", import.meta.url), "utf8")).replace(/^\/\/# sourceMappingURL=.*\n?/gm, "");
  assert.equal(await readFile(new URL("../../custom_components/chatgpt_assist/frontend/vendor/marked.js", import.meta.url), "utf8"), source);
  assert.equal(await readFile(new URL("../../custom_components/chatgpt_assist/frontend/vendor/marked.LICENSE", import.meta.url), "utf8"), await readFile(new URL("../../node_modules/marked/LICENSE", import.meta.url), "utf8"));
});

test("header shows direct automation and administrator log capabilities", async () => {
  const page = await fixture();
  try {
    await page.evaluate(() => {
      const element = document.querySelector("chatgpt-assist-panel");
      element._agents[0].direct_automation_updates = true;
      element._agents[0].logs_access = true;
      element._updateControls();
    });
    assert.match(await page.locator("chatgpt-assist-panel .subtitle").textContent(), /Direct automation updates/);
    assert.match(await page.locator("chatgpt-assist-panel .subtitle").textContent(), /Admin logs enabled/);
  } finally { await page.close(); }
});

test("Alexa transcript refresh preserves an unsent draft and never sends chat", async () => {
  const page = await fixture();
  try {
    const input = page.getByRole("textbox", { name: "Your message" });
    await input.fill("My unsent draft");
    await page.evaluate(() => {
      window.historyMessages = [...window.historyMessages,
        {role: "user", content: "Bedroom temperature", source: "alexa", time: Date.now()/1000},
        {role: "assistant", content: "The bedroom is 21 degrees Celsius.", source: "alexa", delivery: "submitted", status: "complete", time: Date.now()/1000}
      ];
    });
    await page.getByText("The bedroom is 21 degrees Celsius.", {exact: true}).waitFor();
    assert.equal(await input.inputValue(), "My unsent draft");
    assert.equal(await page.getByText("Alexa", {exact: true}).count(), 2);
    assert.equal(await page.evaluate(() => sent.filter((item) => item.operation === "send").length), 0);
  } finally { await page.close(); }
});

test("memory editor, opt-in and private identity reset",async()=>{
  const page=await fixture(1050);
  try {
    await page.screenshot({path:"test-results/start.png"});
    const button=name=>page.getByRole("button",{name,exact:true});
    await button("Memory").click();
    await page.getByLabel("Use saved memories").check();
    await page.getByLabel("Automatically remember preferences").check();
    const text=page.getByLabel("Memory text");
    await text.fill("The study is my office.");
    await button("Save memory").click();
    await page.getByText("The study is my office.").waitFor();
    await page.screenshot({path:"test-results/memory.png"});
    await button("Edit").click();
    await text.fill("Office faces east.");
    await button("Save changes").click();
    await page.getByText("Office faces east.").waitFor();
    await button("Delete").click();
    await button("Confirm delete").click();
    await page.getByText("No memories saved yet.").waitFor();
    await text.fill("private draft");
    await page.evaluate(()=>{const el=document.querySelector("chatgpt-assist-panel");el.hass={...el.hass,user:{id:"two"}};});
    assert.equal(await page.getByRole("dialog").count(),0);
    assert.equal(await text.count(),0);
  } finally {await page.close();}
});

test("mobile attachment validation, removal, send and authenticated download",async()=>{
  const page=await fixture(390,[
    {role:"user",content:"Make a weekly cleaning plan.",attachments:[{name:"kitchen.txt",size:96}]},
    {role:"assistant",content:"Here’s a plan for the kitchen.\n\n- Wipe the counters daily.\n- Clean out the fridge on Friday.",files:[{id:"file-1",name:"plan.md",size:9}],changes:["save"]}
  ]);
  try {
    const picker=page.locator('chatgpt-assist-panel input[type="file"]');
    const attach=name=>picker.setInputFiles({name,mimeType:"text/plain",buffer:Buffer.from("example")});
    const button=name=>page.getByRole("button",{name,exact:true});
    const download=page.waitForEvent("download");
    await button("Download plan.md").click();
    const file=await download;
    assert.equal(file.suggestedFilename(),"plan.md");
    assert.equal(await readFile(await file.path(),"utf8"),"# Kitchen");
    await attach("binary.exe");
    await page.getByRole("alert").waitFor();
    await attach("draft.txt");
    await button("Remove draft.txt").click();
    await attach("reminders.txt");
    await button("Remove reminders.txt").waitFor();
    await page.screenshot({path:"test-results/files.png"});
    await page.getByLabel("Chat options").click();
    await page.getByRole("radio",{name:"ChatGPT Dark"}).check();
    await page.getByLabel("Chat options").click();
    await page.screenshot({path:"test-results/files-dark.png"});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    const input=page.getByRole("textbox",{name:"Your message"});
    await input.fill("Summarize");
    await input.press("Enter");
    await page.waitForFunction(()=>sent.some(m=>m.operation==="send"));
    assert.deepEqual(await page.evaluate(()=>sent.find(m=>m.operation==="send").attachments),[{name:"reminders.txt",data:"ZXhhbXBsZQ=="}]);
    assert.equal(await button("Remove reminders.txt").count(),0);
  } finally {await page.close();}
});
async function settingsPage(width,provider="pending",admin=true,voiceEnabled=false) {
  const page=await browser.newPage({viewport:{width,height:840}});
  await page.goto(origin+"/chatgpt-assist/settings?entry=demo");
  await page.waitForFunction(()=>customElements.get("chatgpt-assist-panel"));
  await page.evaluate(({provider,admin,voiceEnabled})=>{
    const panel=document.createElement("chatgpt-assist-panel");
    document.body.append(panel);
    const server={entry_id:"demo",title:"Household assistant",provider};
    const model={name:"model",default:"example/vision",selector:{select:{options:[{label:"Example Vision",value:"example/vision"},{label:"Simple",value:"simple"},{label:"Fast",value:"fast"}]}}};
    const effort={name:"reasoning_effort",default:"default",selector:{select:{options:["default","low","high","ultra"].map(value=>({value,label:value==="default"?"Model default":value}))}}};
    const levels={efforts:JSON.stringify({"example/vision":["default","low","high","ultra"],simple:["default"],fast:["default","low"]})};
    const toggle=name=>({name,default:name==="control"});
    let stage="";
    const skillId="amzn1.ask.skill.example";
    const voice = window.voice={enabled:voiceEnabled,connected:voiceEnabled,revision:"one",notify:true,issue:"",devices:[],
      targets:[{value:"media_player.study",label:"Study Echo"}],activity:[]};
    panel.hass={user:{id:"example",is_admin:admin},connection:{},callWS:async(msg)=>{
      if(msg.operation==="history")return {messages:[{role:"assistant",content:"Saved conversation"}],busy:false};
      if(msg.operation!=="alexa")return {agents:provider==="pending"?[]:[server],servers:[server]};
      if(msg.speaker_action==="status"){
        if(window.statusOffline)throw Error();
        return voice;
      }
      if(msg.speaker_action==="disconnect" && msg.revision===voice.revision){
        voice.devices=[];voice.enabled=false;voice.connected=false;
        window.didDisconnect=true;
        return {message:"Alexa disconnected."};
      }
      window.speakerCall=msg;
      if(msg.speaker_action==="pair"){
        assertTarget(msg);
        voice.devices=[{value:"demo-key",target:msg.target,label:"Study Echo — paired",available:true}];
        voice.activity=[{at:1800000000,message:"Skill opened. Waiting for the question."}];
        return {message:"Echo paired."};
      }
      if(msg.speaker_action==="test"){assertTarget(msg);return {message:"Test sent."}}
      throw Error();
      function assertTarget(m){if(m.target!=="media_player.study"||m.speaker!=="demo-key")throw Error()}
    },
      callApi:async (method,url,data)=>{
        if(method==="DELETE")return;
        if(!admin)throw Error();
        if(data.handler)return {flow_id:"setup",menu_options:["connect","settings","review","alexa"]};
        if(data.next_step_id==="alexa")return {step_id:"alexa",
          description_placeholders:{endpoint:"/api/chatgpt_assist/alexa",external:"https://example.org/api/chatgpt_assist/alexa",configured:"",paired:"0"},
          data_schema:[{name:"enabled",default:voice.enabled},{name:"skill_id",default:voice.connected?skillId:""},
          {name:"user_id",default:voice.enabled?"voice":"",selector:{select:{options:[{label:"Echo user",value:"voice"}]}}},
          {name:"limit",default:450}]};
        if("enabled" in data && "skill_id" in data){
          window.voiceConfig=data;voice.enabled=data.enabled&&!window.rejectEnable;voice.connected=true;
          return {type:"abort",reason:"alexa_saved"};
        }
        if(data.next_step_id){
          stage=data.next_step_id;
          return {step_id:stage,description_placeholders:levels,data_schema:stage==="settings"?[model,effort,...["control","logs_access","history_access","administration"].map(toggle),{name:"automations",schema:[{name:"automation_ids",default:[]},{name:"new_automation_ids"},toggle("automation_apply")]},{name:"dashboards",schema:[{name:"dashboard_paths",default:[]}]},{name:"sensors",schema:[{name:"history_entity_ids",default:[]}]}]:[]};
        }
        if(data.provider==="codex"&&data.credentials==="begin-device-login"){
          return {step_id:"device",data_schema:[],description_placeholders:{code:"DEMO-1234"}};
        }
        if(data.action==="poll")return {step_id:"model",description_placeholders:levels,data_schema:[model,effort]};
        if(data.provider==="openrouter"&&data.credentials==="dummy"){
          return {step_id:"model",description_placeholders:levels,data_schema:[model,effort]};
        }
        if(data.model&&(!data.provider)){
          window.saved=data;
          return {type:"abort",reason:"connected"};
        }
        throw Error()
      }};
  },{provider,admin,voiceEnabled});
  return page
}
test("settings share the independent chat palette without reloading the form",async()=>{
  const page=await settingsPage(390,"openrouter");
  try{
    await page.getByText("Save changes").waitFor();
    await page.getByLabel("Reasoning effort",{exact:true}).selectOption("high");
    await page.getByLabel("Appearance",{exact:true}).selectOption("dark");
    assert.equal(await page.locator("header").filter({hasText:"Settings"}).evaluate(n=>getComputedStyle(n).backgroundColor),"rgb(33, 33, 33)");
    assert.equal(await page.getByLabel("Reasoning effort",{exact:true}).inputValue(),"high");
    await page.screenshot({path:"test-results/settings-dark.png"});
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await page.getByLabel("Appearance",{exact:true}).selectOption("light");
    assert.equal(await page.locator("header").filter({hasText:"Settings"}).evaluate(n=>getComputedStyle(n).backgroundColor),"rgb(255, 255, 255)");
  }finally{await page.close()}
});

test("Alexa guided setup, live pairing, speaker test and disable on mobile",async()=>{
 const page=await settingsPage(390,"codex");
 try{
   await page.getByRole("button",{name:"Alexa",exact:true}).click();
   await page.getByText("Enable & continue").waitFor();
   await page.screenshot({path:"test-results/alexa-setup.png",fullPage:true});
   await page.getByText("Enable & continue").click();
   await page.getByText(/Paste the skill ID/).waitFor();
   await page.getByLabel("Alexa skill ID",{exact:true}).fill(" amzn1.ask.skill.example ");
   await page.getByLabel("Home Assistant voice user").selectOption("voice");
   await page.getByText("Enable & continue").click();
   await page.getByText(/Waiting for a new Echo/).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.voiceConfig),{skill_id:"amzn1.ask.skill.example",user_id:"voice",enabled:true,limit:450});
   await page.evaluate(()=>window.voice.devices=[{value:"demo-key",code:"012345",label:"New Echo",target:null}]);
   await page.getByText("012345").waitFor({timeout:8000});
   await page.getByLabel("Alexa Media Player for 012345").selectOption("media_player.study");
   await page.getByText("Pair Echo",{exact:true}).click();
   await page.getByText("Test speaker").click();
   await page.getByText("Test sent.").waitFor();
   assert.equal(await page.evaluate(()=>window.speakerCall.speaker_action),"test");
   await page.screenshot({path:"test-results/alexa-connected.png",fullPage:true});
   assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
   await page.getByText("Disable voice access").click();
   await page.getByText("Enable & continue").waitFor();
   assert.equal(await page.evaluate(()=>window.voiceConfig.enabled),false);
 }finally{await page.close()}
});

test("Alexa stays manageable with missing configured placeholder and disconnect requires confirmation",async()=>{
 const page=await settingsPage(390,"codex",true,true);
 try{
   await page.getByRole("button",{name:"Alexa",exact:true}).click();
   await page.getByText("Voice enabled",{exact:true}).waitFor();
   await page.getByText("Disable voice access",{exact:true}).click();
   await page.getByText("Voice off",{exact:true}).waitFor();
   const disconnect=page.getByRole("button",{name:"Disconnect Alexa",exact:true});
   page.once("dialog", dialog=>dialog.dismiss());
   await disconnect.click();
   assert.equal(await page.evaluate(()=>!!window.didDisconnect),false);
   page.once("dialog", dialog=>dialog.accept());
   await disconnect.click();
   await page.getByText(/Alexa disconnected/).waitFor();
   assert.equal(await page.evaluate(()=>window.didDisconnect),true);
   assert.equal(await page.getByLabel("Alexa skill ID",{exact:true}).inputValue(),"");
   assert.equal(await disconnect.count(),0);
 }finally{await page.close()}
});

test("Alexa never claims an unverified enable succeeded",async()=>{
 const page=await settingsPage(1100,"codex");
 try{
   await page.evaluate(()=>window.rejectEnable=true);
   await page.getByRole("button",{name:"Alexa",exact:true}).click();
   await page.getByLabel("Alexa skill ID",{exact:true}).fill("amzn1.ask.skill.example");
   await page.getByLabel("Home Assistant voice user").selectOption("voice");
   await page.getByText("Enable & continue").click();
   await page.getByText(/Voice access is still off/).waitFor();
   assert.equal(await page.getByText("Voice settings saved.").count(),0);
   await page.evaluate(()=>window.statusOffline=true);
   await page.getByRole("button",{name:"Alexa",exact:true}).click();
   await page.getByText("Voice status unavailable").waitFor();
   assert.equal(await page.getByText("Voice off",{exact:true}).count(),0);
   await page.evaluate(()=>{window.statusOffline=false;window.voice.enabled=true});
   await page.getByText("Check again").click();
   await page.getByText(/Waiting for a new Echo/).waitFor();
 }finally{await page.close()}
});

test("phone sign-in opens the fixed verification page and polls without requesting tokens",async()=>{
 const page=await settingsPage(390);
 try{
   await page.getByRole("button",{name:"Sign in with device code"}).click();
   await page.getByText("DEMO-1234").waitFor();
   assert.equal(await page.getByRole("link",{name:/Open ChatGPT/}).getAttribute("href"),"https://auth.openai.com/codex/device");
   await page.screenshot({path:"test-results/device-login.png"});
   await page.getByLabel("Reasoning effort",{exact:true}).selectOption("low");
   await page.getByText("Save connection").click();
   await page.getByText("Saved",{exact:true}).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.saved),{model:"example/vision",reasoning_effort:"low"});
   assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 }finally{await page.close()}
});
test("setup isolates credentials, selects a provider and saves a verified model",async()=>{
 const page=await settingsPage(1220);
 try{
   await page.getByText("Use a desktop helper").waitFor();
   await page.screenshot({path:"test-results/chatgpt-setup.png"});
   await page.getByText("Use a desktop helper").click();
   await page.getByRole("button",{name:"Sign in with ChatGPT"}).waitFor();
   await page.getByText("Advanced · Import credential JSON").click();
   await page.getByLabel("Credential JSON").fill("never reuse");
   await page.getByRole("button",{name:/OpenRouter/}).click();
   assert.equal(await page.getByLabel("OpenRouter API key").inputValue(),"");
   await page.screenshot({path:"test-results/provider-setup.png"});
   await page.getByLabel("OpenRouter API key").fill("dummy");
   await page.getByText("Continue →").click();
   await page.getByLabel("Reasoning effort",{exact:true}).selectOption("low");
   await page.getByText("Save connection").click();
   await page.getByText("Saved",{exact:true}).waitFor();
   assert.deepEqual(await page.evaluate(()=>window.saved),{model:"example/vision",reasoning_effort:"low"});
   assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 }finally{await page.close()}
});
test("effort options follow the selected model for every connection",async()=>{
 for(const provider of ["codex","openrouter","chatgpt"]){
   const page=await settingsPage(390,provider);
   try{
     const effort=page.getByLabel("Reasoning effort",{exact:true});
     const model=page.getByLabel("Model",{exact:true});
     await effort.selectOption("ultra");
     await page.getByText(/Ultra can take longer/).waitFor();
     await model.selectOption("fast");
     assert.equal(await effort.inputValue(),"default");
     assert.equal(await effort.locator("option").count(),2);
     await effort.selectOption("low");
     await model.selectOption("example/vision");
     assert.equal(await effort.inputValue(),"low");
     await model.selectOption("simple");
     assert.equal(await effort.isDisabled(),true);
     assert.equal(await effort.inputValue(),"default");
     await model.selectOption("example/vision");
     await effort.selectOption("high");
     await page.getByText("Save changes").click();
     await page.getByText("Saved",{exact:true}).waitFor();
     assert.equal(await page.evaluate(()=>window.saved.reasoning_effort),"high");
   }finally{await page.close()}
 }
});
test("mobile setup, access controls and admin boundary",async()=>{
 for(const [width,provider,admin] of [[390,"pending",true],[1160,"openrouter",true],[390,"pending",false]]){
   const page=await settingsPage(width,provider,admin);
   try{
     if(!admin){await page.getByText("Administrator access required.").waitFor();continue}
     if(provider==="pending"){
       await page.getByRole("button",{name:/OpenRouter/}).click();
       await page.screenshot({path:"test-results/mobile-setup.png",fullPage:true});
     }else{
       await page.getByText("Save changes").waitFor();
       await page.screenshot({path:"test-results/model-access.png",fullPage:true});
       await page.getByText("Device control").click();
       await page.getByText("Save changes").click();
       await page.getByText("Saved",{exact:true}).waitFor();
       assert.equal(await page.evaluate(()=>window.saved.control),false);
     }
     assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
   }finally{await page.close()}
 }
});

test("sidebar and browser navigation switch the mounted settings panel back to chat",async()=>{
  for(const signal of ["location-changed","route"]){
    const page=await settingsPage(390,"openrouter");
    try{
      const save=page.getByText("Save changes");
      await save.waitFor();
      await page.evaluate(signal=>{
        window.panel=document.querySelector("chatgpt-assist-panel");
        history.pushState(null,"","/chatgpt-assist");
        if(signal==="route")window.panel.route={path:"/"};
        else window.dispatchEvent(new CustomEvent(signal));
      },signal);
      const chat=page.getByText("Saved conversation");
      await chat.waitFor({timeout:4000});
      assert.equal(await save.count(),0);
      const input=page.getByRole("textbox",{name:"Your message"});
      await input.fill("Draft");
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent("location-changed")));
      assert.equal(await input.inputValue(),"Draft");
      await page.goBack();
      await save.waitFor({timeout:4000});
      assert.equal(await input.isVisible(),false);
      await page.goForward();
      await chat.waitFor({timeout:4000});
      assert.equal(await page.evaluate(()=>window.panel===document.querySelector("chatgpt-assist-panel")),true);
    }finally{await page.close()}
  }
});

test("chat settings opens the selected service without passing credentials",async()=>{
  const page=await fixture(1000);
  try{
    await page.getByRole("button",{name:"Settings",exact:true}).click();
    await page.waitForURL("**/chatgpt-assist/settings?entry=account");
    assert.equal(new URL(page.url()).search,"?entry=account");
  }finally{await page.close()}
});
