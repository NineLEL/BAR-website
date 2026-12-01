"use strict";

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const pure = require("../app-pure");
const modsPure = require("../mods-pure");
const { createModsDb } = require("../mods-db");
const { syncAllSources, safeGitHubFetch } = require("../mods-sync");
const { createServer } = require("../server");

function httpReq(port, method, urlPath, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: "127.0.0.1", port, path: urlPath, method, headers }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    r.on("error", reject);
    if (body) r.write(body);
    r.end();
  });
}

describe("mods-pure: static Lua widget:GetInfo() parser", () => {
  it("parses standard widget:GetInfo() with comments, escapes, long strings, and string concat without executing Lua", () => {
    const lua = `
-- Top comment mentioning widget:GetInfo() falsely
--[[
function widget:GetInfo()
  return { name = "Commented Out Fake" }
end
]]
function widget:GetInfo()
  return {
    name      = "Pipette " .. "Build",
    desc      = [[
Copy a blueprint of the unit under cursor.
Supports Shift+Q hotkey.]],
    author    = "Errrrrrr",
    date      = "May 20, 2023",
    license   = "GNU GPL, v2 or later",
    version   = "1.2",
    layer     = -5,
    enabled   = true,
    handler   = false,
    -- Malicious expression must be safely skipped and NEVER evaluated
    evil      = os.execute("rm -rf /"),
    nested    = { a = 1, b = { c = "ignored" } }
  }
end
`;
    const parsed = modsPure.parseWidgetGetInfo(lua);
    assert.equal(parsed.found, true);
    assert.equal(parsed.info.name, "Pipette Build");
    assert.match(parsed.info.desc, /^Copy a blueprint/);
    assert.equal(parsed.info.author, "Errrrrrr");
    assert.equal(parsed.info.version, "1.2");
    assert.equal(parsed.info.layer, -5);
    assert.equal(parsed.info.enabled, true);
    assert.equal(parsed.info.handler, false);
    assert.equal(parsed.info.evil, undefined);
  });

  it("supports widget.GetInfo = function() syntax and returns found=false for non-widgets", () => {
    const altLua = `
widget.GetInfo = function()
  return {
    ["name"] = "Alt Syntax Widget",
    desc = "Uses escaped \\"quotes\\" safely",
    author = "Tester"
  }
end
`;
    const parsed = modsPure.parseWidgetGetInfo(altLua);
    assert.equal(parsed.found, true);
    assert.equal(parsed.info.name, "Alt Syntax Widget");
    assert.equal(parsed.info.desc, 'Uses escaped "quotes" safely');
    assert.equal(parsed.info.author, "Tester");

    const nonWidget = "local x = 1\nreturn x\n";
    assert.equal(modsPure.parseWidgetGetInfo(nonWidget).found, false);
  });
});

