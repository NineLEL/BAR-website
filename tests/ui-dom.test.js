"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const pure = require("../app-pure");

function createClassList(el) {
  function list() {
    return (el._className || "").trim().split(/\s+/).filter(Boolean);
  }
  return {
    add: (...names) => {
      const next = new Set(list());
      names.forEach((n) => next.add(n));
      el._className = Array.from(next).join(" ");
    },
    remove: (...names) => {
      const drop = new Set(names);
      el._className = list().filter((n) => !drop.has(n)).join(" ");
    },
    toggle: (name, force) => {
      const has = list().includes(name);
      const want = force === undefined ? !has : !!force;
      if (want) el.classList.add(name);
      else el.classList.remove(name);
      return want;
    },
    contains: (name) => list().includes(name),
  };
}

function matchesSimpleSelector(el, selector) {
  if (!selector) return false;
  if (selector.startsWith(".")) {
    const bracket = selector.indexOf("[");
    if (bracket === -1) return el.classList.contains(selector.slice(1));
    const cls = selector.slice(1, bracket);
    const attr = selector.slice(bracket + 1, -1);
    return el.classList.contains(cls) && el.attributes.has(attr);
  }
  if (selector.startsWith("#")) return el.id === selector.slice(1);
  return el.tagName.toLowerCase() === selector.toLowerCase();
}

function createElement(doc, tagName) {
  const el = {
    tagName: String(tagName).toUpperCase(),
    _id: "",
    _className: "",
    _textContent: "",
    attributes: new Map(),
    dataset: {},
    style: {},
    children: [],
    parentNode: null,
    hidden: false,
    disabled: false,
    checked: false,
    readOnly: false,
    open: false,
    value: "",
    type: "",
    title: "",
    placeholder: "",
    classList: null,
    get id() { return this._id; },
    set id(v) {
      if (this._id && doc._byId.get(this._id) === this) doc._byId.delete(this._id);
      this._id = String(v);
      if (this._id) doc._byId.set(this._id, this);
    },
    get className() { return this._className; },
    set className(v) { this._className = String(v || ""); },
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join("");
    },
    set textContent(v) {
      this._textContent = String(v ?? "");
      this.children = [];
    },
    get innerHTML() { return ""; },
    set innerHTML(v) {
      if (v === "") {
        this.children = [];
        this._textContent = "";
      }
    },
    get offsetWidth() { return 100; },
    appendChild(child) {
      if (!child) return child;
      if (child.isFragment) {
        child.children.slice().forEach((c) => this.appendChild(c));
        child.children = [];
        return child;
      }
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      const index = this.children.indexOf(ref);
      if (index === -1) return this.appendChild(child);
      child.parentNode = this;
      this.children.splice(index, 0, child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) this.children.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [];
      this._textContent = "";
      nodes.forEach((n) => this.appendChild(n));
    },
    setAttribute(name, value) {
      const str = String(value);
      this.attributes.set(name, str);
      if (name === "id") this.id = str;
      if (name.startsWith("data-")) this.dataset[name.slice(5)] = str;
    },
    getAttribute(name) {
      return this.attributes.has(name) ? this.attributes.get(name) : null;
    },
    querySelectorAll(selector) {
      const out = [];
      function walk(node) {
        for (const child of node.children) {
          if (matchesSimpleSelector(child, selector)) out.push(child);
          walk(child);
        }
      }
      walk(this);
      return out;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    focus() { doc.activeElement = this; },
    select() {},
  };
  el.classList = createClassList(el);
  return el;
}

