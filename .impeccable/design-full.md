---
name: BAR Tweak Packer
description: Fastwork.com-inspired editorial minimalism with ink-navy bands, floating frosted-pill navigation, and tactile pastel sticky-note steps for Beyond All Reason.
colors:
  surface-white: "#ffffff"
  surface-subtle: "#fafafa"
  surface-muted: "#f5f5f5"
  ink-navy: "#131922"
  ink-charcoal: "#2b313b"
  ink-primary: "#171717"
  ink-secondary: "#525252"
  ink-muted: "#666666"
  border-hairline: "#ebebeb"
  border-strong: "#d4d4d4"
  brand-blue: "#0074e2"
  emerald-ready: "#007004"
  danger-red: "#a50c25"
  sticky-mint: "#bbf7d0"
  sticky-yellow: "#fef08a"
  sticky-lavender: "#e9d5ff"
typography:
  display:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Avenir Next', Avenir, 'Segoe UI', Roboto, Arial, sans-serif"
    fontSize: "52px"
    fontWeight: 500
    lineHeight: 1.12
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Avenir Next', Avenir, 'Segoe UI', Roboto, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Avenir Next', Avenir, 'Segoe UI', Roboto, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Avenir Next', Avenir, 'Segoe UI', Roboto, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, 'SF Mono', Consolas, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "0em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  band: "32px"
  pill: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "18px"
  lg: "28px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink-navy}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.pill}"
    padding: "0 26px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.ink-charcoal}"
  button-copy:
    backgroundColor: "{colors.emerald-ready}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.pill}"
    padding: "7px 15px"
    height: "38px"
  button-nav:
    backgroundColor: "{colors.ink-navy}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.pill}"
    padding: "7px 14px"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "16px 18px"
---

# Design System: BAR Tweak Packer

## Overview

**Creative North Star: "Editorial Minimalism & Tactile Sticky Notes"**

BAR Tweak Packer mirrors `https://fastwork.com/`'s contemporary editorial minimalism: crisp pure-white (`#ffffff`) open space paired with rounded deep ink-navy (`#131922`) architectural bands, a floating frosted-glass pill navigation bar, high-contrast charcoal display type (`#2b313b`), pill buttons, and tactile slightly-tilted pastel sticky notes.

The three-step workflow sits inside the ink-navy band on mint (`#bbf7d0`), butter yellow (`#fef08a`), and lavender (`#e9d5ff`) sticky-note cards so any newcomer understands how to pick tweaks, auto-pack, and paste into BAR within seconds.

**Key Characteristics:**
- Pure `#ffffff` canvas alternating with `#131922` (`32px` radius) ink-navy bands.
- Floating frosted-glass pill top navigation (`rgba(255, 255, 255, 0.84)` + `backdrop-filter: blur(16px)`).
- Solid `#131922` pill primary CTAs (`48px` hero height, `38px` toolbar height) and `#d4d4d4` outlined secondary pills.
- Soft multi-layered shadows and `1px solid #ebebeb` hairline cards.

## Colors

High-contrast monochrome editorial neutrals punctuated by tactile pastel sticky notes and disciplined semantic status accents.

### Primary
- **Ink Navy** (`#131922`) & **Ink Charcoal** (`#2b313b`): Primary pill CTAs, active tabs, floating logo badge, hero display headlines, and dark architectural bands.
- **Surface White** (`#ffffff`): Main canvas, frosted navbar surface, and card backgrounds.

### Secondary
- **Brand Blue** (`#0074e2`): Editorial underline emphasis, links, and focus rings.
- **Tactile Pastels**: Mint (`#bbf7d0`), Butter Yellow (`#fef08a`), and Lavender (`#e9d5ff`) used for the 3-step sticky notes with `#131922` ink text.

### Tertiary
- **Emerald Ready** (`#007004`): `Copy all` and per-slot `Copy` buttons plus healthy slot meters.
- **Danger Red** (`#a50c25`): Over-limit slot errors and destructive `Clear` / `Remove` actions.
- **Warn Amber** (`#745b00`): Packing warning notices.

### Neutral
- **Surface Subtle** (`#fafafa`) & **Surface Muted** (`#f5f5f5`): Guide strips, sidebar, secondary pills, and empty slots.
- **Hairline Border** (`#ebebeb`) & **Strong Border** (`#d4d4d4`): Card outlines and secondary button strokes.
- **Ink Primary** (`#171717`), **Ink Secondary** (`#525252`), **Ink Muted** (`#666666`): High-contrast body and label hierarchy (`>= 4.5:1`).

