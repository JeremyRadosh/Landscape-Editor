// Regression tests for Modal Edit Style popup, pre-populated built-ins, legacy migration,
// custom Save As / rename / delete fallback, and cross-park missing object notices (Issue #138).
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function createHarness(opts) {
    const sharedStore = (opts && opts.sharedStore) || {};
    const uiErrors = [];
    const textInputs = [];
    const walls = (opts && opts.walls) || [
        { index: 3, identifier: 'rct2.scenery_wall.wallwf32', name: 'Waterfall', baseImageId: 60001 },
        { index: 7, identifier: 'fidwell.v1.scenery_wall.wallwf32', name: 'Waterfall (Colorable)', baseImageId: 60002 },
        { index: 8, identifier: 'rct2.scenery_wall.wallwdps', name: 'Wooden Post Fence', baseImageId: 60011 },
        { index: 9, identifier: 'rct2.scenery_wall.wallbb8', name: 'Brick Wall 2', baseImageId: 60012 }
    ];
    const terrainEdges = (opts && opts.terrainEdges) || [
        { index: 0, identifier: 'rct2.terrain_edge.rock', name: 'Rock', baseImageId: 40001 },
        { index: 1, identifier: 'rct1.terrain_edge.brick', name: 'Brick', baseImageId: 40003 },
        { index: 2, identifier: 'rct1ll.terrain_edge.stone_grey', name: 'Stone (Grey)', baseImageId: 40004 },
        { index: 3, identifier: 'rct1.terrain_edge.iron', name: 'Iron', baseImageId: 40006 }
    ];
    const footpathSurfaces = (opts && opts.footpathSurfaces) || [
        { index: 0, identifier: 'rct1.footpath_surface.tarmac', name: 'Tarmac', flags: 0, baseImageId: 50001 },
        { index: 1, identifier: 'rct2.footpath_surface.crazy_paving', name: 'Crazy Paving', flags: 0, baseImageId: 50002 },
        { index: 2, identifier: 'rct2.footpath_surface.dirt', name: 'Dirt', flags: 0, baseImageId: 50003 }
    ];
    const footpathAdditions = (opts && opts.footpathAdditions) || [
        { index: 0, identifier: 'rct2.footpath_item.litter1', name: 'Litter Bin', baseImageId: 80001 },
        { index: 1, identifier: 'rct2.footpath_item.lamp1', name: 'Lamp', baseImageId: 80003 },
        { index: 2, identifier: 'rct2.footpath_item.bench1', name: 'Bench', baseImageId: 80005 }
    ];
    const smallScenery = (opts && Object.prototype.hasOwnProperty.call(opts, 'smallScenery'))
        ? opts.smallScenery
        : [
            { index: 0, identifier: 'rct2.scenery_small.tco', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85004 },
            { index: 1, identifier: 'rct2.scenery_small.tcl', name: 'Larch', flags: (1 << 28) | 1, baseImageId: 85005 },
            { index: 2, identifier: 'rct2.scenery_small.tsh0', name: 'Bush', flags: 1 << 10, baseImageId: 85006 },
            { index: 3, identifier: 'rct2.scenery_small.tpm', name: 'Stock Palm', flags: (1 << 28) | 1, baseImageId: 85007 },
            { index: 4, identifier: 'custom.scenery_small.park_a_tree', name: 'Park A Exclusive Tree', flags: (1 << 28) | 1, baseImageId: 85008 }
        ];

    const windows = new Map();
    const menuItems = {};
    let nextAlloc = 1000;

    function wrapWidgets(winRef, raw) {
        return raw.map(w => {
            const copy = Object.assign({ isVisible: true, isDisabled: false }, w);
            if (copy.type === 'spinner' && !Object.prototype.hasOwnProperty.call(copy, 'text')) {
                copy.text = String(copy.value || 0);
            }
            if (copy.type === 'textbox' && typeof copy.onChange === 'function') {
                const origChange = copy.onChange;
                copy.setText = (v) => { copy.text = v; origChange(v); };
            }
            return copy;
        });
    }

    function createWindow(desc) {
        let activeTab = desc.tabIndex || 0;
        let activeWidgets = [];
        const win = {
            classification: desc.classification,
            title: desc.title,
            colours: desc.colours,
            width: desc.width,
            height: desc.height,
            get tabIndex() { return activeTab; },
            set tabIndex(v) {
                activeTab = v;
                if (desc.tabs && desc.tabs[activeTab]) win.widgets = desc.tabs[activeTab].widgets;
                if (typeof desc.onTabChange === 'function') desc.onTabChange.call(win);
            },
            get widgets() { return activeWidgets; },
            set widgets(next) { activeWidgets = wrapWidgets(win, next || []); },
            findWidget(name) { return activeWidgets.find(w => w.name === name) || null; },
            close() {
                if (windows.get(desc.classification) === win) {
                    windows.delete(desc.classification);
                }
                if (typeof desc.onClose === 'function') desc.onClose();
            }
        };
        if (desc.tabs && desc.tabs[activeTab]) {
            win.widgets = desc.tabs[activeTab].widgets;
        } else {
            win.widgets = desc.widgets;
        }
        windows.set(desc.classification, win);
        return win;
    }

    const ui = {
        width: 1280,
        height: 800,
        mainViewport: { visibilityFlags: 0 },
        imageManager: {
            allocate(c) { const s = nextAlloc; nextAlloc += c; return { start: s, count: c }; },
            free() {},
            getPixelData() { return { type: 'raw', width: 1, height: 1, data: new Uint8Array([120]) }; },
            draw(id, size, cb) {
                cb({
                    width: size.width, height: size.height, fill: 0,
                    clear() {}, measureText(t) { return { width: String(t).length * 6, height: 10 }; },
                    getImage(srcId) { return { id: srcId, width: 32, height: 24, offset: { x: -16, y: -20 } }; },
                    text() {}, image() {}
                });
            }
        },
        getWindow(cls) { return windows.get(cls) || null; },
        openWindow(desc) { return createWindow(desc); },
        registerMenuItem(name, cb) { menuItems[name] = cb; },
        showError(t, m) { uiErrors.push({ t, m }); },
        showTextInput(desc) { textInputs.push(desc); }
    };

    const sandbox = {
        ui,
        context: {
            sharedStorage: {
                get(k) { return Object.prototype.hasOwnProperty.call(sharedStore, k) ? sharedStore[k] : undefined; },
                set(k, v) { sharedStore[k] = JSON.parse(JSON.stringify(v)); }
            },
            subscribe() { return { dispose() {} }; },
            setInterval() { return 1; }, clearInterval() {},
            setTimeout(fn) { fn(); return 1; }, clearTimeout() {}
        },
        map: {
            size: { x: 64, y: 64 },
            getTile() {
                return {
                    numElements: 1,
                    elements: [{ type: 'surface', baseHeight: 14, slope: 0, waterHeight: 0, hasOwnership: true }],
                    getElement(i) { return this.elements[i]; }
                };
            }
        },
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
        registerPlugin(meta) { sandbox.__registered = meta; }
    };
    sandbox.globalThis = sandbox;
    const ctx = vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(ctx, { timeout: 10000 });
    sandbox.__registered.main();
    return { ctx, ui, sharedStore, menuItems, uiErrors, textInputs };
}