function mountApp(options = {}) {
  const storageMap = options.storageMap || new Map();
  const doc = {
    _byId: new Map(),
    activeElement: null,
    body: null,
    createElement(tag) { return createElement(doc, tag); },
    createDocumentFragment() {
      return {
        isFragment: true,
        children: [],
        appendChild(c) { this.children.push(c); return c; },
      };
    },
    getElementById(id) { return doc._byId.get(id) || null; },
    querySelectorAll(selector) { return doc.body.querySelectorAll(selector); },
    querySelector(selector) { return doc.body.querySelector(selector); },
  };
  doc.body = createElement(doc, "body");

  function addEl(tag, id, attrs = {}) {
    const el = doc.createElement(tag);
    if (id) el.id = id;
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === "class") el.className = v;
      else if (k === "checked") el.checked = !!v;
      else if (k === "value") el.value = String(v);
      else if (k === "disabled") el.disabled = !!v;
      else if (k === "hidden") el.hidden = !!v;
      else el.setAttribute(k, v);
    });
    doc.body.appendChild(el);
    return el;
  }

  addEl("input", "charLimit", { value: "16384" });
  addEl("input", "b64url", { checked: true });

  const tabSpecs = [
    ["defs", true],
    ["units", false],
    ["library", false],
    ["decode", false],
    ["utilities", false],
  ];
  tabSpecs.forEach(([name, active]) => {
    const btn = addEl("button", `tab-${name}`, {
      class: active ? "tab active" : "tab",
      "data-tab": name,
      "aria-selected": active ? "true" : "false",
      tabindex: active ? "0" : "-1",
    });
    btn.appendChild(addEl("span", `tab-${name}-count`, { class: "tab-count" }));
    addEl("section", `panel-${name}`, {
      class: active ? "panel active" : "panel",
      hidden: !active,
    });
  });

  [
    "copyAllForBar", "resetAll", "defsAdd", "unitsAdd", "defsPack", "unitsPack",
    "defsClear", "unitsClear", "defsCopyAll", "defsCopyCombined",
    "unitsCopyAll", "unitsCopyCombined", "defsLibReload", "unitsLibReload",
    "libReload", "libEnableAll", "libDisableAll", "libSearchClear",
    "modoptionsReset", "modoptionsSearchClear", "modoptionsCopyOnly", "modoptionsPreviewToggle",
    "decodeBtn", "utilityEncode", "utilityDecode", "utilityMinify",
    "utilityPrettify", "utilityClear", "utilityUseOutput", "utilityCopy",
  ].forEach((id) => addEl("button", id));

  addEl("details", "modoptionsSection", { open: false, hidden: false });
  addEl("span", "modoptionsSummary", { class: "section-pill" });
  addEl("div", "modoptionsPresets");
  addEl("input", "lobbyEnabled", { checked: false });
  addEl("div", "lobbyFields", { hidden: true });
  ["lobbyRename", "lobbyPreset", "lobbyMap", "modoptionsSearch"].forEach((id) => addEl("input", id, { value: "" }));
  addEl("textarea", "lobbyExtra", { value: "" });
  ["modoptionsModifiedOnly", "modoptionsShowHidden"].forEach((id) => addEl("input", id, { checked: false }));
  addEl("pre", "modoptionsPreview", { hidden: true });
  addEl("div", "modoptionsList");

  [
    "defsInputs", "defsPackNotice", "defsSlots",
    "unitsInputs", "unitsPackNotice", "unitsSlots",
    "libDefs", "libUnits",
  ].forEach((id) => addEl("div", id));

  ["defsSlotSummary", "unitsSlotSummary"].forEach((id) => addEl("span", id, { class: "section-pill" }));
  addEl("div", "libStatus", { class: "status-banner" });
  addEl("input", "libSearch", { value: "" });
  addEl("input", "libEnabledOnly", { checked: false });
  ["decodeInput", "utilityInput", "utilityOutput"].forEach((id) => addEl("textarea", id));
  addEl("pre", "decodeOutput");
  addEl("input", "utilityUrlSafe", { checked: false });
  addEl("p", "utilityStatus");
  addEl("div", "toast", { class: "toast", hidden: true });

  const libData = options.libData || {
    defs: [
      { name: "economy/alpha.lua", enabled: true, chars: 19, content: "local a = 1\nreturn a" },
      { name: "scav/beta.lua", enabled: false, chars: 11, content: "local b = 2" },
    ],
    units: [
      { name: "arm/pawns.lua", enabled: true, chars: 26, content: "{ armpw = { maxthisunit = 1 } }" },
    ],
  };

  let fetchCalls = 0;
  let toggleCalls = [];
  const timers = new Map();
  let nextTimerId = 1;

  const libraryApi = {
    isServerMode: () => false,
    fetchLibrary: () => {
      fetchCalls++;
      return Promise.resolve(structuredClone(libData));
    },
    toggle: (kind, name, enabled) => {
      toggleCalls.push({ kind, name, enabled });
      return Promise.resolve({ ok: true, status: 200 });
    },
    fetchVersion: () => Promise.resolve({ version: "static" }),
  };

  const copiedTexts = [];
  const sampleCatalog = options.catalog || {
    sections: [
      { key: "options_experimental", name: "Experimental", desc: "", weight: 1, hidden: false },
      { key: "raptor_defense_options", name: "Raptors", desc: "", weight: 4, hidden: false },
      { key: "scav_defense_options", name: "Scavengers", desc: "", weight: 3, hidden: false },
      { key: "options_extra", name: "Extras", desc: "", weight: 2, hidden: false },
    ],
    options: [
      { key: "experimentallegionfaction", name: "Legion Faction", desc: "3rd faction", type: "bool", section: "options_experimental", def: false, hidden: false },
      {
        key: "raptor_difficulty",
        name: "Base Difficulty",
        desc: "Raptors difficulty",
        type: "list",
        section: "raptor_defense_options",
        def: "normal",
        hidden: false,
        items: [
          { key: "normal", name: "Normal", desc: "Normal" },
          { key: "hard", name: "Hard", desc: "Hard" },
        ],
      },
      {
        key: "scav_difficulty",
        name: "Base Difficulty",
        desc: "Scavs difficulty",
        type: "list",
        section: "scav_defense_options",
        def: "normal",
        hidden: false,
        items: [
          { key: "normal", name: "Normal", desc: "Normal" },
          { key: "hard", name: "Hard", desc: "Hard" },
        ],
      },
      { key: "experimentalextraunits", name: "Extra Units Pack", desc: "", type: "bool", section: "options_extra", def: false, hidden: false },
      { key: "scavunitsforplayers", name: "Scavengers Units Pack", desc: "", type: "bool", section: "options_extra", def: false, hidden: false },
    ],
  };

  const sandbox = {
    BARAppPure: pure,
    BARLibraryApi: libraryApi,
    BARModoptionsCatalog: sampleCatalog,
    document: doc,
    window: {},
    navigator: {
      clipboard: {
        writeText: (text) => {
          copiedTexts.push(text);
          return Promise.resolve();
        },
      },
    },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
    },
    setTimeout(fn) {
      const id = nextTimerId++;
      timers.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    globalThis: null,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;

  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  vm.createContext(sandbox);
  vm.runInContext(appSource, sandbox, { filename: "app.js" });

  return {
    doc,
    sandbox,
    storageMap,
    copiedTexts,
    getFetchCalls: () => fetchCalls,
    getToggleCalls: () => toggleCalls,
    flushTimers: () => {
      for (const [id, fn] of Array.from(timers.entries())) {
        timers.delete(id);
        fn();
      }
    },
  };
}

