"use strict";

/* Scheduled & on-demand GitHub sync engine for BAR Mod Browser.
 * Indexes:
 *  1. beyond-all-reason/BAR-Widgets (reading manifest.json + sibling .lua GetInfo metadata)
 *  2. Configurable community GitHub repos (reading manifest.json and safely parsing widget:GetInfo() without executing Lua)
 *  3. Configurable community GitHub Gists (safely parsing widget:GetInfo() without executing Lua)
 *
 * Outbound requests are strictly confined to allowlisted GitHub API & raw content hosts.
 */
const path = require("path");
const modsPure = require("./mods-pure");

const ALLOWED_FETCH_HOSTS = new Set([
  "api.github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com"
]);

const DEFAULT_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MAX_FILES_PER_REPO = 45;

function buildGitHubHeaders(isApi) {
  const headers = {
    "User-Agent": "BAR-Tweak-Packer-ModBrowser/1.0",
    "Accept": isApi ? "application/vnd.github+json" : "text/plain; charset=utf-8"
  };
  const token = process.env.GITHUB_TOKEN && String(process.env.GITHUB_TOKEN).trim();
  if (isApi && token) {
    headers.Authorization = "Bearer " + token;
  }
  return headers;
}

const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function getHeaderValue(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  const lower = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) return String(headers[key] || "");
  }
  return "";
}

function assertAllowedGitHubUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" || !ALLOWED_FETCH_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Blocked outbound request to non-GitHub host: " + parsed.hostname);
  }
  return parsed;
}

async function safeGitHubFetch(url, options, fetchFn) {
  let current = assertAllowedGitHubUrl(url);
  const fn = fetchFn || globalThis.fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), (options && options.timeoutMs) || 12000);
  try {
    for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
      const res = await fn(current.toString(), {
        headers: buildGitHubHeaders(current.hostname.toLowerCase() === "api.github.com"),
        redirect: "manual",
        signal: controller.signal
      });
      if (REDIRECT_STATUSES.has(res.status)) {
        if (hops >= MAX_REDIRECTS) {
          throw new Error("Too many redirects while fetching GitHub resource.");
        }
        const location = getHeaderValue(res.headers, "location");
        if (!location) {
          throw new Error("Redirect response missing Location header.");
        }
        current = assertAllowedGitHubUrl(new URL(location, current).toString());
        continue;
      }
      return res;
    }
    throw new Error("Too many redirects while fetching GitHub resource.");
  } finally {
    clearTimeout(timeout);
  }
}

function encodePathSegments(relPath) {
  return String(relPath || "").split("/").map((seg) => encodeURIComponent(seg)).join("/");
}

function rawGitHubUrl(owner, repo, branch, filePath) {
  return "https://raw.githubusercontent.com/" +
    encodeURIComponent(owner) + "/" +
    encodeURIComponent(repo) + "/" +
    encodeURIComponent(branch) + "/" +
    encodePathSegments(filePath);
}

function blobGitHubUrl(owner, repo, branch, filePath, isTree) {
  return "https://github.com/" +
    encodeURIComponent(owner) + "/" +
    encodeURIComponent(repo) + "/" +
    (isTree ? "tree" : "blob") + "/" +
    encodeURIComponent(branch) + "/" +
    encodePathSegments(filePath);
}

function normalizeTags(list) {
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const t = String(raw || "").trim().toLowerCase().replace(/[^a-z0-9_+-]/g, "");
    if (t && t.length <= 28 && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
    if (out.length >= 10) break;
  }
  return out;
}

function deriveSlugFromPath(filePath) {
  const base = path.posix.basename(String(filePath || ""), ".lua");
  return base.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 64) || "widget";
}

function resolveUpdatedAt(manifestDate, getInfoDate, fallbackIso) {
  for (const candidate of [manifestDate, getInfoDate]) {
    if (!candidate) continue;
    const raw = String(candidate).trim();
    if (!raw) continue;
    // Handle YYYY-MM-DD or full ISO directly, or human-readable dates like "May 20, 2023"
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      const yr = new Date(parsed).getUTCFullYear();
      if (yr >= 2005 && yr <= 2100) {
        return new Date(parsed).toISOString();
      }
    }
    const yearMatch = raw.match(/\b(20\d{2})\b/);
    if (yearMatch) {
      return yearMatch[1] + "-01-01T00:00:00.000Z";
    }
  }
  return fallbackIso || "2024-01-01T00:00:00.000Z";
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

