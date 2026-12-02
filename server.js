"use strict";
/* BAR Tweak Packer — tiny local server, zero dependencies.
 * Serves the site + exposes .lua files from tweaks/defs and tweaks/units.
 *
 *   node server.js [port]     (default 8080)
 *   → open http://localhost:8080
 *
 * Add files:  tweaks/defs/*.lua   (runnable Lua, UnitDefs in scope)
 *             tweaks/units/*.lua  (Lua table merged into UnitDefs)
 * Enable/disable is stored in tweaks/state.json (files are never moved).
 * Hidden tweaks are listed in tweaks/hidden.json and omitted from the library.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const modsPure = require("./mods-pure");
const { createSyncScheduler, safeGitHubFetch } = require("./mods-sync");

const KINDS = ["defs", "units"];
const SITE_FILES = [
  "index.html",
  "mods.html",
  "guide.html",
  "guide-library.html",
  "guide-writing.html",
  "guide-troubleshooting.html",
  "bar-logo.svg",
  "styles.css",
  "app-pure.js",
  "app-library.js",
  "modoptions-catalog.js",
  "app.js",
  "mods-pure.js",
  "mods.js",
  "router.js"
];

function scanLuaFiles(dir, prefix, options) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    if (options && options.throwOnError && error.code !== "ENOENT") throw error;
    return [];
  }
  const files = [];
  entries.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  for (const entry of entries) {
    const rel = prefix ? prefix + "/" + entry.name : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push.apply(files, scanLuaFiles(full, rel, options));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".lua")) files.push(rel);
  }
  return files;
}

function readHiddenSet(hiddenFile) {
  const hidden = new Set();
  if (!hiddenFile) return hidden;
  try {
    const parsed = JSON.parse(fs.readFileSync(hiddenFile, "utf8"));
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === "string" && item) hidden.add(item.replace(/\\/g, "/"));
      }
    } else if (parsed && typeof parsed === "object") {
      for (const key of Object.keys(parsed)) {
        if (parsed[key]) hidden.add(key.replace(/\\/g, "/"));
      }
    }
  } catch (e) {
    return hidden;
  }
  return hidden;
}

function terminalStyle(text, code) {
  if (!process.stdout.isTTY || process.env.NO_COLOR !== undefined || process.env.FORCE_COLOR === "0") return text;
  return "\u001b[" + code + "m" + text + "\u001b[0m";
}

function createConfiguration(options) {
  options = options || {};
  const env = options.env || process.env;
  const root = path.resolve(options.root || env.BAR_ROOT || __dirname);
  const tweaksDir = path.resolve(options.tweaksDir || env.BAR_TWEAKS_DIR || path.join(root, "tweaks"));
  const modsDbFile = path.resolve(options.modsDbFile || env.BAR_MODS_DB || path.join(tweaksDir, "mods.db"));
  return {
    root: root,
    tweaksDir: tweaksDir,
    stateFile: path.join(tweaksDir, "state.json"),
    defaultStateFile: path.join(tweaksDir, "state.defaults.json"),
    hiddenFile: path.join(tweaksDir, "hidden.json"),
    modsDbFile: modsDbFile
  };
}

function safeName(name) {
  if (typeof name !== "string") return null;
  const rel = name.replace(/\\/g, "/");
  const parts = rel.split("/");
  if (!parts.length || parts.some(function (part) { return !part || part === "." || part === ".."; })) return null;
  if (parts.some(function (part) { return !/^[A-Za-z0-9 _.\-]+$/i.test(part); })) return null;
  if (!/^[A-Za-z0-9 _.\-]+\.lua$/i.test(parts[parts.length - 1])) return null;
  return parts.join("/");
}

// Filesystem-backed library and state operations are scoped to one configuration.
function createLibrary(config) {
  function ensureDirs() {
    for (const k of KINDS) fs.mkdirSync(path.join(config.tweaksDir, k), { recursive: true });
    if (!fs.existsSync(config.stateFile)) {
      if (fs.existsSync(config.defaultStateFile)) fs.copyFileSync(config.defaultStateFile, config.stateFile);
      else fs.writeFileSync(config.stateFile, "{}\n");
    }
  }
  function readState() {
    try {
      const s = JSON.parse(fs.readFileSync(config.stateFile, "utf8"));
      return (s && typeof s === "object") ? s : {};
    } catch (e) { return {}; }
  }
  function writeState(st) {
    fs.writeFileSync(config.stateFile, JSON.stringify(st, null, 2) + "\n");
  }
  function listTweaks() {
    const state = readState();
    const hidden = readHiddenSet(config.hiddenFile);
    const out = { defs: [], units: [] };
    for (const kind of KINDS) {
      const dir = path.join(config.tweaksDir, kind);
      const files = scanLuaFiles(dir, "");
      files.sort();
      for (const name of files) {
        const key = kind + "/" + name;
        if (hidden.has(key)) continue;
        let content = "";
        try { content = fs.readFileSync(path.join(dir, ...name.split("/")), "utf8"); }
        catch (e) { content = "-- unreadable: " + e.message; }
        out[kind].push({ name: name, enabled: state[key] !== false, chars: content.length, content: content });
      }
    }
    return out;
  }
  function libraryVersion() {
    const files = [config.stateFile, config.hiddenFile];
    for (const kind of KINDS) {
      const dir = path.join(config.tweaksDir, kind);
      scanLuaFiles(dir, "").forEach(function (name) { files.push(path.join(dir, ...name.split("/"))); });
    }
    files.sort();
    return JSON.stringify(files.map(function (file) {
      try {
        const stat = fs.statSync(file);
        return [path.relative(config.tweaksDir, file), stat.mtimeMs, stat.size];
      } catch (e) {
        return [path.relative(config.tweaksDir, file), null, null];
      }
    }));
  }
  function watchLibraryUpdates(intervalMs) {
    let previousVersion = libraryVersion();
    const interval = setInterval(function () {
      const currentVersion = libraryVersion();
      if (currentVersion !== previousVersion) {
        previousVersion = currentVersion;
        console.log("  " + terminalStyle("↻", "36") + " " + terminalStyle("Library updated", "1;36") + terminalStyle(" · changes are ready in the browser", "90"));
      }
    }, intervalMs || 2000);
    return function stopWatchingLibrary() { clearInterval(interval); };
  }
  return {
    ensureDirs: ensureDirs,
    readState: readState,
    writeState: writeState,
    listTweaks: listTweaks,
    libraryVersion: libraryVersion,
    watchLibraryUpdates: watchLibraryUpdates
  };
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};
const MOD_COVER_ASSETS = Array.from(new Set(Object.values(modsPure.CATEGORY_COVER_URLS || {}).map(function (p) {
  return String(p || "").replace(/^\/+/, "");
}).filter(Boolean)));
const STATIC_FILES = new Set(SITE_FILES.concat(["library.json", "mods.json"], MOD_COVER_ASSETS));
function serveStatic(root, res, urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(new URL(urlPath, "http://localhost").pathname).replace(/^\/+/, "");
  } catch (e) {
    res.writeHead(400); res.end("bad request"); return;
  }
  if (!rel) rel = "index.html";
  if (rel === "mods/") {
    const qIdx = String(urlPath || "").indexOf("?");
    const suffix = qIdx >= 0 ? String(urlPath).slice(qIdx) : "";
    res.writeHead(302, { "Location": "/mods" + suffix });
    res.end();
    return;
  }
  if (rel === "mods") rel = "mods.html";
  if (!STATIC_FILES.has(rel)) { res.writeHead(404); res.end("not found"); return; }
  const rootPath = path.resolve(root);
  const file = path.join(rootPath, ...rel.split("/"));
  let stat = null;
  try { stat = fs.statSync(file); } catch (e) { stat = null; }
  if (!stat || stat.isDirectory()) { res.writeHead(404); res.end("not found"); return; }
  try {
    const realRoot = fs.realpathSync(rootPath);
    if (fs.realpathSync(file) !== path.join(realRoot, ...rel.split("/"))) {
      res.writeHead(404); res.end("not found"); return;
    }
  } catch (e) { res.writeHead(404); res.end("not found"); return; }
  const ext = path.extname(file).toLowerCase();
  const headers = { "Content-Type": MIME[ext] || "application/octet-stream" };
  if (ext === ".jpg" || ext === ".jpeg" || ext === ".png" || ext === ".webp") {
    headers["Cache-Control"] = "public, max-age=86400";
  }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}
function readBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", function (chunk) {
      size += chunk.length;
      if (size > 1e6) tooLarge = true;
      else if (!tooLarge) chunks.push(chunk);
    });
    req.on("end", function () {
      if (tooLarge) {
        const error = new Error("request body too large");
        error.statusCode = 413;
        reject(error);
      } else resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

function sendJson(res, statusCode, payload, extraHeaders) {
  const headers = Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, extraHeaders || {});
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) {
    const error = new Error("invalid json");
    error.statusCode = 400;
    throw error;
  }
}

function createRequestHandler(config, library, modsContext) {
  return function (req, res) {
    (async function () {
      let parsedUrl;
      try {
        parsedUrl = new URL(req.url, "http://localhost");
      } catch (e) {
        res.writeHead(400); res.end("bad request"); return;
      }
      const pathname = parsedUrl.pathname;

      if (req.method === "GET" && pathname === "/api/tweaks") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(library.listTweaks()));
        return;
      }
      if (req.method === "GET" && pathname === "/api/tweaks/version") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ version: library.libraryVersion() }));
        return;
      }
      if (req.method === "POST" && pathname === "/api/tweaks/toggle") {
        let data = {};
        try { data = JSON.parse((await readBody(req)) || "{}"); } catch (e) {
          if (e.statusCode === 413) throw e;
          data = {};
        }
        const safe = safeName(data.name);
        if (KINDS.indexOf(data.kind) < 0 || !safe || typeof data.enabled !== "boolean") {
          res.writeHead(400); res.end("bad request"); return;
        }
        const kindDir = path.resolve(config.tweaksDir, data.kind);
        const target = path.resolve(kindDir, ...safe.split("/"));
        if (!target.startsWith(kindDir + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
          res.writeHead(400); res.end("bad request"); return;
        }
        const state = library.readState();
        state[data.kind + "/" + safe] = data.enabled;
        library.writeState(state);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      /* ---------- BAR Mod Browser API routes ---------- */
      if (pathname.startsWith("/api/mods")) {
        const db = modsContext.getDb();
        const scheduler = modsContext.getScheduler();

        if (req.method === "GET" && pathname === "/api/mods") {
          const result = db.listMods({
            q: parsedUrl.searchParams.get("q") || "",
            category: parsedUrl.searchParams.get("category") || "All",
            sourceType: parsedUrl.searchParams.get("sourceType") || "all",
            sort: parsedUrl.searchParams.get("sort") || "updated"
          });
          result.scheduler = scheduler.getStatus();
          sendJson(res, 200, result);
          return;
        }

        if (req.method === "POST" && pathname === "/api/mods/preview-bset") {
          const body = await readJsonBody(req);
          const report = modsPure.decodeAndValidateBset(body.input || body.bsetCommand || "", {
            charLimit: body.charLimit,
            defaultKind: body.defaultKind
          });
          sendJson(res, 200, report);
          return;
        }

        if (req.method === "POST" && pathname === "/api/mods/submit") {
          const body = await readJsonBody(req);
          const outcome = db.submitBsetMod(body);
          if (!outcome.ok) {
            sendJson(res, 400, outcome);
            return;
          }
          sendJson(res, 201, outcome);
          return;
        }

        if (req.method === "GET" && pathname === "/api/mods/sources") {
          sendJson(res, 200, {
            sources: db.listSources(),
            runs: db.listSyncRuns(10),
            scheduler: scheduler.getStatus()
          });
          return;
        }

        if (req.method === "POST" && pathname === "/api/mods/sources") {
          const body = await readJsonBody(req);
          const outcome = db.addSource(body);
          if (!outcome.ok) {
            sendJson(res, 400, outcome);
            return;
          }
          sendJson(res, 201, outcome);
          return;
        }

        if (pathname.startsWith("/api/mods/sources/")) {
          const sourceId = decodeURIComponent(pathname.slice("/api/mods/sources/".length));
          if (!sourceId || sourceId.includes("/")) {
            sendJson(res, 400, { ok: false, error: "Invalid source id." });
            return;
          }
          if (req.method === "PATCH") {
            const body = await readJsonBody(req);
            if (typeof body.enabled !== "boolean") {
              sendJson(res, 400, { ok: false, error: "enabled boolean is required." });
              return;
            }
            const outcome = db.setSourceEnabled(sourceId, body.enabled);
            sendJson(res, outcome.ok ? 200 : 404, outcome);
            return;
          }
          if (req.method === "DELETE") {
            const outcome = db.removeSource(sourceId);
            sendJson(res, outcome.ok ? 200 : 400, outcome);
            return;
          }
          res.writeHead(405); res.end("method not allowed"); return;
        }

        if (req.method === "POST" && pathname === "/api/mods/sync") {
          const body = await readJsonBody(req);
          const summary = await scheduler.runNow(body.sourceId ? { sourceId: String(body.sourceId) } : {});
          sendJson(res, 200, { ok: summary.status !== "error", summary: summary, scheduler: scheduler.getStatus() });
          return;
        }

        const downloadMatch = pathname.match(/^\/api\/mods\/([^/]+)\/download$/);
        if (req.method === "GET" && downloadMatch) {
          const modId = decodeURIComponent(downloadMatch[1]);
          const mod = db.getModById(modId);
          if (!mod) {
            res.writeHead(404); res.end("not found"); return;
          }
          const wantCommand = parsedUrl.searchParams.get("format") === "bset";
          let content = wantCommand && mod.bsetCommand ? mod.bsetCommand : (mod.luaSource || mod.bsetCommand || "");
          let filename = wantCommand && mod.bsetCommand
            ? modsPure.sanitizeDownloadFilename(mod.slug + "_bset", ".txt")
            : modsPure.sanitizeDownloadFilename(mod.filename || mod.slug, ".lua");

          if (!content && mod.downloadUrl) {
            try {
              const upstream = await safeGitHubFetch(mod.downloadUrl, {}, modsContext.fetchFn);
              if (!upstream.ok) {
                res.writeHead(502); res.end("upstream file fetch failed"); return;
              }
              content = await upstream.text();
            } catch (e) {
              res.writeHead(502); res.end("upstream file fetch failed"); return;
            }
          }
          if (!content) {
            res.writeHead(404); res.end("file content unavailable"); return;
          }
          res.writeHead(200, {
            "Content-Type": "text/plain; charset=utf-8",
            "Content-Disposition": 'attachment; filename="' + filename + '"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store"
          });
          res.end(content);
          return;
        }

        const detailMatch = pathname.match(/^\/api\/mods\/([^/]+)$/);
        if (req.method === "GET" && detailMatch) {
          const modId = decodeURIComponent(detailMatch[1]);
          const mod = db.getModById(modId);
          if (!mod) {
            sendJson(res, 404, { ok: false, error: "Mod not found." });
            return;
          }
          const getInfo = mod.luaSource && !mod.tweakKind ? modsPure.parseWidgetGetInfo(mod.luaSource) : null;
          sendJson(res, 200, { mod: mod, getInfo: getInfo ? getInfo.info : null });
          return;
        }

        res.writeHead(405); res.end("method not allowed"); return;
      }

      if (req.method === "GET") { serveStatic(config.root, res, req.url); return; }
      res.writeHead(405); res.end("method not allowed");
    })().catch(function (e) {
      try {
        if (res.headersSent || res.destroyed) return;
        if (e instanceof URIError) { res.writeHead(400); res.end("bad request"); return; }
        res.writeHead(e.statusCode || 500);
        res.end(e.statusCode === 413 ? "request body too large" : e.statusCode ? "bad request" : "server error");
      } catch (ignored) {}
    });
  };
}

