"use strict";

/* Zero-dependency sync script that parses Beyond All Reason's modoptions.lua
 * into a static UMD module (modoptions-catalog.js) for offline/static hosting. */
const fs = require("fs");
const path = require("path");

const DEFAULT_SOURCE_URL = "https://raw.githubusercontent.com/beyond-all-reason/Beyond-All-Reason/master/modoptions.lua";
const REAL_OPTION_TYPES = new Set(["bool", "number", "list", "string"]);

function stripSpringColorCodes(text) {
  if (typeof text !== "string") return "";
  // Spring inline color tags start with byte 255 (\255) followed by 3 RGB bytes.
  return text
    .replace(/\u00ff[\s\S]{0,3}/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function tokenizeLuaOptions(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  function readLongBracket(start) {
    if (src[start] !== "[") return null;
    let eq = 0;
    let j = start + 1;
    while (j < n && src[j] === "=") {
      eq++;
      j++;
    }
    if (src[j] !== "[") return null;
    const close = "]" + "=".repeat(eq) + "]";
    const bodyStart = j + 1;
    const end = src.indexOf(close, bodyStart);
    if (end < 0) throw new SyntaxError("Unterminated Lua long bracket at offset " + start);
    let body = src.slice(bodyStart, end);
    if (body.startsWith("\r\n")) body = body.slice(2);
    else if (body.startsWith("\n")) body = body.slice(1);
    return { value: body, next: end + close.length };
  }

  function readQuotedString(start) {
    const quote = src[start];
    let j = start + 1;
    let out = "";
    while (j < n) {
      const ch = src[j];
      if (ch === quote) return { value: out, next: j + 1 };
      if (ch === "\\") {
        j++;
        if (j >= n) break;
        const esc = src[j];
        if (esc === "n") { out += "\n"; j++; }
        else if (esc === "r") { out += "\r"; j++; }
        else if (esc === "t") { out += "\t"; j++; }
        else if (esc === "a") { out += "\u0007"; j++; }
        else if (esc === "b") { out += "\b"; j++; }
        else if (esc === "f") { out += "\f"; j++; }
        else if (esc === "v") { out += "\v"; j++; }
        else if (esc === "\\" || esc === "'" || esc === '"') { out += esc; j++; }
        else if (esc === "\r") {
          j++;
          if (src[j] === "\n") j++;
          out += "\n";
        } else if (esc === "\n") {
          out += "\n";
          j++;
        } else if (esc === "z") {
          j++;
          while (j < n && /\s/.test(src[j])) j++;
        } else if (esc === "x" && /^[0-9A-Fa-f]{2}/.test(src.slice(j + 1, j + 3))) {
          out += String.fromCharCode(parseInt(src.slice(j + 1, j + 3), 16));
          j += 3;
        } else if (/[0-9]/.test(esc)) {
          let digits = esc;
          if (j + 1 < n && /[0-9]/.test(src[j + 1])) {
            digits += src[j + 1];
            if (j + 2 < n && /[0-9]/.test(src[j + 2])) digits += src[j + 2];
          }
          out += String.fromCharCode(parseInt(digits, 10) & 0xff);
          j += digits.length;
        } else {
          out += esc;
          j++;
        }
        continue;
      }
      out += ch;
      j++;
    }
    throw new SyntaxError("Unterminated Lua string at offset " + start);
  }

  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "-" && src[i + 1] === "-") {
      const longComment = readLongBracket(i + 2);
      if (longComment) {
        i = longComment.next;
      } else {
        i += 2;
        while (i < n && src[i] !== "\n" && src[i] !== "\r") i++;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      const str = readQuotedString(i);
      tokens.push({ type: "string", value: str.value });
      i = str.next;
      continue;
    }
    if (ch === "[" && (src[i + 1] === "[" || src[i + 1] === "=")) {
      const longStr = readLongBracket(i);
      if (longStr) {
        tokens.push({ type: "string", value: longStr.value });
        i = longStr.next;
        continue;
      }
    }
    if (ch === "." && src[i + 1] === ".") {
      tokens.push({ type: "concat", value: ".." });
      i += 2;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] || ""))) {
      const slice = src.slice(i);
      const match = slice.match(/^(?:0[xX][0-9A-Fa-f]+|[0-9]+(?:\.[0-9]*)?(?:[eE][+-]?[0-9]+)?|\.[0-9]+(?:[eE][+-]?[0-9]+)?)/);
      if (match) {
        tokens.push({ type: "number", value: Number(match[0]) });
        i += match[0].length;
        continue;
      }
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++;
      const word = src.slice(i, j);
      if (word === "true" || word === "false") {
        tokens.push({ type: "boolean", value: word === "true" });
      } else if (word === "nil") {
        tokens.push({ type: "nil", value: null });
      } else {
        tokens.push({ type: "ident", value: word });
      }
      i = j;
      continue;
    }
    tokens.push({ type: "symbol", value: ch });
    i++;
  }

  return tokens;
}

