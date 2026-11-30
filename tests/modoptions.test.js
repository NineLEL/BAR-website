"use strict";

const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sync = require("../scripts/sync-modoptions");
const catalog = require("../modoptions-catalog");

describe("sync-modoptions parser and catalog builder", () => {
  test("parses Lua concatenation, color codes, negative numbers, hidden sections, and excludes tweak slots", () => {
    const fixture = `
      local options = {
        {
          key = "options_main",
          name = "Main",
          desc = "",
          type = "section",
          weight = 7,
        },
        {
          key = "dev",
          name = "_DEV",
          desc = "Internal dev options",
          type = "section",
          hidden = true,
          weight = -5,
        },
        {
          key = "sub_header",
          section = "options_main",
          type = "separator",
        },
        {
          key = "norush_time",
          name = "No Rush Time" .. "\\255\\128\\128\\128" .. " [minutes]",
          desc = "First line\\n" .. "\\255\\075\\000\\100" .. "Second line",
          type = "number",
          section = "options_main",
          def = 5,
          min = -10,
          max = 60,
          step = 1,
        },
        {
          key = "dev_flag",
          name = "Dev Flag",
          desc = "Hidden by section",
          type = "bool",
          section = "dev",
          def = false,
        },
        {
          key = "tweakdefs",
          name = "Tweak Defs",
          type = "string",
          section = "options_main",
          def = "",
        },
        {
          key = "tweakunits12",
          name = "Tweak Units 12",
          type = "string",
          section = "options_main",
          def = "",
        },
      }
      return options
    `;

    const entries = sync.parseModoptionsLua(fixture);
    const built = sync.buildCatalog(entries, "fixture.lua");

    assert.equal(built.sections.length, 2);
    assert.equal(built.sections[0].key, "options_main");
    assert.equal(built.sections[1].weight, -5);
    assert.equal(built.sections[1].hidden, true);

    assert.deepEqual(built.options.map((o) => o.key), ["norush_time", "dev_flag"]);
    assert.equal(built.options[0].name, "No Rush Time [minutes]");
    assert.equal(built.options[0].desc, "First line\nSecond line");
    assert.equal(built.options[0].min, -10);
    assert.equal(built.options[0].hidden, false);
    assert.equal(built.options[1].hidden, true);
  });

  test("committed modoptions-catalog.js is well-formed and contains verified preset keys", () => {
    const raw = fs.readFileSync(path.join(__dirname, "..", "modoptions-catalog.js"), "utf8");
    assert.equal(raw.includes("\u00ff") || raw.includes("\\u00ff"), false);
    assert.ok(catalog.sections.length >= 5);
    assert.ok(catalog.options.length >= 100);

    for (const key of [
      "experimentallegionfaction",
      "experimentalextraunits",
      "scavunitsforplayers",
      "raptor_difficulty",
      "scav_difficulty"
    ]) {
      assert.ok(catalog.options.some((o) => o.key === key), "Expected catalog key: " + key);
    }

    for (const opt of catalog.options) {
      assert.equal(/^tweak(defs|units)\d*$/i.test(opt.key), false);
    }
  });
});
