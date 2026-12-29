/* ChatGPT Assist sidebar. Local assets only; messages never enter innerHTML. */
import { marked } from "./vendor/marked.js?v=18.1.1";
const PANEL_STYLE = `
:host{
  display:block;height:100%;height:100dvh;color-scheme:light;
  --paper:#fff;--ink:#171717;--dim:#626262;--soft:#f4f4f4;--line:#dedede;
  --surface:#fff;--popup:#fff;--accent:#08785f;--danger:#b42318;
  --assist-rail:#f9f9f9;--assist-shadow:0 3px 14px #0000000e;
  color:var(--ink);background:var(--paper);font:16px/1.5 "Segoe UI",system-ui,sans-serif
}
:host([data-appearance="dark"]){
  color-scheme:dark;--paper:#212121;--ink:#ececec;--dim:#b4b4b4;--soft:#303030;
  --line:#474747;--surface:#303030;--popup:#2f2f2f;--accent:#53d9b8;--danger:#ff918b;
  --assist-rail:#191919;--assist-shadow:0 4px 18px #0002
}
*{box-sizing:border-box}button,select,input,textarea{font:inherit;color:inherit}button,summary{cursor:pointer;background:none;border:0;display:inline-flex;align-items:center;justify-content:center;gap:7px;padding:8px 11px;font-size:14px;border-radius:12px}
button:hover,summary:hover{background:var(--soft)}button:disabled{opacity:.42;cursor:default}button:focus-visible,summary:focus-visible,select:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
svg{display:block;flex:none}.shell{background:var(--paper);color:var(--ink);height:100%;display:flex;flex-direction:column;min-width:0}.header,.row,.tools,.hint,.meta,.dialog-actions{display:flex;align-items:center;gap:10px}
.header{padding:14px 22px;flex-shrink:0}.heading{flex:1;min-width:0}.heading h1{font-size:17px;font-weight:600;letter-spacing:-.4px;margin:0}.subtitle,.meta,.hint,.muted,.typing-label{color:var(--dim);font-size:12px}.subtitle{overflow-wrap:anywhere}.icon-button{width:38px;height:38px;padding:0;border-radius:50%;font-size:20px;line-height:1}.memory-button{border:1px solid var(--line);border-radius:24px;padding:8px 14px;font-weight:500}.memory-button.active svg{color:var(--accent)}
.select-row{align-self:center;max-width:90%;font-size:14px}.select-row select{background:var(--soft);border:none;max-width:70%;padding:7px;border-radius:10px;margin-left:12px}
details{position:relative}summary{list-style:none}summary::-webkit-details-marker{display:none}.menu-content{position:absolute;right:0;top:44px;width:min(238px,calc(100vw - 32px));z-index:5;padding:6px;border:1px solid var(--line);border-radius:17px;background:var(--popup);box-shadow:0 8px 32px #0002}.menu-content button{color:var(--danger);padding:12px;width:100%}
.timeline{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:32px 20px 10px}.messages{max-width:744px;margin:auto}.empty{text-align:center;padding:12px}.empty h2{font-size:clamp(25px,4vw,34px);line-height:1.2;font-weight:570;letter-spacing:-1px;margin:14px 0}.empty p{color:var(--dim);max-width:420px;margin:auto}.mark{color:var(--accent);margin:auto;width:52px;height:52px}
.message{margin:0 0 34px;min-width:0}.message.user{margin-left:auto;max-width:84%;width:fit-content}.meta{margin-bottom:6px}.meta>span:first-child{color:var(--ink);font-weight:600;font-size:14px}.user .meta{justify-content:flex-end}.user .meta span:first-child,.user .meta time{display:none}.meta time{font-size:11px}.bubble{overflow-wrap:anywhere;white-space:pre-wrap;line-height:1.66}.user .bubble{background:var(--soft);padding:11px 18px;border-radius:22px}.assistant .bubble{padding:0}.message.error .bubble,.danger,.problem{color:var(--danger)}.bubble a,.hint a{color:inherit;text-underline-offset:3px}.bubble pre{white-space:pre;overflow:auto;padding:16px;background:var(--soft);border-radius:12px;line-height:1.5}.bubble code{font: .89em/1.6 ui-monospace,monospace}.bubble :not(pre)>code{background:var(--soft);padding:2px 4px;border-radius:4px}.copy{padding:4px 8px;color:var(--dim);font-size:12px;margin-left:auto}
.typing{display:flex;align-items:center;gap:5px}.typing span{background:var(--accent);width:6px;height:6px;border-radius:50%;animation:pulse 1.25s infinite}.typing span:nth-child(2){animation-delay:.15s}.typing span:nth-child(3){animation-delay:.3s}.typing-label{margin-left:6px}@keyframes pulse{0%,75%,100%{opacity:.25}35%{opacity:1}}
.alert{width:calc(100% - 32px);max-width:744px;padding:8px 12px;color:var(--danger);border-left:3px solid;margin:0 auto 10px;font-size:14px}.alert button{text-decoration:underline}
.composer-wrap{flex:none;padding:0 18px max(14px,env(safe-area-inset-bottom));width:100%;max-width:796px;margin:0 auto}.composer{border:1px solid var(--line);border-radius:27px;background:var(--surface);box-shadow:var(--assist-shadow);padding:12px}.composer:focus-within,.composer.drag{border-color:color-mix(in srgb,var(--ink) 38%,var(--paper))}.composer.drag{background:var(--soft)}
.composer textarea{display:block;resize:none;width:100%;padding:5px 8px;line-height:1.55;min-height:43px;max-height:150px;outline:none;border:none;background:none}.composer textarea::placeholder{color:var(--dim)}.tools{justify-content:space-between}.tools button{border-radius:50%;height:36px;width:36px;padding:0}.attach{border:1px solid var(--line)}.send,.primary,.send:hover,.primary:hover{color:var(--paper);background:var(--ink)}.send:disabled{opacity:.3}.hint{justify-content:space-between;margin:10px 6px 0}.chips,.suggestions{display:flex;gap:8px;flex-wrap:wrap}.chips:not(:empty){padding:4px 4px 10px}.suggestions{justify-content:center;margin:20px auto}.suggestions button,.file{border:1px solid var(--line);border-radius:24px;padding:10px 15px;max-width:100%;font-size:14px}.suggestions svg{color:var(--accent)}
.file{display:flex;border-radius:14px;gap:10px;align-items:center;padding:10px 12px;width:fit-content;overflow-wrap:anywhere}.file svg{color:var(--accent)}.file span{min-width:0;text-align:left}.file small{display:block;color:var(--dim);font-size:12px}.message .file{margin-top:10px}.user .file{margin-left:auto}.changes{font-size:13px;color:var(--dim);margin-top:10px}
.shell.start{overflow:auto}.shell.start .timeline{display:flex;align-items:end;flex:0 1 auto;padding-top:0;overflow:visible}.start .messages{margin:0 auto}.shell.start .select-row{margin-bottom:0}.start .hint{display:none}
@media(min-height:620px){.shell.start .timeline{margin-top:clamp(22px,calc(34dvh - 155px),310px)}}
dialog{background:var(--popup);color:var(--ink);width:min(94%,460px);max-height:85dvh;border:1px solid var(--line);padding:24px;border-radius:22px;box-shadow:0 12px 70px #0002}dialog::backdrop{background:#0005}dialog h2{font-size:21px;margin:0}dialog p{font-size:14px;color:var(--dim)}.dialog-actions{justify-content:flex-end;margin-top:18px}.dialog-actions .danger{background:#b42318;color:white}.memories{width:min(94%,570px)}.memories .row{justify-content:space-between}.memories label{font-size:14px;display:flex;align-items:center;gap:8px;margin:10px 0}.memories input[type=checkbox]{width:17px;height:17px;accent-color:var(--accent)}.memories textarea,.memories input[type=search]{border:1px solid var(--line);border-radius:12px;padding:11px;width:100%;resize:vertical;background:var(--paper);font-size:15px}.memories textarea{margin-top:12px}.note{border-top:1px solid var(--line);padding:12px 0;overflow-wrap:anywhere;font-size:14px}.note .row{justify-content:flex-start}.note small{color:var(--dim);margin-right:auto}.note button{padding:6px 8px;font-size:13px}.memories input[type=search]{margin:16px 0}.memories .problem{font-size:14px}.memories .muted{margin:6px 0}
@media(max-width:600px){.header{padding:10px;gap:6px}.memory-button{border:0;padding:8px}.memory-button span{display:none}.timeline{padding:16px 14px}.composer-wrap{padding-left:12px;padding-right:12px}.hint{font-size:11px}.message.user{max-width:92%}.suggestions button{font-size:13px;padding:8px 10px}.suggestions{gap:6px}.subtitle{font-size:11px}.memories{padding:16px}}
@media(max-height:619px){.start .mark,.start .suggestions{display:none}.start .empty h2{margin:0}.start .empty{padding:5px}.start .timeline{overflow:auto}.start .composer-wrap{margin-bottom:auto}.start .timeline{margin-top:auto}}

.markdown{white-space:normal;min-width:0}.markdown p{white-space:normal}.markdown>*:first-child{margin-top:0}.markdown>*:last-child{margin-bottom:0}.markdown h1,.markdown h2,.markdown h3,.markdown h4,.markdown h5,.markdown h6{line-height:1.3;margin:22px 0 10px;font-weight:650}.markdown h1{font-size:1.5em}.markdown h2{font-size:1.3em}.markdown h3{font-size:1.15em}.markdown h4,.markdown h5,.markdown h6{font-size:1em}.markdown ul,.markdown ol{padding-left:26px;margin:12px 0}.markdown li{margin:5px 0}.markdown li.task-item{list-style:none}.markdown li>p{margin:5px 0}.markdown li input[type=checkbox]{margin:0 5px 0 0;accent-color:var(--accent)}.markdown blockquote{border-left:3px solid var(--accent);margin:14px 0;padding:2px 0 2px 14px;color:var(--dim)}.markdown hr{border:0;border-top:1px solid var(--line);margin:20px 0}.code-block{margin:14px 0;min-width:0}.code-block pre{margin:0}.code-language{font-size:11px;color:var(--dim);background:var(--soft);border-bottom:1px solid var(--line);border-radius:8px 8px 0 0;padding:7px 12px}.code-language+pre{border-radius:0 0 8px 8px}.table-scroll{max-width:100%;overflow-x:auto;margin:16px 0;border:1px solid var(--line);border-radius:8px;overscroll-behavior-x:contain}.table-scroll:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.markdown table{border-collapse:collapse;width:100%;font-size:.94em;line-height:1.5}.markdown th,.markdown td{padding:10px 13px;border-bottom:1px solid var(--line);border-right:1px solid var(--line);text-align:left;min-width:100px;vertical-align:top;overflow-wrap:normal}.markdown th{background:var(--soft);font-weight:650;white-space:nowrap}.markdown td{white-space:normal}.markdown th:last-child,.markdown td:last-child{border-right:0}.markdown tbody tr:last-child td{border-bottom:0}.markdown tbody tr:nth-child(even){background:var(--soft)}
.appearance{border:none;border-bottom:1px solid var(--line);margin:0 0 4px;padding:0 0 6px;min-width:0}
.appearance legend{padding:10px 12px 6px;color:var(--dim);font-size:12px;font-weight:600}
.appearance label{display:flex;align-items:center;gap:12px;min-height:43px;padding:8px 12px;font-size:14px;cursor:pointer;border-radius:11px}
.appearance label:hover,.appearance label:has(:checked){background:color-mix(in srgb,var(--ink) 8%,var(--popup))}
.appearance label:focus-within{outline:2px solid var(--accent);outline-offset:-2px}
.appearance input{appearance:none;display:grid;place-items:center;cursor:pointer;margin:0 0 0 auto;width:18px;height:18px}
.appearance input:checked:after{content:"";width:6px;height:11px;border:solid var(--ink);border-width:0 2px 2px 0;transform:translateY(-2px) rotate(45deg)}
.swatch{width:18px;height:18px;border:1px solid #8889;border-radius:50%;background:linear-gradient(90deg,#fff 50%,#212121 50%)}
.swatch.light{background:#fff}.swatch.dark{background:#212121}
.composer .attach,.composer .file{border-color:color-mix(in srgb,var(--ink) 21%,var(--surface))}
.menu-content button:focus-visible{outline-offset:-2px}
[hidden]{display:none!important}@media(prefers-reduced-motion:reduce){.typing span{animation:none}}
`;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function safeLink(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

// Decode entity references only, never parse a message or markup as HTML.
function decodeEntities(text) {
  return text.replace(/&(?:#[0-9]{1,8}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});/gi,
    (entity) => new DOMParser().parseFromString(entity, "text/html").body.textContent);
}

function renderTokens(parent, tokens, context, depth = 0) {
  for (const token of tokens || []) {
    if (++context.count > 6000 || depth > 32) {
      parent.append(document.createTextNode(token.raw || token.text || ""));
      continue;
    }
    const children = (element) => renderTokens(element, token.tokens, context, depth + 1);
    switch (token.type) {
      case "space": break;
      case "text":
        if (token.tokens) children(parent);
        else parent.append(document.createTextNode(decodeEntities(token.text || "")));
        break;
      case "escape": parent.append(document.createTextNode(token.text)); break;
      case "paragraph": {
        const paragraph = node("p"); children(paragraph); parent.append(paragraph); break;
      }
      case "heading": {
        const heading = node(`h${Math.min(6, Math.max(1, token.depth))}`);
        children(heading); parent.append(heading); break;
      }
      case "strong": case "em": case "del": {
        const element = node(token.type); children(element); parent.append(element); break;
      }
      case "codespan": parent.append(node("code", token.text)); break;
      case "br": parent.append(node("br")); break;
      case "hr": parent.append(node("hr")); break;
      case "checkbox": {
        const check = node("input"); check.type = "checkbox"; check.disabled = true; check.checked = token.checked;
        check.setAttribute("aria-label", token.checked ? "Completed task" : "Incomplete task");
        parent.append(check, document.createTextNode(" ")); break;
      }
      case "code": {
        const block = node("div", undefined, "code-block");
        if (token.lang) block.append(node("div", token.lang.split(/\s/)[0].slice(0, 64), "code-language"));
        const pre = node("pre"); pre.append(node("code", token.text)); block.append(pre);
        parent.append(block); break;
      }
      case "blockquote": {
        const quote = node("blockquote"); children(quote); parent.append(quote); break;
      }
      case "list": {
        const list = node(token.ordered ? "ol" : "ul");
        if (token.ordered && Number.isSafeInteger(token.start) && token.start > 0) list.start = token.start;
        for (const item of token.items) {
          const li = node("li");
          if (item.task) li.className = "task-item";
          renderTokens(li, item.tokens, context, depth + 1); list.append(li);
        }
        parent.append(list); break;
      }
      case "link": {
        const href = safeLink(decodeEntities(token.href));
        if (!href) { parent.append(document.createTextNode(token.raw)); break; }
        const link = node("a"); link.href = href; link.target = "_blank"; link.rel = "noopener noreferrer";
        children(link); parent.append(link); break;
      }
      case "table": {
        const scroll = node("div", undefined, "table-scroll");
        scroll.tabIndex = 0; scroll.setAttribute("role", "region"); scroll.setAttribute("aria-label", "Scrollable response table");
        const table = node("table"); table.setAttribute("aria-label", "Assistant response table");
        const head = node("thead"), header = node("tr"), body = node("tbody");
        const cell = (data, tag, index) => {
          const element = node(tag);
          if (tag === "th") element.scope = "col";
          if (["left", "center", "right"].includes(token.align[index])) element.style.textAlign = token.align[index];
          renderTokens(element, data.tokens, context, depth + 1);
          return element;
        };
        token.header.forEach((data, index) => header.append(cell(data, "th", index)));
        head.append(header);
        for (const row of token.rows) {
          const tr = node("tr"); row.forEach((data, index) => tr.append(cell(data, "td", index))); body.append(tr);
        }
        table.append(head, body); scroll.append(table); parent.append(scroll); break;
      }
      // HTML, images and unsupported extensions remain inert text. No remote images.
      default: parent.append(document.createTextNode(token.raw || token.text || ""));
    }
  }
}

function messageBody(text) {
  const body = node("div", undefined, "bubble markdown");
  try {
    renderTokens(body, marked.lexer(text, { gfm: true, breaks: false }), { count: 0 });
  } catch {
    // A malformed or excessively nested response must not break the chat interface.
    body.replaceChildren(node("p", text));
  }
  return body;
}

function icon(name, size = 19) {
  const paths = {
    home: "M3 11 12 3l9 8v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M8 14v2m4-5v7m4-5v3",
    settings: "M3 6h4m4 0h10M3 18h10m4 0h4M7 3h4v6H7zM13 15h4v6h-4z",
    memory: "M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5z M9 8h6",
    plus: "M12 5v14M5 12h14", send:"M12 20V4m-7 7 7-7 7 7",
    file:"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h6",
    download:"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    close:"M6 6l12 12M6 18 18 6", menu:"M3 6h18M3 12h12M3 18h18",
    dots:"M5 12h.2M12 12h.2M19 12h.2", graph:"M3 18V5m0 14h18M7 14l4-5 4 3 6-7",
  };
  const make = tag => document.createElementNS("http://www.w3.org/2000/svg",tag);
  const svg=make("svg"), path=make("path");
  for (const [k,v] of Object.entries({viewBox:"0 0 24 24",width:size,height:size,fill:"none",stroke:"currentColor","stroke-width":name==="dots"?3:1.75,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"})) svg.setAttribute(k,v);
  path.setAttribute("d",paths[name]); svg.append(path); return svg;
}

function action(label, handler, cls="", symbol=null) {
  const button = node("button",undefined,cls);
  button.type="button"; button.onclick=handler;
  button.setAttribute("aria-label",label); button.title=label;
  button.append(symbol ? icon(symbol) : document.createTextNode(label));
  return button;
}

const fileTypes = "txt md yaml yml json csv log xml ics py js ts css html toml ini png jpg jpeg webp pdf docx xlsx pptx".split(" ");
const binaryTypes = new Set("png jpg jpeg webp pdf docx xlsx pptx".split(" "));
function fileCard(item, description) {
  const text=node("span",item.name);
  text.append(node("small",description));
  return [icon("file",23),text];
}

const APPEARANCE_KEY = "chatgpt_assist.appearance";
const APPEARANCES = [
  ["auto", "Automatic"],
  ["light", "ChatGPT Light"],
  ["dark", "ChatGPT Dark"],
];

function savedAppearance() {
  try {
    const saved = localStorage.getItem(APPEARANCE_KEY);
    if (APPEARANCES.some(([value]) => value === saved)) return saved;
  } catch { /* Private browsing can disable local storage. */ }
  return "auto";
}

class ChatGPTAssistPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._appearance = savedAppearance();
    this._systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
    this._themeChange = () => this._applyAppearance();
    this._storageChange = (event) => {
      if (event.key === APPEARANCE_KEY || event.key === null) {
        this._appearance = savedAppearance();
        this._applyAppearance();
      }
    };
    this._locationChanged = () => {
      if (!this.isConnected || !this._started || !this._hass) return;
      if (!/^\/chatgpt-assist(?:\/settings)?\/?$/.test(location.pathname)) return;
      if (this._panelPath !== this._currentPath()) this._startPanel();
    };
    this._outsideMenu = (event) => {
      if (this._menu.open && !event.composedPath().includes(this._menu)) this._menu.open = false;
    };
    this._messages = [];
    this._agents = [];
    this._entryId = null;
    this._busy = false;
    this._ready = false;
    this._generation = 0;
    this._memoryVersion = this._draftVersion = 0;
    this._files = [];
  }

  set hass(value) {
    const oldUser = this._ownerId;
    const adminChanged = this._wasAdmin !== value.user?.is_admin;
    this._wasAdmin = value.user?.is_admin;
    const oldConnection = this._hass?.connection;
    this._hass = value;
    this._ownerId = value.user?.id;
    if (!this._built) this._build();
    this._applyAppearance();
    if (!this._started || adminChanged || oldUser !== value.user?.id || oldConnection !== value.connection) {
      this._startPanel();
    } else {
      this._locationChanged();
    }
  }

  // Home Assistant can reuse the same panel element when only its subpage changes.
  set route(value) {
    this._route = value;
    this._locationChanged();
  }

  get route() { return this._route; }

  _currentPath() {
    return location.pathname.replace(/\/$/, "") + location.search;
  }

  _startPanel() {
    const value = this._hass;
    this._panelPath = this._currentPath();
    this._settingsPage?.dispose();
    this._settingsPage=null;
    this._settingsHost?.remove();
    this._shell.hidden=false;
    this._started = true;
    this._generation++;
    this._resetExtras();
    this._messages = [];
    this._entryId = null;
    this._busy = false;
    this._ready = false;
    this._agents = [];
    this._servers = [];
    this._select.replaceChildren();
    this._selectRow.hidden = true;
    this._settingsLink.hidden = this._settingsButton.hidden = !value.user?.is_admin;
    this._input.value = "";
    this._menu.open = false;
    if (this._dialog.open) this._dialog.close();
    this._alert.hidden = true;
    clearTimeout(this._pollTimer);
    clearTimeout(this._voiceTimer);
    this._renderMessages();
    this._initialize();
  }

  connectedCallback() {
    this._systemTheme.addEventListener("change", this._themeChange);
    window.addEventListener("storage", this._storageChange);
    window.addEventListener("location-changed", this._locationChanged);
    window.addEventListener("popstate", this._locationChanged);
    document.addEventListener("pointerdown", this._outsideMenu, true);
    if (!this._built) this._build();
    else if (this._hass && this._started) {
      if (this._panelPath === this._currentPath()) this._initialize();
      else this._startPanel();
    }
    this._applyAppearance();
  }

  _chooseAppearance(mode) {
    if (!APPEARANCES.some(([value]) => value === mode)) return;
    this._appearance = mode;
    this._applyAppearance();
    try {
      if (mode === "auto") localStorage.removeItem(APPEARANCE_KEY);
      else localStorage.setItem(APPEARANCE_KEY, mode);
    } catch { /* Keep the selection active for the current page. */ }
  }

  _applyAppearance() {
    const dark = this._appearance === "auto"
      ? (this._hass?.themes?.darkMode ?? this._systemTheme.matches)
      : this._appearance === "dark";
    const palette = dark ? "dark" : "light";
    if (this.dataset.appearance !== palette) this.dataset.appearance = palette;
    if (this._renderedAppearance !== this._appearance) {
      this._renderedAppearance = this._appearance;
      this._themePicker.value = this._appearance;
      for (const option of this._appearanceRadios) option.checked = option.value === this._appearance;
    }
  }

  _appearanceMenu() {
    const group = node("fieldset", undefined, "appearance");
    group.append(node("legend", "Appearance"));
    this._appearanceRadios = [];
    this._themePicker = node("select", undefined, "theme-picker");
    this._themePicker.setAttribute("aria-label", "Appearance");
    this._themePicker.onchange = () => this._chooseAppearance(this._themePicker.value);
    for (const [value, name] of APPEARANCES) {
      const label = node("label");
      const radio = node("input");
      radio.type = "radio";
      radio.name = "appearance";
      radio.value = value;
      radio.onchange = () => this._chooseAppearance(value);
      this._appearanceRadios.push(radio);
      label.append(node("span", undefined, "swatch " + value), name, radio);
      group.append(label);
      this._themePicker.add(new Option(name, value));
    }
    return group;
  }

  _build() {
    this._built = true;
    const root = this.shadowRoot;
    root.append(node("style", PANEL_STYLE));
    const shell = node("div", undefined, "shell");
    this._shell=shell;
    root.append(node("style", ".shell[hidden]{display:none!important}"));
    this._memory=node("dialog",undefined,"memories");
    this._memory.setAttribute("aria-label","Memory");
    this._memory.onclose=()=>{this._memoryVersion++;this._memory.replaceChildren();};
    const header = node("header", undefined, "header");
    const sidebar = node("button", "☰", "icon-button");
    sidebar.replaceChildren(icon("menu",21));
    sidebar.type = "button";
    sidebar.setAttribute("aria-label", "Open Home Assistant sidebar");
    sidebar.onclick = () => this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    const heading = node("div", undefined, "heading");
    heading.append(node("h1", "ChatGPT Assist"));
    this._subtitle = node("div", "Connecting…", "subtitle");
    heading.append(this._subtitle);
    this._menu = node("details");
    const summary = node("summary", "⋮", "icon-button");
    summary.replaceChildren(icon("dots",21));
    summary.setAttribute("aria-label", "Chat options");
    const menuContent = node("div", undefined, "menu-content");
    this._clearButton = node("button", "Clear message history");
    this._clearButton.type = "button";
    this._clearButton.onclick = () => { this._menu.open = false; this._dialog.showModal(); };
    menuContent.append(this._appearanceMenu(), this._clearButton);
    this._menu.onkeydown = (event) => {
      if (event.key === "Escape") {
        this._menu.open = false;
        summary.focus();
      }
    };
    this._menu.append(summary, menuContent);
    this._memoryButton=action("Memory",()=>this._memories(),"memory-button","memory");
    this._memoryButton.append(node("span","Memory"));
    this._settingsButton=action("Settings",()=>location.assign(this._settingsLink.href),"icon-button","settings");
    this._settingsButton.hidden=true;
    header.append(sidebar, heading, this._memoryButton, this._settingsButton, this._menu);
    this._selectRow = node("div", undefined, "select-row");
    const label = node("label", "Assistant");
    this._select = node("select");
    this._select.setAttribute("aria-label", "Choose assistant");
    this._select.onchange = () => {
      this._resetExtras();
      this._entryId = this._select.value;
      this._input.value = "";
      this._messages = [];
      this._renderMessages();
      this._loadHistory();
    };
    label.append(this._select);
    this._selectRow.append(label);
    this._timeline = node("section", undefined, "timeline");
    this._timeline.setAttribute("aria-label", "Conversation messages");
    this._list = node("div", undefined, "messages");
    this._list.setAttribute("role", "log");
    this._list.setAttribute("aria-live", "polite");
    this._list.setAttribute("aria-relevant", "additions text");
    this._timeline.append(this._list);
    this._alert = node("div", undefined, "alert");
    this._alert.setAttribute("role", "alert");
    this._alert.hidden = true;
    this._alertText = node("span");
    const refresh = node("button", "Refresh chat");
    refresh.type = "button";
    refresh.onclick = () => this._initialize();
    this._alert.append(this._alertText, refresh);
    const composerWrap = node("div", undefined, "composer-wrap");
    const form = node("form", undefined, "composer");
    form.onsubmit = (event) => { event.preventDefault(); this._send(); };
    this._input = node("textarea");
    this._input.placeholder = "Ask anything";
    this._input.rows = 1;
    this._input.maxLength = 4000;
    this._input.setAttribute("aria-label", "Your message");
    this._input.oninput = () => {
      this._input.style.height = "auto";
      this._input.style.height = `${Math.min(this._input.scrollHeight, 150)}px`;
      this._updateControls();
    };
    this._input.onkeydown = (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
        event.preventDefault();
        this._send();
      }
    };
    this._sendButton = node("button", "Send", "send");
    this._sendButton.type = "submit";
    this._sendButton.replaceChildren(icon("send",21));
    this._sendButton.setAttribute("aria-label","Send");
    const picker=node("input");
    picker.type="file"; picker.multiple=true; picker.hidden=true;
    picker.accept=fileTypes.map(ext=>"."+ext).join(",");
    picker.onchange=()=>{this._attach(Array.from(picker.files)); picker.value="";};
    this._attachButton=action("Attach files",()=>picker.click(),"attach","plus");
    this._attachButton.title="Images, PDF, DOCX, XLSX, PPTX and text · 2 MiB total";
    this._tray=node("div",undefined,"chips");
    this._uploadNote=node("span","Files go to ChatGPT for this turn.","muted");
    const tools=node("div",undefined,"tools");
    tools.append(this._attachButton,this._uploadNote,this._sendButton);
    form.append(picker,this._tray,this._input,tools);
    this._input.onpaste=event=>{
      if(event.clipboardData?.files.length) {event.preventDefault();this._attach([...event.clipboardData.files]);}
    };
    shell.ondragover=e=>{if(e.dataTransfer.types.includes("Files")){e.preventDefault();form.classList.add("drag");}};
    shell.ondragleave=e=>{if(!shell.contains(e.relatedTarget))form.classList.remove("drag");};
    shell.ondrop=e=>{e.preventDefault();form.classList.remove("drag");this._attach([...e.dataTransfer.files]);};
    const hint = node("div", undefined, "hint");
    hint.append(node("span", "Enter to send · Shift+Enter for a new line"));
    this._settingsLink = node("a", "Settings & review");
    this._settingsLink.href = "/chatgpt-assist/settings";
    this._settingsLink.onclick = (event) => {
      event.preventDefault();
      location.assign(this._settingsLink.href);
    };
    hint.append(this._settingsLink);
    this._suggestions=node("div",undefined,"suggestions");
    for (const [label,symbol,prompt] of [
      ["Check my home","home","Which devices are currently on?"],
      ["Compare sensors","graph","Compare yesterday’s temperature readings for "],
      ["Create a file","file","Create a downloadable checklist for "],
    ]) {
      const button=action(label,()=>{this._input.value=prompt;this._input.oninput();this._input.focus();},"",symbol);
      button.append(node("span",label));this._suggestions.append(button);
    }
    composerWrap.append(form, this._suggestions,hint);
    this._dialog = node("dialog");
    this._dialog.setAttribute("aria-labelledby", "clear-title");
    const title = node("h2", "Clear message history?"); title.id = "clear-title";
    const actions = node("div", undefined, "dialog-actions");
    const cancel = node("button", "Cancel"); cancel.type = "button"; cancel.onclick = () => this._dialog.close();
    const confirm = node("button", "Clear history", "danger"); confirm.type = "button"; confirm.onclick = () => this._clear();
    actions.append(cancel, confirm);
    this._dialog.append(title, node("p", "This deletes this chat, its downloads and conversation context. Saved memories stay available. This cannot be undone."), actions);
    shell.append(header, this._selectRow, this._timeline, this._alert, composerWrap, this._dialog, this._memory);
    root.append(shell);
    this._renderMessages();
    this._updateControls();
  }

  _resetExtras(keepMemoryStatus = false) {
    this._draftVersion++;
    this._files = [];
    this._loadingFiles = false;
    this._tray.replaceChildren();
    this._memory.close();
    this._memory.replaceChildren();
    if (!keepMemoryStatus) this._memoryButton.classList.remove("active");
    this._input.style.height="auto";
    this._memoryVersion++;
  }

  _showFiles() {
    this._tray.replaceChildren();
    for (const item of this._files) {
      const card=node("div",undefined,"file");
      card.append(...fileCard(item,Math.ceil(item.size/1024)+" KB"),
        action("Remove "+item.name,()=>{if(!this._loadingFiles){this._files=this._files.filter(f=>f!==item);this._showFiles();}},"icon-button","close"));
      this._tray.append(card);
    }
    this._updateControls();
  }

  async _attach(files) {
    if (!this._ready || !this._entryId || this._busy || this._loadingFiles || !files.length) return;
    const version=this._draftVersion;
    this._loadingFiles=true; this._updateControls();
    try {
      const staged=[...this._files];
      let total=staged.reduce((sum,f)=>sum+f.size,0);
      let textBytes=staged.reduce((sum,f)=>sum+(f.binary?0:f.size),0);
      if (files.length+staged.length>4) throw Error("Attach up to four files.");
      for (const file of files) {
        const ext=file.name.split(".").pop().toLowerCase(), binary=binaryTypes.has(ext);
        if (!fileTypes.includes(ext)) throw Error("Choose an image, PDF, Office document, source or text file.");
        if (!/^[\p{L}\p{N}_][\p{L}\p{N}_ .()+-]{0,112}\.[a-zA-Z0-9]{1,6}$/u.test(file.name) || file.name.includes("..")) throw Error("Rename the file using a short name with letters, numbers, spaces or hyphens.");
        total+=file.size;
        if (!binary) textBytes+=file.size;
        if (!file.size || total>2097152 || textBytes>131072) throw Error("Use nonempty files, up to 2 MiB combined and 128 KiB of text.");
        const data=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onerror=()=>reject(Error("Could not read the file."));
          reader.onload=()=>resolve(reader.result.split(",")[1]);
          reader.readAsDataURL(file);
        });
        if (version!==this._draftVersion) return;
        staged.push({name:file.name,size:file.size,binary,data});
      }
      this._files=staged;
      this._alert.hidden=true;
    } catch (error) {if (version===this._draftVersion) this._showError(error,"Unable to attach file.");}
    finally {if (version===this._draftVersion) {this._loadingFiles=false;this._showFiles();}}
  }

  async _download(file) {
    const generation=this._generation;
    try {
      const data=await this._rpc("download",{entry_id:this._entryId,file_id:file.id});
      if (generation!==this._generation) return;
      const bytes=Uint8Array.from(atob(data.data),c=>c.charCodeAt(0));
      const link=node("a");
      link.download=data.name;
      link.href=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
      this.shadowRoot.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch (error) {if(generation===this._generation) this._showError(error,"Download unavailable.");}
  }

  async _memories(actionName="list", params={}) {
    const version=++this._memoryVersion, entry=this._entryId;
    const dialog=this._memory;
    if (!dialog.open) {dialog.replaceChildren(node("p","Loading memories…"));dialog.showModal();}
    const problem=node("div",undefined,"problem");problem.setAttribute("role","alert");
    dialog.setAttribute("aria-busy","true");
    for(const field of dialog.querySelectorAll("button,input,textarea")) field.disabled=true;
    const close=action("Close memories",()=>dialog.close(),"icon-button","close");
    try {
      const state=await this._rpc("memory",{entry_id:entry,action:actionName,...params});
      if (version!==this._memoryVersion || entry!==this._entryId || !dialog.open) return;
      this._memoryButton.classList.toggle("active",state.enabled);
      const head=node("div",undefined,"row");
      head.append(node("h2","Memory"),close);
      const toggle=(text,value,onchange)=>{
        const label=node("label"), box=node("input");
        box.type="checkbox"; box.checked=value;
        box.onchange=()=>onchange(box.checked); label.append(box,node("span",text)); return label;
      };
      const remember=toggle("Use saved memories",state.enabled,enabled=>this._memories("settings",{enabled,automatic:false}));
      const learn=toggle("Automatically remember preferences",state.automatic,automatic=>this._memories("settings",{enabled:true,automatic}));
      learn.hidden=!state.enabled;
      const note=node("textarea");
      note.rows=2; note.maxLength=400; note.placeholder="Add a fact or preference…";
      note.setAttribute("aria-label","Memory text");
      const share=toggle("Share with household",false,()=>{});
      share.hidden=!state.admin;
      const search=node("input"); search.type="search";search.placeholder="Search memories";search.setAttribute("aria-label","Search memories");
      const list=node("div"), bar=node("div",undefined,"row");
      let editing=null;
      const save=action("Save memory",()=>{
        if(!note.value.trim()){note.focus();return;}
        this._memories(editing?"update":"save",{text:note.value.trim(),note_id:editing?.id||"",shared:share.querySelector("input").checked});
      },"primary");
      const cancel=action("Cancel",()=>this._memories());cancel.hidden=true;
      bar.append(share,cancel,save);
      function render() {
        list.replaceChildren();
        for (const item of [...state.items].reverse()) {
          if(!item.text.toLowerCase().includes(search.value.toLowerCase())) continue;
          const row=node("div",undefined,"note"),buttons=node("div",undefined,"row");
          buttons.append(node("small",item.shared?"Household":"Only you"));
          if(!item.shared || state.admin){
            const edit=action("Edit",()=>{
              editing=item; note.value=item.text; note.focus();
              save.textContent="Save changes";save.setAttribute("aria-label","Save changes");
              cancel.hidden=false;
              const box=share.querySelector("input");box.checked=item.shared;box.disabled=true;
            });
            const del=action("Delete",()=>{
              if(del.textContent!=="Confirm delete"){del.textContent="Confirm delete";del.setAttribute("aria-label","Confirm delete");return;}
              remove(item);
            },"danger");
            buttons.append(edit,del);
          }
          row.append(node("div",item.text),buttons);list.append(row);
        }
        if(!list.children.length) list.append(node("p",state.items.length?"No matches.":"No memories saved yet."));
      }
      const remove=item=>this._memories("delete",{note_id:item.id,shared:item.shared});
      search.oninput=render;render();
      dialog.replaceChildren(head,node("p","Memories survive clearing chat. When enabled, relevant notes go to ChatGPT and it can search and change personal notes. Paired Echos using this account share this access."),remember,learn,
        node("div",state.enabled?(state.automatic?"ChatGPT may save preferences without being asked.":"Ask ChatGPT to remember, update or forget a fact."):"Saved notes are kept here but unavailable to the model.","muted"),
        note,bar,node("div","Household notes are visible to other users of this assistant. Never store secrets.","muted"),problem,search,list);
    } catch(error) {
      if(version!==this._memoryVersion || !dialog.open) return;
      problem.textContent=error?.message || "Could not load memories.";
      if(!dialog.querySelector("button")) dialog.replaceChildren(close,problem);
      else {
        for(const field of dialog.querySelectorAll("button,input,textarea")) field.disabled=false;
        dialog.querySelector(".problem")?.replaceWith(problem);
      }
    } finally {if(version===this._memoryVersion)dialog.removeAttribute("aria-busy");}
  }

  _rpc(operation, data = {}) {
    return this._hass.callWS({ type: "chatgpt_assist/sidebar", operation, ...data });
  }

  async _initialize() {
    const generation = ++this._generation;
    this._ready = false;
    this._updateControls();
    try {
      const result = await this._rpc("agents");
      if (generation !== this._generation) return;
      this._agents = result.agents;
      this._servers = result.servers || result.agents;
      const requested = new URLSearchParams(location.search).get("entry");
      if(location.pathname.replace(/\/$/,"")==="/chatgpt-assist/settings"){
        clearTimeout(this._voiceTimer);
        this._shell.hidden=true;
        this._settingsHost?.remove();
        this._settingsHost=node("div");
        this._settingsHost.style.cssText="height:100%;overflow:auto";
        this.shadowRoot.append(this._settingsHost);
        if(!this._hass.user?.is_admin){
          this._settingsHost.textContent="Administrator access required.";
          return;
        }
        this._settingsHost.textContent="Loading settings…";
        let setup;
        try {
          ({setup}=await import("./settings.js?v=0.15.3"));
        } catch {
          if(generation===this._generation)this._settingsHost.textContent="Settings could not load. Refresh the page after updating Home Assistant.";
          return;
        }
        if(generation!==this._generation)return;
        this._settingsPage=setup(this._settingsHost,this._hass,this._servers,requested,this._themePicker);
        return;
      }
      if(requested && this._agents.some(a=>a.entry_id===requested))this._entryId=requested;
      this._select.replaceChildren();
      for (const agent of this._agents) { const option = node("option", agent.title); option.value = agent.entry_id; this._select.append(option); }
      if (!this._agents.some((agent) => agent.entry_id === this._entryId)) this._entryId = this._agents[0]?.entry_id || null;
      this._selectRow.hidden = this._agents.length < 2;
      this._settingsLink.hidden = this._settingsButton.hidden = !this._hass.user?.is_admin;
      this._select.value = this._entryId || "";
      if (this._entryId) await this._loadHistory();
      else { this._messages = []; this._ready = true; this._renderMessages(); this._updateControls(); }
      this._watchVoiceHistory();
    } catch (error) { if (generation === this._generation) this._showError(error, "Could not load assistants."); }
  }

  async _loadHistory() {
    const generation = ++this._generation;
    const entryId = this._entryId;
    this._ready = false;
    this._updateControls();
    try {
      const result = await this._rpc("history", { entry_id: entryId });
      if (generation !== this._generation || entryId !== this._entryId) return;
      this._messages = result.messages;
      this._memoryButton.classList.toggle("active",Boolean(result.memory_enabled));
      this._busy = result.busy;
      this._ready = true;
      this._alert.hidden = true;
      this._renderMessages();
      this._updateControls();
      if (this._busy) this._pollHistory();
    } catch (error) { if (generation === this._generation) this._showError(error, "Could not load this chat."); }
  }

  _pollHistory() {
    clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(() => { if (this.isConnected && this._busy) this._loadHistory(); }, 1500);
  }

  _watchVoiceHistory() {
    clearTimeout(this._voiceTimer);
    this._voiceTimer = setTimeout(async () => {
      if (!this.isConnected) return;
      const generation = this._generation;
      const entryId = this._entryId;
      if (this._ready && !this._busy && entryId) {
        try {
          const result = await this._rpc("history", { entry_id: entryId });
          if (generation === this._generation && entryId === this._entryId && !this._busy) {
            const changed = JSON.stringify(this._messages) !== JSON.stringify(result.messages);
            this._messages = result.messages;
            this._busy = result.busy;
            if (changed) this._renderMessages();
            this._updateControls();
            if (this._busy) this._pollHistory();
          }
        } catch { /* Background refresh must not disturb an active composer or connection error. */ }
      }
      this._watchVoiceHistory();
    }, 3000);
  }

  async _send() {
    const text = this._input.value.trim() || (this._files.length ? "Summarize the attached files." : "");
    if (!text || this._loadingFiles || this._busy || !this._ready || !this._entryId) return;
    const draft=this._input.value, originalFiles=this._files;
    const generation = this._generation;
    const entryId = this._entryId;
    const requestId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    this._busy = true;
    this._alert.hidden = true;
    this._input.value = "";
    this._input.style.height = "auto";
    const attachments=this._files.map(({name,data})=>({name,data}));
    const metadata=this._files.map(({name,size})=>({name,size}));
    this._files=[];this._showFiles();
    this._messages.push({ role: "user", content: text, attachments:metadata, time: Date.now() / 1000 }, { role: "assistant", content: "", status: "pending", time: Date.now() / 1000 });
    this._renderMessages(true);
    this._updateControls();
    try {
      const result = await this._rpc("send", { entry_id: entryId, text, ...(attachments.length?{attachments}:{}), request_id: requestId, language: this._hass.language || "en" });
      if (generation !== this._generation || entryId !== this._entryId) return;
      this._messages = result.messages;
      this._busy = result.busy;
      this._renderMessages();
      this._updateControls();
      this._input.focus();
    } catch (error) {
      if (generation !== this._generation) return;
      this._busy = false;
      if(error?.code==="bad_attachment"){
        if(!this._input.value)this._input.value=draft;
        if(!this._files.length)this._files=originalFiles;
        this._messages.splice(-2);
        this._renderMessages();
        this._showFiles();
        this._showError(error,"Check your files and try again.");
        return;
      }
      this._ready = false;
      this._showError(error, "The connection was interrupted. Your message may have completed; refresh chat and check device state before retrying.");
    }
  }

  async _clear() {
    if (this._busy || !this._entryId) return;
    this._dialog.close();
    const generation = this._generation;
    this._ready = false;
    this._updateControls();
    try {
      this._resetExtras(true);
      const result = await this._rpc("clear", { entry_id: this._entryId });
      if (generation !== this._generation) return;
      this._messages = result.messages;
      this._busy = false;
      this._ready = true;
      this._input.value = "";
      this._alert.hidden = true;
      this._renderMessages();
      this._updateControls();
      this._input.focus();
    } catch (error) { this._showError(error, "Could not clear history."); }
  }

  _showError(error, fallback) {
    this._alertText.textContent = error?.message || fallback;
    this._alert.hidden = false;
    this._updateControls();
  }

  _updateControls() {
    const available = this._ready && Boolean(this._entryId);
    this._memoryButton.disabled=!available || this._busy;
    this._attachButton.disabled=!available || this._busy || this._loadingFiles || this._files.length>=4;
    this._input.placeholder=this._files.length ? "Ask about these files or send to summarize" : "Ask anything";
    this._uploadNote.hidden=!this._files.length && !this._loadingFiles;
    this._suggestions.hidden=!available || this._messages.length>0 || !!this._input.value || this._files.length>0;
    this._sendButton.disabled = this._loadingFiles || !available || this._busy || (!this._input.value.trim() && !this._files.length);
    this._clearButton.disabled = !available || this._busy || !this._messages.length;
    this._select.disabled = this._busy;
    this._input.disabled = !available;
    this._settingsLink.href="/chatgpt-assist/settings?entry="+encodeURIComponent(this._entryId || this._servers?.[0]?.entry_id || "");
    const agent = this._agents.find((item) => item.entry_id === this._entryId);
    this._subtitle.textContent = !this._ready ? "Connecting…" : this._busy ? "Replying…" : agent ? [agent.model, agent.direct_automation_updates ? "Direct automation updates" : null, agent.logs_access ? "Admin logs enabled" : null, agent.web_search ? "Internet search enabled" : null].filter(Boolean).join(" · ") : "No assistant available";
  }

  _renderMessages(forceScroll = false) {
    const nearBottom = this._timeline.scrollHeight - this._timeline.scrollTop - this._timeline.clientHeight < 100;
    this._list.replaceChildren();
    this._shell.classList.toggle("start",!this._messages.length);
    if (!this._messages.length) {
      const empty = node("div", undefined, "empty");
      const mark=icon("home",52); mark.classList.add("mark");
      empty.append(mark, node("h2",this._entryId?"How can I help?":"ChatGPT Assist"));
      if(!this._entryId)empty.append(node("p",this._ready?"Configure an assistant or check your access.":"Connecting…"));
      if (!this._entryId && this._hass) { const refresh = node("button", "Refresh assistants", "icon-button"); refresh.type = "button"; refresh.style.fontSize = "13px"; refresh.onclick = () => this._initialize(); empty.append(refresh); }
      if (this._hass?.user?.is_admin && !this._entryId) { const link = node("a", "Open integration settings"); link.href = this._settingsLink.href; empty.append(link); }
      this._list.append(empty);
    }
    for (const message of this._messages) {
      const article = node("article", undefined, `message ${message.role}${message.status === "error" ? " error" : ""}`);
      const meta = node("div", undefined, "meta");
      meta.append(node("span", message.role === "user" ? "You" : "ChatGPT Assist"));
      if (message.source === "alexa") meta.append(node("span", message.delivery === "failed" ? "Alexa · delivery failed" : "Alexa"));
      if (message.time) { const time = node("time", new Date(message.time * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })); time.dateTime = new Date(message.time * 1000).toISOString(); meta.append(time); }
      article.append(meta);
      if (message.status === "pending") {
        const bubble = node("div", undefined, "bubble typing");
        bubble.setAttribute("role", "status");
        for (let index = 0; index < 3; index++) bubble.append(node("span"));
        bubble.append(node("div", "Thinking…", "typing-label"));
        article.append(bubble);
      } else if (message.role === "user") article.append(node("div", message.content, "bubble"));
      else {
        article.append(messageBody(message.content));
        if (navigator.clipboard) { const copy = node("button", "Copy", "copy"); copy.type = "button"; copy.setAttribute("aria-label", "Copy assistant response"); copy.onclick = async () => { try { await navigator.clipboard.writeText(message.content); copy.textContent = "Copied"; } catch { copy.textContent = "Copy unavailable"; } }; meta.append(copy); }
      }
      for (const file of message.attachments||[]) {
        const card=node("div",undefined,"file");
        card.append(...fileCard(file,Math.ceil(file.size/1024)+" KB · Attached"));
        article.append(card);
      }
      for (const file of message.files||[]) {
        const button=action("Download "+file.name,()=>this._download(file),"file");
        button.replaceChildren(...fileCard(file,file.name.split(".").pop().toUpperCase()+" · Download"),icon("download"));
        article.append(button);
      }
      if(message.changes?.length) {
        const updates={save:"Memory saved",update:"Memory updated",delete:"Memory deleted"};
        const label=[...new Set(message.changes.map(op=>updates[op]))].join(" · ");
        const manage=action(label,()=>this._memories(),"changes","memory");manage.append(node("span",label));article.append(manage);
      }
      this._list.append(article);
    }
    if (nearBottom || forceScroll) requestAnimationFrame(() => { this._timeline.scrollTop = this._timeline.scrollHeight; });
  }

  disconnectedCallback() {
    this._systemTheme.removeEventListener("change", this._themeChange);
    window.removeEventListener("storage", this._storageChange);
    window.removeEventListener("location-changed", this._locationChanged);
    window.removeEventListener("popstate", this._locationChanged);
    document.removeEventListener("pointerdown", this._outsideMenu, true);
    this._settingsPage?.dispose();
    this._settingsHost?.remove();
    this._generation++;
    clearTimeout(this._pollTimer);
    clearTimeout(this._voiceTimer);
  }
}

if (!customElements.get("chatgpt-assist-panel")) customElements.define("chatgpt-assist-panel", ChatGPTAssistPanel);
