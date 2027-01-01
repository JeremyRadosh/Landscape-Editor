'use strict';

// Offline regression tests for v0.9160:
// Freehand Drag vs Point-to-Point Draw Mode toggle across all river styles,
// live hover straight-line preview, double-click completion, per-segment Undo,
// 1-point stub cleanup, Erase compatibility, and UserPreferences persistence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function createHarness(W, H, sharedStore) {
    const cells = new Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            cells[y * W + x] = {
                type: 'surface',
                baseHeight: 16,
                slope: 0,
                waterHeight: 0,
                surfaceStyle: 0,
                edgeStyle: 0,
                ownership: 32,
                hasOwnership: true
            };
        }
    }
    const menuItems = {};
    const openWindows = new Map();
    let registered = null;
    let activeToolDesc = null;
    let tileSelection = { range: null, tiles: [] };
    const store = sharedStore || {};

    const ui = {
        width: 1280,
        height: 720,
        get tileSelection() { return tileSelection; },
        set tileSelection(v) { tileSelection = v; },
        get tool() {
            if (!activeToolDesc) return null;
            return {
                id: activeToolDesc.id,
                cursor: activeToolDesc.cursor,
                cancel() {
                    const prev = activeToolDesc;
                    activeToolDesc = null;
                    if (prev && typeof prev.onFinish === 'function') prev.onFinish();
                }
            };
        },
        mainViewport: { scrollTo() {} },
        activateTool(desc) { activeToolDesc = desc; },
        getWindow(cls) { return openWindows.get(cls) || null; },
        openWindow(cfg) {
            const tabIdx = cfg.tabIndex || 0;
            const list = cfg.tabs ? cfg.tabs[tabIdx].widgets.slice() : (cfg.widgets || []).slice();
            const wMap = new Map();
            list.forEach(w => { if (w.name) wMap.set(w.name, w); });
            let curTab = tabIdx;
            const win = {
                ...cfg,
                widgets: list,
                get tabIndex() { return curTab; },
                set tabIndex(v) { curTab = v; },
                findWidget(n) { return wMap.get(n) || null; },
                close() {
                    if (openWindows.get(cfg.classification) === win) openWindows.delete(cfg.classification);
                    if (typeof cfg.onClose === 'function') cfg.onClose();
                },
                bringToFront() {}
            };
            if (cfg.classification) openWindows.set(cfg.classification, win);
            return win;
        },
        showError() {},
        registerMenuItem(name, cb) { menuItems[name] = cb; }
    };

    const sandbox = {
        map: {
            size: { x: W, y: H },
            rides: [],
            getRide() { return null; },
            getTile(x, y) {
                if (x < 0 || y < 0 || x >= W || y >= H) return null;
                return {
                    numElements: 1,
                    elements: [cells[y * W + x]],
                    getElement(i) { return this.elements[i]; }
                };
            },
            getAllEntitiesOnTile() { return []; }
        },
        network: { mode: 'none' },
        cheats: { disableClearanceChecks: true },
        park: { cash: 100000 },
        objectManager: { getAllObjects() { return []; } },
        context: {
            setTimeout(f) { f(); return 1; },
            clearTimeout() {},
            setInterval() { return 1; },
            clearInterval() {},
            sharedStorage: {
                get(k) { return store[k]; },
                set(k, v) { store[k] = v; }
            },
            queryAction(n, a, cb) { if (cb) cb({ error: 0 }); },
            executeAction(n, a, cb) { if (cb) cb({ error: 0 }); }
        },
        ui,
        registerPlugin(def) { registered = def; },
        console: { log() {} }
    };

    vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(sandbox, { timeout: 30000 });
    assert(registered && typeof registered.main === 'function');
    registered.main();
    return {
        ctx: sandbox,
        menuItems,
        ui,
        getActiveTool() { return activeToolDesc; },
        selectedTilesXY() {
            return (ui.tileSelection.tiles || []).map(t => ({ x: Math.round(t.x / 32), y: Math.round(t.y / 32) }));
        }
    };
}

