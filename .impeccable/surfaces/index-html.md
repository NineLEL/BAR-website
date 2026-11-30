---
version: 1
slug: "index-html"
primary_target: "index.html"
related_targets: ["styles.css","guide.html","guide-library.html","guide-writing.html","guide-troubleshooting.html"]
---

# Surface Brief: index.html

- **Scope & Visitor Mode**: Operate (primary packer workspace `index.html`) + Read (companion guide pages `guide.html`, `guide-library.html`, `guide-writing.html`, `guide-troubleshooting.html`).
- **Audience & Job**: Casual BAR lobby hosts who want to toggle community tweaks and copy `!bset` commands in seconds, plus BAR modders/authors writing, minifying, decoding, and packing Lua snippets.
- **Constraints**: Zero external runtime dependencies, works in `node server.js` and static `dist/`, preserves all existing `app.js` / `tests/ui-dom.test.js` DOM contracts.

## Direction contract

- **THESIS**: A pure-white editorial workspace modeled directly on `https://fastwork.com/`—floating frosted-pill navigation, centered high-contrast charcoal display headline, dual pill CTAs, and an ink-navy `#131922` rounded section displaying 3 tactile pastel sticky-note steps so anyone grasps the BAR tweak flow immediately.
- **OWN-WORLD**: Pure white `#ffffff` canvas with `#fafafa` / `#f5f5f5` neutral tints, `#ebebeb` hairline borders, `#131922` ink-navy rounded architectural bands and primary pill CTAs, `#2b313b` display charcoal, `#0074e2` signal blue emphasis, `#007004` copy green, `#a50c25` alert red, and mint `#bbf7d0` / butter yellow `#fef08a` / lavender `#e9d5ff` pastel sticky-note cards.
- **STORY**: A newcomer lands on an airy white editorial hero, sees "Make BAR tweaks anyone can use", reads the 3 tactile sticky-note cards inside the dark `#131922` band, clicks "Pick ready-made tweaks" or switches workspace tabs, toggles switches or writes Lua, clicks Auto-pack, and copies clean `!bset` commands.
- **FIRST VIEWPORT**: Floating centered frosted-pill topbar (`BAR Tweak Packer`, nav pills, `Max chars` & `Base64URL` pill) over a pure white centered editorial hero (`<h1>`, 1-sentence subtitle, `#131922` solid pill + `#d4d4d4` outlined pill, 3 quiet fact pills) leading directly into the rounded `#131922` dark 3-step sticky-note band.
- **FORM**: `fastwork.com` editorial minimalism + ink-navy architectural bands + tactile pastel sticky notes (`seed:ff72123964dde4bd`, pinned by user reference: `https://fastwork.com/`).
- **FINISH**: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