// 1. Pre-populated built-in defaults + Legacy format: 1 plugin.store.json migration
{
    const legacyStore = {
        'OpenAI.RiverWaterfallBuilder.UserPreferences.v1': {
            format: 1,
            riverWidth: 5,
            landscapingWidth: 4,
            selectedBankType: 'rocky_shore',
            landscapingOptions: { rockyShore: true, lushVegetation: false, pathwaysWalls: false, sandyShore: false, cliffs: false },
            canalWallEdgeId: 'rct1.terrain_edge.brick',
            riverwalkStraightenMode: 'low',
            selectedRockyTrees: [{ id: 'rct2.scenery_small.tco', primaryColour: 7, secondaryColour: 24, tertiaryColour: 24, weight: 5 }],
            selectedRockyShrubs: [{ id: 'rct2.scenery_small.tsh0', primaryColour: 12, secondaryColour: 24, tertiaryColour: 24, weight: 4 }],
            sceneryStyleDensities: {
                grassy: { trees: 'low', shrubs: 'low' },
                forest: { trees: 'high', shrubs: 'medium' },
                rocky: { trees: 'medium', shrubs: 'low' },
                tropical: { trees: 'medium', shrubs: 'medium' }
            },
            autoSaveSettings: true
        }
    };
    const h = createHarness({ sharedStore: legacyStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    assert.equal(win.height, 490);
    assert.deepEqual(Array.from(win.findWidget('riverBankTypeDropdown').items), ['Natural', 'Boardwalk']);
    assert.equal(win.findWidget('riverBankTypeDropdown').selectedIndex, 0, 'Legacy rocky_shore maps to Natural bank');
    assert.deepEqual(Array.from(win.findWidget('landscapingTypeDropdown').items),
        ['-none-', 'Forest', 'Grassy', 'Rocky Shore', 'Snowy Peak', 'Tropical Beach']);
    assert.equal(win.findWidget('landscapingTypeDropdown').selectedIndex, 3, 'Legacy rocky_shore must migrate activeStyleId to rocky');
    assert.equal(win.findWidget('editStyleButton'), null, 'Edit... removed from Water tab (editing moved to Styles tab)');
    assert.equal(win.findWidget('deleteStyleButton'), null, 'Delete removed from Water tab (deleting moved to Styles tab)');
    assert.equal(h.ctx.landscapingWidth, 4, 'Legacy edge width must migrate onto Natural bank Edge');
    assert.equal(h.ctx.selectedRockyTrees[0].id, 'rct2.scenery_small.tco');

    // Switch Bank to Boardwalk -> verifies migrated legacy brick wall & straighten mode
    win.findWidget('riverBankTypeDropdown').onChange(1);
    assert.deepEqual(Array.from(win.findWidget('landscapingTypeDropdown').items), ['Riverwalk']);
    assert.equal(h.ctx.riverGetActiveStyleV09163().canalWallEdgeId, 'rct1.terrain_edge.brick');
    assert.equal(h.ctx.riverwalkStraightenMode, 'low');
}

// 2. Unified Styles tab draft isolation, Discard, Tab-switch revert, Save & Reset Default
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    assert.equal(win.findWidget('landscapingTotalLabel').text, 'With edge: 12 tiles');
    win.tabIndex = 3; // Styles tab
    assert.equal(win.height, 540, 'Styles tab height in Natural mode is 540px');
    assert.equal(win.title, 'Landscape Editor - Styles');
    assert.equal(win.findWidget('stylesTabTitleLabel').text, 'Styles');
    assert.equal(win.findWidget('stylesTabNameBox').isDisabled, true, 'Built-in style name is locked');
    assert.equal(win.findWidget('stylesTabDeleteButton').isDisabled, true, 'Built-in style cannot be deleted');
    assert.equal(win.findWidget('stylesTabResetButton').isDisabled, true, 'Unmodified built-in starts with Reset Default disabled');
    assert.equal(win.findWidget('stylesTabDiscardButton').isDisabled, true, 'Unmodified draft starts with Discard disabled');
    assert.equal(win.findWidget('stylesTabSaveButton').isDisabled, true, 'Unmodified draft starts with Save disabled');

    // Modify draft density & Discard -> reverts without changing saved built-in Grassy
    win.findWidget('sceneryTreeDensityDropdown').onChange(2); // high
    assert.equal(win.findWidget('stylesTabDiscardButton').isDisabled, false, 'Modified draft enables Discard');
    assert.equal(win.findWidget('stylesTabSaveButton').isDisabled, false, 'Modified draft enables Save');
    assert.equal(win.findWidget('stylesTabResetButton').isDisabled, false, 'Modified built-in enables Reset Default');
    win.findWidget('stylesTabDiscardButton').onClick();
    assert.equal(win.findWidget('stylesTabDiscardButton').isDisabled, true, 'Discard reverts draft cleanly');
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'low', 'Built-in saved Grassy unchanged');

    // Verify Terrain Surface groupbox has clean top & bottom padding around swatches (v0.9197)
    const surfBox = win.findWidget('stylesTabSurfaceGroupBox');
    const gBtn = win.findWidget('stylesTabGroundButton');
    assert(gBtn.y - surfBox.y >= 16, 'Ground swatch must clear Terrain Surface groupbox title cleanly');
    assert((surfBox.y + surfBox.height) - (gBtn.y + gBtn.height) >= 4, 'Ground swatch keeps bottom padding');

    // Modify draft and switch to Water Features tab -> Unsaved prompt opens; Keep Draft preserves edits across tabs; Save commits them!
    win.findWidget('sceneryTreeDensityDropdown').onChange(2); // high
    win.tabIndex = 0;
    const unsavedWin = h.ui.getWindow('rwb-styles-unsaved');
    assert(unsavedWin, 'Switching away from Styles with unsaved edits opens Unsaved Style Changes prompt');
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'low', 'Before choosing Save, saved Grassy stays low');
    unsavedWin.findWidget('stylesUnsavedKeepButton').onClick();
    assert.equal(h.ui.getWindow('rwb-styles-unsaved'), null, 'Keep Draft closes prompt');
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'low', 'Keep Draft does not overwrite saved Grassy yet');

    // Switch back to Styles -> unsaved high density edit is preserved & Save/Discard remain active
    win.tabIndex = 3;
    assert.equal(win.findWidget('sceneryTreeDensityDropdown').selectedIndex, 2, 'Returning to Styles restores unsaved edits');
    assert.equal(win.findWidget('stylesTabSaveButton').isDisabled, false, 'Save stays enabled for preserved draft');

    // Switch away again and click Save in the prompt -> commits edits so other tabs use them immediately
    win.tabIndex = 0;
    const unsavedWin2 = h.ui.getWindow('rwb-styles-unsaved');
    assert(unsavedWin2, 'Unsaved prompt re-appears when leaving Styles with restored dirty draft');
    unsavedWin2.findWidget('stylesUnsavedSaveButton').onClick();
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'high', 'Clicking Save in prompt commits draft immediately');

    // Edit again, switch away, click Discard -> cleanly discards
    win.tabIndex = 3;
    win.findWidget('sceneryTreeDensityDropdown').onChange(1); // medium
    win.tabIndex = 0;
    h.ui.getWindow('rwb-styles-unsaved').findWidget('stylesUnsavedDiscardButton').onClick();
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'high', 'Discard preserves previously saved high density');

    // Mutate draft and Save, then click Reset Default & Save
    win.tabIndex = 3;
    win.findWidget('sceneryTreeDensityDropdown').onChange(1); // medium
    win.findWidget('stylesTabSaveButton').onClick();
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'medium', 'Save commits updated Grassy density');
    assert.equal(win.findWidget('stylesTabResetButton').isDisabled, false, 'Saved non-default built-in keeps Reset Default enabled');

    win.findWidget('stylesTabResetButton').onClick();
    assert.equal(win.findWidget('stylesTabResetButton').isDisabled, true, 'Reset Default restores built-in defaults');
    win.findWidget('stylesTabSaveButton').onClick();
    assert.equal(h.ctx.riverFindStyleByIdV09163('grassy').treeDensity, 'low', 'Saving after Reset Default restores factory density');
}

