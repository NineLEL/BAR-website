"use strict";

/* SQLite database layer for the BAR Mod Browser (Node 22 built-in node:sqlite, zero external deps).
 * Stores:
 *  - mod_sources: configurable GitHub repos & Gists (including beyond-all-reason/BAR-Widgets)
 *  - mods: indexed widgets & community-submitted !bset tweaks
 *  - sync_runs: scheduled & manual GitHub sync audit log
 * All queries use parameterized prepared statements.
 */
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const pure = require("./app-pure");
const modsPure = require("./mods-pure");

const DEFAULT_SOURCES = [
  {
    id: "src-bar-widgets-official",
    kind: "bar-widgets",
    label: "Official BAR-Widgets Hub",
    owner: "beyond-all-reason",
    repo: "BAR-Widgets",
    branch: "main",
    path_prefix: "Widgets",
    gist_id: "",
    enabled: 1
  },
  {
    id: "src-ubdead-widgets",
    kind: "github-repo",
    label: "uBdead BAR Widgets",
    owner: "WybrenKoelmans",
    repo: "BAR-Widgets",
    branch: "widgethub",
    path_prefix: "",
    gist_id: "",
    enabled: 1
  },
  {
    id: "src-tetrisface-widgets",
    kind: "github-repo",
    label: "Tetrisface Community Widgets",
    owner: "tetrisface",
    repo: "community-widgets",
    branch: "main",
    path_prefix: "",
    gist_id: "",
    enabled: 1
  },
  {
    id: "src-zxbc-widgets",
    kind: "github-repo",
    label: "zxbc Community Widgets",
    owner: "zxbc",
    repo: "BAR_widgets",
    branch: "main",
    path_prefix: "",
    gist_id: "",
    enabled: 1
  }
];

function makeStarterBset(kind, luaSrc) {
  const mini = pure.luaMinify(luaSrc);
  return pure.buildCommand(kind, 0, mini, true).cmd;
}

const STARTER_T1_RAID_LUA = "{ armpw = { metalcost = 40, energycost = 800 }, corak = { metalcost = 42, energycost = 820 } }";
const STARTER_T2_ECO_LUA = "for name, ud in pairs(UnitDefs) do if ud.customparams and ud.customparams.techlevel == 2 and (ud.energymake or 0) > 0 then ud.energymake = ud.energymake * 1.25 end end";