function findCoverImagePath(blobs, dir, slug) {
  const dirPrefix = (!dir || dir === ".") ? "" : dir + "/";
  const dirImages = blobs
    .filter((b) => b.path.startsWith(dirPrefix) && !b.path.slice(dirPrefix.length).includes("/") && IMAGE_EXT_RE.test(b.path))
    .map((b) => b.path);
  if (!dirImages.length) return "";

  // 1. Prefer canonical cover.* / preview.* / screenshot.* in nested widget folders
  if (dirPrefix) {
    const preferred = dirImages.find((p) => /^(?:cover|preview|screenshot|banner|thumb)\./i.test(path.posix.basename(p)));
    if (preferred) return preferred;
    return dirImages[0];
  }

  // 2. For flat community repos (dir === "."), match image filename stems against the widget slug
  const normSlug = String(slug || "").toLowerCase().replace(/^(?:gui|cmd|unit|map|gfx|snd)_/, "").replace(/[^a-z0-9]/g, "");
  if (normSlug.length >= 4) {
    const stemMatch = dirImages.find((p) => {
      const stem = path.posix.basename(p).replace(IMAGE_EXT_RE, "").toLowerCase().replace(/[^a-z0-9]/g, "");
      return stem.length >= 4 && (normSlug.includes(stem) || stem.includes(normSlug));
    });
    if (stemMatch) return stemMatch;
  }
  return "";
}

async function fetchRepoTree(source, fetchFn) {
  const branchesToTry = [source.branch || "main"];
  if (!source.branch || source.branch === "main") branchesToTry.push("master");

  let lastError = null;
  for (const branch of branchesToTry) {
    const url = "https://api.github.com/repos/" +
      encodeURIComponent(source.owner) + "/" +
      encodeURIComponent(source.repo) + "/git/trees/" +
      encodeURIComponent(branch) + "?recursive=1";
    const res = await safeGitHubFetch(url, {}, fetchFn);
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.tree)) {
        return { branch: branch, tree: data.tree };
      }
      throw new Error("Unexpected GitHub tree response format.");
    }
    if (res.status === 404) {
      lastError = new Error("Branch " + branch + " not found for " + source.owner + "/" + source.repo);
      continue;
    }
    const text = await res.text().catch(() => "");
    throw new Error("GitHub API HTTP " + res.status + (text ? ": " + text.slice(0, 140) : ""));
  }
  throw lastError || new Error("Unable to fetch repository tree.");
}

