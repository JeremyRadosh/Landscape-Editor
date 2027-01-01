// Offline regression tests for the v0.9191 Terraforming tab:
// - Five-tab window geometry (Water | Terraforming shovel | Scenery Painting | Styles | Info), dynamic Option B height (473 bands / 431 single / 417 off), zero overlap
// - Selection groupbox, XxY paintbrush selection, Erase, Undo, Clear (1..64)
// - Peak & Base Slope +/- spinners (1:1..50:1) + Curve preset dropdown (Very Steep..Wide Base)
// - Choice A Zones & Styles popup (On/Off Zones + Levels + Natural Style selector; Ground & Wall come from each Style in the Styles tab)
// - Mountain Smooth button (selection + entire hillside, protected obstacle anchor, clearance sync & Undo)
// - Done button placing zone scenery + clearing highlight while preserving Undo; Auto-save settings persistence
// - Rounded Top vs Flat Top (both raising mound and lowering bowl)
// - ClearanceHeight sync, hover non-thrashing, history cap, local ring containment, cliff-safe lower, obstacles & undo
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function rectsOverlap(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x &&
        a.y < b.y + b.height && a.y + a.height > b.y;
}

function createHarness(opts) {
    const mapSize = (opts && opts.mapSize) || { x: 40, y: 40 };
    const baseHeightInit = (opts && opts.baseHeight) || 14;
    const grid = new Map();
    const removedActions = [];
    const placedActions = [];

    for (let y = 0; y < mapSize.y; y++) {
        for (let x = 0; x < mapSize.x; x++) {
            grid.set(x + ',' + y, {
                x, y,
                elements: [{
                    type: 'surface',
                    baseHeight: baseHeightInit,
                    clearanceHeight: baseHeightInit,
                    slope: 0,
                    waterHeight: 0,
                    surfaceStyle: 0,
                    edgeStyle: 0,
                    hasOwnership: x >= 1 && y >= 1 && x < mapSize.x - 1 && y < mapSize.y - 1,
                    ownership: 2
                }],
                get numElements() { return this.elements.length; },
                getElement(i) { return this.elements[i]; }
            });
        }
    }

    if (opts && opts.waterTile) {
        const wt = grid.get(opts.waterTile.x + ',' + opts.waterTile.y);
        wt.elements[0].waterHeight = (baseHeightInit * 8) + 16;
    }
    if (opts && opts.pathTile) {
        const pt = grid.get(opts.pathTile.x + ',' + opts.pathTile.y);
        pt.elements.push({ type: 'footpath', baseHeight: baseHeightInit, baseZ: baseHeightInit * 8 });
    }
    if (opts && opts.treeTile) {
        const tt = grid.get(opts.treeTile.x + ',' + opts.treeTile.y);
        tt.elements.push({
            type: 'small_scenery',
            baseHeight: baseHeightInit,
            baseZ: baseHeightInit * 8,
            object: 5,
            quadrant: 0,
            direction: 1,
            primaryColour: 0,
            secondaryColour: 0,
            tertiaryColour: 0
        });
    }

    const windows = new Map();
    let activeTool = null;
    const tileSelection = { range: null, tiles: [] };
    const sharedStore = {};
    let openMenuFn = null;

    function wrapWidgets(raw) {
        return raw.map(w => Object.assign({ isVisible: true, isDisabled: false }, w));
    }

    function openWindow(desc) {
        let tabIndex = typeof desc.tabIndex === 'number' ? desc.tabIndex : 0;
        let activeWidgets = [];
        function rebuild() {
            const raw = (desc.widgets || []).concat(
                desc.tabs && desc.tabs[tabIndex] && Array.isArray(desc.tabs[tabIndex].widgets)
                    ? desc.tabs[tabIndex].widgets : []
            );
            activeWidgets = wrapWidgets(raw);
        }
        rebuild();
        const win = {
            classification: desc.classification,
            title: desc.title,
            x: 100, y: 100,
            width: desc.width, height: desc.height,
            colours: desc.colours,
            tabs: desc.tabs,
            bringToFront() {},
            get tabIndex() { return tabIndex; },
            set tabIndex(v) {
                tabIndex = v;
                rebuild();
                if (typeof desc.onTabChange === 'function') desc.onTabChange();
            },
            get widgets() { return activeWidgets; },
            findWidget(name) { return activeWidgets.find(w => w.name === name) || null; },
            close() {
                windows.delete(desc.classification);
                if (typeof desc.onClose === 'function') desc.onClose();
            }
        };
        windows.set(desc.classification, win);
        return win;
    }

    const terrainSurfaces = [
        { index: 0, identifier: 'rct2.terrain_surface.grass', name: 'Grass', baseImageId: 30001 },
        { index: 1, identifier: 'rct2.terrain_surface.sand', name: 'Sand', baseImageId: 30002 },
        { index: 3, identifier: 'rct2.terrain_surface.snow', name: 'Snow', baseImageId: 30003 },
        { index: 4, identifier: 'rct2.terrain_surface.rock', name: 'Rock', baseImageId: 30004 },
        { index: 5, identifier: 'rct2.terrain_surface.grass_clumps', name: 'Grass Clumps', baseImageId: 30005 }
    ];
    const terrainEdges = [
        { index: 0, identifier: 'rct2.terrain_edge.rock', name: 'Rock', baseImageId: 40001 },
        { index: 2, identifier: 'rct1.terrain_edge.brick', name: 'Brick', baseImageId: 40002 },
        { index: 3, identifier: 'rct2.terrain_edge.dirt', name: 'Dirt', baseImageId: 40003 }
    ];
    const smallScenery = [
        { index: 0, identifier: 'rct2.scenery_small.tcl', name: 'Larch', flags: (1 << 28) | 1, baseImageId: 85001 },
        { index: 1, identifier: 'rct2.scenery_small.tcc', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85002 },
        { index: 2, identifier: 'rct2.scenery_small.thl', name: 'Honeylocust', flags: (1 << 28) | 1, baseImageId: 85003 },
        { index: 3, identifier: 'rct2.scenery_small.tbp', name: 'Scots Pine', flags: (1 << 28) | 1, baseImageId: 85004 },
        { index: 4, identifier: 'rct2.scenery_small.tghc', name: 'Cedar', flags: (1 << 28) | 1, baseImageId: 85005 },
        { index: 5, identifier: 'rct2.scenery_small.tns', name: 'Norway Spruce', flags: (1 << 28) | 1, baseImageId: 85006 },
        { index: 6, identifier: 'rct2.scenery_small.trf2', name: 'Red Fir', flags: (1 << 28) | 1, baseImageId: 85007 },
        { index: 7, identifier: 'rct2.scenery_small.tmbj', name: 'Monkey Puzzle', flags: (1 << 28) | 1, baseImageId: 85008 },
        { index: 8, identifier: 'rct2.scenery_small.tg17', name: 'Shrub 17', flags: 1 << 10, baseImageId: 85009 },
        { index: 9, identifier: 'rct2.scenery_small.tsh0', name: 'Bush', flags: 1 << 10, baseImageId: 85010 },
        { index: 10, identifier: 'rct2.scenery_small.tsh1', name: 'Bush 1', flags: 1 << 10, baseImageId: 85011 },
        { index: 11, identifier: 'rct2.scenery_small.tsh3', name: 'Rock 3', flags: 1 << 10, baseImageId: 85012 },
        { index: 12, identifier: 'rct2.scenery_small.tsh4', name: 'Bush 4', flags: 1 << 10, baseImageId: 85013 },
        { index: 13, identifier: 'rct2.scenery_small.tjb2', name: 'Juniper', flags: 1 << 10, baseImageId: 85014 }
    ];

    const sandbox = {
        console,
        Date, Math, JSON, Number, String, Array, Object, Boolean, Error, RegExp, Set, Map,
        isNaN, isFinite, parseInt, parseFloat,
        context: {
            setTimeout: (fn) => { fn(); return 1; },
            setInterval: () => 1,
            subscribe: () => {},
            sharedStorage: {
                get: (k) => sharedStore[k],
                set: (k, v) => { sharedStore[k] = v; }
            },
            executeAction: (name, args, cb) => {
                if (name === 'smallsceneryremove') {
                    removedActions.push(args);
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) tile.elements = tile.elements.filter(e => e.type !== 'small_scenery');
                } else if (name === 'smallsceneryplace') {
                    placedActions.push(args);
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) {
                        const z = args.z > 0 ? args.z : (tile.elements[0].baseHeight * 8);
                        tile.elements.push({ type: 'small_scenery', baseZ: z, object: args.object, quadrant: args.quadrant, direction: args.direction });
                    }
                }
                if (typeof cb === 'function') cb({ error: 0 });
            },
            queryAction: (_name, _args, cb) => { if (typeof cb === 'function') cb({ error: 0 }); }
        },
        ui: {
            getWindow: (cls) => windows.get(cls) || null,
            openWindow,
            registerMenuItem: (_name, fn) => { openMenuFn = fn; },
            showError: () => {},
            tileSelection,
            activateTool: (desc) => { activeTool = desc; },
            get tool() {
                if (!activeTool) return null;
                return {
                    id: activeTool.id,
                    cancel: () => {
                        const prev = activeTool;
                        activeTool = null;
                        if (prev && typeof prev.onFinish === 'function') prev.onFinish();
                    }
                };
            }
        },
        map: {
            size: mapSize,
            getTile: (x, y) => grid.get(x + ',' + y) || null
        },
        objectManager: {
            getAllObjects: (type) => {
                if (type === 'terrain_surface') return terrainSurfaces;
                if (type === 'terrain_edge') return terrainEdges;
                if (type === 'small_scenery') return smallScenery;
                return [];
            }
        },
        ui_sharedStore: sharedStore,
        network: { mode: 'none' },
        registerPlugin: (desc) => {
            if (typeof desc.main === 'function') desc.main();
        }
    };

    vm.runInNewContext(source, sandbox);
    openMenuFn();
    return {
        ctx: sandbox,
        win: windows.get('river-waterfall-builder'),
        windows,
        grid,
        tileSelection,
        sharedStore,
        openMenu: () => openMenuFn(),
        removedActions,
        placedActions,
        getTool: () => activeTool,
        surf: (x, y) => grid.get(x + ',' + y).elements[0],
        corners: (x, y) => {
            const s = grid.get(x + ',' + y).elements[0];
            return Array.from(sandbox.rwbPhysicalCorners(s.baseHeight, s.slope));
        }
    };
}