describe("mods-pure: Base64URL !bset decoder & validator", () => {
  it("decodes and validates valid !bset tweakunits and tweakdefs commands", () => {
    const unitsLua = "{ armpw = { metalcost = 35 }, corak = { metalcost = 38 } }";
    const defsLua = 'for k, ud in pairs(UnitDefs) do ud.metalcost = (ud.metalcost or 0) * 1.1 end';
    const unitsCmd = pure.buildCommand("tweakunits", 0, pure.luaMinify(unitsLua), true).cmd;
    const defsCmd = pure.buildCommand("tweakdefs", 2, pure.luaMinify(defsLua), true).cmd;

    const uReport = modsPure.decodeAndValidateBset(unitsCmd);
    assert.equal(uReport.valid, true);
    assert.equal(uReport.primaryKind, "tweakunits");
    assert.deepEqual(uReport.unitsTouched, ["armpw", "corak"]);
    assert.equal(uReport.entries[0].isBase64Url, true);
    assert.equal(uReport.errors.length, 0);

    const dReport = modsPure.decodeAndValidateBset(defsCmd);
    assert.equal(dReport.valid, true);
    assert.equal(dReport.primaryKind, "tweakdefs");
    assert.equal(dReport.entries[0].slot, 2);
    assert.match(dReport.formattedLua, /UnitDefs/);
  });

  it("rejects out-of-range slots, invalid Base64, syntax errors, and non-table tweakunits", () => {
    const badSlot = modsPure.decodeAndValidateBset("!bset tweakunits30 e30");
    assert.equal(badSlot.valid, false);
    assert.match(badSlot.errors[0], /out of range/);

    const badB64 = modsPure.decodeAndValidateBset("!bset tweakdefs $$$NOT_BASE64$$$");
    assert.equal(badB64.valid, false);
    assert.match(badB64.errors[0], /non-Base64/);

    const badLua = pure.buildCommand("tweakdefs", 0, 'local x = "unterminated', true).cmd;
    const synReport = modsPure.decodeAndValidateBset(badLua);
    assert.equal(synReport.valid, false);
    assert.match(synReport.errors[0], /Lua syntax error/);

    const nonTableUnits = pure.buildCommand("tweakunits", 0, "local x = 1", true).cmd;
    const tuReport = modsPure.decodeAndValidateBset(nonTableUnits);
    assert.equal(tuReport.valid, false);
    assert.match(tuReport.errors[0], /Invalid tweakunits table/);
  });

  it("flags standard Base64 padding with a warning and rejects over-limit lines", () => {
    const stdCmd = "!bset tweakunits " + pure.b64encode("{ armpw = { hp = 1 } }", false);
    const stdReport = modsPure.decodeAndValidateBset(stdCmd);
    assert.equal(stdReport.valid, true);
    assert.ok(stdReport.warnings.some((w) => /standard Base64/i.test(w)));

    const huge = pure.buildCommand("tweakdefs", 0, "local s = '" + "a".repeat(1500) + "'", true).cmd;
    const overReport = modsPure.decodeAndValidateBset(huge, { charLimit: 1000 });
    assert.equal(overReport.valid, false);
    assert.ok(overReport.errors.some((e) => /over Teiserver/i.test(e)));
  });
});

describe("mods-pure: GitHub source allowlist & SSRF guard", () => {
  it("accepts valid GitHub repos and Gists and rejects non-GitHub/private hosts", async () => {
    assert.equal(modsPure.validateGitHubSourceInput({ url: "beyond-all-reason/BAR-Widgets" }).source.kind, "bar-widgets");
    assert.equal(modsPure.validateGitHubSourceInput({ url: "https://github.com/zxbc/BAR_widgets" }).source.kind, "github-repo");
    assert.equal(modsPure.validateGitHubSourceInput({ url: "https://gist.github.com/alice/0123456789abcdef01234567" }).source.kind, "github-gist");

    for (const bad of [
      "http://127.0.0.1:8080/api",
      "http://169.254.169.254/latest/meta-data",
      "https://evil.example.com/owner/repo",
      "javascript:alert(1)",
      "../etc/passwd"
    ]) {
      const res = modsPure.validateGitHubSourceInput({ url: bad });
      assert.equal(res.ok, false, "Should reject: " + bad);
    }

    await assert.rejects(() => safeGitHubFetch("https://169.254.169.254/latest", {}, () => { throw new Error("should not call fetch"); }), /Blocked outbound/);
    assert.equal(modsPure.sanitizeExternalUrl("javascript:alert(1)"), "");
    assert.equal(modsPure.sanitizeExternalUrl("https://github.com/beyond-all-reason/BAR-Widgets"), "https://github.com/beyond-all-reason/BAR-Widgets");
    assert.equal(modsPure.sanitizeImageUrl("javascript:alert(1)"), "");
    assert.equal(modsPure.sanitizeImageUrl("http://example.com/a.png"), "");
    assert.equal(modsPure.sanitizeImageUrl("/src/assets/images/mod_cover_tactical_1796091304917.jpg"), "/src/assets/images/mod_cover_tactical_1796091304917.jpg");
    assert.equal(modsPure.sanitizeImageUrl("https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/cover.png"), "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/cover.png");
  });
});

