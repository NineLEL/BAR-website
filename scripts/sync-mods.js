"use strict";

/* Standalone CLI runner for the BAR Mod Browser GitHub sync job.
 * Usage: node scripts/sync-mods.js  (or npm run sync:mods)
 */
const { createConfiguration } = require("../server");
const { createModsDb } = require("../mods-db");
const { syncAllSources } = require("../mods-sync");

async function main() {
  const config = createConfiguration();
  const db = createModsDb(config.modsDbFile);
  try {
    console.log("Syncing BAR Mod Browser sources into " + config.modsDbFile + "...");
    const summary = await syncAllSources(db);
    console.log(JSON.stringify(summary, null, 2));
    if (summary.status === "error") process.exitCode = 1;
  } finally {
    db.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Mod sync failed:", err.message || err);
    process.exitCode = 1;
  });
}

module.exports = { main };