// 1. Tab registration, boxed ALL CAPS Zone summary (473 bands / 431 single / 417 off), Choice A Zones popup, auto-save, zero overlap
{
    const h = createHarness();
    assert.equal(h.win.tabs.length, 5);
    assert.equal(h.win.tabs[1].image, 'map_gen_land');
    assert.equal(h.win.tabs[2].image, 'scenery_trees');
    assert.equal(h.win.tabs[3].image, 'paintbrush');
    h.win.tabIndex = 1;
    assert.equal(h.win.title, 'Landscape Editor - Terrain');
    assert.equal(h.win.findWidget('terraformTabTitleLabel').text, 'Terrain');
    assert.equal(h.win.height, 501, 'Bands mode Terraforming tab height must be 501');
    function assertVisibleLayoutClean(label, winRef, minY) {
        const visible = winRef.widgets.filter(w => w.isVisible !== false);
        const nonGroups = visible.filter(w => w.type !== 'groupbox');
        for (let i = 0; i < visible.length; i++) {
            const w = visible[i];
            assert(w.x >= 0 && w.x + w.width <= winRef.width, label + ' Fits X: ' + (w.name || w.text));
            assert(w.y >= minY && w.y + w.height <= winRef.height, label + ' Fits Y: ' + (w.name || w.text));
        }
        for (let i = 0; i < nonGroups.length; i++) {
            for (let j = i + 1; j < nonGroups.length; j++) {
                assert(!rectsOverlap(nonGroups[i], nonGroups[j]),
                    label + ' No overlap between ' + (nonGroups[i].name || nonGroups[i].text) + ' and ' + (nonGroups[j].name || nonGroups[j].text));
            }
        }
    }
    assertVisibleLayoutClean('MainTFBands', h.win, 43);
    assert.equal(h.win.findWidget('tfZonesMasterCheckbox').isChecked, true);
    assert.equal(h.win.findWidget('tfZoneSummaryGroupBox').text, 'Zones: 4 Active (Natural)');
    assert.equal(h.win.findWidget('tfMainZoneHdrZone').text, 'ZONE');
    assert.equal(h.win.findWidget('tfMainZoneHdrLvl').text, 'LVL');
    assert.equal(h.win.findWidget('tfMainZoneHdrTex').text, 'GROUND / WALL');
    assert.equal(h.win.findWidget('tfMainZoneHdrStyle').text, 'STYLE');
    assert.equal(h.win.findWidget('tfMainZoneRowName_0').text, 'Top:');
    assert.equal(h.win.findWidget('tfMainZoneRowLvl_0').text, '>19');
    assert.equal(h.win.findWidget('tfMainZoneRowTex_0').text, 'Snow / Rock');
    assert.equal(h.win.findWidget('tfMainZoneRowStyle_0').text, 'Snowy Peak');
    assert.equal(h.win.findWidget('tfMainZoneRowTex_1').text, 'Rock / Rock');
    assert.equal(h.win.findWidget('tfMainZoneRowStyle_1').text, 'Rocky Shore');
    assert.equal(h.win.findWidget('tfMainZoneRowTex_2').text, 'Grass Clumps / Keep');
    assert.equal(h.win.findWidget('tfMainZoneRowStyle_2').text, 'Forest');
    assert.equal(h.win.findWidget('tfMainZoneRowLvl_3').text, '<=9');
    assert.equal(h.win.findWidget('tfMainZoneRowTex_3').text, 'Keep / Keep');
    assert.equal(h.win.findWidget('tfMainZoneRowStyle_3').text, 'Grassy');
    const groups = h.win.widgets.filter(w => w.type === 'groupbox').map(g => g.text);
    assert.deepEqual(groups, ['Selection', 'Grading', 'Zones: 4 Active (Natural)', 'Sculpt Terrain']);
    // Only the summary belongs inside tfZoneSummaryGroupBox; master switch & button sit above it cleanly
    const sumBox = h.win.findWidget('tfZoneSummaryGroupBox');
    assert(h.win.findWidget('tfZonesMasterCheckbox').y < sumBox.y, 'On/Off switch sits outside summary groupbox');
    assert(h.win.findWidget('tfOpenZonesButton').y < sumBox.y, 'Zones & Styles... button sits outside summary groupbox');
    const peakSpin = h.win.findWidget('tfPeakSlopeSpinner');
    const baseSpin = h.win.findWidget('tfBaseSlopeSpinner');
    const curveDrop = h.win.findWidget('tfCurveDropdown');
    assert(peakSpin && peakSpin.type === 'spinner', 'Peak Slope must be a spinner');
    assert(baseSpin && baseSpin.type === 'spinner', 'Base Slope must be a spinner');
    assert(curveDrop && curveDrop.type === 'dropdown', 'Curve must be a dropdown');
    assert.deepEqual(Array.from(curveDrop.items), ['Very Steep', 'Steep', 'Linear', 'Gentle', 'Wide Base']);
    for (let k = 0; k < 55; k++) peakSpin.onIncrement();
    assert.equal(h.win.findWidget('tfPeakSlopeSpinner').text, '50:1', 'Peak Slope caps cleanly at 50:1');
    for (let k = 0; k < 55; k++) peakSpin.onDecrement();
    assert.equal(h.win.findWidget('tfPeakSlopeSpinner').text, '1:1', 'Peak Slope floors cleanly at 1:1');
    assert(h.win.findWidget('tfOpenZonesButton'), 'Zones & Styles button expected');
    assert.equal(h.win.findWidget('tfApplySceneryButton'), null, 'Separate Apply Scenery button must be removed (merged into Done)');
    assert(h.win.findWidget('tfDoneButton'), 'Done button expected');
    assert(h.win.findWidget('autoSaveSettingsCheckbox'), 'Auto-save settings checkbox expected on Terraforming tab');
    assert(h.win.findWidget('saveUserSettingsButton'), 'Save Now button expected on Terraforming tab');

    // Open Zones & Styles modal popup -> Choice A (no Ground/Wall swatches or Edit/Delete inside Zones), Teal [9,9,9], zero overlap
    h.win.findWidget('tfOpenZonesButton').onClick();
    const zWin = h.windows.get('rwb-tf-zones-appearance');
    assert(zWin, 'Zones & Styles modal window must open');
    assert.deepEqual(Array.from(zWin.colours), [9, 9, 9], 'Zones popup must use Teal [9,9,9]');
    assert.equal(zWin.findWidget('tfBandsZoneHeader').text, 'Zone', 'Popup headers must be Title Case (not ALL CAPS)');
    assert.equal(zWin.findWidget('tfBandsAboveHeader').text, 'Above Lvl');
    assert.equal(zWin.findWidget('tfBandsStyleHeader').text, 'Style (Styles tab)');
    assert.equal(zWin.findWidget('tfZoneBandGroundBtn_0'), null, 'Choice A omits per-zone Ground swatches from Zones popup');
    assert.equal(zWin.findWidget('tfZoneBandStyleEdit_0'), null, 'Edit Style removed from Zones popup (lives in Styles tab)');
    assert.equal(zWin.findWidget('tfZoneBandStyleDel_0'), null, 'Delete Style removed from Zones popup (lives in Styles tab)');
    assert.equal(h.win.findWidget('tfOpenZonesButton').isDisabled, true, 'Main tab locks while Zones popup is open');
    assert.equal(zWin.findWidget('tfZonesBandsCheckbox').isChecked, true);
    assert.equal(zWin.findWidget('tfZonesNaturalEdgesCheckbox').isChecked, true);
    assertVisibleLayoutClean('ZonesBands', zWin, 18);

    // Toggle off Color by Elevation -> both Zones popup (140) and Main tab (431) switch cleanly with zero overlap
    zWin.findWidget('tfZonesBandsCheckbox').onChange(false);
    assert.equal(zWin.height, 140, 'Zones popup single-style Choice A height must be 140');
    assert.equal(h.win.height, 459, 'Main tab single-style mode height must be 459');
    assertVisibleLayoutClean('MainTFSingle', h.win, 43);
    assertVisibleLayoutClean('ZonesSingle', zWin, 18);

    // Single style dropdown changes summary line cleanly (Ground & Wall read from chosen Natural Style)
    const rockySingleIdx = Array.from(zWin.findWidget('tfZoneSingleStyleDrop').items).indexOf('Rocky Shore');
    zWin.findWidget('tfZoneSingleStyleDrop').onChange(rockySingleIdx);
    assert(h.win.findWidget('tfMainSingleTexLabel').text.includes('Rock'));
    assert(h.win.findWidget('tfMainSingleStyleLabel').text.includes('Rocky Shore'));

    // Auto-save settings persists Terraforming options (including Zones & Styles) and reloads cleanly
    zWin.findWidget('tfZonesBandsCheckbox').onChange(true);
    zWin.findWidget('tfZoneBandLevelSpn_0').onIncrement(); // 20
    zWin.findWidget('tfZonesCloseBtn').onClick();
    assert.equal(h.win.findWidget('tfOpenZonesButton').isDisabled, false, 'Main window unlocks after Zones Done');

    h.win.findWidget('autoSaveSettingsCheckbox').onChange(true);
    h.win.findWidget('tfWidthSpinner').onIncrement();
    for (let k = 0; k < 14; k++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 15:1
    h.win.findWidget('tfBaseSlopeSpinner').onIncrement(); // 2:1
    h.win.findWidget('tfCurveDropdown').onChange(0); // Very Steep
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top
    const savedPayload = h.sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'];
    assert(savedPayload && savedPayload.format === 1);
    assert.equal(savedPayload.tfBrushWidth, 4);
    assert.equal(savedPayload.tfSlopeRatio, 15);
    assert.equal(savedPayload.tfBaseSlopeRatio, 2);
    assert.equal(savedPayload.tfSlopeCurve, 'very_steep');
    assert.equal(savedPayload.tfTopShape, 'flat');
    assert.equal(savedPayload.tfSingleStyleId, 'rocky');
    assert.equal(savedPayload.tfElevationBandsEnabled, true);
    assert.deepEqual(Array.from(savedPayload.tfBandLevels), [20, 13, 9]);
    assert.deepEqual(Array.from(savedPayload.tfBandStyleIds), ['snowy', 'rocky', 'forest', 'grassy']);

    // Reset globals and reload from saved settings
    h.ctx.tfBrushWidthV09175 = 1;
    h.ctx.tfSlopeRatioV09175 = 1;
    h.ctx.tfBaseSlopeRatioV09179 = 1;
    h.ctx.tfSlopeCurveV09181 = 'linear';
    h.ctx.tfSingleStyleIdV09187 = 'grassy';
    h.ctx.tfElevationBandsEnabledV09185 = false;
    h.ctx.tfBandLevelsV09185 = [19, 13, 9];
    h.ctx.tfBandStyleIdsV09187 = ['grassy', 'grassy', 'grassy', 'grassy'];
    h.ctx.loadUserSettings();
    assert.equal(h.ctx.tfBrushWidthV09175, 4);
    assert.equal(h.ctx.tfSlopeRatioV09175, 15);
    assert.equal(h.ctx.tfBaseSlopeRatioV09179, 2);
    assert.equal(h.ctx.tfSlopeCurveV09181, 'very_steep');
    assert.equal(h.ctx.tfSingleStyleIdV09187, 'rocky');
    assert.equal(h.ctx.tfElevationBandsEnabledV09185, true);
    assert.equal(h.ctx.tfBandLevelsV09185[0], 20);
    assert.deepEqual(Array.from(h.ctx.tfBandStyleIdsV09187), ['snowy', 'rocky', 'forest', 'grassy']);
}

// 2. XxY paintbrush selection (1..64 bounds), Erase, Undo, and Clear
{
    const h = createHarness({ mapSize: { x: 80, y: 80 } });
    h.win.tabIndex = 1;
    const wSpin = h.win.findWidget('tfWidthSpinner');
    const lSpin = h.win.findWidget('tfLengthSpinner');
    for (let k = 0; k < 70; k++) wSpin.onIncrement();
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '64', 'Width caps at 64');
    for (let k = 0; k < 70; k++) wSpin.onDecrement();
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '1', 'Width floors at 1');
    wSpin.onIncrement(); wSpin.onIncrement(); // 3
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '3');
    assert.equal(lSpin.text, '3');

    // Stamp 3x3 at (15, 15) and drag to (16, 15) -> 3x4 = 12 tiles
    h.win.findWidget('tfSelectLandButton').onClick();
    let tool = h.getTool();
    assert.equal(tool.id, 'river-waterfall-builder-tf-select');
    tool.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    assert.equal(h.tileSelection.tiles.length, 9);
    tool.onMove({ isDown: true, mapCoords: { x: 16 * 32, y: 15 * 32 } });
    tool.onUp({ isDown: false, mapCoords: { x: 16 * 32, y: 15 * 32 } });
    assert.equal(h.tileSelection.tiles.length, 12);

    // Erase a tile, undo erase, undo select, clear
    h.win.findWidget('tfLengthSpinner').onDecrement();
    h.win.findWidget('tfLengthSpinner').onDecrement();
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfEraseLandButton').onClick();
    tool = h.getTool();
    assert.equal(tool.id, 'river-waterfall-builder-tf-erase');
    tool.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    tool.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    assert.equal(h.tileSelection.tiles.length, 11);
    h.win.findWidget('tfUndoSelectButton').onClick();
    assert.equal(h.tileSelection.tiles.length, 12);
    h.win.findWidget('tfUndoSelectButton').onClick();
    assert.equal(h.tileSelection.tiles.length, 0);
}