describe("mods-pure: categorization, short descriptions, and cover artwork", () => {
  it("classifies BAR widgets accurately into the 7 functional categories", () => {
    assert.equal(modsPure.inferModCategory({ slug: "gui_radar_range", name: "Radar Range Overlay", description: "Draws radar circles on the map" }), "Map & Tactical");
    assert.equal(modsPure.inferModCategory({ slug: "gui_eco_tracker", name: "Energy Converter Ratio", description: "Shows metal and energy income charts" }), "Economy & Stats");
    assert.equal(modsPure.inferModCategory({ slug: "cmd_pipette_build", name: "Pipette Build", description: "Copy blueprint build order" }), "Commands & Build");
    assert.equal(modsPure.inferModCategory({ slug: "unit_auto_cloak", name: "Auto Cloak", description: "Toggles cloak state on snipers" }), "Unit Control");
    assert.equal(modsPure.inferModCategory({ slug: "gfx_fps_boost", name: "Adaptive Graphics FPS", description: "Dynamic camera shader quality" }), "Visual & Camera");
    assert.equal(modsPure.inferModCategory({ slug: "gui_chat_filter", name: "Chat Filter", description: "Filters noisy lobby messages" }), "UI & HUD");
    assert.equal(modsPure.inferModCategory({ sourceType: "community-tweak", slug: "fast_raiders", name: "Fast Raiders" }), "Game Tweaks");
    assert.equal(modsPure.normalizeCategoryName("Commands"), "Commands & Build");
    assert.equal(modsPure.normalizeCategoryName("Utility"), "UI & HUD");
  });

  it("produces crisp short descriptions and valid category cover URLs", () => {
    const longDesc = "Displays dynamic radar coverage, jammer bubbles, and turret firing arcs across the terrain. Also includes customizable ring opacity, team color blending, and spectator mode overlays for casting matches.";
    const short = modsPure.summarizeModDescription({ description: longDesc }, 110);
    assert.ok(short.length <= 110);
    assert.equal(short, "Displays dynamic radar coverage, jammer bubbles, and turret firing arcs across the terrain.");

    const emptyFallback = modsPure.summarizeModDescription({ category: "Map & Tactical", filename: "gui_ping.lua", author: "Alice" });
    assert.match(emptyFallback, /Map & Tactical/);
    assert.match(emptyFallback, /Alice/);

    for (const cat of modsPure.MOD_CATEGORIES) {
      assert.match(modsPure.getCategoryCoverUrl(cat), /^\/src\/assets\/images\/mod_cover_.*\.jpg$/);
      assert.ok(modsPure.getCategoryDescription(cat).length > 10);
    }
  });
});