function createServer(options) {
  options = options || {};
  const config = createConfiguration(options);
  const library = createLibrary(config);
  let modsDb = null;
  let modsScheduler = null;

  function getDb() {
    if (!modsDb) {
      const { createModsDb } = require("./mods-db");
      modsDb = createModsDb(config.modsDbFile);
    }
    return modsDb;
  }
  function getScheduler() {
    if (!modsScheduler) {
      modsScheduler = createSyncScheduler(getDb(), {
        fetchFn: options.fetchFn,
        intervalMs: options.syncIntervalMs
      });
    }
    return modsScheduler;
  }

  const modsContext = { getDb: getDb, getScheduler: getScheduler, fetchFn: options.fetchFn };
  const server = http.createServer(createRequestHandler(config, library, modsContext));
  server.on("close", function () {
    if (modsScheduler) modsScheduler.stop();
    if (modsDb) { modsDb.close(); modsDb = null; }
  });

  return {
    server: server,
    safeName: safeName,
    listTweaks: library.listTweaks,
    libraryVersion: library.libraryVersion,
    watchLibraryUpdates: library.watchLibraryUpdates,
    readState: library.readState,
    writeState: library.writeState,
    serveStatic: function (res, urlPath) { return serveStatic(config.root, res, urlPath); },
    readBody: readBody,
    ensureDirs: library.ensureDirs,
    getModsDb: getDb,
    getModsScheduler: getScheduler,
    KINDS: KINDS,
    getPaths: function () { return { ROOT: config.root, TWEAKS_DIR: config.tweaksDir, STATE_FILE: config.stateFile, MODS_DB_FILE: config.modsDbFile }; }
  };
}