// 1. UI visibility across styles & UserPreferences persistence
const sharedStore = {};
{
    const h = createHarness(80, 80, sharedStore);
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    const dd = win.findWidget('drawModeDropdown');
    assert(dd, 'drawModeDropdown must exist in Build Waterway');
    assert.deepEqual(Array.from(dd.items), ['Freehand Drag', 'Point-to-Point', 'Fill Basin']);
    assert.equal(dd.selectedIndex, 0, 'Default Draw Mode must be Freehand Drag');

    // Switch to Riverwalk (alphabetical index 3) -> Draw Mode remains visible
    win.findWidget('landscapingTypeDropdown').onChange(3);
    assert.notEqual(dd.isVisible, false, 'Draw Mode dropdown must stay available in Riverwalk style');

    // Switch to Tropical Beach (alphabetical index 5) -> still available; toggle to Point-to-Point and verify persistence
    win.findWidget('landscapingTypeDropdown').onChange(5);
    dd.onChange(1);
    assert.equal(h.ctx.riverDrawModeV09160, 'point');

    const h2 = createHarness(80, 80, sharedStore);
    h2.menuItems['Landscape Editor']();
    const win2 = h2.ui.getWindow('river-waterfall-builder');
    assert.equal(h2.ctx.riverDrawModeV09160, 'point', 'Point-to-Point mode must persist via UserPreferences');
    assert.equal(win2.findWidget('drawModeDropdown').selectedIndex, 1);
}

