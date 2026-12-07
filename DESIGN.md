---
name: MEA Toolkit
description: A dark, violet-signaled QA control deck for Linkreator and Jarvis work.
colors:
  void: "#080b13"
  surface: "#141a29"
  surface-deep: "#111726"
  field: "#0d1220"
  control: "#1a2032"
  control-edge: "#3c455f"
  band: "#2d3354"
  band-deep: "#2d3064"
  hairline: "#252d43"
  hairline-soft: "#1d2436"
  ink: "#eef2fa"
  muted: "#98a2b8"
  ultraviolet: "#a78bfa"
  ultraviolet-deep: "#6847d9"
  ultraviolet-edge: "#9b8aff"
  focus: "#7c63f6"
  linkreator-indigo: "#7d7dff"
  jarvis-ember: "#f97316"
  jarvis-ember-deep: "#e2560f"
  doku-red: "#e8352a"
  bookmark-amber: "#f7c14a"
  signal-green: "#4ade80"
  signal-amber: "#fbbf24"
  signal-red: "#f87171"
  status-green: "#1e8a46"
  status-amber: "#a16207"
  status-blue: "#1d6fb8"
  status-red: "#b91c1c"
  status-teal: "#0e7490"
  code-well: "#0b1020"
  ai-user-bubble: "#1d2542"
typography:
  display:
    fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.12
    letterSpacing: "0.01em"
  title:
    fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.01em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "0.02em"
  mono:
    fontFamily: "ui-monospace, 'Cascadia Code', Consolas, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "7px"
  md: "8px"
  lg: "11px"
  xl: "14px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "10px"
  lg: "12px"
  xl: "14px"
  2xl: "20px"
components:
  button-secondary:
    backgroundColor: "{colors.control}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  button-primary:
    backgroundColor: "{colors.ultraviolet-deep}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  button-danger:
    backgroundColor: "#a81c1c"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  button-jarvis:
    backgroundColor: "{colors.jarvis-ember-deep}"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  button-doku:
    backgroundColor: "#c31c13"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  button-bookmark:
    backgroundColor: "#d98f0b"
    textColor: "#2a1a00"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "38px"
  input:
    backgroundColor: "{colors.field}"
    textColor: "#ffffff"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "0 12px 12px"
  panel-head:
    backgroundColor: "{colors.band-deep}"
    textColor: "#ffffff"
    rounded: "10px 10px 0 0"
    padding: "13px 14px"
  pill-scope:
    backgroundColor: "#6d3fe0"
    textColor: "#f4f0ff"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  pill-verified:
    backgroundColor: "{colors.status-green}"
    textColor: "#f0fff5"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  pill-unverified:
    backgroundColor: "{colors.status-amber}"
    textColor: "#fff8e6"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  pill-in-process:
    backgroundColor: "{colors.status-blue}"
    textColor: "#eff8ff"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  pill-rejected:
    backgroundColor: "{colors.status-red}"
    textColor: "#fff1f1"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
  pill-allowed:
    backgroundColor: "{colors.status-teal}"
    textColor: "#ecfbff"
    rounded: "{rounded.pill}"
    padding: "2px 8px"
---

# Design System: MEA Toolkit

## Overview

**Creative North Star: "The QA Control Deck"**

MEA Toolkit is a dark instrument panel for QA work. Every surface behaves like a panel in a control deck: a banded header labels it, hairline rules separate readings, and a violet signal marks the control that is active or actionable. The system is built for scanning, not browsing — 12px body type, 6.5px row rhythm, and status chips let a QA engineer read account and transaction state at arm's length in a 320px side panel.

The palette is night-shift industrial: a near-black violet canvas washed with two fixed radial glows, layered graphite cards, and one ultraviolet accent. Brand scope is carried by two fixed secondary signals — Linkreator indigo and Jarvis ember — so the user always knows which live session they are acting on. Depth is ambient rather than decorative: cards sit on the canvas with a soft shadow, while glow is reserved for state.

The voice is instrumented calm: precise, dense, quietly confident. Gradients appear only where the interface needs a pressable control or an active surface; static content stays flat. The confirmed anti-reference is the consumer-light dashboard — no white surfaces, pastel card grids, or marketing-style hero composition inside the panel.

**Key Characteristics:**
- Night-shift canvas with a fixed ultraviolet underglow; never a light theme.
- Inter only, at a dense 12px body with 6.5–7px row padding.
- Ultraviolet Signal as the sole action/state accent; its rarity is the point.
- Brand-coded scope tabs: Linkreator indigo, Jarvis ember, AI violet.
- Banded section cards, 1px hairlines, and a diamond section-break ornament.
- Semantic colors carried as dark tinted chips and banners, not bright fills.

## Colors

A near-black violet instrument panel lit by one ultraviolet signal, with ember, indigo, and semantic tints reserved for meaning.