const SEED_MODS = [
  {
    id: "bar-widgets:cmd_pipette_build",
    slug: "cmd_pipette_build",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Pipette Build",
    description: "Copy a blueprint of the unit or building under the mouse cursor with Shift+Q. Clicking empty space reuses your last copied blueprint.",
    author: "Errrrrrr",
    category: "Commands & Build",
    version: "1.0",
    license: "GNU GPL, v2 or later",
    date_label: "2026-07-12",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/cmd_pipette_build/cmd_pipette_build.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/cmd_pipette_build",
    discord_url: "https://discord.com/channels/549281623154229250/1114221140928368780",
    cover_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/cmd_pipette_build/cover.png",
    filename: "cmd_pipette_build.lua",
    file_size: 4620,
    keybindings_json: JSON.stringify([{ action: "pipette_build", defaultKeysets: ["shift+q"] }]),
    tags_json: JSON.stringify(["blueprint", "builder", "hotkey", "official"]),
    updated_at: "2026-07-12T00:00:00.000Z"
  },
  {
    id: "bar-widgets:gui_factory_queue",
    slug: "gui_factory_queue",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Factory Queue",
    description: "Displays active build queues across all your factories in a compact HUD strip so you can adjust production without panning away from the front.",
    author: "BAR Community",
    category: "Commands & Build",
    version: "1.2",
    license: "GNU GPL, v2 or later",
    date_label: "2026-06-18",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/gui_factory_queue/gui_factory_queue.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/gui_factory_queue",
    discord_url: "",
    cover_url: "",
    filename: "gui_factory_queue.lua",
    file_size: 8140,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["factory", "hud", "production", "official"]),
    updated_at: "2026-06-18T00:00:00.000Z"
  },
  {
    id: "bar-widgets:gui_ping_wheel",
    slug: "gui_ping_wheel",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Ping Wheel",
    description: "Radial tactical ping wheel for quick teammate callouts (Attack, Defend, Air Threat, On My Way) without typing in ally chat.",
    author: "BAR Community",
    category: "Map & Tactical",
    version: "1.4",
    license: "GNU GPL, v2 or later",
    date_label: "2026-05-24",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/gui_ping_wheel/gui_ping_wheel.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/gui_ping_wheel",
    discord_url: "",
    cover_url: "",
    filename: "gui_ping_wheel.lua",
    file_size: 11250,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["ping", "teamplay", "tactical", "official"]),
    updated_at: "2026-05-24T00:00:00.000Z"
  },
  {
    id: "bar-widgets:gui_energy_conversion_meter",
    slug: "gui_energy_conversion_meter",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Energy Conversion Meter",
    description: "Shows live energy converter efficiency, active converter count, and excess energy headroom directly alongside your economy bar.",
    author: "BAR Community",
    category: "Economy & Stats",
    version: "1.1",
    license: "GNU GPL, v2 or later",
    date_label: "2026-04-30",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/gui_energy_conversion_meter/gui_energy_conversion_meter.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/gui_energy_conversion_meter",
    discord_url: "",
    cover_url: "",
    filename: "gui_energy_conversion_meter.lua",
    file_size: 6280,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["economy", "converters", "hud", "official"]),
    updated_at: "2026-04-30T00:00:00.000Z"
  },
  {
    id: "bar-widgets:unit_subgroup_cycle",
    slug: "unit_subgroup_cycle",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Unit Subgroup Cycle",
    description: "Cycle cleanly through unit types within your active selection using Tab so mixed-army micro stays crisp during front-line fights.",
    author: "BAR Community",
    category: "Unit Control",
    version: "1.0",
    license: "GNU GPL, v2 or later",
    date_label: "2026-04-12",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/unit_subgroup_cycle/unit_subgroup_cycle.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/unit_subgroup_cycle",
    discord_url: "",
    cover_url: "",
    filename: "unit_subgroup_cycle.lua",
    file_size: 3890,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["micro", "selection", "units", "official"]),
    updated_at: "2026-04-12T00:00:00.000Z"
  },
  {
    id: "bar-widgets:gui_auto_fps_boost",
    slug: "gui_auto_fps_boost",
    source_id: "src-bar-widgets-official",
    source_type: "bar-widgets",
    name: "Auto FPS Boost",
    description: "Automatically trims heavy visual effects in massive late-game 8v8 battles to keep simulation frame times smooth.",
    author: "BAR Community",
    category: "Visual & Camera",
    version: "1.3",
    license: "GNU GPL, v2 or later",
    date_label: "2026-03-29",
    tweak_kind: "",
    bset_command: "",
    lua_source: "",
    download_url: "https://raw.githubusercontent.com/beyond-all-reason/BAR-Widgets/main/Widgets/community/gui_auto_fps_boost/gui_auto_fps_boost.lua",
    source_url: "https://github.com/beyond-all-reason/BAR-Widgets/tree/main/Widgets/community/gui_auto_fps_boost",
    discord_url: "",
    cover_url: "",
    filename: "gui_auto_fps_boost.lua",
    file_size: 5120,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["fps", "performance", "graphics", "official"]),
    updated_at: "2026-03-29T00:00:00.000Z"
  },
  {
    id: "tweak:fast-t1-raid-skirmish",
    slug: "fast-t1-raid-skirmish",
    source_id: "",
    source_type: "community-tweak",
    name: "Fast T1 Raid Bots (Pawn & Grunt)",
    description: "Lobby-ready !bset tweakunits preset that reduces Armada Pawn (armpw) and Cortex Grunt (corak) metal and energy costs for aggressive T1 openings.",
    author: "BAR Tweak Packer",
    category: "Game Tweaks",
    version: "1.0",
    license: "MIT",
    date_label: "2026-08-01",
    tweak_kind: "tweakunits",
    bset_command: makeStarterBset("tweakunits", STARTER_T1_RAID_LUA),
    lua_source: pure.luaPrettify(STARTER_T1_RAID_LUA),
    download_url: "",
    source_url: "",
    discord_url: "",
    cover_url: "",
    filename: "fast_t1_raid_bots_tweakunits.lua",
    file_size: STARTER_T1_RAID_LUA.length,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["tweakunits", "t1", "armpw", "corak"]),
    updated_at: "2026-08-01T00:00:00.000Z"
  },
  {
    id: "tweak:t2-energy-overdrive",
    slug: "t2-energy-overdrive",
    source_id: "",
    source_type: "community-tweak",
    name: "T2 Energy Generator +25% Overdrive",
    description: "Lobby-ready !bset tweakdefs script that boosts all Tech 2 energy generators by 25% for faster late-game transitions in custom co-op lobbies.",
    author: "BAR Tweak Packer",
    category: "Game Tweaks",
    version: "1.0",
    license: "MIT",
    date_label: "2026-08-05",
    tweak_kind: "tweakdefs",
    bset_command: makeStarterBset("tweakdefs", STARTER_T2_ECO_LUA),
    lua_source: pure.luaPrettify(STARTER_T2_ECO_LUA),
    download_url: "",
    source_url: "",
    discord_url: "",
    cover_url: "",
    filename: "t2_energy_overdrive_tweakdefs.lua",
    file_size: STARTER_T2_ECO_LUA.length,
    keybindings_json: "[]",
    tags_json: JSON.stringify(["tweakdefs", "economy", "energy", "t2"]),
    updated_at: "2026-08-05T00:00:00.000Z"
  }
];

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

