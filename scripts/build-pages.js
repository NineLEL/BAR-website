"use strict";

const fs = require("fs");
const path = require("path");
const { KINDS, SITE_FILES, scanLuaFiles, readHiddenSet } = require("../server");
const { buildStaticModsCatalog } = require("../mods-db");

function buildPages(root, outputDir) {
  const tweaksDir = path.join(root, "tweaks");
  const defaultsPath = path.join(tweaksDir, "state.defaults.json");
  const state = JSON.parse(fs.readFileSync(defaultsPath, "utf8"));
  const hidden = readHiddenSet(path.join(tweaksDir, "hidden.json"));
  const library = { defs: [], units: [] };

  for (const kind of KINDS) {
    for (const name of scanLuaFiles(path.join(tweaksDir, kind), "", { throwOnError: true })) {
      const key = kind + "/" + name;
      if (hidden.has(key)) continue;
      const content = fs.readFileSync(path.join(tweaksDir, kind, ...name.split("/")), "utf8");
      library[kind].push({ name, enabled: state[key] !== false, chars: content.length, content });
    }
  }

  fs.mkdirSync(outputDir, { recursive: true });
  for (const file of SITE_FILES) fs.copyFileSync(path.join(root, file), path.join(outputDir, file));
  const imagesSrcDir = path.join(root, "src", "assets", "images");
  if (fs.existsSync(imagesSrcDir)) {
    const imagesOutDir = path.join(outputDir, "src", "assets", "images");
    fs.mkdirSync(imagesOutDir, { recursive: true });
    for (const img of fs.readdirSync(imagesSrcDir)) {
      if (/\.(?:jpg|jpeg|png|webp)$/i.test(img)) {
        fs.copyFileSync(path.join(imagesSrcDir, img), path.join(imagesOutDir, img));
      }
    }
  }
  fs.writeFileSync(path.join(outputDir, "library.json"), JSON.stringify(library) + "\n");
  fs.writeFileSync(path.join(outputDir, "mods.json"), JSON.stringify(buildStaticModsCatalog()) + "\n");
  return library;
}

if (require.main === module) {
  const root = path.resolve(__dirname, "..");
  const outputDir = path.resolve(root, process.argv[2] || "dist");
  buildPages(root, outputDir);
  console.log("Built GitHub Pages site at " + path.relative(root, outputDir));
}

module.exports = { buildPages };
