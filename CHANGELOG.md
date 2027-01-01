# Changelog

Only verified development and release milestones are listed. A version being present on `develop` or `experimental` does **not** mean it was released from `main`.

## main branch

### v0.9220 — January 1, 2027 (Beta Release on `main`)
- Beta release promoted to `main` covering `v0.9213` through `v0.9220`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9220`.
- **Fill Basin Mode, Water Features UI Reorganization & Unified Riverwalk Naming (`v0.9220`, PR #215 / #216):**
  - Reorganized **Water Features** so **Selection** (with `Draw Mode`: **Freehand Drag**, **Point-to-Point**, **Fill Basin**) sits at the top, followed by **Dimensions**, **Bank & Style**, **Waterfall Settings**, and bottom **Fill Basin** / **Build River** + **Undo**.
  - Added **Fill Basin** mode: click inside any enclosed valley/canyon (including partway up a sloped bank, with automatic deepest-floor backfill) to detect the exact spill point, adjust **Water Level** live, review a 3-way scenery conflict prompt (**Remove & Fill** / **Keep & Fill** / **Cancel**), apply **Natural** shoreline styling or **Riverwalk** 8-neighbor corner-connected walls/paths/fences/furniture, and revert cleanly with **Undo Basin**.
  - Standardized all user-facing `"Boardwalk"` UI labels, tooltips, and the **Riverwalk Construction** wizard to **`"Riverwalk"`** while preserving saved style and `LE1:...` code compatibility.
- **Terrain UX & Performance (`v0.9217`–`v0.9219`, PR #209–#214):**
  - Optimized **Terrain** **Change Elevation** drag performance (~40–48% faster planning, 99.99% fewer `objectManager` queries via per-drag caching and dense typed buffers, status-label-only drag updates).
  - Added a dedicated full-width **`Finish & Apply Scenery`** / **`Done`** button row on the **Terrain** tab plus a Teal prompt when clicking **Clear** or leaving the tab with unapplied zone scenery.
- **Shareable Style Codes & Stock Flower Beds (`v0.9215`, PR #205 / #206):**
  - Added **Export / Import** (`LE1:...`) style codes on the **Styles** tab with editable 25-character import naming and Overwrite/Rename/Cancel collision handling.
  - Restored stock RCT2 **Gardens** flower beds (`tg1`–`tg21`) in **Shrubs & Flowers** even when the `scggardn` scenery group is not loaded.
- **Linked X/Y Brushes, Round Shapes, 64×64 Eraser & River Performance (`v0.9213`–`v0.9214`, `v0.9216`, PR #201–#208):**
  - Added linked/unlinked **X** & **Y** sizes (preserving unequal aspect ratios when re-linked), **Square** / **Round** brush shapes across **Terrain**, **Scenery**, and **Water Features** **Erase** (expanded to `64×64` with live drag preview).
  - Improved river build speed (memoized rasterization, Forest surface cache, tighter undo snapshots) and fixed stepped upper-river waterfall bare cliffs (`TC25`) and partial-runout overhang trimming (`v0.9216`).
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`); all `55` offline regression harnesses, ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9220` version check pass cleanly.

### v0.9212 — December 31, 2026 (Beta Release on `main`)
- Beta release promoted to `main` covering `v0.9200` through `v0.9212`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) and refreshed OpenRCT2 screenshots (`docs/media/*.PNG`, including new `terrain-editor.PNG` and `scenery-editor.PNG`, updated `hero-waterway.PNG`, `waterfall-wizard.PNG`, `style-riverwalk-canal.PNG`, `style-rocky-shore.PNG`, and `style-tropical-beach.PNG`, and retired `draw-preview.PNG`; closes `#171`).
- **Terrain Tab Softened Edge Width (`v0.9200`, PR #172 / #173):**
  - Added configurable **Edge** width (`0`–`20` tiles) on the **Terrain** tab to blend ground/wall textures and scenery softly outside sculpted land on **Done**, moved **Configure...** next to the **Zones & Styles** checkbox, and removed extra bottom padding on **Water Features**.
- **Waterfall Naturalization, Multi-Drop & Bank-Containment Fixes (`v0.9201`–`v0.9204`, `v0.9206`, `v0.9210`, `v0.9212`):**
  - Relaxed tight multi-drop and 1-row drop-off **Naturalize** (`Low` / `High` with multi-group juts and fresh random seed on every Undo + Build cycle), pruned detached drop islands (`TC21` / `TC22`), and allowed up to `innerRows` stepped drops while pruning exposed elevated flanks (`TC23`).
  - Fixed Water-Join sheer-cliff bridging and lateral valley spillover containment (`TC23`), eliminated Waterfall **Pool width** and aligned waterfall settings order (**Waterfall churn**, then **Naturalize**) in both windows (`v0.9210`), and trimmed protruding upper-water "ears" plus added a general 1-drop bank-containment guard (`TC24`, `v0.9212`).
- **UI Consistency, Styles Tab & Boardwalk Polish (`v0.9203`, `v0.9205`–`v0.9207`):**
  - Cleaned up the **Styles** tab (**Shrubs & Flowers**, top Tree/Shrub densities, separate groupboxes, bottom **Delete** button, 25-char editable name), unified **Boardwalk Construction** and **Waterfall Construction** wizards (**Undo** / **Build** / **Build All**, no auto-advance, 1-click Waterfall Undo), and removed double-confirmation in the **Undo River** picker.
  - Moved **Auto-straighten** to **Water Features** next to **Draw Mode** (active for **Boardwalk** + **Freehand Drag** only), fixed leftover fence removal on Boardwalk Undo, and enforced square right-angle corners on wide Riverwalk canals (`v0.9207`).
- **Red Pseudo-Modal Alert Dialog & Stacked Precondition Checks (`v0.9211`, PR #194 / #195):**
  - Replaced auto-dismissing `ui.showError` toasts everywhere with a **Bordeaux Red** pseudo-modal alert window (`rwb-alert-dialog`, `OK` required to dismiss) that stacks multiple failed prerequisites (e.g. **Game Is Paused** without *Build in Pause Mode*, **Landscape Changes Forbidden** without *Sandbox Mode*, **Single-Player Required**, and **Disable Clearance Checks Required** checked upfront on hilly **Build River** and Waterfall **Build** / **Build All**).
- **Codebase Cleanup (`v0.9208`–`v0.9209`, PR #188–#191):**
  - Removed dead legacy modal Style Editor and unused helpers, consolidated highlight-cache resets and Natural style helpers, and retired legacy test-pinned palm/density helpers (`0` unused top-level functions or globals remaining).
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`); all `55` offline regression harnesses, ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9212` version check pass cleanly.

### v0.9199 — December 27, 2026 (Beta Release on `main`)
- Major feature and rebrand release promoted to `main` for `v0.9199` (`PR #166` / `PR #167` / `PR #168` / `PR #169`), explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9199`.
- **Rebrand from Water Wizard to Landscape Editor (`v0.9195`–`v0.9199`):**
  - Renamed player-facing plugin title, menu entry, tabs, docs, repository (`JeremyRadosh/Landscape-Editor`), Project #1 (*Landscape Editor Project*), plugin file (`src/landscape-editor.js`), CI harnesses, and **Landscape Editor Tester** (`v0.002`).
  - Standardized pure-noun main window tabs (`Water Features`, `Terrain`, `Scenery`, `Styles`, `Information`) with matching top tab title headers and group box labels (`Dimensions`, `Bank & Style`, `Select Path`).
- **Terrain Tab (`v0.9175`–`v0.9194`):**
  - Added `1x1`–`64x64` additive tile **Selection** (`Select Land`, `Erase`, `Undo`, `Clear`), **Grading** with independent **Peak Slope** (`10:1`–`1:1`), **Base Slope** (`10:1`–`1:1`), **Rounded Top** / **Flat Top**, and **Curve** slope progression (`Gentle` / `Balanced` / `Steep`), **Smooth**, and full sculpt **Undo**.
  - Added **Zones & Styles** popup supporting up to `4` elevation bands (visibility toggles, natural ground/wall visual swatches, automatic cliff-band side transitions, scenery placement on **Done**) plus an on/off toggle and read-only zone summary report on the main tab.
  - Hardened mound-top divot flattening during elevation raises and strictly scoped `Smooth` and `Done` scenery placement to the active sculpt region.
- **Scenery & Unified Styles Tabs (`v0.9191`–`v0.9199`):**
  - Added the dedicated **Scenery** painting tab (`Selection` `1x1`–`64x64`, `Style` dropdown, `"Scenery only (leave terrain as-is)"` opt-out checkbox, `Skip steep cliff slopes`, overwrite conflict prompt & highlight, and full `Undo`).
  - Consolidated **Natural** (`Forest`, `Grassy`, `Rocky Shore`, `Snowy Peak`, `Tropical Beach`) and **Boardwalk** (`Riverwalk`) style editing, Ground/Wall visual swatches, **Save As...**, and **Delete** into the unified **Styles** tab, with **Unsaved Style Changes** (`Save` / `Keep Draft` / `Discard`) protection across tab switches and adequate **Terrain Surface** groupbox padding.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`); all `55` offline regression harnesses (including `terraforming_tab_tests.js` and `scenery_painting_tab_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9199` version check pass cleanly.

### v0.9174 — December 24, 2026 (Beta Hotfix Release on `main`)
- Hotfix promotion to `main` for `v0.9174` (`PR #163` / `PR #164`), explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`, Test Case 20 in `Fun_Park.park`).
- Updated [README.md](README.md) for `v0.9174`.
- **Waterfall Runout / Approach Island Pruning (`v0.9174`):**
  - Extended detached connected-component pruning in `waterfallClipStraightPlan` and contiguous-span filtering in `waterfallValidateSourceFedFaces` to cover `approach` and `runout` rows alongside middle `pool` rows, preventing disconnected single-tile islands across dry peninsulas from being highlighted or excavated during waterfall builds.
- **Shoreline Ramp Excavation in Combined River Joins (`v0.9174`):**
  - Updated `riverPlanCombinedJunctionV09008` and `riverBuildCombinedJunctionV09008` to include dry painted riverbed shoreline ramp tiles bridging flat river sections to same-level existing water, eliminating dry land dams across river mouths.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`, Test Case 20 in `Fun_Park.park`); all `53` offline regression harnesses (including `tests/harness/tc20_runout_and_mouth_join_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9174` version check pass cleanly.

### v0.9173 — December 24, 2026 (Beta Release on `main`)
- Sixth beta promotion to `main` covering `v0.9172` through `v0.9173`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9173`.
- **Built-In `-none-` Bare Waterway Style (`v0.9172`, PR #158 / PR #159):**
  - Added `-none-` to the **Style** dropdown for building bare sloped grass waterways with no shore terrain painting, no decorative edge (`Edge = 0` / `No edge halo`), and no shore vegetation or rock scenery (**Edit...** and **Delete** disabled while `-none-` is selected).
- **Targeted Diagonal Corner Relief (`v0.9173`, PR #160 / PR #161):**
  - Added `riverCollectDiagonalCornerReliefV09173` to unlock only the missing opposite diagonal outer bank corners inside `riverDepth` when a narrow diagonal bend or `45°` run gets pinched from both banks, preventing OpenRCT2 diagonal-saddle "dam" blocks while keeping straight and wider sections narrow.
  - Included those exact relief corners in the full footprint highlight preview and pre-build scenery overwrite scan, leaving **Riverwalk** and **Highlight riverbed only** mode unchanged.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`, Test Case 19 in `Fun_Park.park`); all `52` offline regression harnesses (including `tests/harness/diagonal_corner_relief_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9173` version check pass cleanly.

### v0.9171 — December 24, 2026 (Beta Hotfix Release on `main`)
- Hotfix promotion to `main` for `v0.9171`, explicitly approved by the project owner after in-game OpenRCT2 verification (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9171`.
- **Modal Pop-Up Unlock Fix Under Deferred `window.close()` (`v0.9171`):**
  - Tracked closing secondary pop-ups explicitly across `riverClosingPopupSetV09169` and added tick-level cleanup (`riverPruneClosingPopupsV09169`), fixing a bug where clicking **Save** (or **Cancel** / **Save As** / **OK**) kept main or parent window controls disabled when OpenRCT2 deferred removing the closing window handle until after the synchronous click handler.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`) for **Edit Style** Save/unlock flow; all `51` offline regression harnesses (including expanded OpenRCT2 deferred-close checks in `tests/harness/popup_modal_colour_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9171` version check pass cleanly.

### v0.9170 — December 24, 2026 (Beta Release on `main`)
- Fifth beta promotion to `main` covering `v0.9168` through `v0.9170`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9170`.
- **Modal Secondary Pop-Ups & Teal Window Palette (`v0.9169`–`v0.9170`):**
  - Made all `16` secondary pop-up window types modal by locking main window controls and canceling active draw/erase tools while open (except the brief `Processing River Selection...` progress popup so multi-stroke drawing and erasing stay uninterrupted), and locking parent pop-ups (`Edit Style`, `Undo Picker`, `Visual Picker`, `Waterfall Construction`) underneath nested child dialogs (`Save Style As`, `Visual Picker`, `Confirm`).
  - Ensured both action buttons and `[X]` title-bar closes unlock parent controls cleanly, and prevented competing missing-object notices during `Build River`.
  - Standardized all secondary pop-ups on OpenRCT2 **Teal** (`[9, 9, 9]` / `[9, 9]`, index `9`) while keeping the main **Water Wizard** window **Light Blue** (`[7, 7, 7]`).
- **TC18 Lake-Mouth Shoreline Cliffs & Full-Footprint Option A Scenery (`v0.9168`, PR #150 / PR #151):**
  - Fixed lake-mouth shoreline cliffs via sloped underwater anchors (`rwbExpandLakeMouthUnderwaterAnchorsV09168`) and shoreline berm guards, matched pre-build Option A scenery clearing to the full drawn perimeter (`getPaintedRiverbedWithMarginTiles`), and aligned fallback lake-join styling.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`); all `51` offline regression harnesses (including `popup_modal_colour_tests.js` and `tc18_lake_shore_scenery_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9170` version check pass cleanly.

### v0.9167 — December 24, 2026 (Beta Release on `main`)
- Fourth beta promotion to `main` covering `v0.9166` through `v0.9167`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) for `v0.9167`.
- **Pre-Build Scenery Overwrite Prompt, Highlight & Undo Restore (`v0.9166`–`v0.9167`, Closes #146, PR #147 / PR #148):**
  - Added pre-build scanning across the full waterway footprint (riverbed, sloped banks, and **Edge**) for removable ground-level scenery (`small_scenery` and non-waterfall/non-banner ground `wall`s).
  - Highlighted conflicting tiles on the map and presented a three-line non-truncating **Existing Scenery Conflict** confirmation (`Continue` / `Cancel`, skipped automatically when `0` conflicts exist).
  - Protected rides/tracks, footpaths, entrances, banners, large multi-tile structures, existing waterfall walls, elevated overhead scenery (`baseZ > maxGroundZ`), and any ground item sharing a protected tile so those tiles hold safely without blocking the rest of the river.
  - Added **Undo River** restoration (`removedPreExistingV09166`) with exact object, height, quadrant/edge, direction, and color fidelity plus automatic pre-commit rollback on build error or spillover cancel.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Plugin API v127`); all `49` offline regression harnesses (including new `tests/harness/scenery_overwrite_prompt_tests.js` and updated `riverwalk_bank_tests.js` & `river_undo_tests.js`), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9167` version check pass cleanly.

### v0.9165 — December 23, 2026 (Beta Release on `main`)
- Third beta promotion to `main` covering `v0.9163` through `v0.9165`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) and refreshed all 6 OpenRCT2 screenshots (`docs/media/*.PNG`) for `v0.9165` showing the compact `340x450` main window, modal **Edit Style** popup, custom **Save As...** styles, and updated river/waterfall previews.
- **Modal Edit Style Popup & Custom Styles (`v0.9163`, Closes #138, PR #141 / PR #143):**
  - Moved style configuration controls (**Edge** width, **Auto-straighten**, **Wall** / **Path** / **Fence** + colors, **Trees** & **Shrubs/Rocks** pickers, densities, and item ratios) into a dedicated modal **Edit Style** popup (`rwb-style-editor`) using isolated temporary drafts (`Save`, **Save As...**, `Cancel`, and `Reset Default` on built-ins).
  - Streamlined the main Water Wizard River tab (`340x450`) with an alphabetically sorted **Style** dropdown, **Edit...** button, and confirmation-guarded **Delete** icon button for user-created custom styles (`copiedFromId` fallback on delete).
  - Pre-populated all five built-in styles (*Forest*, *Grassy*, *Riverwalk*, *Rocky Shore*, *Tropical Beach*) with tuned defaults, migrated legacy `UserPreferences.v1` stores seamlessly, removed hardcoded style-name dependencies from logic, and added a single non-error notice when cross-park custom objects are missing.
- **Waterfall Corner & Retaining-Bank Reliability Fixes (`v0.9164`–`v0.9165`, PR #142 / PR #143):**
  - Added zero-approach topological planning fallback and L-corner 90-degree wrapping (`collectGuideAnchoredDirectDropV09164`) along 1-tile ridges, preventing unbuildable single-drop failures and protruding elbow corner blocks.
  - Guarded dry retaining banks in `waterfallPlanFinalGuardedCorners` so final corner trimming cannot lower banks below adjacent pool water levels and leave exposed water edges.
- **Test Case Custom Style Persistence (`v0.9165`, PR #142 / PR #143):**
  - Saved and restored `activeStyleId` and `activeStyleName` across `Water Wizard Tester` Test Case snapshots (pre-build and post-build) instead of reverting custom styles back to built-in defaults.
- **Verification:**
  - Owner-verified in-game in OpenRCT2 (`Test Case 17` corner waterfalls and `Grassy Spring` custom style save/load); all `48` offline regression harnesses (including `style_editor_modal_tests.js` plus `diagonal_waterfall_fallback_tests.js` & `ww_tester_bridge_tests.js` coverage), ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline verification, `main-release-docs` guard, and dynamic `v0.9165` version check pass cleanly.

### v0.9162 — December 21, 2026 (Beta Release on `main`)
- Second beta promotion to `main` covering `v0.9157` through `v0.9162`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Updated [README.md](README.md) with 6 static OpenRCT2 screenshots (`docs/media/*.PNG`, replacing animated GIFs), absolute GitHub URLs for external plugin directory rendering (`openrct2plugins.org`), clarified **Disable Clearance Checks** setup note, and refreshed walkthrough copy for public beta.
- **Highlight Riverbed Only Toggle (`v0.9162`, Closes #126, PR #127):**
  - Added a **Highlight riverbed only** checkbox inside **Build Waterway** below **Draw Mode** (`previewBedOnly` persisted in `UserPreferences.v1`) so users can switch live between full bed + banks/edge highlighting and riverbed-only highlighting to spot unselected gaps inside wide channels and lakes.
- **Enclosed Sunken Divot Normalization (`v0.9161`, Closes #124, PR #125):**
  - Extended enclosed riverbed normalization to level sunken interior ground pockets alongside bumps (`ENCLOSED DIVOT DETECTION`), preventing dry cutouts or dropped tiles inside flat sections.
- **Point-to-Point Draw Mode (`v0.9160`, Closes #121, PR #122):**
  - Added a **Draw Mode** selector (**Freehand Drag** vs. **Point-to-Point**) allowing players to click straight-line corners with a live preview segment (double-click last tile to complete), seamlessly compatible with **Erase** and **Riverwalk Auto-straighten**.
- **Shared Wizard Window Position (`v0.9159`, Closes #119, PR #120):**
  - Unified remembered screen coordinates (`(x, y)`) between **Waterfall Construction** and **Boardwalk Construction** popups so both wizards open cleanly in the same spot.
- **Waterfall & Path Reliability Fixes (`v0.9157`–`v0.9158`, Closes #112, PR #113, PR #117):**
  - Prevented phantom leapfrog waterfalls caused by stray painted-path centerline recovery (`v0.9158`).
  - Added automatic contour-following topological waterfall fallback when straight waterfall planning cliff-prunes tiles along diagonal hillsides, eliminating jutting blocks and exposed water edges (`v0.9157`).
- **Verification:**
  - All `48` offline regression harnesses, ESLint static analysis (`0` new errors), historical park lab replays, `TC04` baseline checksum verification, `main-release-docs` guard, and dynamic `v0.9162` version check pass cleanly.

### v0.9156 — December 16, 2026 (Beta Release on `main`)
- First beta-ready promotion to `main` from `v0.9080` through `v0.9156`, explicitly approved by the project owner after in-game OpenRCT2 testing (`Plugin API v127`).
- Published official `v0.9156` GitHub Release with downloadable `water-wizard.js` asset, repository topics (`openrct2`, `openrct2-plugin`, `rct2`, `javascript`), and player-first showcase [README.md](README.md).
- **Configurable Selection Erase, Continue Drawing & Unified Undo (`v0.9155`–`v0.9156`, PR #107 / PR #108, Closes #106):**
  - Added riverbed-driven **Erase** tool with configurable **Eraser Size** spinner (`1x1`–`8x8`, persisted in `UserPreferences.v1`); temporarily displays only surviving riverbed tiles while erasing so trimmed waterways cleanly re-wrap banks, Riverwalk walkways/end caps, waterfalls, and decorative edges.
  - Updated **Select River Path** to keep existing drawn strokes until **Clear** or build completion, and updated **Undo** to revert both draw and erase actions in LIFO order.
- **Unified Shoreline Styles & Scenery (`v0.9123`–`v0.9154`):**
  - Consolidated shoreline controls into **Grassy**, **Forest**, **Rocky Shore**, **Riverwalk**, and **Tropical Beach** (retired standalone Cliffs style).
  - Added unified `1`–`5` visual **Trees** & **Shrubs & Rocks** object pickers across Grassy, Forest, Rocky Shore, and Tropical Beach with custom color slots, overall tree/shrub density controls, `1`–`5` per-item relative frequency weights, non-colorable preview preservation, and clustered trees.
- **Riverwalk Canals, Boardwalks & Furniture (`v0.9125`–`v0.9139`):**
  - Added **Riverwalk** canal walls, visual Wall/Path/Fence pickers with fence color pickers, configurable **Auto-straighten** (`Strong`/`Medium`/`Low`/`Off`), interactive **Boardwalk Construction** wizard (per-side/end-cap placement), and **Bin** / **Light** / **Bench** spaced placement.
- **Waterfall Wizard, Safety & UI Upgrades (`v0.9081`–`v0.9154`):**
  - Compact OpenRCT2-native 2-tab UI with spinners, popup critical alerts, and **Auto-save settings**.
  - Interactive **Waterfall Construction** wizard with per-waterfall **Naturalize** (`Off`/`Low`/`High`), **Pool width** (`Natural`/`+1`/`+2`), **Waterfall churn**, custom colorable waterfall support, per-waterfall Undo, Option A dry-cliff rim containment, and highlighted spillover prompts with camera centering.
  - **Undo River** full-build rollback (Terrain, Water, Waterfalls, Paths, Furniture & Scenery) for up to 3 builds with visual picker and overlap guard.
- **Verification & Notes:**
  - All 41 offline regression harnesses, ESLint static analysis (`0` new errors), historical real-park replays, TC04 baseline checksum verification, and dynamic `v0.9156` version checks pass cleanly.
  - Requires **Disable Clearance Checks** enabled in OpenRCT2 Cheats when building waterfalls, boardwalks, or shore scenery; optimized direct surface updates target single-player builds.

### v0.9080 — Previous stable branch source
- Previous `main` baseline prior to the `v0.9156` beta promotion.

## [Unreleased] — develop

- *(No unreleased changes yet beyond `v0.9174`.)*

## Earlier development milestones (promoted into `main`)

### v0.9114 — earlier development baseline (PR #28)
- Promoted `experimental` to `develop` through [PR #28](../../pull/28).
- Added configurable landscaping edge width with live highlight preview and Forest/Sandy outer halo painting, Tropical Beach naming, numeric `+/-` steppers, dropdown single-select UI controls, and wider side-by-side controls.

### v0.9098 — November 23, 2026 (earlier development baseline)
- Promoted the accepted `v0.9098` `experimental` branch to `develop` through [PR #25](../../pull/25).
- In-game regression acceptance recorded for TC04, TC06, TC07 and TC08, including varied TC08 waterfall drop configurations. Closed defects [#16](../../issues/16), [#17](../../issues/17), [#9](../../issues/9) and [#23](../../issues/23).

### v0.9094 — November 22, 2026 (earlier development baseline)
- Accepted TC06 repeat-build behavior and visible completion/failure messaging; promoted through [PR #21](../../pull/21).

## Preserved rollback

- **v0.867:** historical known-good rollback retained at `backups/river-waterfall-builder-v0.867.js`. Not replaced by later releases.

Future `main` promotions must update this file and the root README as part of their pull request. Date entries and acceptance claims must be grounded in actual release evidence.