### Named Rules
**The Monochrome Anchor Rule.** Primary actions and active tabs use `#131922` ink-navy pills rather than saturated blue/orange blocks, reserving `#007004` strictly for Copy/Ready states and pastels strictly for the 3-step sticky notes.

## Typography

**Display & Body Font:** `-apple-system, BlinkMacSystemFont, 'Avenir Next', Avenir, 'Segoe UI', Roboto, Arial, sans-serif`
**Label/Mono Font:** `ui-monospace, SFMono-Regular, 'SF Mono', Consolas, Menlo, monospace`

**Character:** Medium-weight (`500`) editorial display headings with tight `-0.03em` tracking (`52px` desktop) paired with crisp `16px` neutral body copy and `tabular-nums` on slot counters.

### Hierarchy
- **Display** (`500`, `52px`, `1.12` line-height): Centered editorial hero `h1` (`34px` on mobile).
- **Headline** (`500`–`600`, `20px`–`28px`, `1.2` line-height): Dark band title and workspace `Step A` / `Step B` headers.
- **Title** (`700`, `18px`, `1.3` line-height): Sticky-note titles and guide subheadings.
- **Body** (`400`, `16px`, `1.5` line-height): Main copy and `68ch` guide columns.
- **Label/Code** (`600`, `13px`, `1.5` line-height): `!bset` commands, slot stats, and Lua editors.

## Layout

Centered `1180px` container with `20px` horizontal padding (`14px` on `<= 720px`). Pure white editorial hero opens into a `32px`-rounded `#131922` dark sticky-note band (`repeat(3, minmax(0, 1fr))`), followed by pill workspace tabs, `minmax(340px, 1fr)` slot cards, and a rounded `#131922` closing footer. Guide pages use a `260px` sticky sidebar paired with a `68ch` article column.

## Elevation & Depth

Cards sit on `#ffffff` with `1px solid #ebebeb` hairlines and soft layered shadows (`0 2px 4px rgba(0,0,0,0.04), 0 4px 10px rgba(0,0,0,0.06)`). Sticky notes inside the dark band use subtle physical rotations (`-1.2deg`, `0.9deg`, `-0.8deg`) and deeper drop shadows (`0 8px 20px rgba(0,0,0,0.25)`), straightening to `0deg` on hover and mobile.

## Shapes

Pill-first controls (`999px`) across the floating navbar, workspace tabs, buttons, search bars, and filter chips; `16px` cards and sticky notes; `24px`–`32px` architectural dark bands. Callouts use full `1px` borders with soft semantic tints.

## Components

### Buttons
- **Shape:** Full pill (`999px` radius), `48px` height in hero, `38px` in toolbars.
- **Primary (`Pick ready-made tweaks`, `Auto-pack`):** `#131922` fill, `#ffffff` text, `#2b313b` hover.
- **Copy (`Copy all`, `Copy`):** `#007004` fill, `#ffffff` text, `#005803` hover.
- **Secondary / Ghost:** `#ffffff` or `#fafafa` fill with `1px solid #d4d4d4` / `#ebebeb` border.

### Chips
- **Style:** Pill (`999px`) quick-filter tags (`Raptor`, `Scavengers`, `Economy`, `Bosses`, `Defenses`) inverting to `#131922` on hover.

### Cards / Containers
- **Corner Style:** `16px` radius on `#ffffff` with `1px solid #ebebeb` border and `16px 18px` padding.
- **Sticky Notes:** Pastel mint, yellow, and lavender `16px` cards with `#131922` circle step badges.

### Inputs / Fields
- **Style:** `#fafafa` surface with `1px solid #d4d4d4` border, pill search bar (`999px`), `10px` radius Lua textareas, and `#0074e2` focus ring.

### Navigation
- **Style:** Floating centered frosted-glass pill (`rgba(255, 255, 255, 0.84)`, `backdrop-filter: blur(16px)`) with circular `BAR` badge, pill links (`#131922` active), and compact output settings pill.

## Do's and Don'ts

### Do:
- **Do** preserve all `app.js` DOM IDs, ARIA tablist roles, and `tabular-nums` slot statistics.
- **Do** keep pure `#ffffff` breathing room around the hero and workspace, reserving `#131922` for the 3-step sticky-note band, primary pills, and footer.
- **Do** keep `>= 4.5:1` text contrast across all pastel sticky notes, pills, and buttons.

### Don't:
- **Don't** reintroduce heavy royal-blue hero gradients or one-sided accent borders.
- **Don't** place kickers/eyebrows above headings or emoji characters in UI chrome.