async function syncBarWidgetsSource(db, source, options) {
  const fetchFn = options && options.fetchFn;
  const { branch, tree } = await fetchRepoTree(source, fetchFn);
  const prefix = source.pathPrefix ? source.pathPrefix.replace(/^\/+|\/+$/g, "") + "/" : "";

  const blobs = tree.filter((item) => item && item.type === "blob" && typeof item.path === "string");
  const filteredBlobs = prefix ? blobs.filter((b) => b.path.startsWith(prefix) || b.path === "manifest.json") : blobs;

  const manifestPaths = filteredBlobs.filter((b) => path.posix.basename(b.path).toLowerCase() === "manifest.json").map((b) => b.path);
  const blobSet = new Set(blobs.map((b) => b.path));
  const keptIds = [];
  let indexed = 0;

  for (const mfPath of manifestPaths.slice(0, MAX_FILES_PER_REPO)) {
    const mfUrl = rawGitHubUrl(source.owner, source.repo, branch, mfPath);
    const mfRes = await safeGitHubFetch(mfUrl, {}, fetchFn);
    if (!mfRes.ok) continue;

    let manifest;
    try { manifest = await mfRes.json(); } catch (e) { continue; }
    if (!manifest || typeof manifest !== "object") continue;

    // Support both root array/catalog manifests ({ widgets: [...] } or [...]) and per-widget manifest.json
    const records = Array.isArray(manifest)
      ? manifest
      : Array.isArray(manifest.widgets)
        ? manifest.widgets
        : [manifest];

    const mfDir = path.posix.dirname(mfPath);
    const dirPrefix = mfDir === "." ? "" : mfDir + "/";

    for (const rec of records) {
      if (!rec || typeof rec !== "object") continue;
      const widgetId = String(rec.id || rec.slug || (mfDir !== "." ? path.posix.basename(mfDir) : "")).trim();
      if (!widgetId) continue;

      // Locate sibling Lua file in same directory
      const expectedLua = dirPrefix + widgetId + ".lua";
      let luaPath = blobSet.has(expectedLua) ? expectedLua : "";
      if (!luaPath && rec.file && blobSet.has(dirPrefix + rec.file)) {
        luaPath = dirPrefix + rec.file;
      }
      if (!luaPath && dirPrefix) {
        const siblingLua = blobs.find((b) => b.path.startsWith(dirPrefix) && b.path.toLowerCase().endsWith(".lua") && !b.path.slice(dirPrefix.length).includes("/"));
        if (siblingLua) luaPath = siblingLua.path;
      }

      let luaSource = "";
      let getInfo = {};
      if (luaPath) {
        try {
          const luaRes = await safeGitHubFetch(rawGitHubUrl(source.owner, source.repo, branch, luaPath), {}, fetchFn);
          if (luaRes.ok) {
            luaSource = await luaRes.text();
            getInfo = modsPure.parseWidgetGetInfo(luaSource).info || {};
          }
        } catch (e) {
          // Keep manifest metadata even if Lua fetch fails
        }
      }

      const coverPath = findCoverImagePath(blobs, mfDir, widgetId);
      const coverUrl = coverPath ? rawGitHubUrl(source.owner, source.repo, branch, coverPath) : modsPure.sanitizeImageUrl(rec.cover_url || rec.image || "");
      const downloadUrl = luaPath ? rawGitHubUrl(source.owner, source.repo, branch, luaPath) : modsPure.sanitizeExternalUrl(rec.download_url || "");
      const sourceUrl = modsPure.sanitizeExternalUrl(rec.github_link) || blobGitHubUrl(source.owner, source.repo, branch, mfDir === "." ? mfPath : mfDir, mfDir !== ".");
      const name = String(rec.display_name || rec.name || getInfo.name || widgetId).trim();
      const description = String(rec.description || getInfo.desc || "").trim();
      const author = String(rec.author || getInfo.author || "BAR Community").trim();
      const version = String(rec.version || getInfo.version || "").trim();
      const license = String(rec.license || getInfo.license || "").trim();
      const updatedAt = resolveUpdatedAt(rec.last_updated || rec.updated_at, getInfo.date, new Date().toISOString());
      const filename = luaPath ? path.posix.basename(luaPath) : (widgetId + ".lua");

      const prefixTag = widgetId.includes("_") ? widgetId.split("_")[0] : "";
      const tags = normalizeTags([
        "official",
        prefixTag,
        ...(Array.isArray(rec.tags) ? rec.tags : []),
        ...(Array.isArray(rec.keybindings) && rec.keybindings.length ? ["keybindings"] : [])
      ]);

      const modId = "bar-widgets:" + widgetId.toLowerCase();
      db.upsertMod({
        id: modId,
        slug: widgetId,
        sourceId: source.id,
        sourceType: "bar-widgets",
        name: name,
        description: description,
        author: author,
        category: rec.category || getInfo.category || "",
        version: version,
        license: license,
        dateLabel: String(getInfo.date || updatedAt.slice(0, 10)),
        luaSource: luaSource,
        downloadUrl: downloadUrl,
        sourceUrl: sourceUrl,
        discordUrl: modsPure.sanitizeExternalUrl(rec.discord_link || ""),
        coverUrl: coverUrl,
        filename: filename,
        fileSize: Buffer.byteLength(luaSource, "utf8"),
        keybindings: Array.isArray(rec.keybindings) ? rec.keybindings : [],
        tags: tags,
        updatedAt: updatedAt
      });
      keptIds.push(modId);
      indexed++;
    }
  }

  if (typeof db.pruneSourceMods === "function") {
    db.pruneSourceMods(source.id, keptIds);
  }
  return indexed;
}