// 3. Exact 3x3 +5 Rounded Top at straight 5:1->5:1 matches dome + cliff + 1-tile skirt + Ground/Wall paint + Done clears highlight
{
    const h = createHarness();
    // Set Snowy Peak Wall = Brick(2) in Styles tab, then switch Terraforming Zones to Single Snowy Peak
    h.win.tabIndex = 3;
    const snowyIdx3 = Array.from(h.win.findWidget('stylesTabStyleDropdown').items).indexOf('Snowy Peak');
    h.win.findWidget('stylesTabStyleDropdown').onChange(snowyIdx3);
    h.win.findWidget('stylesTabWallButton').onClick();
    h.windows.get('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick();
    h.win.findWidget('stylesTabSaveButton').onClick();

    h.win.tabIndex = 1;
    h.win.findWidget('tfOpenZonesButton').onClick();
    const z3Win = h.windows.get('rwb-tf-zones-appearance');
    z3Win.findWidget('tfZonesBandsCheckbox').onChange(false); // Single-style mode for Test 3
    const snowySingleIdx = Array.from(z3Win.findWidget('tfZoneSingleStyleDrop').items).indexOf('Snowy Peak');
    z3Win.findWidget('tfZoneSingleStyleDrop').onChange(snowySingleIdx);
    z3Win.findWidget('tfZonesCloseBtn').onClick();
    for (let k = 0; k < 4; k++) {
        h.win.findWidget('tfPeakSlopeSpinner').onIncrement();
        h.win.findWidget('tfBaseSlopeSpinner').onIncrement();
    }
    assert.equal(h.win.findWidget('tfPeakSlopeSpinner').text, '5:1');
    assert.equal(h.win.findWidget('tfBaseSlopeSpinner').text, '5:1');

    // Select 3x3 centered at (15,15) -> [14..16] x [14..16]
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    assert.equal(h.tileSelection.tiles.length, 9);

    // Elevate +5 via mouse drag up 50px
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    assert.equal(elev.id, 'river-waterfall-builder-tf-elevate');
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 150 } });
    // Center tile flat +5 (14 + 10 = 24)
    assert.deepEqual(h.corners(15, 15), [24, 24, 24, 24], 'Center tile must be flat +5 (24)');
    assert.equal(h.surf(15, 15).slope, 0);
    // Side tile (14, 15) slopes +4 on west edge -> +5 on east edge
    assert.deepEqual(h.corners(14, 15), [22, 22, 24, 24], 'Side edge must bevel down 1 step (+4)');
    // Corner tile (14, 14) has steep 3-corner dome [20, 22, 24, 22]
    assert.deepEqual(h.corners(14, 14), [20, 22, 24, 22], 'Corner tile must dome +3/+4/+5');
    assert((h.surf(14, 14).slope & 16) !== 0, 'Outer 3x3 corner uses steep dome slope');
    // Ring 1 skirt side tile (13, 15) slopes +1 -> 0
    assert.deepEqual(h.corners(13, 15), [14, 14, 16, 16], 'Ring 1 side skirt must slope +1 -> 0');
    // Ring 1 skirt corner tile (13, 13) has only SE corner raised +1 -> [14, 14, 16, 14]
    assert.deepEqual(h.corners(13, 13), [14, 14, 16, 14], 'Ring 1 corner skirt must bevel +1 inner corner');
    // Ring 2 untouched
    assert.deepEqual(h.corners(12, 15), [14, 14, 14, 14], 'Ring 2 must remain at ground height');
    // Snow & Brick applied to BOTH top and Ring 1 skirt, untouched outside
    assert.equal(h.surf(15, 15).surfaceStyle, 3);
    assert.equal(h.surf(13, 15).surfaceStyle, 3);
    assert.equal(h.surf(13, 13).surfaceStyle, 3);
    assert.equal(h.surf(12, 15).surfaceStyle, 0);
    assert.equal(h.surf(15, 15).edgeStyle, 2);
    assert.equal(h.surf(13, 15).edgeStyle, 2);
    assert.equal(h.surf(12, 15).edgeStyle, 0);

    // Drag back to 0 must restore cleanly before release, then drag to +5 and release to commit
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 200 } });
    assert.deepEqual(h.corners(15, 15), [14, 14, 14, 14]);
    assert.equal(h.surf(15, 15).surfaceStyle, 0);
    assert.equal(h.surf(15, 15).edgeStyle, 0);
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 150 } });
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 150 } });

    // Done clears selection highlight while keeping Undo available
    assert.equal(h.win.findWidget('tfDoneButton').isDisabled, false);
    h.win.findWidget('tfDoneButton').onClick();
    assert.equal(h.tileSelection.tiles.length, 0, 'Done must clear tile highlight');
    assert.equal(h.win.findWidget('tfDoneButton').isDisabled, true);
    assert.equal(h.win.findWidget('tfUndoBuildButton').isDisabled, false, 'Undo stays active after Done');

    // Undo restores everything cleanly (heights, slopes, ground & wall styles)
    h.win.findWidget('tfUndoBuildButton').onClick();
    assert.deepEqual(h.corners(15, 15), [14, 14, 14, 14]);
    assert.deepEqual(h.corners(13, 15), [14, 14, 14, 14]);
    assert.equal(h.surf(15, 15).surfaceStyle, 0);
    assert.equal(h.surf(13, 15).surfaceStyle, 0);
    assert.equal(h.surf(15, 15).edgeStyle, 0);
    assert.equal(h.surf(13, 15).edgeStyle, 0);
}

// 3b. Straight 2:1->2:1 at +6 applies 2:1 ratio (1 slope + 1 cliff) to EACH ring outward (Ring 1, 2, 3)
{
    const h = createHarness();
    h.win.tabIndex = 1;
    h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 2:1
    h.win.findWidget('tfBaseSlopeSpinner').onIncrement(); // 2:1
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top (+6 = 26)
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 140 } }); // +6
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 140 } });

    assert.deepEqual(h.corners(15, 15), [26, 26, 26, 26], 'Flat top +6 (26)');
    // Each ring drops 2 levels (4 in baseHeight units): Ring 1: 5->4 (24->22), Ring 2: 3->2 (20->18), Ring 3: 1->0 (16->14)
    assert.deepEqual(h.corners(13, 15), [22, 22, 24, 24], '2:1 Ring 1 must slope +5->+4 (1 cliff + 1 slope)');
    assert.deepEqual(h.corners(12, 15), [18, 18, 20, 20], '2:1 Ring 2 must slope +3->+2 (1 cliff + 1 slope)');
    assert.deepEqual(h.corners(11, 15), [14, 14, 16, 16], '2:1 Ring 3 must slope +1->0 (1 cliff + 1 slope)');
    assert.deepEqual(h.corners(10, 15), [14, 14, 14, 14], 'Ring 4 untouched');
}

// 3c. Tall pre-elevated hill (+41) raised another +14 at straight 3:1->3:1 grades ALL 19 rings down to ground without cutoff
{
    const h = createHarness({ mapSize: { x: 80, y: 80 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfPeakSlopeSpinner').onIncrement();
    h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 3:1
    h.win.findWidget('tfBaseSlopeSpinner').onIncrement();
    h.win.findWidget('tfBaseSlopeSpinner').onIncrement(); // 3:1
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top
    for (let y = 38; y <= 40; y++) {
        for (let x = 38; x <= 42; x++) {
            h.surf(x, y).baseHeight = 96; // +41 above ground 14
        }
    }
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 40 * 32, y: 39 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 40 * 32, y: 39 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } }); // +14 -> 96 + 28 = 124 (+55 above ground 14)
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });

    // Must not truncate at ring 9 (baseHeight 70): continues all 19 rings smoothly down to ground 14
    assert.deepEqual(h.corners(40, 40), [124, 124, 124, 124]);
    assert.deepEqual(h.corners(40, 40 + 9), [72, 70, 70, 72], 'Ring 9 drops to base 70');
    assert.deepEqual(h.corners(40, 40 + 10), [66, 64, 64, 66], 'Ring 10 continues cleanly beyond 9');
    assert.deepEqual(h.corners(40, 40 + 18), [18, 16, 16, 18], 'Ring 18 near ground');
    assert.deepEqual(h.corners(40, 40 + 19), [16, 14, 14, 16], 'Ring 19 tapers cleanly into flat ground 14');
    assert.deepEqual(h.corners(40, 40 + 20), [14, 14, 14, 14], 'Ground untouched outside');
}

// 3d. Concave/Convex Curves + 10:1 -> 1:1 Very Steep vs Linear vs Wide Base comparison
{
    const h = createHarness({ mapSize: { x: 50, y: 50 } });
    h.win.tabIndex = 1;
    for (let k = 0; k < 4; k++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 5:1
    assert.equal(h.win.findWidget('tfSlopeHintLabel').text, '5:1 -> 1:1 (Concave, Linear)');
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 25 * 32, y: 25 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 25 * 32, y: 25 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } }); // +14 -> 42
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });

    // Linear 5:1 -> 1:1 on +14: 14 -> 9 (32) -> 5 (24) -> 3 (20) -> 1 (16) -> 0 (14)
    assert.deepEqual(h.corners(23, 25), [32, 32, 34, 34], 'Concave Linear r=1 drops 5 (42->32, slope 34->32)');
    assert.deepEqual(h.corners(22, 25), [24, 24, 26, 26], 'Concave Linear r=2 drops 4 (32->24, slope 26->24)');
    assert.deepEqual(h.corners(21, 25), [20, 20, 22, 22], 'Concave Linear r=3 drops 2 (24->20, slope 22->20)');
    assert.deepEqual(h.corners(20, 25), [16, 16, 18, 18], 'Concave Linear r=4 drops 2 (20->16, slope 18->16)');
    assert.deepEqual(h.corners(19, 25), [14, 14, 16, 16], 'Concave Linear r=5 finishes smoothly 1:1 (16->14)');
    assert.deepEqual(h.corners(18, 25), [14, 14, 14, 14], 'Ground untouched at r=6');

    // Convex 1:1 -> 5:1 Linear
    h.win.findWidget('tfUndoBuildButton').onClick();
    for (let k = 0; k < 4; k++) {
        h.win.findWidget('tfPeakSlopeSpinner').onDecrement();
        h.win.findWidget('tfBaseSlopeSpinner').onIncrement();
    }
    assert.equal(h.win.findWidget('tfSlopeHintLabel').text, '1:1 -> 5:1 (Convex, Linear)');
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elevCvx = h.getTool();
    elevCvx.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elevCvx.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } }); // +14 -> 42
    elevCvx.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });
    assert.deepEqual(h.corners(23, 25), [40, 40, 42, 42], 'Convex r=1 smooth crown drops 1 (42->40)');
    assert.deepEqual(h.corners(22, 25), [38, 38, 40, 40], 'Convex r=2 gentle shoulder drops 1 (40->38)');

    // 10:1 -> 1:1 on +20 hill: Very Steep holds steep walls tightly (r=2 drops 8), Wide Base flares out early (r=2 drops 3)
    h.win.findWidget('tfUndoBuildButton').onClick();
    for (let k = 0; k < 9; k++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 10:1
    for (let k = 0; k < 4; k++) h.win.findWidget('tfBaseSlopeSpinner').onDecrement(); // 1:1
    h.win.findWidget('tfCurveDropdown').onChange(0); // Very Steep
    assert.equal(h.win.findWidget('tfSlopeHintLabel').text, '10:1 -> 1:1 (Concave, Very Steep)');
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elevVS = h.getTool();
    elevVS.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elevVS.onMove({ isDown: true, screenCoords: { x: 200, y: 100 } }); // +20 -> 54
    elevVS.onUp({ isDown: false, screenCoords: { x: 200, y: 100 } });
    assert.deepEqual(h.corners(23, 25), [34, 34, 36, 36], 'Very Steep r=1 drops 10 (54->34)');
    assert.deepEqual(h.corners(22, 25), [16, 16, 18, 18], 'Very Steep r=2 stays steep dropping 9 (34->16)');

    h.win.findWidget('tfUndoBuildButton').onClick();
    h.win.findWidget('tfCurveDropdown').onChange(4); // Wide Base
    assert.equal(h.win.findWidget('tfSlopeHintLabel').text, '10:1 -> 1:1 (Concave, Wide Base)');
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elevWB = h.getTool();
    elevWB.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elevWB.onMove({ isDown: true, screenCoords: { x: 200, y: 100 } }); // +20 -> 54
    elevWB.onUp({ isDown: false, screenCoords: { x: 200, y: 100 } });
    assert.deepEqual(h.corners(23, 25), [34, 34, 36, 36], 'Wide Base r=1 drops 10 (54->34)');
    assert.deepEqual(h.corners(22, 25), [28, 28, 30, 30], 'Wide Base r=2 flares out early dropping 3 (34->28)');
    assert.deepEqual(h.corners(21, 25), [24, 24, 26, 26], 'Wide Base r=3 drops 2 (28->24)');
}

