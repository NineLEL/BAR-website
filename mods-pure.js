"use strict";

/* Pure BAR Mod Browser logic shared by Node.js server/tests and browser /mods UI.
 * Classic-script + CommonJS UMD module (zero bundler, zero external dependencies).
 *
 * Security guarantees:
 *  - parseWidgetGetInfo() NEVER executes Lua; it uses a pure lexical token scanner.
 *  - validateGitHubSourceInput() enforces a strict GitHub/Gist host & identifier allowlist.
 *  - sanitizeExternalUrl() blocks javascript:, data:, and non-HTTP(S) schemes.
 */
(function (root, createApi) {
  var pure = (typeof module === "object" && module.exports)
    ? require("./app-pure")
    : (root && root.BARAppPure);
  var api = createApi(pure);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BARModsPure = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (BARAppPure) {
  var MOD_CATEGORIES = [
    "Map & Tactical",
    "Economy & Stats",
    "Commands & Build",
    "Unit Control",
    "Visual & Camera",
    "UI & HUD",
    "Game Tweaks"
  ];

  var CATEGORY_DESCRIPTIONS = {
    "Map & Tactical": "Radar coverage, range circles, tactical pings, compasses, and battlefield overlays.",
    "Economy & Stats": "Energy converters, metal trackers, build cost/ETA meters, charts, and leaderboards.",
    "Commands & Build": "Blueprints, pipette tools, factory queues, formations, snapping, and build orders.",
    "Unit Control": "Selection cycling, unit state presets, reclaimers, builders, and micro helpers.",
    "Visual & Camera": "FPS boosts, adaptive graphics, FSR/CAS sharpening, camera controls, and healthbars.",
    "UI & HUD": "Chat filters, battle logs, coach hints, widget presets, and interface utilities.",
    "Game Tweaks": "Validated lobby-ready !bset tweakunits and tweakdefs balance presets."
  };

  var CATEGORY_COVER_URLS = {
    "Map & Tactical": "src/assets/images/mod_cover_tactical_1796091304917.jpg",
    "Economy & Stats": "src/assets/images/mod_cover_ui_1796091303397.jpg",
    "Commands & Build": "src/assets/images/mod_cover_commands_1796091306019.jpg",
    "Unit Control": "src/assets/images/mod_cover_units_1796091306483.jpg",
    "Visual & Camera": "src/assets/images/mod_cover_visual_1796091307034.jpg",
    "UI & HUD": "src/assets/images/mod_cover_ui_1796091303397.jpg",
    "Game Tweaks": "src/assets/images/mod_cover_tweaks_1796091310907.jpg"
  };

  var LEGACY_CATEGORY_MAP = {
    "Commands": "Commands & Build",
    "Utility": "UI & HUD"
  };

  var LONG_OPEN_RE = /\[(=*)\[/y;
  var NUMBER_RE = /(?:0[xX][0-9A-Fa-f]+(?:\.(?!\.)[0-9A-Fa-f]*)?(?:[pP][+-]?[0-9]+)?|[0-9]+(?:\.(?!\.)[0-9]*)?(?:[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)/y;

  /* ---------- Safe Lua tokenizer for static widget:GetInfo() inspection ---------- */
  function tokenizeLuaForGetInfo(src) {
    src = String(src == null ? "" : src);
    var tokens = [];
    var i = 0;
    var n = src.length;
    var line = 1;
    var column = 1;
    var previousCR = false;
    var operators = ["...", "..", "==", "~=", "<=", ">=", "//", "<<", ">>", "::", "+", "-", "*", "/", "%", "^", "#", "&", "~", "|", "<", ">", "=", "(", ")", "{", "}", "[", "]", ";", ":", ",", "."];

    function advanceTo(end) {
      while (i < end) {
        var c = src[i];
        if (c === "\r") { line++; column = 1; previousCR = true; }
        else if (c === "\n") { if (!previousCR) line++; column = 1; previousCR = false; }
        else { column++; previousCR = false; }
        i++;
      }
    }

    function longOpen(at) {
      LONG_OPEN_RE.lastIndex = at;
      var m = LONG_OPEN_RE.exec(src);
      return m ? { open: m[0], close: "]" + m[1] + "]" } : null;
    }

    function scanLong(at, bracket) {
      var end = src.indexOf(bracket.close, at + bracket.open.length);
      if (end < 0) return n;
      return end + bracket.close.length;
    }

    function scanQuoted(at) {
      var quote = src[at];
      var j = at + 1;
      while (j < n) {
        var c = src[j];
        if (c === "\\") {
          if (j + 1 >= n) return n;
          if (src[j + 1] === "\r" && src[j + 2] === "\n") j += 3;
          else j += 2;
          continue;
        }
        if (c === quote) return j + 1;
        if (c === "\n" || c === "\r") return j;
        j++;
      }
      return n;
    }

    while (i < n) {
      var c = src[i];
      if (/\s/.test(c)) { advanceTo(i + 1); continue; }

      var start = i, startLine = line, startColumn = column;
      if (c === "-" && src[i + 1] === "-") {
        var comment = longOpen(i + 2);
        if (comment) {
          advanceTo(scanLong(i + 2, comment));
        } else {
          var lineEnd = i + 2;
          while (lineEnd < n && src[lineEnd] !== "\n" && src[lineEnd] !== "\r") lineEnd++;
          advanceTo(lineEnd);
        }
        continue;
      }

      if (c === "'" || c === '"') {
        var quoteEnd = scanQuoted(i);
        tokens.push({ kind: "string", text: src.slice(i, quoteEnd), line: startLine, column: startColumn });
        advanceTo(quoteEnd);
        continue;
      }

      var bracket = c === "[" ? longOpen(i) : null;
      if (bracket) {
        var longEnd = scanLong(i, bracket);
        tokens.push({ kind: "longstring", text: src.slice(i, longEnd), line: startLine, column: startColumn });
        advanceTo(longEnd);
        continue;
      }

      if (/[A-Za-z_]/.test(c)) {
        var idEnd = i + 1;
        while (idEnd < n && /[A-Za-z0-9_]/.test(src[idEnd])) idEnd++;
        tokens.push({ kind: "word", text: src.slice(i, idEnd), line: startLine, column: startColumn });
        advanceTo(idEnd);
        continue;
      }

      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
        NUMBER_RE.lastIndex = i;
        var numMatch = NUMBER_RE.exec(src);
        if (numMatch) {
          var numEnd = i + numMatch[0].length;
          tokens.push({ kind: "number", text: numMatch[0], line: startLine, column: startColumn });
          advanceTo(numEnd);
          continue;
        }
      }

      var op = null;
      for (var oi = 0; oi < operators.length; oi++) {
        if (src.startsWith(operators[oi], i)) { op = operators[oi]; break; }
      }
      var sym = op || c;
      tokens.push({ kind: "symbol", text: sym, line: startLine, column: startColumn });
      advanceTo(i + sym.length);
    }
    return tokens;
  }

  function decodeLuaStringLiteral(token) {
    if (!token) return null;
    if (token.kind === "longstring") {
      var m = token.text.match(/^\[(=*)\[([\s\S]*)\]\1\]$/);
      if (!m) return null;
      var body = m[2];
      // Lua strips a single leading newline immediately after opening long bracket
      if (body.startsWith("\r\n")) body = body.slice(2);
      else if (body.startsWith("\n") || body.startsWith("\r")) body = body.slice(1);
      return body;
    }
    if (token.kind !== "string" || token.text.length < 2) return null;
    var quote = token.text[0];
    if (token.text[token.text.length - 1] !== quote) return null;
    var raw = token.text.slice(1, -1);
    var out = "";
    for (var i = 0; i < raw.length; i++) {
      var ch = raw[i];
      if (ch !== "\\") { out += ch; continue; }
      i++;
      if (i >= raw.length) break;
      var esc = raw[i];
      if (esc === "n") out += "\n";
      else if (esc === "r") out += "\r";
      else if (esc === "t") out += "\t";
      else if (esc === "\\") out += "\\";
      else if (esc === '"') out += '"';
      else if (esc === "'") out += "'";
      else if (esc === "\r" && raw[i + 1] === "\n") { out += "\n"; i++; }
      else if (esc === "\n") out += "\n";
      else if (esc === "x" && /^[0-9A-Fa-f]{2}/.test(raw.slice(i + 1, i + 3))) {
        out += String.fromCharCode(parseInt(raw.slice(i + 1, i + 3), 16));
        i += 2;
      } else if (/[0-9]/.test(esc)) {
        var digits = esc;
        while (digits.length < 3 && i + 1 < raw.length && /[0-9]/.test(raw[i + 1])) {
          i++;
          digits += raw[i];
        }
        var code = parseInt(digits, 10);
        if (code >= 0 && code <= 255) out += String.fromCharCode(code);
      } else {
        out += esc;
      }
    }
    return out;
  }

  /* Safely parse `function widget:GetInfo() return { ... } end` without executing Lua. */
  function parseWidgetGetInfo(luaSource) {
    var result = { found: false, info: {}, warnings: [] };
    if (typeof luaSource !== "string" || !luaSource.trim()) return result;

    // Limit scan window to first 120KB for safety; GetInfo() is conventionally at top of file.
    var bounded = luaSource.length > 120000 ? luaSource.slice(0, 120000) : luaSource;
    var tokens = tokenizeLuaForGetInfo(bounded);

    var fnBodyStart = -1;
    for (var i = 0; i < tokens.length; i++) {
      // Pattern 1: function widget:GetInfo(...) or function widget.GetInfo(...)
      if (
        tokens[i].kind === "word" && tokens[i].text === "function" &&
        tokens[i + 1] && tokens[i + 1].kind === "word" && tokens[i + 1].text === "widget" &&
        tokens[i + 2] && (tokens[i + 2].text === ":" || tokens[i + 2].text === ".") &&
        tokens[i + 3] && tokens[i + 3].kind === "word" && tokens[i + 3].text === "GetInfo" &&
        tokens[i + 4] && tokens[i + 4].text === "("
      ) {
        var p = i + 5;
        while (p < tokens.length && tokens[p].text !== ")") p++;
        fnBodyStart = p + 1;
        break;
      }
      // Pattern 2: widget.GetInfo = function(...)
      if (
        tokens[i].kind === "word" && tokens[i].text === "widget" &&
        tokens[i + 1] && tokens[i + 1].text === "." &&
        tokens[i + 2] && tokens[i + 2].kind === "word" && tokens[i + 2].text === "GetInfo" &&
        tokens[i + 3] && tokens[i + 3].text === "=" &&
        tokens[i + 4] && tokens[i + 4].kind === "word" && tokens[i + 4].text === "function" &&
        tokens[i + 5] && tokens[i + 5].text === "("
      ) {
        var p2 = i + 6;
        while (p2 < tokens.length && tokens[p2].text !== ")") p2++;
        fnBodyStart = p2 + 1;
        break;
      }
    }

    if (fnBodyStart < 0 || fnBodyStart >= tokens.length) return result;

    // Find `return {` inside the GetInfo function body before matching `end`
    var tableStart = -1;
    var blockDepth = 1;
    for (var j = fnBodyStart; j < tokens.length; j++) {
      var tk = tokens[j];
      if (tk.kind === "word" && (tk.text === "function" || tk.text === "if" || tk.text === "for" || tk.text === "while" || tk.text === "repeat")) {
        blockDepth++;
      } else if (tk.kind === "word" && (tk.text === "end" || tk.text === "until")) {
        blockDepth--;
        if (blockDepth <= 0) break;
      } else if (blockDepth === 1 && tk.kind === "word" && tk.text === "return") {
        if (tokens[j + 1] && tokens[j + 1].text === "{") {
          tableStart = j + 1;
          break;
        }
      }
    }

    if (tableStart < 0) {
      result.warnings.push("Found widget:GetInfo() but could not locate a literal return { ... } table.");
      return result;
    }

    result.found = true;

    // Parse top-level key = value pairs inside the table literal
    var k = tableStart + 1;
    var ALLOWED_KEYS = {
      name: true,
      desc: true,
      description: true,
      author: true,
      date: true,
      license: true,
      version: true,
      layer: true,
      enabled: true,
      handler: true,
      api: true,
      category: true
    };

    function skipValue(idx) {
      var brace = 0, paren = 0, bracket = 0;
      while (idx < tokens.length) {
        var cur = tokens[idx].text;
        if (cur === "{") brace++;
        else if (cur === "}") {
          if (brace === 0 && paren === 0 && bracket === 0) return idx;
          brace--;
        } else if (cur === "(") paren++;
        else if (cur === ")") paren = Math.max(0, paren - 1);
        else if (cur === "[") bracket++;
        else if (cur === "]") bracket = Math.max(0, bracket - 1);
        else if ((cur === "," || cur === ";") && brace === 0 && paren === 0 && bracket === 0) {
          return idx;
        }
        idx++;
      }
      return idx;
    }

    function readLiteralValue(idx) {
      var cur = tokens[idx];
      if (!cur) return { ok: false, next: idx };

      // String literal, possibly concatenated with `..`
      if (cur.kind === "string" || cur.kind === "longstring") {
        var str = decodeLuaStringLiteral(cur);
        if (str === null) return { ok: false, next: skipValue(idx) };
        var next = idx + 1;
        while (tokens[next] && tokens[next].text === "..") {
          var rhs = tokens[next + 1];
          if (rhs && (rhs.kind === "string" || rhs.kind === "longstring")) {
            var rhsStr = decodeLuaStringLiteral(rhs);
            if (rhsStr === null) break;
            str += rhsStr;
            next += 2;
          } else if (rhs && rhs.kind === "number") {
            str += rhs.text;
            next += 2;
          } else {
            return { ok: false, next: skipValue(next) };
          }
        }
        if (tokens[next] && tokens[next].text !== "," && tokens[next].text !== ";" && tokens[next].text !== "}") {
          return { ok: false, next: skipValue(next) };
        }
        return { ok: true, value: str, next: next };
      }

      // Signed or unsigned number literal
      if (cur.text === "-" && tokens[idx + 1] && tokens[idx + 1].kind === "number") {
        var negVal = -Number(tokens[idx + 1].text);
        var nextNeg = idx + 2;
        if (Number.isFinite(negVal) && (!tokens[nextNeg] || tokens[nextNeg].text === "," || tokens[nextNeg].text === ";" || tokens[nextNeg].text === "}")) {
          return { ok: true, value: negVal, next: nextNeg };
        }
        return { ok: false, next: skipValue(idx) };
      }
      if (cur.kind === "number") {
        var numVal = Number(cur.text);
        var nextNum = idx + 1;
        if (Number.isFinite(numVal) && (!tokens[nextNum] || tokens[nextNum].text === "," || tokens[nextNum].text === ";" || tokens[nextNum].text === "}")) {
          return { ok: true, value: numVal, next: nextNum };
        }
        return { ok: false, next: skipValue(idx) };
      }

      // Booleans / nil
      if (cur.kind === "word" && (cur.text === "true" || cur.text === "false" || cur.text === "nil")) {
        var nextBool = idx + 1;
        if (!tokens[nextBool] || tokens[nextBool].text === "," || tokens[nextBool].text === ";" || tokens[nextBool].text === "}") {
          return { ok: true, value: cur.text === "true" ? true : cur.text === "false" ? false : null, next: nextBool };
        }
      }

      return { ok: false, next: skipValue(idx) };
    }

    while (k < tokens.length) {
      var t = tokens[k];
      if (t.text === "}") break;
      if (t.text === "," || t.text === ";") { k++; continue; }

      var keyName = null;
      var eqIndex = -1;
      if (t.kind === "word" && tokens[k + 1] && tokens[k + 1].text === "=") {
        keyName = t.text;
        eqIndex = k + 1;
      } else if (t.text === "[" && tokens[k + 1] && (tokens[k + 1].kind === "string" || tokens[k + 1].kind === "longstring") &&
                 tokens[k + 2] && tokens[k + 2].text === "]" && tokens[k + 3] && tokens[k + 3].text === "=") {
        keyName = decodeLuaStringLiteral(tokens[k + 1]);
        eqIndex = k + 3;
      }

      if (keyName && eqIndex >= 0) {
        var parsedVal = readLiteralValue(eqIndex + 1);
        var normalizedKey = String(keyName).toLowerCase();
        if (parsedVal.ok && ALLOWED_KEYS[normalizedKey]) {
          if (normalizedKey === "description" && !result.info.desc) {
            result.info.desc = parsedVal.value;
          } else {
            result.info[normalizedKey] = parsedVal.value;
          }
        }
        k = parsedVal.next;
      } else {
        k = skipValue(k);
        if (tokens[k] && (tokens[k].text === "," || tokens[k].text === ";")) k++;
      }
    }

    return result;
  }

  /* ---------- Category inference based on BAR widget function, prefixes & tweak metadata ---------- */
  function normalizeCategoryName(cat) {
    var raw = String(cat || "").trim();
    if (!raw) return "";
    if (MOD_CATEGORIES.indexOf(raw) >= 0) return raw;
    if (LEGACY_CATEGORY_MAP[raw]) return LEGACY_CATEGORY_MAP[raw];
    return "";
  }

  function inferModCategory(meta) {
    meta = meta || {};
    var explicit = normalizeCategoryName(meta.category);
    if (explicit) return explicit;

    if (meta.sourceType === "community-tweak" || meta.tweakKind === "tweakunits" || meta.tweakKind === "tweakdefs") {
      return "Game Tweaks";
    }

    var slug = String(meta.slug || meta.id || meta.filename || "").toLowerCase();
    var text = (slug + " " + String(meta.name || "") + " " + String(meta.description || "")).toLowerCase();

    // 1. Visual, graphics, shaders, FPS & camera helpers
    if (/^(?:gfx_|snd_|camera_|cam_)/.test(slug) ||
        /\b(?:camera|fps|adaptive graphics|graphical settings|shader|fsr|fxaa|cas|sharpen|overview|screenshot|screencapture|icon distance|health ?bars?|team colors?|smoothscroll|bloom|particles|zoom)\b/.test(text)) {
      return "Visual & Camera";
    }

    // 2. Economy, resources, build costs & match telemetry
    if (/\b(?:energy|metal|converter|resource panels?|eco(?:nomy)?|stats?|charts?|leaderboard|histogram|eta info|top bar|placement cost|income|time weighted)\b/.test(text)) {
      return "Economy & Stats";
    }

    // 3. Map, minimap, radar, range indicators, pings & tactical overlays
    if (/^map_/.test(slug) ||
        /\b(?:minimap|radar|ping wheel|arrow wheel|compass|stamp|range|juno|wreck|grid draw|point tracker|sensor|damage fields?|pinpointer|idle indicators?|markers?)\b/.test(text)) {
      return "Map & Tactical";
    }

    // 4. Commands, build queues, blueprints, factories & formations
    if (/^cmd_/.test(slug) ||
        /\b(?:blueprint|pipette|factory|queue|formation|single volley|area rebuild|build snap|quota|build pathing|build watch|build category|clone builder|drag.?copy|close enough|squads?|smart commands?|d-?gun|copy queue)\b/.test(text)) {
      return "Commands & Build";
    }

    // 5. Unit control, selection cycling & automated unit behaviors
    if (/^unit_/.test(slug) ||
        /\b(?:subgroup|state prefs?|reclaimers?|builders? are lazy|con_gtfo|cheerleaders?|cloaked|unit control|selector|micro)\b/.test(text)) {
      return "Unit Control";
    }

    // 6. Game tweaks mentioned in metadata
    if (/\b(?:tweakunits|tweakdefs|!bset|rebalance|modoption)\b/.test(text)) {
      return "Game Tweaks";
    }

    // 7. Interface, chat, presets, hints & general UI utilities
    return "UI & HUD";
  }

  /* ---------- Crisp short descriptions & category artwork helpers ---------- */
  function summarizeModDescription(mod, maxLen) {
    mod = mod || {};
    var limit = typeof maxLen === "number" && maxLen >= 40 ? maxLen : 120;
    var raw = String(mod.description || "").replace(/\s+/g, " ").trim();
    if (!raw) {
      var cat = normalizeCategoryName(mod.category) || inferModCategory(mod);
      var file = mod.filename ? " (" + mod.filename + ")" : "";
      var author = mod.author ? " by " + mod.author : "";
      return "BAR " + cat + " widget" + file + author + ".";
    }
    if (raw.length <= limit) return raw;

    // Prefer ending cleanly at the first sentence if it is informative (>= 40 chars)
    var sentenceMatch = raw.match(/^(.{40,}?[.!?])(?:\s|$)/);
    if (sentenceMatch && sentenceMatch[1].length <= limit) {
      return sentenceMatch[1];
    }

    // Otherwise trim cleanly at a word boundary
    var cut = raw.slice(0, limit - 1);
    var lastSpace = cut.lastIndexOf(" ");
    if (lastSpace > Math.floor(limit * 0.55)) {
      cut = cut.slice(0, lastSpace);
    }
    cut = cut.replace(/[,;:\-–—]+$/, "").trim();
    return cut + "…";
  }

  function getCategoryCoverUrl(category) {
    var cat = normalizeCategoryName(category) || "UI & HUD";
    return CATEGORY_COVER_URLS[cat] || CATEGORY_COVER_URLS["UI & HUD"];
  }

  function getCategoryDescription(category) {
    var cat = normalizeCategoryName(category) || "UI & HUD";
    return CATEGORY_DESCRIPTIONS[cat] || "";
  }

  /* ---------- Base64URL !bset tweakunits / tweakdefs decoder & validator ---------- */
  var BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
  var BASE64_ANY_RE = /^[A-Za-z0-9+/_=-]+$/;
  var SLOT_KEY_RE = /^(tweakunits|tweakdefs)(\d*)$/i;

  function validateSlotKey(rawKey) {
    var m = String(rawKey || "").trim().match(SLOT_KEY_RE);
    if (!m) return { valid: false, kind: null, slot: null, normalized: null, error: 'Unsupported !bset key "' + rawKey + '". Expected tweakunits[0..29] or tweakdefs[0..29].' };
    var kind = m[1].toLowerCase();
    var suffix = m[2];
    if (suffix === "") return { valid: true, kind: kind, slot: 0, normalized: kind };
    if (/^0\d+$/.test(suffix)) {
      return { valid: false, kind: kind, slot: null, normalized: null, error: 'Invalid leading zero in slot key "' + rawKey + '". Use "' + kind + '" for slot 0 or "' + kind + '1".."29".' };
    }
    var num = parseInt(suffix, 10);
    if (suffix === "0") {
      return { valid: true, kind: kind, slot: 0, normalized: kind, warning: 'Slot 0 is canonically written as "' + kind + '" without a trailing 0.' };
    }
    if (!Number.isInteger(num) || num < 0 || num >= (BARAppPure ? BARAppPure.MAX_SLOTS : 30)) {
      return { valid: false, kind: kind, slot: num, normalized: null, error: 'Slot index ' + num + ' is out of range (BAR supports slots 0 through 29).' };
    }
    return { valid: true, kind: kind, slot: num, normalized: kind + num };
  }

  function extractTopLevelUnitKeys(luaSource) {
    var tokens = tokenizeLuaForGetInfo(luaSource);
    var keys = [];
    if (!tokens.length || tokens[0].text !== "{") return keys;
    var depth = 0;
    for (var i = 0; i + 1 < tokens.length; i++) {
      var tok = tokens[i];
      var prev = tokens[i - 1];
      if (depth === 1 && tok.kind === "word" && tokens[i + 1].text === "=" &&
          (!prev || prev.text === "{" || prev.text === "," || prev.text === ";")) {
        if (keys.indexOf(tok.text) < 0) keys.push(tok.text);
      }
      if (tok.text === "{") depth++;
      else if (tok.text === "}") depth--;
    }
    return keys;
  }

  function checkDelimiterBalance(luaSource) {
    var tokens = tokenizeLuaForGetInfo(luaSource);
    var stack = [];
    var pairs = { "{": "}", "(": ")", "[": "]" };
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (pairs[t.text]) stack.push({ expected: pairs[t.text], line: t.line, column: t.column });
      else if (t.text === "}" || t.text === ")" || t.text === "]") {
        if (!stack.length || stack[stack.length - 1].expected !== t.text) {
          return 'Unexpected "' + t.text + '" at line ' + t.line + ", column " + t.column;
        }
        stack.pop();
      }
    }
    if (stack.length) {
      var top = stack[stack.length - 1];
      return 'Unclosed delimiter (expected "' + top.expected + '") opened at line ' + top.line + ", column " + top.column;
    }
    return null;
  }

  function decodeAndValidateBset(rawInput, options) {
    options = options || {};
    var limit = BARAppPure ? BARAppPure.getLimit(options.charLimit) : 16384;
    var defaultKind = options.defaultKind === "tweakunits" || options.defaultKind === "tweakdefs" ? options.defaultKind : null;
    var input = String(rawInput == null ? "" : rawInput).trim();

    var report = {
      valid: false,
      entries: [],
      errors: [],
      warnings: [],
      charLimit: limit,
      totalChars: input.length,
      maxLineChars: 0,
      primaryKind: null,
      unitsTouched: [],
      clonedUnits: [],
      formattedLua: "",
      canonicalCommand: ""
    };

    if (!input) {
      report.errors.push("Paste a Base64URL !bset tweakunits or !bset tweakdefs command to decode and validate.");
      return report;
    }

    var lines = input.split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    var seenSlots = Object.create(null);
    var allUnitSources = [];
    var allDefMinis = [];
    var formattedBlocks = [];
    var canonicalLines = [];

    for (var li = 0; li < lines.length; li++) {
      var line = lines[li];
      var lineNum = li + 1;
      if (line.length > report.maxLineChars) report.maxLineChars = line.length;

      var entry = {
        line: lineNum,
        key: null,
        kind: null,
        slot: null,
        commandLength: line.length,
        payloadLength: 0,
        isBase64Url: false,
        decodedLua: "",
        formattedLua: "",
        minifiedChars: 0,
        unitsTouched: [],
        errors: [],
        warnings: []
      };

      var cmdMatch = line.match(/^!bset\s+(\S+)\s+([\s\S]+)$/i);
      var payload = "";
      if (cmdMatch) {
        var slotCheck = validateSlotKey(cmdMatch[1]);
        if (!slotCheck.valid) {
          entry.errors.push("Line " + lineNum + ": " + slotCheck.error);
          report.errors.push("Line " + lineNum + ": " + slotCheck.error);
          report.entries.push(entry);
          continue;
        }
        entry.key = slotCheck.normalized;
        entry.kind = slotCheck.kind;
        entry.slot = slotCheck.slot;
        if (slotCheck.warning) {
          entry.warnings.push("Line " + lineNum + ": " + slotCheck.warning);
          report.warnings.push("Line " + lineNum + ": " + slotCheck.warning);
        }
        payload = cmdMatch[2].trim();
      } else {
        if (!defaultKind && lines.length > 1) {
          var errLine = "Line " + lineNum + ': Expected "!bset tweakunits <base64url>" or "!bset tweakdefs <base64url>".';
          entry.errors.push(errLine);
          report.errors.push(errLine);
          report.entries.push(entry);
          continue;
        }
        payload = line;
        entry.kind = defaultKind || null;
        entry.slot = 0;
        entry.key = entry.kind || "(inferred)";
        entry.warnings.push("Line " + lineNum + ": Bare Base64 payload provided without !bset prefix; inferred target kind from decoded Lua.");
        report.warnings.push("Line " + lineNum + ": Bare Base64 payload provided without !bset prefix.");
      }

      if (payload === "0") {
        entry.warnings.push("Line " + lineNum + ': Value "0" clears slot ' + entry.key + " rather than defining a tweak.");
        report.warnings.push("Line " + lineNum + ': Value "0" clears slot ' + entry.key + ".");
        report.entries.push(entry);
        continue;
      }

      if (/\s/.test(payload)) {
        var wsErr = "Line " + lineNum + ": Payload contains unexpected whitespace after the Base64URL string.";
        entry.errors.push(wsErr);
        report.errors.push(wsErr);
        report.entries.push(entry);
        continue;
      }

      entry.payloadLength = payload.length;
      if (!BASE64_ANY_RE.test(payload)) {
        var charErr = "Line " + lineNum + ": Payload contains non-Base64 characters.";
        entry.errors.push(charErr);
        report.errors.push(charErr);
        report.entries.push(entry);
        continue;
      }

      entry.isBase64Url = BASE64URL_RE.test(payload);
      if (!entry.isBase64Url) {
        var b64Warn = "Line " + lineNum + ": Uses standard Base64 (+, /, or =); BAR lobbies expect URL-safe Base64URL (- and _, no = padding).";
        entry.warnings.push(b64Warn);
        report.warnings.push(b64Warn);
      }

      if (line.length > limit) {
        var overErr = "Line " + lineNum + ": Command is " + line.length.toLocaleString("en-US") + " chars (" + (line.length - limit).toLocaleString("en-US") + " over Teiserver's " + limit.toLocaleString("en-US") + " char cap).";
        entry.errors.push(overErr);
        report.errors.push(overErr);
      }

      var decoded;
      try {
        decoded = BARAppPure.b64decode(payload);
      } catch (e) {
        var decErr = "Line " + lineNum + ": Invalid Base64 encoding (" + e.message + ").";
        entry.errors.push(decErr);
        report.errors.push(decErr);
        report.entries.push(entry);
        continue;
      }

      if (!decoded || !decoded.trim()) {
        var emptyErr = "Line " + lineNum + ": Decoded payload is empty.";
        entry.errors.push(emptyErr);
        report.errors.push(emptyErr);
        report.entries.push(entry);
        continue;
      }

      if (decoded.indexOf("\u0000") >= 0 || decoded.indexOf("\uFFFD") >= 0) {
        var binErr = "Line " + lineNum + ": Decoded bytes are not valid UTF-8 Lua text.";
        entry.errors.push(binErr);
        report.errors.push(binErr);
        report.entries.push(entry);
        continue;
      }

      entry.decodedLua = decoded;

      // Infer kind if bare Base64 was pasted
      if (!entry.kind) {
        var trimmedDecoded = decoded.trim();
        entry.kind = trimmedDecoded.startsWith("{") && trimmedDecoded.endsWith("}") ? "tweakunits" : "tweakdefs";
        entry.key = entry.kind;
      }

      if (seenSlots[entry.key]) {
        var dupSlotWarn = "Line " + lineNum + ': Duplicate slot "' + entry.key + '" overwrites an earlier line.';
        entry.warnings.push(dupSlotWarn);
        report.warnings.push(dupSlotWarn);
      }
      seenSlots[entry.key] = true;

      // Validate Lua lexing via BARAppPure.luaMinify
      var minified;
      try {
        minified = BARAppPure.luaMinify(decoded);
        entry.minifiedChars = minified.length;
      } catch (syntaxErr) {
        var synMsg = "Line " + lineNum + ": Lua syntax error — " + syntaxErr.message;
        entry.errors.push(synMsg);
        report.errors.push(synMsg);
        report.entries.push(entry);
        continue;
      }

      var balanceErr = checkDelimiterBalance(decoded);
      if (balanceErr) {
        var balMsg = "Line " + lineNum + ": Lua delimiter mismatch — " + balanceErr;
        entry.errors.push(balMsg);
        report.errors.push(balMsg);
      }

      // Kind-specific structural validation
      if (entry.kind === "tweakunits") {
        try {
          BARAppPure.mergeTweakUnits([decoded]);
          allUnitSources.push(decoded);
          entry.unitsTouched = extractTopLevelUnitKeys(decoded);
          entry.unitsTouched.forEach(function (u) {
            if (report.unitsTouched.indexOf(u) < 0) report.unitsTouched.push(u);
          });
          var unsupported = BARAppPure.findUnsupportedTweakUnitFieldSources([decoded]);
          if (unsupported.length) {
            var unsupWarn = "Line " + lineNum + ": Contains non-standard tweakunits fields (functions or computed keys) that cannot be auto-split.";
            entry.warnings.push(unsupWarn);
            report.warnings.push(unsupWarn);
          }
        } catch (tuErr) {
          var tuMsg = "Line " + lineNum + ": Invalid tweakunits table — " + tuErr.message;
          entry.errors.push(tuMsg);
          report.errors.push(tuMsg);
        }
      } else if (entry.kind === "tweakdefs") {
        allDefMinis.push(minified);
        if (!/\bUnitDefs\b/.test(decoded)) {
          var udWarn = "Line " + lineNum + ": tweakdefs script does not reference UnitDefs directly.";
          entry.warnings.push(udWarn);
          report.warnings.push(udWarn);
        }
        if (/\b(?:os\.execute|io\.open|io\.popen|loadfile|dofile)\b/.test(decoded)) {
          var secWarn = "Line " + lineNum + ": Contains sandbox-blocked Lua calls (os.execute/io/dofile) that BAR's UnitDefs sandbox disables.";
          entry.warnings.push(secWarn);
          report.warnings.push(secWarn);
        }
      }

      try {
        entry.formattedLua = BARAppPure.luaPrettify(decoded);
      } catch (e) {
        entry.formattedLua = decoded;
      }

      var b64urlNormalized = BARAppPure.b64encode(minified, true);
      canonicalLines.push("!bset " + entry.key + " " + b64urlNormalized);
      formattedBlocks.push("-- " + entry.key + " (" + entry.kind + ", slot " + entry.slot + ")\n" + entry.formattedLua);
      report.entries.push(entry);
    }

    // Cross-line checks for duplicate tweakunits keys or duplicate tweakdefs dst clones
    if (allUnitSources.length) {
      var dupKeys = BARAppPure.findDuplicateTweakUnitKeyDetails(allUnitSources);
      if (dupKeys.length) {
        report.warnings.push("Duplicate tweakunits keys across lines: " + dupKeys.map(function (d) { return d.key; }).join(", "));
      }
    }
    if (allDefMinis.length) {
      var dupDst = BARAppPure.findDuplicateDstDetails(allDefMinis);
      if (dupDst.length) {
        report.warnings.push("Duplicate cloned unit dst names across tweakdefs: " + dupDst.map(function (d) { return d.dst; }).join(", "));
      }
      // Also collect all dst unit names for display
      var dstRe = /\bdst\s*=\s*["']([A-Za-z0-9_]+)["']/g;
      allDefMinis.forEach(function (m) {
        var match;
        while ((match = dstRe.exec(m)) !== null) {
          if (report.clonedUnits.indexOf(match[1]) < 0) report.clonedUnits.push(match[1]);
        }
      });
    }

    var validEntries = report.entries.filter(function (e) { return e.decodedLua && !e.errors.length; });
    if (!validEntries.length && !report.errors.length) {
      report.errors.push("No decodable tweak payload found (all lines were empty or reset commands).");
    }

    report.primaryKind = validEntries.length ? validEntries[0].kind : (report.entries[0] && report.entries[0].kind) || null;
    report.formattedLua = formattedBlocks.join("\n\n");
    report.canonicalCommand = canonicalLines.join("\n");
    report.valid = report.errors.length === 0 && validEntries.length > 0;
    return report;
  }

  /* ---------- Strict GitHub Repo / Gist source validator (SSRF allowlist) ---------- */
  var OWNER_REPO_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/;
  var BRANCH_RE = /^[A-Za-z0-9_./-]{1,120}$/;
  var GIST_ID_RE = /^[a-fA-F0-9]{10,40}$/;

  function validateGitHubSourceInput(raw) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "Source payload must be an object." };
    }
    var spec = String(raw.url || raw.spec || "").trim();
    var branch = String(raw.branch || "").trim();
    var pathPrefix = String(raw.pathPrefix || raw.path_prefix || "").trim().replace(/^\/+|\/+$/g, "");
    var label = String(raw.label || "").trim().slice(0, 80);

    if (branch && (!BRANCH_RE.test(branch) || branch.indexOf("..") >= 0)) {
      return { ok: false, error: "Invalid branch name." };
    }
    if (pathPrefix && (pathPrefix.indexOf("..") >= 0 || !/^[A-Za-z0-9_./-]+$/.test(pathPrefix))) {
      return { ok: false, error: "Invalid path prefix." };
    }

    // 1. Direct Gist ID
    if (GIST_ID_RE.test(spec)) {
      return {
        ok: true,
        source: {
          kind: "github-gist",
          label: label || ("Gist " + spec.slice(0, 8)),
          owner: "",
          repo: "",
          branch: "",
          path_prefix: "",
          gist_id: spec.toLowerCase()
        }
      };
    }

    // 2. Shorthand owner/repo
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(spec)) {
      var parts = spec.split("/");
      var owner = parts[0];
      var repo = parts[1].replace(/\.git$/i, "");
      if (!OWNER_REPO_RE.test(owner) || !OWNER_REPO_RE.test(repo)) {
        return { ok: false, error: "Invalid GitHub owner/repo identifier." };
      }
      var isOfficial = owner.toLowerCase() === "beyond-all-reason" && repo.toLowerCase() === "bar-widgets";
      return {
        ok: true,
        source: {
          kind: raw.kind === "bar-widgets" || isOfficial ? "bar-widgets" : "github-repo",
          label: label || (owner + "/" + repo),
          owner: owner,
          repo: repo,
          branch: branch || "main",
          path_prefix: pathPrefix || (isOfficial ? "Widgets" : ""),
          gist_id: ""
        }
      };
    }

    // 3. Full https://github.com/... or https://gist.github.com/... URL
    var parsed;
    try {
      parsed = new URL(spec);
    } catch (e) {
      return { ok: false, error: 'Enter a valid GitHub repo ("owner/repo" or "https://github.com/owner/repo") or Gist URL.' };
    }

    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Only https:// GitHub URLs are permitted." };
    }

    var host = parsed.hostname.toLowerCase();
    var segs = parsed.pathname.split("/").filter(Boolean);

    if (host === "gist.github.com") {
      var gistId = segs.length === 1 ? segs[0] : (segs.length >= 2 ? segs[1] : "");
      if (!GIST_ID_RE.test(gistId)) {
        return { ok: false, error: "Could not find a valid GitHub Gist ID in that URL." };
      }
      var gistOwner = segs.length >= 2 && OWNER_REPO_RE.test(segs[0]) ? segs[0] : "";
      return {
        ok: true,
        source: {
          kind: "github-gist",
          label: label || (gistOwner ? gistOwner + " Gist (" + gistId.slice(0, 7) + ")" : "Gist " + gistId.slice(0, 8)),
          owner: gistOwner,
          repo: "",
          branch: "",
          path_prefix: "",
          gist_id: gistId.toLowerCase()
        }
      };
    }

    if (host === "github.com" || host === "www.github.com") {
      if (segs.length < 2) {
        return { ok: false, error: "GitHub URL must include owner and repository name." };
      }
      var ghOwner = segs[0];
      var ghRepo = segs[1].replace(/\.git$/i, "");
      if (!OWNER_REPO_RE.test(ghOwner) || !OWNER_REPO_RE.test(ghRepo)) {
        return { ok: false, error: "Invalid GitHub owner or repository name." };
      }
      var inferredBranch = branch;
      var inferredPrefix = pathPrefix;
      if (segs[2] === "tree" && segs[3]) {
        if (!inferredBranch && BRANCH_RE.test(segs[3])) inferredBranch = segs[3];
        if (!inferredPrefix && segs.length > 4) inferredPrefix = segs.slice(4).join("/");
      }
      var isOfficialUrl = ghOwner.toLowerCase() === "beyond-all-reason" && ghRepo.toLowerCase() === "bar-widgets";
      return {
        ok: true,
        source: {
          kind: raw.kind === "bar-widgets" || isOfficialUrl ? "bar-widgets" : "github-repo",
          label: label || (ghOwner + "/" + ghRepo),
          owner: ghOwner,
          repo: ghRepo,
          branch: inferredBranch || "main",
          path_prefix: inferredPrefix || (isOfficialUrl ? "Widgets" : ""),
          gist_id: ""
        }
      };
    }

    return { ok: false, error: 'Host "' + host + '" is not allowed. Only github.com and gist.github.com sources are supported.' };
  }

  function sanitizeExternalUrl(url) {
    if (typeof url !== "string") return "";
    var trimmed = url.trim();
    if (!trimmed) return "";
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
      return parsed.toString();
    } catch (e) {
      return "";
    }
  }

  function sanitizeImageUrl(url) {
    if (typeof url !== "string") return "";
    var trimmed = url.trim();
    if (!trimmed) return "";
    var relMatch = trimmed.match(/^\/?(src\/assets\/images\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp))$/i);
    if (relMatch) {
      return relMatch[1];
    }
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== "https:") return "";
      return parsed.toString();
    } catch (e) {
      return "";
    }
  }

  function sanitizeDownloadFilename(name, fallbackExt) {
    var ext = fallbackExt || ".lua";
    var base = String(name || "bar_mod").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^\.+/, "").slice(0, 80);
    if (!base) base = "bar_mod";
    if (!/\.[A-Za-z0-9]{1,8}$/.test(base)) base += ext;
    return base;
  }

  return {
    MOD_CATEGORIES: MOD_CATEGORIES,
    CATEGORY_DESCRIPTIONS: CATEGORY_DESCRIPTIONS,
    CATEGORY_COVER_URLS: CATEGORY_COVER_URLS,
    parseWidgetGetInfo: parseWidgetGetInfo,
    normalizeCategoryName: normalizeCategoryName,
    inferModCategory: inferModCategory,
    summarizeModDescription: summarizeModDescription,
    getCategoryCoverUrl: getCategoryCoverUrl,
    getCategoryDescription: getCategoryDescription,
    decodeAndValidateBset: decodeAndValidateBset,
    validateSlotKey: validateSlotKey,
    validateGitHubSourceInput: validateGitHubSourceInput,
    sanitizeExternalUrl: sanitizeExternalUrl,
    sanitizeImageUrl: sanitizeImageUrl,
    sanitizeDownloadFilename: sanitizeDownloadFilename
  };
});
