"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { SITE_FILES } = require("../server");
const { buildPages } = require("../scripts/build-pages");

test("Pages builder packages static assets and a deterministically ordered library", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bar-pages-src-"));
  const output = fs.mkdtempSync(path.join(os.tmpdir(), "bar-pages-out-"));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(output, { recursive: true, force: true });
  });
  for (const file of SITE_FILES)
    fs.writeFileSync(path.join(root, file), file);
  fs.writeFileSync(path.join(root, ".env"), "private value");
  const tweaks = path.join(root, "tweaks");
  fs.mkdirSync(path.join(tweaks, "defs", "nested"), { recursive: true });
  fs.mkdirSync(path.join(tweaks, "units"), { recursive: true });
  fs.writeFileSync(path.join(tweaks, "defs", "z.lua"), "return 'z'");
  fs.writeFileSync(path.join(tweaks, "defs", "nested", "a.lua"), "return 'a'");
  fs.writeFileSync(path.join(tweaks, "defs", "hidden.lua"), "return 'hidden'");
  fs.writeFileSync(path.join(tweaks, "units", "ignored.txt"), "not lua");
  fs.writeFileSync(path.join(tweaks, "state.defaults.json"), JSON.stringify({ "defs/z.lua": false }));
  fs.writeFileSync(path.join(tweaks, "hidden.json"), JSON.stringify({ "defs/hidden.lua": "redundant" }));

  const library = buildPages(root, output);
  assert.deepEqual(library.defs.map((file) => file.name), ["nested/a.lua", "z.lua"]);
  assert.equal(library.defs[0].enabled, true);
  assert.equal(library.defs[0].chars, "return 'a'".length);
  assert.equal(library.defs[1].enabled, false);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output, "library.json"), "utf8")), library);
  const modsCatalog = JSON.parse(fs.readFileSync(path.join(output, "mods.json"), "utf8"));
  assert.equal(modsCatalog.staticMode, true);
  assert.ok(Array.isArray(modsCatalog.mods) && modsCatalog.mods.length >= 6);
  assert.ok(Array.isArray(modsCatalog.sources) && modsCatalog.sources.length >= 1);
  for (const mod of modsCatalog.mods) {
    assert.match(mod.fallbackCoverUrl, /^src\/assets\/images\/mod_cover_.*\.jpg$/);
    assert.equal(mod.coverUrl.startsWith("/"), false, "coverUrl must not be root-relative: " + mod.coverUrl);
    if (mod.sourceType === "bar-widgets") {
      assert.equal(mod.luaSource, "");
      assert.equal(mod.hasLuaSource, false);
    }
  }
  assert.equal(fs.readFileSync(path.join(output, "index.html"), "utf8"), "index.html");
  assert.deepEqual(fs.readdirSync(output).sort(), SITE_FILES.concat(["library.json", "mods.json"]).sort());
  assert.equal(fs.existsSync(path.join(output, ".env")), false);
});