test("UI boots with collapsed library snippets, collapsed empty slots, and live tab counts", async () => {
  const app = mountApp();
  await Promise.resolve();

  const locked = app.doc.getElementById("defsInputs").querySelectorAll(".snippet").filter((el) => el.classList.contains("locked"));
  assert.equal(locked.length, 1);
  assert.equal(locked[0].classList.contains("is-collapsed"), true);
  const lockedTextarea = locked[0].querySelector("textarea");
  assert.equal(lockedTextarea.hidden, true);
  assert.equal(lockedTextarea.style.display, "none");

  assert.equal(app.doc.getElementById("tab-defs-count").textContent, "1/30");
  assert.equal(app.doc.getElementById("tab-units-count").textContent, "1/30");
  assert.equal(app.doc.getElementById("tab-library-count").textContent, "2 on");

  const defsSlots = app.doc.getElementById("defsSlots");
  const allSlotCards = defsSlots.querySelectorAll(".slot");
  assert.equal(allSlotCards.length, 30);
  const emptyDetails = defsSlots.querySelector(".empty-slots-group");
  assert.ok(emptyDetails);
  assert.equal(emptyDetails.open, false);
  assert.equal(emptyDetails.querySelectorAll(".slot").length, 29);
});

test("UI surfaces autoPack errors above slots and preserves expanded command previews", async () => {
  const app = mountApp();
  await Promise.resolve();

  const slotZero = app.doc.getElementById("defsSlots").querySelector(".slot");
  const showCmdBtn = slotZero.querySelectorAll("button")[0];
  showCmdBtn.onclick();
  assert.equal(app.doc.getElementById("command-tweakdefs-0").style.display, "block");

  const manualBox = app.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked"));
  const ta = manualBox.querySelector("textarea");
  ta.value = 'local broken = "unterminated';
  ta.oninput();
  app.flushTimers();

  assert.equal(app.doc.getElementById("command-tweakdefs-0").style.display, "block", "re-render should keep command preview open");

  app.doc.getElementById("defsPack").onclick();
  const noticeHost = app.doc.getElementById("defsPackNotice");
  assert.equal(noticeHost.querySelectorAll(".pack-notice").length, 1);
  assert.match(noticeHost.textContent, /Auto-pack not applied/);
});

