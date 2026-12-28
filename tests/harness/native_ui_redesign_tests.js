// Regression tests for the OpenRCT2-native tabbed UI redesign, waterfall colour picker,
// and Auto-save settings + Save Now persistence (Issue #43).
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function createHarness(opts) {
    const sharedStore = (opts && opts.sharedStore) || {};
    const walls = (opts && opts.walls) || [
        { index: 3, identifier: 'rct2.scenery_wall.wallwf32', name: 'Waterfall', baseImageId: 60001 },
        { index: 7, identifier: 'fidwell.v1.scenery_wall.wallwf32', name: 'Waterfall (Colorable)', baseImageId: 60002 },
        { index: 8, identifier: 'rct2.scenery_wall.wbr1', name: 'Brick Wall', baseImageId: 60010 },
        { index: 9, identifier: 'rct2.scenery_wall.wallwdps', name: 'Wooden Post Fence', baseImageId: 60011 },
        { index: 10, identifier: 'rct2.scenery_wall.wsw', name: 'Railings', baseImageId: 60012 },
        { index: 11, identifier: 'rct2.scenery_wall.whg', name: 'Hedge', baseImageId: 60013 },
        { index: 12, identifier: 'rct2.scenery_wall.door1', name: 'Wooden Door', baseImageId: 60014 },
        { index: 13, identifier: 'custom.scenery_wall.invisible', name: 'Invisible Wall', baseImageId: 60015 }
    ];
    const terrainEdges = (opts && opts.terrainEdges) || [
        { index: 0, identifier: 'rct2.terrain_edge.rock', name: 'Rock', baseImageId: 40001 },
        { index: 1, identifier: 'rct2.terrain_edge.wood_red', name: 'Wood (Red)', baseImageId: 40002 },
        { index: 2, identifier: 'rct1.terrain_edge.brick', name: 'Brick', baseImageId: 40003 },
        { index: 3, identifier: 'rct1ll.terrain_edge.stone_grey', name: 'Stone (Grey)', baseImageId: 40004 },
        { index: 4, identifier: 'official.terrain_edge.void', name: 'Void', baseImageId: 40005 }
    ];
    const footpathSurfaces = (opts && opts.footpathSurfaces) || [
        { index: 0, identifier: 'rct2.footpath_surface.tarmac', name: 'Tarmac', flags: 0, baseImageId: 50001 },
        { index: 1, identifier: 'rct2.footpath_surface.crazy_paving', name: 'Crazy Paving', flags: 0, baseImageId: 50002 },
        { index: 2, identifier: 'rct2.footpath_surface.dirt', name: 'Dirt', flags: 0, baseImageId: 50003 },
        { index: 3, identifier: 'rct2.footpath_surface.queue_blue', name: 'Blue Queue', flags: 1, baseImageId: 50004 },
        { index: 4, identifier: 'openrct2.footpath_surface.invisible', name: 'Invisible Path', flags: 0, baseImageId: 50005 }
    ];
    const footpathAdditions = (opts && opts.footpathAdditions) || [
        { index: 0, identifier: 'rct2.footpath_item.litter1', name: 'Litter Bin', baseImageId: 80001 },
        { index: 1, identifier: 'rct2.footpath_item.littermn', name: 'Mine Bin', baseImageId: 80002 },
        { index: 2, identifier: 'rct2.footpath_item.lamp1', name: 'Lamp', baseImageId: 80003 },
        { index: 3, identifier: 'rct2.footpath_item.lampdsy', name: 'Daisy Lamp', baseImageId: 80004 },
        { index: 4, identifier: 'rct2.footpath_item.bench1', name: 'Bench', baseImageId: 80005 },
        { index: 5, identifier: 'rct2.footpath_item.benchstn', name: 'Stone Bench', baseImageId: 80006 },
        { index: 6, identifier: 'rct2.footpath_item.qtv1', name: 'Queue Line TV', baseImageId: 80007 },
        { index: 7, identifier: 'rct2.footpath_item.jumpfnt1', name: 'Jumping Fountains', baseImageId: 80008 },
        { index: 8, identifier: 'rct2tt.footpath_item.firhydrt', name: 'Fire Hydrant', baseImageId: 80009 }
    ];
    const smallScenery = (opts && opts.smallScenery) || [
        { index: 0, identifier: 'fidwell.v2.scenery_small.th1', name: 'Canary Palm', flags: (1 << 28) | 1, baseImageId: 85001 },
        { index: 1, identifier: 'fidwell.v1.scenery_small.sbh3plm2', name: 'Colorable Palm', flags: (1 << 28) | 1 | (1 << 10) | (1 << 19), baseImageId: 85002 },
        { index: 2, identifier: 'rct2.scenery_small.tpm', name: 'Stock Palm', flags: (1 << 28) | 1, baseImageId: 85003 },
        { index: 3, identifier: 'rct2.scenery_small.tco', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85004 },
        { index: 4, identifier: 'custom.scenery_small.neonpalm', name: 'Neon Tree', flags: (1 << 28) | 1 | (1 << 10) | (1 << 19) | (1 << 29), baseImageId: 85005 },
        { index: 5, identifier: 'rct2.scenery_small.tcf', name: 'Caucasian Fir', flags: (1 << 28) | 1, baseImageId: 85006 },
        { index: 6, identifier: 'fidwell.v1.scenery_small.sb2palm1', name: 'Cabana Porch', flags: 1, baseImageId: 85007 },
        { index: 7, identifier: 'rct2.scenery_small.tsh0', name: 'Bush', flags: 1 << 10, baseImageId: 85002 },
        { index: 8, identifier: 'custom.scenery_small.rock1', name: 'Boulder', flags: 1, baseImageId: 85001 },
        { index: 9, identifier: 'rct2.scenery_small.tg15', name: 'Gardens', flags: 0x00020064, baseImageId: 85008, sceneryGroups: ['rct2.scenery_group.scggardn'] }
    ];
    const windows = new Map();
    const menuItems = {};
    let activeTool = null;
    let openCount = 0;

    function createWindow(desc) {
        openCount++;
        const tabs = Array.isArray(desc.tabs) ? desc.tabs : null;
        let tabIndex = typeof desc.tabIndex === 'number' ? desc.tabIndex : 0;
        let widgetMap = new Map();
        let activeWidgets = [];

        function rebuild() {
            widgetMap = new Map();
            const raw = (desc.widgets || []).concat(
                tabs && tabs[tabIndex] && Array.isArray(tabs[tabIndex].widgets) ? tabs[tabIndex].widgets : []
            );
            activeWidgets = raw.map(w => {
                const copy = Object.assign({ isVisible: true, isDisabled: false }, w);
                if (copy.type === 'button') {
                    // Mirror OpenRCT2 C++ ButtonWidget union: setting .text clears .image and vice versa.
                    let _img = copy.image;
                    let _txt = copy.text;
                    delete copy.image;
                    delete copy.text;
                    Object.defineProperty(copy, 'image', {
                        enumerable: true, configurable: true,
                        get() { return _img; },
                        set(v) { _img = v; if (v !== undefined) _txt = undefined; }
                    });
                    Object.defineProperty(copy, 'text', {
                        enumerable: true, configurable: true,
                        get() { return _txt; },
                        set(v) { _txt = v; _img = undefined; }
                    });
                }
                if (copy.name) widgetMap.set(copy.name, copy);
                return copy;
            });
        }
        rebuild();

        const win = {
            classification: desc.classification,
            title: desc.title,
            x: typeof desc.x === 'number' ? desc.x : 120,
            y: typeof desc.y === 'number' ? desc.y : 80,
            width: desc.width,
            height: desc.height,
            colours: desc.colours,
            tabs,
            get tabIndex() { return tabIndex; },
            set tabIndex(v) {
                tabIndex = v;
                rebuild();
                if (typeof desc.onTabChange === 'function') desc.onTabChange();
            },
            get widgets() { return activeWidgets; },
            findWidget(name) { return widgetMap.get(name) || null; },
            bringToFront() {},
            close() {
                if (typeof desc.onClose === 'function') desc.onClose();
                windows.delete(desc.classification);
            }
        };
        windows.set(desc.classification, win);
        return win;
    }

    const allocatedImages = new Map();
    let nextAllocImageId = 90000;
    const drawnImages = new Map();
    const mapChangeListeners = [];

    const ui = {
        tileSelection: { range: null, tiles: [] },
        get tool() { return activeTool; },
        imageManager: {
            allocate(count) {
                const start = nextAllocImageId;
                nextAllocImageId += count;
                const range = { start, count };
                allocatedImages.set(start, range);
                return range;
            },
            free(range) {
                if (range && allocatedImages.has(range.start)) {
                    allocatedImages.delete(range.start);
                }
            },
            getPixelData(id) {
                // Helper to build a valid 1-row RCT2 RLE pixel buffer: [rowOffLo, rowOffHi, len|0x80, xOff, ...pixels]
                const makeRle = (pixels) => ({
                    type: 'rle', width: pixels.length, height: 1,
                    data: new Uint8Array([2, 0, 0x80 | pixels.length, 0, ...pixels])
                });
                if (id === 60011) return makeRle([100, 245, 246]);          // Wooden Post Fence: 1 color (Primary)
                if (id === 60012) return makeRle([245, 205, 50, 100]);      // Railings: 3 colors (Primary + Secondary + Tertiary)
                if (id === 60010) return { type: 'raw', width: 2, height: 1, data: new Uint8Array([245, 206]) }; // Brick Wall: 2 colors
                if (id === 60013) return { type: 'raw', width: 2, height: 1, data: new Uint8Array([120, 121]) }; // Hedge: non-colorable (0 colors)
                if (id === 85001) return { type: 'raw', width: 2, height: 1, data: new Uint8Array([120, 121]) }; // Canary Palm: 0 colors
                if (id === 85002) return makeRle([245, 205]); // Colorable Palm: 2 colors (Primary + Secondary)
                if (id === 85005) return makeRle([245, 205, 50]); // Neon Tree: 3 colors
                if (id === 85008) return makeRle([208, 209, 210, 74]); // Gardens (tg15): non-colorable native pink (202..213)
                return { type: 'raw', width: 1, height: 1, data: new Uint8Array([120]) };
            },
            draw(id, size, cb) {
                const ops = [];
                const g = {
                    width: size.width,
                    height: size.height,
                    colour: undefined,
                    secondaryColour: undefined,
                    tertiaryColour: undefined,
                    fill: 0,
                    clear() { ops.push({ op: 'clear', fill: this.fill }); },
                    measureText(t) { return { width: String(t).length * 6, height: 10 }; },
                    getImage(srcId) {
                        if (srcId === 85001) return { id: srcId, width: 40, height: 100, offset: { x: -20, y: -90 } };
                        return { id: srcId, width: 32, height: 24, offset: { x: -16, y: -20 } };
                    },
                    text(t, x, y) { ops.push({ op: 'text', text: t, x, y, colour: this.colour }); },
                    image(srcId, x, y) {
                        ops.push({
                            op: 'image', srcId, x, y,
                            colour: this.colour,
                            secondaryColour: this.secondaryColour,
                            tertiaryColour: this.tertiaryColour
                        });
                    }
                };
                cb(g);
                drawnImages.set(id, { size, ops });
            }
        },
        activateTool(toolDesc) {
            activeTool = {
                id: toolDesc.id,
                cancel() {
                    activeTool = null;
                    if (typeof toolDesc.onFinish === 'function') toolDesc.onFinish();
                }
            };
        },
        getWindow(cls) { return windows.get(cls) || null; },
        openWindow(desc) { return createWindow(desc); },
        registerMenuItem(name, cb) { menuItems[name] = cb; },
        showError() {}
    };

    const context = {
        sharedStorage: {
            get(k) { return Object.prototype.hasOwnProperty.call(sharedStore, k) ? sharedStore[k] : undefined; },
            set(k, v) { sharedStore[k] = JSON.parse(JSON.stringify(v)); }
        },
        subscribe(hook, cb) {
            if (hook === 'map.change') mapChangeListeners.push(cb);
            return { dispose() {} };
        },
        setInterval() { return 1; },
        clearInterval() {},
        setTimeout(fn) { fn(); return 1; },
        clearTimeout() {}
    };

    const map = {
        size: { x: 64, y: 64 },
        getTile() {
            return {
                numElements: 1,
                elements: [{ type: 'surface', baseHeight: 14, slope: 0, waterHeight: 0, hasOwnership: true }],
                getElement(i) { return this.elements[i]; }
            };
        }
    };

    let registered = null;
    const sandbox = {
        ui,
        context,
        map,
        objectManager: {
            getAllObjects(kind) {
                if (kind === 'wall') return walls;
                if (kind === 'terrain_edge') return terrainEdges;
                if (kind === 'footpath_surface') return footpathSurfaces;
                if (kind === 'footpath_addition') return footpathAdditions;
                if (kind === 'small_scenery') return smallScenery;
                return [];
            }
        },
        console: { log() {} },
        registerPlugin(meta) { registered = meta; }
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(ctx, { timeout: 10000 });
    assert(registered && typeof registered.main === 'function', 'Plugin must register main');
    registered.main();

    return {
        ctx, ui, sharedStore, menuItems,
        allocatedImages, drawnImages,
        triggerMapChange: () => mapChangeListeners.forEach(fn => fn()),
        getOpenCount: () => openCount
    };
}

function assertNoNonGroupOverlap(widgets, tabLabel) {
    const items = widgets.filter(w => w.type !== 'groupbox' && w.isVisible !== false);
    for (let i = 0; i < items.length; i++) {
        const a = items[i];
        for (let j = i + 1; j < items.length; j++) {
            const b = items[j];
            const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
            const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
            assert(!(overlapX && overlapY),
                `${tabLabel}: widgets overlap: ${(a.name || a.text || a.type)} and ${(b.name || b.text || b.type)}`);
        }
    }
}

function openStylesTabForStyle(win, categoryName, styleName) {
    win.tabIndex = 3;
    win.findWidget('stylesTabCategoryDropdown').onChange(categoryName === 'Boardwalk' ? 1 : 0);
    if (styleName) {
        const idx = Array.from(win.findWidget('stylesTabStyleDropdown').items).indexOf(styleName);
        if (idx >= 0) win.findWidget('stylesTabStyleDropdown').onChange(idx);
    }
    return win;
}

// 1. Layout, native 5 tabs, zero overlap, Bank+Edge+Style on Water tab, and colour picker visibility (Fidwell park)
{
    const h = createHarness();
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert(win, 'Main window must open');
    assert.equal(win.width, 340);
    assert.equal(win.height, 488);
    assert.equal(win.title, 'Landscape Editor - Water Features');
    assert.equal(win.findWidget('riverTabTitleLabel').text, 'Water Features');
    assert.equal(win.findWidget('statusLabel'), null, 'Cramped statusLabel line must be removed from main window');
    assert.deepEqual(Array.from(win.findWidget('riverBankTypeDropdown').items), ['Natural', 'Boardwalk']);
    assert.equal(win.findWidget('riverBankTypeDropdown').selectedIndex, 0, 'Bank defaults to Natural');
    assert.deepEqual(Array.from(win.findWidget('landscapingTypeDropdown').items),
        ['-none-', 'Forest', 'Grassy', 'Rocky Shore', 'Snowy Peak', 'Tropical Beach']);
    assert.equal(win.findWidget('landscapingTypeDropdown').selectedIndex, 2, 'Default Grassy style sorts alphabetically at index 2 after -none- and Forest');
    assert.equal(win.findWidget('landscapingDensityLabel'), null, 'Obsolete single global Density label must be removed');
    assert.equal(win.findWidget('landscapingDensityDropdown'), null, 'Obsolete single global Density dropdown must be removed');
    assert.equal(win.findWidget('landscapingWidthSpinner').type, 'spinner', 'Edge spinner lives on Water tab');
    assert.equal(win.findWidget('editStyleButton'), null, 'Edit button removed from Water tab (unified Styles tab)');
    assert.equal(win.findWidget('deleteStyleButton'), null, 'Delete button removed from Water tab (unified Styles tab)');
    assert.equal(win.tabs.length, 5);
    assert.equal(win.tabs[0].image, 'water');
    assert.equal(win.tabs[1].image, 'map_gen_land');
    assert.equal(win.tabs[2].image, 'scenery_trees');
    assert.equal(win.tabs[3].image, 'paintbrush');
    assert.deepEqual(JSON.parse(JSON.stringify(win.tabs[4].image)), { frameBase: 5367, frameCount: 8, frameDuration: 4 });
    assert.equal(win.tabIndex, 0);

    // Four flat 1-level groupboxes on River tab
    const groups = win.widgets.filter(w => w.type === 'groupbox');
    assert.deepEqual(groups.map(g => g.text), ['Dimensions', 'Bank & Style', 'Waterfall Settings', 'Build Waterway']);
    assert.equal(win.findWidget('totalWidthLabel').y, win.findWidget('landscapingTotalLabel').y,
        'Footprint and With edge summaries must sit together on the same row in Dimensions');
    for (let i = 1; i < groups.length; i++) {
        assert(groups[i].y > groups[i - 1].y + groups[i - 1].height, 'Groupboxes must be stacked cleanly without nesting');
    }

    // All widgets fit inside the tabbed content area (y >= 43) and do not overlap
    for (const w of win.widgets) {
        assert(w.x >= 0 && w.x + w.width <= win.width, 'Widget fits horizontally: ' + (w.name || w.text));
        assert(w.y >= 43 && w.y + w.height <= win.height, 'Widget fits vertically: ' + (w.name || w.text));
    }
    assertNoNonGroupOverlap(win.widgets, 'River tab');

    // Five native OpenRCT2 spinner widgets on Water tab (including Edge)
    for (const name of ['riverWidthSpinner', 'riverDepthSpinner', 'waterLevelSpinner', 'landscapingWidthSpinner', 'eraserSizeSpinner']) {
        const sp = win.findWidget(name);
        assert(sp && sp.type === 'spinner', 'Expected native spinner: ' + name);
    }

    // Open Styles tab natively -> verify Natural layout (486px) & zero overlap
    openStylesTabForStyle(win, 'Natural', 'Grassy');
    assert.equal(win.height, 514);
    assert.equal(win.title, 'Landscape Editor - Styles');
    assert.equal(win.findWidget('stylesTabTitleLabel').text, 'Styles');
    assert.equal(win.findWidget('stylesTabNameBox').isDisabled, true, 'Built-in style name must be read-only');
    assert.equal(win.findWidget('stylesTabResetButton').isVisible, true);
    assert.equal(win.findWidget('stylesTabGroundButton').type, 'button');
    assert.equal(win.findWidget('stylesTabWallButton').type, 'button');
    assertNoNonGroupOverlap(win.widgets, 'Styles tab (Natural Grassy)');
    win.tabIndex = 0;

    // Fidwell colorable waterfall present -> colour picker is visible and defaults to Light blue (7)
    const colourLabel = win.findWidget('waterfallColourLabel');
    const colourPicker = win.findWidget('waterfallColourPicker');
    assert(colourLabel && colourLabel.isVisible === true, 'Waterfall colour label must be visible for colorable parks');
    assert.equal(colourLabel.text, 'Waterfall color:', 'Waterfall color label must match owner wording');
    assert(colourPicker && colourPicker.type === 'colourpicker' && colourPicker.isVisible === true);
    assert.equal(colourPicker.colour, 7, 'Default waterfall colour must be Light blue (7)');
    const genBtn = win.findWidget('generateButton');
    const undoRiverBtn = win.findWidget('undoRiverButton');
    assert(genBtn && genBtn.type === 'button' && genBtn.text === 'Build River', 'Build River button expected');
    assert(undoRiverBtn && undoRiverBtn.type === 'button' && undoRiverBtn.text === 'Undo River', 'Undo River button expected');
    assert.equal(undoRiverBtn.isDisabled, true, 'Undo River must be disabled until a river has been built');
    const natDropdown = win.findWidget('waterfallNaturalizeDropdown');
    assert(natDropdown && natDropdown.type === 'dropdown', 'Waterfall Settings must include Naturalize dropdown');
    assert.deepEqual(Array.from(natDropdown.items), ['Off', 'Low', 'High']);
    assert.equal(natDropdown.selectedIndex, 0, 'Naturalize must default to Off');
    assert.equal(natDropdown.isDisabled, false, 'Naturalize must be enabled for user choice');
    const poolWidthDropdown = win.findWidget('waterfallPoolWidthDropdown');
    assert(poolWidthDropdown && poolWidthDropdown.type === 'dropdown', 'Waterfall Settings must include Pool width dropdown');
    assert.deepEqual(Array.from(poolWidthDropdown.items), ['Natural', 'Wider (+1 tile/side)', 'Wider (+2 tiles/side)']);
    assert.equal(poolWidthDropdown.selectedIndex, 0, 'Pool width must default to Natural');
    assert.equal(poolWidthDropdown.isDisabled, false, 'Pool width must be enabled for user choice');

    // Switch to Info tab natively (no close/reopen) and verify layout
    const openBeforeTab = h.getOpenCount();
    win.tabIndex = 4;
    assert.equal(h.getOpenCount(), openBeforeTab, 'Native tab switch must not reopen the window');
    assert.equal(win.height, 309, 'Info tab must resize height to 309');
    assert.equal(win.title, 'Landscape Editor - Information');
    assert.equal(win.findWidget('infoTabTitleLabel').text, 'Information');
    const infoGroups = win.widgets.filter(w => w.type === 'groupbox');
    assert.deepEqual(infoGroups.map(g => g.text), ['About Landscape Editor', 'Quick Guide', 'Latest Changes']);
    for (const g of infoGroups) {
        assert.equal(g.width, 324, 'Info tab groupboxes must fill window width evenly');
    }
    assert.equal(win.findWidget('saveUserSettingsButton'), null, 'Info tab must not include Save Now');
    assertNoNonGroupOverlap(win.widgets, 'Info tab');
}

// 2. Non-colorable park (stock RCT2 waterfall only) -> waterfall colour picker auto-hides
{
    const h = createHarness({
        walls: [{ index: 4, identifier: 'rct2.scenery_wall.wallwf32' }]
    });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert.equal(win.findWidget('waterfallColourLabel').isVisible, false,
        'Waterfall colour label must hide on non-colorable parks');
    assert.equal(win.findWidget('waterfallColourPicker').isVisible, false,
        'Waterfall colour picker must hide on non-colorable parks');
}

// 3. Spinners, footprint readout, colour picker, and Auto-save ON vs OFF persistence
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    const autoBox = win.findWidget('autoSaveSettingsCheckbox');
    const saveBtn = win.findWidget('saveUserSettingsButton');
    assert.equal(autoBox.isChecked, true, 'Auto-save defaults ON');
    assert.equal(saveBtn.isDisabled, true, 'Save Now is disabled while Auto-save is ON');

    // Style defaults to Grassy (alphabetical index 2, Edge=2) at fixed 472px Water tab height
    assert.equal(win.findWidget('landscapingTypeDropdown').selectedIndex, 2);
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 12 tiles');
    assert.equal(win.height, 488);

    // Selecting -none- (index 0) forces Edge=0 ("No edge halo") and disables Water Edge spinner, then switching back restores Natural Edge=2
    win.findWidget('landscapingTypeDropdown').onChange(0); // -none-
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'No edge halo');
    assert.equal(win.findWidget('landscapingWidthSpinner').isDisabled, true, '-none- must disable Edge spinner on Water tab');
    assert.equal(h.ctx.getActiveDualSceneryStyleV09150(), null, '-none- must have no dual scenery style');
    win.findWidget('landscapingTypeDropdown').onChange(2); // Back to Grassy
    const grassyInfo = h.ui.getWindow('rwb-style-info-dialog');
    if (grassyInfo) grassyInfo.findWidget('infoOkButton').onClick();
    assert.equal(win.findWidget('landscapingWidthSpinner').isDisabled, false);
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 12 tiles');

    // Increment width (4 -> 5), switch Style to Tropical Beach (5) -> Edge readout tracks Natural bank Edge & riverWidth
    win.findWidget('riverWidthSpinner').onIncrement();
    assert.equal(win.findWidget('riverWidthSpinner').text, '5');
    assert.equal(win.findWidget('totalWidthLabel').text, 'Footprint: 9 tiles wide');
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 13 tiles');

    win.findWidget('landscapingTypeDropdown').onChange(5); // Tropical Beach
    const tbInfo = h.ui.getWindow('rwb-style-info-dialog');
    if (tbInfo) tbInfo.findWidget('infoOkButton').onClick();
    assert.equal(win.height, 488);
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 13 tiles');

    // Edit Tropical Beach densities inside unified Styles tab and Save
    openStylesTabForStyle(win, 'Natural', 'Tropical Beach');
    assert.equal(win.findWidget('sceneryTreeDensityDropdown').isVisible, true);
    assert.equal(win.findWidget('sceneryShrubDensityDropdown').isVisible, true);
    assert.equal(win.findWidget('sceneryTreeDensityDropdown').selectedIndex, 1, 'Tropical tree density defaults to Medium');
    assert.equal(win.findWidget('sceneryShrubDensityDropdown').selectedIndex, 1, 'Tropical shrub density defaults to Medium');
    win.findWidget('sceneryTreeDensityDropdown').onChange(2); // High
    win.findWidget('sceneryShrubDensityDropdown').onChange(0); // Low
    assert.equal(win.findWidget('sceneryTreeDensityDropdown').selectedIndex, 2);
    assert.equal(win.findWidget('sceneryShrubDensityDropdown').selectedIndex, 0);
    win.findWidget('stylesTabSaveButton').onClick();
    win.tabIndex = 0;

    win.findWidget('waterfallColourPicker').onChange(9);
    assert.equal(h.ctx.WATERFALL_WALL_PRIMARY_COLOUR, 9);
    assert.equal(h.ctx.WATERFALL_WALL_SECONDARY_COLOUR, 9);

    const savedAuto = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'];
    assert(savedAuto, 'Auto-save must persist preferences immediately');
    assert.equal(savedAuto.riverWidth, 5);
    assert.equal(savedAuto.waterfallColour, 9);
    assert.equal(savedAuto.autoSaveSettings, true);
    assert.equal(savedAuto.landscapingOptions.sandyShore, true);
    assert.equal(savedAuto.sceneryStyleDensities.tropical.trees, 'high');
    assert.equal(savedAuto.sceneryStyleDensities.tropical.shrubs, 'low');
    assert.equal(savedAuto.sceneryStyleDensities.forest.trees, 'high');

    // Switching Style back to Grassy keeps 488px Water tab & independent Grassy density without altering Tropical
    win.findWidget('landscapingTypeDropdown').onChange(2); // Grassy
    assert.equal(win.height, 488);
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 13 tiles');
    openStylesTabForStyle(win, 'Natural', 'Grassy');
    assert.equal(win.findWidget('sceneryTreeDensityDropdown').selectedIndex, 0, 'Pre-populated Grassy tree density stays independent at Low');
    win.tabIndex = 0;

    win.findWidget('landscapingTypeDropdown').onChange(5); // Back to Tropical Beach

    // Turn Auto-save OFF -> Save Now becomes enabled, subsequent main-window tweaks do NOT overwrite stored defaults
    autoBox.onChange(false);
    assert.equal(win.findWidget('autoSaveSettingsCheckbox').isChecked, false);
    assert.equal(win.findWidget('saveUserSettingsButton').isDisabled, false);
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].autoSaveSettings, false);
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverWidth, 5);

    // Experiment with width (5 -> 6) and Edge (2 -> 0) on Water tab while Auto-save is OFF (must NOT overwrite riverWidth: 5)
    win.findWidget('riverWidthSpinner').onIncrement();
    win.findWidget('landscapingWidthSpinner').onDecrement();
    win.findWidget('landscapingWidthSpinner').onDecrement();
    assert.equal(win.findWidget('landscapingWidthSpinner').text, '0');
    assert.equal(win.findWidget('landscapingTotalLabel').text, 'No edge halo');
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverWidth, 5,
        'Manual Water tab changes must NOT overwrite stored defaults when Auto-save is OFF');

    // Click Save Now -> explicitly saves new Water defaults while keeping autoSaveSettings: false
    win.findWidget('saveUserSettingsButton').onClick();
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverWidth, 6);
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].landscapingWidth, 0);
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].autoSaveSettings, false);

    // Simulate OpenRCT2 restart and verify persisted state reloads cleanly
    const h2 = createHarness({ sharedStore });
    h2.menuItems['Landscape Editor']();
    const win2 = h2.ui.getWindow('river-waterfall-builder');
    assert.equal(win2.findWidget('riverWidthSpinner').text, '6');
    assert.equal(win2.findWidget('landscapingWidthSpinner').text, '0');
    assert.equal(win2.findWidget('landscapingTotalLabel').text, 'No edge halo');
    assert.equal(win2.findWidget('waterfallColourPicker').colour, 9);
    assert.equal(win2.findWidget('autoSaveSettingsCheckbox').isChecked, false);
    assert.equal(win2.findWidget('saveUserSettingsButton').isDisabled, false);

    // Toggle Select River Path button -> enters drawing mode (isPressed=true), second click cancels
    const selectBtn = win2.findWidget('selectPathButton');
    assert.equal(selectBtn.isPressed, false);
    selectBtn.onClick();
    assert.equal(win2.findWidget('selectPathButton').isPressed, true);
    win2.findWidget('selectPathButton').onClick();
    assert.equal(win2.findWidget('selectPathButton').isPressed, false);
}

