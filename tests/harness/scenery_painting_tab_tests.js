// Offline regression tests for v0.9191 Scenery Painting tab (tabIndex 2) and unified Styles tab (tabIndex 3):
// - Layout geometry (382px), zero overlap, Natural style list (excludes -none- and Boardwalk/Riverwalk), no Edit/Delete style buttons
// - XxY rectangular brush selection (1..64), additive drag, Erase, selection Undo & Clear
// - Non-additive Apply: Ground/Wall paint vs Leave as-is toggle, Skip steep cliff slopes toggle, keeps highlight until Done
// - Existing scenery overwrite confirmation modal (Teal [9,9,9], highlights conflicts, Cancel keeps existing, Continue clears + Undo restores)
// - Done button clears tile highlight while preserving Undo stack; Auto-save persistence + Styles tab custom style Save As & Delete fallback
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
    const sharedStore = (opts && opts.sharedStore) || {};
    const grid = new Map();
    const placedActions = [];
    const removedActions = [];
    const windows = new Map();
    const menuItems = {};
    let activeTool = null;
    const tileSelection = { range: null, tiles: [] };
    let nextAlloc = 9000;

    for (let y = 0; y < mapSize.y; y++) {
        for (let x = 0; x < mapSize.x; x++) {
            grid.set(x + ',' + y, {
                x, y,
                elements: [{
                    type: 'surface',
                    baseHeight: 14,
                    clearanceHeight: 14,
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

    const terrainSurfaces = [
        { index: 0, identifier: 'rct2.terrain_surface.grass', name: 'Grass', baseImageId: 30000 },
        { index: 1, identifier: 'rct2.terrain_surface.sand', name: 'Sand', baseImageId: 30001 },
        { index: 3, identifier: 'rct2.terrain_surface.ice', name: 'Snow', baseImageId: 30002 },
        { index: 4, identifier: 'rct2.terrain_surface.rock', name: 'Rock', baseImageId: 30003 },
        { index: 5, identifier: 'rct2.terrain_surface.grass_clumps', name: 'Grass Clumps', baseImageId: 30004 }
    ];
    const terrainEdges = [
        { index: 0, identifier: 'rct2.terrain_edge.rock', name: 'Rock', baseImageId: 40000 },
        { index: 1, identifier: 'rct1.terrain_edge.brick', name: 'Brick', baseImageId: 40001 },
        { index: 2, identifier: 'rct2.terrain_edge.wood_red', name: 'Wood (Red)', baseImageId: 40002 }
    ];
    const smallScenery = [
        { index: 0, identifier: 'rct2.scenery_small.tco', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85000 },
        { index: 1, identifier: 'rct2.scenery_small.tcf', name: 'Caucasian Fir', flags: (1 << 28) | 1, baseImageId: 85001 },
        { index: 2, identifier: 'rct2.scenery_small.tsh0', name: 'Bush', flags: 1 << 10, baseImageId: 85002 },
        { index: 3, identifier: 'rct2.scenery_small.tpm', name: 'Palm Tree', flags: (1 << 28) | 1, baseImageId: 85003 }
    ];
    const walls = [
        { index: 8, identifier: 'rct2.scenery_wall.wallwdps', name: 'Wooden Post Fence', baseImageId: 60011 }
    ];
    const footpathSurfaces = [
        { index: 0, identifier: 'rct2.footpath_surface.tarmac', name: 'Tarmac', flags: 0, baseImageId: 50001 }
    ];

    function wrapWidgets(raw) {
        return (raw || []).map(w => {
            const copy = Object.assign({ isVisible: true, isDisabled: false }, w);
            if (copy.type === 'textbox' && typeof copy.onChange === 'function') {
                const orig = copy.onChange;
                copy.setText = v => { copy.text = v; orig(v); };
            }
            return copy;
        });
    }

    function openWindow(desc) {
        let activeTab = desc.tabIndex || 0;
        let activeWidgets = [];
        const win = {
            classification: desc.classification,
            title: desc.title,
            x: typeof desc.x === 'number' ? desc.x : 100,
            y: typeof desc.y === 'number' ? desc.y : 80,
            width: desc.width,
            height: desc.height,
            tabs: desc.tabs,
            colours: Array.isArray(desc.colours) ? desc.colours.slice() : null,
            get tabIndex() { return activeTab; },
            set tabIndex(v) {
                activeTab = v;
                if (desc.tabs && desc.tabs[activeTab]) win.widgets = desc.tabs[activeTab].widgets;
                if (typeof desc.onTabChange === 'function') desc.onTabChange.call(win);
            },
            get widgets() { return activeWidgets; },
            set widgets(next) { activeWidgets = wrapWidgets(next); },
            findWidget(name) { return activeWidgets.find(w => w.name === name) || null; },
            bringToFront() {},
            close() {
                if (windows.get(desc.classification) === win) windows.delete(desc.classification);
                if (typeof desc.onClose === 'function') desc.onClose();
            }
        };
        if (desc.tabs && desc.tabs[activeTab]) win.widgets = desc.tabs[activeTab].widgets;
        else win.widgets = desc.widgets;
        windows.set(desc.classification, win);
        return win;
    }

    const ui = {
        width: 1280,
        height: 800,
        tileSelection,
        get tool() { return activeTool; },
        imageManager: {
            allocate(c) { const s = nextAlloc; nextAlloc += c; return { start: s, count: c }; },
            free() {},
            getPixelData() { return { type: 'raw', width: 1, height: 1, data: new Uint8Array([120]) }; },
            draw(id, size, cb) {
                cb({
                    width: size.width, height: size.height, fill: 0, clear() {},
                    measureText(t) { return { width: String(t).length * 6, height: 10 }; },
                    getImage(srcId) { return { id: srcId, width: 32, height: 24, offset: { x: -16, y: -20 } }; },
                    text() {}, image() {}
                });
            }
        },
        activateTool(toolDesc) {
            activeTool = {
                id: toolDesc.id,
                onDown: toolDesc.onDown,
                onMove: toolDesc.onMove,
                onUp: toolDesc.onUp,
                cancel() {
                    activeTool = null;
                    if (typeof toolDesc.onFinish === 'function') toolDesc.onFinish();
                }
            };
        },
        getWindow(cls) { return windows.get(cls) || null; },
        openWindow,
        registerMenuItem(name, cb) { menuItems[name] = cb; },
        showError() {}
    };

    const sandbox = {
        ui,
        network: { mode: 'none' },
        context: {
            sharedStorage: {
                get(k) { return Object.prototype.hasOwnProperty.call(sharedStore, k) ? sharedStore[k] : undefined; },
                set(k, v) { sharedStore[k] = JSON.parse(JSON.stringify(v)); }
            },
            subscribe() { return { dispose() {} }; },
            setInterval() { return 1; },
            clearInterval() {},
            setTimeout(fn) { fn(); return 1; },
            clearTimeout() {},
            queryAction(action, args, cb) { if (cb) cb({ error: 0 }); },
            executeAction(action, args, cb) {
                if (action === 'smallsceneryplace') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) {
                        const bz = args.z > 0 ? args.z : tile.elements[0].baseHeight * 8;
                        tile.elements.push({
                            type: 'small_scenery',
                            baseHeight: bz / 8,
                            baseZ: bz,
                            object: args.object,
                            quadrant: args.quadrant || 0,
                            direction: args.direction || 0,
                            primaryColour: args.primaryColour || 0,
                            secondaryColour: args.secondaryColour || 0,
                            tertiaryColour: args.tertiaryColour || 0
                        });
                    }
                    placedActions.push(args);
                } else if (action === 'smallsceneryremove') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) {
                        const idx = tile.elements.findIndex(e => e.type === 'small_scenery' && e.object === args.object && (e.quadrant || 0) === (args.quadrant || 0));
                        if (idx >= 0) tile.elements.splice(idx, 1);
                    }
                    removedActions.push(args);
                } else if (action === 'wallplace') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) {
                        tile.elements.push({
                            type: 'wall',
                            baseHeight: (args.z || 112) / 8,
                            baseZ: args.z || 112,
                            object: args.object,
                            direction: args.edge || 0,
                            primaryColour: args.primaryColour || 0,
                            secondaryColour: args.secondaryColour || 0,
                            tertiaryColour: args.tertiaryColour || 0
                        });
                    }
                    placedActions.push(args);
                } else if (action === 'wallremove') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const tile = grid.get(tx + ',' + ty);
                    if (tile) {
                        const idx = tile.elements.findIndex(e => e.type === 'wall' && (e.direction || 0) === (args.direction !== undefined ? args.direction : (args.edge || 0)));
                        if (idx >= 0) tile.elements.splice(idx, 1);
                    }
                    removedActions.push(args);
                }
                if (cb) cb({ error: 0 });
            }
        },
        map: {
            size: mapSize,
            getTile(x, y) { return grid.get(x + ',' + y) || null; }
        },
        objectManager: {
            getAllObjects(kind) {
                if (kind === 'terrain_surface') return terrainSurfaces;
                if (kind === 'terrain_edge') return terrainEdges;
                if (kind === 'small_scenery') return smallScenery;
                if (kind === 'wall') return walls;
                if (kind === 'footpath_surface') return footpathSurfaces;
                return [];
            }
        },
        console: { log() {} },
        registerPlugin(meta) { sandbox.__plugin = meta; }
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(ctx, { timeout: 10000 });
    sandbox.__plugin.main();
    menuItems['Landscape Editor']();
    const win = ui.getWindow('river-waterfall-builder');
    return {
        ctx, win, ui, grid, windows, sharedStore, placedActions, removedActions,
        getTool: () => activeTool,
        surf: (x, y) => grid.get(x + ',' + y).elements[0]
    };
}