test("UI quick actions format Lua, load examples, and restore persisted editor drafts", async () => {
  const storageMap = new Map();
  const app = mountApp({ storageMap });
  await Promise.resolve();

  const manualBox = app.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked"));
  const buttons = manualBox.querySelectorAll("button");
  const prettifyBtn = buttons.find((b) => b.textContent === "Prettify");
  const exampleBtn = buttons.find((b) => b.textContent === "Load example");
  const ta = manualBox.querySelector("textarea");

  exampleBtn.onclick();
  assert.match(ta.value, /UnitDefs/);

  ta.value = "for k,v in pairs(UnitDefs) do v.metalcost=1 end";
  ta.oninput();
  prettifyBtn.onclick();
  assert.ok(ta.value.includes("\n"), "Prettify should format single-line Lua into multi-line indented code");

  const charLimit = app.doc.getElementById("charLimit");
  charLimit.value = "12000";
  charLimit.oninput();

  const b64url = app.doc.getElementById("b64url");
  b64url.checked = false;
  b64url.onchange();

  const rebooted = mountApp({ storageMap });
  await Promise.resolve();
  assert.equal(rebooted.doc.getElementById("charLimit").value, "12000");
  assert.equal(rebooted.doc.getElementById("b64url").checked, false);
  const restoredTa = rebooted.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked")).querySelector("textarea");
  assert.equal(restoredTa.value, ta.value);
});