// 4. Pathways & Walls inside Styles tab: clickable Visual Swatch Buttons (Wall + Path + Fence) & Swatch Grid Popup
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    // Water tab keeps 488px height; style swatch controls live in Styles tab
    assert.equal(win.height, 488);
    assert.equal(win.findWidget('sceneryTreeDensityDropdown'), null, 'Density dropdowns must live inside Styles tab');
    assert.equal(win.findWidget('canalWallStyleButton'), null, 'Wall swatch must live inside Styles tab');

    // Legacy Cliffs preference falls back cleanly to Grassy (index 2 on Natural list)
    const cliffsPrefStore = {
        'OpenAI.RiverWaterfallBuilder.UserPreferences.v1': {
            format: 1, selectedBankType: 'cliffs',
            landscapingOptions: { lushVegetation: false, rockyShore: false, pathwaysWalls: false, sandyShore: false, cliffs: true }
        }
    };
    const hLegacyCliffs = createHarness({ sharedStore: cliffsPrefStore });
    hLegacyCliffs.menuItems['Landscape Editor']();
    const winCliffs = hLegacyCliffs.ui.getWindow('river-waterfall-builder');
    assert.equal(winCliffs.findWidget('landscapingTypeDropdown').selectedIndex, 2, 'Saved Cliffs prefs must fall back to Grassy');
    assert.equal(winCliffs.height, 488);
    assert.equal(hLegacyCliffs.ctx.selectedBankType, 'gentle_slope');
    assert.equal(hLegacyCliffs.ctx.landscapingOptions.cliffs, false);

    // Switch Bank to Boardwalk on Water tab (dismiss missing-item info notice), check Auto-straighten on Water tab, then open Boardwalk in Styles tab (438px tall)
    win.findWidget('riverBankTypeDropdown').onChange(1); // Boardwalk -> Riverwalk
    const rwInfo = h.ui.getWindow('rwb-style-info-dialog');
    if (rwInfo) rwInfo.findWidget('infoOkButton').onClick();
    assert.equal(win.height, 488);
    assert.equal(win.findWidget('riverwalkStraightenLabel').isDisabled, false, 'Auto-straighten label must be enabled for Boardwalk + Freehand Drag');
    const straightenDd = win.findWidget('riverwalkStraightenDropdown');
    assert.equal(straightenDd.isDisabled, false, 'Auto-straighten dropdown must be enabled for Boardwalk + Freehand Drag');
    assert.deepEqual(Array.from(straightenDd.items), ['Strong', 'Medium', 'Low', 'Off']);
    assert.equal(straightenDd.selectedIndex, 0, 'Pre-populated Riverwalk Auto-straighten defaults to Strong (index 0)');
    straightenDd.onChange(2); // Low
    assert.equal(win.findWidget('riverwalkStraightenDropdown').selectedIndex, 2);
    win.findWidget('drawModeDropdown').onChange(1); // Point-to-Point
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, true, 'Auto-straighten must disable in Point-to-Point mode');
    win.findWidget('drawModeDropdown').onChange(0); // Back to Freehand Drag
    assert.equal(win.findWidget('riverwalkStraightenDropdown').isDisabled, false, 'Auto-straighten must re-enable in Freehand Drag mode');
    const edRw = openStylesTabForStyle(win, 'Boardwalk', 'Riverwalk');
    assert.equal(edRw.height, 438, 'Styles tab for Boardwalk must measure 438px cleanly');
    assert.equal(edRw.findWidget('riverwalkStraightenDropdown'), null, 'Auto-straighten dropdown must not appear on Styles tab');
    assert.equal(edRw.findWidget('sceneryTreeDensityDropdown').isVisible, false, 'Tree density dropdown must hide for Boardwalk');
    assert.equal(edRw.findWidget('sceneryShrubDensityDropdown').isVisible, false, 'Shrub density dropdown must hide for Boardwalk');
    assert.equal(edRw.findWidget('canalWallStyleLabel').isVisible, true);
    assert.equal(edRw.findWidget('riverwalkPathStyleLabel').isVisible, true);
    assert.equal(edRw.findWidget('riverwalkFenceStyleLabel').isVisible, true);
    const wallBtn = edRw.findWidget('canalWallStyleButton');
    const pathBtn = edRw.findWidget('riverwalkPathStyleButton');
    const fenceBtn = edRw.findWidget('riverwalkFenceStyleButton');
    assert.equal(wallBtn.isVisible, true);
    assert.equal(wallBtn.isDisabled, false);
    assert.equal(wallBtn.width, 47);
    assert.equal(wallBtn.height, 68);
    assert.equal(typeof wallBtn.image, 'number');
    assert(h.drawnImages.get(wallBtn.image).size.width === 43 && h.drawnImages.get(wallBtn.image).size.height === 64);
    assert(h.drawnImages.get(wallBtn.image).ops.some(o => o.op === 'image' && o.srcId === 40003 && o.colour === undefined && o.secondaryColour === 30 && o.tertiaryColour === 18),
        'Wall swatch must fall back to preferred Brick sprite (40003) when rct1.terrain_edge.iron is absent');
    assert.equal(pathBtn.isVisible, true);
    assert.equal(pathBtn.isDisabled, false);
    assert.equal(pathBtn.width, 47);
    assert.equal(pathBtn.height, 68);
    assert.equal(typeof pathBtn.image, 'number');
    assert(h.drawnImages.get(pathBtn.image).size.width === 43 && h.drawnImages.get(pathBtn.image).size.height === 64);
    assert(h.drawnImages.get(pathBtn.image).ops.some(o => o.op === 'image' && o.srcId === 50002 && o.colour === undefined && o.secondaryColour === 30 && o.tertiaryColour === 18),
        'Path swatch must fall back to preferred Crazy Paving sprite (50002)');
    assert.equal(fenceBtn.isVisible, true);
    assert.equal(fenceBtn.isDisabled, false);
    assert.equal(fenceBtn.width, 47);
    assert.equal(fenceBtn.height, 68);
    assert.equal(typeof fenceBtn.image, 'number', 'Fence swatch ("None") must render as an image button via imageManager');
    const noneDraw = h.drawnImages.get(fenceBtn.image);
    assert(noneDraw && noneDraw.ops.some(o => o.op === 'text' && o.text === '{BLACK}None'),
        'Fence preview sprite must draw crisp black "{BLACK}None" text when missing fence resolves to None');
    assert.equal(fenceBtn.tooltip, 'Fence style: None (click to choose canal fence)');
    assertNoNonGroupOverlap(edRw.widgets, 'Edit Style modal (Riverwalk)');

    // Clicking Wall swatch opens Canal Wall Style popup (excluding Void)
    wallBtn.onClick();
    const wallPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(wallPicker && wallPicker.title === 'Canal Wall Style');
    const wallItems = wallPicker.widgets.filter(w => w.type === 'button');
    assert.equal(wallItems.length, 4, 'Wall popup must exclude Void');
    assert.equal(wallItems[0].width, 66);
    assert.equal(wallItems[0].height, 78);
    assert.deepEqual(
        Array.from(wallItems, b => h.drawnImages.get(b.image).ops.find(o => o.op === 'image').srcId),
        [40001, 40002, 40003, 40004]
    );
    assert.deepEqual(Array.from(wallItems, b => b.tooltip), ['Rock', 'Wood (Red)', 'Brick', 'Stone (Grey)']);
    assertNoNonGroupOverlap(wallPicker.widgets, 'Canal Wall Style popup');

    // Selecting Stone (Grey) MUST keep button in image mode without closing Edit Style modal
    wallItems[3].onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker'), null);
    assert(h.drawnImages.get(edRw.findWidget('canalWallStyleButton').image).ops.some(o => o.op === 'image' && o.srcId === 40004),
        'Wall swatch image must update to Stone (Grey) 40004 and remain intact');
    assert.equal(edRw.findWidget('canalWallStyleButton').tooltip, 'Canal wall: Stone (Grey) (click to change)');

    // Clicking Path swatch opens Path Style popup (excluding Queue & Invisible paths)
    edRw.findWidget('riverwalkPathStyleButton').onClick();
    const pathPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(pathPicker && pathPicker.title === 'Path Style');
    const pathItems = pathPicker.widgets.filter(w => w.type === 'button');
    assert.equal(pathItems.length, 3, 'Path popup must exclude queue-line and invisible footpath surfaces');
    assert.equal(pathItems[0].width, 66);
    assert.equal(pathItems[0].height, 78);
    assert.deepEqual(
        Array.from(pathItems, b => h.drawnImages.get(b.image).ops.find(o => o.op === 'image').srcId),
        [50001, 50002, 50003]
    );
    assert.deepEqual(Array.from(pathItems, b => b.tooltip), ['Tarmac', 'Crazy Paving', 'Dirt']);
    assertNoNonGroupOverlap(pathPicker.widgets, 'Path Style popup');

    // Selecting Dirt (index 2) updates Path swatch live
    pathItems[2].onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker'), null);
    assert(h.drawnImages.get(edRw.findWidget('riverwalkPathStyleButton').image).ops.some(o => o.op === 'image' && o.srcId === 50003),
        'Path swatch image must update to Dirt 50003 and remain intact');
    assert.equal(edRw.findWidget('riverwalkPathStyleButton').tooltip, 'Path style: Dirt (click to change)');

    // Clicking Fence swatch opens Fence Style popup: None first, then fences/railings/hedges, then general walls
    edRw.findWidget('riverwalkFenceStyleButton').onClick();
    const fencePicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(fencePicker && fencePicker.title === 'Fence Style');
    const fenceItems = fencePicker.widgets.filter(w => w.type === 'button');
    assert.deepEqual(Array.from(fenceItems, b => b.tooltip),
        ['None', 'Wooden Post Fence', 'Railings', 'Hedge', 'Brick Wall'],
        'Fence popup must put None first, then fences/railings/hedges, then other walls, excluding waterfalls/doors/invisible');
    assertNoNonGroupOverlap(fencePicker.widgets, 'Fence Style popup');

    // Selecting Wooden Post Fence (index 1 -> 1-color RLE) updates Fence swatch live and shows Primary picker ONLY
    assert.equal(edRw.findWidget('riverwalkFenceColourLabel'), null, 'Fence color pickers must sit directly beside Fence button with no "Color:" label');
    assert.equal(edRw.findWidget('riverwalkFencePrimaryColourPicker').isVisible, false);
    const noneImgId = edRw.findWidget('riverwalkFenceStyleButton').image;
    fenceItems[1].onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker'), null);
    const woodImgId = edRw.findWidget('riverwalkFenceStyleButton').image;
    assert.equal(typeof woodImgId, 'number');
    assert.notEqual(woodImgId, noneImgId);
    const woodDraw = h.drawnImages.get(woodImgId);
    assert(woodDraw && woodDraw.ops.some(o => o.op === 'image' && o.srcId === 60011 && o.x === 21 && o.y === 40 && o.colour === 7 && o.secondaryColour === 30 && o.tertiaryColour === 18),
        '1-color Fence preview must center sprite 60011 inside 43x64 and preserve native pink/yellow secondary/tertiary channels');
    assert.equal(edRw.findWidget('riverwalkFencePrimaryColourPicker').isVisible, true, '1-color fence must show Primary picker');
    assert.equal(edRw.findWidget('riverwalkFenceSecondaryColourPicker').isVisible, false, '1-color fence must hide Secondary picker');
    assert.equal(edRw.findWidget('riverwalkFenceTertiaryColourPicker').isVisible, false, '1-color fence must hide Tertiary picker');
    assertNoNonGroupOverlap(edRw.widgets, 'Edit Style modal (Riverwalk 1-color fence)');

    // Changing Primary colour redraws preview in-place (zero new allocations)
    const allocBeforeColour = h.allocatedImages.size;
    edRw.findWidget('riverwalkFencePrimaryColourPicker').onChange(14);
    assert.equal(h.allocatedImages.size, allocBeforeColour, 'Changing fence colour must redraw in-place without leaking image slots');
    assert.equal(edRw.findWidget('riverwalkFenceStyleButton').image, woodImgId);
    assert(h.drawnImages.get(woodImgId).ops.some(o => o.op === 'image' && o.colour === 14));

    // Selecting Railings (index 2 -> 3-color RLE) shows ALL 3 pickers stacked vertically beside Fence button (12x12 each)
    edRw.findWidget('riverwalkFenceStyleButton').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick();
    const fp1 = edRw.findWidget('riverwalkFencePrimaryColourPicker');
    const fp2 = edRw.findWidget('riverwalkFenceSecondaryColourPicker');
    const fp3 = edRw.findWidget('riverwalkFenceTertiaryColourPicker');
    const fBtnNow = edRw.findWidget('riverwalkFenceStyleButton');
    assert.equal(fp1.isVisible, true);
    assert.equal(fp2.isVisible, true, '3-color fence must show Secondary picker');
    assert.equal(fp3.isVisible, true, '3-color fence must show Tertiary picker');
    assert.equal(fp1.x, fp2.x);
    assert.equal(fp2.x, fp3.x);
    assert(fp1.x > fBtnNow.x + fBtnNow.width, 'Stacked colour pickers must sit to the right of the Fence button');
    assert.equal(fp1.y, fBtnNow.y);
    assert.equal(fp2.y, fBtnNow.y + 12);
    assert.equal(fp3.y, fBtnNow.y + 24);
    assertNoNonGroupOverlap(edRw.widgets, 'Edit Style modal (Riverwalk 3-color fence)');
    fp2.onChange(19);
    fp3.onChange(7);

    // Selecting Hedge (index 3 -> non-colorable) hides ALL 3 pickers and draws native un-remapped sprite
    edRw.findWidget('riverwalkFenceStyleButton').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_3').onClick();
    assert.equal(edRw.findWidget('riverwalkFencePrimaryColourPicker').isVisible, false, 'Non-colorable fence must hide Primary picker');
    assert.equal(edRw.findWidget('riverwalkFenceSecondaryColourPicker').isVisible, false);
    assert.equal(edRw.findWidget('riverwalkFenceTertiaryColourPicker').isVisible, false);
    const hedgeImgId = edRw.findWidget('riverwalkFenceStyleButton').image;
    assert(h.drawnImages.get(hedgeImgId).ops.some(o => o.op === 'image' && o.srcId === 60013 && o.colour === undefined && o.secondaryColour === 30 && o.tertiaryColour === 18),
        'Non-colorable fence preview must preserve native artwork (g.colour undefined, identity secondary=30, tertiary=18)');

    // Switch back to Wooden Post Fence for Edge=0 and Save persistence checks
    edRw.findWidget('riverwalkFenceStyleButton').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_1').onClick();
    assert.equal(edRw.findWidget('riverwalkFenceStyleButton').tooltip, 'Fence style: Wooden Post Fence (click to change)');

    // Editing Boardwalk in Styles tab keeps swatches enabled independently of Water Edge width
    assert.equal(edRw.findWidget('canalWallStyleButton').isDisabled, false);
    assert.equal(edRw.findWidget('riverwalkPathStyleButton').isDisabled, false);
    assert.equal(edRw.findWidget('riverwalkFenceStyleButton').isDisabled, false);

    // Toggle check on Wall swatch button
    edRw.findWidget('canalWallStyleButton').onClick();
    assert(h.ui.getWindow('rwb-visual-object-picker'));
    edRw.findWidget('canalWallStyleButton').onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker'), null);

    edRw.findWidget('stylesTabSaveButton').onClick();
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverwalkStraightenMode, 'low');
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].canalWallEdgeId, 'rct1ll.terrain_edge.stone_grey');
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverwalkPathSurfaceId, 'rct2.footpath_surface.dirt');
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverwalkFencePrimaryColour, 14);
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverwalkFenceId, 'rct2.scenery_wall.wallwdps');

    // Reload persistence check for Wall, Path, and Fence styles inside Styles tab
    const hReload = createHarness({ sharedStore });
    hReload.menuItems['Landscape Editor']();
    const winReload = hReload.ui.getWindow('river-waterfall-builder');
    const edReload = openStylesTabForStyle(winReload, 'Boardwalk', 'Riverwalk');
    assert(hReload.drawnImages.get(edReload.findWidget('canalWallStyleButton').image).ops.some(o => o.op === 'image' && o.srcId === 40004),
        'Persisted Stone (Grey) wall sprite must reload');
    assert(hReload.drawnImages.get(edReload.findWidget('riverwalkPathStyleButton').image).ops.some(o => o.op === 'image' && o.srcId === 50003),
        'Persisted Dirt path sprite must reload');
    assert.equal(edReload.findWidget('riverwalkFenceStyleButton').tooltip, 'Fence style: Wooden Post Fence (click to change)');
    assert.equal(edReload.findWidget('riverwalkFencePrimaryColourPicker').colour, 14, 'Persisted fence primary colour must reload');
    assert.equal(hReload.ctx.riverwalkFenceSecondaryColour, 19, 'Persisted fence secondary colour must reload');
    assert.equal(hReload.ctx.riverwalkFenceTertiaryColour, 7, 'Persisted fence tertiary colour must reload');
    assert.equal(hReload.ctx.riverwalkStraightenMode, 'low', 'Persisted Auto-straighten Low must reload');
    winReload.tabIndex = 0;
    assert.equal(winReload.findWidget('riverwalkStraightenDropdown').selectedIndex, 2, 'Persisted Auto-straighten Low must reload on Water tab');
    winReload.tabIndex = 3;

    // Switching Fence back to "None" cleanly restores the "None" preview image and clears persisted fence ID
    edReload.findWidget('riverwalkFenceStyleButton').onClick();
    const fencePicker2 = hReload.ui.getWindow('rwb-visual-object-picker');
    fencePicker2.widgets.find(w => w.name === 'visualPickerItem_0').onClick();
    assert.equal(edReload.findWidget('riverwalkFenceStyleButton').tooltip, 'Fence style: None (click to choose canal fence)');
    edReload.findWidget('stylesTabSaveButton').onClick();
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverwalkFenceId, '');

    // Switching Styles tab category/style keeps Natural 486px height cleanly
    const edForest = openStylesTabForStyle(winReload, 'Natural', 'Forest');
    assert.equal(edForest.height, 514, 'Forest Styles tab must measure 514px for header + Surface + Trees + Shrubs & Flowers');
    assert.equal(edForest.findWidget('canalWallStyleButton').isVisible, false);
    assert.equal(edForest.findWidget('rockyTreesCountLabel').isVisible, true);
    assert.equal(edForest.findWidget('rockyShrubsCountLabel').isVisible, true);
    assert.equal(edForest.findWidget('sceneryTreeDensityDropdown').isVisible, true);
    assert.equal(edForest.findWidget('sceneryShrubDensityDropdown').isVisible, true);
    assertNoNonGroupOverlap(edForest.widgets, 'Styles tab (Forest)');

    const edRocky = openStylesTabForStyle(winReload, 'Natural', 'Rocky Shore');
    assert.equal(edRocky.height, 514);
    assertNoNonGroupOverlap(edRocky.widgets, 'Styles tab (Rocky Shore)');

    const edGrassy = openStylesTabForStyle(winReload, 'Natural', 'Grassy');
    assert.equal(edGrassy.height, 514);
    assert.equal(edGrassy.findWidget('rockyTreeSlotDensity_0').isDisabled, true);
    assertNoNonGroupOverlap(edGrassy.widgets, 'Styles tab (Grassy)');

    // Map change frees cached imageManager preview allocations
    assert(hReload.allocatedImages.size > 0);
    hReload.triggerMapChange();
    assert.equal(hReload.allocatedImages.size, 0, 'map.change must free all cached preview allocations');
}

