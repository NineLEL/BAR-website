# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Casual BAR (Beyond All Reason) lobby hosts and players**: Want to browse ready-made community tweaks (ScavX, RaptorX, Economy, Player defenses/megas), toggle them on or off, and copy `!bset` commands into BAR lobby chat in seconds without knowing Lua.
- **BAR modders and tweak authors**: Write, paste, minify, prettify, decode, split, and auto-pack custom `tweakdefs` (arbitrary Lua with `UnitDefs` in scope) and `tweakunits` (Lua unit tables deep-merged into `UnitDefs`) into slots 0–29.

## Product Purpose

BAR Tweak Packer turns Lua unit tweaks and ready-made community library scripts into lobby-ready `!bset tweakdefs0..29` and `!bset tweakunits0..29` chat commands that fit inside Teiserver's 16,384-character message cap. It exists so anyone—even a complete beginner—can pick tweaks, pack them cleanly, and paste them into a BAR lobby with zero setup friction.

## Positioning

- 100% client-side, zero-dependency encoding, Lua minification/prettification, `tweakunits` deep-merge/split validation, and deterministic order-preserving slot packing (slots 0–29).
- Dual delivery: runs as a static GitHub Pages site (`dist/` with `library.json`, persisting enable/disable choices in `localStorage`) or via a local zero-dependency Node server (`node server.js`, reading/toggling `.lua` files directly under `tweaks/defs` and `tweaks/units` with live-reload polling).
- Built-in command decoder (`!bset ...`) and Base64/Lua text utilities alongside clear beginner-friendly guide pages.

## Operating Context

- Used before or during a Beyond All Reason multiplayer/skirmish lobby setup, often alongside BAR's lobby chat window where players paste `!bset` commands in order (`tweakunits` first, then `tweakdefs`, slots 0–29).
- Published statically via `npm run build:pages` into `dist/` and locally via `node server.js`.
- Tested via Node's built-in test runner (`npm run verify`: syntax checks, pure logic tests, library client tests, server API tests, static pages build tests, tweak integrity tests, and UI DOM tests).

## Capabilities and Constraints

- **Two tweak types**: `tweakdefs` (executable Lua with `UnitDefs` in scope) and `tweakunits` (safe Lua table merged into `UnitDefs`).
- **30 slots per kind**: `0`..`29` (`!bset tweakdefs` for slot 0 or `!bset tweakdefs1`..`29`; same for `tweakunits`).
- **Message cap**: Default 16,384 chars including command prefix (configurable via `#charLimit`, 1,000–65,536).
- **Encoding**: Base64URL (`-`/`_`, no `=`) by default (`#b64url`), with optional standard Base64.
- **Safety & validation**: `Auto-pack` validates unterminated strings/comments, duplicate `dst` names, duplicate unit keys, and unsupported `tweakunits` fields before writing slots—aborting cleanly on errors without partial output.
- **Zero external runtime dependencies**: Plain HTML, CSS, and vanilla JS (`app-pure.js`, `app-library.js`, `app.js`) plus Node.js >=22 for local server/tests. No bundler, no external CDN fonts/scripts required to operate.
- **Preserved DOM/JS contracts**: Existing element IDs, classes, and UI strings tested in `tests/ui-dom.test.js` must remain intact.

## Brand Commitments

- **Visual direction**: Authentic `https://fastwork.com/` editorial minimalism pairing pure-white (`#ffffff`) airy surfaces and charcoal display typography (`#2b313b`) with deep ink-navy (`#131922`) rounded architectural bands, a floating frosted-pill navbar, tactile pastel sticky-note step cards, pill CTAs, and clean hairline cards.
- **Simplicity bar**: Designed so even a 5-year-old can understand how it works in seconds—visual 3-step sticky-note walkthrough upfront, plain-English labels alongside technical identifiers (`tweakdefs`, `tweakunits`, `!bset`), and standalone beginner documentation guide pages.

## Evidence on Hand

- Live application files: `index.html`, `styles.css`, `app.js`, `app-pure.js`, `app-library.js`, `server.js`, `scripts/build-pages.js`.
- Real community tweak library under `tweaks/defs/` and `tweaks/units/` (economy, player defenses/megas/turrets, raptorx, scavx, etc.) and `tweaks/state.defaults.json`.
- Comprehensive test suite under `tests/` (`pure.test.js`, `library-client.test.js`, `pages-build.test.js`, `server.test.js`, `tweaks.test.js`, `ui-dom.test.js`).

## Product Principles

1. **Instant comprehension first**: Show the 3-step mental model ("Pick tweaks -> Auto-pack -> Copy & paste in BAR") before asking the user to learn Lua or Base64.
2. **Library-first for casual hosts, full power one click away**: Make toggling pre-made community tweaks effortless while keeping manual Lua editors, decoder, and utilities crisp and fast.
3. **Clear states, zero guesswork**: Always show slot capacity, active counts, character-limit meters, and plain-English error notices when a tweak exceeds limits or has syntax issues.
4. **Static + local parity**: Every feature—including guide pages, library filtering, and packing—must work identically in static `dist/` builds and local `node server.js`.

## Accessibility & Inclusion

- High-contrast light surfaces (>= 4.5:1 text contrast), keyboard-accessible ARIA tablist (`ArrowLeft`/`ArrowRight`), skip-to-content link, clear `:focus-visible` outlines, live regions (`aria-live="polite"`) for status/pack notices, and readable 15px–16px prose in guide pages.
