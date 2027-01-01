# Landscape Editor

> Build realistic rivers, stepped waterfalls, canal-style Riverwalks, sculpted mountains/hillsides, and themed scenery directly inside OpenRCT2—complete with elevation-zoned terrain styling, scenery painting, shared preset management, and full build undo.

[![Latest Release](https://img.shields.io/badge/release-v0.9220%20(Beta)-0ea5e9)](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest)
[![Download Plugin](https://img.shields.io/badge/download-landscape--editor.js-22c55e)](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest)
[![OpenRCT2 Plugin API](https://img.shields.io/badge/OpenRCT2%20API-v127-blue)](https://openrct2.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](https://github.com/JeremyRadosh/Landscape-Editor/blob/main/LICENSE)

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/hero-waterway.PNG" alt="Landscape Editor Water Features tab beside Grassy rivers and stepped waterfalls in OpenRCT2" width="760">
</p>
<p align="center">
  <em>Building styled waterways and stepped waterfalls with <strong>Landscape Editor</strong> in OpenRCT2 (v0.9220).</em>
</p>

---

## What It Does

- **Draw natural waterways or fill basins on owned land:** Sketch across flat terrain, hills, cliffs, or existing water using **Freehand Drag** or **Point-to-Point** mode, or switch to **Fill Basin** to flood any enclosed valley/canyon to your chosen water level with automatic **Natural** or **Riverwalk** shoreline styling.
- **Turn terrain drops into stepped waterfalls:** The interactive **Waterfall Construction** wizard lets you tune drop counts, **Naturalize** jaggedness (`Off` / `Low` / `High`), waterfall wall color, and **Waterfall churn**, even along steep, tight, stepped, or diagonal hillsides.
- **Sculpt graded terrain & mountains:** Select custom footprints (`1x1`–`64x64`, **Square** or **Round**, linked/unlinked **X** & **Y**), raise or lower hills smoothly with **Peak/Base Slope** grading (`10:1`–`1:1`, **Rounded Top** / **Flat Top**, **Curve** presets), **Smooth**, elevation bands (**Zones 1–4**), softened outer **Edge** blending, and **Finish & Apply Scenery** (with a prompt if you clear or leave the tab before applying).
- **Paint scenery anywhere & share unified styles:** Paint ground/walls and scattered foliage on any selected land region (with **Scenery only (leave terrain as-is)** opt-out), and customize, duplicate (**Save As...**), delete, or **Export / Import** shareable `LE1:...` style codes in the dedicated **Styles** tab with unsaved-draft protection.
- **Edit safely without guesswork:** Toggle **Highlight riverbed only** to spot gaps inside wide rivers/lakes, trim paths with the configurable **Erase** brush (`1x1`–`64x64`, Square or Round, with live drag preview), review highlighted scenery conflicts and spillover warnings before terrain changes, get clear red alert prompts if required cheats or pause settings are missing, or revert entire builds with **Undo**.

---

## Installation

1. Download **`landscape-editor.js`** from the [**Latest GitHub Release (`v0.9220`)**](https://github.com/JeremyRadosh/Landscape-Editor/releases/latest).
2. Copy **`landscape-editor.js`** into your OpenRCT2 `plugin/` directory:
   - **Windows:** `%USERPROFILE%\Documents\OpenRCT2\plugin\landscape-editor.js`
   - **macOS:** `~/Library/Application Support/OpenRCT2/plugin/landscape-editor.js`
   - **Linux:** `~/.config/OpenRCT2/plugin/landscape-editor.js`
3. Open **OpenRCT2** (single-player / latest `develop` or Plugin API v127+) and launch **Landscape Editor** from the **Map** toolbar menu.

> [!IMPORTANT]
> Enable **Disable Clearance Checks** in OpenRCT2's **Cheats** menu before building rivers with waterfalls (and unpause or enable **Build in Pause Mode** when building while paused). Landscape Editor displays a clear red alert dialog listing any missing prerequisites before modifying terrain.

---

## Features & Walkthrough

### 1. Flexible Path Drawing, Highlight Toggle & Precision Erase

- **Draw Mode (`Freehand Drag`, `Point-to-Point`, `Fill Basin`):** Drag freehand curves across the map, switch to **Point-to-Point** to click corners with a live straight-line preview (double-click the last tile to finish a chain), or pick **Fill Basin** to click inside any enclosed valley/canyon, tune the target **Water Level** live, and flood-fill it with **Natural** or **Riverwalk** shoreline styling (with a 3-way **Remove & Fill / Keep & Fill / Cancel** prompt when existing scenery is present). When using **Riverwalk** bank mode with **Freehand Drag**, **Straighten** (`Strong`, `Medium`, `Low`, `Off`) keeps canal runs crisp and right-angled.
- **Highlight riverbed only:** Toggle between previewing the full waterway footprint (riverbed + banks + edge, including any targeted diagonal bend relief corners, default) and highlighting only the riverbed water channel so missed interior gaps stand out clearly before you build.
- **Continue Drawing & Precision Erase (`1x1`–`64x64`):** Clicking **Select Path** preserves your current strokes so you can extend branches or patch sections. Switch to **Erase** (`1x1`–`64x64`, **Square** or **Round**, linked/unlinked **X** & **Y**, with live brush preview while dragging) to carve openings or trim sections cleanly—banks, riverwalks, and edges automatically re-wrap around the surviving bed.
- **Safe Scenery Overwrite Prompt & Highlight:** When your drawn footprint (riverbed, banks, and **Edge**) overlaps existing ground trees, shrubs, flowers, rocks, or ground fences, Landscape Editor highlights only the conflicting tiles and prompts **Continue / Cancel** with exact counts—while leaving coasters, paths, large buildings, existing waterfalls, and elevated roofs intact.
- **LIFO Undo & Clear:** **Undo** steps backward across both draw strokes/segments and erase actions in order; **Clear** resets the current selection after confirmation.

---

### 2. Unified Styles Tab & Built-In Presets

| Built-In Style | Terrain & Bank | Scenery & Extras |
| :--- | :--- | :--- |
| **-none-** | Bare sloped grass banks (`Edge = 0`, no bank painting) | Waterway only (no shore scenery) |
| **Grassy** | Sloped grass banks matching surrounding ground | Up to 5 Trees + 5 Shrubs & Flowers with density & weights |
| **Forest** | Dirt & grass clumps with convex rocky bank outcrops | Up to 5 Trees + 5 Shrubs & Flowers + clustered woodland scatter |
| **Rocky Shore** | Textured Rock banks & shoreline halo | Up to 5 Trees + 5 Shrubs & Flowers + rocky cluster scatter |
| **Snowy Peak** | Alpine snow & rock ground/wall styling | Up to 5 Trees + 5 Shrubs & Flowers for high-elevation zones |
| **Tropical Beach** | Smooth Sand banks & sandy beach halo | Up to 5 Palms/Trees + 5 Shrubs & Flowers + beach clusters |
| **Riverwalk** | Vertical canal walls + ground-hugging boardwalks | Selectable Wall, Path, Fence (+ colors), Bins, Lights & Benches |

- **Unified Styles Tab & Shareable Style Codes:** Switch between **Natural** and **Riverwalk** styles in one dedicated **Styles** tab to tune **Tree Density**, **Shrub Density**, ground/wall surfaces, and visual **1–5 Trees** / **1–5 Shrubs & Flowers** pickers (including stock RCT2 flower beds, palette colors, and per-item **1–5** ratio weights). Use **Save As...** to create custom variations, **Reset Default** on built-ins, **Delete** custom styles, or **Export / Import** compact `LE1:...` style codes with editable import naming and overwrite/rename protection.

<table>
  <tr>
    <td align="center"><img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-tropical-beach.PNG" alt="Tropical Beach style shoreline with palm trees, sandy banks, and cascading waterfall lake" width="380"><br><em>Tropical Beach</em></td>
    <td align="center"><img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-rocky-shore.PNG" alt="Rocky Shore style shoreline with rock texture, conifers, and multi-drop waterfalls" width="380"><br><em>Rocky Shore</em></td>
  </tr>
</table>

---

### 3. Riverwalk Canals, Riverwalk Wizard & Path Furniture

- Configure **Canal Wall**, **Footpath**, and **Fence** (with primary/secondary/tertiary color swatches) from visual preview pickers, and rasterize clean right-angle corners even on wide beds or diagonal Fill Basin rims.
- After carving a Riverwalk canal, the interactive **Riverwalk Construction** popup highlights each side and canal end cap one at a time so you can **Build**, **Undo**, or **Build All** walkways along just the edges you want.
- Automatically places spaced **Bins**, **Lights**, and **Benches** (configurable **Freq `1`–`10`**) along constructed riverwalks.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/style-riverwalk-canal.PNG" alt="Riverwalk canal built with Point-to-Point draw mode, brick boardwalks, fences, lamps, benches, and bins" width="720">
</p>
<p align="center">
  <em><strong>Riverwalk</strong> canal with right-angle corners, boardwalks, fences, lamps, benches, and bins.</em>
</p>

---

### 4. Stepped Waterfall Wizard & Terrain Safety

- Automatically detects terrain drops and river/lake mouth joins, then opens the interactive **Waterfall Construction** popup (at the same screen location remembered across **Waterfall** and **Riverwalk** wizards).
- Customize drop count, **Waterfall churn**, **Naturalize** (`Off`, `Low`, `High`), and waterfall **color** individually or via main-window defaults—with instant 1-click **Undo** (and a fresh naturalization layout on every Undo + Build cycle).
- Handles steep/diagonal hillsides, tight 1-row cliffs, narrower lower lake mouths, and sheer water-join cliffs cleanly while keeping upper water tucked inside surrounding banks, pruning detached islands, and highlighting overflow/spillover areas before modifying outside land.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/waterfall-wizard.PNG" alt="Waterfall Construction popup previewing stepped drop placement, Waterfall churn, and Naturalize controls" width="720">
</p>
<p align="center">
  <em>The interactive <strong>Waterfall Construction</strong> popup previewing drop placement, <strong>Waterfall churn</strong>, and <strong>Naturalize</strong> controls over highlighted terrain.</em>
</p>

---

### 5. Graded Terrain Sculpting & Elevation Zones

- Paint custom land selections (`1x1`–`64x64`, **Square** or **Round**, linked/unlinked **X** & **Y**), raise or lower hills smoothly with independent **Peak Slope** / **Base Slope** (`10:1`–`1:1`), **Rounded Top** / **Flat Top**, and **Curve** progression (`Gentle`, `Balanced`, `Steep`), then refine with **Smooth**.
- Enable **Zones & Styles** (click **Configure...** to set up to **4** elevation bands) and set a softened outer **Edge** band (`0`–`20` tiles) so natural terrain textures, cliff walls, and foliage blend smoothly into surrounding land when you click **Finish & Apply Scenery** (or **Done** when Zones & Styles is off). If you click **Clear** or leave the tab with unapplied scenery, a prompt lets you apply it first.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/terrain-editor.PNG" alt="Landscape Editor Terrain tab showing sculpted hills with elevation-zoned textures and foliage" width="720">
</p>
<p align="center">
  <em>Sculpting graded hills with elevation-zoned textures, softened outer <strong>Edge</strong> blending, and natural foliage on the <strong>Terrain</strong> tab.</em>
</p>

---

### 6. Scenery Painting Anywhere

- Select any region on the map (`1x1`–`64x64`), choose a **Natural** style, optionally check **Scenery only (leave terrain as-is)** or **Skip steep cliff slopes**, and click **Apply**—with safe overwrite conflict highlighting and full **Undo**.

<p align="center">
  <img src="https://raw.githubusercontent.com/JeremyRadosh/Landscape-Editor/main/docs/media/scenery-editor.PNG" alt="Landscape Editor Scenery tab painting themed foliage and ground textures onto selected terrain" width="720">
</p>
<p align="center">
  <em>Painting themed ground surfaces and clustered foliage directly onto selected land with the <strong>Scenery</strong> tab.</em>
</p>

---

### 7. Full Build Undo & Auto-Save Preferences

- **Undo** cleanly restores an entire built river or filled basin—terrain heights, water, waterfalls, churn tracks, walls, footpaths, path additions, new trees/shrubs, and any pre-existing ground scenery removed during build—for up to **3** recent builds, with an interactive multi-build picker when more than one build is on the stack.
- **Auto-save settings** preserves your River Dimensions, active Style, custom style catalog, Draw Mode, Highlight toggle, Waterfall defaults, and **Eraser Size** between OpenRCT2 sessions (including an informational heads-up if a style uses custom scenery/path objects missing from the current park).

---

## Beta Testing & Feedback

Landscape Editor is in active **public beta**. If you run into a layout edge case or have suggestions:

- Report bugs or feature requests on [**GitHub Issues**](https://github.com/JeremyRadosh/Landscape-Editor/issues).
- Helpful reports include a screenshot of the result, the Style/settings used, and (if possible) the `.park` save file.

---

## Repository, Development & Testing

- **Branch versions:** `v0.9220` across `main`, `develop`, and `experimental` (`Landscape Editor Tester v0.002`, `POIP v0.021`).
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