// 4. 1:1 Flat Top raised +4 produces cliff-free smooth hillside across 4 rings, and lowering -4 makes symmetrical pit
{
    const h = createHarness();
    h.win.tabIndex = 1;
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } }); // +4
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });

    // Entire 3x3 flat at +4 (14 + 8 = 22)
    for (let y = 14; y <= 16; y++) {
        for (let x = 14; x <= 16; x++) {
            assert.deepEqual(h.corners(x, y), [22, 22, 22, 22], 'Flat top tile ' + x + ',' + y);
        }
    }
    // Smooth 1-step transition outwards across x=13..10 (no cliff)
    assert.deepEqual(h.corners(13, 15), [20, 20, 22, 22]);
    assert.deepEqual(h.corners(12, 15), [18, 18, 20, 20]);
    assert.deepEqual(h.corners(11, 15), [16, 16, 18, 18]);
    assert.deepEqual(h.corners(10, 15), [14, 14, 16, 16]);
    assert.deepEqual(h.corners(9, 15), [14, 14, 14, 14]);

    // Undo and test lowering -4 Rounded Top (crater/bowl) at 5:1? Check 1:1 smooth pit first
    h.win.findWidget('tfUndoBuildButton').onClick();
    h.win.findWidget('tfTopShapeDropdown').onChange(0); // Rounded Top
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elevDown = h.getTool();
    elevDown.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elevDown.onMove({ isDown: true, screenCoords: { x: 200, y: 240 } }); // -4
    elevDown.onUp({ isDown: false, screenCoords: { x: 200, y: 240 } });
    assert.deepEqual(h.corners(15, 15), [6, 6, 6, 6], 'Lowered center reaches 14 - 8 = 6');
    assert.deepEqual(h.corners(13, 15), [10, 10, 8, 8], 'Sloped crater rim tapers smoothly down toward bowl');
}

// 5. Protected obstacles (path/water) stay untouched & tree triggers Teal clear/warn modal with Undo restore
{
    const h = createHarness({
        pathTile: { x: 13, y: 15 },
        waterTile: { x: 17, y: 15 },
        treeTile: { x: 15, y: 15 }
    });
    h.win.tabIndex = 1;
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } }); // +4
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });

    // Modal Teal scenery overwrite dialog must open & revert preview until user decides
    const modal = h.windows.get('rwb-tf-scenery-overwrite');
    assert(modal, 'Scenery conflict modal must appear');
    assert.deepEqual(Array.from(modal.colours), [9, 9, 9], 'Conflict modal must use Teal palette');
    assert.equal(h.win.findWidget('tfChangeElevationButton').isDisabled, true, 'Main window must lock while modal open');
    assert.deepEqual(h.corners(15, 15), [14, 14, 14, 14], 'Preview must revert while awaiting confirm');

    // Cancel keeps tree and original terrain
    modal.findWidget('tfSceneryOverwriteCancelButton').onClick();
    assert.equal(h.removedActions.length, 0);
    assert.equal(h.grid.get('15,15').elements.length, 2, 'Tree must stay untouched after Cancel');
    assert.equal(h.win.findWidget('tfChangeElevationButton').isDisabled, false, 'Main window must unlock after Cancel');

    // Repeat and Continue -> clears tree, applies terrain, protects path & water, Undo restores tree + terrain
    assert.equal(h.getTool(), null, 'Modal popup safely cancels active elevation cursor');
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev2 = h.getTool();
    elev2.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev2.onMove({ isDown: true, screenCoords: { x: 200, y: 160 } });
    elev2.onUp({ isDown: false, screenCoords: { x: 200, y: 160 } });
    h.windows.get('rwb-tf-scenery-overwrite').findWidget('tfSceneryOverwriteContinueButton').onClick();

    assert.equal(h.removedActions.length, 1, 'Tree must be removed after Continue');
    assert.deepEqual(h.corners(15, 15), [22, 22, 22, 22], 'Sculpt applied after Continue');
    assert.deepEqual(h.corners(13, 15), [14, 14, 14, 14], 'Protected footpath tile must stay untouched');
    assert.deepEqual(h.corners(17, 15), [14, 14, 14, 14], 'Protected water tile must stay untouched');

    h.win.findWidget('tfUndoBuildButton').onClick();
    assert.deepEqual(h.corners(15, 15), [14, 14, 14, 14], 'Undo reverts terrain height');
    assert.equal(h.placedActions.length, 1, 'Undo restores cleared small_scenery tree');
}

// 8. ClearanceHeight invariant across raise/lower/undo, hover non-thrashing, and selection history cap
{
    const h = createHarness();
    h.win.tabIndex = 1;
    let rangeWrites = 0;
    let tilesWrites = 0;
    let curRange = h.tileSelection.range;
    let curTiles = h.tileSelection.tiles;
    Object.defineProperty(h.tileSelection, 'range', {
        get: () => curRange,
        set: (v) => { rangeWrites++; curRange = v; }
    });
    Object.defineProperty(h.tileSelection, 'tiles', {
        get: () => curTiles,
        set: (v) => { tilesWrites++; curTiles = v; }
    });

    // Track clearanceHeight >= baseHeight on every single setter write
    const tracked = h.surf(15, 15);
    let _bh = tracked.baseHeight;
    let _ch = tracked.clearanceHeight;
    const minObservedDiffs = [];
    Object.defineProperty(tracked, 'baseHeight', {
        get: () => _bh,
        set: (v) => { _bh = v; minObservedDiffs.push(_ch - _bh); }
    });
    Object.defineProperty(tracked, 'clearanceHeight', {
        get: () => _ch,
        set: (v) => { _ch = v; minObservedDiffs.push(_ch - _bh); }
    });

    // Hovering repeatedly on the same tile must not thrash tileSelection
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    rangeWrites = 0;
    tilesWrites = 0;
    for (let i = 0; i < 10; i++) {
        sel.onMove({ isDown: false, mapCoords: { x: 15 * 32 + i, y: 15 * 32 + i } });
    }
    assert.equal(rangeWrites, 1, 'Repeated hover inside same tile updates range once');
    assert.equal(tilesWrites, 1, 'Repeated hover clears tiles array only once');

    // Moving onto invalid map coords clears hover box once
    sel.onMove({ isDown: false, mapCoords: { x: 0, y: 0 } });
    assert.equal(curRange, null, 'Off-map hover clears range');

    // Paint and raise +12 levels, then lower on undo -> clearanceHeight must stay >= baseHeight at every write
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 80 } });
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 80 } });
    assert.equal(_bh, 38);
    assert.equal(_ch, 38, 'clearanceHeight must match raised baseHeight');
    assert(Math.min.apply(null, minObservedDiffs) >= 0, 'clearanceHeight never drops below baseHeight while raising');

    h.win.findWidget('tfDoneButton').onClick();
    // 1st Undo removes scenery placed by Done (keeping mountain); 2nd Undo reverts terrain height & clearance
    h.win.findWidget('tfUndoBuildButton').onClick();
    if (h.surf(15, 15).baseHeight !== 14) h.win.findWidget('tfUndoBuildButton').onClick();
    assert.equal(_bh, 14);
    assert.equal(_ch, 14, 'Undo restores original clearanceHeight');
    assert(Math.min.apply(null, minObservedDiffs) >= 0, 'clearanceHeight never drops below baseHeight while undoing');

    // Selection history must cap at 25 strokes
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfLengthSpinner').onDecrement();
    h.win.findWidget('tfLengthSpinner').onDecrement();
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel2 = h.getTool();
    for (let k = 0; k < 30; k++) {
        const tx = 4 + (k % 20);
        const ty = 4 + Math.floor(k / 20);
        sel2.onDown({ isDown: true, mapCoords: { x: tx * 32, y: ty * 32 } });
        sel2.onUp({ isDown: false, mapCoords: { x: tx * 32, y: ty * 32 } });
    }
    let undoCount = 0;
    while (!h.win.findWidget('tfUndoSelectButton').isDisabled) {
        h.win.findWidget('tfUndoSelectButton').onClick();
        undoCount++;
    }
    assert.equal(undoCount, 25, 'Selection stroke history must be capped at 25');
}