// 5. Large park with 35+ wall objects paginates Fence Style picker cleanly (6x4 = 24 per page) inside Styles tab
{
    const manyWalls = [];
    for (let i = 0; i < 35; i++) {
        manyWalls.push({
            index: i,
            identifier: 'custom.scenery_wall.fence_' + i,
            name: 'Fence ' + i,
            baseImageId: 70000 + i
        });
    }
    const h = createHarness({ walls: manyWalls });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    const ed = openStylesTabForStyle(win, 'Boardwalk', 'Riverwalk');
    ed.findWidget('riverwalkFenceStyleButton').onClick();

    const p1 = h.ui.getWindow('rwb-visual-object-picker');
    assert(p1 && p1.title === 'Fence Style');
    assert.equal(p1.findWidget('visualPickerPageLabel').text, 'Page 1 / 2');
    assert.equal(p1.findWidget('visualPickerPrevPage').isDisabled, true);
    assert.equal(p1.findWidget('visualPickerNextPage').isDisabled, false);
    assert.equal(p1.widgets.filter(w => w.name && w.name.startsWith('visualPickerItem_')).length, 24);
    assertNoNonGroupOverlap(p1.widgets, 'Fence Style paginated page 1');

    // Navigate to Page 2 -> remaining 12 swatches (36 total including None)
    p1.findWidget('visualPickerNextPage').onClick();
    const p2 = h.ui.getWindow('rwb-visual-object-picker');
    assert.equal(p2.findWidget('visualPickerPageLabel').text, 'Page 2 / 2');
    assert.equal(p2.findWidget('visualPickerPrevPage').isDisabled, false);
    assert.equal(p2.findWidget('visualPickerNextPage').isDisabled, true);
    assert.equal(p2.widgets.filter(w => w.name && w.name.startsWith('visualPickerItem_')).length, 12);
    assertNoNonGroupOverlap(p2.widgets, 'Fence Style paginated page 2');

    // Pick item 33 on Page 2 -> reopening picker opens directly on Page 2 with item 33 pressed
    p2.findWidget('visualPickerItem_33').onClick();
    assert.equal(ed.findWidget('riverwalkFenceStyleButton').tooltip, 'Fence style: Fence 32 (click to change)');
    ed.findWidget('riverwalkFenceStyleButton').onClick();
    const pReopen = h.ui.getWindow('rwb-visual-object-picker');
    assert.equal(pReopen.findWidget('visualPickerPageLabel').text, 'Page 2 / 2');
    assert.equal(pReopen.findWidget('visualPickerItem_33').isPressed, true);
}

