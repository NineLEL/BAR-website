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

## Overview

**Creative North Star: "Monochrome Black & White Editorial Restraint with Rainbow Spectrum Accents"**

BAR Tweak Packer pairs a pure black (`#000000`) and white (`#ffffff`) editorial dark canvas with flat `#0f0f0f` hairline-bordered surfaces (`#262626`), restrained `6px`–`12px` architectural corners, `Source Serif 4` + `DM Sans` + `IBM Plex Mono` typography, a single-line hero headline ("BAR tweaks, made simple"), and intentional rainbow spectrum accents (`#ff5c5c`, `#ff9248`, `#facc15`, `#4ade80`, `#38bdf8`, `#c084fc`) reserved for hero emphasis, navigation/tab icons, step markers, and semantic states.

## Colors

### Monochrome Foundation (90%)
- **Canvas Black** (`#000000`) & **Surface Obsidian** (`#0f0f0f`): Pure neutral canvas and flat card containers.
- **Pure White** (`#ffffff`) & **Light Gray** (`#f0f0f0` / `#b5b5b5`): High-contrast headings, active primary buttons, and readable prose.

### Rainbow Spectrum Accents (10%)
- **Red** (`#ff5c5c`): `tweakdefs` icon, over-limit errors, destructive clear actions.
- **Orange** (`#ff9248`): Step 01 Pick, `tweakunits` icon, Mods nav icon.
- **Yellow** (`#facc15`): Library icon, Start nav icon, warning/pack notices.
- **Green** (`#15803d` / `#4ade80`): Copy actions, ready status banners, capacity meters.
- **Sky Blue** (`#38bdf8`): Step 02 Pack, Decode icon, links, active toggles, focus rings.
- **Violet** (`#c084fc`): Step 03 Paste, Utilities icon, FAQ nav icon, rainbow gradient endpoint.
