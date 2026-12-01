"use strict";

/* BAR Mod Browser client controller.
 * Uses safe DOM creation (textContent / attributes only) and BARModsPure for live validation.
 */
(function () {
  var pure = window.BARAppPure;
  var modsPure = window.BARModsPure;

  var state = {
    activeTab: "browse",
    query: "",
    category: "All",
    sourceType: "all",
    sort: "updated",
    viewMode: "grouped",
    mods: [],
    categories: [],
    total: 0,
    filtered: 0,
    lastSync: null,
    scheduler: null,
    sources: [],
    runs: [],
    activeModalMod: null,
    loadingMods: false,
    syncing: false,
    staticMode: false,
    staticCatalog: null
  };

  var toastTimer = null;
  var toastHideTimer = null;
  function showToast(message) {
    var toast = document.getElementById("toast");
    if (!toast) return;
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null; }
    if (toastHideTimer) { clearTimeout(toastHideTimer); toastHideTimer = null; }
    toast.textContent = message;
    toast.hidden = false;
    toast.style.display = "inline-flex";
    toast.classList.add("is-visible");
    toastTimer = setTimeout(function () {
      toastTimer = null;
      toast.classList.remove("is-visible");
      toastHideTimer = setTimeout(function () {
        toastHideTimer = null;
        toast.hidden = true;
        toast.style.display = "none";
      }, 160);
    }, 3000);
  }

  function copyText(text, successMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(successMsg || "Copied to clipboard.");
      }).catch(function () {
        showToast("Clipboard permission unavailable.");
      });
    } else {
      showToast("Clipboard API unavailable in this browser.");
    }
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n <= 0) return "";
    if (n < 1024) return n + " B";
    return (n / 1024).toFixed(1) + " KB";
  }

  function formatShortDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }

  function sourceTypeLabel(sourceType) {
    if (sourceType === "bar-widgets") return "BAR-Widgets";
    if (sourceType === "github-repo") return "GitHub Repo";
    if (sourceType === "github-gist") return "GitHub Gist";
    if (sourceType === "community-tweak") return "!bset Tweak";
    return "Community";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /* ---------- Tab switching ---------- */
  function setActiveTab(tabName) {
    state.activeTab = tabName;
    var tabs = document.querySelectorAll("[data-mods-tab]");
    tabs.forEach(function (btn) {
      var isSelected = btn.getAttribute("data-mods-tab") === tabName;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
      btn.setAttribute("tabindex", isSelected ? "0" : "-1");
      var panelId = btn.getAttribute("aria-controls");
      var panel = panelId ? document.getElementById(panelId) : null;
      if (panel) {
        panel.classList.toggle("active", isSelected);
        panel.hidden = !isSelected;
      }
    });
    if (tabName === "sources") loadSources();
  }

  /* ---------- Static fallback helpers (GitHub Pages / offline build) ---------- */
  var staticCatalogPromise = null;
  function loadStaticCatalog() {
    if (state.staticCatalog) return Promise.resolve(state.staticCatalog);
    if (!staticCatalogPromise) {
      staticCatalogPromise = fetch("mods.json?_=" + Date.now(), { cache: "no-store" })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function (data) {
          state.staticMode = true;
          state.staticCatalog = data;
          return data;
        })
        .catch(function (err) {
          staticCatalogPromise = null;
          throw err;
        });
    }
    return staticCatalogPromise;
  }

  function queryStaticCatalog(catalog) {
    var allMods = Array.isArray(catalog.mods) ? catalog.mods.slice() : [];
    var q = state.query.trim().toLowerCase();
    var filtered = allMods.filter(function (mod) {
      if (state.category && state.category !== "All" && mod.category !== state.category) return false;
      if (state.sourceType && state.sourceType !== "all" && mod.sourceType !== state.sourceType) return false;
      if (q) {
        var hay = [
          mod.name || "",
          mod.description || "",
          mod.author || "",
          mod.slug || "",
          Array.isArray(mod.tags) ? mod.tags.join(" ") : ""
        ].join(" ").toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (state.sort === "name") return String(a.name || "").localeCompare(String(b.name || ""));
      if (state.sort === "author") {
        var cmp = String(a.author || "").localeCompare(String(b.author || ""));
        return cmp !== 0 ? cmp : String(a.name || "").localeCompare(String(b.name || ""));
      }
      var ua = String(a.updatedAt || "");
      var ub = String(b.updatedAt || "");
      if (ub !== ua) return ub < ua ? -1 : 1;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });

    return {
      mods: filtered,
      total: allMods.length,
      filtered: filtered.length,
      categories: Array.isArray(catalog.categories) ? catalog.categories : [],
      lastSync: catalog.lastSync || null,
      scheduler: null
    };
  }

  function configureDownloadLink(anchorEl, mod) {
    anchorEl.onclick = null;
    anchorEl.removeAttribute("target");
    anchorEl.removeAttribute("rel");
    var filename = mod.filename || (mod.slug + ".lua");
    if (state.staticMode) {
      if (mod.luaSource || mod.bsetCommand) {
        anchorEl.href = "#";
        anchorEl.setAttribute("download", filename);
        anchorEl.onclick = function (e) {
          e.preventDefault();
          var text = mod.luaSource || mod.bsetCommand || "";
          if (!text || typeof Blob === "undefined" || !window.URL || typeof URL.createObjectURL !== "function") return;
          var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
          var blobUrl = URL.createObjectURL(blob);
          var tmp = document.createElement("a");
          tmp.href = blobUrl;
          tmp.download = filename;
          document.body.appendChild(tmp);
          tmp.click();
          document.body.removeChild(tmp);
          setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 1000);
        };
        return;
      }
      var safeUpstream = modsPure.sanitizeExternalUrl(mod.downloadUrl);
      if (safeUpstream) {
        anchorEl.href = safeUpstream;
        anchorEl.setAttribute("target", "_blank");
        anchorEl.setAttribute("rel", "noopener noreferrer");
        anchorEl.removeAttribute("download");
        return;
      }
    }
    anchorEl.href = "api/mods/" + encodeURIComponent(mod.id) + "/download";
    anchorEl.setAttribute("download", filename);
  }

  /* ---------- Fetch & render catalog ---------- */
  var fetchCounter = 0;
  function loadMods() {
    var reqId = ++fetchCounter;
    state.loadingMods = true;
    var params = new URLSearchParams();
    if (state.query.trim()) params.set("q", state.query.trim());
    if (state.category && state.category !== "All") params.set("category", state.category);
    if (state.sourceType && state.sourceType !== "all") params.set("sourceType", state.sourceType);
    if (state.sort) params.set("sort", state.sort);

    var banner = document.getElementById("modsStatusBanner");
    if (!state.mods.length && banner) {
      banner.hidden = false;
      banner.className = "status-banner mods-status-banner is-loading";
      banner.textContent = "Loading indexed BAR widgets and community tweaks...";
    }

    var promise = state.staticMode
      ? loadStaticCatalog().then(queryStaticCatalog)
      : fetch("api/mods?" + params.toString(), { cache: "no-store" })
          .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .catch(function () {
            return loadStaticCatalog().then(queryStaticCatalog);
          });

    return promise
      .then(function (data) {
        if (reqId !== fetchCounter) return;
        state.loadingMods = false;
        state.mods = Array.isArray(data.mods) ? data.mods : [];
        state.categories = Array.isArray(data.categories) ? data.categories : [];
        state.total = Number(data.total) || 0;
        state.filtered = Number(data.filtered) || 0;
        state.lastSync = data.lastSync || null;
        state.scheduler = data.scheduler || null;
        if (banner) {
          if (state.staticMode) {
            banner.hidden = false;
            banner.className = "status-banner mods-status-banner";
            banner.textContent = "Static snapshot mode — live GitHub sync and publishing require running locally with node server.js.";
          } else {
            banner.hidden = true;
          }
        }
        renderSummary();
        renderCategories();
        renderModsGrid();
      })
      .catch(function (err) {
        if (reqId !== fetchCounter) return;
        state.loadingMods = false;
        if (banner) {
          banner.hidden = false;
          banner.className = "status-banner mods-status-banner is-error";
          banner.textContent = "Could not load mod catalog (" + err.message + "). Run via node server.js to use the live Mod Browser database.";
        }
      });
  }

  function renderSummary() {
    var line = document.getElementById("modsSummaryLine");
    var browseCount = document.getElementById("modsBrowseCount");
    if (browseCount) browseCount.textContent = String(state.total);

    if (!line) return;
    var parts = [
      state.total + " indexed mod" + (state.total === 1 ? "" : "s")
    ];
    if (state.filtered !== state.total) {
      parts.push(state.filtered + " matching filter");
    }
    if (state.staticMode) {
      parts.push("Static Pages catalog");
    } else if (state.lastSync && state.lastSync.finishedAt) {
      parts.push("Last GitHub sync: " + formatShortDate(state.lastSync.finishedAt));
    } else {
      parts.push("Scheduled GitHub sync active");
    }
    line.textContent = parts.join(" · ");
  }

  function renderCategories() {
    var host = document.getElementById("modsCategoryBar");
    if (!host) return;
    host.replaceChildren();

    var allBtn = el("button", "mods-cat-btn" + (state.category === "All" ? " is-active" : ""));
    allBtn.type = "button";
    allBtn.setAttribute("aria-pressed", state.category === "All" ? "true" : "false");
    allBtn.textContent = "All (" + state.total + ")";
    allBtn.onclick = function () {
      state.category = "All";
      loadMods();
    };
    host.appendChild(allBtn);

    state.categories.forEach(function (cat) {
      var btn = el("button", "mods-cat-btn" + (state.category === cat.name ? " is-active" : ""));
      btn.type = "button";
      btn.setAttribute("aria-pressed", state.category === cat.name ? "true" : "false");
      btn.textContent = cat.name + " (" + cat.count + ")";
      btn.onclick = function () {
        state.category = cat.name;
        loadMods();
      };
      host.appendChild(btn);
    });
  }

  function updateViewToggleUI() {
    var groupedBtn = document.getElementById("modsViewGrouped");
    var gridBtn = document.getElementById("modsViewGrid");
    var isGroupedActive = state.viewMode === "grouped" && state.category === "All" && !state.query.trim();
    if (groupedBtn) {
      groupedBtn.classList.toggle("is-active", isGroupedActive);
      groupedBtn.setAttribute("aria-pressed", isGroupedActive ? "true" : "false");
    }
    if (gridBtn) {
      gridBtn.classList.toggle("is-active", !isGroupedActive);
      gridBtn.setAttribute("aria-pressed", !isGroupedActive ? "true" : "false");
    }
  }

  function applySafeCoverImage(imgEl, wrapEl, primaryUrl, fallbackUrl, altText, fallbackLabel) {
    var safePrimary = modsPure.sanitizeImageUrl(primaryUrl);
    var safeFallback = modsPure.sanitizeImageUrl(fallbackUrl);
    var firstSrc = safePrimary || safeFallback;
    if (wrapEl) {
      wrapEl.classList.remove("is-fallback");
      wrapEl.setAttribute("data-fallback-label", fallbackLabel || "BAR Mod");
    }
    imgEl.hidden = false;
    imgEl.alt = altText || "BAR mod preview";
    imgEl.referrerPolicy = "no-referrer";
    imgEl.dataset.fallbackTried = "0";
    imgEl.onerror = function () {
      if (imgEl.dataset.fallbackTried !== "1" && safeFallback && imgEl.getAttribute("src") !== safeFallback) {
        imgEl.dataset.fallbackTried = "1";
        imgEl.src = safeFallback;
      } else {
        imgEl.hidden = true;
        if (wrapEl) wrapEl.classList.add("is-fallback");
      }
    };
    if (firstSrc) {
      imgEl.src = firstSrc;
    } else {
      imgEl.hidden = true;
      if (wrapEl) wrapEl.classList.add("is-fallback");
    }
  }

  function createModCard(mod) {
    var card = el("article", "mods-card");

    // 16:9 cover picture (real GitHub screenshot or bespoke category cover)
    var mediaBtn = el("button", "mods-card-media");
    mediaBtn.type = "button";
    mediaBtn.setAttribute("aria-label", "Inspect " + mod.name);
    mediaBtn.onclick = function () { openModDetail(mod.id); };

    var img = document.createElement("img");
    img.className = "mods-card-img";
    img.loading = "lazy";
    img.decoding = "async";
    var primaryCover = mod.coverUrl || modsPure.getCategoryCoverUrl(mod.category);
    var fallbackCover = mod.fallbackCoverUrl || modsPure.getCategoryCoverUrl(mod.category);
    applySafeCoverImage(img, mediaBtn, primaryCover, fallbackCover, mod.name + " preview", mod.category || "BAR Mod");
    mediaBtn.appendChild(img);
    card.appendChild(mediaBtn);

    var body = el("div", "mods-card-body");

    // Quiet unboxed 1-line metadata kicker (zero pill clutter)
    var metaParts = [mod.category, sourceTypeLabel(mod.sourceType)];
    if (mod.tweakKind) metaParts.push(mod.tweakKind);
    else if (mod.version) metaParts.push("v" + mod.version);
    if (mod.fileSize) metaParts.push(formatBytes(mod.fileSize));
    body.appendChild(el("p", "mods-card-kicker", metaParts.join(" · ")));

    var titleRow = el("div", "mods-card-title-row");
    titleRow.appendChild(el("h3", "mods-card-title", mod.name));
    body.appendChild(titleRow);

    var bylineParts = ["By " + (mod.author || "Unknown")];
    if (mod.dateLabel || mod.updatedAt) {
      bylineParts.push(formatShortDate(mod.updatedAt || mod.dateLabel));
    }
    body.appendChild(el("p", "mods-card-byline", bylineParts.join(" · ")));

    var shortDesc = mod.shortDescription || modsPure.summarizeModDescription(mod, 120);
    body.appendChild(el("p", "mods-card-desc", shortDesc));

    var actions = el("div", "mods-card-actions");

    if (mod.bsetCommand) {
      var copyBtn = el("button", "copy-primary", "Copy !bset");
      copyBtn.type = "button";
      copyBtn.setAttribute("aria-label", "Copy !bset command for " + mod.name);
      copyBtn.onclick = function () {
        copyText(mod.bsetCommand, "Copied !bset command for " + mod.name + ".");
      };
      actions.appendChild(copyBtn);
    }

    var dlLink = el("a", mod.bsetCommand ? "btn btn-subtle" : "btn primary", mod.bsetCommand ? "Download Lua" : "Download .lua");
    configureDownloadLink(dlLink, mod);
    dlLink.setAttribute("aria-label", "Download " + mod.name);
    actions.appendChild(dlLink);

    var inspectBtn = el("button", "btn-ghost", "Inspect");
    inspectBtn.type = "button";
    inspectBtn.setAttribute("aria-label", "Inspect " + mod.name);
    inspectBtn.onclick = function () { openModDetail(mod.id); };
    actions.appendChild(inspectBtn);

    body.appendChild(actions);
    card.appendChild(body);
    return card;
  }

  function renderModsGrid() {
    var host = document.getElementById("modsGrid");
    var empty = document.getElementById("modsEmptyState");
    if (!host) return;
    host.replaceChildren();
    updateViewToggleUI();

    if (!state.mods.length) {
      host.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }

    host.hidden = false;
    if (empty) empty.hidden = true;

    var showGrouped = state.viewMode === "grouped" && state.category === "All" && !state.query.trim();
    var frag = document.createDocumentFragment();

    if (showGrouped) {
      host.className = "mods-cat-sections";

      var buckets = Object.create(null);
      state.mods.forEach(function (mod) {
        var cat = mod.category || "UI & HUD";
        if (!buckets[cat]) buckets[cat] = [];
        buckets[cat].push(mod);
      });

      var orderedCats = modsPure.MOD_CATEGORIES.slice();
      Object.keys(buckets).forEach(function (cat) {
        if (orderedCats.indexOf(cat) < 0) orderedCats.push(cat);
      });

      var MAX_PER_CATEGORY = 6;
      orderedCats.forEach(function (catName) {
        var items = buckets[catName];
        if (!items || !items.length) return;

        var section = el("section", "mods-cat-section");
        section.setAttribute("data-category", catName);

        var head = el("div", "mods-cat-section-head");
        var info = el("div", "mods-cat-section-info");
        var titleRow = el("div", "mods-cat-section-title-row");
        titleRow.appendChild(el("h2", "mods-cat-section-title", catName));
        titleRow.appendChild(el("span", "mods-cat-section-count", items.length + " " + (items.length === 1 ? "mod" : "mods")));
        info.appendChild(titleRow);

        var catDesc = modsPure.getCategoryDescription(catName);
        if (catDesc) {
          info.appendChild(el("p", "mods-cat-section-desc", catDesc));
        }
        head.appendChild(info);

        if (items.length > MAX_PER_CATEGORY) {
          var viewAllBtn = el("button", "btn-subtle mods-cat-viewall", "View all " + items.length);
          viewAllBtn.type = "button";
          viewAllBtn.onclick = function () {
            state.category = catName;
            loadMods();
            var bar = document.getElementById("modsCategoryBar");
            if (bar && typeof bar.scrollIntoView === "function") {
              bar.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
          };
          head.appendChild(viewAllBtn);
        }

        section.appendChild(head);

        var sectionGrid = el("div", "mods-grid");
        items.slice(0, MAX_PER_CATEGORY).forEach(function (mod) {
          sectionGrid.appendChild(createModCard(mod));
        });
        section.appendChild(sectionGrid);
        frag.appendChild(section);
      });
    } else {
      host.className = "mods-cat-sections";

      if (state.category !== "All") {
        var activeHead = el("div", "mods-cat-section-head mods-active-cat-banner");
        var activeInfo = el("div", "mods-cat-section-info");
        var activeTitleRow = el("div", "mods-cat-section-title-row");
        activeTitleRow.appendChild(el("h2", "mods-cat-section-title", state.category));
        activeTitleRow.appendChild(el("span", "mods-cat-section-count", state.mods.length + " " + (state.mods.length === 1 ? "mod" : "mods")));
        activeInfo.appendChild(activeTitleRow);
        var activeDesc = modsPure.getCategoryDescription(state.category);
        if (activeDesc) activeInfo.appendChild(el("p", "mods-cat-section-desc", activeDesc));
        activeHead.appendChild(activeInfo);

        var backBtn = el("button", "btn-subtle mods-cat-viewall", "All categories");
        backBtn.type = "button";
        backBtn.onclick = function () {
          state.category = "All";
          loadMods();
        };
        activeHead.appendChild(backBtn);
        frag.appendChild(activeHead);
      }

      var flatGrid = el("div", "mods-grid");
      state.mods.forEach(function (mod) {
        flatGrid.appendChild(createModCard(mod));
      });
      frag.appendChild(flatGrid);
    }

    host.appendChild(frag);
  }

  /* ---------- Mod Detail Modal ---------- */
  var detailRequestSeq = 0;

  function renderModDetailDialog(dialog, mod, getInfo) {
    state.activeModalMod = mod;

    var kickerParts = [mod.category, sourceTypeLabel(mod.sourceType)];
    if (mod.tweakKind) kickerParts.push(mod.tweakKind);
    if (mod.version) kickerParts.push("v" + mod.version);
    document.getElementById("modDialogKicker").textContent = kickerParts.join(" · ");
    document.getElementById("modDialogTitle").textContent = mod.name;
    document.getElementById("modDialogDesc").textContent = mod.description || mod.shortDescription || "No description provided.";

    var dialogCoverWrap = document.getElementById("modDialogCoverWrap");
    var dialogCoverImg = document.getElementById("modDialogCover");
    if (dialogCoverImg && dialogCoverWrap) {
      var dPrimary = mod.coverUrl || modsPure.getCategoryCoverUrl(mod.category);
      var dFallback = mod.fallbackCoverUrl || modsPure.getCategoryCoverUrl(mod.category);
      applySafeCoverImage(dialogCoverImg, dialogCoverWrap, dPrimary, dFallback, mod.name + " preview", mod.category || "BAR Mod");
    }

    var dl = document.getElementById("modDialogMeta");
    dl.replaceChildren();
    var pairs = [
      ["Author", mod.author || "Unknown"],
      ["Filename", mod.filename || mod.slug],
      ["Updated", formatShortDate(mod.updatedAt || mod.dateLabel) || "—"]
    ];
    if (mod.license) pairs.push(["License", mod.license]);
    if (getInfo && getInfo.layer !== undefined) pairs.push(["Widget Layer", String(getInfo.layer)]);
    if (getInfo && getInfo.enabled !== undefined) pairs.push(["Default Enabled", getInfo.enabled ? "Yes" : "No"]);
    if (mod.tags && mod.tags.length) pairs.push(["Tags", mod.tags.join(", ")]);

    pairs.forEach(function (pair) {
      var item = el("div", "mods-detail-item");
      item.appendChild(el("dt", "", pair[0]));
      item.appendChild(el("dd", "", pair[1]));
      dl.appendChild(item);
    });

    var bsetWrap = document.getElementById("modDialogBsetWrap");
    var bsetPre = document.getElementById("modDialogBset");
    if (mod.bsetCommand) {
      bsetWrap.hidden = false;
      bsetPre.textContent = mod.bsetCommand;
    } else {
      bsetWrap.hidden = true;
      bsetPre.textContent = "";
    }

    var kbWrap = document.getElementById("modDialogKeybindsWrap");
    var kbList = document.getElementById("modDialogKeybinds");
    kbList.replaceChildren();
    if (Array.isArray(mod.keybindings) && mod.keybindings.length) {
      kbWrap.hidden = false;
      mod.keybindings.forEach(function (kb) {
        var keys = Array.isArray(kb.defaultKeysets) ? kb.defaultKeysets.join(", ") : "";
        kbList.appendChild(el("li", "", (kb.action || "action") + (keys ? " — " + keys : "")));
      });
    } else {
      kbWrap.hidden = true;
    }

    document.getElementById("modDialogLua").textContent = mod.luaSource || "-- Lua source is fetched directly from GitHub on download or sync.";

    var dlAnchor = document.getElementById("modDialogDownload");
    configureDownloadLink(dlAnchor, mod);

    var srcLink = document.getElementById("modDialogSourceLink");
    var safeSrc = modsPure.sanitizeExternalUrl(mod.sourceUrl);
    if (safeSrc) {
      srcLink.href = safeSrc;
      srcLink.hidden = false;
    } else {
      srcLink.hidden = true;
    }

    var discLink = document.getElementById("modDialogDiscordLink");
    var safeDisc = modsPure.sanitizeExternalUrl(mod.discordUrl);
    if (safeDisc) {
      discLink.href = safeDisc;
      discLink.hidden = false;
    } else {
      discLink.hidden = true;
    }

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else if (!dialog.hasAttribute("open")) {
      dialog.setAttribute("open", "");
    }
  }

  function openModDetail(modId) {
    var dialog = document.getElementById("modDetailDialog");
    if (!dialog) return;
    var seq = ++detailRequestSeq;

    if (state.staticMode && state.staticCatalog && Array.isArray(state.staticCatalog.mods)) {
      var found = state.staticCatalog.mods.find(function (m) { return m.id === modId; });
      if (!found) {
        showToast("Mod details unavailable in static catalog.");
        return;
      }
      var parsed = found.luaSource && !found.tweakKind ? modsPure.parseWidgetGetInfo(found.luaSource) : null;
      renderModDetailDialog(dialog, found, parsed ? parsed.info : null);
      return;
    }

    fetch("api/mods/" + encodeURIComponent(modId), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (seq !== detailRequestSeq) return;
        renderModDetailDialog(dialog, data.mod, data.getInfo || null);
      })
      .catch(function (err) {
        if (seq !== detailRequestSeq) return;
        showToast("Could not load mod details: " + err.message);
      });
  }

  /* ---------- Submit & Preview !bset Tool ---------- */
  function updateBsetPreview() {
    var raw = document.getElementById("bsetCommandInput").value;
    var stateBadge = document.getElementById("bsetValidationState");
    var charCount = document.getElementById("bsetCharCount");
    var meterFill = document.getElementById("bsetMeterFill");
    var metaHost = document.getElementById("bsetValidationMeta");
    var errList = document.getElementById("bsetErrorsList");
    var warnList = document.getElementById("bsetWarningsList");
    var codePre = document.getElementById("bsetDecodedPreview");

    if (!raw.trim()) {
      stateBadge.textContent = "Waiting for input";
      stateBadge.className = "mods-validation-state";
      charCount.textContent = "0 / 16,384 chars";
      meterFill.style.width = "0%";
      meterFill.className = "slot-meter-fill";
      metaHost.replaceChildren();
      errList.hidden = true;
      warnList.hidden = true;
      codePre.textContent = "Paste a !bset tweakunits or !bset tweakdefs string on the left to inspect its decoded Lua.";
      return null;
    }

    var report = modsPure.decodeAndValidateBset(raw, { charLimit: 16384 });
    var pct = Math.min(100, Math.round((report.maxLineChars / report.charLimit) * 100));
    charCount.textContent = report.maxLineChars.toLocaleString("en-US") + " / " + report.charLimit.toLocaleString("en-US") + " chars";
    meterFill.style.width = pct + "%";
    meterFill.className = "slot-meter-fill" + (report.maxLineChars > report.charLimit ? " is-over" : pct >= 85 ? " is-warn" : "");

    if (report.valid) {
      stateBadge.textContent = "Valid Base64URL !bset";
      stateBadge.className = "mods-validation-state is-valid";
    } else {
      stateBadge.textContent = "Validation failed";
      stateBadge.className = "mods-validation-state is-invalid";
    }

    metaHost.replaceChildren();
    var metaParts = [];
    if (report.primaryKind) metaParts.push("Kind: " + report.primaryKind);
    metaParts.push("Lines: " + report.entries.length);
    if (report.unitsTouched.length) metaParts.push("Units modified: " + report.unitsTouched.slice(0, 8).join(", "));
    if (report.clonedUnits.length) metaParts.push("Cloned units: " + report.clonedUnits.slice(0, 6).join(", "));
    metaHost.textContent = metaParts.join(" · ");

    errList.replaceChildren();
    if (report.errors.length) {
      errList.hidden = false;
      report.errors.forEach(function (msg) { errList.appendChild(el("li", "", msg)); });
    } else {
      errList.hidden = true;
    }

    warnList.replaceChildren();
    if (report.warnings.length) {
      warnList.hidden = false;
      report.warnings.forEach(function (msg) { warnList.appendChild(el("li", "", msg)); });
    } else {
      warnList.hidden = true;
    }

    codePre.textContent = report.formattedLua || "-- Fix errors above to view decoded Lua.";
    return report;
  }

  function handleBsetSubmit(event) {
    event.preventDefault();
    var feedback = document.getElementById("bsetFormFeedback");
    feedback.hidden = true;

    var report = updateBsetPreview();
    var title = document.getElementById("bsetTitleInput").value.trim();
    var author = document.getElementById("bsetAuthorInput").value.trim();
    var category = document.getElementById("bsetCategoryInput").value;
    var description = document.getElementById("bsetDescInput").value.trim();
    var bsetCommand = document.getElementById("bsetCommandInput").value.trim();

    if (!title || title.length < 2) {
      feedback.hidden = false;
      feedback.className = "mods-form-feedback is-error";
      feedback.textContent = "Enter a mod title (at least 2 characters) before publishing.";
      document.getElementById("bsetTitleInput").focus();
      return;
    }
    if (!report || !report.valid) {
      feedback.hidden = false;
      feedback.className = "mods-form-feedback is-error";
      feedback.textContent = (report && report.errors[0]) || "Provide a valid !bset tweakunits or tweakdefs command.";
      document.getElementById("bsetCommandInput").focus();
      return;
    }

    if (state.staticMode) {
      feedback.hidden = false;
      feedback.className = "mods-form-feedback is-error";
      feedback.textContent = "Publishing tweaks requires the local server (node server.js). Validation above still works offline.";
      return;
    }

    var btn = document.getElementById("bsetPublishBtn");
    btn.disabled = true;
    btn.textContent = "Publishing...";

    fetch("api/mods/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: title,
        author: author,
        category: category,
        description: description,
        bsetCommand: bsetCommand
      })
    })
      .then(function (res) {
        return res.json()
          .catch(function () { return { ok: false, error: "HTTP " + res.status }; })
          .then(function (data) { return { ok: res.ok, status: res.status, data: data }; });
      })
      .then(function (result) {
        btn.disabled = false;
        btn.textContent = "Publish to Mod Browser";
        if (!result.ok || !result.data || !result.data.ok) {
          feedback.hidden = false;
          feedback.className = "mods-form-feedback is-error";
          feedback.textContent = (result.data && result.data.error) || ("Submission rejected (HTTP " + result.status + ").");
          return;
        }
        document.getElementById("bsetSubmitForm").reset();
        updateBsetPreview();
        showToast("Published \"" + result.data.mod.name + "\" to the Mod Browser.");
        state.category = "All";
        state.sourceType = "all";
        state.query = "";
        document.getElementById("modsSearchInput").value = "";
        document.getElementById("modsSourceFilter").value = "all";
        setActiveTab("browse");
        loadMods();
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = "Publish to Mod Browser";
        feedback.hidden = false;
        feedback.className = "mods-form-feedback is-error";
        feedback.textContent = "Network error while publishing: " + err.message;
      });
  }

  /* ---------- GitHub Sync & Configurable Sources ---------- */
  function loadSources() {
    var promise = state.staticMode
      ? loadStaticCatalog().then(function (catalog) {
          return { sources: catalog.sources || [], runs: catalog.runs || [], scheduler: null };
        })
      : fetch("api/mods/sources", { cache: "no-store" })
          .then(function (res) {
            if (!res.ok) throw new Error("HTTP " + res.status);
            return res.json();
          })
          .catch(function () {
            return loadStaticCatalog().then(function (catalog) {
              return { sources: catalog.sources || [], runs: catalog.runs || [], scheduler: null };
            });
          });

    return promise
      .then(function (data) {
        state.sources = Array.isArray(data.sources) ? data.sources : [];
        state.runs = Array.isArray(data.runs) ? data.runs : [];
        state.scheduler = data.scheduler || null;
        renderSources();
      })
      .catch(function (err) {
        var banner = document.getElementById("syncFeedbackBanner");
        if (banner) {
          banner.hidden = false;
          banner.className = "status-banner mods-status-banner is-error";
          banner.textContent = "Could not load GitHub sources: " + err.message;
        }
      });
  }

  function renderSources() {
    var countEl = document.getElementById("modsSourcesCount");
    var enabledCount = state.sources.filter(function (s) { return s.enabled; }).length;
    if (countEl) countEl.textContent = String(enabledCount);

    var schedLine = document.getElementById("syncScheduleSummary");
    if (schedLine) {
      if (state.staticMode) {
        schedLine.textContent = enabledCount + " default source" + (enabledCount === 1 ? "" : "s") + " · Static Pages preview (run node server.js to sync or edit sources)";
      } else if (state.scheduler) {
        var hrs = Math.round((state.scheduler.intervalMs || 21600000) / 3600000);
        var parts = [
          enabledCount + " enabled source" + (enabledCount === 1 ? "" : "s"),
          "Schedule: every " + hrs + "h"
        ];
        if (state.scheduler.nextSyncAt) {
          parts.push("Next run: " + new Date(state.scheduler.nextSyncAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
        }
        schedLine.textContent = parts.join(" · ");
      }
    }

    var list = document.getElementById("sourcesList");
    if (list) {
      list.replaceChildren();
      state.sources.forEach(function (src) {
        var row = el("div", "mods-source-row");
        var info = el("div", "mods-source-info");
        var loc = src.kind === "github-gist"
          ? ("gist:" + src.gistId)
          : (src.owner + "/" + src.repo + (src.branch ? "@" + src.branch : "") + (src.pathPrefix ? " / " + src.pathPrefix : ""));
        info.appendChild(el("div", "mods-source-title", src.label));
        var meta = [
          src.kind === "bar-widgets" ? "manifest.json + GetInfo()" : "widget:GetInfo() static parser",
          loc,
          src.modsCount + " indexed"
        ];
        if (src.lastSyncedAt) meta.push("Synced " + formatShortDate(src.lastSyncedAt));
        info.appendChild(el("div", "mods-source-meta", meta.join(" · ")));
        if (src.lastError) {
          info.appendChild(el("div", "mods-source-error", "Last error: " + src.lastError));
        }

        var controls = el("div", "mods-source-controls");
        var toggleLabel = el("label", "switch-control");
        var toggleInput = document.createElement("input");
        toggleInput.type = "checkbox";
        toggleInput.checked = src.enabled;
        toggleInput.disabled = state.staticMode;
        toggleInput.setAttribute("aria-label", "Enable " + src.label);
        toggleInput.onchange = function () {
          var nextEnabled = toggleInput.checked;
          toggleInput.disabled = true;
          fetch("api/mods/sources/" + encodeURIComponent(src.id), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled: nextEnabled })
          })
            .then(function (res) {
              return res.json()
                .catch(function () { return { ok: false, error: "HTTP " + res.status }; })
                .then(function (payload) {
                  if (!res.ok || !payload || !payload.ok) {
                    throw new Error((payload && payload.error) || ("HTTP " + res.status));
                  }
                  return payload;
                });
            })
            .then(function () {
              loadSources();
              loadMods();
            })
            .catch(function (err) {
              toggleInput.checked = !nextEnabled;
              toggleInput.disabled = false;
              showToast("Could not update source: " + err.message);
            });
        };
        toggleLabel.appendChild(toggleInput);
        toggleLabel.appendChild(el("span", "switch-track"));
        toggleLabel.appendChild(el("span", "switch-label", src.enabled ? "Enabled" : "Paused"));
        controls.appendChild(toggleLabel);

        if (!src.isDefaultOfficial) {
          var removeBtn = el("button", "danger-ghost", "Remove");
          removeBtn.type = "button";
          removeBtn.disabled = state.staticMode;
          removeBtn.setAttribute("aria-label", "Remove " + src.label);
          removeBtn.onclick = function () {
            removeBtn.disabled = true;
            fetch("api/mods/sources/" + encodeURIComponent(src.id), { method: "DELETE" })
              .then(function (res) {
                return res.json()
                  .catch(function () { return { ok: false, error: "HTTP " + res.status }; })
                  .then(function (payload) {
                    if (!res.ok || !payload || !payload.ok) {
                      throw new Error((payload && payload.error) || ("HTTP " + res.status));
                    }
                    return payload;
                  });
              })
              .then(function () {
                showToast("Removed source " + src.label + ".");
                loadSources();
                loadMods();
              })
              .catch(function (err) {
                removeBtn.disabled = false;
                showToast("Could not remove source: " + err.message);
              });
          };
          controls.appendChild(removeBtn);
        }

        row.appendChild(info);
        row.appendChild(controls);
        list.appendChild(row);
      });
    }

    var runsHost = document.getElementById("syncRunsList");
    if (runsHost) {
      runsHost.replaceChildren();
      if (state.staticMode) {
        runsHost.appendChild(el("p", "mods-empty-note", "GitHub sync runs are available when running locally via node server.js."));
      } else if (!state.runs.length) {
        runsHost.appendChild(el("p", "mods-empty-note", "No sync runs recorded yet. Click Sync Now to index GitHub sources immediately."));
      } else {
        state.runs.forEach(function (run) {
          var item = el("div", "mods-run-row");
          var statusText = run.status === "ok" ? "Completed" : run.status === "partial" ? "Partial" : "Failed";
          item.appendChild(el("div", "mods-run-head", statusText + " · " + run.modsIndexed + " indexed from " + run.sourcesChecked + " source" + (run.sourcesChecked === 1 ? "" : "s")));
          item.appendChild(el("div", "mods-run-meta", formatShortDate(run.finishedAt) + " · " + new Date(run.finishedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
          if (run.errors && run.errors.length) {
            item.appendChild(el("div", "mods-source-error", run.errors.join(" | ")));
          }
          runsHost.appendChild(item);
        });
      }
    }
  }

  function triggerGitHubSync() {
    if (state.staticMode) {
      showToast("Live GitHub sync requires running locally with node server.js.");
      return;
    }
    if (state.syncing) return;
    state.syncing = true;
    var heroBtn = document.getElementById("syncNowHeroBtn");
    var panelBtn = document.getElementById("syncNowPanelBtn");
    var banner = document.getElementById("syncFeedbackBanner");
    if (heroBtn) { heroBtn.disabled = true; heroBtn.textContent = "Syncing..."; }
    if (panelBtn) { panelBtn.disabled = true; panelBtn.textContent = "Syncing..."; }
    if (banner) {
      banner.hidden = false;
      banner.className = "status-banner mods-status-banner is-loading";
      banner.textContent = "Syncing BAR-Widgets and community GitHub repos...";
    }

    fetch("api/mods/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    })
      .then(function (res) {
        return res.json()
          .catch(function () { return null; })
          .then(function (data) {
            if (!res.ok || !data) {
              throw new Error((data && data.error) || ("HTTP " + res.status));
            }
            return data;
          });
      })
      .then(function (data) {
        state.syncing = false;
        if (heroBtn) { heroBtn.disabled = false; heroBtn.textContent = "Sync GitHub"; }
        if (panelBtn) { panelBtn.disabled = false; panelBtn.textContent = "Sync Now"; }
        var sum = data.summary || {};
        var msg = "Synced " + (sum.modsIndexed || 0) + " mods across " + (sum.sourcesChecked || 0) + " sources.";
        if (sum.errors && sum.errors.length) msg += " (" + sum.errors.length + " source warning" + (sum.errors.length === 1 ? "" : "s") + ")";
        if (banner) {
          banner.hidden = false;
          banner.className = "status-banner mods-status-banner " + (sum.status === "error" ? "is-error" : "is-ready");
          banner.textContent = msg;
        }
        showToast(msg);
        loadMods();
        loadSources();
      })
      .catch(function (err) {
        state.syncing = false;
        if (heroBtn) { heroBtn.disabled = false; heroBtn.textContent = "Sync GitHub"; }
        if (panelBtn) { panelBtn.disabled = false; panelBtn.textContent = "Sync Now"; }
        if (banner) {
          banner.hidden = false;
          banner.className = "status-banner mods-status-banner is-error";
          banner.textContent = "Sync request failed: " + err.message;
        }
        showToast("Sync request failed: " + err.message);
      });
  }

  function handleAddSource(event) {
    event.preventDefault();
    var errEl = document.getElementById("addSourceError");
    errEl.hidden = true;

    if (state.staticMode) {
      errEl.hidden = false;
      errEl.textContent = "Adding GitHub sources requires running locally with node server.js.";
      return;
    }

    var spec = document.getElementById("sourceSpecInput").value.trim();
    var branch = document.getElementById("sourceBranchInput").value.trim();
    var label = document.getElementById("sourceLabelInput").value.trim();

    var localCheck = modsPure.validateGitHubSourceInput({ url: spec, branch: branch, label: label });
    if (!localCheck.ok) {
      errEl.hidden = false;
      errEl.textContent = localCheck.error;
      return;
    }

    fetch("api/mods/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: spec, branch: branch, label: label })
    })
      .then(function (res) {
        return res.json()
          .catch(function () { return { ok: false, error: "HTTP " + res.status }; })
          .then(function (data) { return { ok: res.ok, status: res.status, data: data }; });
      })
      .then(function (result) {
        if (!result.ok || !result.data || !result.data.ok) {
          errEl.hidden = false;
          errEl.textContent = (result.data && result.data.error) || ("Could not add GitHub source (HTTP " + result.status + ").");
          return;
        }
        document.getElementById("addSourceForm").reset();
        showToast("Added " + result.data.source.label + " to sync sources.");
        loadSources();
      })
      .catch(function (err) {
        errEl.hidden = false;
        errEl.textContent = "Request failed: " + err.message;
      });
  }

  /* ---------- Wire event listeners ---------- */
  function init() {
    document.querySelectorAll("[data-mods-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setActiveTab(btn.getAttribute("data-mods-tab"));
      });
    });

    document.getElementById("openSubmitTabBtn").addEventListener("click", function () {
      setActiveTab("submit");
      document.getElementById("bsetCommandInput").focus();
    });
    document.getElementById("syncNowHeroBtn").addEventListener("click", triggerGitHubSync);
    document.getElementById("syncNowPanelBtn").addEventListener("click", triggerGitHubSync);

    var searchTimer = null;
    var searchInput = document.getElementById("modsSearchInput");
    searchInput.addEventListener("input", function () {
      state.query = searchInput.value;
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(loadMods, 140);
    });
    document.getElementById("modsSearchClear").addEventListener("click", function () {
      searchInput.value = "";
      state.query = "";
      loadMods();
    });
    document.getElementById("modsSourceFilter").addEventListener("change", function (e) {
      state.sourceType = e.target.value;
      loadMods();
    });
    document.getElementById("modsSortSelect").addEventListener("change", function (e) {
      state.sort = e.target.value;
      loadMods();
    });
    document.getElementById("modsViewGrouped").addEventListener("click", function () {
      state.viewMode = "grouped";
      if (state.category !== "All" || state.query.trim()) {
        state.category = "All";
        state.query = "";
        searchInput.value = "";
        loadMods();
      } else {
        renderModsGrid();
      }
    });
    document.getElementById("modsViewGrid").addEventListener("click", function () {
      state.viewMode = "grid";
      renderModsGrid();
    });
    document.getElementById("modsResetFiltersBtn").addEventListener("click", function () {
      state.query = "";
      state.category = "All";
      state.sourceType = "all";
      searchInput.value = "";
      document.getElementById("modsSourceFilter").value = "all";
      loadMods();
    });

    // Modal controls
    var dialog = document.getElementById("modDetailDialog");
    function closeModDetail() {
      detailRequestSeq++;
      if (typeof dialog.close === "function") {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
    }
    document.getElementById("modDialogClose").addEventListener("click", closeModDetail);
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) closeModDetail();
    });
    dialog.addEventListener("cancel", function () {
      detailRequestSeq++;
    });
    document.getElementById("modDialogCopyBset").addEventListener("click", function () {
      if (state.activeModalMod && state.activeModalMod.bsetCommand) {
        copyText(state.activeModalMod.bsetCommand, "Copied !bset command.");
      }
    });
    document.getElementById("modDialogCopyLua").addEventListener("click", function () {
      if (state.activeModalMod && state.activeModalMod.luaSource) {
        copyText(state.activeModalMod.luaSource, "Copied Lua source.");
      }
    });

    // Submit & preview !bset controls
    var bsetInput = document.getElementById("bsetCommandInput");
    bsetInput.addEventListener("input", updateBsetPreview);
    document.getElementById("bsetValidateBtn").addEventListener("click", function () {
      var r = updateBsetPreview();
      if (r && r.valid) showToast("Decoded and validated successfully.");
    });
    document.getElementById("bsetSubmitForm").addEventListener("submit", handleBsetSubmit);

    document.getElementById("loadSampleUnitsBtn").addEventListener("click", function () {
      var lua = "{ armpw = { metalcost = 35, speed = 72 }, corak = { metalcost = 38, speed = 70 } }";
      var cmd = pure.buildCommand("tweakunits", 0, pure.luaMinify(lua), true).cmd;
      bsetInput.value = cmd;
      if (!document.getElementById("bsetTitleInput").value.trim()) {
        document.getElementById("bsetTitleInput").value = "Swift T1 Raid Bots";
      }
      if (!document.getElementById("bsetDescInput").value.trim()) {
        document.getElementById("bsetDescInput").value = "Lowers Pawn and Grunt metal cost and boosts movement speed for aggressive T1 openings.";
      }
      updateBsetPreview();
    });

    document.getElementById("loadSampleDefsBtn").addEventListener("click", function () {
      var lua = "for name, ud in pairs(UnitDefs) do if ud.extractsmetal and ud.extractsmetal > 0 then ud.extractsmetal = ud.extractsmetal * 1.5 end end";
      var cmd = pure.buildCommand("tweakdefs", 0, pure.luaMinify(lua), true).cmd;
      bsetInput.value = cmd;
      if (!document.getElementById("bsetTitleInput").value.trim()) {
        document.getElementById("bsetTitleInput").value = "1.5x Metal Extractor Output";
      }
      if (!document.getElementById("bsetDescInput").value.trim()) {
        document.getElementById("bsetDescInput").value = "Increases all metal extractor yields by 50% via UnitDefs.";
      }
      updateBsetPreview();
    });

    // Sources form
    document.getElementById("addSourceForm").addEventListener("submit", handleAddSource);

    // Initial load
    loadMods();
    loadSources();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