// 3. Save As... validation, alphabetical sorting, Auto-save OFF isolation, inline custom rename, Delete fallback & -none-
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    // Open Styles tab, switch Type to Boardwalk (1), click Save As...
    win.tabIndex = 3;
    win.findWidget('stylesTabCategoryDropdown').onChange(1); // Boardwalk -> Riverwalk
    assert.equal(win.height, 464, 'Styles tab height in Boardwalk mode is 464px');
    assert.equal(win.findWidget('riverwalkStraightenDropdown'), null, 'Auto-straighten moved out of Styles tab');
    win.findWidget('stylesTabSaveAsButton').onClick();

    const saveAsWin = h.ui.getWindow('rwb-style-save-as');
    assert(saveAsWin, 'Save As... popup opens');

    // Reject blank name & duplicate existing style name
    saveAsWin.findWidget('saveAsNameBox').setText('   ');
    saveAsWin.findWidget('saveAsConfirmButton').onClick();
    assert(h.ui.getWindow('rwb-style-save-as'), 'Blank name must be rejected inline');
    assert(saveAsWin.findWidget('saveAsErrorLabel').text.length > 0);

    saveAsWin.findWidget('saveAsNameBox').setText('  forest ');
    saveAsWin.findWidget('saveAsConfirmButton').onClick();
    assert(h.ui.getWindow('rwb-style-save-as'), 'Duplicate case-insensitive name must be rejected inline');
    assert(saveAsWin.findWidget('saveAsErrorLabel').text.toLowerCase().includes('already in use'));

    // Valid name trims whitespace, inserts alphabetically in Boardwalk dropdown, leaves built-in Riverwalk untouched
    saveAsWin.findWidget('saveAsNameBox').setText('  Alpha Canal  ');
    saveAsWin.findWidget('saveAsConfirmButton').onClick();
    assert.equal(h.ui.getWindow('rwb-style-save-as'), null, 'Save As popup closes immediately');
    assert.deepEqual(Array.from(win.findWidget('stylesTabStyleDropdown').items), ['Alpha Canal', 'Riverwalk']);
    assert.equal(win.findWidget('stylesTabDeleteButton').isDisabled, false, 'Custom style enables trash Delete button');
    assert.equal(h.ctx.riverFindStyleByIdV09163('riverwalk').name, 'Riverwalk', 'Built-in Riverwalk remains intact');

    // Turn Auto-save OFF on Water tab, tweak riverWidth (4 -> 5), create "Beta Canal" on Styles tab -> riverWidth 4 stays intact!
    win.tabIndex = 0;
    win.findWidget('autoSaveSettingsCheckbox').onChange(false);
    win.findWidget('riverWidthSpinner').onIncrement(); // 5 (unsaved!)
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverWidth, 4);

    win.tabIndex = 3;
    win.findWidget('stylesTabSaveAsButton').onClick();
    const saveAs2 = h.ui.getWindow('rwb-style-save-as');
    saveAs2.findWidget('saveAsNameBox').setText('Beta Canal');
    saveAs2.findWidget('saveAsConfirmButton').onClick();
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].riverWidth, 4,
        'Save As with Auto-save OFF must NOT leak unsaved riverWidth tweak');

    // Rename "Beta Canal" -> reject duplicate "Alpha Canal", accept "  Zeta Canal "
    assert.equal(win.findWidget('stylesTabNameBox').isDisabled, false, 'Custom style Name textbox is editable');
    assert.equal(win.findWidget('stylesTabResetButton').isVisible, false, 'Custom style hides Reset Default');
    win.findWidget('stylesTabNameBox').setText('Alpha Canal');
    win.findWidget('stylesTabSaveButton').onClick();
    assert(win.findWidget('stylesTabErrorLabel').text.toLowerCase().includes('already in use'), 'Duplicate rename shows inline error');

    win.findWidget('stylesTabNameBox').setText('  Zeta Canal ');
    win.findWidget('stylesTabSaveButton').onClick();
    assert.deepEqual(Array.from(win.findWidget('stylesTabStyleDropdown').items), ['Alpha Canal', 'Riverwalk', 'Zeta Canal']);

    // Check Water tab shows all 3 Boardwalk styles alphabetically
    win.tabIndex = 0;
    win.findWidget('riverBankTypeDropdown').onChange(1); // Boardwalk
    assert.deepEqual(Array.from(win.findWidget('landscapingTypeDropdown').items), ['Alpha Canal', 'Riverwalk', 'Zeta Canal']);
    win.findWidget('landscapingTypeDropdown').onChange(0); // Alpha Canal active on Water tab

    // Delete "Alpha Canal" in Styles tab -> Cancel keeps it, Confirm deletes & updates Water tab fallback to Riverwalk
    win.tabIndex = 3;
    win.findWidget('stylesTabStyleDropdown').onChange(0); // Alpha Canal
    win.findWidget('stylesTabDeleteButton').onClick();
    const confirm1 = h.ui.getWindow('rwb-confirm-dialog');
    assert(confirm1 && confirm1.title === 'Delete Custom Style');
    confirm1.findWidget('confirmCancelButton').onClick();
    assert.equal(win.findWidget('stylesTabStyleDropdown').items[0], 'Alpha Canal', 'Canceling Delete preserves style');

    win.findWidget('stylesTabDeleteButton').onClick();
    h.ui.getWindow('rwb-confirm-dialog').findWidget('confirmYesButton').onClick();
    assert.deepEqual(Array.from(win.findWidget('stylesTabStyleDropdown').items), ['Riverwalk', 'Zeta Canal']);

    // Re-enable Auto-save on Water tab, switch Bank to Natural, select -none-: disables Edge spinner, preserves Grassy trees, persists across reload
    win.tabIndex = 0;
    assert.equal(h.ctx.riverBoardwalkStyleIdV09191, 'riverwalk', 'Water Boardwalk selection falls back to Riverwalk on delete');
    win.findWidget('autoSaveSettingsCheckbox').onChange(true);
    win.findWidget('riverBankTypeDropdown').onChange(0); // Natural
    win.findWidget('landscapingTypeDropdown').onChange(0); // -none-
    assert.equal(win.findWidget('landscapingTypeDropdown').items[0], '-none-');
    assert.equal(win.findWidget('landscapingWidthSpinner').isDisabled, true, '-none- disables Water Edge spinner');
    assert.equal(h.ctx.riverCollectGrassyEdgeV09153([{ x: 10, y: 10 }], []).skipped, 'option disabled', '-none- skips Grassy edge collection');
    assert(h.ctx.riverFindStyleByIdV09163('grassy').trees.length > 0, '-none- keeps Grassy saved trees intact');

    const hNoneReload = createHarness({ sharedStore });
    hNoneReload.menuItems['Landscape Editor']();
    const winNoneReload = hNoneReload.ui.getWindow('river-waterfall-builder');
    assert.equal(winNoneReload.findWidget('landscapingTypeDropdown').selectedIndex, 0, '-none- selection persists across reload');
    assert.equal(winNoneReload.findWidget('landscapingWidthSpinner').isDisabled, true);
}