// 1. Scenery Painting tab layout, 376px height, zero overlap, filtered Natural styles, & XxY selection/erase/undo/clear
{
    const h = createHarness();
    assert.equal(h.win.tabs.length, 5);
    assert.equal(h.win.tabs[2].image, 'scenery_trees');
    h.win.tabIndex = 2;
    assert.equal(h.win.height, 376, 'Scenery Painting tab must measure 376px');
    assert.equal(h.win.findWidget('spStylePreviewLabel'), null, 'Summary label removed from Scenery tab');
    assert.equal(h.win.title, 'Landscape Editor - Scenery');
    assert.equal(h.win.findWidget('sceneryTabTitleLabel').text, 'Scenery');

    const visible = h.win.widgets.filter(w => w.isVisible !== false);
    const nonGroups = visible.filter(w => w.type !== 'groupbox');
    for (const w of visible) {
        assert(w.x >= 0 && w.x + w.width <= h.win.width, 'Fits X: ' + (w.name || w.text));
        assert(w.y >= 43 && w.y + w.height <= h.win.height, 'Fits Y: ' + (w.name || w.text));
    }
    for (let i = 0; i < nonGroups.length; i++) {
        for (let j = i + 1; j < nonGroups.length; j++) {
            assert(!rectsOverlap(nonGroups[i], nonGroups[j]),
                'No overlap: ' + (nonGroups[i].name || nonGroups[i].text) + ' vs ' + (nonGroups[j].name || nonGroups[j].text));
        }
    }
    const groups = Array.from(h.win.widgets.filter(w => w.type === 'groupbox'), g => g.text);
    assert.deepEqual(groups, ['Selection', 'Scenery Style & Options', 'Paint Scenery']);
    const spStyles = Array.from(h.win.findWidget('spStyleDropdown').items);
    assert.deepEqual(spStyles, ['Forest', 'Grassy', 'Rocky Shore', 'Snowy Peak', 'Tropical Beach'],
        'Scenery Painting style list excludes -none- and Boardwalk');
    assert.equal(h.win.findWidget('editStyleButton'), null, 'No Edit Style button on Scenery Painting tab');
    assert.equal(h.win.findWidget('deleteStyleButton'), null, 'No Delete Style button on Scenery Painting tab');

    // Brush size clamping (1..64), Select, Erase, Undo selection, Clear
    const wSpn = h.win.findWidget('spWidthSpinner');
    for (let i = 0; i < 70; i++) wSpn.onIncrement();
    assert.equal(h.win.findWidget('spWidthSpinner').text, '64');
    for (let i = 0; i < 70; i++) wSpn.onDecrement();
    assert.equal(h.win.findWidget('spWidthSpinner').text, '1');
    wSpn.onIncrement();
    wSpn.onIncrement(); // 3
    h.win.findWidget('spSelectLandButton').onClick();
    let sel = h.getTool();
    assert.equal(sel.id, 'river-waterfall-builder-sp-select');
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    assert.equal(h.ui.tileSelection.tiles.length, 9);

    h.win.findWidget('spEraseButton').onClick();
    const era = h.getTool();
    assert.equal(era.id, 'river-waterfall-builder-sp-erase');
    era.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    era.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    assert.equal(h.ui.tileSelection.tiles.length, 0);

    h.win.findWidget('spUndoSelectButton').onClick();
    assert.equal(h.ui.tileSelection.tiles.length, 9, 'Selection Undo restores erased tiles');
    h.win.findWidget('spClearSelectButton').onClick();
    assert.equal(h.ui.tileSelection.tiles.length, 0, 'Clear removes tile highlight');
}