function hydrateModRow(row, includeSource) {
  if (!row) return null;
  const category = modsPure.normalizeCategoryName(row.category) || modsPure.inferModCategory({
    slug: row.slug,
    sourceType: row.source_type,
    name: row.name,
    description: row.description,
    tweakKind: row.tweak_kind,
    filename: row.filename
  });
  const customCover = modsPure.sanitizeImageUrl(row.cover_url);
  const fallbackCover = modsPure.getCategoryCoverUrl(category);
  const hasLua = Object.prototype.hasOwnProperty.call(row, "has_lua_source")
    ? Boolean(row.has_lua_source)
    : Boolean(row.lua_source && row.lua_source.length > 0);
  const obj = {
    id: row.id,
    slug: row.slug,
    sourceId: row.source_id,
    sourceType: row.source_type,
    name: row.name,
    description: row.description,
    shortDescription: modsPure.summarizeModDescription({
      name: row.name,
      description: row.description,
      category: category,
      author: row.author,
      filename: row.filename
    }, 125),
    author: row.author,
    category: category,
    version: row.version,
    license: row.license,
    dateLabel: row.date_label,
    tweakKind: row.tweak_kind || null,
    bsetCommand: row.bset_command || "",
    downloadUrl: modsPure.sanitizeExternalUrl(row.download_url),
    sourceUrl: modsPure.sanitizeExternalUrl(row.source_url),
    discordUrl: modsPure.sanitizeExternalUrl(row.discord_url),
    coverUrl: customCover || fallbackCover,
    fallbackCoverUrl: fallbackCover,
    hasCustomCover: Boolean(customCover),
    filename: row.filename,
    fileSize: Number(row.file_size) || 0,
    keybindings: safeJsonParse(row.keybindings_json, []),
    tags: safeJsonParse(row.tags_json, []),
    updatedAt: row.updated_at,
    indexedAt: row.indexed_at || row.updated_at,
    hasLuaSource: hasLua
  };
  if (includeSource) obj.luaSource = row.lua_source || "";
  return obj;
}

function buildStaticModsCatalog() {
  const mods = SEED_MODS
    .map((m) => hydrateModRow(m, true))
    .sort((a, b) => (b.updatedAt < a.updatedAt ? -1 : b.updatedAt > a.updatedAt ? 1 : a.name.localeCompare(b.name)));

  const categoryCounts = Object.create(null);
  for (const c of modsPure.MOD_CATEGORIES) categoryCounts[c] = 0;
  const sourceTypeCounts = Object.create(null);
  const sourceModCounts = Object.create(null);
  for (const m of mods) {
    categoryCounts[m.category] = (categoryCounts[m.category] || 0) + 1;
    sourceTypeCounts[m.sourceType] = (sourceTypeCounts[m.sourceType] || 0) + 1;
    if (m.sourceId) sourceModCounts[m.sourceId] = (sourceModCounts[m.sourceId] || 0) + 1;
  }

  const sources = DEFAULT_SOURCES.map((s) => ({
    id: s.id,
    kind: s.kind,
    label: s.label,
    owner: s.owner,
    repo: s.repo,
    branch: s.branch,
    pathPrefix: s.path_prefix,
    gistId: s.gist_id,
    enabled: Boolean(s.enabled),
    lastSyncedAt: "",
    lastError: "",
    modsCount: sourceModCounts[s.id] || 0,
    createdAt: "",
    isDefaultOfficial: s.id === "src-bar-widgets-official"
  }));

  return {
    staticMode: true,
    mods: mods,
    total: mods.length,
    filtered: mods.length,
    categories: modsPure.MOD_CATEGORIES.map((c) => ({ name: c, count: categoryCounts[c] || 0 })),
    sourceTypeCounts: sourceTypeCounts,
    enabledSourcesCount: sources.filter((s) => s.enabled).length,
    sources: sources,
    runs: [],
    lastSync: null
  };
}