// 2. Point-to-Point drawing: anchor, live hover preview, corner chaining, double-click finish
{
    const h = createHarness(80, 80, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    win.findWidget('drawModeDropdown').onChange(1); // Point-to-Point
    win.findWidget('selectPathButton').onClick();
    const tool = h.getActiveTool();
    assert(tool, 'Drawing tool must activate');

    // Click 1: anchor at (20, 20)
    tool.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.riverPoints.length, 1);
    assert.equal(h.ctx.riverStrokeStarts.length, 1);
    assert.equal(h.ctx.riverPointChainActiveV09160, true);
    assert(h.selectedTilesXY().some(t => t.x === 20 && t.y === 20), 'Anchor pad must be highlighted after Click 1');

    // Hover (not down) to (35, 20): preview stretches straight line without committing points
    tool.onMove({ isDown: false, mapCoords: { x: 35 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.riverPoints.length, 1, 'Hover preview must not mutate committed riverPoints');
    const hovered = h.selectedTilesXY();
    assert(hovered.some(t => t.x === 35 && t.y === 20), 'Hover preview must reach cursor tile (35,20)');
    assert(hovered.some(t => t.x === 28 && t.y === 20), 'Hover preview must span intermediate tiles along straight line');

    // Click 2: lock (35, 20) -> committed segment inside same continuous stroke
    tool.onDown({ isDown: true, mapCoords: { x: 35 * 32, y: 20 * 32 } });
    tool.onUp({ isDown: false, mapCoords: { x: 35 * 32, y: 20 * 32 } });
    assert(h.ctx.riverPoints.length >= 16, 'Click 2 must sample and lock tiles from (20,20) to (35,20)');
    assert.equal(h.ctx.riverStrokeStarts.length, 1, 'Multi-click polyline stays one continuous stroke');

    // Click 3: corner turn to (35, 32)
    tool.onMove({ isDown: false, mapCoords: { x: 35 * 32, y: 32 * 32 } });
    tool.onDown({ isDown: true, mapCoords: { x: 35 * 32, y: 32 * 32 } });
    const countAfterC3 = h.ctx.riverPoints.length;
    assert(countAfterC3 >= 28, 'Click 3 must extend polyline vertically to (35,32)');
    assert.equal(h.ctx.riverStrokeStarts.length, 1);

    // Double-click end tile (35, 32) -> finish polyline cleanly; tool remains ready for next branch
    tool.onDown({ isDown: true, mapCoords: { x: 35 * 32, y: 32 * 32 } });
    assert.equal(h.ctx.riverPointChainActiveV09160, false, 'Repeat click on anchor must finish active chain');
    assert.equal(h.ctx.riverStrokeActiveStart, -1);
    assert.equal(h.ctx.riverPoints.length, countAfterC3);

    // Toggle tool off via button -> selection remains ready to Build River
    win.findWidget('selectPathButton').onClick();
    assert.equal(h.ctx.isDrawing, false);
    assert.equal(h.ctx.riverHasBuildableSelectionV09155(), true);
}

// 3. Per-segment Undo removes only last clicked corner, and unfinished 1-point stub cleans up
{
    const h = createHarness(80, 80, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    win.findWidget('drawModeDropdown').onChange(1);
    win.findWidget('selectPathButton').onClick();
    const tool = h.getActiveTool();

    tool.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    tool.onDown({ isDown: true, mapCoords: { x: 25 * 32, y: 15 * 32 } });
    const lenSeg1 = h.ctx.riverPoints.length;
    tool.onDown({ isDown: true, mapCoords: { x: 25 * 32, y: 25 * 32 } });
    assert(h.ctx.riverPoints.length > lenSeg1);

    win.findWidget('undoButton').onClick();
    assert.equal(h.ctx.riverPoints.length, lenSeg1, 'Undo must remove only last corner segment');
    assert.equal(h.ctx.riverStrokeStarts.length, 1, 'Continuous stroke must remain buildable after segment undo');
    assert.equal(h.ctx.riverHasBuildableSelectionV09155(), true);

    // Clear, place single start click, then cancel -> 1-point stub stripped automatically
    win.findWidget('clearButton').onClick();
    const confirmWin = h.ui.getWindow(h.ctx.riverConfirmWindowClassV09147);
    assert(confirmWin, 'Confirm dialog must open on Clear');
    confirmWin.findWidget('confirmYesButton').onClick();
    assert.equal(h.ctx.riverPoints.length, 0);

    win.findWidget('selectPathButton').onClick();
    const tool2 = h.getActiveTool();
    tool2.onDown({ isDown: true, mapCoords: { x: 18 * 32, y: 18 * 32 } });
    assert.equal(h.ctx.riverPoints.length, 1);
    tool2.onDown({ isDown: true, mapCoords: { x: 18 * 32, y: 18 * 32 } }); // double-click single point
    assert.equal(h.ctx.riverPoints.length, 0, 'Double-clicking single start point must cancel stub');
    assert.equal(h.ctx.riverStrokeStarts.length, 0);
}

// 4. Riverwalk Auto-straighten applies only to Freehand Drag, never Point-to-Point
{
    const h = createHarness(80, 80, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, true, 'Auto-straighten disabled for Natural bank');
    win.findWidget('riverBankTypeDropdown').onChange(1); // Boardwalk -> Riverwalk (defaults Strong)
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, false, 'Auto-straighten enabled for Boardwalk + Freehand Drag');
    win.findWidget('drawModeDropdown').onChange(1); // Point-to-Point
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, true, 'Auto-straighten disabled for Point-to-Point');
    win.findWidget('selectPathButton').onClick();
    const tool = h.getActiveTool();

    tool.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    // Slight 1-tile vertical slope over 20 tiles -> Point-to-Point must NOT auto-straighten it
    tool.onMove({ isDown: false, mapCoords: { x: 40 * 32, y: 21 * 32 } });
    tool.onDown({ isDown: true, mapCoords: { x: 40 * 32, y: 21 * 32 } });
    tool.onDown({ isDown: true, mapCoords: { x: 40 * 32, y: 21 * 32 } });

    const bedP2P = vm.runInContext('getPaintedRiverbedTiles()', h.ctx);
    const minYP2P = Math.min(...bedP2P.map(t => t.y));
    const maxYP2P = Math.max(...bedP2P.map(t => t.y));
    assert(bedP2P.length >= 20);
    assert(maxYP2P - minYP2P + 1 > h.ctx.riverWidth, 'Point-to-Point must not auto-straighten slight diagonal stroke');

    // Switching back to Freehand Drag re-enables Auto-straighten and snaps the same path to riverWidth rows
    win.findWidget('drawModeDropdown').onChange(0);
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, false, 'Auto-straighten re-enabled for Freehand Drag');
    const bedFree = vm.runInContext('getPaintedRiverbedTiles()', h.ctx);
    const minYFree = Math.min(...bedFree.map(t => t.y));
    const maxYFree = Math.max(...bedFree.map(t => t.y));
    assert.equal(maxYFree - minYFree + 1, h.ctx.riverWidth, 'Freehand Drag + Strong must snap slight diagonal stroke to riverWidth');
}

