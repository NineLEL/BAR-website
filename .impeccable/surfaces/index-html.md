---
version: 2
slug: "index-html"
primary_target: "index.html"
related_targets: ["styles.css","mods.html","guide.html","guide-library.html","guide-writing.html","guide-troubleshooting.html"]
---

# Surface Brief: index.html

- **Scope & Visitor Mode**: Operate (primary packer workspace `index.html`, mod browser `mods.html`) + Read (companion guide pages `guide.html`, `guide-library.html`, `guide-writing.html`, `guide-troubleshooting.html`).
- **Constraints**: Zero external runtime dependencies, works in `node server.js` and static `dist/`, preserves all existing `app.js` / `mods.js` / `tests/ui-dom.test.js` DOM contracts.

## Direction contract

- **THESIS**: Pure monochrome black (`#000000`) and white (`#ffffff`) editorial dark mode with flat `#0f0f0f` hairline-bordered cards, restrained `6px`–`12px` corners, a single-line `"BAR tweaks, made simple"` hero headline, and curated rainbow spectrum accents (`#ff5c5c`, `#ff9248`, `#facc15`, `#4ade80`, `#38bdf8`, `#c084fc`).
- **FIRST VIEWPORT**: Full-width sticky black topbar with a clean bottom hairline, single-line white-and-rainbow editorial hero, and restrained `6px` primary white CTA leading straight into the workspace bar.
