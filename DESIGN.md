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

<!-- impeccable:design-map -->
Name: BAR Tweak Packer
Colors: primary: ink-navy #131922; secondary: brand-blue #0074e2; tertiary: emerald-ready #007004; neutral: surface-white #ffffff
Fonts: -apple-system (display, headline, title, body); ui-monospace (label)
Spacing: xs 8px, sm 12px, md 18px, lg 28px, xl 40px
Radius: sm 10px, md 16px, lg 24px, band 32px, pill 999px
North Star: "Editorial Minimalism & Tactile Sticky Notes"
Rules:
- The Monochrome Anchor Rule. Primary actions and active tabs use `#131922` ink-navy pills rather than saturated blue/orange blocks, reserving `#007004` strictly for Copy/Ready states and pastels strictly for the 3-step sticky notes.
Don't:
- Don't reintroduce heavy royal-blue hero gradients or one-sided accent borders.
- Don't place kickers/eyebrows above headings or emoji characters in UI chrome.
Do:
- Do preserve all `app.js` DOM IDs, ARIA tablist roles, and `tabular-nums` slot statistics.
- Do keep pure `#ffffff` breathing room around the hero and workspace, reserving `#131922` for the 3-step sticky-note band, primary pills, and footer.
- Do keep `>= 4.5:1` text contrast across all pastel sticky notes, pills, and buttons.
Map: app.js
Full: .impeccable/design-full.md (read a section when you need its detail)