describe("mods-sync & HTTP API integration", () => {
  let tmpDir;
  let srv;
  let server;
  let port;

  const mockFetch = async (url) => {
    const mkRes = (body, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => (typeof body === "string" ? JSON.parse(body) : body),
      text: async () => (typeof body === "string" ? body : JSON.stringify(body))
    });

    if (url.includes("/repos/beyond-all-reason/BAR-Widgets/git/trees/")) {
      return mkRes({
        tree: [
          { type: "blob", path: "Widgets/community/gui_test_radar/manifest.json", size: 220 },
          { type: "blob", path: "Widgets/community/gui_test_radar/gui_test_radar.lua", size: 320 }
        ]
      });
    }
    if (url.endsWith("Widgets/community/gui_test_radar/manifest.json")) {
      return mkRes({
        id: "gui_test_radar",
        display_name: "Test Radar Overlay",
        author: "SyncBot",
        version: "2.1.0",
        description: "Synced from manifest.json in BAR-Widgets.",
        last_updated: "2026-09-10T00:00:00.000Z",
        keybindings: [{ action: "toggle_radar", defaultKeysets: ["alt+r"] }]
      });
    }
    if (url.endsWith("Widgets/community/gui_test_radar/gui_test_radar.lua")) {
      return mkRes('function widget:GetInfo()\n  return { name = "Test Radar Overlay", license = "GPLv2", layer = 10, enabled = true }\nend\n');
    }
    if (url.includes("/repos/community-author/bar-extras/git/trees/")) {
      return mkRes({
        tree: [
          { type: "blob", path: "cmd_smart_reclaim.lua", size: 280 },
          { type: "blob", path: "cmd_smart_reclaim.png", size: 12000 },
          { type: "blob", path: "helper_not_a_widget.lua", size: 40 }
        ]
      });
    }
    if (url.endsWith("/community-author/bar-extras/main/cmd_smart_reclaim.lua")) {
      return mkRes('function widget:GetInfo()\n  return { name = "Smart Reclaim", desc = "Queues reclaim cleanly.", author = "CommDev", version = "0.9" }\nend\n');
    }
    if (url.endsWith("/community-author/bar-extras/main/helper_not_a_widget.lua")) {
      return mkRes("return { helper = true }\n");
    }
    if (url.includes("/gists/abcdef0123456789abcdef01")) {
      return mkRes({
        id: "abcdef0123456789abcdef01",
        html_url: "https://gist.github.com/gister/abcdef0123456789abcdef01",
        description: "My Gist Widget",
        owner: { login: "gister" },
        updated_at: "2026-09-12T00:00:00.000Z",
        files: {
          "unit_auto_cloak.lua": {
            filename: "unit_auto_cloak.lua",
            size: 190,
            raw_url: "https://gist.githubusercontent.com/gister/abcdef0123456789abcdef01/raw/unit_auto_cloak.lua",
            content: 'function widget:GetInfo()\n  return { name = "Auto Cloak", desc = "Cloaks snipers automatically.", author = "GistAuthor" }\nend\n'
          }
        }
      });
    }
    return mkRes("not found", 404);
  };

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bar-mods-test-"));
    const root = path.join(__dirname, "..");
    const tweaksDir = path.join(tmpDir, "tweaks");
    srv = createServer({ root, tweaksDir, fetchFn: mockFetch });
    srv.ensureDirs();
    server = await new Promise((resolve) => {
      const s = srv.server.listen(0, "127.0.0.1", () => resolve(s));
    });
    port = server.address().port;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("serves /mods page and lists seeded mods with search & category filters", async () => {
    const page = await httpReq(port, "GET", "/mods");
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"] || "", /text\/html/);
    assert.match(page.body, /BAR Mod Browser/);

    const list = JSON.parse((await httpReq(port, "GET", "/api/mods")).body);
    assert.ok(list.total >= 6);

    const search = JSON.parse((await httpReq(port, "GET", "/api/mods?q=Pipette")).body);
    assert.equal(search.filtered, 1);
    assert.equal(search.mods[0].slug, "cmd_pipette_build");

    const tweaks = JSON.parse((await httpReq(port, "GET", "/api/mods?category=Game%20Tweaks")).body);
    assert.ok(tweaks.mods.length >= 2);
    assert.ok(tweaks.mods.every((m) => m.category === "Game Tweaks"));
  });

  it("syncs BAR-Widgets manifest.json, community repo widget:GetInfo(), and GitHub Gist into SQLite", async () => {
    // Disable other default repos so mockFetch stays clean
    const db = srv.getModsDb();
    for (const s of db.listSources()) {
      if (s.id !== "src-bar-widgets-official") db.setSourceEnabled(s.id, false);
    }

    const addRepo = await httpReq(port, "POST", "/api/mods/sources", JSON.stringify({
      url: "https://github.com/community-author/bar-extras",
      label: "Community Extras"
    }), { "Content-Type": "application/json" });
    assert.equal(addRepo.status, 201);

    const addGist = await httpReq(port, "POST", "/api/mods/sources", JSON.stringify({
      url: "https://gist.github.com/gister/abcdef0123456789abcdef01",
      label: "Auto Cloak Gist"
    }), { "Content-Type": "application/json" });
    assert.equal(addGist.status, 201);

    const syncRes = await httpReq(port, "POST", "/api/mods/sync", "{}", { "Content-Type": "application/json" });
    assert.equal(syncRes.status, 200);
    const syncData = JSON.parse(syncRes.body);
    assert.equal(syncData.summary.status, "ok");
    assert.equal(syncData.summary.modsIndexed, 3);

    const radar = JSON.parse((await httpReq(port, "GET", "/api/mods?q=Test%20Radar")).body);
    assert.equal(radar.mods.length, 1);
    assert.equal(radar.mods[0].sourceType, "bar-widgets");
    assert.equal(radar.mods[0].category, "Map & Tactical");
    assert.ok(radar.mods[0].shortDescription.length > 0);
    assert.match(radar.mods[0].coverUrl, /^\/src\/assets\/images\/mod_cover_.*\.jpg$/);

    const reclaim = JSON.parse((await httpReq(port, "GET", "/api/mods?q=Smart%20Reclaim")).body);
    assert.equal(reclaim.mods.length, 1);
    assert.equal(reclaim.mods[0].sourceType, "github-repo");
    assert.equal(reclaim.mods[0].category, "Commands & Build");
    assert.match(reclaim.mods[0].coverUrl, /raw\.githubusercontent\.com\/community-author\/bar-extras\/main\/cmd_smart_reclaim\.png$/);
    assert.equal(reclaim.mods[0].hasCustomCover, true);

    const cloak = JSON.parse((await httpReq(port, "GET", "/api/mods?q=Auto%20Cloak")).body);
    assert.equal(cloak.mods.length, 1);
    assert.equal(cloak.mods[0].sourceType, "github-gist");
    assert.equal(cloak.mods[0].category, "Unit Control");

    // Static category cover image is served safely and traversal is blocked
    const imgRes = await httpReq(port, "GET", "/src/assets/images/mod_cover_tactical_1796091304917.jpg");
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers["content-type"], "image/jpeg");
    const badImgRes = await httpReq(port, "GET", "/src/assets/images/../../package.json");
    assert.equal(badImgRes.status, 404);

    // Direct download returns attachment with safe headers
    const dl = await httpReq(port, "GET", "/api/mods/" + encodeURIComponent(radar.mods[0].id) + "/download");
    assert.equal(dl.status, 200);
    assert.match(dl.headers["content-disposition"] || "", /attachment; filename="gui_test_radar\.lua"/);
    assert.equal(dl.headers["x-content-type-options"], "nosniff");
    assert.match(dl.body, /Test Radar Overlay/);
  });

  it("previews, validates, and persists community !bset submissions", async () => {
    const cmd = pure.buildCommand("tweakunits", 0, pure.luaMinify("{ armpw = { metalcost = 25 } }"), true).cmd;

    const preview = JSON.parse((await httpReq(port, "POST", "/api/mods/preview-bset", JSON.stringify({ input: cmd }), { "Content-Type": "application/json" })).body);
    assert.equal(preview.valid, true);
    assert.deepEqual(preview.unitsTouched, ["armpw"]);

    const badSub = await httpReq(port, "POST", "/api/mods/submit", JSON.stringify({
      name: "Broken Tweak",
      bsetCommand: "!bset tweakunits99 e30"
    }), { "Content-Type": "application/json" });
    assert.equal(badSub.status, 400);

    const goodSub = await httpReq(port, "POST", "/api/mods/submit", JSON.stringify({
      name: "Ultra Cheap Pawns",
      author: "Commander42",
      description: "Drops Armada Pawn metal cost to 25.",
      category: "Game Tweaks",
      bsetCommand: cmd
    }), { "Content-Type": "application/json" });
    assert.equal(goodSub.status, 201);
    const created = JSON.parse(goodSub.body).mod;
    assert.equal(created.name, "Ultra Cheap Pawns");
    assert.equal(created.tweakKind, "tweakunits");

    const found = JSON.parse((await httpReq(port, "GET", "/api/mods?q=Ultra%20Cheap")).body);
    assert.equal(found.mods.length, 1);
    assert.equal(found.mods[0].author, "Commander42");
  });
});