### Primary
- **Ultraviolet Signal** (#a78bfa): the single accent. Marks active tool icons, section glyphs, selected controls, AI affordances, and link emphasis. Used sparingly on ≤10% of a screen.
- **Ultraviolet Deep** (#6847d9): the anchor of the primary button gradient and the darker edge of AI surfaces.
- **Ultraviolet Edge** (#9b8aff): the 1px border that keeps violet buttons from bleeding into the dark surface.
- **Focus Violet** (#7c63f6): focus borders on fields and the base of the 2px focus ring. This is a state color, not a decorative one.

### Secondary
- **Linkreator Indigo** (#7d7dff): scope identity for the Linkreator tab. It appears as the active border, inset ring, and 20px glow around that tab; it is never used for generic actions.

### Tertiary
- **Jarvis Ember** (#f97316): scope identity for Jarvis and the Jarvis action family.
- **Jarvis Ember Deep** (#e2560f): the gradient base for Jarvis buttons, the progress bar, and the Jarvis-ticket header band.

### Neutral
- **Void** (#080b13): the page canvas. A near-black with a violet undertone, always carrying the fixed radial underglow rather than flat black.
- **Graphite Surface** (#141a29): the resting card and panel background.
- **Deep Surface** (#111726): nested sub-panels, status banners, and recessed wells inside a card.
- **Field** (#0d1220): every text input, select, textarea, and money field.
- **Control Base** (#1a2032) and **Control Edge** (#3c455f): the bottom stop and border of the secondary button gradient.
- **Band** (#2d3354) and **Band Deep** (#2d3064): flat inner section headers and raised card-summary headers respectively.
- **Hairline** (#252d43) and **Hairline Soft** (#1d2436): card outlines and row dividers. Both are 1px; depth never comes from a thick rule.
- **Instrument Ink** (#eef2fa): primary text and icon color. Pure white is reserved for emphasis inside dark bands.
- **Muted Readout** (#98a2b8): secondary labels, counts, hints, and metadata.
- **Code Well** (#0b1020) and **AI User Bubble** (#1d2542): monospace output blocks and the user turn in AI chat.

### Semantic Signals
- **Signal Green** (#4ade80) and **Status Verified** (#1e8a46): success text and the verified pill.
- **Signal Amber** (#fbbf24) and **Status Unverified** (#a16207): warnings and the unverified pill.
- **Status In-Process** (#1d6fb8) and **Status Allowed** (#0e7490): workflow and permission states.
- **Signal Red** (#f87171) and **Status Rejected** (#b91c1c): errors, destructive actions, and the rejected pill.
- **DOKU Red** (#e8352a) and **Bookmark Amber** (#f7c14a): fixed partner identities on their own action buttons. DOKU red only ever appears on the DOKU control; bookmark amber only on the Bookmarks control.

### Named Rules
**The Signal Rarity Rule.** Ultraviolet is the only generic accent, and it occupies ≤10% of any screen. It marks state, focus, and action; it never becomes a page background or a decorative wash.

**The Brand Scope Rule.** Linkreator stays indigo, Jarvis stays ember, AI stays violet. Never repaint one brand's control in another brand's color, and never let a generic action borrow either scope color.

**The Dark Room Rule.** There is no light mode. Even success, warning, and error surfaces are translucent tints over the dark canvas, never white cards with colored borders.

## Typography

**Display Font:** Inter (with system-ui, -apple-system, "Segoe UI" fallbacks)
**Body Font:** Inter (same stack; one family does every job)
**Mono Font:** ui-monospace (Cascadia Code, Consolas) for code, mail bodies, and timers

**Character:** One family, engineered for density. Hierarchy comes from size, weight, and tracking rather than a second voice. Inter's tall x-height keeps 12px labels legible in a 320px panel; uppercase tracked headings act as panel legends; tabular numerals keep recording timers and AI costs from jittering.

### Hierarchy
- **Display** (700, 22px, 1.25, -0.01em): the AI empty-state headline only. There is no marketing hero in this system.
- **Headline** (800, 17px, 1.12, 0.01em): the wordmark and the largest in-panel labels, such as the AI scope tab.
- **Title** (700, 15px, 1.2, 0.01em): card summaries, user identity, and section-panel headers.
- **Body** (400, 12px, 1.45): labels, values, rows, and form text. The workhorse size.
- **Label** (600, 11px, 1.4, 0.02em): counts, metadata, pills, and helper text. Group headings switch to 10–12px, 600–700 weight, uppercase, and 0.06em tracking.
- **Micro** (700, 8px, 0.2em, uppercase): the "CHAT" and "IT MEA" eyebrows inside scope tabs. Never used for prose.

### Named Rules
**The One Family Rule.** Inter carries every UI role. Monospace is allowed only for code blocks, mail bodies, timers, and numeric readouts; no second display face is introduced.

**The Tabular Time Rule.** Any number that changes while the user watches — recording time, costs, counts — uses tabular numerals so the layout does not shift.

## Layout

The side panel is a single 320px-minimum column with 12px side padding and 20px bottom padding. A sticky, 14px-radius header pins the MEA brand, the "MEA Toolkit" wordmark, and the version pill to the top; the brand-switch sits directly below it as a two-column grid (Linkreator and Jarvis), with the AI Chat tab spanning both columns above them. Content cards stack with 10px gaps and no multi-column dashboard layout.

Inside a card, content is a label/value ledger: each row is 6.5px vertical padding with an 11px inline inset, the label capped at 66% width, and the value right-aligned and allowed to wrap. Section headers are either flat bands (8px × 11px padding) inside a parent card or raised 13px × 14px summaries on a standalone panel. Nested sub-panels step down to 8px radius and Deep Surface.

Density is intentionally fixed, not fluid: the panel widens but the type scale and row rhythm do not. Breakpoints only remove chrome — the header hairline drops below 350px, brand tabs tighten below 350px, price-mode labels shorten below 400px, and Jarvis ticket controls compress below 430px. Standalone console, editor, and DOKU pages reuse the same tokens on wider canvases (editor matches the panel; console and DOKU use a slightly cooler ink and a #0a0c18 canvas).

### Named Rules
**The Single Column Rule.** The side panel never becomes a grid of cards across the width. Only paired controls (environment buttons, stat tiles, 2-up fields, the bookmark grid) may sit side by side.

**The Ledger Row Rule.** Data rows are label left, value right, 1px hairline between, and never a table with vertical rules. If a row needs more than two columns, it becomes a sub-panel instead.

## Elevation & Depth

This is a layered-ambient system, not a flat one and not a glass one. The canvas is flat but lit: two fixed radial gradients (violet at the bottom-right, indigo at the bottom-left) sit behind all content. Cards rest on that canvas with a 1px hairline border and a soft, wide shadow; the header adds an inset top highlight to read as a machined surface, while raised summaries rely on the band color plus a 1px bottom rule. Glow is a state response — active tabs, hovered bookmarks, the section-break diamond, and the recording dot — never a resting decoration.

### Shadow Vocabulary
- **Card rest** (`0 10px 24px rgba(3, 5, 12, 0.32)`): every panel, card, and details block.
- **Header lift** (`0 10px 26px rgba(3, 5, 12, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.04)`): the sticky top banner.
- **Action lift** (`0 6px 16px rgba(3, 5, 12, 0.45)`): the Open Console button and other standalone actions.
- **Hover glow** (`0 8px 20px rgba(76, 52, 190, 0.28)`): bookmark tiles and violet-tinted hover states.
- **Focus ring** (`0 0 0 2px rgba(124, 99, 246, 0.22)`): fields; buttons additionally use a 2px #8b7bff outline with 2px offset.
- **Signal glow** (`0 0 10px rgba(167, 139, 250, 0.45)`): the section-break diamond and active scope rings.

### Named Rules
**The Glow Follows State Rule.** A resting surface is matte. If it glows, it is active, hovered, focused, or live. Static content never carries a colored glow.

## Shapes

The form language is rounded industrial: small radii on controls, medium radii on cards, and full pills for status. Fields take 7px, buttons 8px, nested sub-panels 8px, main cards 11px, tiles and the AI composer 12–14px, and the header 14px. Nothing rectangular exceeds 15px; 999px is reserved for pills, chips, counts, and tags. Every boundary is a 1px hairline, and the recurring ornament is a 6px square rotated 45° with a 1.5px radius — the diamond node on section breaks.

### Named Rules
**The Hairline Rule.** Panels are separated by 1px lines at most. No thick dividers, no double borders, no drop-shadow-only boundaries.

**The Diamond Break Rule.** A section break is a 1px gradient line that fades to transparent at both edges, brightens violet at center, and carries a small glowing diamond. Never substitute a plain horizontal rule or a full-width solid rule.

## Components

### Buttons
- **Shape:** 8px radius, 38px height, 12.5px/600 label with 7px icon gap.
- **Primary:** violet gradient (#7657f0 → #6847d9) with a #9b8aff border and white text. Used for the single most important action in a card.
- **Hover / Focus:** one step brighter on hover (0.15s ease); 2px #8b7bff outline with 2px offset on focus-visible.
- **Secondary:** dark graphite gradient (#20283c → #1a2032) with a #3c455f border; hover lifts to #29314a / #212840.
- **Danger:** red gradient (#dc2626 → #a81c1c) with a #e04848 border.
- **Brand actions:** Payment Simulator cherry (#d20a1a → #9b0a17), Jarvis ember (#c2410c → #b03a0a), DOKU red (#d92f25 → #c31c13), Bookmarks amber (#b45309 → #854d0e on a white label), Screenshot green (#0a7d60 → #07614a), Record red (#f05a5a → #b91c1c), Mobile preview violet (#a63cf0 → #7625d0). Each is reserved for its named action.

### Status Pills
- **Style:** inline-flex, 999px radius, 2px × 8px padding, 12px/600 text, 1px border at one step lighter than the fill.
- **Variants:** Verified green (#1e8a46), Unverified amber (#a16207), In-process blue (#1d6fb8), Rejected red (#b91c1c), Allowed teal (#0e7490). Environment and package pills use scope violet (#6d3fe0).
- **State:** color is never the only carrier — every pill keeps its text label.

### Cards / Containers
- **Corner Style:** 11px for standalone cards and details; 8px for nested sections.
- **Background:** Graphite Surface; nested areas step down to Deep Surface; generator panels use a subtle #101624 → #0c111d gradient.
- **Shadow Strategy:** the card-rest shadow from Elevation; no shadow stacking inside a card.
- **Border:** 1px Hairline; row dividers use Hairline Soft.
- **Internal Padding:** 0 12px 12px for cards; 13px × 14px for raised summaries; 6.5px × 11px for ledger rows.

### Inputs / Fields
- **Style:** Field background, 1px #2c3550 border, 7px radius, 8px × 10px padding, white text, muted placeholders. Composite fields (money, name, registration) keep the outer border and ring while the inner input goes transparent and borderless.
- **Focus:** border #7c63f6 plus a 2px rgba(124, 99, 246, 0.22) ring.
- **Error / Disabled:** errors surface as a red-bordered tinted banner below the form; disabled controls drop to 60% opacity and keep their shape.

### Scope Tabs
- **Style:** 13px-radius tabs in a two-column grid; the AI Chat tab spans both columns with a violet gradient, sheen, and spark mark.
- **States:** active scope gets its brand color as border, inset ring, and 6px/20px glow; inactive scope keeps a dimmed brand tint so it still reads as clickable rather than disabled.

### AI Composer
- **Style:** 14px box with a 1px gradient border (violet → deep violet) achieved with a padding-box/border-box double background; transparent textarea over the Code Well.
- **Focus:** 3px rgba(124, 58, 237, 0.16) outer ring; the gradient border itself does not change.
- **Behavior:** composer tools are borderless 28px buttons that surface a dark hover fill; the send control is the primary violet button.

### Bookmark Tiles
- **Style:** 12px-radius dark gradient tile with a 64px art well or a 56px violet monogram, centered 11.5px/700 label, and a 7px live-status dot in the corner.
- **States:** hover raises the tile 1px, brightens the border to violet, and adds the hover glow; live links show a glowing green dot.

### Section Break
- **Style:** 1px gradient hairline (transparent → Hairline → violet → Hairline → transparent) with a 6px diamond at center, rotated 45°, filled by a #c4b5fd → #7c5cf0 gradient, plus the signal glow.

### Jarvis Progress
- **Style:** 10px track in #232a3f, fully rounded, filled by an ember gradient (#e2560f → #b6440c) that animates width over 0.25s ease. The label row is 11px/600, value white/700.

## Do's and Don'ts

### Do:
- **Do** keep the canvas dark and the underglow fixed; the tool is used for long sessions beside a bright staging page.
- **Do** reserve ultraviolet for action, focus, and active state, and keep it under roughly 10% of any screen.
- **Do** use banded headers (Band or Band Deep) to label every card, and 1px hairlines to separate ledger rows.
- **Do** keep body text at 12px and row padding at 6.5–7px; density is the product's advantage.
- **Do** use tabular numerals for timers, counts, and costs.
- **Do** carry scope in the tabs and action families: indigo for Linkreator, ember for Jarvis, violet for AI.
- **Do** pair every semantic color with a text label or icon so status never depends on hue alone.
- **Do** keep focus-visible rings at 2px #8b7bff with 2px offset, or the 2px violet field ring.

### Don't:
- **Don't** introduce light surfaces, white cards, pastel card grids, or a marketing-style hero inside the panel — the confirmed anti-reference is the consumer-light dashboard.
- **Don't** flood a surface with violet. Beyond the sticky header and the AI scope tab, violet stays an accent, not a background.
- **Don't** repaint Linkreator indigo, Jarvis ember, or AI violet as each other, or reuse a partner red/amber outside its own control.
- **Don't** exceed 15px radius on rectangular surfaces; 999px is for pills only.
- **Don't** add a second UI typeface; monospace is limited to code, mail bodies, and timers.
- **Don't** put a colored glow on resting content; the only resting depth is the ambient black card shadow.
- **Don't** turn ledger rows into multi-column tables or vertical rule grids.
- **Don't** use pure #ffffff for muted metadata; Muted Readout carries secondary copy, white is for primary values and labels.