function findOptionsStart(tokens) {
  for (let i = 0; i + 2 < tokens.length; i++) {
    if (tokens[i].type === "ident" && tokens[i].value === "options" &&
        tokens[i + 1].type === "symbol" && tokens[i + 1].value === "=" &&
        tokens[i + 2].type === "symbol" && tokens[i + 2].value === "{") {
      return i + 2;
    }
  }
  throw new SyntaxError("Could not locate `options = {` table in modoptions.lua");
}

function parseModoptionsLua(luaSource) {
  const tokens = tokenizeLuaOptions(String(luaSource || ""));
  let pos = findOptionsStart(tokens);

  function peek(offset) {
    return tokens[pos + (offset || 0)] || null;
  }

  function consume(expectedSymbol) {
    const tok = tokens[pos];
    if (!tok || (expectedSymbol && (tok.type !== "symbol" || tok.value !== expectedSymbol))) {
      throw new SyntaxError("Expected '" + expectedSymbol + "' near token #" + pos + " (" + JSON.stringify(tok) + ")");
    }
    pos++;
    return tok;
  }

  function parseTable() {
    consume("{");
    const obj = {};
    const arr = [];
    let isArray = true;
    let hasEntries = false;

    while (pos < tokens.length) {
      const tok = peek();
      if (tok && tok.type === "symbol" && tok.value === "}") {
        pos++;
        return (!hasEntries || isArray) ? (hasEntries ? arr : []) : obj;
      }

      hasEntries = true;
      if (tok.type === "ident" && peek(1) && peek(1).type === "symbol" && peek(1).value === "=") {
        isArray = false;
        const key = tok.value;
        pos += 2;
        obj[key] = parseExpr();
      } else if (tok.type === "symbol" && tok.value === "[") {
        isArray = false;
        pos++;
        const key = parseExpr();
        consume("]");
        consume("=");
        obj[String(key)] = parseExpr();
      } else {
        const val = parseExpr();
        arr.push(val);
        obj[String(arr.length)] = val;
      }

      const sep = peek();
      if (sep && sep.type === "symbol" && (sep.value === "," || sep.value === ";")) {
        pos++;
      }
    }
    throw new SyntaxError("Unterminated Lua table");
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new SyntaxError("Unexpected end of Lua options");
    if (tok.type === "symbol" && tok.value === "{") return parseTable();
    if (tok.type === "symbol" && tok.value === "-") {
      pos++;
      const operand = parsePrimary();
      if (typeof operand !== "number") throw new SyntaxError("Expected number after unary '-'");
      return -operand;
    }
    if (tok.type === "symbol" && tok.value === "(") {
      pos++;
      const inner = parseExpr();
      consume(")");
      return inner;
    }
    if (tok.type === "string" || tok.type === "number" || tok.type === "boolean" || tok.type === "nil") {
      pos++;
      return tok.value;
    }
    if (tok.type === "ident") {
      pos++;
      return tok.value;
    }
    throw new SyntaxError("Unexpected token in Lua options: " + JSON.stringify(tok));
  }

  function parseExpr() {
    let val = parsePrimary();
    while (peek() && peek().type === "concat") {
      pos++;
      const rhs = parsePrimary();
      val = String(val == null ? "" : val) + String(rhs == null ? "" : rhs);
    }
    return val;
  }

  const parsed = parseTable();
  if (!Array.isArray(parsed)) throw new SyntaxError("Expected top-level options table to be an array");
  return parsed;
}

