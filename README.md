# Landscape Editor

> Build realistic rivers, stepped waterfalls, canal-style Riverwalks, sculpted mountains/hillsides, and themed scenery directly inside OpenRCT2—complete with elevation-zoned terrain styling, scenery painting, shared preset management, and full build undo.

[![Latest Release](https://img.shields.io/badge/release-v0.9199%20(Beta)-0ea5e9)](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest)
[![Download Plugin](https://img.shields.io/badge/download-landscape--editor.js-22c55e)](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest)
[![OpenRCT2 Plugin API](https://img.shields.io/badge/OpenRCT2%20API-v127-blue)](https://openrct2.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/LICENSE)

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/hero-waterway.PNG" alt="Landscape Editor compact window and Edit Style popup beside Grassy rivers and stepped waterfalls in OpenRCT2" width="760">
</p>
<p align="center">
  <em>Building Grassy waterways and stepped waterfalls alongside the modal <strong>Edit Style</strong> popup in OpenRCT2 (v0.9171).</em>
</p>

---

## What It Does

- **Draw natural waterways on owned land:** Sketch across flat terrain, hills, cliffs, or existing water using **Freehand Drag** or **Point-to-Point** mode; **Landscape Editor** carves the riverbed, slopes the banks, fills water, and blends existing river/lake joins automatically.
- **Turn terrain drops into stepped waterfalls:** The interactive **Waterfall Construction** wizard lets you tune drop counts, **Naturalize** jaggedness, intermediate **Pool width**, waterfall wall color, and **Waterfall churn**, even along steep or diagonal hillsides.
- **Sculpt graded terrain & mountains:** Select custom footprints (`1x1`–`64x64`), raise or lower hills with **Peak/Base Slope** grading (`10:1`–`1:1`, **Rounded Top** / **Flat Top**, **Curve** presets), **Smooth**, elevation bands (**Zones 1–4**), and natural surface/scenery application on **Done**.
- **Paint scenery anywhere & manage unified styles:** Paint ground/walls and scattered foliage on any selected land region (with **Scenery only (leave terrain as-is)** opt-out), and customize, duplicate (**Save As...**), or delete styles once in the dedicated **Styles** tab with unsaved-draft protection.
- **Edit safely without guesswork:** Toggle **Highlight riverbed only** to spot gaps inside wide rivers/lakes, trim paths with the configurable **Erase** brush, review highlighted scenery conflicts and spillover warnings before terrain changes, or revert entire builds with **Undo**.

---

## Installation

1. Download **`landscape-editor.js`** from the [**Latest GitHub Release (`v0.9199`)**](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest).
2. Copy **`landscape-editor.js`** into your OpenRCT2 `plugin/` directory:
   - **Windows:** `%USERPROFILE%\Documents\OpenRCT2\plugin\landscape-editor.js`
   - **macOS:** `~/Library/Application Support/OpenRCT2/plugin/landscape-editor.js`
   - **Linux:** `~/.config/OpenRCT2/plugin/landscape-editor.js`
3. Open **OpenRCT2** (single-player / latest `develop` or Plugin API v127+) and launch **Landscape Editor** from the **Map** toolbar menu.

> [!IMPORTANT]
> Enable **Disable Clearance Checks** in OpenRCT2's **Cheats** menu before building waterfalls, Riverwalk boardwalks, or shore scenery. Landscape Editor alerts you with a popup prompt if **Disable Clearance Checks** is turned off.

---

## Features & Walkthrough

### 1. Flexible Path Drawing, Highlight Toggle & Precision Erase

- **Draw Mode (`Freehand Drag` vs. `Point-to-Point`):** Drag freehand curves across the map, or switch to **Point-to-Point** to click corners with a live straight-line preview (double-click the last tile to finish a chain).
- **Highlight riverbed only:** Toggle between previewing the full waterway footprint (riverbed + banks + edge, including any targeted diagonal bend relief corners, default) and highlighting only the riverbed water channel so missed interior gaps stand out clearly before you build.
- **Continue Drawing & Precision Erase (`1x1`–`8x8`):** Clicking **Select Path** preserves your current strokes so you can extend branches or patch sections. Switch to **Erase** (`1x1`–`8x8`) to carve openings or trim sections cleanly—banks, boardwalks, and edges automatically re-wrap around the surviving bed.
- **Safe Scenery Overwrite Prompt & Highlight:** When your drawn footprint (riverbed, banks, and **Edge**) overlaps existing ground trees, shrubs, flowers, rocks, or ground fences, Landscape Editor highlights only the conflicting tiles and prompts **Continue / Cancel** with exact counts—while leaving coasters, paths, large buildings, existing waterfalls, and elevated roofs intact.
- **LIFO Undo & Clear:** **Undo** steps backward across both draw strokes/segments and erase actions in order; **Clear** resets the current selection after confirmation.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/draw-preview.PNG" alt="Highlight riverbed only mode showing the highlighted water channel grid before building" width="720">
</p>
<p align="center">
  <em>Using <strong>Highlight riverbed only</strong> to preview the exact water channel footprint before building.</em>
</p>

---

### 2. River Styles, Modal Edit Style Popup & Custom Styles

| Built-In Style | Terrain & Bank | Scenery & Extras |
| :--- | :--- | :--- |
| **-none-** | Bare sloped grass banks (`Edge = 0`, no bank painting) | Waterway only (no shore scenery; **Edit...** and **Delete** disabled) |
| **Grassy** | Sloped grass banks matching surrounding ground | Up to 5 Trees + 5 Shrubs/Rocks with density & weights |
| **Forest** | Dirt & grass clumps with convex rocky bank outcrops | Up to 5 Trees + 5 Shrubs/Rocks + clustered woodland scatter |
| **Rocky Shore** | Textured Rock banks & shoreline halo | Up to 5 Trees + 5 Shrubs/Rocks + rocky cluster scatter |
| **Tropical Beach** | Smooth Sand banks & sandy beach halo | Up to 5 Palms/Trees + 5 Shrubs/Rocks + beach clusters |
| **Riverwalk** | Vertical canal walls + ground-hugging boardwalks | Selectable Wall, Path, Fence (+ colors), Bins, Lights & Benches |

- **Streamlined Style Selector & Custom Styles:** Pick any style from the alphabetically sorted **Style** dropdown on the compact main window, click **Edit...** to tune its **Edge** width, **Auto-straighten**, or visual **1–5** object pickers inside the modal **Edit Style** popup, or use **Save As...** to create, rename, and delete your own custom variations (e.g., *Grassy Spring*, *Riverwalk 2*). Unsaved **Edit Style** changes cancel cleanly without altering saved styles, and built-in styles include **Reset Default**.
- Every natural style shares visual **1–5 Trees** and **1–5 Shrubs & Rocks** object pickers with palette color pickers, independent **Density** (`Low` / `Medium` / `High`) dropdowns, **1–5** relative per-item weights, and clustered placement.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-tropical-beach.PNG" alt="Tropical Beach style shoreline with palm trees, sandy banks, and cascading waterfall lake" width="380"><br><em>Tropical Beach</em></td>
    <td align="center"><img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-rocky-shore.PNG" alt="Rocky Shore style shoreline with rock texture, conifers, and multi-drop waterfalls" width="380"><br><em>Rocky Shore</em></td>
  </tr>
</table>

---

### 3. Riverwalk Canals, Boardwalk Wizard & Path Furniture

- Configure **Canal Wall**, **Footpath**, and **Fence** (with primary/secondary/tertiary color swatches) from visual preview pickers, plus **Auto-straighten** (`Strong`, `Medium`, `Low`, `Off`).
- After carving a Riverwalk canal, the interactive **Boardwalk Construction** popup highlights each side and canal end cap one at a time so you can **Add**, **Skip**, or **Add All** walkways along just the edges you want.
- Automatically places spaced **Bins**, **Lights**, and **Benches** (configurable **Freq `1`–`10`**) along constructed boardwalks.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-riverwalk-canal.PNG" alt="Riverwalk canal built with Point-to-Point draw mode, brick boardwalks, fences, lamps, benches, and bins" width="720">
</p>
<p align="center">
  <em>Zig-zag <strong>Riverwalk</strong> canal drawn with <strong>Point-to-Point</strong> mode, complete with double-wide boardwalks, fences, lamps, benches, and bins.</em>
</p>

---

### 4. Stepped Waterfall Wizard & Terrain Safety

- Automatically detects terrain drops and river/lake mouth joins, then opens the interactive **Waterfall Construction** popup (at the same screen location remembered across **Waterfall** and **Boardwalk** wizards).
- Customize drop count, **Naturalize** (`Off`, `Low`, `High`), **Pool width** (`Natural`, `+1`, `+2`), **Waterfall churn**, and waterfall **color** individually or via main-window defaults—with **per-waterfall Undo** built in.
- Handles steep/diagonal hillsides and 1-tile L-corner ridges cleanly with topological waterfall routing, keeps dry retaining banks above adjacent pool water heights, levels enclosed riverbed bumps and sunken divots safely, protects dry hillsides with cliff-rim checks, and highlights overflow/spillover areas with automatic camera centering before modifying outside land.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/waterfall-wizard.PNG" alt="Waterfall Construction popup configuring a 2-drop waterfall with Wider (+1 tile/side) pool width and Low naturalize" width="720">
</p>
<p align="center">
  <em>The interactive <strong>Waterfall Construction</strong> popup previewing drop placement, <strong>Pool width</strong>, and <strong>Naturalize</strong> controls over highlighted terrain.</em>
</p>

---

### 5. Full River Build Undo & Auto-Save Preferences

- **Undo River** cleanly restores an entire built waterway—terrain heights, water, waterfalls, churn tracks, walls, footpaths, path additions, new trees/shrubs, and any pre-existing ground scenery removed during build—for up to **3** recent builds, with an interactive multi-river selector when more than one river is on the stack.
- **Auto-save settings** preserves your River Dimensions, active Style, custom style catalog, Draw Mode, Highlight toggle, Waterfall defaults, and **Eraser Size** between OpenRCT2 sessions (including an informational heads-up if a style uses custom scenery/path objects missing from the current park).

---

## Beta Testing & Feedback

Landscape Editor is in active **public beta**. If you run into a layout edge case or have suggestions:

- Report bugs or feature requests on [**GitHub Issues**](https://github.com/JeremyRadosh/Landscape-Editor/issues).
- Helpful reports include a screenshot of the result, the Style/settings used, and (if possible) the `.park` save file.

---

## Repository, Development & Testing

- **Branch versions:** `v0.9199` across `main`, `develop`, and `experimental` (`Landscape Editor Tester v0.002`, `POIP v0.021`).
- **Historical rollback:** `backups/river-waterfall-builder-v0.867.js` is preserved unchanged.
- **Standalone companion tools:**
  - [tools/poip/poip.js](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/tools/poip/poip.js) — `POIP` park object & map inspector.
  - [tools/ww-tester/ww-tester.js](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/tools/ww-tester/ww-tester.js) — `Landscape Editor Tester` for saving/replaying test cases and diagnostic logs.
- **Documentation & policies:**
  - [Product requirements](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/docs/REQUIREMENTS.md)
  - [Development standards](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/docs/DEVELOPMENT_STANDARDS.md)
  - [Branching and release policy](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/docs/BRANCHING_AND_RELEASE_POLICY.md)
  - [Testing requirements](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/docs/TESTING_REQUIREMENTS.md)
  - [Test harness and fixtures](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/tests/README.md)
  - [Release history](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/CHANGELOG.md)

`src/` contains plugin code; `tools/` contains developer utilities; `tests/` contains 55 offline regression harnesses, ESLint static analysis, `.park` fixtures, and accepted `TC04` baselines. Offline CI checks do not replace in-game OpenRCT2 acceptance.

### Release Promotion Policy

Work is developed on short-lived branches and `experimental`, verified in-game in OpenRCT2 before promotion to `develop`, and promoted into `main` only with explicit owner acceptance, passing CI checks, and updated **README.md** and **CHANGELOG.md** (enforced by `.github/workflows/main-release-docs.yml`).