// 4. Cross-park missing object preservation, single non-error info notice per session, and zero-object skip
{
    const sharedStore = {};
    // Park A creates custom style containing Park A Exclusive Tree in Styles tab
    const hA = createHarness({ sharedStore });
    hA.menuItems['Landscape Editor']();
    const winA = hA.ui.getWindow('river-waterfall-builder');
    winA.tabIndex = 3;
    winA.findWidget('rockyTreeSlotButton_0').onClick();
    const pickA = hA.ui.getWindow('rwb-visual-object-picker');
    const itemsA = pickA.widgets.filter(w => w.name && w.name.startsWith('visualPickerItem_'));
    const exclBtn = itemsA.find(b => b.tooltip.includes('Park A Exclusive Tree'));
    assert(exclBtn, 'Park A must expose exclusive tree');
    exclBtn.onClick();
    winA.findWidget('stylesTabSaveAsButton').onClick();
    const saA = hA.ui.getWindow('rwb-style-save-as');
    saA.findWidget('saveAsNameBox').setText('Custom A Woods');
    saA.findWidget('saveAsConfirmButton').onClick();

    const savedCustomA = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.name === 'Custom A Woods');
    assert(savedCustomA.trees.some(t => t.id === 'custom.scenery_small.park_a_tree'));

    // Park B lacks Park A Exclusive Tree -> non-error info dialog appears once when selecting Custom A Woods on Water tab
    const parkBScenery = [
        { index: 0, identifier: 'rct2.scenery_small.tco', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85004 },
        { index: 1, identifier: 'rct2.scenery_small.tcl', name: 'Larch', flags: (1 << 28) | 1, baseImageId: 85005 },
        { index: 2, identifier: 'rct2.scenery_small.tsh0', name: 'Bush', flags: 1 << 10, baseImageId: 85006 }
    ];
    const hB = createHarness({ sharedStore, smallScenery: parkBScenery });
    hB.menuItems['Landscape Editor']();
    const winB = hB.ui.getWindow('river-waterfall-builder');
    const customAIdxB = Array.from(winB.findWidget('landscapingTypeDropdown').items).indexOf('Custom A Woods');
    winB.findWidget('landscapingTypeDropdown').onChange(customAIdxB);
    const infoB = hB.ui.getWindow('rwb-style-info-dialog');
    assert(infoB, 'Selecting missing-object custom style in populated Park B must show informational dialog');
    assert.equal(hB.uiErrors.length, 0, 'Missing park items must use info dialog, NEVER ui.showError');
    infoB.findWidget('infoOkButton').onClick();

    // Switching to Boardwalk/Riverwalk (zero missing items) and back to Custom A Woods in SAME Park B session does NOT spam dialog
    winB.findWidget('riverBankTypeDropdown').onChange(1); // Riverwalk
    assert.equal(hB.ui.getWindow('rwb-style-info-dialog'), null, 'Riverwalk has all items loaded in Park B');
    winB.findWidget('riverBankTypeDropdown').onChange(0); // Natural -> back to Custom A Woods
    assert.equal(hB.ui.getWindow('rwb-style-info-dialog'), null, 'Missing-item notice must notify at most once per park session');

    // Switching to Styles tab shows inline missing-item note AND saving keeps missing Park A tree ID intact!
    winB.tabIndex = 3;
    const customAIdxStylesB = Array.from(winB.findWidget('stylesTabStyleDropdown').items).indexOf('Custom A Woods');
    winB.findWidget('stylesTabStyleDropdown').onChange(customAIdxStylesB);
    assert(winB.findWidget('stylesTabMissingLabel').text.includes('not in park'),
        'Styles tab must note missing object IDs safely');
    winB.findWidget('sceneryTreeDensityDropdown').onChange(0); // low
    winB.findWidget('stylesTabSaveButton').onClick();

    const afterSaveB = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.name === 'Custom A Woods');
    assert(afterSaveB.trees.some(t => t.id === 'custom.scenery_small.park_a_tree'),
        'Saving Custom A Woods in Park B must preserve unavailable Park A tree ID without wiping it');

    // Park C with 0 small_scenery objects -> selecting Custom A Woods suppresses info dialog cleanly
    const hC = createHarness({ sharedStore, smallScenery: [], walls: [], terrainEdges: [], footpathSurfaces: [], footpathAdditions: [] });
    hC.menuItems['Landscape Editor']();
    hC.ui.getWindow('river-waterfall-builder').findWidget('landscapingTypeDropdown').onChange(customAIdxB);
    assert.equal(hC.ui.getWindow('rwb-style-info-dialog'), null, 'Zero-object mock park must suppress missing-item notice');
}