function createModsDb(dbPath) {
  const { DatabaseSync } = require("node:sqlite");
  const dir = path.dirname(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS mod_sources (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      label TEXT NOT NULL,
      owner TEXT NOT NULL DEFAULT '',
      repo TEXT NOT NULL DEFAULT '',
      branch TEXT NOT NULL DEFAULT 'main',
      path_prefix TEXT NOT NULL DEFAULT '',
      gist_id TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_synced_at TEXT DEFAULT '',
      last_error TEXT DEFAULT '',
      mods_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mods (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      source_id TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      author TEXT NOT NULL DEFAULT 'Unknown',
      category TEXT NOT NULL DEFAULT 'Utility',
      version TEXT NOT NULL DEFAULT '',
      license TEXT NOT NULL DEFAULT '',
      date_label TEXT NOT NULL DEFAULT '',
      tweak_kind TEXT NOT NULL DEFAULT '',
      bset_command TEXT NOT NULL DEFAULT '',
      lua_source TEXT NOT NULL DEFAULT '',
      download_url TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL DEFAULT '',
      discord_url TEXT NOT NULL DEFAULT '',
      cover_url TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL DEFAULT '',
      file_size INTEGER NOT NULL DEFAULT 0,
      keybindings_json TEXT NOT NULL DEFAULT '[]',
      tags_json TEXT NOT NULL DEFAULT '[]',
      updated_at TEXT NOT NULL,
      indexed_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_mods_category ON mods(category);
    CREATE INDEX IF NOT EXISTS idx_mods_source_type ON mods(source_type);
    CREATE INDEX IF NOT EXISTS idx_mods_updated_at ON mods(updated_at);

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      status TEXT NOT NULL,
      sources_checked INTEGER NOT NULL DEFAULT 0,
      mods_indexed INTEGER NOT NULL DEFAULT 0,
      errors_json TEXT NOT NULL DEFAULT '[]'
    );
  `);

  const nowIso = () => new Date().toISOString();

  const seedSourceStmt = db.prepare(`
    INSERT OR IGNORE INTO mod_sources
      (id, kind, label, owner, repo, branch, path_prefix, gist_id, enabled, last_synced_at, last_error, mods_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 0, ?)
  `);

  const insertSourceStmt = db.prepare(`
    INSERT INTO mod_sources
      (id, kind, label, owner, repo, branch, path_prefix, gist_id, enabled, last_synced_at, last_error, mods_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 0, ?)
  `);

  const upsertModStmt = db.prepare(`
    INSERT INTO mods (
      id, slug, source_id, source_type, name, description, author, category,
      version, license, date_label, tweak_kind, bset_command, lua_source,
      download_url, source_url, discord_url, cover_url, filename, file_size,
      keybindings_json, tags_json, updated_at, indexed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug,
      source_id = excluded.source_id,
      source_type = excluded.source_type,
      name = excluded.name,
      description = excluded.description,
      author = excluded.author,
      category = excluded.category,
      version = excluded.version,
      license = excluded.license,
      date_label = excluded.date_label,
      tweak_kind = excluded.tweak_kind,
      bset_command = excluded.bset_command,
      lua_source = CASE WHEN length(excluded.lua_source) > 0 THEN excluded.lua_source ELSE mods.lua_source END,
      download_url = excluded.download_url,
      source_url = excluded.source_url,
      discord_url = excluded.discord_url,
      cover_url = excluded.cover_url,
      filename = excluded.filename,
      file_size = excluded.file_size,
      keybindings_json = excluded.keybindings_json,
      tags_json = excluded.tags_json,
      updated_at = excluded.updated_at,
      indexed_at = excluded.indexed_at
  `);

  function seedDefaults() {
    const ts = nowIso();
    const sourceCount = db.prepare("SELECT COUNT(*) AS cnt FROM mod_sources").get().cnt;
    if (sourceCount === 0) {
      for (const s of DEFAULT_SOURCES) {
        seedSourceStmt.run(s.id, s.kind, s.label, s.owner, s.repo, s.branch, s.path_prefix, s.gist_id, s.enabled, ts);
      }
    }
    const modCount = db.prepare("SELECT COUNT(*) AS cnt FROM mods").get().cnt;
    if (modCount === 0) {
      for (const m of SEED_MODS) {
        upsertModStmt.run(
          m.id, m.slug, m.source_id, m.source_type, m.name, m.description, m.author, m.category,
          m.version, m.license, m.date_label, m.tweak_kind, m.bset_command, m.lua_source,
          m.download_url, m.source_url, m.discord_url, m.cover_url, m.filename, m.file_size,
          m.keybindings_json, m.tags_json, m.updated_at, ts
        );
      }
      refreshSourceCounts();
    } else {
      // Recategorize any legacy or coarse-bucket rows cleanly using the latest BAR taxonomy
      const existing = db.prepare("SELECT id, slug, source_type, name, description, category, tweak_kind, filename FROM mods").all();
      const updateCatStmt = db.prepare("UPDATE mods SET category = ? WHERE id = ?");
      for (const row of existing) {
        if (row.source_type === "community-tweak") {
          const norm = modsPure.normalizeCategoryName(row.category) || "Game Tweaks";
          if (norm !== row.category) updateCatStmt.run(norm, row.id);
          continue;
        }
        const inferred = modsPure.inferModCategory({
          slug: row.slug,
          sourceType: row.source_type,
          name: row.name,
          description: row.description,
          tweakKind: row.tweak_kind,
          filename: row.filename
        });
        if (inferred && inferred !== row.category) {
          updateCatStmt.run(inferred, row.id);
        }
      }
    }
  }

  function refreshSourceCounts() {
    db.prepare(`
      UPDATE mod_sources
      SET mods_count = (SELECT COUNT(*) FROM mods WHERE mods.source_id = mod_sources.id)
    `).run();
  }

  function hydrateMod(row, includeSource) {
    return hydrateModRow(row, includeSource);
  }

  const VISIBLE_SOURCE_SQL = "(source_id = '' OR EXISTS (SELECT 1 FROM mod_sources s WHERE s.id = mods.source_id AND s.enabled = 1))";
  const LIST_MOD_COLUMNS = [
    "id", "slug", "source_id", "source_type", "name", "description", "author", "category",
    "version", "license", "date_label", "tweak_kind", "bset_command",
    "download_url", "source_url", "discord_url", "cover_url", "filename", "file_size",
    "keybindings_json", "tags_json", "updated_at", "indexed_at",
    "(length(lua_source) > 0) AS has_lua_source"
  ].join(", ");

  function listMods(filters) {
    filters = filters || {};
    const where = [VISIBLE_SOURCE_SQL];
    const params = [];

    const q = String(filters.q || "").trim();
    if (q) {
      const like = "%" + q.toLowerCase() + "%";
      where.push("(lower(name) LIKE ? OR lower(description) LIKE ? OR lower(author) LIKE ? OR lower(slug) LIKE ? OR lower(tags_json) LIKE ?)");
      params.push(like, like, like, like, like);
    }

    const category = String(filters.category || "").trim();
    if (category && category !== "All") {
      where.push("category = ?");
      params.push(category);
    }

    const sourceType = String(filters.sourceType || "").trim();
    if (sourceType && sourceType !== "all") {
      where.push("source_type = ?");
      params.push(sourceType);
    }

    const sortMap = {
      updated: "updated_at DESC, name COLLATE NOCASE ASC",
      name: "name COLLATE NOCASE ASC",
      author: "author COLLATE NOCASE ASC, name COLLATE NOCASE ASC"
    };
    const orderBy = sortMap[filters.sort] || sortMap.updated;
    const whereSql = "WHERE " + where.join(" AND ");

    const rows = db.prepare(`SELECT ${LIST_MOD_COLUMNS} FROM mods ${whereSql} ORDER BY ${orderBy}`).all(...params);
    const catRows = db.prepare(`SELECT category, COUNT(*) AS count FROM mods WHERE ${VISIBLE_SOURCE_SQL} GROUP BY category`).all();
    const totalCount = db.prepare(`SELECT COUNT(*) AS count FROM mods WHERE ${VISIBLE_SOURCE_SQL}`).get().count;
    const sourceRows = db.prepare(`SELECT source_type, COUNT(*) AS count FROM mods WHERE ${VISIBLE_SOURCE_SQL} GROUP BY source_type`).all();

    const categoryCounts = Object.create(null);
    for (const c of modsPure.MOD_CATEGORIES) categoryCounts[c] = 0;
    for (const r of catRows) categoryCounts[r.category] = r.count;

    const sourceTypeCounts = Object.create(null);
    for (const r of sourceRows) sourceTypeCounts[r.source_type] = r.count;

    const lastSyncRow = db.prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1").get();
    const enabledSourcesCount = db.prepare("SELECT COUNT(*) AS count FROM mod_sources WHERE enabled = 1").get().count;

    return {
      mods: rows.map((r) => hydrateMod(r, false)),
      total: totalCount,
      filtered: rows.length,
      categories: modsPure.MOD_CATEGORIES.map((c) => ({ name: c, count: categoryCounts[c] || 0 })),
      sourceTypeCounts: sourceTypeCounts,
      enabledSourcesCount: enabledSourcesCount,
      lastSync: lastSyncRow ? {
        id: lastSyncRow.id,
        startedAt: lastSyncRow.started_at,
        finishedAt: lastSyncRow.finished_at,
        status: lastSyncRow.status,
        sourcesChecked: lastSyncRow.sources_checked,
        modsIndexed: lastSyncRow.mods_indexed,
        errors: safeJsonParse(lastSyncRow.errors_json, [])
      } : null
    };
  }

  function getModById(id) {
    const row = db.prepare("SELECT * FROM mods WHERE id = ?").get(String(id || ""));
    return hydrateMod(row, true);
  }

  function upsertMod(mod) {
    const ts = nowIso();
    const category = modsPure.inferModCategory({
      category: mod.category,
      sourceType: mod.sourceType || mod.source_type,
      tweakKind: mod.tweakKind || mod.tweak_kind,
      slug: mod.slug,
      filename: mod.filename,
      name: mod.name,
      description: mod.description
    });
    const luaSource = String(mod.luaSource ?? mod.lua_source ?? "");
    const bsetCommand = String(mod.bsetCommand ?? mod.bset_command ?? "");
    const fileSize = Number(mod.fileSize ?? mod.file_size) || Buffer.byteLength(luaSource || bsetCommand, "utf8");

    upsertModStmt.run(
      String(mod.id),
      String(mod.slug || mod.id),
      String(mod.sourceId ?? mod.source_id ?? ""),
      String(mod.sourceType ?? mod.source_type ?? "github-repo"),
      String(mod.name || mod.slug || "Untitled Mod").slice(0, 160),
      String(mod.description || "").slice(0, 1200),
      String(mod.author || "Unknown").slice(0, 120),
      category,
      String(mod.version || "").slice(0, 40),
      String(mod.license || "").slice(0, 80),
      String(mod.dateLabel ?? mod.date_label ?? "").slice(0, 40),
      String(mod.tweakKind ?? mod.tweak_kind ?? ""),
      bsetCommand,
      luaSource,
      modsPure.sanitizeExternalUrl(mod.downloadUrl ?? mod.download_url ?? ""),
      modsPure.sanitizeExternalUrl(mod.sourceUrl ?? mod.source_url ?? ""),
      modsPure.sanitizeExternalUrl(mod.discordUrl ?? mod.discord_url ?? ""),
      modsPure.sanitizeImageUrl(mod.coverUrl ?? mod.cover_url ?? ""),
      modsPure.sanitizeDownloadFilename(mod.filename || mod.slug || "mod", ".lua"),
      fileSize,
      JSON.stringify(Array.isArray(mod.keybindings) ? mod.keybindings : []),
      JSON.stringify(Array.isArray(mod.tags) ? mod.tags.slice(0, 12) : []),
      String(mod.updatedAt ?? mod.updated_at ?? ts),
      ts
    );
    return getModById(mod.id);
  }

  function submitBsetMod(input) {
    const title = String(input.name || "").trim();
    const author = String(input.author || "").trim() || "Community Author";
    const description = String(input.description || "").trim();
    const rawCommand = String(input.bsetCommand || "").trim();
    if (!title || title.length < 2 || title.length > 120) {
      return { ok: false, error: "Title must be between 2 and 120 characters." };
    }
    if (author.length > 80) {
      return { ok: false, error: "Author name must be 80 characters or fewer." };
    }
    if (description.length > 800) {
      return { ok: false, error: "Description must be 800 characters or fewer." };
    }

    const validation = modsPure.decodeAndValidateBset(rawCommand, { charLimit: input.charLimit });
    if (!validation.valid) {
      return { ok: false, error: validation.errors[0] || "Invalid !bset payload.", validation: validation };
    }

    const slugBase = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "tweak";
    const uniqueSuffix = Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
    const id = "tweak:" + slugBase + "-" + uniqueSuffix;
    const kind = validation.primaryKind || "tweakdefs";
    const tags = [kind].concat(validation.unitsTouched.slice(0, 5), validation.clonedUnits.slice(0, 5));
    const requestedCategory = modsPure.MOD_CATEGORIES.includes(input.category) ? input.category : "Game Tweaks";
    const now = nowIso();

    const mod = upsertMod({
      id: id,
      slug: slugBase,
      sourceId: "",
      sourceType: "community-tweak",
      name: title,
      description: description || ("Validated " + kind + " !bset submission (" + validation.entries.length + " command" + (validation.entries.length === 1 ? "" : "s") + ")."),
      author: author,
      category: requestedCategory,
      version: "1.0",
      license: "Community",
      dateLabel: now.slice(0, 10),
      tweakKind: kind,
      bsetCommand: validation.canonicalCommand || rawCommand,
      luaSource: validation.formattedLua,
      filename: slugBase.replace(/-/g, "_") + "_" + kind + ".lua",
      fileSize: Buffer.byteLength(validation.formattedLua || rawCommand, "utf8"),
      tags: Array.from(new Set(tags)),
      updatedAt: now
    });

    return { ok: true, mod: mod, validation: validation };
  }

  function listSources() {
    const rows = db.prepare("SELECT * FROM mod_sources ORDER BY CASE WHEN kind = 'bar-widgets' THEN 0 ELSE 1 END, created_at ASC").all();
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      owner: r.owner,
      repo: r.repo,
      branch: r.branch,
      pathPrefix: r.path_prefix,
      gistId: r.gist_id,
      enabled: Boolean(r.enabled),
      lastSyncedAt: r.last_synced_at || "",
      lastError: r.last_error || "",
      modsCount: Number(r.mods_count) || 0,
      createdAt: r.created_at,
      isDefaultOfficial: r.id === "src-bar-widgets-official"
    }));
  }

  function getSourceById(id) {
    return listSources().find((s) => s.id === id) || null;
  }

  function addSource(rawInput) {
    const parsed = modsPure.validateGitHubSourceInput(rawInput);
    if (!parsed.ok) return parsed;
    const s = parsed.source;

    // Prevent duplicates
    const existing = s.kind === "github-gist"
      ? db.prepare("SELECT id FROM mod_sources WHERE kind = 'github-gist' AND lower(gist_id) = lower(?)").get(s.gist_id)
      : db.prepare("SELECT id FROM mod_sources WHERE lower(owner) = lower(?) AND lower(repo) = lower(?) AND lower(branch) = lower(?) AND lower(path_prefix) = lower(?)").get(s.owner, s.repo, s.branch, s.path_prefix);

    if (existing) {
      return { ok: false, error: "This GitHub source is already configured." };
    }

    const idSlug = (s.kind === "github-gist" ? "gist-" + s.gist_id.slice(0, 12) : (s.owner + "-" + s.repo).toLowerCase().replace(/[^a-z0-9-]+/g, "-"));
    const id = "src-" + idSlug + "-" + crypto.randomBytes(4).toString("hex");
    const ts = nowIso();
    insertSourceStmt.run(id, s.kind, s.label, s.owner, s.repo, s.branch, s.path_prefix, s.gist_id, 1, ts);
    return { ok: true, source: getSourceById(id) };
  }

  function setSourceEnabled(id, enabled) {
    const info = db.prepare("UPDATE mod_sources SET enabled = ? WHERE id = ?").run(enabled ? 1 : 0, String(id || ""));
    if (!info.changes) return { ok: false, error: "Source not found." };
    return { ok: true, source: getSourceById(id) };
  }

  function removeSource(id) {
    if (id === "src-bar-widgets-official") {
      return { ok: false, error: "The official beyond-all-reason/BAR-Widgets source cannot be deleted (disable it instead)." };
    }
    const targetId = String(id || "");
    db.exec("BEGIN");
    try {
      const info = db.prepare("DELETE FROM mod_sources WHERE id = ?").run(targetId);
      if (!info.changes) {
        db.exec("ROLLBACK");
        return { ok: false, error: "Source not found." };
      }
      db.prepare("DELETE FROM mods WHERE source_id = ?").run(targetId);
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (ignored) {}
      throw err;
    }
    return { ok: true };
  }

  function pruneSourceMods(sourceId, keptIds) {
    const sid = String(sourceId || "");
    if (!sid) return 0;
    const ids = Array.from(new Set(Array.isArray(keptIds) ? keptIds.map((v) => String(v)) : []));
    let deleted = 0;
    db.exec("BEGIN");
    try {
      if (ids.length === 0) {
        deleted = db.prepare("DELETE FROM mods WHERE source_id = ?").run(sid).changes || 0;
      } else {
        const placeholders = ids.map(() => "?").join(", ");
        deleted = db.prepare(`DELETE FROM mods WHERE source_id = ? AND id NOT IN (${placeholders})`).run(sid, ...ids).changes || 0;
      }
      refreshSourceCounts();
      db.exec("COMMIT");
    } catch (err) {
      try { db.exec("ROLLBACK"); } catch (ignored) {}
      throw err;
    }
    return deleted;
  }

  function updateSourceSyncStatus(id, lastError) {
    const ts = nowIso();
    db.prepare("UPDATE mod_sources SET last_synced_at = ?, last_error = ? WHERE id = ?").run(ts, String(lastError || ""), String(id));
    refreshSourceCounts();
  }

  function recordSyncRun(run) {
    db.prepare(`
      INSERT INTO sync_runs (started_at, finished_at, status, sources_checked, mods_indexed, errors_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      String(run.startedAt),
      String(run.finishedAt),
      String(run.status),
      Number(run.sourcesChecked) || 0,
      Number(run.modsIndexed) || 0,
      JSON.stringify(Array.isArray(run.errors) ? run.errors : [])
    );
    // Keep last 30 runs
    db.prepare("DELETE FROM sync_runs WHERE id NOT IN (SELECT id FROM sync_runs ORDER BY id DESC LIMIT 30)").run();
  }

  function listSyncRuns(limit) {
    const cap = Math.max(1, Math.min(30, Number(limit) || 10));
    const rows = db.prepare("SELECT * FROM sync_runs ORDER BY id DESC LIMIT ?").all(cap);
    return rows.map((r) => ({
      id: r.id,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      status: r.status,
      sourcesChecked: r.sources_checked,
      modsIndexed: r.mods_indexed,
      errors: safeJsonParse(r.errors_json, [])
    }));
  }

  function close() {
    try { db.close(); } catch (e) {}
  }

  seedDefaults();

  return {
    dbPath: dbPath,
    listMods: listMods,
    getModById: getModById,
    upsertMod: upsertMod,
    submitBsetMod: submitBsetMod,
    listSources: listSources,
    getSourceById: getSourceById,
    addSource: addSource,
    setSourceEnabled: setSourceEnabled,
    removeSource: removeSource,
    pruneSourceMods: pruneSourceMods,
    updateSourceSyncStatus: updateSourceSyncStatus,
    refreshSourceCounts: refreshSourceCounts,
    recordSyncRun: recordSyncRun,
    listSyncRuns: listSyncRuns,
    close: close
  };
}

module.exports = { createModsDb, buildStaticModsCatalog, DEFAULT_SOURCES, SEED_MODS };
