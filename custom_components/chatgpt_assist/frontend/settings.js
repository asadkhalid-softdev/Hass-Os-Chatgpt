// Admin view. HA options flows manage service settings and an admin-only WebSocket handles speakers.
const css = /* css */ `
:host{display:block;min-height:100%;font:15px/1.5 system-ui,sans-serif}
*{box-sizing:border-box}button,input,select{font:inherit;color:inherit}button,select{cursor:pointer}a{color:var(--blue);text-underline-offset:3px}button,a{touch-action:manipulation}button{border:none;background:none;display:inline-flex;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;font-weight:550}button:hover{background:var(--tint)}button:disabled{opacity:.5;cursor:default}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
header{height:66px;background:var(--bg);border-bottom:1px solid var(--edge);display:flex;align-items:center;padding:0 4%;gap:16px;font-weight:600}header a{color:inherit;text-decoration:none;display:flex;align-items:center;gap:12px}header span{color:var(--muted);font-weight:400}svg{display:block;flex-shrink:0}
main{display:grid}aside{min-width:0}nav{display:grid;gap:4px;margin:20px 0}nav button{font-size:14px;color:var(--muted);font-weight:500;gap:12px;min-height:44px;text-align:left}nav button[aria-current=true]{background:var(--wash);color:var(--blue);font-weight:650}aside a{font-size:13px;display:inline-block;margin:8px 12px;color:var(--muted)}
h1,h2,h3,p{margin:0}h1{font-size:31px;letter-spacing:-1.1px;font-weight:670;line-height:1.24;margin-bottom:8px}h2{font-size:17px;font-weight:630;letter-spacing:-.3px}p,small{color:var(--muted);overflow-wrap:anywhere}small{display:block;font-size:13px;font-weight:400;margin-top:3px}p{font-size:14px}section{min-width:0}
.box{display:grid;min-width:0}.box[hidden]{display:none}
.providers{display:grid;grid-template-columns:1fr 1fr;gap:14px}.providers button{position:relative;display:grid;grid-template-columns:auto 1fr;gap:12px;justify-content:start;padding:19px 15px;border:1px solid var(--edge);border-radius:13px;text-align:left;min-width:0}
.providers button[aria-pressed=true]{border-color:var(--blue);box-shadow:inset 0 0 0 1px var(--blue);background:var(--wash)}.providers button:after{position:absolute;content:"";top:13px;right:13px;width:13px;height:13px;border-radius:50%;border:1px solid var(--edge)}.providers button[aria-pressed=true]:after{background:var(--blue);box-shadow:inset 0 0 0 3px var(--bg);border-color:var(--blue)}
.brand{border-radius:11px;width:42px;height:42px;display:grid;place-items:center;background:#126c56;color:white}.router{background:#242d44}
label,.label{font-weight:600;font-size:14px;display:block;min-width:0}input:not([type=checkbox]),select{font-size:15px;font-weight:400;background:var(--bg);border:1px solid var(--edge);border-radius:10px;padding:11px 12px;width:100%;min-width:0;color:inherit;margin-top:7px;min-height:44px}select{padding-right:25px;text-overflow:ellipsis}
ol{font-size:14px;margin:0;padding-left:22px}li+li{margin-top:8px}li::marker{font-weight:650;color:var(--muted)}
.help{display:flex;gap:10px;font-size:13px;align-items:flex-start;color:var(--muted)}.actions{display:flex;align-items:center;gap:12px;justify-content:flex-end;flex-wrap:wrap;border-top:1px solid var(--edge);padding-top:18px}.primary,.primary:hover{color:var(--bg);background:var(--blue);padding:11px 20px}.primary:hover{filter:brightness(.93)}.error{color:var(--danger,#b42318)}.notice:not(:empty){padding:12px 15px;margin-top:16px;border-radius:10px;background:var(--wash);font-size:14px}
.row{display:flex;justify-content:space-between;align-items:center;gap:14px;overflow-wrap:anywhere}.row input{flex-shrink:0}.switch{appearance:none;cursor:pointer;width:40px;height:23px;border-radius:24px;padding:3px;background:color-mix(in srgb,var(--muted) 62%,var(--bg));margin:0}.switch:checked{background:var(--blue)}.switch:before{display:block;content:"";background:white;border-radius:50%;height:17px;width:17px;transition:transform .15s}.switch:checked:before{transform:translateX(17px)}
details{border-top:1px solid var(--edge);padding-top:14px}summary{cursor:pointer;font-weight:600}details>div{display:grid;gap:12px;margin:14px 0}.scroll{max-height:210px;overflow:auto;display:grid;gap:8px}.scroll label{font-weight:400;overflow-wrap:anywhere}.scroll input{accent-color:var(--blue);margin-right:9px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:390px;overflow:auto;font:13px/1.6 monospace;background:var(--tint);padding:15px;border-radius:10px}
 :host{--bg:var(--paper,#fff);--muted:var(--dim,#626262);--edge:var(--line,#dedede);--blue:var(--ink,#171717);--wash:var(--soft,#f4f4f4);--tint:var(--assist-rail,#f9f9f9);color:var(--ink);background:var(--bg)}
main{grid-template-columns:clamp(240px,23vw,300px) minmax(0,1fr);gap:0;max-width:none;padding:0;min-height:calc(100dvh - 66px)}aside{background:var(--tint);padding:36px 20px}section{width:min(640px,calc(100% - 88px));margin:46px auto 68px}aside>label{padding:0 6px;font-size:13px;font-weight:500;color:var(--muted)}aside select{color:var(--ink);font-size:14px}
h1{font-size:27px;letter-spacing:-.9px;font-weight:620}.box{border:0;border-top:1px solid var(--edge);padding:22px 0;margin-top:24px;gap:19px;border-radius:0;box-shadow:none}.box h2{font-weight:570}.box h2:not(:first-child){margin-top:8px}.box>.row+.row{padding-top:16px;border-top:1px solid var(--edge)}.box a,.box>label{font-weight:500}
.providers button[aria-pressed=true]{background:var(--tint)}.brand{background:#168567}.router{background:#252525}.primary,.primary:hover{color:var(--bg);background:var(--ink);padding:12px 21px;border-radius:32px}.switch:checked{background:#108866}
.voice-stack,.voice-card{display:grid;min-width:0;gap:14px}.voice-stack>div:empty{display:none}.voice-card{padding:16px;border:1px solid var(--edge);border-radius:16px;overflow-wrap:anywhere}.voice-card details{font-size:14px}.voice-stack h2{margin:0!important}.voice-button{background:var(--wash);white-space:nowrap;border-radius:22px;font-size:13px;flex-shrink:0}.voice-button:hover{background:var(--edge)}.voice-badge{background:var(--wash);border-radius:20px;padding:6px 12px;font-size:13px;font-weight:600}.voice-code{font:600 24px monospace;letter-spacing:3px}.voice-disable{color:var(--danger,#b42318);justify-self:start}.voice-event{display:flex;align-items:baseline;gap:14px;font-size:14px}.voice-event time{white-space:nowrap;color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}.voice-card .row>div{min-width:0}.voice-stack .primary,details .primary{justify-content:center}.box input[readonly]{flex:1;min-width:0;margin:0;font:13px monospace}.voice-stack .notice{margin:0}
header .theme-picker{width:auto;margin:0 0 0 auto;padding:7px 10px;min-height:36px;font-size:13px;border-radius:20px;max-width:45vw;background:var(--bg);color:var(--ink)}
@media(max-width:480px){header{gap:7px}header>span{display:none}header .theme-picker{font-size:12px;padding:6px}}
@media(max-width:800px){main{display:block;min-height:auto}section{width:auto;margin:22px auto;padding:0 20px;max-width:660px}nav{display:flex;flex-wrap:wrap;margin:8px 0 0;justify-content:center}nav button{white-space:nowrap;gap:6px;padding:7px 10px;min-height:36px;font-size:13px}aside{padding:12px 15px}aside a{display:none}header{height:54px}.box{padding:16px 0;gap:14px;margin-top:16px}h1{font-size:24px}aside>label{display:flex;align-items:center;gap:12px}aside select{margin:0;flex:1;min-height:38px;padding:7px 10px}}
@media(max-width:570px){.providers{grid-template-columns:1fr;gap:9px}.providers button{padding:10px 12px}.providers button:after{top:calc(50% - 7px)}header{font-size:14px}.actions .primary{flex:1;justify-content:center}.actions{padding-top:14px}nav{display:grid;grid-template-columns:1fr 1fr}nav button{justify-content:flex-start}.help{font-size:12px}aside:has(button:disabled) nav{display:none}section{margin-top:16px}h2{font-size:16px}}`;
const paths = {
  back: "M20 12H4m7-7-7 7 7 7",
  connect: "M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4",
  settings: "M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z",
  alexa: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4",
  review: "M5 3h14v18H5zM8 8h8m-8 4h4m-4 4 2 2 5-5",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  chatgpt: "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2zM8 9h8m-8 4h5",
  openrouter: "M2 12h3c6 0 5-7 12-7h4m-4-3 4 3-4 3M5 12c6 0 5 7 12 7h4m-4-3 4 3-4 3",
};
function icon(name, size = 19) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 24 24",
    width: size,
    height: size,
    fill: "none",
    stroke: "currentColor",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "stroke-width": 1.8,
    "aria-hidden": true,
  }))
    svg.setAttribute(k, v);
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function button(text, fn, cls) {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function link(text, url) {
  const a = el("a", text);
  a.href = url;
  if (url.startsWith("https:")) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}
function select(items, value) {
  const s = el("select");
  for (const i of items) s.add(new Option(i.label, i.value));
  if (value != null) s.value = value;
  return s;
}
const endpoint = "config/config_entries/options/flow";
const labels = {
  connect: "Connection",
  settings: "Model & access",
  alexa: "Alexa",
  review: "Review changes",
};
const errors = {
  device_offline: "Install and start ChatGPT Assist Device Login in Home Assistant Apps, then try again.",
  device_plan: "Use a personal ChatGPT Plus or Pro account for device login.",
  device_expired: "Device sign-in expired. Start a new sign-in.",
  device_cancelled: "Device sign-in cancelled.",
  device_login: "Check device code access in ChatGPT security settings, then try again.",
  device_busy: "The device login app is busy. Please try again.",
  device_signed_out: "The Codex session is unavailable. Connect a new service.",
  device_models: "No text and vision models were found for this account.",
  device_server: "The Codex app could not complete the request. Check that the app is running.",
  invalid_auth: "Check the selected provider and paste fresh credentials.",
  no_models: "No models with text and image input were found. Check your account permissions.",
  cannot_connect: "Could not refresh the provider. Check your network and credentials.",
  pair_failed: "Sign-in expired or failed. Try again in this tab.",
  models_unavailable: "No eligible ChatGPT models could be loaded. Check your plan and connection.",
  router_offline: "OpenRouter is unavailable. Check your connection or replace the key.",
  invalid_automation_id: "Use letters, numbers, underscores or hyphens for automation IDs.",
  invalid_reasoning_effort: "Select an available reasoning effort.",
  unsupported_reasoning_effort: "Choose a supported reasoning effort.",
  already_configured: "This ChatGPT account is already connected.",
  no_proposals: "No changes to review. Ask the assistant to prepare a change first.",
};
export function setup(host, hass, servers, requested, themePicker) {
  const root = host.attachShadow({ mode: "open" });
  const server = servers.find((s) => s.entry_id === requested) || (!requested && servers[0]);
  const top = el("header"),
    back = link(
      "ChatGPT Assist",
      "/chatgpt-assist" + (server ? "?entry=" + encodeURIComponent(server.entry_id) : ""),
    );
  back.prepend(icon("back"));
  top.append(back, el("span", "/"), el("span", "Settings"));
  if (themePicker) top.append(themePicker);
  root.append(el("style", css), top);
  const main = el("main"),
    rail = el("aside"),
    nav = el("nav"),
    section = el("section");
  root.append(main);
  main.append(rail, section);
  const services = link("Manage services ↗", "/config/integrations/integration/chatgpt_assist");
  if (!server) {
    rail.append(services);
    section.append(el("h1", "Service unavailable"), el("p", "Open an active service from the integration."));
    return { dispose() {} };
  }
  const chooser = select(
    servers.map((s) => ({ value: s.entry_id, label: s.title })),
    server.entry_id,
  );
  chooser.onchange = () =>
    location.assign("/chatgpt-assist/settings?entry=" + encodeURIComponent(chooser.value));
  const name = el("label", "Service");
  name.append(chooser);
  rail.append(name, nav, services);
  const device = server.provider === "codex";
  const pending = server.provider === "pending",
    router = server.provider === "openrouter";
  let provider = router ? "openrouter" : "chatgpt",
    flow = null,
    version = 0,
    active,
    disposed = false;
  let deviceTimer, voiceTimer;
  let pairing = null;
  function beginPairing(launch) {
    if (location.protocol !== "https:") {
      info("Open Home Assistant over HTTPS to sign in.", true);
      return;
    }
    const ticket = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
    pairing = { ticket, until: Date.now() + 300000 };
    if (launch) {
      const a = link("", "chatgpt-assist://pair/" + Date.now() + "/" + ticket);
      a.click();
    }
    request({ provider: "chatgpt", credentials: "begin-local-pairing" });
  }
  async function waitForCallback(id, url) {
    const session = pairing;
    const endpoint = "http://127.0.0.1:14551/pair";
    const options = {
      method: "POST",
      headers: { "X-Pair": session.ticket, "Content-Type": "application/json" },
      body: JSON.stringify(url),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    };
    const began = Date.now();
    let ready = false;
    session.cancel = () => {
      if (ready)
        fetch(endpoint, { ...options, body: JSON.stringify("cancel"), keepalive: true }).catch(() => {});
    };
    while (version === id && pairing === session && Date.now() < session.until) {
      try {
        const res = await fetch(endpoint, { ...options, signal: AbortSignal.timeout(6000) });
        if (version !== id || pairing !== session) return;
        if (res.status === 202) {
          if (!ready) info("Confirm your Home Assistant address in the helper, then sign in with ChatGPT.");
          ready = true;
        } else if (res.status === 200) {
          const value = await res.json();
          if (version !== id || pairing !== session) return;
          pairing = null;
          if (value.cancelled) {
            info("Sign-in cancelled. Return to connection settings to try again.", true);
            return;
          }
          return request({ credentials: JSON.stringify(value) });
        } else break;
      } catch {
        if (!ready && Date.now() - began > 24000) break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }
    if (version === id)
      info(
        ready
          ? "Sign-in timed out. Start again."
          : "Helper unavailable. Install the latest helper, allow local network access or use Advanced.",
        true,
      );
  }
  function reset() {
    clearTimeout(deviceTimer);
    clearTimeout(voiceTimer);
    pairing?.cancel?.();
    pairing = null;
    version++;
    if (flow) hass.callApi("DELETE", endpoint + "/" + flow).catch(() => {});
    flow = null;
  }
  function dispose() {
    disposed = true;
    reset();
    root.replaceChildren();
    window.removeEventListener("pagehide", dispose);
  }
  window.addEventListener("pagehide", dispose);
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted && disposed) location.reload();
    },
    { once: true },
  );
  const notice = el("div", "", "notice");
  notice.setAttribute("role", "status");
  const box = el("div", "", "box");
  function info(text, bad = false) {
    notice.className = "notice" + (bad ? " error" : "");
    notice.textContent = text;
    if (bad) notice.scrollIntoView({ block: "nearest" });
  }
  function head(title, subtitle) {
    box.hidden = false;
    section.replaceChildren(el("h1", title), el("p", subtitle), notice, box);
    box.replaceChildren();
    info("");
  }
  function actions(title, fn, secondary) {
    const row = el("div", "", "actions");
    if (secondary) row.append(secondary);
    row.append(button(title, fn, "primary"));
    box.append(row);
  }
  function show(tab) {
    reset();
    active = tab;
    nav.replaceChildren();
    for (const [key, title] of Object.entries(labels)) {
      const b = button(title, () => show(key));
      b.prepend(icon(key));
      b.setAttribute("aria-current", String(key === tab));
      b.disabled = pending && key !== "connect";
      nav.append(b);
    }
    if (tab === "connect" && !pending && !router) {
      head(
        "Connection",
        device
          ? "This service uses your ChatGPT subscription through the Codex app."
          : "This service uses your ChatGPT account.",
      );
      box.append(
        el("h2", device ? "ChatGPT · Device login" : "ChatGPT connected"),
        el(
          "p",
          "To use another provider without sharing chat history or permissions, add a separate service.",
        ),
        services.cloneNode(true),
      );
      return;
    }
    head(labels[tab], "Loading service settings…");
    request();
  }
  async function request(values, savedVoice) {
    const id = ++version;
    box.inert = true;
    chooser.disabled = true;
    nav.inert = true;
    clearTimeout(deviceTimer);
    clearTimeout(voiceTimer);
    if (values?.action !== "poll") info(values ? "Checking…" : "");
    try {
      if (!flow) {
        const menu = await hass.callApi("POST", endpoint, { handler: server.entry_id });
        if (id !== version) {
          if (menu.flow_id) hass.callApi("DELETE", endpoint + "/" + menu.flow_id).catch(() => {});
          return;
        }
        flow = menu.flow_id;
        if (!flow || !menu.menu_options.includes(active)) throw Error();
      }
      const step = await hass.callApi("POST", endpoint + "/" + flow, values || { next_step_id: active });
      if (id !== version || disposed) return;
      const reason = step.reason,
        desc = step.description_placeholders || {};
      if (step.type === "abort" || step.type === "create_entry") {
        flow = null;
        if (reason === "alexa_saved") {
          return await request(undefined, values.enabled ? "enabled" : "disabled");
        }
        const saved =
          step.type === "create_entry" ||
          ["connected", "configuration_applied", "configuration_restored"].includes(reason);
        head(
          saved ? "Saved" : labels[active],
          saved
            ? "Your changes are saved in Home Assistant."
            : errors[reason] || "Reopen this service and try again.",
        );
        if (saved) {
          box.append(link("Open chat →", back.href), link("Back to service settings", location.href));
        } else actions("Back to connection", () => show("connect"));
        return;
      }
      box.hidden = false;
      const fields = {},
        data = {};
      function collect(list, target) {
        for (const f of list) {
          if (f.schema) {
            target[f.name] = {};
            collect(f.schema, target[f.name]);
            continue;
          }
          const initial = f.description?.suggested_value ?? f.suggested_value ?? f.default;
          if (initial !== undefined) target[f.name] = initial;
          fields[f.name] = {
            choices: f.selector?.select?.options || [],
            get value() {
              return target[f.name];
            },
            set value(x) {
              if (x === "") delete target[f.name];
              else target[f.name] = x;
            },
          };
        }
      }
      collect(step.data_schema || [], data);
      function dropdown(key, title, optional = false) {
        const field = fields[key];
        if (!field) return;
        const label = el("label", title);
        const input = select(
          optional ? [{ label: "No change", value: "" }, ...field.choices] : field.choices,
          field.value,
        );
        input.onchange = () => (field.value = input.value);
        if (input.value) field.value = input.value;
        input.setAttribute("aria-label", title);
        label.append(input);
        box.append(label);
        return input;
      }
      function models() {
        const search = el("input");
        search.type = "search";
        search.placeholder = "Filter by model or provider";
        search.setAttribute("aria-label", "Filter models");
        const options = fields.model.choices;
        if (options.length > 6) box.append(search);
        const input = dropdown("model", "Model");
        const status = el("small");
        function statusText() {
          const item = options.find((o) => o.value === input.value);
          status.textContent = !item
            ? "Choose a matching model."
            : item.label.endsWith(" · Chat only")
              ? "No tool calls. Device actions, file creation and memory changes are unavailable."
              : "Text and image input · " +
                options.length +
                " compatible model" +
                (options.length === 1 ? "" : "s");
        }
        search.oninput = () => {
          const matches = options.filter((o) =>
            (o.label + " " + o.value).toLowerCase().includes(search.value.toLowerCase()),
          );
          input.replaceChildren(...matches.map((o) => new Option(o.label, o.value)));
          input.value = fields.model.value;
          statusText();
          showEfforts();
        };
        input.addEventListener("change", statusText);
        statusText();
        input.parentNode.append(status);
        const effort = dropdown("reasoning_effort", "Reasoning effort");
        const levels = JSON.parse(desc.efforts || "{}");
        const hint = el("small");
        hint.setAttribute("role", "status");
        function showEfforts() {
          if (!effort) return;
          const field = fields.reasoning_effort;
          const allowed = levels[input.value] || ["default"];
          const choices = field.choices.filter((choice) => allowed.includes(choice.value));
          effort.replaceChildren(...choices.map((o) => new Option(o.label, o.value)));
          effort.disabled = choices.length <= 1;
          if (!input.value) {
            hint.textContent = "Select a model to see available levels.";
            return;
          }
          const reset = !allowed.includes(field.value);
          if (reset) field.value = "default";
          effort.value = field.value;
          hint.textContent =
            (reset ? "Reset to Model default. " : "") +
            (effort.disabled
              ? "No custom levels reported for this model." +
                (device ? " Check for updates to ChatGPT Assist Device Login." : "")
              : field.value === "ultra"
                ? "Ultra can take longer and use more of your allowance. Voice requests may time out."
                : "Lower effort usually replies faster. Higher effort may use more of your allowance.");
        }
        if (effort) {
          effort.parentNode.append(hint);
          input.addEventListener("change", showEfforts);
          effort.addEventListener("change", showEfforts);
          showEfforts();
        }
      }
      function toggle(key, title, detail, where = box) {
        if (!fields[key]) return;
        const row = el("label", "", "row"),
          text = el("span", title),
          c = el("input", "", "switch");
        c.type = "checkbox";
        c.checked = !!fields[key].value;
        c.onchange = () => (fields[key].value = c.checked);
        text.append(el("small", detail));
        row.append(text, c);
        where.append(row);
      }
      function text(key, title, where = box) {
        const label = el("label", title),
          input = el("input");
        input.value = fields[key].value ?? "";
        if (key === "limit") {
          input.type = "number";
          input.min = 200;
          input.max = 1000;
        }
        input.oninput = () => (fields[key].value = key === "limit" ? Number(input.value) : input.value);
        label.append(input);
        where.append(label);
      }
      function group(key, title, more) {
        const f = fields[key],
          d = el("details"),
          body = el("div"),
          summary = el("summary"),
          list = el("div", "", "scroll");
        const selected = new Set(f.value || []);
        const sync = () => {
          f.value = [...selected];
          summary.textContent = title + " · " + selected.size + " selected";
        };
        sync();
        d.append(summary, body);
        box.append(d);
        more?.(body);
        const search = el("input");
        search.type = "search";
        search.placeholder = "Filter " + title.toLowerCase();
        search.setAttribute("aria-label", search.placeholder);
        function render() {
          list.replaceChildren();
          for (const opt of f.choices.filter((o) =>
            (o.label + " " + o.value).toLowerCase().includes(search.value.toLowerCase()),
          )) {
            const label = el("label", opt.label),
              c = el("input");
            c.type = "checkbox";
            c.checked = selected.has(opt.value);
            c.onchange = () => {
              if (c.checked) selected.add(opt.value);
              else selected.delete(opt.value);
              sync();
            };
            label.prepend(c);
            list.append(label);
          }
          if (!list.childElementCount) list.append(el("small", "No matches"));
        }
        search.oninput = render;
        d.ontoggle = () => {
          if (d.open) render();
        };
        const tools = el("div");
        tools.append(
          button("Select visible", () =>
            list.querySelectorAll("input:not(:checked)").forEach((c) => c.click()),
          ),
          button("Clear all", () => {
            selected.clear();
            sync();
            render();
          }),
        );
        body.append(search, tools, list);
      }
      const submit = () =>
        fields.model && !box.querySelector("select")?.value
          ? info("Select a model first.", true)
          : request(data);
      switch (step.step_id) {
        case "device": {
          if (values?.action !== "poll") {
            head(
              "Authorize this service",
              "Keep this tab open. Enter this one-time code on OpenAI’s device page.",
            );
            const code = el("strong", desc.code);
            code.style.cssText =
              "font:600 26px monospace;letter-spacing:2px;user-select:all;overflow-wrap:anywhere";
            const row = el("div", "", "row");
            const copy = button("Copy code", async () => {
              try {
                await navigator.clipboard.writeText(desc.code);
                copy.textContent = "Copied";
              } catch {
                info("Select the code to copy it.", true);
              }
            });
            row.append(code, copy);
            const open = link("Open ChatGPT ↗", "https://auth.openai.com/codex/device");
            open.style.cssText =
              "border-radius:26px;background:var(--ink);color:var(--bg);text-align:center;padding:12px;text-decoration:none";
            box.append(
              row,
              open,
              el(
                "p",
                "Only enter a code you requested here. Return to this tab after approval to choose a model.",
              ),
            );
            const cancel = button("Cancel", () => request({ action: "cancel" }));
            cancel.style.justifyContent = "center";
            box.append(cancel);
            info("Waiting for authorization…");
          }
          deviceTimer = setTimeout(() => {
            if (version === id && !disposed) request({ action: "poll" });
          }, 3000);
          break;
        }
        case "pair":
          head(
            "Waiting for ChatGPT",
            "Keep this tab open. Your available models will appear here after sign-in.",
          );
          box.append(
            el("h2", "Check your browser"),
            el(
              "p",
              "Allow the sign-in helper to open and grant local network access if asked. Only approve the request if the displayed address matches this site.",
            ),
            el("strong", location.origin),
          );
          actions("Cancel", () => show("connect"));
          waitForCallback(id, desc.authorize);
          break;
        case "connect": {
          head(
            pending ? "Connect your assistant" : "Replace API key",
            pending
              ? "Choose where this service sends messages and attachments."
              : "Your existing key stays active until you save the replacement.",
          );
          function choose(next) {
            provider = next;
            box.replaceChildren();
            const cards = el("div", "", "providers");
            if (pending) {
              box.append(el("h2", "Provider"), cards);
              for (const [key, title, detail] of [
                ["chatgpt", "ChatGPT", "Use your subscription"],
                ["openrouter", "OpenRouter", "Use an API key"],
              ]) {
                const b = button("", () => {
                    if (key !== provider) choose(key);
                  }),
                  badge = el("span", "", "brand" + (key === "openrouter" ? " router" : ""));
                badge.append(icon(key, 25));
                const titleEl = el("span", title);
                titleEl.append(el("small", detail));
                b.append(badge, titleEl);
                b.setAttribute("aria-pressed", String(key === provider));
                cards.append(b);
              }
            }
            const or = provider === "openrouter";
            if (!or) {
              const guide = el("div");
              guide.style.cssText =
                "display:grid;gap:12px;border-bottom:1px solid var(--edge);padding-bottom:22px";
              const launch = button(
                "Sign in with device code",
                () => request({ provider: "codex", credentials: "begin-device-login" }),
                "primary",
              );
              launch.prepend(icon("chatgpt"));
              launch.style.justifyContent = "center";
              const install = el("p");
              install.append(
                "First time? ",
                link(
                  "Add the apps repository ↗",
                  "https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fasadkhalid-softdev%2FHass-Os-Chatgpt",
                ),
                ", then install and start ChatGPT Assist Device Login on Home Assistant OS.",
              );
              guide.append(
                el("h2", "Sign in from your phone"),
                el(
                  "p",
                  "Use the Codex allowance on a personal ChatGPT Plus or Pro plan. No API key or desktop helper.",
                ),
                launch,
                install,
                el(
                  "small",
                  "Enable device code login in ChatGPT security settings. Requests pause if included usage cannot be confirmed or Codex reports available credits.",
                ),
              );
              box.append(guide);
            }
            const desktop = el("details");
            if (or) box.append(el("h2", "Connect OpenRouter"));
            else {
              desktop.append(el("summary", "Use a desktop helper"));
              box.append(desktop);
            }
            const ol = el("ol"),
              li = el("li");
            if (or) {
              li.append(
                link("Create a key in OpenRouter ↗", "https://openrouter.ai/settings/keys"),
                ". Set a spending limit.",
              );
              ol.append(li, el("li", "Paste the key here. OpenRouter bills usage separately."));
            } else {
              const repo = "https://github.com/asadkhalid-softdev/Hass-Os-Chatgpt";
              desktop.append(
                el("p", "Approve access in your browser. This tab will automatically load your models."),
              );
              const sign = button("Sign in with ChatGPT", () => beginPairing(true), "primary");
              sign.prepend(icon("chatgpt"));
              sign.style.justifyContent = "center";
              desktop.append(sign);
              const guide = el("div");
              guide.append(el("h2", "First time here?"));
              const windows = el("p");
              windows.append(
                link(
                  "Download the Windows helper ↗",
                  repo + "/releases/download/v0.14.0/ChatGPT-Assist-Login.exe",
                ),
                ", run it once and choose Yes to register sign-in links for this user.",
              );
              const portable = el("p");
              portable.append(
                "On macOS or Linux, ",
                link("start the helper ↗", repo + "#connect-your-chatgpt-account"),
                " with ",
                el("code", "--listen"),
                ", then choose the option below.",
              );
              guide.append(
                windows,
                portable,
                button("Use a running helper →", () => beginPairing(false)),
              );
              guide.style.cssText = "display:grid;gap:10px";
              desktop.append(guide);
            }
            const manual = el("details"),
              body = el("div");
            if (or) box.append(ol);
            else {
              manual.append(el("summary", "Advanced · Import credential JSON"), body);
              body.append(
                el(
                  "p",
                  "Choose No when launching the Windows helper or run the Python helper with --manual. Sign in, select Copy credentials and paste below.",
                ),
              );
              desktop.append(manual);
            }
            const container = or ? box : body;
            const label = el("label", or ? "OpenRouter API key" : "Credential JSON"),
              secret = el("input");
            secret.type = "password";
            secret.placeholder = or ? "sk-or-…" : "Paste the complete JSON";
            secret.autocomplete = "off";
            secret.spellcheck = false;
            label.append(secret);
            container.append(label);
            const hint = el(
              "div",
              "Home Assistant stores your credentials. Use HTTPS and clear your clipboard.",
              "help",
            );
            hint.prepend(icon("lock", 17));
            container.append(hint);
            const send = () => {
              const value = secret.value.trim();
              if (!value) {
                secret.focus();
                info("Paste credentials to continue.", true);
                return;
              }
              secret.value = "";
              request({ provider, credentials: value });
            };
            secret.onkeydown = (e) => {
              if (e.key === "Enter") send();
            };
            if (or) actions("Continue →", send);
            else body.append(button("Import credentials", send, "primary"));
          }
          choose(provider);
          break;
        }
        case "model":
          head("Choose a model", "Only models that accept both text and images are shown.");
          models();
          actions(
            "Save connection",
            submit,
            button("Back", () => show("connect")),
          );
          break;
        case "settings":
          head("Model & access", "Choose what " + server.title + " can see and do.");
          box.append(el("h2", device ? "ChatGPT · Codex" : router ? "OpenRouter" : "ChatGPT"));
          models();
          box.append(el("h2", "Permissions"));
          toggle("control", "Device control", "Allow actions on entities exposed to Assist.");
          if (!router && !device)
            toggle("web_search", "Internet search", "Send web queries through ChatGPT.");
          toggle("history_access", "Sensor history", "Read past values for selected sensors.");
          toggle(
            "logs_access",
            "Administrator logs",
            "Send requested log data to the provider. Logs can contain private information.",
          );
          toggle(
            "administration",
            "Configuration access",
            "Restricts this service to administrators and prevents Alexa access.",
          );
          group("history_entity_ids", "Sensors");
          group("automation_ids", "Automations", (body) => {
            toggle(
              "automation_apply",
              "Apply automation edits directly",
              "Skip manual review for authorized automation changes.",
              body,
            );
            text("new_automation_ids", "New automation IDs, separated by commas", body);
          });
          group("dashboard_paths", "Dashboards");
          if (desc.discovery_notice) box.append(el("small", desc.discovery_notice));
          actions(
            "Save changes",
            submit,
            button("Reset", () => show(active)),
          );
          break;
        case "alexa": {
          const current = () => !disposed && id === version && active === "alexa";
          const call = (action, attrs = {}) =>
            hass.callWS({
              type: "chatgpt_assist/sidebar",
              operation: "alexa",
              entry_id: server.entry_id,
              speaker_action: action,
              ...attrs,
            });
          let initial;
          try {
            initial = await call("status");
            if (typeof initial?.enabled !== "boolean" || !Array.isArray(initial.devices)) throw Error();
          } catch {
            if (!current()) return;
            head("Alexa", "Voice status unavailable");
            info(
              "Could not verify the saved Alexa connection. Check your connection. If you just updated, restart Home Assistant Core and refresh this page.",
              true,
            );
            actions("Check again", () => show("alexa"));
            return;
          }
          if (!current()) return;
          const enabled = initial.enabled;
          const connected = initial.connected ?? (enabled || !!fields.skill_id.value);
          let revision = initial.revision;
          head(
            "Alexa",
            enabled
              ? "Manage the Echos that can use " + server.title + "."
              : "Connect an Amazon skill, then pair each Echo that can use this service.",
          );
          if (savedVoice === "enabled") {
            if (!enabled) info("Voice access is still off. Check the selected service and try again.", true);
            else
              info(
                initial.devices.some((item) => item.target)
                  ? "Voice enabled. Your paired Echos are listed below."
                  : "Voice enabled. Open the skill on your Echo to hear its pairing code.",
              );
          } else if (savedVoice === "disabled") {
            info(
              enabled
                ? "Voice access is still on. Try disabling it again."
                : "Voice access disabled. Pairings are saved.",
              enabled,
            );
          } else if (savedVoice === "disconnected") {
            info(
              connected
                ? "The connection is still present. Refresh and try again."
                : "Alexa disconnected. You can connect a new skill.",
              connected,
            );
          }
          const doc = "https://github.com/asadkhalid-softdev/Hass-Os-Chatgpt/blob/main/docs/ALEXA.md";
          const header = el("div", "", "row");
          const badge = el("span", enabled ? "Voice enabled" : "Voice off", "voice-badge");
          header.append(badge, link("Setup guide ↗", doc));
          box.append(header);
          const live = el("div", "", "voice-stack");
          const status = el("div");
          const speakers = el("div", "", "voice-stack");
          const activity = el("div", "", "voice-stack");
          const warning = (message) => el("div", message, "notice error");
          if (connected) {
            live.append(status, speakers, activity);
            box.append(live);
            status.append(el("small", "Checking voice access and speakers…"));
          }
          if (desc.blocked) {
            box.append(
              warning(
                "Configuration access blocks Alexa. Use a separate service or turn it off in Model & access.",
              ),
              button("Open Model & access", () => show("settings")),
            );
          }
          const config = el("details");
          config.open = !enabled || !!desc.failure || !!initial.issue;
          const form = el("div");
          config.append(el("summary", enabled ? "Skill & voice settings" : "1. Connect your skill"), form);
          box.append(config);
          const address = el("input");
          address.readOnly = true;
          address.value = desc.external || desc.endpoint;
          address.setAttribute("aria-label", "HTTPS endpoint");
          const copy = button(
            desc.external ? "Copy" : "Copy path",
            async () => {
              try {
                await navigator.clipboard.writeText(address.value);
                copy.textContent = "Copied";
              } catch {
                address.select();
                info("Copy the selected text.");
              }
            },
            "voice-button",
          );
          const endpointRow = el("div", "", "row");
          endpointRow.append(address, copy);
          form.append(el("h2", "HTTPS endpoint"), endpointRow);
          const help = el("p");
          help.append(
            "In the ",
            link("Alexa Developer Console ↗", "https://developer.amazon.com/alexa/console/ask"),
            desc.external
              ? ", set your skill’s HTTPS endpoint to the address above. Verify it works outside your home."
              : ", set your skill’s HTTPS endpoint to your public Home Assistant URL followed by this path.",
          );
          form.append(help);
          text("skill_id", "Alexa skill ID", form);
          const skill = form.querySelector("input:not([readonly])");
          skill.placeholder = "amzn1.ask.skill.…";
          skill.autocomplete = "off";
          skill.spellcheck = false;
          form.append(
            el("small", "On the console’s skills list, choose Copy Skill ID for your custom skill."),
          );
          const voiceUsers = fields.user_id.choices.filter((o) => o.value);
          const voice = select(
            [{ label: "Choose an account", value: "" }, ...voiceUsers],
            fields.user_id.value,
          );
          const owner = el("label", "Home Assistant voice user");
          owner.append(voice);
          form.append(
            owner,
            el(
              "small",
              "Choose a dedicated non-administrator. Anyone near a paired Echo can use its permissions and shared chat history.",
            ),
          );
          if (!voiceUsers.length)
            form.append(
              warning(
                "No eligible accounts. Create a non-administrator user in Settings → People, then reopen Alexa.",
              ),
            );
          text("limit", "Spoken character limit", form);
          const budget = form.querySelector('input[type="number"]');
          budget.min = 200;
          budget.max = 1000;
          form.append(el("small", "200–1,000 characters. The default is 450."));
          const storeSettings = (enable) => {
            const skillId = skill.value.trim();
            if (enable && !/^amzn1\.ask\.skill\.[a-zA-Z0-9-]+$/.test(skillId))
              return info("Paste the skill ID beginning with amzn1.ask.skill.", true);
            if (enable && !voice.value) return info("Choose a non-administrator voice user.", true);
            if (enable && (!budget.value || !budget.checkValidity()))
              return info("Enter a whole number between 200 and 1,000.", true);
            if (
              enable &&
              desc.paired !== "0" &&
              skillId !== original.skill_id &&
              !window.confirm("Changing the skill ID removes all current speaker pairings. Continue?")
            )
              return;
            request(
              enable
                ? { enabled: true, skill_id: skillId, user_id: voice.value, limit: Number(budget.value) }
                : { ...original, enabled: false },
            );
          };
          const original = {
            skill_id: fields.skill_id.value || "",
            user_id: fields.user_id.value || "",
            limit: fields.limit.value,
          };
          const save = button(
            enabled ? "Save settings" : "Enable & continue",
            () => storeSettings(true),
            "primary",
          );
          save.disabled = !!desc.blocked || !voiceUsers.length;
          form.append(save);
          if (!connected) {
            box.append(
              el("h2", "2. Pair your Echo"),
              el(
                "p",
                "After you enable the skill, open it on your Echo. Its six-digit code will appear here.",
              ),
            );
            break;
          }
          const controls = el("div", "", "voice-stack");
          if (enabled) {
            controls.append(
              button("Disable voice access", () => storeSettings(false), "voice-disable"),
              el("small", "Pause Alexa and keep this skill and its Echo pairings."),
            );
          }
          const disconnect = button(
            "Disconnect Alexa",
            async () => {
              if (running || !current()) return;
              if (
                !window.confirm(
                  "Disconnect Alexa from " +
                    server.title +
                    "? This removes its saved skill, Amazon account link and all Echo pairings. Your assistant and chat history stay in place.",
                )
              )
                return;
              running = true;
              ++sequence;
              clearTimeout(voiceTimer);
              box.inert = true;
              info("Disconnecting Alexa…");
              try {
                await call("disconnect", { revision });
                if (!current()) return;
                reset();
                await request(undefined, "disconnected");
              } catch (error) {
                if (current()) {
                  info(
                    error?.message || "Could not disconnect Alexa. Reopen Alexa settings and try again.",
                    true,
                  );
                  running = false;
                  box.inert = false;
                  refresh();
                }
              }
            },
            "voice-disable",
          );
          if (revision) {
            controls.append(
              disconnect,
              el(
                "small",
                "Remove this service’s Alexa account link, skill settings and all paired Echos. Your chats and ChatGPT connection stay in place.",
              ),
            );
          } else {
            controls.append(warning("Restart Home Assistant Core after updating to use Disconnect Alexa."));
          }
          box.append(controls);
          let previous,
            running = false,
            sequence = 0;
          const act = async (action, item, target) => {
            if (running) return;
            if (action === "unpair" && !window.confirm("Unpair this Echo and revoke its voice access?"))
              return;
            running = true;
            speakers.inert = true;
            ++sequence;
            clearTimeout(voiceTimer);
            info(action === "test" ? "Sending a short spoken test…" : "Saving speaker…");
            try {
              const reply = await call(action, { speaker: item.value, target });
              if (current()) info(reply.message);
            } catch (error) {
              if (current())
                info(error?.message || "Could not update this speaker. Check Alexa Media Player.", true);
            } finally {
              running = false;
              speakers.inert = false;
              if (current()) refresh(undefined, action !== "test");
            }
          };
          function renderSpeakers(state) {
            const paired = state.devices.filter((d) => d.target);
            const pending = state.devices.filter((d) => !d.target);
            const heading = el("div", "", "row");
            heading.append(
              el("h2", "Paired Echos · " + paired.length),
              button("Refresh", () => refresh(), "voice-button"),
            );
            speakers.replaceChildren(heading);
            function picker(item, parent) {
              const list = select(
                [{ label: "Choose the matching speaker", value: "" }, ...state.targets],
                item.target || "",
              );
              list.setAttribute("aria-label", "Alexa Media Player for " + (item.code || item.label));
              const pair = button(
                item.target ? "Save speaker" : "Pair Echo",
                () => act("pair", item, list.value),
                "primary",
              );
              const sync = () => (pair.disabled = !list.value || list.value === item.target || !!state.issue);
              list.onchange = sync;
              sync();
              parent.append(list, pair);
            }
            for (const item of paired) {
              const card = el("div", "", "voice-card");
              const row = el("div", "", "row");
              const title = el("div", item.label.replace(/ — paired$/, ""));
              title.append(el("small", (item.available ? "" : "Unavailable · ") + item.target));
              const test = button("Test speaker", () => act("test", item, item.target), "voice-button");
              test.disabled = !!state.issue || !state.notify;
              row.append(title);
              if (enabled) row.append(test);
              const edit = el("details"),
                body = el("div");
              edit.append(el("summary", enabled ? "Change or unpair" : "Remove pairing"), body);
              if (enabled) picker(item, body);
              body.append(button("Unpair Echo", () => act("unpair", item, item.target), "voice-disable"));
              card.append(row, edit);
              speakers.append(card);
            }
            if (!enabled) return;
            const discover = el("details"),
              content = el("div");
            discover.open = !paired.length || !!pending.length;
            discover.append(
              el("summary", paired.length ? "Pair another Echo" : "Pair your first Echo"),
              content,
            );
            content.append(
              el(
                "p",
                "Say “Alexa, open” followed by your skill’s invocation name. Match the six-digit code you hear with the same speaker below.",
              ),
            );
            if (!pending.length)
              content.append(el("small", "Waiting for a new Echo… This page checks automatically."));
            for (const item of pending) {
              const card = el("div", "", "voice-card");
              card.append(el("strong", item.code, "voice-code"));
              picker(item, card);
              content.append(card);
            }
            speakers.append(discover);
          }
          async function refresh(snapshot, ownChange = false) {
            if (!current() || running) return;
            clearTimeout(voiceTimer);
            const seq = ++sequence;
            try {
              if (!snapshot && document.hidden) return;
              const state = snapshot || (await call("status"));
              if (!current() || seq !== sequence) return;
              status.replaceChildren();
              if (
                state.enabled !== enabled ||
                (state.connected !== undefined && state.connected !== connected) ||
                (revision && state.revision !== revision && !ownChange)
              ) {
                return show("alexa");
              }
              revision = state.revision;
              const issue =
                state.issue ||
                (!state.targets.length
                  ? "No speakers found. Set up Alexa Media Player and enable your Echo’s media player entity."
                  : !state.notify
                    ? "The notification service is missing. Check Alexa Media Player sign-in."
                    : "");
              badge.textContent = !enabled
                ? "Voice off"
                : issue || desc.blocked
                  ? "Needs attention"
                  : "Voice enabled";
              if (enabled && issue && !desc.blocked) status.append(warning(issue));
              const key = JSON.stringify([state.devices, state.targets, state.notify, state.issue]);
              if (key !== previous) {
                renderSpeakers(state);
                previous = key;
              }
              if (!enabled) return;
              activity.replaceChildren(el("h2", "Recent activity"));
              if (!state.activity.length)
                activity.append(
                  el("small", "Open the skill, then ask a question. Verified requests will appear here."),
                );
              for (const event of state.activity) {
                const row = el("div", "", "voice-event");
                row.append(
                  el("time", new Date(event.at * 1000).toLocaleTimeString()),
                  el("span", event.message),
                );
                activity.append(row);
              }
            } catch {
              if (current() && seq === sequence)
                status.replaceChildren(
                  warning("Can’t check Alexa. Refresh this page or check the Home Assistant connection."),
                );
            } finally {
              if (current() && seq === sequence) voiceTimer = setTimeout(refresh, 4500);
            }
          }
          refresh(initial);
          break;
        }
        case "review":
          head("Review changes", "Inspect a proposal or restore a saved backup.");
          dropdown("proposal_id", "Proposal");
          toggle("rollback", "Restore backup", "Review the reverse changes before you approve.");
          actions("Preview", submit);
          break;
        case "confirm":
          head(desc.operation, "Check the full configuration before continuing.");
          box.append(el("pre", desc.preview));
          toggle("approve", "Approve these changes", "This can affect your home.");
          actions(
            "Confirm",
            () => (fields.approve.value ? submit() : info("Review and approve the change first.", true)),
            button("Back", () => show(active)),
          );
          break;
        default:
          throw Error();
      }
      const issue = Object.values(step.errors || {})[0];
      if (issue) info(desc.failure || errors[issue] || "Check the selected values and try again.", true);
    } catch {
      if (version === id) {
        head(labels[active], "The settings session could not be completed.");
        box.hidden = false;
        actions("Reload settings", () => show(active));
        info("Check your administrator access and connection. Verify saved settings before retrying.", true);
      }
    } finally {
      if (version === id) {
        chooser.disabled = false;
        nav.inert = false;
        box.inert = false;
      }
    }
  }
  show(pending ? "connect" : "settings");
  return { dispose };
}