// 5. Point-to-Point works cleanly over Erase (un-erasing crossed tiles)
{
    const h = createHarness(80, 80, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    win.findWidget('drawModeDropdown').onChange(1);
    win.findWidget('selectPathButton').onClick();
    const t1 = h.getActiveTool();
    t1.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    t1.onDown({ isDown: true, mapCoords: { x: 32 * 32, y: 20 * 32 } });
    t1.onDown({ isDown: true, mapCoords: { x: 32 * 32, y: 20 * 32 } });

    // Erase middle at (26, 20)
    win.findWidget('erasePathButton').onClick();
    const et = h.getActiveTool();
    et.onDown({ isDown: true, mapCoords: { x: 26 * 32, y: 20 * 32 } });
    et.onUp({ isDown: false, mapCoords: { x: 26 * 32, y: 20 * 32 } });
    assert(h.ctx.riverErasedTileCountV09155 > 0, 'Middle tiles erased');

    // Re-draw across erased gap using Point-to-Point
    win.findWidget('selectPathButton').onClick();
    const t2 = h.getActiveTool();
    t2.onDown({ isDown: true, mapCoords: { x: 24 * 32, y: 20 * 32 } });
    t2.onDown({ isDown: true, mapCoords: { x: 28 * 32, y: 20 * 32 } });
    t2.onDown({ isDown: true, mapCoords: { x: 28 * 32, y: 20 * 32 } });
    assert(!h.ctx.riverErasedTileSetV09155['26,20'], 'Redrawing in Point-to-Point must un-erase crossed riverbed tiles');
}

// 6 (v0.9207): Wide Boardwalk/Riverwalk (width=8) always has crisp right-angle square corners
// in both Point-to-Point mode and Freehand Drag with Straighten=Off (no circular/rounded end-caps).
{
    const h = createHarness(80, 80, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    h.ctx.riverWidth = 8;
    win.findWidget('riverBankTypeDropdown').onChange(1); // Boardwalk -> Riverwalk
    win.findWidget('drawModeDropdown').onChange(1); // Point-to-Point
    win.findWidget('selectPathButton').onClick();
    const t = h.getActiveTool();
    t.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 30 * 32 } });
    t.onDown({ isDown: true, mapCoords: { x: 35 * 32, y: 30 * 32 } });
    t.onDown({ isDown: true, mapCoords: { x: 35 * 32, y: 30 * 32 } });

    const bedP2P = vm.runInContext('getPaintedRiverbedTiles()', h.ctx);
    const minX = Math.min(...bedP2P.map(p => p.x)), maxX = Math.max(...bedP2P.map(p => p.x));
    const minY = Math.min(...bedP2P.map(p => p.y)), maxY = Math.max(...bedP2P.map(p => p.y));
    const expectedArea = (maxX - minX + 1) * (maxY - minY + 1);
    assert.equal(maxY - minY + 1, 8, 'Width-8 Boardwalk must be exactly 8 tiles wide');
    assert.equal(bedP2P.length, expectedArea, 'Point-to-Point Boardwalk must fill full rectangle with square right-angle corners (no rounded end-caps)');

    // Freehand Drag with Straighten=Off must also keep crisp square right-angle corners
    win.findWidget('drawModeDropdown').onChange(0); // Freehand Drag
    win.findWidget('riverwalkStraightenDropdown').onChange(3); // Off
    const bedOff = vm.runInContext('getPaintedRiverbedTiles()', h.ctx);
    assert.equal(bedOff.length, expectedArea, 'Freehand Straighten=Off Boardwalk must also keep square right-angle corners');
}