// 9. Local sculpt on top of a U-shaped mountain must NOT propagate across unchanged plateau to opposite ridge
{
    const h = createHarness({ mapSize: { x: 48, y: 48 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false); // Pure geometry regression without scenery dialogs
    // Set Peak 9:1, Base 1:1, Curve Steep (index 1)
    for (let i = 0; i < 8; i++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement();
    h.win.findWidget('tfCurveDropdown').onChange(1);
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 4
    h.win.findWidget('tfLengthSpinner').onIncrement(); // 4

    // Paint a U-shaped mountain footprint: left wing x=10..15 y=14..32, bridge x=10..32 y=14..18, right wing x=27..32 y=14..32
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel1 = h.getTool();
    sel1.onDown({ isDown: true, mapCoords: { x: 12 * 32, y: 16 * 32 } });
    sel1.onMove({ isDown: true, mapCoords: { x: 12 * 32, y: 30 * 32 } });
    sel1.onUp({ isDown: false, mapCoords: { x: 12 * 32, y: 30 * 32 } });
    sel1.onDown({ isDown: true, mapCoords: { x: 12 * 32, y: 16 * 32 } });
    sel1.onMove({ isDown: true, mapCoords: { x: 30 * 32, y: 16 * 32 } });
    sel1.onUp({ isDown: false, mapCoords: { x: 30 * 32, y: 16 * 32 } });
    sel1.onDown({ isDown: true, mapCoords: { x: 30 * 32, y: 16 * 32 } });
    sel1.onMove({ isDown: true, mapCoords: { x: 30 * 32, y: 30 * 32 } });
    sel1.onUp({ isDown: false, mapCoords: { x: 30 * 32, y: 30 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev1 = h.getTool();
    elev1.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev1.onMove({ isDown: true, screenCoords: { x: 200, y: 120 } }); // +18 levels
    elev1.onUp({ isDown: false, screenCoords: { x: 200, y: 120 } });
    h.win.findWidget('tfDoneButton').onClick();

    // Snapshot every tile on the right wing & right canyon & far right slope (x >= 20)
    const rightSnapshot = new Map();
    for (let y = 1; y < 47; y++) {
        for (let x = 20; x < 47; x++) {
            const s = h.surf(x, y);
            rightSnapshot.set(x + ',' + y, [s.baseHeight, s.slope, s.surfaceStyle, s.edgeStyle]);
        }
    }

    // Select a smaller patch strictly on the left wing (x=11..14, y=24..27) and raise +5 levels
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel2 = h.getTool();
    sel2.onDown({ isDown: true, mapCoords: { x: 12 * 32, y: 26 * 32 } });
    sel2.onUp({ isDown: false, mapCoords: { x: 12 * 32, y: 26 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev2 = h.getTool();
    elev2.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev2.onMove({ isDown: true, screenCoords: { x: 200, y: 150 } }); // +5 levels
    elev2.onUp({ isDown: false, screenCoords: { x: 200, y: 150 } });

    assert(h.surf(12, 26).baseHeight > 50, 'Small left-wing peak must rise');
    for (const [k, prev] of rightSnapshot.entries()) {
        const [x, y] = k.split(',').map(Number);
        const s = h.surf(x, y);
        assert.deepEqual(
            [s.baseHeight, s.slope, s.surfaceStyle, s.edgeStyle],
            prev,
            'Right mountain ridge & canyon at ' + k + ' must stay completely untouched'
        );
    }

    // 10. Selecting across plateau + lower slope and lowering -1 level shifts each corner by -1 without snapping plateau to ground
    h.win.findWidget('tfDoneButton').onClick();
    h.win.findWidget('tfUndoBuildButton').onClick(); // Back to original +18 U-mountain (plateau = 50)
    const before28_16 = h.surf(28, 22).baseHeight;
    assert.equal(h.surf(12, 22).baseHeight, 50);
    assert(h.surf(15, 22).baseHeight < 50, 'Canyon slope tile (15,22) is lower than plateau');
    const before15_22 = h.surf(15, 22).baseHeight;

    h.win.findWidget('tfSelectLandButton').onClick();
    const sel3 = h.getTool();
    sel3.onDown({ isDown: true, mapCoords: { x: 14 * 32, y: 22 * 32 } });
    sel3.onUp({ isDown: false, mapCoords: { x: 14 * 32, y: 22 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev3 = h.getTool();
    elev3.onDown({ isDown: true, screenCoords: { x: 200, y: 200 } });
    elev3.onMove({ isDown: true, screenCoords: { x: 200, y: 210 } }); // -1 level
    elev3.onUp({ isDown: false, screenCoords: { x: 200, y: 210 } });

    assert.equal(h.surf(12, 22).baseHeight, 48, 'Plateau tile inside -1 selection lowers by exactly 1 level (50->48), not to canyon floor');
    assert.equal(h.surf(15, 22).baseHeight, before15_22 - 2, 'Lower slope tile inside -1 selection lowers by 1 level cleanly');
    assert.equal(h.surf(28, 22).baseHeight, before28_16, 'Opposite ridge remains completely untouched');
}

// 11. Elevation Terrain Bands + Auto Lower-Band Cliff Walls: Zones popup edits repaint active mountain live, Done locks, Undo restores
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    // Configure Snowy Peak wall = Brick(2) in unified Styles tab so Choice A Zones inherits Snow + Brick
    h.win.tabIndex = 3;
    const snowyStIdx = Array.from(h.win.findWidget('stylesTabStyleDropdown').items).indexOf('Snowy Peak');
    h.win.findWidget('stylesTabStyleDropdown').onChange(snowyStIdx);
    h.win.findWidget('stylesTabWallButton').onClick();
    h.windows.get('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick(); // Brick
    h.win.findWidget('stylesTabSaveButton').onClick();

    // Open Zones popup and disable Natural edges
    h.win.tabIndex = 1;
    h.win.findWidget('tfPeakSlopeSpinner').onIncrement();
    h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 3:1
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top
    h.win.findWidget('tfOpenZonesButton').onClick();
    let zWin = h.windows.get('rwb-tf-zones-appearance');
    zWin.findWidget('tfZonesNaturalEdgesCheckbox').onChange(false);
    zWin.findWidget('tfZonesCloseBtn').onClick();

    // Paint 5x5 plateau at (18..22, 18..22) and raise +16 levels (ground Lvl 7 -> summit Lvl 23, baseHeight 46)
    h.win.findWidget('tfWidthSpinner').onIncrement();
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 5
    h.win.findWidget('tfLengthSpinner').onIncrement();
    h.win.findWidget('tfLengthSpinner').onIncrement(); // 5
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 140 } }); // +16 -> baseHeight 46 (Lvl 23)
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 140 } });

    assert.equal(h.surf(20, 20).surfaceStyle, 3, 'Interior summit Lvl 23 (>19) gets Snow ground');
    assert.equal(h.surf(20, 20).edgeStyle, 2, 'Interior summit keeps Snowy Peak wall Brick(2)');
    // Any Top tile whose height <= 20 OR cardinally adjacent to a High tile must receive High Wall (Rock=0) automatically!
    let foundRimLowerWall = false;
    for (let y = 14; y <= 26; y++) {
        for (let x = 14; x <= 26; x++) {
            const s = h.surf(x, y);
            if (s.surfaceStyle === 3 && s.edgeStyle === 0) foundRimLowerWall = true;
        }
    }
    assert(foundRimLowerWall, 'Top-band rim tiles closest to High band automatically adopt High band wall (Rock=0)');

    const stylesSeen = new Set();
    for (let y = 10; y <= 30; y++) {
        for (let x = 10; x <= 30; x++) {
            const s = h.surf(x, y);
            if (s.baseHeight > 14 || s.slope > 0) stylesSeen.add(s.surfaceStyle);
        }
    }
    assert(stylesSeen.has(3) && stylesSeen.has(4) && stylesSeen.has(5) && stylesSeen.has(0),
        'All 4 elevation zones (Snow, Rock, Grass Clumps, Grass) must appear on +16 mountain');

    // Re-open Zones popup BEFORE Done: raise Top threshold from 19 -> 24 -> summit repaints live from Snow(3) to Rock(4)
    h.win.findWidget('tfOpenZonesButton').onClick();
    zWin = h.windows.get('rwb-tf-zones-appearance');
    for (let i = 0; i < 5; i++) zWin.findWidget('tfZoneBandLevelSpn_0').onIncrement(); // 24
    assert.equal(h.surf(20, 20).surfaceStyle, 4, 'Raising Top threshold above summit repaints summit live to Rock');

    // Switch High zone Style live from Rocky Shore(4) to Tropical Beach (Sand=1) -> summit repaints live to Sand(1)
    const tbIdx = Array.from(zWin.findWidget('tfZoneBandStyleDrop_1').items).indexOf('Tropical Beach');
    zWin.findWidget('tfZoneBandStyleDrop_1').onChange(tbIdx);
    assert.equal(h.surf(20, 20).surfaceStyle, 1, 'Changing Band Style in Zones popup repaints active mountain live to Sand');
    zWin.findWidget('tfZonesCloseBtn').onClick();

    // Clicking Done locks the finished mountain so subsequent threshold changes do NOT touch it
    h.win.findWidget('tfDoneButton').onClick();
    h.win.findWidget('tfOpenZonesButton').onClick();
    zWin = h.windows.get('rwb-tf-zones-appearance');
    for (let i = 0; i < 10; i++) zWin.findWidget('tfZoneBandLevelSpn_0').onDecrement(); // 14
    zWin.findWidget('tfZonesCloseBtn').onClick();
    assert.equal(h.surf(20, 20).surfaceStyle, 1, 'After Done, finished mountain stays locked when band thresholds change');

    // Undo restores original pre-sculpt terrain and original styles (0) (undoing Done scenery first if placed)
    h.win.findWidget('tfUndoBuildButton').onClick();
    if (h.surf(20, 20).baseHeight !== 14) h.win.findWidget('tfUndoBuildButton').onClick();
    assert.equal(h.surf(20, 20).baseHeight, 14);
    assert.equal(h.surf(20, 20).surfaceStyle, 0);
}

// 13. Unified Natural/Boardwalk catalog: Natural styles power Terraforming (without riverwalk), Styles tab Save As / Delete & Water isolation
{
    const h = createHarness();
    const riverNames = Array.from(h.ctx.riverStylesV09163).map(s => s.id);
    assert(riverNames.includes('riverwalk'), 'Water catalog includes riverwalk');
    const tfStyles = Array.from(h.ctx.tfTerrainStylesV09187);
    assert.deepEqual(tfStyles.map(s => s.id), ['none', 'forest', 'grassy', 'rocky', 'snowy', 'tropical'],
        'Terrain zone list includes all Natural styles excluding riverwalk');
    for (const ts of tfStyles) {
        assert.equal('edgeWidth' in ts, false, 'Terrain view excludes river edgeWidth');
        assert.equal('canalWallEdgeId' in ts, false, 'Terrain view excludes canalWallEdgeId');
        assert.equal('pathSurfaceId' in ts, false, 'Terrain view excludes pathSurfaceId');
    }

    // Create custom Natural style "Alpine Woods" in unified Styles tab -> available in Terraforming Zones without changing Water activeStyle
    const origRiverWidth = h.ctx.landscapingWidth;
    const origRiverActiveId = h.ctx.activeStyleIdV09163;
    h.win.tabIndex = 3; // Styles tab
    const forestStIdx = Array.from(h.win.findWidget('stylesTabStyleDropdown').items).indexOf('Forest');
    h.win.findWidget('stylesTabStyleDropdown').onChange(forestStIdx);
    h.win.findWidget('sceneryTreeDensityDropdown').onChange(0); // low
    h.win.findWidget('stylesTabSaveAsButton').onClick();
    const saveAs = h.windows.get('rwb-style-save-as');
    saveAs.findWidget('saveAsNameBox').onChange('Alpine Woods');
    saveAs.findWidget('saveAsConfirmButton').onClick();

    const customTf = h.ctx.tfTerrainStylesV09187.find(s => s.name === 'Alpine Woods');
    assert(customTf && customTf.treeDensity === 'low' && !customTf.isBuiltIn);
    assert.equal(h.ctx.landscapingWidth, origRiverWidth, 'Water Edge width untouched when saving style in Styles tab');
    assert.equal(h.ctx.activeStyleIdV09163, origRiverActiveId, 'Water activeStyleId untouched');

    // Assign "Alpine Woods" to Mid band in Terraforming Zones, then delete it from Styles tab -> Mid band falls back to Forest!
    h.win.tabIndex = 1;
    h.win.findWidget('tfOpenZonesButton').onClick();
    const zWin = h.windows.get('rwb-tf-zones-appearance');
    const alpineZoneIdx = Array.from(zWin.findWidget('tfZoneBandStyleDrop_2').items).indexOf('Alpine Woods');
    assert(alpineZoneIdx >= 0, 'Custom Natural style appears in Terraforming Zones');
    zWin.findWidget('tfZoneBandStyleDrop_2').onChange(alpineZoneIdx);
    assert.equal(h.ctx.tfBandStyleIdsV09187[2], customTf.id);
    zWin.findWidget('tfZonesCloseBtn').onClick();

    h.win.tabIndex = 3;
    const alpineStylesIdx = Array.from(h.win.findWidget('stylesTabStyleDropdown').items).indexOf('Alpine Woods');
    h.win.findWidget('stylesTabStyleDropdown').onChange(alpineStylesIdx);
    h.win.findWidget('stylesTabDeleteButton').onClick();
    const conf = h.windows.get('rwb-confirm-dialog');
    assert(conf, 'Delete custom style in Styles tab opens confirm dialog');
    conf.findWidget('confirmYesButton').onClick();
    assert.equal(h.ctx.tfTerrainStylesV09187.some(s => s.id === customTf.id), false, 'Custom style deleted');
    assert.equal(h.ctx.tfBandStyleIdsV09187[2], 'forest', 'Mid zone falls back cleanly to Forest baseKey');
}

// 14. Apply Scenery places zone trees/shrubs only on safe slopes (skips steep &16 cliffs) and Undo removes all placed scenery cleanly
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    for (let i = 0; i < 4; i++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 5:1 Peak (creates steep cliff walls on ring 1)
    h.win.findWidget('tfBaseSlopeSpinner').onIncrement(); // 2:1 Base
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top

    // Paint 5x5 plateau so interior tiles are flat & eligible even with Top=-none-, Mid=Forest, Base=Grassy
    h.win.findWidget('tfWidthSpinner').onIncrement();
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 5
    h.win.findWidget('tfLengthSpinner').onIncrement();
    h.win.findWidget('tfLengthSpinner').onIncrement(); // 5
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 220 } }); // +8 levels -> Lvl 15 (High/Mid Forest zone + 5:1 steep ring)
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 220 } });

    // Assign Forest style to High & Mid so plateau gets lush scenery while steep (slope & 16) cliffs stay clean
    h.win.findWidget('tfOpenZonesButton').onClick();
    const zWin = h.windows.get('rwb-tf-zones-appearance');
    const forestIdx = Array.from(zWin.findWidget('tfZoneBandStyleDrop_1').items).indexOf('Forest');
    zWin.findWidget('tfZoneBandStyleDrop_1').onChange(forestIdx);
    zWin.findWidget('tfZonesCloseBtn').onClick();

    // Mark a hillside steep diagonal cliff tile (slope = 23, bit 16 set) and verify zero scenery placed until Done is clicked
    h.surf(17, 20).slope = 23;
    assert.equal(h.placedActions.length, 0, 'No scenery placed automatically during terrain drag');

    // Click Done -> automatically places zone scenery (skipping steep &16 tiles) AND clears selection cleanly
    h.win.findWidget('tfDoneButton').onClick();
    assert(h.placedActions.length > 0, 'Done must place configured zone trees/shrubs');
    assert.equal(h.tileSelection.tiles.length, 0, 'Done clears tile selection after placing scenery');
    for (const act of h.placedActions) {
        const tx = Math.floor(act.x / 32), ty = Math.floor(act.y / 32);
        const sf = h.surf(tx, ty);
        assert.equal(sf.slope & 16, 0, 'Done scenery must never place onto steep cliff tile ' + tx + ',' + ty);
        assert(!(tx === 17 && ty === 20), 'Steep (slope=23) cliff tile (17,20) must remain bare');
    }
    let countOnMap = 0;
    for (const tile of h.grid.values()) countOnMap += tile.elements.filter(e => e.type === 'small_scenery').length;
    assert(countOnMap > 0, 'Planted scenery present on map');

    // Undo once -> removes ALL planted scenery while keeping the sculpted mountain!
    h.win.findWidget('tfUndoBuildButton').onClick();
    assert.equal(h.removedActions.length, h.placedActions.length, 'Undo removes every planted scenery item');
    let countAfterUndo = 0;
    for (const tile of h.grid.values()) countAfterUndo += tile.elements.filter(e => e.type === 'small_scenery').length;
    assert.equal(countAfterUndo, 0, 'Zero planted scenery remains after Undo');
    assert.equal(h.surf(20, 20).baseHeight, 30, 'Sculpted mountain height stays intact after scenery Undo');

    // Undo second time -> reverts the sculpted mountain itself!
    h.win.findWidget('tfUndoBuildButton').onClick();
    assert.equal(h.surf(20, 20).baseHeight, 14, 'Second Undo reverts sculpted mountain height');

    // Option 1: Selecting flat land without raising and clicking Done (with non-none style) places scenery onto flat selection too!
    h.win.findWidget('tfOpenZonesButton').onClick();
    zWin.findWidget('tfZonesBandsCheckbox').onChange(false);
    const forestSingleIdx = Array.from(zWin.findWidget('tfZoneSingleStyleDrop').items).indexOf('Forest');
    zWin.findWidget('tfZoneSingleStyleDrop').onChange(forestSingleIdx);
    zWin.findWidget('tfZonesCloseBtn').onClick();
    h.win.findWidget('tfSelectLandButton').onClick();
    const selFlat = h.getTool();
    selFlat.onDown({ isDown: true, mapCoords: { x: 10 * 32, y: 10 * 32 } });
    selFlat.onUp({ isDown: false, mapCoords: { x: 10 * 32, y: 10 * 32 } });
    const prevPlaced = h.placedActions.length;
    h.win.findWidget('tfDoneButton').onClick();
    assert(h.placedActions.length > prevPlaced, 'Option 1: Done places configured scenery on un-sculpted flat selection too');
}