test("Library tab toggles optimistically without refetching and filters enabled items", async () => {
  const app = mountApp();
  await Promise.resolve();
  const initialFetches = app.getFetchCalls();

  const libTab = app.doc.getElementById("tab-library");
  libTab.onclick();
  assert.equal(libTab.getAttribute("aria-selected"), "true");
  assert.equal(app.doc.getElementById("panel-library").hidden, false);

  const libDefs = app.doc.getElementById("libDefs");
  assert.equal(libDefs.querySelectorAll(".slot").length, 2);

  const enabledOnly = app.doc.getElementById("libEnabledOnly");
  enabledOnly.checked = true;
  enabledOnly.onchange();
  assert.equal(libDefs.querySelectorAll(".slot").length, 1);

  const cb = libDefs.querySelector("input");
  cb.checked = false;
  cb.onchange();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(app.getFetchCalls(), initialFetches, "optimistic toggle should not re-fetch the full library");
  assert.equal(app.getToggleCalls().length, 1);
  assert.equal(app.doc.getElementById("tab-library-count").textContent, "1 on");
  assert.equal(libDefs.querySelectorAll("input").length, 0);
  assert.match(libDefs.textContent, /No enabled filenames match your filter/);

  let prevented = false;
  app.doc.getElementById("tab-defs").onkeydown({ key: "ArrowRight", preventDefault: () => { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(app.doc.getElementById("tab-units").getAttribute("aria-selected"), "true");
});

test("UI packs tweakunits cleanly, reports distinct overflow blockers, and preserves input nodes on b64url toggle", async () => {
  const libData = {
    defs: [
      { name: "alpha.lua", enabled: true, chars: 12, content: "local a = 1\n" },
      { name: "beta.lua", enabled: true, chars: 12, content: "local b = 2\n" },
    ],
    units: [
      { name: "arm/pawns.lua", enabled: true, chars: 26, content: "{ armpw = { maxthisunit = 1 } }" },
      { name: "cor/ak.lua", enabled: true, chars: 26, content: "{ corak = { maxthisunit = 1 } }" },
    ],
  };
  const app = mountApp({ libData });
  await Promise.resolve();

  // 1. unitsPack should pack tweakunits without ReferenceError on findUnsupportedTweakUnitFieldSources
  app.doc.getElementById("unitsPack").onclick();
  assert.equal(app.doc.getElementById("unitsSlotSummary").textContent, "1/30 active · packed");
  assert.equal(app.doc.getElementById("unitsPackNotice").textContent, "");

  // 2. Overflowing autoPack with distinct oversized sources should report each distinct source name
  const libDataOverflow = {
    defs: [
      { name: "alpha.lua", enabled: true, chars: 920, content: "local a = '" + "a".repeat(900) + "'" },
      { name: "beta.lua", enabled: true, chars: 920, content: "local b = '" + "b".repeat(900) + "'" },
    ],
    units: [],
  };
  const overflowApp = mountApp({ libData: libDataOverflow });
  await Promise.resolve();
  overflowApp.doc.getElementById("charLimit").value = "1000";
  const defsManual = overflowApp.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked")).querySelector("textarea");
  defsManual.value = "local big = '" + "x".repeat(900) + "'";
  defsManual.oninput();
  overflowApp.doc.getElementById("defsPack").onclick();
  const notice = overflowApp.doc.getElementById("defsPackNotice").textContent;
  assert.match(notice, /Auto-pack not applied/);
  assert.match(notice, /tweaks\/defs\/alpha\.lua \(\d+ chars over limit\)/);
  assert.match(notice, /tweaks\/defs\/beta\.lua \(\d+ chars over limit\)/);
  assert.match(notice, /Snippet 1 \(\d+ chars over limit\)/);

  // 3. Toggling b64url should re-render slots without destroying/recreating existing input textareas
  const beforeTa = app.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked")).querySelector("textarea");
  const b64url = app.doc.getElementById("b64url");
  b64url.checked = false;
  b64url.onchange();
  const afterTa = app.doc.getElementById("defsInputs").querySelectorAll(".snippet").find((el) => !el.classList.contains("locked")).querySelector("textarea");
  assert.equal(afterTa, beforeTa);
});

test("UI icons are standardized on Iconify using the single lucide icon pack", async () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const body = html.slice(html.indexOf("<body>"));
  assert.match(html, /iconify-icon\.min\.js/);
  assert.doesNotMatch(body, /<svg\b/i);

  const htmlIcons = Array.from(body.matchAll(/<iconify-icon\b[^>]*\bicon="([^"]+)"/g), (m) => m[1]);
  assert.ok(htmlIcons.length > 0, "expected Iconify icons in index.html");
  for (const name of htmlIcons) {
    assert.match(name, /^lucide:[a-z0-9-]+$/);
  }

  const appSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.doesNotMatch(appSrc, /⛔/);
  const jsIcons = Array.from(appSrc.matchAll(/setAttribute\("icon",\s*"([^"]+)"\)/g), (m) => m[1]);
  assert.ok(jsIcons.length > 0, "expected Iconify icons in app.js");
  for (const name of jsIcons) {
    assert.match(name, /^lucide:[a-z0-9-]+$/);
  }

  const app = mountApp({ libData: { defs: [], units: [] } });
  await Promise.resolve();
  app.doc.getElementById("charLimit").value = "1000";
  const ta = app.doc.getElementById("defsInputs").querySelectorAll(".snippet")[0].querySelector("textarea");
  ta.value = "local big = '" + "x".repeat(900) + "'";
  ta.oninput();
  app.flushTimers();
  const alertEl = app.doc.getElementById("defsSlots").querySelector(".limit-alert");
  assert.ok(alertEl, "expected over-limit alert element");
  const iconEl = alertEl.querySelector("iconify-icon");
  assert.ok(iconEl, "expected iconify-icon inside over-limit alert");
  assert.equal(iconEl.getAttribute("icon"), "lucide:ban");
  assert.match(alertEl.textContent, /^DO NOT PASTE — \d+ characters over the lobby limit\./);
});

test("Modoptions presets, lobby ordering, Copy all for BAR auto-pack & failure guard, and persistence", async () => {
  const storageMap = new Map();
  const app = mountApp({ storageMap });
  await Promise.resolve();

  // 1. Apply 1-click preset
  const presetBtn = app.doc.getElementById("modoptionsPresets").querySelectorAll("button")
    .find((b) => b.getAttribute("data-preset-id") === "raptors-legion");
  assert.ok(presetBtn);
  presetBtn.onclick();
  assert.equal(app.doc.getElementById("modoptionsSummary").textContent, "2 settings");

  // 2. Enable optional multiplayer lobby commands
  const lobbyEnabled = app.doc.getElementById("lobbyEnabled");
  lobbyEnabled.checked = true;
  lobbyEnabled.onchange();
  assert.equal(app.doc.getElementById("lobbyFields").hidden, false);

  const lobbyPreset = app.doc.getElementById("lobbyPreset");
  lobbyPreset.value = "coop";
  lobbyPreset.oninput();
  const lobbyExtra = app.doc.getElementById("lobbyExtra");
  lobbyExtra.value = "!addbot 1";
  lobbyExtra.oninput();
  assert.equal(app.doc.getElementById("modoptionsSummary").textContent, "2 settings · 2 lobby");

  // 3. Copy all for BAR should auto-pack unpacked snippets and copy in order: lobby -> modoptions -> tweakunits -> tweakdefs
  app.doc.getElementById("copyAllForBar").onclick();
  await Promise.resolve();
  assert.equal(app.copiedTexts.length, 1);
  const lines = app.copiedTexts[0].split("\n");
  assert.equal(lines[0], "!preset coop");
  assert.equal(lines[1], "!addbot 1");
  assert.equal(lines[2], "!bset experimentallegionfaction 1");
  assert.equal(lines[3], "!bset raptor_difficulty hard");
  assert.match(lines[4], /^!bset tweakunits /);
  assert.match(lines[5], /^!bset tweakdefs /);
  assert.match(app.doc.getElementById("toast").textContent, /^Copied 6 commands! Paste into BAR chat/);

  // 4. Persistence: reboot with same storageMap restores modoptions & lobby state
  const rebooted = mountApp({ storageMap });
  await Promise.resolve();
  assert.equal(rebooted.doc.getElementById("modoptionsSummary").textContent, "2 settings · 2 lobby");
  assert.equal(rebooted.doc.getElementById("lobbyEnabled").checked, true);
  assert.equal(rebooted.doc.getElementById("lobbyPreset").value, "coop");
  assert.equal(rebooted.doc.getElementById("lobbyExtra").value, "!addbot 1");

  // 5. Tab visibility: modoptionsSection hides on library/decode/utilities and returns on defs/units
  rebooted.doc.getElementById("tab-library").onclick();
  assert.equal(rebooted.doc.getElementById("modoptionsSection").hidden, true);
  rebooted.doc.getElementById("tab-units").onclick();
  assert.equal(rebooted.doc.getElementById("modoptionsSection").hidden, false);

  // 6. Copy all for BAR aborts without copying if a snippet fails packing
  const manualTa = rebooted.doc.getElementById("defsInputs").querySelectorAll(".snippet")
    .find((el) => !el.classList.contains("locked")).querySelector("textarea");
  manualTa.value = 'local broken = "unterminated';
  manualTa.oninput();
  const countBefore = rebooted.copiedTexts.length;
  rebooted.doc.getElementById("copyAllForBar").onclick();
  await Promise.resolve();
  assert.equal(rebooted.copiedTexts.length, countBefore);
  assert.match(rebooted.doc.getElementById("toast").textContent, /Could not pack tweakdefs/);
});
