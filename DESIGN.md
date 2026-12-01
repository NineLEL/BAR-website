---
name: BAR Tweak Packer
description: Monochrome black-and-white editorial dark mode with restrained architectural corners, Source Serif 4 + DM Sans typography, crisp hairline borders, and full rainbow spectrum accents for Beyond All Reason.
colors:
  canvas-black: "#000000"
  surface-obsidian: "#0f0f0f"
  surface-elevated: "#181818"
  surface-hover: "#242424"
  ink-white: "#ffffff"
  ink-primary: "#f0f0f0"
  ink-secondary: "#b5b5b5"
  ink-muted: "#8c8c8c"
  border-hairline: "#262626"
  border-strong: "#404040"
  rainbow-red: "#ff5c5c"
  rainbow-orange: "#ff9248"
  rainbow-yellow: "#facc15"
  rainbow-green: "#4ade80"
  rainbow-green-btn: "#15803d"
  rainbow-blue: "#38bdf8"
  rainbow-indigo: "#818cf8"
  rainbow-violet: "#c084fc"
typography:
  display:
    fontFamily: "'Source Serif 4', Georgia, 'Times New Roman', serif"
    fontSize: "52px"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "'Source Serif 4', Georgia, 'Times New Roman', serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.015em"
  title:
    fontFamily: "'Source Serif 4', Georgia, 'Times New Roman', serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.28
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0.005em"
  label:
    fontFamily: "'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "12.5px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  xs: "4px"
  sm: "6px"
  md: "10px"
  lg: "12px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button-primary:
    backgroundColor: "{colors.ink-white}"
    textColor: "{colors.canvas-black}"
    rounded: "{rounded.sm}"
    padding: "0 22px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "#e5e5e5"
  button-copy:
    backgroundColor: "{colors.rainbow-green-btn}"
    textColor: "{colors.ink-white}"
    rounded: "{rounded.sm}"
    padding: "7px 14px"
    height: "36px"
  button-nav:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.ink-white}"
    rounded: "{rounded.sm}"
    padding: "6px 12px"
  card-surface:
    backgroundColor: "{colors.surface-obsidian}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "16px 18px"
---

# Design System: BAR Tweak Packer

<!-- impeccable:design-map -->
Name: BAR Tweak Packer
Colors: primary: ink-white #ffffff on canvas-black #000000; surface: surface-obsidian #0f0f0f; rainbow: #ff5c5c, #ff9248, #facc15, #4ade80, #38bdf8, #818cf8, #c084fc
Fonts: Source Serif 4 (display, headline, title); DM Sans (body, UI); IBM Plex Mono (label, code)
Spacing: xs 8px, sm 12px, md 16px, lg 24px, xl 36px
Radius: xs 4px, sm 6px, md 10px, lg 12px
North Star: "Monochrome Black & White Editorial Restraint with Rainbow Spectrum Accents"
Rules:
- The Monochrome & Prism Rule. Keep pure `#000000` black canvas, `#0f0f0f` flat hairline-bordered surfaces, pure `#ffffff` primary CTAs, single-line hero headline ("BAR tweaks, made simple"), and crisp `6px`–`12px` corners, accented purposefully with curated rainbow spectrum hues (`#ff5c5c`, `#ff9248`, `#facc15`, `#4ade80`, `#38bdf8`, `#c084fc`).
Don't:
- Don't reintroduce `999px` floating pill navbars, pill buttons, or pill search bars (only compact toggle switch tracks remain rounded).
- Don't wrap the main hero headline across two lines or use tinted neutral canvases.
Do:
- Do preserve all `app.js` and `mods.js` DOM IDs, ARIA tablist roles, and `tabular-nums` slot statistics.
- Do pair `Source Serif 4` editorial headings with `DM Sans` UI controls and `IBM Plex Mono` for Lua, `!bset`, and numeric counters.
- Do keep `>= 4.5:1` contrast across pure black surfaces, white controls, and every rainbow accent hue.
Map: app.js, mods.js
Full: .impeccable/design-full.md (read a section when you need its detail)