// 12. Smooth button softens entire mountain (selection + hillside), respects obstacles, syncs clearance, and Undoes cleanly
{
    const h = createHarness({ mapSize: { x: 40, y: 40 }, pathTile: { x: 17, y: 20 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false); // Pure Smooth terrain test without scenery overwrite modal
    for (let i = 0; i < 8; i++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 9:1
    for (let i = 0; i < 8; i++) h.win.findWidget('tfBaseSlopeSpinner').onIncrement(); // 9:1
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top

    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 180 } }); // +12 -> baseHeight 38
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 180 } });
    assert.deepEqual(h.corners(20, 20), [38, 38, 38, 38]);
    assert.equal(h.surf(20, 20).baseHeight, 38);
    // Ring 1 tile (22, 20) drops sharply at 9:1 (38 -> 20)
    const beforeCliff22 = h.surf(22, 20).baseHeight;
    assert(beforeCliff22 <= 22, 'Before Smooth, Ring 1 at 9:1 has sheer drop');

    // Click Smooth -> applies across selection + entire hillside
    const smoothBtn = h.win.findWidget('tfSmoothButton');
    assert(smoothBtn && !smoothBtn.isDisabled, 'Smooth button must be enabled');
    smoothBtn.onClick();

    // Peak edges & hillside soften (summit eases down slightly, sheer Ring 1 cliff eases upward into slope, protected path stays intact)
    assert(h.surf(20, 20).baseHeight <= 38 && h.surf(20, 20).baseHeight >= 30, 'Summit retains overall hill height while rounding');
    assert(h.surf(22, 20).baseHeight >= beforeCliff22, 'Hillside cliff eases outward cleanly');
    assert(h.surf(22, 20).clearanceHeight >= h.surf(22, 20).baseHeight, 'clearanceHeight stays synced after Smooth');
    assert.deepEqual(h.corners(17, 20), [14, 14, 14, 14], 'Protected footpath remains untouched during Smooth');

    // Undo restores the sharp 9:1 mountain cleanly
    h.win.findWidget('tfUndoBuildButton').onClick();
    assert.deepEqual(h.corners(20, 20), [38, 38, 38, 38], 'Undo restores pre-Smooth mountain');
    assert.equal(h.surf(22, 20).baseHeight, beforeCliff22);

    // Option A (v0.9193): After Done, re-selecting ONLY summit must NOT spill Smooth onto unselected hillside tiles
    h.win.findWidget('tfDoneButton').onClick();
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel2 = h.getTool();
    sel2.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel2.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    const postDone22H = h.surf(22, 20).baseHeight;
    const postDone22Slope = h.surf(22, 20).slope;
    h.win.findWidget('tfSmoothButton').onClick();
    assert.equal(h.surf(22, 20).baseHeight, postDone22H,
        'Smooth after Done must NOT spill onto unselected adjacent hillside tile (baseHeight)');
    assert.equal(h.surf(22, 20).slope, postDone22Slope,
        'Smooth after Done must NOT spill onto unselected adjacent hillside tile (slope)');
}

// 15. Main-page Zones & Styles On/Off switch: Off leaves tile colors as-is, skips scenery, disables popup/scenery buttons, and toggles cleanly live
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    // Set distinct initial tile texture at (20,20) = Sand (1), wall = Brick (2)
    h.surf(20, 20).surfaceStyle = 1;
    h.surf(20, 20).edgeStyle = 2;

    // Select 3x3 at (20,20) and turn Zones & Styles OFF
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfZonesMasterCheckbox').onChange(false);
    assert.equal(h.win.height, 445, 'Off state compacts window height cleanly to 445');
    assert.equal(h.win.findWidget('tfZoneSummaryGroupBox').text, 'Zone & Style Summary (Off)');
    assert.equal(h.win.findWidget('tfMainZonesOffLabel').isVisible, true);
    assert.equal(h.win.findWidget('tfOpenZonesButton').isDisabled, true, 'Zones & Styles button disabled when Off');

    // Elevate +12 levels with Zones & Styles OFF -> terrain rises cleanly while tile colors remain strictly "as-is"
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 180 } });
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 180 } });
    assert.equal(h.surf(20, 20).baseHeight, 38, 'Terrain raises cleanly while Zones & Styles is Off');
    assert.equal(h.surf(20, 20).surfaceStyle, 1, 'Off leaves tile ground texture completely as-is');
    assert.equal(h.surf(20, 20).edgeStyle, 2, 'Off leaves tile wall texture completely as-is');
    h.ctx.tfApplyZoneSceneryV09187();
    assert.equal(h.placedActions.length, 0, 'Scenery skips everything when Zones & Styles is Off');

    // Turn Zones & Styles back ON before Done -> active mountain repaints live; turn OFF again -> restores original colors!
    h.win.findWidget('tfZonesMasterCheckbox').onChange(true);
    assert.equal(h.win.height, 501);
    assert.equal(h.surf(20, 20).surfaceStyle, 4, 'Re-enabling Zones & Styles repaints Lvl 19 summit live to Rock(4)');
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false);
    assert.equal(h.surf(20, 20).surfaceStyle, 1, 'Turning Off restores pre-sculpt ground texture as-is');
    assert.equal(h.surf(20, 20).edgeStyle, 2, 'Turning Off restores pre-sculpt wall texture as-is');
    h.win.findWidget('tfDoneButton').onClick();
    assert.equal(h.placedActions.length, 0, 'Done places zero scenery when Zones & Styles is Off');
}

// 16. Per-zone visibility toggles: hidden zones compact the main report box, next lower zone takes over heights & auto-walls
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top

    h.win.findWidget('tfOpenZonesButton').onClick();
    const zWin = h.windows.get('rwb-tf-zones-appearance');
    assert.equal(zWin.findWidget('tfZoneBandEnabledChk_3').isDisabled, true, 'Base zone stays always active');
    zWin.findWidget('tfZonesNaturalEdgesCheckbox').onChange(false);
    // Disable High (1): Top (>19), [High hidden], Mid (>9), Base (<=9)
    zWin.findWidget('tfZoneBandEnabledChk_1').onChange(false);
    assert.equal(zWin.findWidget('tfZoneBandLevelSpn_1').isDisabled, true, 'Hidden zone controls disable inside popup');
    assert.equal(h.win.height, 487, '3 active zones compact main tab height cleanly to 487');
    assert.equal(h.win.findWidget('tfZoneSummaryGroupBox').text, 'Zones: 3 Active (Crisp)');
    assert.equal(h.win.findWidget('tfMainZoneRowName_1').isVisible, false, 'Hidden High row is omitted from summary box');
    assert.equal(h.win.findWidget('tfMainZoneRowName_2').y, 310, 'Mid row compacts upward cleanly');
    assert.equal(h.win.findWidget('tfMainZoneRowName_3').y, 324, 'Base row compacts upward cleanly');
    zWin.findWidget('tfZonesCloseBtn').onClick();

    // Paint 3x3 at (20,20) and raise +10 -> summit is Lvl 17 (between 9 and 19 -> falls under Mid Grass Clumps(5), not hidden High!)
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 200 } }); // +10 -> Lvl 17 (baseHeight 34)
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 200 } });
    assert.equal(h.surf(20, 20).surfaceStyle, 5, 'Lvl 17 hands off to next lower active zone Mid (Grass Clumps = 5)');

    // Also hide Mid (2): Base cutoff label updates to <=19 (Top's threshold) and height compacts to 445 (2 active zones)
    h.win.findWidget('tfOpenZonesButton').onClick();
    zWin.findWidget('tfZoneBandEnabledChk_2').onChange(false);
    assert.equal(h.win.height, 473, '2 active zones compact main tab height cleanly to 473');
    assert.equal(h.win.findWidget('tfMainZoneRowLvl_3').text, '<=19', 'Base cutoff updates to lowest active upper threshold');
    assert.equal(h.surf(20, 20).surfaceStyle, 0, 'Hiding Mid too hands Lvl 17 off live to Base (Grass = 0)');
    zWin.findWidget('tfZonesCloseBtn').onClick();
}