// 5. Dynamic style name propagation (custom styles + renamed built-ins have zero hard-coded UI titles/statuses)
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');

    // Rename built-in Forest & Riverwalk entries in catalog cleanly to simulate future rename support
    h.ctx.riverFindStyleByIdV09163('forest').name = 'Cedar Woods';
    h.ctx.riverFindStyleByIdV09163('riverwalk').name = 'Grand Canal';

    // Select Cedar Woods on Styles tab -> tree & shrub picker titles + base/empty metadata use Cedar Woods dynamically
    win.tabIndex = 3;
    const cedarIdx = Array.from(win.findWidget('stylesTabStyleDropdown').items).indexOf('Cedar Woods');
    assert(cedarIdx >= 0, 'Renamed built-in style must appear dynamically in Style dropdown');
    win.findWidget('stylesTabStyleDropdown').onChange(cedarIdx);
    win.findWidget('rockyTreeSlotButton_0').onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker').title, 'Cedar Woods Trees');
    win.findWidget('rockyShrubSlotButton_0').onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker').title, 'Cedar Woods Shrubs & Flowers');
    const forestMeta = h.ctx.getTreeStyleMetaV09141('forest');
    assert.equal(forestMeta.noTreesTitle, 'No Cedar Woods Scenery Selected');
    assert(forestMeta.noTreesStatus.includes('cedar woods'));

    // Save As custom "Custom Woods" from Cedar Woods -> custom Name box visible (max 25 chars), bottom Delete visible, picker title reflects Custom Woods
    win.findWidget('stylesTabSaveAsButton').onClick();
    const sa = h.ui.getWindow('rwb-style-save-as');
    assert.equal(sa.findWidget('saveAsNameBox').maxLength, 25, 'Save As name box capped at 25 characters');
    sa.findWidget('saveAsNameBox').setText('Custom Woods');
    sa.findWidget('saveAsConfirmButton').onClick();
    assert.equal(win.findWidget('stylesTabBaseLabel'), null, 'Clutter Base/From label removed from Styles tab');
    assert.equal(win.findWidget('stylesTabStyleLabel').text, 'Style:', 'Style dropdown is clearly labeled');
    assert.equal(win.findWidget('stylesTabNameBox').isVisible, true, 'Name box visible on custom styles');
    assert.equal(win.findWidget('stylesTabNameBox').maxLength, 25, 'Styles tab Name box capped at 25 characters');
    assert.equal(win.findWidget('stylesTabDeleteButton').isVisible, true, 'Delete button visible on custom styles');
    assert.equal(win.findWidget('stylesTabDeleteButton').text, 'Delete', 'Bottom Delete button uses plain text');
    assert.equal(win.findWidget('stylesTabDeleteButton').y, win.findWidget('stylesTabDiscardButton').y, 'Delete sits in bottom action bar');
    assert.equal(win.findWidget('rockyTreesCountLabel').type, 'groupbox', 'Trees placed in its own groupbox');
    assert.equal(win.findWidget('rockyShrubsCountLabel').type, 'groupbox', 'Shrubs & Flowers placed in its own groupbox');
    assert(win.findWidget('sceneryTreeDensityDropdown').y < win.findWidget('stylesTabSurfaceGroupBox').y, 'Tree Density sits at top above Terrain Surface');
    assert(win.findWidget('sceneryShrubDensityDropdown').y < win.findWidget('stylesTabSurfaceGroupBox').y, 'Shrub Density sits at top above Terrain Surface');
    win.findWidget('rockyTreeSlotButton_0').onClick();
    assert.equal(h.ui.getWindow('rwb-visual-object-picker').title, 'Custom Woods Trees');
    h.ui.getWindow('rwb-visual-object-picker').close();

    // Switch category to Boardwalk and select Grand Canal -> straightener & style list propagate Grand Canal dynamically
    win.findWidget('stylesTabCategoryDropdown').onChange(1);
    assert(Array.from(win.findWidget('stylesTabStyleDropdown').items).includes('Grand Canal'));
}