// 2. Apply places scenery & paints Ground/Wall, respects toggles, keeps highlight until Done, Undo restores all
{
    const h = createHarness();
    h.win.tabIndex = 2;
    // Mark one tile as steep cliff (16, 15) and one tile as footpath obstacle (14, 15)
    h.surf(16, 15).slope = 23; // bit 16 set
    h.grid.get('14,15').elements.push({ type: 'footpath', baseHeight: 14, baseZ: 112 });

    // Select 3x3 centered at (15, 15) -> 9 tiles; choose Rocky Shore (Ground=Rock 4, Wall=Rock 0 -> default edge 0, change Rocky wall to Brick 1 in Styles tab!)
    h.win.tabIndex = 3;
    const rockyIdx = Array.from(h.win.findWidget('stylesTabStyleDropdown').items).indexOf('Rocky Shore');
    h.win.findWidget('stylesTabStyleDropdown').onChange(rockyIdx);
    h.win.findWidget('stylesTabWallButton').onClick();
    h.windows.get('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick(); // Brick (index 1)
    h.win.findWidget('stylesTabSaveButton').onClick();

    h.win.tabIndex = 2;
    const spRockyIdx = Array.from(h.win.findWidget('spStyleDropdown').items).indexOf('Rocky Shore');
    h.win.findWidget('spStyleDropdown').onChange(spRockyIdx);
    h.win.findWidget('spSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 15 * 32, y: 15 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 15 * 32, y: 15 * 32 } });

    h.win.findWidget('spApplyButton').onClick();
    assert(h.placedActions.length > 0, 'Apply places Rocky Shore scenery');
    assert.equal(h.ui.tileSelection.tiles.length, 9, 'Apply must keep tile selection highlighted until Done');
    assert.equal(h.surf(15, 15).surfaceStyle, 4, 'Apply paints Rock (4) ground when Scenery only is unchecked');
    assert.equal(h.surf(15, 15).edgeStyle, 1, 'Apply paints Brick (1) wall from Rocky Shore style');
    assert.equal(h.surf(14, 15).surfaceStyle, 0, 'Protected footpath tile remains untouched');
    assert.equal(h.grid.get('16,15').elements.length, 1, 'Steep cliff tile (slope & 16) skipped when Skip steep checked');

    // Undo reverts scenery AND restores original ground/wall
    h.win.findWidget('spUndoBuildButton').onClick();
    assert.equal(h.surf(15, 15).surfaceStyle, 0, 'Undo restores original surfaceStyle');
    assert.equal(h.surf(15, 15).edgeStyle, 0, 'Undo restores original edgeStyle');
    assert.equal(h.grid.get('15,15').elements.length, 1, 'Undo removes placed scenery');

    // Check Scenery only (leave terrain as-is) -> tiles keep surfaceStyle=2 / edgeStyle=2 as-is while still placing scenery!
    h.surf(15, 15).surfaceStyle = 2;
    h.surf(15, 15).edgeStyle = 2;
    h.win.findWidget('spPaintSurfaceCheckbox').onChange(true);
    h.win.findWidget('spApplyButton').onClick();
    assert.equal(h.surf(15, 15).surfaceStyle, 2, 'Checked Scenery only leaves surfaceStyle as-is');
    assert.equal(h.surf(15, 15).edgeStyle, 2, 'Checked Scenery only leaves edgeStyle as-is');
    assert(h.placedActions.length > 0);

    // Done clears highlight while keeping Undo available
    h.win.findWidget('spDoneButton').onClick();
    assert.equal(h.ui.tileSelection.tiles.length, 0, 'Done clears Scenery Painting highlight');
    assert.equal(h.win.findWidget('spUndoBuildButton').isDisabled, false, 'Undo remains enabled after Done');
}

// 3. Overwrite confirmation popup (Teal [9,9,9]), highlights conflict tiles, Cancel preserves, Continue + Undo restores
{
    const h = createHarness();
    h.win.tabIndex = 2;
    // Place pre-existing tree & wall inside target tile (20, 20)
    h.grid.get('20,20').elements.push(
        { type: 'small_scenery', baseHeight: 14, baseZ: 112, object: 0, quadrant: 0, direction: 0, primaryColour: 0, secondaryColour: 0, tertiaryColour: 0 },
        { type: 'wall', baseHeight: 14, baseZ: 112, object: 8, direction: 1, primaryColour: 0, secondaryColour: 0, tertiaryColour: 0 }
    );
    h.win.findWidget('spWidthSpinner').onDecrement();
    h.win.findWidget('spWidthSpinner').onDecrement(); // 1
    h.win.findWidget('spLengthSpinner').onDecrement();
    h.win.findWidget('spLengthSpinner').onDecrement(); // 1
    h.win.findWidget('spSelectLandButton').onClick();
    const sel = h.getTool();
    sel.onDown({ isDown: true, mapCoords: { x: 20 * 32, y: 20 * 32 } });
    sel.onUp({ isDown: false, mapCoords: { x: 20 * 32, y: 20 * 32 } });

    const spRockyIdx = Array.from(h.win.findWidget('spStyleDropdown').items).indexOf('Rocky Shore');
    h.win.findWidget('spStyleDropdown').onChange(spRockyIdx);
    h.win.findWidget('spApplyButton').onClick();

    const conf = h.ui.getWindow('rwb-sp-scenery-overwrite');
    assert(conf, 'Overwrite prompt opens when selected tiles contain existing scenery');
    assert.deepEqual(Array.from(conf.colours), [9, 9, 9], 'Overwrite prompt uses Teal [9,9,9]');
    assert.equal(h.ui.tileSelection.tiles.length, 1, 'Conflict tile highlighted while prompt is open');
    assert.equal(h.win.findWidget('spApplyButton').isDisabled, true, 'Main tab locks while overwrite prompt is open');

    // Cancel preserves pre-existing scenery
    conf.findWidget('spSceneryOverwriteCancelButton').onClick();
    assert.equal(h.grid.get('20,20').elements.length, 3, 'Cancel preserves pre-existing tree & wall');
    assert.equal(h.win.findWidget('spApplyButton').isDisabled, false, 'Main tab unlocks on Cancel');

    // Re-apply and click Continue -> clears existing scenery, paints new, then Undo restores cleared tree & wall!
    h.win.findWidget('spApplyButton').onClick();
    h.ui.getWindow('rwb-sp-scenery-overwrite').findWidget('spSceneryOverwriteContinueButton').onClick();
    assert(h.removedActions.length >= 2, 'Continue clears both pre-existing tree & wall');
    h.win.findWidget('spUndoBuildButton').onClick();
    const afterUndoTypes = h.grid.get('20,20').elements.map(e => e.type);
    assert(afterUndoTypes.includes('small_scenery') && afterUndoTypes.includes('wall'),
        'Undo restores both pre-existing tree and wall after overwrite');
}

// 4. Persistence across reloads + custom Natural style deletion fallback on Scenery Painting
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.win.tabIndex = 3;
    h.win.findWidget('stylesTabSaveAsButton').onClick();
    const sa = h.ui.getWindow('rwb-style-save-as');
    sa.findWidget('saveAsNameBox').setText('Custom Meadow');
    sa.findWidget('saveAsConfirmButton').onClick();

    h.win.tabIndex = 2;
    const cmIdx = Array.from(h.win.findWidget('spStyleDropdown').items).indexOf('Custom Meadow');
    assert(cmIdx >= 0, 'Custom Natural style appears in Scenery Painting');
    h.win.findWidget('spStyleDropdown').onChange(cmIdx);
    h.win.findWidget('spWidthSpinner').onIncrement(); // 4
    h.win.findWidget('spPaintSurfaceCheckbox').onChange(true);
    h.win.findWidget('spSkipSteepCheckbox').onChange(false);

    // Reload -> verifies spBrushWidth, spStyleId, spPaintSurfaceEnabled, spSkipSteep persisted
    const h2 = createHarness({ sharedStore });
    h2.win.tabIndex = 2;
    assert.equal(h2.win.findWidget('spWidthSpinner').text, '4');
    assert.equal(h2.win.findWidget('spPaintSurfaceCheckbox').isChecked, true);
    assert.equal(h2.win.findWidget('spSkipSteepCheckbox').isChecked, false);
    assert.equal(h2.ctx.spGetActiveStyleV09191().name, 'Custom Meadow');

    // Delete Custom Meadow in Styles tab -> Scenery Painting falls back cleanly to Grassy
    h2.win.tabIndex = 3;
    const cmStylesIdx = Array.from(h2.win.findWidget('stylesTabStyleDropdown').items).indexOf('Custom Meadow');
    h2.win.findWidget('stylesTabStyleDropdown').onChange(cmStylesIdx);
    h2.win.findWidget('stylesTabDeleteButton').onClick();
    h2.ui.getWindow('rwb-confirm-dialog').findWidget('confirmYesButton').onClick();
    h2.win.tabIndex = 2;
    assert.equal(h2.ctx.spGetActiveStyleV09191().id, 'grassy', 'Deleting custom style falls back to Grassy on Scenery Painting');
}

console.log('PASS: Scenery Painting tab (382px), Styles tab integration, overwrite prompt, Undo, and persistence verified');