// 17. Divot flattening when raising: enclosed depressions inside/along the selection flatten smoothly into the summit without altering open hills
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfTopShapeDropdown').onChange(1); // Flat Top

    // Create a 2-tile-long 1-level sunken trench at (19..20, 20) plus a deep 2-level pit tile at (21, 19) surrounded by flat 14 grass
    h.surf(19, 20).baseHeight = 12;
    h.surf(20, 20).baseHeight = 12;
    h.surf(21, 19).baseHeight = 10;

    // Select a 7x7 block centered at (20,20) -> covers both sunken divots cleanly
    for (let k = 0; k < 4; k++) h.win.findWidget('tfWidthSpinner').onIncrement(); // 7
    for (let k = 0; k < 4; k++) h.win.findWidget('tfLengthSpinner').onIncrement(); // 7
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 180 } }); // +12 levels -> flat plateau = 38
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 180 } });

    for (let y = 17; y <= 23; y++) {
        for (let x = 17; x <= 23; x++) {
            assert.deepEqual(h.corners(x, y), [38, 38, 38, 38],
                'Divots inside raised mountain must flatten seamlessly into flat 38 summit at ' + x + ',' + y);
        }
    }
}

// 18. Regression (v0.9193): Done scenery must NOT spill onto adjacent pre-existing sloped plateaus touched by mountain skirt
{
    const h = createHarness({ mapSize: { x: 48, y: 48 } });
    h.win.tabIndex = 1;
    // Pre-existing raised square plateau at x=10..15, y=14..21 (untouched by mountain sculpt)
    for (let py = 14; py <= 21; py++) {
        for (let px = 10; px <= 15; px++) {
            h.surf(px, py).baseHeight = 16;
            h.surf(px, py).clearanceHeight = 16;
            h.surf(px, py).slope = 0;
        }
    }
    // Sloped border ring around pre-existing plateau (x=9, x=16, y=13, y=22)
    for (let py = 14; py <= 21; py++) {
        h.surf(9, py).slope = 6;
        h.surf(16, py).slope = 9;
    }
    for (let px = 10; px <= 15; px++) {
        h.surf(px, 13).slope = 12;
        h.surf(px, 22).slope = 3;
    }

    // Ensure Mid/Base use Forest so any flooded neighbor slope at baseHeight 14 would receive trees under old code
    h.win.findWidget('tfOpenZonesButton').onClick();
    const zWin = h.windows.get('rwb-tf-zones-appearance');
    const forestIdx = Array.from(zWin.findWidget('tfZoneBandStyleDrop_2').items).indexOf('Forest');
    zWin.findWidget('tfZoneBandStyleDrop_2').onChange(forestIdx);
    const forestBaseIdx = Array.from(zWin.findWidget('tfZoneBandStyleDrop_3').items).indexOf('Forest');
    zWin.findWidget('tfZoneBandStyleDrop_3').onChange(forestBaseIdx);
    zWin.findWidget('tfZonesCloseBtn').onClick();

    // Select ridge at x=22..24, y=15..20 and elevate +5 levels (skirt stops at x=17, touching neighbor slope at x=16)
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 23 * 32, y: 16 * 32 } });
    sel.onMove({ isDown: true, mapCoords: { x: 23 * 32, y: 19 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 23 * 32, y: 19 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 250 } }); // +5 levels
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 250 } });

    const modifiedSet = new Set();
    for (const s of (h.ctx.tfLiveSculptUndoRefV09185 ? h.ctx.tfLiveSculptUndoRefV09185.surfaces : [])) {
        modifiedSet.add(s.x + ',' + s.y);
    }
    assert.equal(modifiedSet.has('15,15'), false, 'Untouched pre-existing plateau interior stays unmodified');
    assert.equal(modifiedSet.has('9,15'), false, 'Untouched pre-existing far sloped rim stays unmodified');

    // Smooth BEFORE Done must ALSO stay strictly on the active mountain, leaving untouched neighbor bare & un-smoothed!
    const preSmoothNeighbor = h.surf(15, 13).slope;
    const preSmoothWestRim = h.surf(9, 15).slope;
    h.win.findWidget('tfSmoothButton').onClick();
    assert.equal(h.surf(15, 13).slope, preSmoothNeighbor,
        'Smooth must NOT alter untouched neighboring plateau north slope');
    assert.equal(h.surf(9, 15).slope, preSmoothWestRim,
        'Smooth must NOT alter untouched neighboring plateau west slope');

    h.win.findWidget('tfDoneButton').onClick();
    assert(h.placedActions.length > 0, 'Mountain ridge receives scenery on Done');
    for (const act of h.placedActions) {
        const tx = Math.floor(act.x / 32), ty = Math.floor(act.y / 32);
        const key = tx + ',' + ty;
        assert(modifiedSet.has(key) || (tx >= 22 && tx <= 24 && ty >= 15 && ty <= 20),
            'Done scenery must stay strictly on sculpted/selected mountain, not spill onto untouched neighbor at ' + key);
        assert(!(tx <= 15 && ty >= 13 && ty <= 22),
            'Pre-existing neighboring plateau/sloped rim at ' + key + ' must remain bare');
    }
}

// 19. Regression (v0.9194): Overlapping corner of a pre-existing mound flattens smoothly into mountain summit instead of sticking up above it
{
    const h = createHarness({ mapSize: { x: 48, y: 48 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false);
    for (let i = 0; i < 5; i++) h.win.findWidget('tfPeakSlopeSpinner').onIncrement(); // 6:1 Peak
    h.win.findWidget('tfCurveDropdown').onChange(1); // Steep

    // Pre-existing +1 mound at x=12..18, y=14..21 (baseHeight=16) overlapping left side of mountain selection
    for (let py = 14; py <= 21; py++) {
        for (let px = 12; px <= 18; px++) {
            h.surf(px, py).baseHeight = 16;
            h.surf(px, py).clearanceHeight = 16;
        }
    }

    // Select 6x6 mountain footprint x=17..22, y=16..21 (overlaps mound edge x=17..18 + flat grass x=19..22) and raise +20 levels
    for (let k = 0; k < 3; k++) h.win.findWidget('tfWidthSpinner').onIncrement();
    for (let k = 0; k < 4; k++) h.win.findWidget('tfLengthSpinner').onIncrement(); // 5x6
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 19 * 32, y: 18 * 32 } });
    sel.onMove({ isDown: true, mapCoords: { x: 20 * 32, y: 18 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 18 * 32 } });

    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 100 } }); // +20 levels -> 14 + 40 = 54
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 100 } });

    // Every tile inside the selection must cap cleanly at the uniform summit target (<= 54), never 56!
    let maxSummit = 0;
    for (let ty = 16; ty <= 21; ty++) {
        for (let tx = 17; tx <= 22; tx++) {
            const c = h.corners(tx, ty);
            const tileMax = Math.max(c[0], c[1], c[2], c[3]);
            if (tileMax > maxSummit) maxSummit = tileMax;
            assert(tileMax <= 54, 'Overlapped mound corner at ' + tx + ',' + ty + ' must flatten into summit (got ' + tileMax + ', expected <= 54)');
        }
    }
    assert.equal(maxSummit, 54, 'Summit peak matches dominant base (14) + 20 levels = 54 cleanly');
    // Interior summit tiles over both old mound (18,18) and old grass (20,18) must match at 54
    assert.deepEqual(h.corners(18, 18), [54, 54, 54, 54], 'Overlapped mound interior vertex matches flat 54 summit');
    assert.deepEqual(h.corners(20, 18), [54, 54, 54, 54], 'Grass interior vertex matches flat 54 summit');
}

// 20. Terrain Edge width (v0.9200): main-tab Edge spinner, softened outer ring painted + scenery on Done only, protected/water skipped, single Undo restores both
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    const edgeSpn = h.win.findWidget('tfEdgeWidthSpinner');
    const cfgBtn = h.win.findWidget('tfOpenZonesButton');
    const masterChk = h.win.findWidget('tfZonesMasterCheckbox');
    assert(edgeSpn, 'Terrain tab exposes tfEdgeWidthSpinner');
    assert.equal(cfgBtn.text, 'Configure...', 'Zones configuration button renamed to Configure...');
    assert(masterChk.x < cfgBtn.x && cfgBtn.x < edgeSpn.x, 'Row order is Zones & Styles checkbox -> Configure... -> Edge spinner');
    assert.equal(edgeSpn.text, '0', 'Terrain Edge defaults to 0');
    assert.equal(edgeSpn.isDisabled, false, 'Edge spinner enabled when Zones & Styles is On');

    // Verify Water Features tab layout refresh keeps Save Now aligned at the bottom (no extra blank line)
    h.win.tabIndex = 0;
    h.ctx.refreshWindow();
    const waterSaveBtn = h.win.findWidget('saveUserSettingsButton');
    assert(waterSaveBtn, 'Water Features tab has Save Now button');
    assert.equal(h.win.height - (waterSaveBtn.y + waterSaveBtn.height), 9,
        'Water Features tab has tight 9px bottom margin below Save Now after refreshWindow');
    h.win.tabIndex = 1;

    // Disabling Zones & Styles disables Edge spinner
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false);
    assert.equal(h.win.findWidget('tfEdgeWidthSpinner').isDisabled, true, 'Edge spinner disabled when Zones & Styles is Off');
    h.win.findWidget('tfZonesMasterCheckbox').onChange(true);
    assert.equal(h.win.findWidget('tfEdgeWidthSpinner').isDisabled, false, 'Edge spinner re-enabled when Zones & Styles is On');

    // Increment Edge to 3 and verify auto-save payload
    edgeSpn.onIncrement(); // 1
    edgeSpn.onIncrement(); // 2
    edgeSpn.onIncrement(); // 3
    assert.equal(h.win.findWidget('tfEdgeWidthSpinner').text, '3', 'Edge spinner increments to 3');
    assert.equal(h.ctx.buildUserSettingsPayload().tfEdgeWidth, 3, 'tfEdgeWidth persisted in settings payload');

    // Configure Zone 4 (lowlands <= 9) to Rock ground (index 2) + Forest style so Edge painting is clearly observable
    h.ctx.tfBandGroundIdsV09185[3] = 'rct2.terrain_surface.rock';
    h.ctx.tfBandStyleIdsV09187[3] = 'forest';

    // Place a water tile at (17, 20) (within 2 tiles of 3x3 selection at 19..21, 19..21) to verify water is skipped
    h.surf(17, 20).waterHeight = 16;

    // Select 3x3 at (20, 20) -> tiles 19..21, 19..21
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    // Raise +1 level: outer edge ring (e.g. 2 tiles away from affected terrain) must NOT be painted live during drag
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elev = h.getTool();
    elev.onDown({ isDown: true, screenCoords: { x: 200, y: 300 } });
    elev.onMove({ isDown: true, screenCoords: { x: 200, y: 290 } }); // +1 level
    elev.onUp({ isDown: false, screenCoords: { x: 200, y: 290 } });

    const coreSet = new Set();
    for (const st of h.ctx.tfSelectedTileListV09175) coreSet.add(st.x + ',' + st.y);
    for (const s of (h.ctx.tfLiveSculptUndoRefV09185 ? h.ctx.tfLiveSculptUndoRefV09185.surfaces : [])) {
        coreSet.add(s.x + ',' + s.y);
    }

    // Verify no tile outside coreSet was painted before Done
    for (let y = 12; y <= 28; y++) {
        for (let x = 12; x <= 28; x++) {
            if (coreSet.has(x + ',' + y)) continue;
            assert.equal(h.surf(x, y).surfaceStyle, 0, 'Outer tile (' + x + ',' + y + ') must stay unpainted before Done');
        }
    }

    // Click Done -> paints softened outer ring (<= 3 tiles from coreSet) + places scenery
    h.win.findWidget('tfDoneButton').onClick();
    assert.equal(h.surf(17, 20).surfaceStyle, 0, 'Water tile inside Edge ring must remain unpainted');

    let paintedEdgeTiles = [];
    let skippedAtDist3 = 0;
    for (let y = 10; y <= 30; y++) {
        for (let x = 10; x <= 30; x++) {
            if (coreSet.has(x + ',' + y)) continue;
            let minD = Infinity;
            for (const ck of coreSet) {
                const [cx, cy] = ck.split(',').map(Number);
                const d = Math.hypot(x - cx, y - cy);
                if (d < minD) minD = d;
            }
            const painted = h.surf(x, y).surfaceStyle !== 0;
            if (minD > 3.001) {
                assert.equal(painted, false, 'Tile (' + x + ',' + y + ') beyond Edge=3 must NOT be painted');
            } else if (painted) {
                paintedEdgeTiles.push({ x, y, minD });
            } else if (minD >= 2.2 && minD <= 3.0 && h.surf(x, y).waterHeight === 0) {
                skippedAtDist3++;
            }
        }
    }
    assert(paintedEdgeTiles.length > 0, 'Done with Edge=3 must paint softened outer edge tiles');
    assert(skippedAtDist3 > 0, 'Softened outer border should feather out some outermost ring tiles rather than a hard box');

    // Verify scenery also extended into the outer edge ring and stayed within Edge=3
    let edgeSceneryCount = 0;
    for (const act of h.placedActions) {
        const tx = Math.floor(act.x / 32), ty = Math.floor(act.y / 32);
        if (coreSet.has(tx + ',' + ty)) continue;
        let minD = Infinity;
        for (const ck of coreSet) {
            const [cx, cy] = ck.split(',').map(Number);
            const d = Math.hypot(tx - cx, ty - cy);
            if (d < minD) minD = d;
        }
        assert(minD <= 3.001, 'Edge scenery at (' + tx + ',' + ty + ') must stay within Edge=3');
        edgeSceneryCount++;
    }
    assert(edgeSceneryCount > 0, 'Done with Edge=3 should place scenery in the outer edge ring');

    // Single Undo after Done must restore ALL painted edge tiles back to grass (0) and remove placed scenery
    h.win.findWidget('tfUndoBuildButton').onClick();
    for (const pt of paintedEdgeTiles) {
        assert.equal(h.surf(pt.x, pt.y).surfaceStyle, 0, 'Undo after Done must restore edge tile (' + pt.x + ',' + pt.y + ') surfaceStyle');
    }
}