let defaultInstance = null;
function getDefaultInstance() {
  if (!defaultInstance) defaultInstance = createServer();
  return defaultInstance;
}

if (require.main === module) {
  const PORT = parseInt(process.argv[2] || process.env.PORT, 10) || 8080;
  const instance = createServer();
  instance.ensureDirs();
  instance.getModsDb();
  const scheduler = instance.getModsScheduler();
  scheduler.start({ initialDelayMs: 4000 });
  instance.watchLibraryUpdates();
  const server = instance.server;
  function listen(port) {
    function onError(error) {
      server.removeListener("listening", onListening);
      if (error.code === "EADDRINUSE" && port < 65535) {
        console.warn(terminalStyle("  ! ", "1;33") + "Port " + port + " is already in use; trying " + (port + 1) + ".");
        listen(port + 1);
        return;
      }
      console.error(terminalStyle("  ✕ Unable to start server", "1;31") + " on port " + port + ": " + error.message);
      process.exitCode = 1;
    }
    function onListening() {
      server.removeListener("error", onError);
      const url = "http://127.0.0.1:" + port;
      const tweaksDir = instance.getPaths().TWEAKS_DIR;
      const libraryPath = path.relative(process.cwd(), tweaksDir) || ".";
      console.log([
        "",
        "  " + terminalStyle("◆ BAR TWEAK PACKER", "1;33"),
        "  " + terminalStyle("────────────────────────────────────", "90"),
        "  " + terminalStyle("●", "32") + " " + terminalStyle("READY", "1;32") + "  " + terminalStyle(url, "36"),
        "  " + terminalStyle("Mod Browser", "90") + " " + terminalStyle(url + "/mods.html", "36"),
        "  " + terminalStyle("Library", "90") + "     " + libraryPath,
        "  " + terminalStyle("GitHub Sync", "90") + " Scheduled every " + Math.round(scheduler.getStatus().intervalMs / 3600000) + "h",
        "  " + terminalStyle("Stop", "90") + "        Press Ctrl+C",
        ""
      ].join("\n"));
    }
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  }
  listen(PORT);
}

// Compatibility wrappers initialize a non-listening, non-writing default instance
// only when a legacy export is accessed. New callers should use createServer(options).
const exportsObject = { createServer: createServer, createConfiguration: createConfiguration, KINDS: KINDS, SITE_FILES: SITE_FILES, scanLuaFiles: scanLuaFiles, readHiddenSet: readHiddenSet };
for (const name of ["safeName", "listTweaks", "libraryVersion", "watchLibraryUpdates", "readState", "writeState", "serveStatic", "readBody", "ensureDirs", "getPaths"]) {
  exportsObject[name] = function () {
    return getDefaultInstance()[name].apply(null, arguments);
  };
}
Object.defineProperty(exportsObject, "server", { enumerable: true, get: function () { return getDefaultInstance().server; } });
module.exports = exportsObject;