// 6. Riverwalk Bin, Light & Bench visual pickers, 1-10 Frequency spinners & persistence inside Styles tab
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert.equal(win.height, 488);

    // Open Riverwalk inside Styles tab (438px)
    const ed = openStylesTabForStyle(win, 'Boardwalk', 'Riverwalk');
    assert.equal(ed.height, 438);
    for (const w of ed.widgets.filter(x => x.isVisible !== false)) {
        assert(w.x >= 0 && w.x + w.width <= ed.width, 'Styles tab Boardwalk widget fits horizontally: ' + (w.name || w.text));
        assert(w.y >= 43 && w.y + w.height <= ed.height, 'Styles tab Boardwalk widget fits vertically: ' + (w.name || w.text));
    }
    assertNoNonGroupOverlap(ed.widgets, 'Styles tab (Boardwalk furniture pickers)');

    // Pre-populated Riverwalk defaults to Litter Bin (5), Lamp (4), Bench (7) when present in park
    assert.equal(ed.findWidget('riverwalkBinStyleButton').width, 47);
    assert.equal(ed.findWidget('riverwalkBinStyleButton').height, 68);
    assert.equal(ed.findWidget('riverwalkBinStyleButton').tooltip, 'Bin style: Litter Bin (click to change)');
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').text, '5');
    assert.equal(ed.findWidget('riverwalkLightFreqSpinner').text, '4');
    assert.equal(ed.findWidget('riverwalkBenchFreqSpinner').text, '7');

    // Clear Bin to None -> spinner disables, then re-pick Litter Bin -> spinner enables
    ed.findWidget('riverwalkBinStyleButton').onClick();
    const binPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(binPicker && binPicker.title === 'Bin Style');
    assert.deepEqual(
        Array.from(binPicker.widgets.filter(w => w.type === 'button'), b => b.tooltip),
        ['None', 'Litter Bin', 'Mine Bin']
    );
    binPicker.findWidget('visualPickerItem_0').onClick();
    assert.equal(ed.findWidget('riverwalkBinStyleButton').tooltip, 'Bin style: None (click to choose)');
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').isDisabled, true);
    ed.findWidget('riverwalkBinStyleButton').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_1').onClick();
    assert.equal(ed.findWidget('riverwalkBinStyleButton').tooltip, 'Bin style: Litter Bin (click to change)');
    assert(h.drawnImages.get(ed.findWidget('riverwalkBinStyleButton').image).ops.some(
        o => o.op === 'image' && o.srcId === 80001 && o.colour === undefined && o.secondaryColour === 30 && o.tertiaryColour === 18),
        'Furniture preview must draw native artwork with identity secondary/tertiary colours');
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').isDisabled, false);

    // Light picker excludes Fire Hydrant, TVs, Fountains -> pick Daisy Lamp
    ed.findWidget('riverwalkLightStyleButton').onClick();
    const lightPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(lightPicker && lightPicker.title === 'Light Style');
    assert.deepEqual(
        Array.from(lightPicker.widgets.filter(w => w.type === 'button'), b => b.tooltip),
        ['None', 'Lamp', 'Daisy Lamp']
    );
    lightPicker.findWidget('visualPickerItem_2').onClick();
    assert.equal(ed.findWidget('riverwalkLightFreqSpinner').isDisabled, false);

    // Bench picker shows None + Benches
    ed.findWidget('riverwalkBenchStyleButton').onClick();
    const benchPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(benchPicker && benchPicker.title === 'Bench Style');
    assert.deepEqual(
        Array.from(benchPicker.widgets.filter(w => w.type === 'button'), b => b.tooltip),
        ['None', 'Bench', 'Stone Bench']
    );
    benchPicker.findWidget('visualPickerItem_1').onClick();
    assert.equal(ed.findWidget('riverwalkBenchFreqSpinner').isDisabled, false);

    // Step Bin Freq down to 1 and up to 10 (clamped to 1..10)
    const binSpin = ed.findWidget('riverwalkBinFreqSpinner');
    for (let s = 0; s < 6; s++) binSpin.onDecrement();
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').text, '1');
    for (let s = 0; s < 12; s++) binSpin.onIncrement();
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').text, '10');
    binSpin.onDecrement(); // 9
    ed.findWidget('riverwalkLightFreqSpinner').onDecrement(); // 4 -> 3
    ed.findWidget('riverwalkBenchFreqSpinner').onDecrement(); // 7 -> 6

    // Editing furniture in Styles tab saves cleanly without Edge dependence
    assert.equal(ed.findWidget('riverwalkBinStyleButton').isDisabled, false);
    assert.equal(ed.findWidget('riverwalkBinFreqSpinner').isDisabled, false);
    ed.findWidget('stylesTabSaveButton').onClick();

    // Reload persistence check for Bin, Light, Bench & Frequencies
    const h2 = createHarness({ sharedStore });
    h2.menuItems['Landscape Editor']();
    const win2 = h2.ui.getWindow('river-waterfall-builder');
    assert.equal(win2.height, 488);
    const ed2 = openStylesTabForStyle(win2, 'Boardwalk', 'Riverwalk');
    assert.equal(ed2.height, 438);
    assert.equal(ed2.findWidget('riverwalkBinStyleButton').tooltip, 'Bin style: Litter Bin (click to change)');
    assert.equal(ed2.findWidget('riverwalkLightStyleButton').tooltip, 'Light style: Daisy Lamp (click to change)');
    assert.equal(ed2.findWidget('riverwalkBenchStyleButton').tooltip, 'Bench style: Bench (click to change)');
    assert.equal(ed2.findWidget('riverwalkBinFreqSpinner').text, '9');
    assert.equal(ed2.findWidget('riverwalkLightFreqSpinner').text, '3');
    assert.equal(ed2.findWidget('riverwalkBenchFreqSpinner').text, '6');

    h2.triggerMapChange();
    assert.equal(h2.allocatedImages.size, 0, 'map.change must free both fence and furniture preview allocations');
}