// 19. Linked/unlinked X & Y brush sizing (with offset-preserving hard-stop at 1/64) and Round/Square brush shape (v0.9213)
{
    const h = createHarness();
    h.win.tabIndex = 1;

    // Default: linked, Square, 3x3
    assert.equal(h.win.findWidget('tfLinkBrushCheckbox').isChecked, true, 'Terrain brush starts linked');
    assert.equal(h.win.findWidget('tfBrushShapeDropdown').selectedIndex, 0, 'Terrain brush starts Square');
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '3');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '3');

    // Linked increment moves both X and Y
    h.win.findWidget('tfWidthSpinner').onIncrement();
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '4');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '4');

    // Unlink, adjust X to 7 (7x4), re-link -> retains 7x4 (does NOT snap to 7x7)
    h.win.findWidget('tfLinkBrushCheckbox').onChange(false);
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 5
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 6
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 7
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '7');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '4');
    h.win.findWidget('tfLinkBrushCheckbox').onChange(true);
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '7', 'Re-linking retains X=7');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '4', 'Re-linking retains Y=4');

    // Linked decrement stops BOTH once the smaller dimension hits 1 (7x4 -> 6x3 -> 5x2 -> 4x1 -> stays 4x1)
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfWidthSpinner').onDecrement();
    h.win.findWidget('tfWidthSpinner').onDecrement();
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '4');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '1');
    h.win.findWidget('tfWidthSpinner').onDecrement();
    assert.equal(h.win.findWidget('tfWidthSpinner').text, '4', 'X stops moving when linked Y hits 1');
    assert.equal(h.win.findWidget('tfLengthSpinner').text, '1', 'Y stays at 1');

    // Switch to 5x5 Round brush -> selects 21 tiles (4 outer corners trimmed) and live hover uses tile list
    h.win.findWidget('tfLinkBrushCheckbox').onChange(false);
    h.win.findWidget('tfWidthSpinner').onIncrement(); // 5
    for (let i = 0; i < 4; i++) h.win.findWidget('tfLengthSpinner').onIncrement(); // 5
    h.win.findWidget('tfLinkBrushCheckbox').onChange(true);
    h.win.findWidget('tfBrushShapeDropdown').onChange(1); // Round
    assert.equal(h.win.findWidget('tfBrushShapeDropdown').selectedIndex, 1, 'Terrain brush switches to Round');

    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onMove({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.ui.tileSelection.range, null, 'Round hover preview clears rectangular range');
    assert.equal(h.ctx.ui.tileSelection.tiles.length, 21, '5x5 Round hover preview shows 21 rounded tiles');
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.tfSelectedTileListV09175.length, 21, '5x5 Round selection stamps 21 tiles');

    // Erase mode hover preview shows live Round eraser shape (XOR cutout inside selection, outline outside)
    h.win.findWidget('tfEraseLandButton').onClick();
    const er = h.getTool();
    er.onMove({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.ui.tileSelection.tiles.length, 0, 'Hovering 5x5 Round eraser directly over identical 5x5 Round selection carves live cutout');
    er.onMove({ isDown: false, mapCoords: { x: 32 * 32, y: 32 * 32 } });
    assert.equal(h.ctx.ui.tileSelection.tiles.length, 42, 'Hovering 5x5 Round eraser outside selection shows both 21 selected + 21 eraser shape tiles');
    // Holding mouse down and dragging the eraser keeps the 21-tile Round eraser shape visible under cursor
    er.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert.equal(h.ctx.tfSelectedTileListV09175.length, 0, 'Erasing directly over selection removes all 21 tiles');
    assert.equal(h.ctx.ui.tileSelection.tiles.length, 21, 'Holding mouse down in Erase mode keeps the 21-tile Round eraser highlight visible');
    er.onMove({ isDown: true, mapCoords: { x: 22 * 32, y: 22 * 32 } });
    assert.equal(h.ctx.ui.tileSelection.tiles.length, 21, 'Dragging in Erase mode keeps the 21-tile Round eraser highlight visible');
    er.onUp({ isDown: false, mapCoords: { x: 22 * 32, y: 22 * 32 } });
    assert.equal(h.ctx.buildUserSettingsPayload().tfBrushShape, 'round', 'tfBrushShape persisted in settings');
    assert.equal(h.ctx.buildUserSettingsPayload().tfBrushLinked, true, 'tfBrushLinked persisted in settings');

    // Scenery tab keeps independent Link + Shape state
    h.win.tabIndex = 2;
    assert.equal(h.win.findWidget('spLinkBrushCheckbox').isChecked, true, 'Scenery brush starts linked independently');
    assert.equal(h.win.findWidget('spBrushShapeDropdown').selectedIndex, 0, 'Scenery brush stays Square independently');
}

// 21. Unapplied Terrain Scenery prompt on Clear and Tab Leave (v0.9218)
{
    const h = createHarness({ mapSize: { x: 40, y: 40 } });
    h.win.tabIndex = 1;
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    assert(h.ctx.tfSelectedTileListV09175.length > 0, 'Land selected');

    // Before sculpting, Clear does NOT prompt
    h.win.findWidget('tfClearLandButton').onClick();
    assert.equal(h.windows.get('rwb-tf-unapplied-scenery'), undefined, 'Clear without sculpting must not prompt');
    assert.equal(h.ctx.tfSelectedTileListV09175.length, 0, 'Selection cleared directly when unsculpted');

    // Re-select and sculpt +4 levels with Zones & Styles enabled
    h.win.findWidget('tfSelectLandButton').onClick();
    const sel2 = h.getTool();
    sel2.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel2.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    h.win.findWidget('tfChangeElevationButton').onClick();
    const elv = h.getTool();
    elv.onDown({ isDown: true, screenCoords: { x: 100, y: 200 } });
    elv.onMove({ isDown: true, screenCoords: { x: 100, y: 200 - 4 * 12 } });
    elv.onUp({ isDown: false, screenCoords: { x: 100, y: 200 - 4 * 12 } });
    assert.equal(h.ctx.tfHasUnappliedSculptSceneryV09218(), true, 'Sculpted terrain with Zones ON flags unapplied scenery');

    // Clicking Clear opens Teal modal with Apply & Clear / Clear Only / Cancel
    h.win.findWidget('tfClearLandButton').onClick();
    let pWin = h.windows.get('rwb-tf-unapplied-scenery');
    assert(pWin, 'Clear after sculpting opens Apply Terrain Scenery prompt');
    assert.deepEqual(Array.from(pWin.colours), [9, 9, 9], 'Unapplied scenery prompt uses Teal [9, 9, 9]');
    pWin.findWidget('tfUnappliedCancelBtn').onClick();
    assert.equal(h.windows.get('rwb-tf-unapplied-scenery'), undefined, 'Cancel closes prompt');
    assert(h.ctx.tfSelectedTileListV09175.length > 0, 'Cancel preserves selection');

    // Leaving Terrain tab opens Teal modal with Apply Scenery / Skip; Skip preserves selection
    h.win.tabIndex = 0;
    pWin = h.windows.get('rwb-tf-unapplied-scenery');
    assert(pWin, 'Leaving Terrain tab after sculpting opens Apply Terrain Scenery prompt');
    pWin.findWidget('tfUnappliedSkipBtn').onClick();
    assert(h.ctx.tfSelectedTileListV09175.length > 0, 'Skip on tab leave preserves selection for later');

    // Return to Terrain tab and click Clear -> Apply & Clear applies scenery and clears selection
    h.win.tabIndex = 1;
    h.win.findWidget('tfClearLandButton').onClick();
    pWin = h.windows.get('rwb-tf-unapplied-scenery');
    assert(pWin, 'Clear opens prompt again while scenery remains unapplied');
    pWin.findWidget('tfUnappliedApplyBtn').onClick();
    assert.equal(h.ctx.tfSelectedTileListV09175.length, 0, 'Apply & Clear finishes and clears selection');
    assert.equal(h.ctx.tfHasUnappliedSculptSceneryV09218(), false, 'Unapplied flag clears after Apply & Clear');

    // Dynamic button text: "Finish & Apply Scenery" when Zones & Styles ON, "Done" when OFF
    assert.equal(h.win.findWidget('tfDoneButton').text, 'Finish & Apply Scenery', 'Finish button shows Finish & Apply Scenery when Zones ON');
    h.win.findWidget('tfZonesMasterCheckbox').onChange(false);
    assert.equal(h.win.findWidget('tfDoneButton').text, 'Done', 'Finish button shows Done when Zones OFF');
    h.win.findWidget('tfZonesMasterCheckbox').onChange(true);
    assert.equal(h.win.findWidget('tfDoneButton').text, 'Finish & Apply Scenery', 'Finish button restores Finish & Apply Scenery when Zones ON');
}

console.log('PASS: Terraforming tab (v0.9218) Smooth/Done scope, overlapped mound flattening, divots, zone controls, softened Edge, linked X/Y brush, Round shape, and unapplied scenery prompt verified');