// 6. Shareable Style Codes (v0.9215): Export Natural & Boardwalk, invalid code alert, Import editable name + built-in/custom collision
{
    const sharedStore = {};
    const h = createHarness({ sharedStore });
    h.menuItems['Landscape Editor']();
    const win = h.ui.getWindow('river-waterfall-builder');
    win.tabIndex = 3; // Styles tab

    // Export built-in Forest (Natural) -> opens showTextInput with compact LE1:... code
    const exportBtn = win.findWidget('stylesTabExportButton');
    const importBtn = win.findWidget('stylesTabImportButton');
    assert(exportBtn && importBtn, 'Export Style... and Import Style... buttons must exist on Styles tab');
    assert.equal(exportBtn.y, importBtn.y, 'Export and Import buttons share the bottom utility row');
    exportBtn.onClick();
    assert.equal(h.textInputs.length, 1, 'Export opens showTextInput');
    const forestCode = h.textInputs[0].initialValue;
    assert(forestCode.startsWith('LE1:'), 'Exported code must start with LE1: prefix');

    // Invalid/malformed code -> opens Bordeaux Red alert dialog and does not open import confirm
    importBtn.onClick();
    assert.equal(h.textInputs.length, 2, 'Import opens showTextInput');
    h.textInputs[1].callback('NOT_A_VALID_STYLE_CODE');
    const alertWin = h.ui.getWindow('rwb-alert-dialog');
    assert(alertWin, 'Invalid style code must open red alert dialog');
    assert.deepEqual(Array.from(alertWin.colours), [26, 26, 26], 'Alert dialog must be Bordeaux Red');
    assert.equal(h.ui.getWindow('rwb-style-import'), null, 'Invalid code must not open Import confirmation dialog');
    alertWin.close();

    // Import exported Forest code -> Teal modal opens pre-filled with "Forest", warns built-in cannot be overwritten, Confirm disabled
    importBtn.onClick();
    h.textInputs[2].callback(forestCode);
    const impWin = h.ui.getWindow('rwb-style-import');
    assert(impWin, 'Valid LE1 code must open Import Style confirmation dialog');
    assert.deepEqual(Array.from(impWin.colours), [9, 9, 9], 'Import Style confirmation dialog must be Teal');
    assert.equal(impWin.findWidget('importStyleNameBox').text, 'Grassy', 'Name field pre-filled with exported style name');
    assert.equal(impWin.findWidget('importStyleNameBox').maxLength, 25, 'Import name field capped at 25 characters');
    assert.equal(impWin.findWidget('importStyleConfirmButton').isDisabled, true, 'Cannot overwrite a built-in style name');
    assert(impWin.findWidget('importStyleStatusLabel').text.toLowerCase().includes('built-in'), 'Status warns built-in name conflict');

    // Rename to a unique custom name -> enables Import button, saves new custom Natural style
    impWin.findWidget('importStyleNameBox').setText('Shared Pines');
    assert.equal(impWin.findWidget('importStyleConfirmButton').isDisabled, false, 'Unique name enables Import button');
    assert.equal(impWin.findWidget('importStyleConfirmButton').text, 'Import', 'Unique name shows Import button label');
    impWin.findWidget('importStyleConfirmButton').onClick();
    assert.equal(h.ui.getWindow('rwb-style-import'), null, 'Confirming import closes dialog');
    const importedStyle = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.name === 'Shared Pines');
    assert(importedStyle && importedStyle.styleType === 'natural' && !importedStyle.isBuiltIn, 'Imported Natural style persisted as custom style');
    const originalId = importedStyle.id;

    // Export "Shared Pines" after changing tree density to low, then re-import -> detects custom collision & switches button to Overwrite
    win.findWidget('sceneryTreeDensityDropdown').onChange(0); // low
    win.findWidget('stylesTabSaveButton').onClick();
    win.findWidget('stylesTabExportButton').onClick();
    const sharedPinesCode = h.textInputs[3].initialValue;

    // Restore density to high locally, then import the low-density code -> Cancel preserves high, Overwrite replaces in-place preserving id
    win.findWidget('sceneryTreeDensityDropdown').onChange(2); // high
    win.findWidget('stylesTabSaveButton').onClick();

    win.findWidget('stylesTabImportButton').onClick();
    h.textInputs[4].callback(sharedPinesCode);
    const impOverwriteCancel = h.ui.getWindow('rwb-style-import');
    assert.equal(impOverwriteCancel.findWidget('importStyleConfirmButton').isDisabled, false, 'Existing custom name allows Overwrite');
    assert.equal(impOverwriteCancel.findWidget('importStyleConfirmButton').text, 'Overwrite', 'Button switches to Overwrite on custom collision');
    assert(impOverwriteCancel.findWidget('importStyleStatusLabel').text.includes('already exists'), 'Status warns style already exists');
    impOverwriteCancel.findWidget('importStyleCancelButton').onClick();
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.id === originalId).treeDensity, 'high',
        'Cancel leaves existing custom style unchanged');

    win.findWidget('stylesTabImportButton').onClick();
    h.textInputs[5].callback(sharedPinesCode);
    const impOverwriteDo = h.ui.getWindow('rwb-style-import');
    impOverwriteDo.findWidget('importStyleConfirmButton').onClick();
    const overwritten = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.id === originalId);
    assert(overwritten, 'Overwrite preserves existing custom style id');
    assert.equal(overwritten.treeDensity, 'low', 'Overwrite replaces settings with imported values');
    assert.equal(sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.filter(s => s.name === 'Shared Pines').length, 1,
        'Overwrite does not duplicate the style entry');

    // Boardwalk style export/import round-trip (category switches automatically on import)
    win.findWidget('stylesTabCategoryDropdown').onChange(1); // Boardwalk
    win.findWidget('stylesTabExportButton').onClick();
    const boardwalkCode = h.textInputs[6].initialValue;
    assert(boardwalkCode.startsWith('LE1:'), 'Boardwalk export produces LE1: code');
    win.findWidget('stylesTabCategoryDropdown').onChange(0); // Switch back to Natural before importing Boardwalk
    win.findWidget('stylesTabImportButton').onClick();
    h.textInputs[7].callback(boardwalkCode);
    const impBw = h.ui.getWindow('rwb-style-import');
    impBw.findWidget('importStyleNameBox').setText('Venice Canal');
    impBw.findWidget('importStyleConfirmButton').onClick();
    const bwStyle = sharedStore['OpenAI.RiverWaterfallBuilder.UserPreferences.v1'].styles.find(s => s.name === 'Venice Canal');
    assert(bwStyle && bwStyle.styleType === 'boardwalk' && !bwStyle.isBuiltIn, 'Imported Boardwalk style persisted as boardwalk custom style');
    assert.equal(win.findWidget('stylesTabCategoryDropdown').selectedIndex, 1, 'Styles tab switches to Boardwalk category after importing a Boardwalk style');

    // Regression: stock flower beds ("Gardens" tg1..tg21) appear in Shrubs & Flowers even when scggardn scenery group is not loaded
    const hGardens = createHarness({
        sharedStore: {},
        smallScenery: [
            { index: 0, identifier: 'rct2.scenery_small.tco', name: 'Oak Tree', flags: (1 << 28) | 1, baseImageId: 85004 },
            { index: 1, identifier: 'rct2.scenery_small.tg1', name: 'Gardens', flags: 0x00020064, baseImageId: 85010, sceneryGroups: [] },
            { index: 2, identifier: 'custom.scenery_small.fbed1', name: 'Flowerbeds', flags: 1, baseImageId: 85011, sceneryGroups: [] }
        ]
    });
    const availShrubs = hGardens.ctx.riverGetAvailableShrubsAndRocksV09149();
    assert(availShrubs.some(s => s.identifier === 'rct2.scenery_small.tg1'), 'Stock Gardens flower bed (tg1) must appear in Shrubs & Flowers without scggardn');
    assert(availShrubs.some(s => s.identifier === 'custom.scenery_small.fbed1'), 'Plural Flowerbeds must appear in Shrubs & Flowers');
}

console.log('PASS: Modal Edit Style, Save As validation, custom rename/delete fallback, legacy migration, cross-park preservation, and Shareable Style Codes verified');