function buildCatalog(rawEntries, sourceUrl) {
  const sections = [];
  const sectionByKey = Object.create(null);

  rawEntries.forEach(function (entry, index) {
    if (!entry || typeof entry !== "object" || entry.type !== "section") return;
    const key = typeof entry.key === "string" && entry.key ? entry.key : (typeof entry.name === "string" ? entry.name : "");
    if (!key) return;
    const section = {
      key: key,
      name: stripSpringColorCodes(entry.name || key),
      desc: stripSpringColorCodes(entry.desc || ""),
      weight: typeof entry.weight === "number" ? entry.weight : 0,
      hidden: Boolean(entry.hidden),
      _order: index
    };
    sections.push(section);
    sectionByKey[key] = section;
  });

  sections.sort(function (a, b) {
    if (b.weight !== a.weight) return b.weight - a.weight;
    return a._order - b._order;
  });

  const cleanSections = sections.map(function (section) {
    return {
      key: section.key,
      name: section.name,
      desc: section.desc,
      weight: section.weight,
      hidden: section.hidden
    };
  });

  const options = [];
  const seenKeys = new Set();

  rawEntries.forEach(function (entry) {
    if (!entry || typeof entry !== "object") return;
    if (!REAL_OPTION_TYPES.has(entry.type)) return;
    if (typeof entry.key !== "string" || !entry.key) return;
    if (/^tweak(defs|units)\d*$/i.test(entry.key)) return;
    if (seenKeys.has(entry.key)) return;
    seenKeys.add(entry.key);

    const sectionKey = typeof entry.section === "string" ? entry.section : "";
    const parentSection = sectionByKey[sectionKey];
    const hidden = Boolean(entry.hidden || (parentSection && parentSection.hidden));

    const option = {
      key: entry.key,
      name: stripSpringColorCodes(entry.name || entry.key),
      desc: stripSpringColorCodes(entry.desc || ""),
      type: entry.type,
      section: sectionKey,
      def: entry.def,
      hidden: hidden
    };

    if (entry.type === "number") {
      option.def = typeof entry.def === "number" ? entry.def : Number(entry.def || 0);
      if (typeof entry.min === "number") option.min = entry.min;
      if (typeof entry.max === "number") option.max = entry.max;
      if (typeof entry.step === "number") option.step = entry.step;
    } else if (entry.type === "bool") {
      option.def = Boolean(entry.def);
    } else if (entry.type === "string") {
      option.def = entry.def == null ? "" : String(entry.def);
      if (typeof entry.maxlen === "number") option.maxlen = entry.maxlen;
      if (typeof entry.hint === "string" && entry.hint) option.hint = stripSpringColorCodes(entry.hint);
    } else if (entry.type === "list") {
      option.def = entry.def == null ? "" : String(entry.def);
      const items = Array.isArray(entry.items) ? entry.items : [];
      option.items = items
        .filter(function (item) { return item && typeof item === "object" && item.key != null; })
        .map(function (item) {
          return {
            key: String(item.key),
            name: stripSpringColorCodes(item.name != null ? String(item.name) : String(item.key)),
            desc: stripSpringColorCodes(item.desc != null ? String(item.desc) : "")
          };
        });
    }

    options.push(option);
  });

  return {
    source: sourceUrl || DEFAULT_SOURCE_URL,
    sections: cleanSections,
    options: options
  };
}

function formatCatalogModule(catalog) {
  return [
    '"use strict";',
    "",
    "/* Generated by scripts/sync-modoptions.js from BAR modoptions.lua. */",
    "(function (root, createCatalog) {",
    "  var catalog = createCatalog();",
    '  if (typeof module === "object" && module.exports) module.exports = catalog;',
    "  else root.BARModoptionsCatalog = catalog;",
    '})(typeof globalThis !== "undefined" ? globalThis : this, function () {',
    "  return " + JSON.stringify(catalog, null, 2) + ";",
    "});",
    ""
  ].join("\n");
}

async function runCli(argv) {
  const target = argv[2];
  let luaSource;
  let sourceLabel = DEFAULT_SOURCE_URL;
  if (target) {
    const filePath = path.resolve(process.cwd(), target);
    luaSource = fs.readFileSync(filePath, "utf8");
    sourceLabel = target;
  } else {
    const response = await fetch(DEFAULT_SOURCE_URL);
    if (!response.ok) throw new Error("Failed to fetch " + DEFAULT_SOURCE_URL + ": HTTP " + response.status);
    luaSource = await response.text();
  }

  const rawEntries = parseModoptionsLua(luaSource);
  const catalog = buildCatalog(rawEntries, sourceLabel);
  const outPath = path.resolve(__dirname, "..", "modoptions-catalog.js");
  fs.writeFileSync(outPath, formatCatalogModule(catalog), "utf8");
  console.log("Synced " + catalog.options.length + " modoptions across " + catalog.sections.length + " sections to modoptions-catalog.js");
}

if (require.main === module) {
  runCli(process.argv).catch(function (error) {
    console.error(error && error.stack ? error.stack : String(error));
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_SOURCE_URL: DEFAULT_SOURCE_URL,
  stripSpringColorCodes: stripSpringColorCodes,
  parseModoptionsLua: parseModoptionsLua,
  buildCatalog: buildCatalog,
  formatCatalogModule: formatCatalogModule
};
