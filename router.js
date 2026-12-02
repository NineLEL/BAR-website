"use strict";

/* Client-side smooth router for BAR Tweak Packer.
 * Keeps the sticky topbar, fonts, stylesheets, and live page DOM cached across
 * route switches so changing pages never reloads the whole document.
 */
(function (root) {
  var KNOWN_PAGES = {
    "index.html": true,
    "mods.html": true,
    "guide.html": true,
    "guide-library.html": true,
    "guide-writing.html": true,
    "guide-troubleshooting.html": true
  };

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (root.BARRouter) return;

  function computeBaseDir(pathname) {
    var path = String(pathname || "/");
    if (/\/mods\/?$/.test(path)) {
      return path.replace(/mods\/?$/, "");
    }
    var idx = path.lastIndexOf("/");
    return idx >= 0 ? path.slice(0, idx + 1) : "/";
  }

  var baseDir = computeBaseDir(window.location.pathname);

  function normalizeRouteKey(urlInput) {
    var url;
    try {
      url = urlInput instanceof URL ? urlInput : new URL(String(urlInput), window.location.href);
    } catch (err) {
      return null;
    }
    if (url.origin !== window.location.origin) return null;

    var pathname = url.pathname || "/";
    if (pathname.indexOf(baseDir) !== 0) return null;

    var rel = pathname.slice(baseDir.length).replace(/^\/+/, "");
    if (!rel || rel === "/") return "index.html";
    if (rel === "mods" || rel === "mods/") return "mods.html";
    if (rel.indexOf("/") !== -1) return null;
    return Object.prototype.hasOwnProperty.call(KNOWN_PAGES, rel) ? rel : null;
  }

  function scriptFilename(srcAttr) {
    if (!srcAttr) return null;
    try {
      var u = new URL(srcAttr, window.location.href);
      if (u.origin !== window.location.origin) return null;
      var parts = u.pathname.split("/");
      var name = parts[parts.length - 1];
      return name && name.endsWith(".js") ? name : null;
    } catch (err) {
      return null;
    }
  }

  function getMetaDescription(doc) {
    var meta = doc.querySelector('meta[name="description"]');
    return meta ? meta.getAttribute("content") : null;
  }

  function setMetaDescription(content) {
    if (content === null || content === undefined) return;
    var meta = document.querySelector('meta[name="description"]');
    if (!meta && document.head) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "description");
      document.head.appendChild(meta);
    }
    if (meta) meta.setAttribute("content", content);
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  var loadedScripts = new Set();
  var pendingScripts = new Map();
  document.querySelectorAll("script[src]").forEach(function (scriptEl) {
    var name = scriptFilename(scriptEl.getAttribute("src") || scriptEl.src);
    if (name) loadedScripts.add(name);
  });
  loadedScripts.add("router.js");

  var pageCache = new Map();
  var prefetchCache = new Map();
  var currentRoute = normalizeRouteKey(window.location.href) || "index.html";
  var navSeq = 0;

  var initialMain = document.getElementById("main-content");
  var initialLimits = document.querySelector(".topbar-inner .limits");
  if (initialMain) {
    pageCache.set(currentRoute, {
      route: currentRoute,
      title: document.title,
      description: getMetaDescription(document),
      main: initialMain,
      limits: initialLimits,
      scripts: [],
      scriptsLoaded: true
    });
  }

  /* Subtle topbar progress hairline for slower first-time page fetches */
  var progressEl = null;
  var progressDelayTimer = null;
  var progressDoneTimer = null;

  function ensureProgressBar() {
    if (progressEl && progressEl.parentNode) return progressEl;
    var topbar = document.querySelector(".topbar");
    if (!topbar) return null;
    progressEl = document.createElement("div");
    progressEl.className = "topbar-progress";
    progressEl.setAttribute("aria-hidden", "true");
    topbar.appendChild(progressEl);
    return progressEl;
  }

  function startProgress() {
    clearTimeout(progressDelayTimer);
    clearTimeout(progressDoneTimer);
    var bar = ensureProgressBar();
    if (!bar) return;
    progressDelayTimer = setTimeout(function () {
      bar.classList.remove("is-finishing");
      bar.classList.add("is-loading");
    }, 120);
  }

  function finishProgress() {
    clearTimeout(progressDelayTimer);
    clearTimeout(progressDoneTimer);
    if (!progressEl) return;
    if (!progressEl.classList.contains("is-loading")) return;
    progressEl.classList.remove("is-loading");
    progressEl.classList.add("is-finishing");
    progressDoneTimer = setTimeout(function () {
      if (progressEl) progressEl.classList.remove("is-finishing");
    }, 200);
  }

  function ensureToastElement() {
    if (document.getElementById("toast")) return;
    var el = document.createElement("div");
    el.id = "toast";
    el.className = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-atomic", "true");
    el.hidden = true;
    document.body.appendChild(el);
  }

  function updateNavActive(route) {
    document.querySelectorAll(".site-nav-link").forEach(function (link) {
      var href = link.getAttribute("href");
      var linkRoute = normalizeRouteKey(href);
      var isActive = linkRoute === route;
      link.classList.toggle("active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function fetchPageHtml(route, href) {
    if (prefetchCache.has(route)) return prefetchCache.get(route);
    var fetchUrl = href || (baseDir + route);
    var promise = fetch(fetchUrl, { credentials: "same-origin" }).then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    }).catch(function (err) {
      prefetchCache.delete(route);
      throw err;
    });
    prefetchCache.set(route, promise);
    return promise;
  }

  function parsePageEntry(route, html) {
    var parser = new DOMParser();
    var parsedDoc = parser.parseFromString(html, "text/html");
    var parsedMain = parsedDoc.getElementById("main-content");
    if (!parsedMain) throw new Error("Missing #main-content in " + route);

    var mainNode = typeof document.adoptNode === "function"
      ? document.adoptNode(parsedMain)
      : parsedMain;

    var parsedLimits = parsedDoc.querySelector(".topbar-inner .limits");
    var limitsNode = parsedLimits
      ? (typeof document.adoptNode === "function" ? document.adoptNode(parsedLimits) : parsedLimits)
      : null;

    var scripts = [];
    parsedDoc.querySelectorAll("script[src]").forEach(function (s) {
      var name = scriptFilename(s.getAttribute("src"));
      if (name && name !== "router.js") scripts.push(name);
    });

    return {
      route: route,
      title: parsedDoc.title || document.title,
      description: getMetaDescription(parsedDoc),
      main: mainNode,
      limits: limitsNode,
      scripts: scripts,
      scriptsLoaded: scripts.length === 0
    };
  }

  function loadScriptOnce(filename) {
    if (loadedScripts.has(filename)) return Promise.resolve();
    if (pendingScripts.has(filename)) return pendingScripts.get(filename);
    var promise = new Promise(function (resolve, reject) {
      var el = document.createElement("script");
      el.src = baseDir + filename;
      el.async = false;
      el.onload = function () {
        loadedScripts.add(filename);
        pendingScripts.delete(filename);
        resolve();
      };
      el.onerror = function () {
        pendingScripts.delete(filename);
        reject(new Error("Failed to load script: " + filename));
      };
      document.body.appendChild(el);
    });
    pendingScripts.set(filename, promise);
    return promise;
  }

  function loadEntryScripts(entry) {
    if (!entry || entry.scriptsLoaded || !entry.scripts || !entry.scripts.length) {
      return Promise.resolve();
    }
    entry.scriptsLoaded = true;
    var aborted = false;
    var chain = Promise.resolve();
    entry.scripts.forEach(function (filename) {
      chain = chain.then(function () {
        if (currentRoute !== entry.route) {
          aborted = true;
          return;
        }
        return loadScriptOnce(filename);
      });
    });
    return chain.then(function () {
      if (aborted) entry.scriptsLoaded = false;
    }).catch(function (err) {
      entry.scriptsLoaded = false;
      throw err;
    });
  }

  function closeOpenDialogs(container) {
    if (!container || typeof container.querySelectorAll !== "function") return;
    container.querySelectorAll("dialog[open]").forEach(function (dlg) {
      if (typeof dlg.close === "function") {
        try { dlg.close(); } catch (err) {}
      } else {
        dlg.removeAttribute("open");
      }
    });
  }

  function saveCurrentHistoryScroll() {
    if (!window.history || typeof window.history.replaceState !== "function") return;
    try {
      var prev = (window.history.state && typeof window.history.state === "object")
        ? Object.assign({}, window.history.state)
        : {};
      prev.barRoute = currentRoute;
      prev.scrollY = window.scrollY || 0;
      window.history.replaceState(prev, "", window.location.href);
    } catch (err) {}
  }

  function applyScroll(targetUrl, options) {
    if (targetUrl.hash) {
      var id = targetUrl.hash.slice(1);
      var targetEl = id ? document.getElementById(id) : null;
      if (targetEl && typeof targetEl.scrollIntoView === "function") {
        targetEl.scrollIntoView({ behavior: "instant" });
        return;
      }
    }
    var y = (options && options.restoreScroll && typeof options.scrollY === "number")
      ? options.scrollY
      : 0;
    if (typeof window.scrollTo === "function") {
      try {
        window.scrollTo({ top: y, left: 0, behavior: "instant" });
      } catch (err) {
        window.scrollTo(0, y);
      }
    }
  }

  function triggerFallbackAnimation(mainEl) {
    if (!mainEl || !mainEl.classList || prefersReducedMotion()) return;
    mainEl.classList.remove("page-enter");
    void mainEl.offsetWidth;
    mainEl.classList.add("page-enter");
    if (typeof mainEl.addEventListener === "function") {
      mainEl.addEventListener("animationend", function onEnd() {
        mainEl.classList.remove("page-enter");
        mainEl.removeEventListener("animationend", onEnd);
      });
    }
  }

  function commitSwap(entry, targetUrl, options, seq) {
    var oldMain = document.getElementById("main-content");
    if (!oldMain || !entry || !entry.main) return Promise.resolve(false);

    if (entry.route === "index.html" || entry.route === "mods.html") {
      ensureToastElement();
    }

    var performSwap = function () {
      if (seq !== undefined && seq !== navSeq) return false;
      var currentMain = document.getElementById("main-content");
      if (!currentMain) return false;

      closeOpenDialogs(currentMain);

      if (typeof currentMain.replaceWith === "function") {
        currentMain.replaceWith(entry.main);
      } else if (currentMain.parentNode) {
        currentMain.parentNode.replaceChild(entry.main, currentMain);
      }

      var topbarInner = document.querySelector(".topbar-inner");
      if (topbarInner) {
        var existingLimits = topbarInner.querySelector(".limits");
        if (existingLimits && existingLimits !== entry.limits) {
          topbarInner.removeChild(existingLimits);
        }
        if (entry.limits && entry.limits.parentNode !== topbarInner) {
          topbarInner.appendChild(entry.limits);
        }
      }

      updateNavActive(entry.route);
      document.title = entry.title;
      setMetaDescription(entry.description);
      currentRoute = entry.route;

      if (options && options.push && window.history && typeof window.history.pushState === "function") {
        window.history.pushState({ barRoute: entry.route, scrollY: 0 }, "", targetUrl.href);
      }

      applyScroll(targetUrl, options);
      return true;
    };

    if (typeof document.startViewTransition === "function" && !prefersReducedMotion()) {
      return new Promise(function (resolve) {
        var settled = false;
        var finish = function (swapped) {
          if (settled) return;
          settled = true;
          resolve(swapped);
        };
        try {
          var transition = document.startViewTransition(function () {
            finish(performSwap());
          });
          if (transition && transition.updateCallbackDone && typeof transition.updateCallbackDone.catch === "function") {
            transition.updateCallbackDone.catch(function () {
              if (!settled) {
                var swapped = performSwap();
                if (swapped) triggerFallbackAnimation(entry.main);
                finish(swapped);
              }
            });
          }
        } catch (err) {
          var swapped = performSwap();
          if (swapped) triggerFallbackAnimation(entry.main);
          finish(swapped);
        }
      });
    }

    var swapped = performSwap();
    if (swapped) triggerFallbackAnimation(entry.main);
    return Promise.resolve(swapped);
  }

  function navigateTo(urlInput, options) {
    options = options || {};
    var targetUrl;
    try {
      targetUrl = urlInput instanceof URL ? urlInput : new URL(String(urlInput), window.location.href);
    } catch (err) {
      return Promise.resolve(false);
    }

    var targetRoute = normalizeRouteKey(targetUrl);
    if (!targetRoute) return Promise.resolve(false);

    if (targetRoute === currentRoute && !options.force) {
      if (targetUrl.hash || options.restoreScroll) {
        applyScroll(targetUrl, options);
      } else if (options.push && typeof window.scrollTo === "function") {
        try {
          window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
        } catch (err) {
          window.scrollTo(0, 0);
        }
      }
      return Promise.resolve(true);
    }

    var seq = ++navSeq;
    saveCurrentHistoryScroll();

    var cached = pageCache.get(targetRoute);
    if (cached) {
      return commitSwap(cached, targetUrl, options, seq).then(function (swapped) {
        if (!swapped || seq !== navSeq) return false;
        return loadEntryScripts(cached).then(function () { return true; });
      });
    }

    startProgress();
    return fetchPageHtml(targetRoute, targetUrl.href)
      .then(function (html) {
        if (seq !== navSeq) return false;
        var entry = parsePageEntry(targetRoute, html);
        pageCache.set(targetRoute, entry);
        finishProgress();
        return commitSwap(entry, targetUrl, options, seq).then(function (swapped) {
          if (!swapped || seq !== navSeq) return false;
          return loadEntryScripts(entry).then(function () { return true; });
        });
      })
      .catch(function () {
        finishProgress();
        if (seq !== navSeq) return false;
        window.location.href = targetUrl.href;
        return false;
      });
  }

  function prefetchRoute(urlInput) {
    if (window.location.protocol === "file:") return;
    var targetRoute = normalizeRouteKey(urlInput);
    if (!targetRoute || targetRoute === currentRoute) return;
    if (pageCache.has(targetRoute) || prefetchCache.has(targetRoute)) return;
    var targetUrl = new URL(String(urlInput), window.location.href);
    fetchPageHtml(targetRoute, targetUrl.href).catch(function () {});
  }

  function findLinkTarget(target) {
    if (!target || typeof target.closest !== "function") return null;
    return target.closest("a[href]");
  }

  function shouldInterceptLink(anchor, event) {
    if (!anchor) return false;
    if (window.location.protocol === "file:") return false;
    if (event) {
      if (event.defaultPrevented) return false;
      if (event.button !== 0) return false;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    }
    if (anchor.hasAttribute("download")) return false;
    var targetAttr = anchor.getAttribute("target");
    if (targetAttr && targetAttr !== "_self") return false;
    var href = anchor.getAttribute("href");
    if (!href || href.charAt(0) === "#") return false;
    return normalizeRouteKey(href) !== null;
  }

  document.addEventListener("click", function (event) {
    var anchor = findLinkTarget(event.target);
    if (!shouldInterceptLink(anchor, event)) return;
    var targetUrl = new URL(anchor.getAttribute("href"), window.location.href);
    var targetRoute = normalizeRouteKey(targetUrl);
    if (targetRoute === currentRoute && targetUrl.hash) return;
    event.preventDefault();
    navigateTo(targetUrl, { push: true });
  });

  function onPrefetchIntent(event) {
    var anchor = findLinkTarget(event.target);
    if (!shouldInterceptLink(anchor, null)) return;
    prefetchRoute(anchor.getAttribute("href"));
  }

  document.addEventListener("mouseover", onPrefetchIntent, { passive: true });
  document.addEventListener("focusin", onPrefetchIntent, { passive: true });

  window.addEventListener("popstate", function (event) {
    var targetUrl = new URL(window.location.href);
    var targetRoute = normalizeRouteKey(targetUrl);
    if (!targetRoute) return;
    var savedY = event && event.state && typeof event.state.scrollY === "number"
      ? event.state.scrollY
      : 0;
    navigateTo(targetUrl, { push: false, restoreScroll: true, scrollY: savedY });
  });

  saveCurrentHistoryScroll();

  root.BARRouter = {
    navigate: navigateTo,
    prefetch: prefetchRoute,
    normalizeRouteKey: normalizeRouteKey,
    getCurrentRoute: function () { return currentRoute; },
    getCachedRoutes: function () { return Array.from(pageCache.keys()); }
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