async function syncGitHubRepoSource(db, source, options) {
  const fetchFn = options && options.fetchFn;
  const { branch, tree } = await fetchRepoTree(source, fetchFn);
  const prefix = source.pathPrefix ? source.pathPrefix.replace(/^\/+|\/+$/g, "") + "/" : "";

  const blobs = tree.filter((item) => item && item.type === "blob" && typeof item.path === "string");
  const scoped = prefix ? blobs.filter((b) => b.path.startsWith(prefix)) : blobs;

  // Map directory -> manifest.json if a community repo also ships manifests
  const manifestByDir = new Map();
  for (const b of scoped) {
    if (path.posix.basename(b.path).toLowerCase() === "manifest.json") {
      manifestByDir.set(path.posix.dirname(b.path), b.path);
    }
  }

  const luaBlobs = scoped
    .filter((b) => b.path.toLowerCase().endsWith(".lua"))
    .filter((b) => !/(?:^|\/)(?:tests?|spec|libs?|includes?)\//i.test(b.path))
    .slice(0, MAX_FILES_PER_REPO);

  const manifestCache = new Map();
  const keptIds = [];
  let indexed = 0;
  for (const blob of luaBlobs) {
    const rawUrl = rawGitHubUrl(source.owner, source.repo, branch, blob.path);
    let luaSource = "";
    try {
      const res = await safeGitHubFetch(rawUrl, {}, fetchFn);
      if (!res.ok) continue;
      luaSource = await res.text();
    } catch (e) {
      continue;
    }

    const parsed = modsPure.parseWidgetGetInfo(luaSource);
    const dir = path.posix.dirname(blob.path);
    let manifest = null;
    if (manifestByDir.has(dir)) {
      if (manifestCache.has(dir)) {
        manifest = manifestCache.get(dir);
      } else {
        try {
          const mfRes = await safeGitHubFetch(rawGitHubUrl(source.owner, source.repo, branch, manifestByDir.get(dir)), {}, fetchFn);
          if (mfRes.ok) manifest = await mfRes.json();
        } catch (e) {
          manifest = null;
        }
        manifestCache.set(dir, manifest);
      }
    }

    // Only index Lua files that declare widget:GetInfo() or sit next to a manifest.json
    if (!parsed.found && !manifest) continue;

    const info = parsed.info || {};
    const slug = (manifest && manifest.id) || deriveSlugFromPath(blob.path);
    const name = String((manifest && (manifest.display_name || manifest.name)) || info.name || slug).trim();
    const description = String((manifest && manifest.description) || info.desc || "").trim();
    const author = String((manifest && manifest.author) || info.author || source.owner).trim();
    const version = String((manifest && manifest.version) || info.version || "").trim();
    const license = String((manifest && manifest.license) || info.license || "").trim();
    const updatedAt = resolveUpdatedAt(manifest && manifest.last_updated, info.date, "2024-01-01T00:00:00.000Z");
    const filename = path.posix.basename(blob.path);

    const prefixTag = slug.includes("_") ? slug.split("_")[0] : "";
    const tags = normalizeTags([source.owner, prefixTag, "community", manifest ? "manifest" : "getinfo"]);

    const coverPath = findCoverImagePath(blobs, dir, slug);
    const coverUrl = coverPath ? rawGitHubUrl(source.owner, source.repo, branch, coverPath) : modsPure.sanitizeImageUrl(manifest && (manifest.cover_url || manifest.image));

    const modId = "repo:" + source.owner.toLowerCase() + "/" + source.repo.toLowerCase() + ":" + blob.path.toLowerCase();
    db.upsertMod({
      id: modId,
      slug: slug,
      sourceId: source.id,
      sourceType: "github-repo",
      name: name,
      description: description,
      author: author,
      category: (manifest && manifest.category) || info.category || "",
      version: version,
      license: license,
      dateLabel: String(info.date || updatedAt.slice(0, 10)),
      luaSource: luaSource,
      downloadUrl: rawUrl,
      sourceUrl: blobGitHubUrl(source.owner, source.repo, branch, blob.path, false),
      discordUrl: modsPure.sanitizeExternalUrl(manifest && manifest.discord_link),
      coverUrl: coverUrl,
      filename: filename,
      fileSize: Number(blob.size) || Buffer.byteLength(luaSource, "utf8"),
      keybindings: (manifest && Array.isArray(manifest.keybindings)) ? manifest.keybindings : [],
      tags: tags,
      updatedAt: updatedAt
    });
    keptIds.push(modId);
    indexed++;
  }

  if (typeof db.pruneSourceMods === "function") {
    db.pruneSourceMods(source.id, keptIds);
  }
  return indexed;
}

async function syncGitHubGistSource(db, source, options) {
  const fetchFn = options && options.fetchFn;
  const apiUrl = "https://api.github.com/gists/" + encodeURIComponent(source.gistId);
  const res = await safeGitHubFetch(apiUrl, {}, fetchFn);
  if (!res.ok) {
    throw new Error("GitHub Gist API HTTP " + res.status);
  }
  const gist = await res.json();
  if (!gist || !gist.files || typeof gist.files !== "object") {
    throw new Error("Invalid GitHub Gist payload.");
  }

  const keptIds = [];
  let indexed = 0;
  const gistOwner = (gist.owner && gist.owner.login) || source.owner || "Gist Author";
  const gistUpdated = String(gist.updated_at || gist.created_at || new Date().toISOString());

  for (const fileObj of Object.values(gist.files)) {
    if (!fileObj || typeof fileObj.filename !== "string" || !fileObj.filename.toLowerCase().endsWith(".lua")) continue;

    let luaSource = typeof fileObj.content === "string" ? fileObj.content : "";
    if ((!luaSource || fileObj.truncated) && fileObj.raw_url) {
      const rawRes = await safeGitHubFetch(fileObj.raw_url, {}, fetchFn);
      if (rawRes.ok) luaSource = await rawRes.text();
    }

    const parsed = modsPure.parseWidgetGetInfo(luaSource);
    const info = parsed.info || {};
    const slug = deriveSlugFromPath(fileObj.filename);
    const name = String(info.name || fileObj.filename.replace(/\.lua$/i, "")).trim();
    const description = String(info.desc || gist.description || "Community BAR widget from GitHub Gist.").trim();
    const author = String(info.author || gistOwner).trim();
    const prefixTag = slug.includes("_") ? slug.split("_")[0] : "";

    const modId = "gist:" + source.gistId.toLowerCase() + ":" + fileObj.filename.toLowerCase();
    db.upsertMod({
      id: modId,
      slug: slug,
      sourceId: source.id,
      sourceType: "github-gist",
      name: name,
      description: description,
      author: author,
      category: info.category || "",
      version: String(info.version || ""),
      license: String(info.license || ""),
      dateLabel: String(info.date || gistUpdated.slice(0, 10)),
      luaSource: luaSource,
      downloadUrl: modsPure.sanitizeExternalUrl(fileObj.raw_url || ""),
      sourceUrl: modsPure.sanitizeExternalUrl(gist.html_url || ("https://gist.github.com/" + source.gistId)),
      discordUrl: "",
      coverUrl: "",
      filename: fileObj.filename,
      fileSize: Number(fileObj.size) || Buffer.byteLength(luaSource, "utf8"),
      keybindings: [],
      tags: normalizeTags(["gist", prefixTag, gistOwner]),
      updatedAt: gistUpdated
    });
    keptIds.push(modId);
    indexed++;
  }

  if (typeof db.pruneSourceMods === "function") {
    db.pruneSourceMods(source.id, keptIds);
  }
  return indexed;
}

async function syncSource(db, source, options) {
  if (!source) throw new Error("Missing source");
  let count = 0;
  try {
    if (source.kind === "bar-widgets") {
      count = await syncBarWidgetsSource(db, source, options);
    } else if (source.kind === "github-gist") {
      count = await syncGitHubGistSource(db, source, options);
    } else {
      count = await syncGitHubRepoSource(db, source, options);
    }
    db.updateSourceSyncStatus(source.id, "");
    return { ok: true, sourceId: source.id, label: source.label, modsIndexed: count };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    db.updateSourceSyncStatus(source.id, msg);
    return { ok: false, sourceId: source.id, label: source.label, modsIndexed: count, error: msg };
  }
}

async function syncAllSources(db, options) {
  options = options || {};
  const startedAt = new Date().toISOString();
  const sources = options.sourceId
    ? db.listSources().filter((s) => s.id === options.sourceId)
    : db.listSources().filter((s) => s.enabled);

  let totalIndexed = 0;
  const errors = [];
  const results = [];

  for (const source of sources) {
    const res = await syncSource(db, source, options);
    results.push(res);
    totalIndexed += res.modsIndexed || 0;
    if (!res.ok) errors.push(source.label + ": " + res.error);
  }

  db.refreshSourceCounts();
  const finishedAt = new Date().toISOString();
  const status = errors.length === 0 ? "ok" : (totalIndexed > 0 ? "partial" : "error");
  const summary = {
    startedAt: startedAt,
    finishedAt: finishedAt,
    status: status,
    sourcesChecked: sources.length,
    modsIndexed: totalIndexed,
    errors: errors,
    results: results
  };
  db.recordSyncRun(summary);
  return summary;
}

function createSyncScheduler(db, options) {
  options = options || {};
  const rawInterval = parseInt(options.intervalMs || process.env.BAR_MODS_SYNC_INTERVAL_MS || "", 10);
  const intervalMs = Number.isFinite(rawInterval) && rawInterval >= 60000 ? rawInterval : DEFAULT_SYNC_INTERVAL_MS;
  let tailPromise = Promise.resolve();
  let lastQueuedPromise = null;
  let lastQueuedKey = null;
  let pendingCount = 0;
  let timer = null;
  let initialTimer = null;
  let nextSyncAt = null;

  function runNow(runOptions) {
    const opts = runOptions || {};
    const requestedKey = opts.sourceId ? "source:" + String(opts.sourceId) : "*";
    if (pendingCount > 0 && lastQueuedPromise && lastQueuedKey === requestedKey) {
      return lastQueuedPromise;
    }

    pendingCount++;
    const runPromise = tailPromise
      .catch(() => {})
      .then(() => syncAllSources(db, Object.assign({ fetchFn: options.fetchFn }, opts)))
      .finally(() => {
        pendingCount = Math.max(0, pendingCount - 1);
        if (pendingCount === 0) {
          lastQueuedPromise = null;
          lastQueuedKey = null;
          if (timer) nextSyncAt = new Date(Date.now() + intervalMs).toISOString();
        }
      });

    tailPromise = runPromise;
    lastQueuedPromise = runPromise;
    lastQueuedKey = requestedKey;
    return runPromise;
  }

  function start(startOptions) {
    if (timer) return;
    nextSyncAt = new Date(Date.now() + intervalMs).toISOString();
    timer = setInterval(() => {
      runNow().catch(() => {});
    }, intervalMs);
    if (typeof timer.unref === "function") timer.unref();

    const delay = startOptions && typeof startOptions.initialDelayMs === "number" ? startOptions.initialDelayMs : null;
    if (delay !== null && delay >= 0) {
      initialTimer = setTimeout(() => {
        runNow().catch(() => {});
      }, delay);
      if (typeof initialTimer.unref === "function") initialTimer.unref();
    }
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    if (initialTimer) { clearTimeout(initialTimer); initialTimer = null; }
    nextSyncAt = null;
  }

  function getStatus() {
    return {
      isSyncing: pendingCount > 0,
      intervalMs: intervalMs,
      scheduled: Boolean(timer),
      nextSyncAt: nextSyncAt
    };
  }

  return {
    start: start,
    stop: stop,
    runNow: runNow,
    getStatus: getStatus
  };
}

module.exports = {
  DEFAULT_SYNC_INTERVAL_MS: DEFAULT_SYNC_INTERVAL_MS,
  ALLOWED_FETCH_HOSTS: ALLOWED_FETCH_HOSTS,
  safeGitHubFetch: safeGitHubFetch,
  syncSource: syncSource,
  syncAllSources: syncAllSources,
  createSyncScheduler: createSyncScheduler
};