// 7. Fill Basin Mode (v0.9220): UI disable/rename, spill-point rejection, enclosed basin level range, Fill Basin & Undo
{
    const h = createHarness(40, 40, {});
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    win.findWidget('drawModeDropdown').onChange(2); // Fill Basin
    assert.equal(h.ctx.riverDrawModeV09160, 'basin');
    assert.equal(win.findWidget('selectPathButton').text, 'Pick Basin');
    assert.equal(win.findWidget('generateButton').text, 'Fill Basin');
    assert.equal(win.findWidget('riverWidthSpinner').isDisabled, true, 'Bed Width disabled in Fill Basin');
    assert.equal(win.findWidget('riverDepthSpinner').isDisabled, true, 'Depth disabled in Fill Basin');
    assert.equal(win.findWidget('waterfallNaturalizeDropdown').isDisabled, true, 'Waterfall Settings disabled in Fill Basin');
    assert.equal(win.findWidget('generateButton').isDisabled, true, 'Fill Basin disabled until a basin is picked');

    // Flat map (no rim) -> Pick Basin rejects cleanly with red alert dialog
    const flatRes = h.ctx.basinAnalyzeAtTileV09220(20, 20);
    assert.equal(flatRes.ok, false, 'Unenclosed flat map must be rejected');

    // Carve an enclosed 5x5 depression at (18..22, 18..22): floor baseHeight=10 (Lvl 5), rim at 14 (Lvl 7)
    for (let y = 18; y <= 22; y++) {
        for (let x = 18; x <= 22; x++) {
            const s = h.ctx.map.getTile(x, y).getElement(0);
            s.baseHeight = 10;
            s.clearanceHeight = 10;
            s.slope = 0;
        }
    }
    win.findWidget('selectPathButton').onClick(); // activate Pick Basin
    const pickTool = h.getActiveTool();
    pickTool.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert(h.ctx.basinSelectionV09220 && h.ctx.basinSelectionV09220.ok, 'Enclosed 5x5 basin must be detected');
    assert.equal(h.ctx.basinSelectionV09220.minLevel, 6, 'Min enclosed level is 6 (1 above floor 5)');
    assert.equal(h.ctx.basinSelectionV09220.maxLevel, 8, 'Max enclosed level is 8 (rim at baseHeight 16 = Lvl 8)');
    assert.equal(win.findWidget('generateButton').isDisabled, false, 'Fill Basin button enabled after valid pick');

    // Step Water Level down to 7, then back up to 8
    win.findWidget('waterLevelSpinner').onDecrement();
    assert.equal(h.ctx.basinSelectionV09220.selectedLevel, 7, 'Water Level spinner lowers basin level to 7');
    win.findWidget('waterLevelSpinner').onIncrement();
    assert.equal(h.ctx.basinSelectionV09220.selectedLevel, 8, 'Water Level spinner raises basin level to 8');

    // Execute Fill Basin -> floods all 25 tiles to Z=128 (Lvl 8) and enables Undo (with "Undo Basin" confirmation)
    win.findWidget('generateButton').onClick();
    assert.equal(h.ctx.map.getTile(20, 20).getElement(0).waterHeight, 128, 'Basin center flooded to Z=128');
    assert.equal(h.ctx.map.getTile(17, 20).getElement(0).waterHeight, 0, 'Outside rim stays dry');
    assert.equal(win.findWidget('undoRiverButton').isDisabled, false, 'Undo button enabled after Fill Basin');
    win.findWidget('undoRiverButton').onClick();
    const confirmWin = h.ui.getWindow('rwb-confirm-dialog');
    assert(confirmWin, 'Undo after Fill Basin opens confirmation dialog');
    assert.equal(confirmWin.title, 'Undo Basin', 'Confirmation dialog title must say Undo Basin');
    assert.equal(confirmWin.findWidget('confirmYesButton').text, 'Undo Basin', 'Confirmation button must say Undo Basin');
    confirmWin.findWidget('confirmYesButton').onClick();
    assert.equal(h.ctx.map.getTile(20, 20).getElement(0).waterHeight, 0, 'Undo Basin restores dry basin floor');

    // Clicking a higher bank tile (baseHeight=14, Lvl 7) inside a deeper stepped basin (floor=10, Lvl 5) still finds full range 6..8
    h.ctx.map.getTile(18, 18).getElement(0).baseHeight = 14;
    const bankPick = h.ctx.basinAnalyzeAtTileV09220(18, 18);
    assert.equal(bankPick.ok, true, 'Picking higher bank tile inside basin succeeds');
    assert.equal(bankPick.minLevel, 6, 'Backfills lower levels down to deepest floor (Lvl 6)');
    assert.equal(bankPick.maxLevel, 8, 'Preserves full rim height (Lvl 8)');

    // 8-neighbor Riverwalk edge collection fills outer diagonal corners so paths connect continuously
    const cur8 = bankPick.levels[8];
    const edge4Keys = new Set(h.ctx.basinCollectEdgeTilesV09220(cur8.tiles, cur8.tileSet, 1, false).map(t => t.key));
    const edge8Keys = new Set(h.ctx.basinCollectEdgeTilesV09220(cur8.tiles, cur8.tileSet, 1, true).map(t => t.key));
    assert.equal(edge4Keys.has('17,17'), false, '4-neighbor Natural edge omits outer diagonal corner');
    assert.equal(edge8Keys.has('17,17'), true, '8-neighbor Riverwalk edge includes outer diagonal corner (17,17)');
    assert.equal(edge8Keys.has('23,23'), true, '8-neighbor Riverwalk edge includes outer diagonal corner (23,23)');
}

console.log('PASS: point_to_point_draw_mode_tests (all 7 suites including Fill Basin passed)');