// 7. Unified Styles tab scenery controls across Tropical Beach, Forest & Rocky Shore:
//    Ground/Wall swatches, Trees + Shrubs & Flowers, Density dropdowns, 1-5 item ratios, & colour pickers
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    // Open Tropical Beach in Styles tab
    const edTb = openStylesTabForStyle(win, 'Natural', 'Tropical Beach');
    assert.equal(edTb.height, 514, 'Tropical Beach Styles tab must use 514px height');
    for (const w of edTb.widgets.filter(x => x.isVisible !== false)) {
        assert(w.x >= 0 && w.x + w.width <= edTb.width, 'Tropical Beach widget fits horizontally: ' + (w.name || w.text));
        assert(w.y >= 43 && w.y + w.height <= edTb.height, 'Tropical Beach widget fits vertically: ' + (w.name || w.text));
    }
    assert.equal(edTb.findWidget('tropicalTreesCountLabel'), null, 'Obsolete single-row Tropical label must be removed');
    assert.equal(edTb.findWidget('rockyTreesCountLabel').isVisible, true);
    assert.equal(edTb.findWidget('rockyTreesCountLabel').text, 'Trees: 1 / 5', 'Pre-populated Tropical resolves Stock Palm (tpm) in mock park');
    assert.equal(edTb.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: None');
    assert.equal(edTb.findWidget('sceneryTreeDensityDropdown').selectedIndex, 1);
    assert.equal(edTb.findWidget('sceneryShrubDensityDropdown').selectedIndex, 1);

    // Click Tree slot 0 -> opens multi-select Tropical Beach Trees popup with larger 66x78 swatches (62x74 canvas)
    edTb.findWidget('rockyTreeSlotButton_0').onClick();
    const treeWin = h.ui.getWindow('rwb-visual-object-picker');
    assert(treeWin && treeWin.title === 'Tropical Beach Trees');
    const itemBtns = treeWin.widgets.filter(w => w.name && w.name.startsWith('visualPickerItem_'));
    assert.equal(itemBtns.length, 6, 'Must list all 6 loaded trees (palms + non-palms) while excluding non-tree Cabana Porch');
    assert.equal(itemBtns[0].width, 66);
    assert.equal(itemBtns[0].height, 78);
    const tallPalmDraw = h.drawnImages.get(itemBtns[0].image);
    assert(tallPalmDraw && tallPalmDraw.size.width === 62 && tallPalmDraw.size.height === 74);
    assert(tallPalmDraw.ops.some(o => o.op === 'image' && o.srcId === 85001 && o.y === 91),
        'Tall 100px tree sprite must anchor near top (dy = 1 - (-90) = 91) so fronds are not cropped');
    assert.deepEqual(
        Array.from(itemBtns, b => b.tooltip),
        [
            'Canary Palm (click to select)',
            'Colorable Palm (click to select)',
            'Stock Palm (selected - click to remove)',
            'Neon Tree (click to select)',
            'Oak Tree (click to select)',
            'Caucasian Fir (click to select)'
        ]
    );
    assertNoNonGroupOverlap(treeWin.widgets, 'Tropical Beach Trees popup');

    // Deselect pre-populated Stock Palm (2) -> verifies empty state '{BLACK}None' and disabled ratios
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick();
    assert.equal(edTb.findWidget('rockyTreesCountLabel').text, 'Trees: None');
    for (let s = 0; s < 5; s++) {
        const sb = edTb.findWidget('rockyTreeSlotButton_' + s);
        const draw = h.drawnImages.get(sb.image);
        assert(draw && draw.size.width === 43 && draw.size.height === 64);
        assert(draw.ops.some(o => o.op === 'text' && o.text === '{BLACK}None'),
            'Empty tree slot must draw crisp black "{BLACK}None" text');
        const td = edTb.findWidget('rockyTreeSlotDensity_' + s);
        assert.deepEqual(Array.from(td.items), ['1', '2', '3', '4', '5']);
        assert.equal(td.selectedIndex, 2, 'Empty slot defaults to ratio 3 (index 2)');
        assert.equal(td.isDisabled, true);
    }

    // Pick 0-color Canary Palm (0), 2-color Colorable Palm (1), and non-palm Oak Tree (4)
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_0').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_1').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_4').onClick();
    const afterPick = h.ui.getWindow('rwb-visual-object-picker');
    assert(afterPick && afterPick.title === 'Tropical Beach Trees', 'Multi-select tree picker must remain open while toggling trees');
    assert.equal(afterPick.findWidget('visualPickerFooterLabel').text, 'Selected: 3 / 5');
    assert.equal(edTb.findWidget('rockyTreesCountLabel').text, 'Trees: 3 / 5');

    // Slot 0 (Canary Palm: 0 colors) hides colour pickers; Slot 1 (Colorable Palm: 2 colors) shows Primary & Secondary only
    assert.equal(edTb.findWidget('rockyTreeSlotPrimary_0').isVisible, false);
    assert.equal(edTb.findWidget('rockyTreeSlotPrimary_1').isVisible, true);
    assert.equal(edTb.findWidget('rockyTreeSlotSecondary_1').isVisible, true);
    assert.equal(edTb.findWidget('rockyTreeSlotTertiary_1').isVisible, false);
    assertNoNonGroupOverlap(edTb.widgets, 'Edit Style modal (Tropical Beach 3 trees + colour pickers)');

    // Customize Slot 1 colours + Slot 0 ratio weight (5) + overall Tropical Trees/Shrubs Density
    const allocBefore = h.allocatedImages.size;
    edTb.findWidget('rockyTreeSlotPrimary_1').onChange(21);
    edTb.findWidget('rockyTreeSlotSecondary_1').onChange(29);
    assert.equal(h.allocatedImages.size, allocBefore, 'Changing tree slot colour must redraw in-place without leaking image slots');
    edTb.findWidget('rockyTreeSlotDensity_0').onChange(4); // weight 5
    edTb.findWidget('sceneryTreeDensityDropdown').onChange(2); // High

    // Select 2 more (Stock Palm + Neon Tree -> 5/5) then attempt a 6th (Caucasian Fir) -> capped cleanly at 5
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_2').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_3').onClick();
    h.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_5').onClick();
    assert.equal(edTb.findWidget('rockyTreesCountLabel').text, 'Trees: 5 / 5');
    assert.equal(h.ctx.selectedTropicalTrees.length, 5);
    h.ui.getWindow('rwb-visual-object-picker').findWidget('tropicalTreePickerDone').onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker'), null);

    // Tropical Beach Shrubs & Flowers picker -> add Bush (index 0) and set weight 4 & overall Shrub density Low
    edTb.findWidget('rockyShrubSlotButton_0').onClick();
    const tbShrubPicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(tbShrubPicker && tbShrubPicker.title === 'Tropical Beach Shrubs & Flowers');
    tbShrubPicker.findWidget('visualPickerItem_0').onClick(); // Bush
    assert.equal(edTb.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5');
    edTb.findWidget('rockyShrubSlotDensity_0').onChange(3); // weight 4
    edTb.findWidget('sceneryShrubDensityDropdown').onChange(0); // Low
    tbShrubPicker.findWidget('tropicalTreePickerDone').onClick();

    assert.equal(edTb.findWidget('rockyTreeSlotButton_0').isDisabled, false);
    edTb.findWidget('stylesTabSaveButton').onClick();

    // Reload persistence check for Tropical Beach trees, shrubs, weights, colours & densities
    const h2 = createHarness({ sharedStore });
    h2.menuItems['Landscape Editor']();
    const win2 = h2.ui.getWindow('river-waterfall-builder');
    const ed2Tb = openStylesTabForStyle(win2, 'Natural', 'Tropical Beach');
    assert.equal(ed2Tb.findWidget('rockyTreesCountLabel').text, 'Trees: 5 / 5');
    assert.equal(ed2Tb.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5');
    assert.equal(ed2Tb.findWidget('rockyTreeSlotPrimary_1').colour, 21);
    assert.equal(ed2Tb.findWidget('rockyTreeSlotSecondary_1').colour, 29);
    assert.equal(ed2Tb.findWidget('rockyTreeSlotDensity_0').selectedIndex, 4, 'Weight 5 must persist across reload');
    assert.equal(ed2Tb.findWidget('rockyShrubSlotDensity_0').selectedIndex, 3, 'Tropical shrub weight 4 must persist across reload');
    assert.equal(ed2Tb.findWidget('sceneryTreeDensityDropdown').selectedIndex, 2);
    assert.equal(ed2Tb.findWidget('sceneryShrubDensityDropdown').selectedIndex, 0);
    assert.equal(ed2Tb.findWidget('rockyTreeSlotButton_2').tooltip, 'Tree 3: Oak Tree (click to change)');

    // Switching to Forest shows Forest's independent Trees, Shrubs & Densities inside Styles tab
    const ed2For = openStylesTabForStyle(win2, 'Natural', 'Forest');
    assert.equal(ed2For.height, 514);
    assert.equal(ed2For.findWidget('rockyTreesCountLabel').text, 'Trees: None');
    assert.equal(ed2For.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5', 'Pre-populated Forest resolves Bush (tsh0)');
    assert.equal(ed2For.findWidget('sceneryTreeDensityDropdown').selectedIndex, 2, 'Pre-populated Forest tree density starts High');
    assert.equal(ed2For.findWidget('sceneryShrubDensityDropdown').selectedIndex, 1, 'Pre-populated Forest shrub density starts Medium');
    assert.equal(ed2For.findWidget('rockyTreeSlotDensity_0').isDisabled, true);

    // Clicking Tree slot 0 in Forest opens "Forest Trees" with woodland/non-palm trees listed first
    ed2For.findWidget('rockyTreeSlotButton_0').onClick();
    const forestPicker = h2.ui.getWindow('rwb-visual-object-picker');
    assert(forestPicker && forestPicker.title === 'Forest Trees');
    const forestItemBtns = forestPicker.widgets.filter(w => w.name && w.name.startsWith('visualPickerItem_'));
    assert.deepEqual(
        Array.from(forestItemBtns, b => b.tooltip),
        [
            'Neon Tree (click to select)',
            'Oak Tree (click to select)',
            'Caucasian Fir (click to select)',
            'Canary Palm (click to select)',
            'Colorable Palm (click to select)',
            'Stock Palm (click to select)'
        ]
    );
    forestPicker.findWidget('visualPickerItem_1').onClick(); // Oak Tree
    h2.ui.getWindow('rwb-visual-object-picker').findWidget('visualPickerItem_4').onClick(); // Colorable Palm
    assert.equal(ed2For.findWidget('rockyTreesCountLabel').text, 'Trees: 2 / 5');
    assert.equal(ed2For.findWidget('rockyTreeSlotButton_0').tooltip, 'Tree 1: Oak Tree (click to change)');
    ed2For.findWidget('rockyTreeSlotPrimary_1').onChange(30);
    ed2For.findWidget('rockyTreeSlotDensity_0').onChange(4); // weight 5
    ed2For.findWidget('sceneryTreeDensityDropdown').onChange(0); // Low

    // Forest Shrubs & Flowers: already has Bush (0), test non-recolorable pink Gardens (tg15, index 1) colour picker hiding
    ed2For.findWidget('rockyShrubSlotButton_0').onClick();
    const fsPicker = h2.ui.getWindow('rwb-visual-object-picker');
    assert(fsPicker && fsPicker.title === 'Forest Shrubs & Flowers');
    ed2For.findWidget('rockyShrubSlotDensity_0').onChange(0); // weight 1 on Bush
    ed2For.findWidget('sceneryShrubDensityDropdown').onChange(2); // High
    fsPicker.findWidget('visualPickerItem_1').onClick(); // Gardens (tg15)
    assert.equal(ed2For.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 2 / 5');
    assert.equal(ed2For.findWidget('rockyShrubSlotButton_1').tooltip, 'Shrub/Flower 2: Gardens (click to change)');
    assert.equal(ed2For.findWidget('rockyShrubSlotPrimary_1').isVisible, false, 'tg15 (no primary flag) must hide Primary picker');
    assert.equal(ed2For.findWidget('rockyShrubSlotSecondary_1').isVisible, false, 'tg15 must hide Secondary picker even though sprite has 208..210 pixels');
    assert.equal(ed2For.findWidget('rockyShrubSlotTertiary_1').isVisible, false, 'tg15 must hide Tertiary picker');
    const gardensImgId = ed2For.findWidget('rockyShrubSlotButton_1').image;
    assert(h2.drawnImages.get(gardensImgId).ops.some(
        o => o.op === 'image' && o.srcId === 85008 && o.colour === undefined && o.secondaryColour === 30 && o.tertiaryColour === 18),
        'Non-recolorable Gardens (tg15) preview must pass BrightPink (30) + Yellow (18) identity maps instead of Colour::black (0)');
    fsPicker.findWidget('visualPickerItem_1').onClick(); // Unselect Gardens
    assert.equal(ed2For.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5');
    ed2For.findWidget('stylesTabSaveButton').onClick();

    // Rocky Shore UI in Styles tab: 5 Trees + 5 Shrubs/Rocks + independent persistence
    const ed2Rock = openStylesTabForStyle(win2, 'Natural', 'Rocky Shore');
    assert.equal(ed2Rock.findWidget('rockyTreesCountLabel').text, 'Trees: 1 / 5', 'Pre-populated Rocky resolves Caucasian Fir (tcf)');
    assert.equal(ed2Rock.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5', 'Pre-populated Rocky resolves Bush (tsh0)');
    ed2Rock.findWidget('rockyTreeSlotButton_0').onClick();
    const rtPicker = h2.ui.getWindow('rwb-visual-object-picker');
    assert(rtPicker && rtPicker.title === 'Rocky Shore Trees');
    rtPicker.findWidget('visualPickerItem_2').onClick(); // Toggle off Caucasian Fir -> 0/5
    rtPicker.findWidget('visualPickerItem_1').onClick(); // Oak Tree -> 1/5
    assert.equal(ed2Rock.findWidget('rockyTreesCountLabel').text, 'Trees: 1 / 5');
    ed2Rock.findWidget('rockyTreeSlotDensity_0').onChange(4); // weight 5
    ed2Rock.findWidget('sceneryTreeDensityDropdown').onChange(2); // High
    ed2Rock.findWidget('rockyShrubSlotButton_0').onClick();
    const rsPicker = h2.ui.getWindow('rwb-visual-object-picker');
    assert(rsPicker && rsPicker.title === 'Rocky Shore Shrubs & Flowers', 'Clicking shrub slot switches picker to Shrubs & Flowers');
    rsPicker.findWidget('visualPickerItem_1').onClick(); // Gardens alongside Bush
    assert.equal(ed2Rock.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 2 / 5');
    assert.equal(ed2Rock.findWidget('rockyShrubSlotPrimary_0').isVisible, true);
    ed2Rock.findWidget('rockyShrubSlotPrimary_0').onChange(18);
    ed2Rock.findWidget('rockyShrubSlotDensity_1').onChange(0); // weight 1
    ed2Rock.findWidget('sceneryShrubDensityDropdown').onChange(0); // Low
    assertNoNonGroupOverlap(ed2Rock.widgets, 'Styles tab (Rocky Shore populated slots)');
    ed2Rock.findWidget('stylesTabSaveButton').onClick();

    // Switch back to Water tab Forest before h3 reload check + Pool width default
    win2.tabIndex = 0;
    win2.findWidget('landscapingTypeDropdown').onChange(1); // Forest
    const forestInfo3 = h2.ui.getWindow('rwb-style-info-dialog');
    if (forestInfo3) forestInfo3.findWidget('infoOkButton').onClick();
    win2.findWidget('waterfallPoolWidthDropdown').onChange(2); // Wider (+2 tiles/side)
    const h3 = createHarness({ sharedStore });
    h3.menuItems['Landscape Editor']();
    const win3 = h3.ui.getWindow('river-waterfall-builder');
    assert.equal(win3.height, 488);
    assert.equal(win3.findWidget('waterfallPoolWidthDropdown').selectedIndex, 2, 'Default Pool width must persist across reloads');
    const ed3For = openStylesTabForStyle(win3, 'Natural', 'Forest');
    assert.equal(ed3For.findWidget('rockyTreesCountLabel').text, 'Trees: 2 / 5');
    assert.equal(ed3For.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5');
    assert.equal(ed3For.findWidget('sceneryTreeDensityDropdown').selectedIndex, 0, 'Forest Low tree density must persist');
    assert.equal(ed3For.findWidget('sceneryShrubDensityDropdown').selectedIndex, 2, 'Forest High shrub density must persist');
    assert.equal(ed3For.findWidget('rockyTreeSlotButton_0').tooltip, 'Tree 1: Oak Tree (click to change)');
    assert.equal(ed3For.findWidget('rockyTreeSlotPrimary_1').colour, 30);
    assert.equal(h3.ctx.selectedForestTrees[0].weight, 5);
    assert.equal(h3.ctx.selectedForestShrubs[0].weight, 1);
    assert.equal(h3.ctx.selectedTropicalTrees.length, 5);
    assert.equal(h3.ctx.selectedTropicalShrubs.length, 1);
    assert.equal(h3.ctx.sceneryStyleDensities.tropical.trees, 'high');
    assert.equal(h3.ctx.sceneryStyleDensities.tropical.shrubs, 'low');
    assert.equal(h3.ctx.selectedRockyTrees.length, 1);
    assert.equal(h3.ctx.selectedRockyTrees[0].weight, 5);
    assert.equal(h3.ctx.sceneryStyleDensities.rocky.trees, 'high');
    assert.equal(h3.ctx.sceneryStyleDensities.rocky.shrubs, 'low');
    assert.equal(h3.ctx.selectedRockyShrubs.length, 2);
    assert.equal(h3.ctx.selectedRockyShrubs[0].primaryColour, 18);
    assert.equal(h3.ctx.selectedRockyShrubs[1].weight, 1);

    h3.triggerMapChange();
    assert.equal(h3.allocatedImages.size, 0, 'map.change must free all cached preview allocations including tree slots');
}

// 8. Grassy style: unified 1-5 Trees & Shrubs/Rocks, independent persistence, untouched terrain surfaceStyle, and silent empty build
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert.equal(win.findWidget('landscapingTypeDropdown').selectedIndex, 2, 'Grassy starts at alphabetical index 2');
    const ed = openStylesTabForStyle(win, 'Natural', 'Grassy');
    assert.equal(ed.findWidget('rockyTreesCountLabel').text, 'Trees: None');
    assert.equal(ed.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5', 'Pre-populated Grassy resolves Bush (tsh0)');

    // Open Grassy Trees picker (woodland-first) & select Oak Tree + adjust Bush
    ed.findWidget('rockyTreeSlotButton_0').onClick();
    const gTreePicker = h.ui.getWindow('rwb-visual-object-picker');
    assert(gTreePicker && gTreePicker.title === 'Grassy Trees');
    assert.equal(gTreePicker.findWidget('visualPickerItem_1').tooltip, 'Oak Tree (click to select)');
    gTreePicker.findWidget('visualPickerItem_1').onClick();
    assert.equal(ed.findWidget('rockyTreesCountLabel').text, 'Trees: 1 / 5');
    ed.findWidget('rockyTreeSlotDensity_0').onChange(4); // weight 5
    ed.findWidget('sceneryTreeDensityDropdown').onChange(2); // High
    ed.findWidget('rockyShrubSlotPrimary_0').onChange(14);
    ed.findWidget('rockyShrubSlotDensity_0').onChange(0); // weight 1
    ed.findWidget('sceneryShrubDensityDropdown').onChange(0); // Low
    ed.findWidget('stylesTabSaveButton').onClick();
    win.tabIndex = 0;
    win.findWidget('landscapingWidthSpinner').onIncrement(); // 2 -> 3

    // Reload persistence check for Grassy
    const hReload = createHarness({ sharedStore });
    hReload.menuItems['Landscape Editor']();
    const winR = hReload.ui.getWindow('river-waterfall-builder');
    assert.equal(winR.findWidget('landscapingTypeDropdown').selectedIndex, 2);
    const edR = openStylesTabForStyle(winR, 'Natural', 'Grassy');
    assert.equal(edR.findWidget('rockyTreesCountLabel').text, 'Trees: 1 / 5');
    assert.equal(edR.findWidget('rockyShrubsCountLabel').text, 'Shrubs & Flowers: 1 / 5');
    assert.equal(edR.findWidget('rockyTreeSlotDensity_0').selectedIndex, 4);
    assert.equal(edR.findWidget('sceneryTreeDensityDropdown').selectedIndex, 2);
    assert.equal(edR.findWidget('sceneryShrubDensityDropdown').selectedIndex, 0);
    assert.equal(hReload.ctx.selectedGrassyShrubs[0].id, 'rct2.scenery_small.tg17', 'Missing shrub entry is preserved cleanly');
    assert.equal(hReload.ctx.riverResolveSelectedTreesV09141('grassy_shrubs')[0].config.primaryColour, 14);
    assert.equal(hReload.ctx.selectedForestTrees.some(t => t.id === 'rct2.scenery_small.tco'), false, 'Grassy Oak Tree must not leak into Forest');
    assert.equal(hReload.ctx.riverResolveSelectedTreesV09141('forest').length, 0, 'Grassy selections stay independent from Forest');
    winR.tabIndex = 0;

    // Edge collection leaves terrain surfaceStyle untouched and places scenery on Edge halo; 0 trees + 0 shrubs skips silently with NO popup error
    const grid = {};
    for (let x = 4; x <= 28; x++) {
        for (let y = 4; y <= 24; y++) {
            grid[x + ',' + y] = { type: 'surface', surfaceStyle: 0, baseHeight: 14, slope: 0, waterHeight: 0, edgeStyle: 0, hasOwnership: true };
        }
    }
    const gBed = [], gBank = [];
    for (let x = 8; x <= 22; x++) {
        grid[x + ',10'].waterHeight = 16;
        gBed.push({ x, y: 10 });
        gBank.push({ x, y: 9 }, { x, y: 11 });
    }
    const placedActions = [];
    const errorPopups = [];
    hReload.ctx.getSurface = (x, y) => grid[x + ',' + y] || null;
    hReload.ctx.map.getTile = (x, y) => grid[x + ',' + y] ? { numElements: 1, elements: [grid[x + ',' + y]], getElement(i) { return this.elements[i]; } } : null;
    hReload.ctx.context.queryAction = (act, args, cb) => cb({ error: 0 });
    hReload.ctx.context.executeAction = (act, args, cb) => {
        if (act === 'smallsceneryplace') placedActions.push(args);
        cb({ error: 0 });
    };
    hReload.ctx.ui.showError = (t, m) => errorPopups.push([t, m]);

    hReload.ctx.landscapingWidth = 3;
    const edgeRes = hReload.ctx.riverCollectGrassyEdgeV09153(gBed, gBank, false);
    assert(edgeRes.edgeCount > 0, 'Grassy Edge collection must record outer Edge halo tiles');
    const flushRes = hReload.ctx.riverFlushGrassySceneryV09153('test');
    assert.notEqual(flushRes, 'no_scenery');
    assert(placedActions.length > 0, 'Grassy with selected trees & shrubs must place Edge scenery');
    assert.equal(errorPopups.length, 0);
    for (const k of Object.keys(grid)) {
        assert.equal(grid[k].surfaceStyle, 0, 'Grassy must NOT repaint any terrain surfaceStyle');
    }

    // Clear Grassy trees + shrubs -> empty plain Grassy build skips silently with ZERO error popups
    hReload.ctx.selectedGrassyTrees = [];
    hReload.ctx.selectedGrassyShrubs = [];
    hReload.ctx.riverCollectGrassyEdgeV09153(gBed, gBank, false);
    const silentRes = hReload.ctx.riverFlushGrassySceneryV09153('test-empty');
    assert.equal(silentRes, 'empty_silent', 'Plain Grassy (0 trees + 0 shrubs) must return empty_silent');
    assert.equal(errorPopups.length, 0, 'Plain Grassy (0 trees + 0 shrubs) must NOT show an error popup');
}

console.log('PASS: OpenRCT2-native tabbed UI, colour picker auto-hide, spinners, modal Edit Style, visual Wall/Path/Fence/Furniture/Tree pickers, Grassy dual scenery, pagination, and auto-save persistence verified');
