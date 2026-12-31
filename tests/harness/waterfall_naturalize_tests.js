// Offline regression tests for Waterfall Settings "Naturalize" (Off / Low / High) (Issue #70 / v0.9136):
// - Off retains exact straight waterfall plans
// - Low (max 1 tile) and High (up to 2 tiles) randomly indent/protrude interior waterfall tiles
//   while anchoring both outer ends and wrapping 90-degree side-drop walls cleanly
// - Multi-step waterfalls naturalize each drop step independently with non-empty pools and 0 stage jumps
// - 2-tile-wide waterfalls adjust 1 tile ONLY if it does not protrude past the adjacent ground slope
// - Tight 1-row slopes and 1-tile-wide rivers gracefully fall back to straight (never block the build)
// - Works on Riverwalk style as well (user choice) and persists via Auto-save / Save Now
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function buildSandbox(W, H, initCell, sharedStore) {
    const store = sharedStore || {};
    const cells = new Array(W * H);
    const tileExtras = new Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const c = initCell(x, y);
            cells[y * W + x] = {
                type: 'surface',
                baseHeight: c.b,
                baseZ: c.b * 8,
                slope: c.s || 0,
                waterHeight: c.w || 0,
                surfaceStyle: 0,
                edgeStyle: 0,
                ownership: 32,
                hasOwnership: true
            };
            tileExtras[y * W + x] = [];
        }
    }
    const logs = [];
    const wallsPlaced = [];
    let wfWin = null;
    const map = {
        size: { x: W, y: H },
        rides: [],
        getTile(x, y) {
            if (x < 0 || y < 0 || x >= W || y >= H) return null;
            const elems = [cells[y * W + x]].concat(tileExtras[y * W + x]);
            return {
                numElements: elems.length,
                elements: elems,
                getElement(i) { return this.elements[i]; }
            };
        },
        getAllEntitiesOnTile() { return []; }
    };
    const sandbox = {
        map,
        network: { mode: 'none' },
        cheats: { disableClearanceChecks: true, disableSupportLimits: true, allowSpecialColourSchemes: true },
        park: { cash: 100000 },
        context: {
            setTimeout(f) { f(); return 1; },
            clearTimeout() {},
            setInterval() { return 1; },
            clearInterval() {},
            getRandom() { return 0.5; },
            sharedStorage: {
                get(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : undefined; },
                set(k, v) { store[k] = v; }
            },
            queryAction(n, a, cb) { if (cb) cb({ error: 0 }); },
            executeAction(action, args, cb) {
                if (action === 'landsetheight') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const c = (tx >= 0 && ty >= 0 && tx < W && ty < H) ? cells[ty * W + tx] : null;
                    if (c) { c.baseHeight = args.height; c.baseZ = args.height * 8; c.slope = args.style; }
                } else if (action === 'watersetheight') {
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    const c = (tx >= 0 && ty >= 0 && tx < W && ty < H) ? cells[ty * W + tx] : null;
                    if (c) { c.waterHeight = args.height * 8; }
                } else if (action === 'wallplace') {
                    wallsPlaced.push(args);
                    const tx = Math.floor(args.x / 32), ty = Math.floor(args.y / 32);
                    if (tx >= 0 && ty >= 0 && tx < W && ty < H) {
                        tileExtras[ty * W + tx].push({
                            type: 'wall',
                            object: args.object,
                            baseZ: args.z || 0,
                            baseHeight: Math.floor((args.z || 0) / 8),
                            direction: args.edge
                        });
                    }
                }
                if (cb) cb({ error: 0 });
            }
        },
        ui: {
            tileSelection: { range: null, tiles: [] },
            tool: null,
            getWindow() { return null; },
            openWindow(cfg) {
                if (cfg.classification && cfg.classification.indexOf('waterfall') >= 0) wfWin = cfg;
                if (cfg.classification === 'rwb-alert-dialog') {
                    const body = (cfg.widgets || []).filter(w => w.type === 'label').map(w => w.text).join('\n');
                    logs.push('ALERT_DIALOG: [' + cfg.title + '] ' + body);
                }
                return { close() {}, bringToFront() {}, findWidget() { return null; } };
            },
            showError(t, m) { logs.push('SHOW_ERROR: ' + m); },
            registerMenuItem() {}
        },
        objectManager: {
            getAllObjects(kind) {
                if (kind === 'wall') return [
                    { index: 0, identifier: 'fidwell.v1.scenery_wall.wallwf32', name: 'Waterfall', baseImageId: 60001 }
                ];
                if (kind === 'terrain_edge') return [
                    { index: 0, identifier: 'rct2.terrain_edge.rock', name: 'Rock' },
                    { index: 2, identifier: 'rct1.terrain_edge.brick', name: 'Brick' }
                ];
                if (kind === 'footpath_surface') return [
                    { index: 0, identifier: 'rct2.footpath_surface.tarmac', name: 'Tarmac', flags: 0, baseImageId: 3001 }
                ];
                if (kind === 'footpath_railings') return [
                    { index: 0, identifier: 'rct2.footpath_railings.concrete', name: 'Concrete' }
                ];
                return [];
            }
        },
        registerPlugin() {},
        console: { log(...a) { logs.push(a.join(' ')); } }
    };
    const ctx = vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(ctx, { timeout: 25000 });
    return { ctx, cells, logs, wallsPlaced, store, getWfWin: () => wfWin };
}

function makeGentleHill(upperEndX, slopeLen, dropPerTile) {
    const lowBase = 14;
    const highBase = lowBase + slopeLen * dropPerTile;
    return (x) => {
        if (x <= upperEndX) return { b: highBase, s: 0 };
        const d = x - upperEndX;
        if (d <= slopeLen) return { b: highBase - d * dropPerTile, s: 12 };
        return { b: lowBase, s: 0 };
    };
}

function buildRiverWithHill(W, H, hillFn, opts) {
    const h = buildSandbox(W, H, hillFn);
    const pts = [];
    for (let x = opts.x0 || 8; x <= (opts.x1 || W - 10); x++) pts.push({ x, y: opts.y || 22 });
    h.ctx.riverPoints = pts;
    h.ctx.riverStrokeStarts = [0];
    h.ctx.riverWidth = opts.width;
    h.ctx.riverDepth = opts.depth || 3;
    h.ctx.waterLevel = opts.waterLevel || 2;
    h.ctx.landscapingWidth = opts.edge || 0;
    h.ctx.generateWater = true;
    h.ctx.waterfallChurnEnabled = false;
    h.ctx.selectBankType(opts.bank || 'gentle_slope');
    h.ctx.setWaterfallNaturalizeMode(opts.naturalize);
    h.ctx.riverBuildWithFeedback();
    return h;
}

// 1. Off vs Low vs High on a 5-tile-wide gentle-slope hill waterfall:
//    - Off produces straight non-naturalized plan
//    - Low shifts interior columns by at most 1 tile, keeps outer ends anchored, wraps 90-degree walls
//    - High shifts interior columns by up to 2 tiles (including at least one +/-2 shift), keeps outer ends anchored
{
    const hill = makeGentleHill(20, 6, 2); // x<=20 b=26, x=21..26 sloped down to b=14, x>=27 b=14
    const hOff = buildRiverWithHill(55, 45, hill, { width: 5, naturalize: 'off' });
    assert.equal(hOff.ctx.riverWaterfallCandidates.length, 1);
    hOff.ctx.waterfallWizardSelections[0].steps = 1;
    const planOff = JSON.parse(JSON.stringify(hOff.ctx.waterfallWizardPlan()));
    assert.equal(planOff.valid, true);
    assert.equal(planOff.steps, 1);
    assert.equal(!!planOff.naturalized, false, 'Off must keep standard straight waterfall plan');
    const straightXs = new Set(planOff.dropTiles.map(t => t.x));
    assert.equal(straightXs.size, 1, 'Off single-drop must place all drop tiles in a single straight column');
    const baseDropX = [...straightXs][0];
    const dropYs = planOff.dropTiles.map(t => t.y).sort((a, b) => a - b);
    const minY = dropYs[0], maxY = dropYs[dropYs.length - 1];

    // Low mode
    const hLow = buildRiverWithHill(55, 45, hill, { width: 5, naturalize: 'low' });
    hLow.ctx.waterfallWizardSelections[0].steps = 1;
    hLow.ctx.waterfallWizardSelections[0].naturalizeSeed = 424242;
    const planLow = JSON.parse(JSON.stringify(hLow.ctx.waterfallWizardPlan()));
    assert.equal(planLow.valid, true, 'Low naturalize plan must be valid');
    assert.equal(planLow.naturalized, true, 'Low must naturalize wide waterfall');
    const lowByY = new Map();
    for (const t of planLow.dropTiles) {
        if (t.edges.includes(0)) lowByY.set(t.y, t.x); // front edge facing -x (upper river)
    }
    assert.equal(lowByY.get(minY), baseDropX, 'Low: north outer end must stay anchored');
    assert.equal(lowByY.get(maxY), baseDropX, 'Low: south outer end must stay anchored');
    let lowMaxAbs = 0, lowMoved = 0;
    for (const [y, x] of lowByY.entries()) {
        const diff = Math.abs(x - baseDropX);
        if (diff > lowMaxAbs) lowMaxAbs = diff;
        if (diff > 0) lowMoved++;
        assert(diff <= 1, `Low must never shift a column by more than 1 tile (y=${y}, diff=${diff})`);
    }
    assert(lowMoved >= 1 && lowMoved <= 3, `Low on 5-bed (9-wet) waterfall must place 1 cohesive 1-3 tile group (got ${lowMoved})`);
    assert(planLow.dropTiles.some(t => t.edges.includes(1) || t.edges.includes(3)),
        'Naturalized drop must include perpendicular 90-degree side-drop wall edges');

    // Execute full build on Low and confirm 0 errors + both front & side waterfall walls placed!
    hLow.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hLow.ctx.waterfallWizardSelections))[0].state, 'built', 'Low naturalized waterfall must build cleanly');
    const lowWallEdges = new Set(hLow.wallsPlaced.map(w => w.edge));
    assert(lowWallEdges.has(0) && (lowWallEdges.has(1) || lowWallEdges.has(3)),
        'Built Low waterfall must place both front (edge 0) and 90-degree side (edge 1/3) walls');

    // High mode
    const hHigh = buildRiverWithHill(55, 45, hill, { width: 5, naturalize: 'high' });
    hHigh.ctx.waterfallWizardSelections[0].steps = 1;
    hHigh.ctx.waterfallWizardSelections[0].naturalizeSeed = 987654;
    const planHigh = JSON.parse(JSON.stringify(hHigh.ctx.waterfallWizardPlan()));
    assert.equal(planHigh.valid, true, 'High naturalize plan must be valid');
    assert.equal(planHigh.naturalized, true, 'High must naturalize wide waterfall');
    const highByY = new Map();
    for (const t of planHigh.dropTiles) {
        if (t.edges.includes(0)) highByY.set(t.y, t.x);
    }
    assert.equal(highByY.get(minY), baseDropX, 'High: north outer end must stay anchored');
    assert.equal(highByY.get(maxY), baseDropX, 'High: south outer end must stay anchored');
    let highMaxAbs = 0, highMoved = 0;
    for (const [, x] of highByY.entries()) {
        const diff = Math.abs(x - baseDropX);
        if (diff > highMaxAbs) highMaxAbs = diff;
        if (diff > 0) highMoved++;
        assert(diff <= 2, `High must never shift a column by more than 2 tiles (diff=${diff})`);
    }
    assert.equal(highMaxAbs, 2, 'High should use a 2-tile offset when hillside room allows');
    assert(highMoved >= 1 && highMoved <= 3, `High on 5-bed (9-wet) waterfall must stay restrained (1-3 moved tiles in 1 cohesive group, got ${highMoved})`);

    // Verify across multiple seeds (on unbuilt hOff switched to Low) that contiguous group sizes of 1, 2, and 3
    // all occur naturally and that every shifted group has uniform depth across its contiguous tiles.
    hOff.ctx.setWaterfallNaturalizeMode('low');
    const seenGroupSizes = new Set();
    for (let seed = 101; seed <= 140; seed++) {
        hOff.ctx.waterfallWizardSelections[0].naturalizeSeed = seed;
        const pSeed = JSON.parse(JSON.stringify(hOff.ctx.waterfallWizardPlan()));
        const byY = new Map();
        for (const t of pSeed.dropTiles) if (t.edges.includes(0)) byY.set(t.y, t.x - baseDropX);
        let runLen = 0, runVal = 0;
        for (let y = minY; y <= maxY; y++) {
            const d = byY.get(y) || 0;
            if (d !== 0) {
                if (runLen === 0) { runVal = d; runLen = 1; }
                else { assert.equal(d, runVal, `Contiguous group must share uniform depth (seed=${seed})`); runLen++; }
            } else if (runLen > 0) {
                assert(runLen >= 1 && runLen <= 3, `Group size must be 1..3 (got ${runLen})`);
                seenGroupSizes.add(runLen);
                runLen = 0; runVal = 0;
            }
        }
    }
    assert(seenGroupSizes.has(1) && seenGroupSizes.has(2) && seenGroupSizes.has(3),
        `Wide waterfall must produce groups of 1, 2, and 3 across seeds (saw: ${[...seenGroupSizes].join(',')})`);
    hHigh.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hHigh.ctx.waterfallWizardSelections))[0].state, 'built', 'High naturalized waterfall must build cleanly');
}

// 2. Multi-step waterfall (2 drops down a tall hill): each step gets its own independent organic lip,
//    maintains a non-empty intermediate pool, 0 stage jumps, and builds cleanly!
{
    const tallHill = makeGentleHill(18, 9, 2); // 9-tile slope, 18 base units high
    const hMulti = buildRiverWithHill(60, 45, tallHill, { width: 5, naturalize: 'high' });
    hMulti.ctx.waterfallWizardSelections[0].naturalizeSeed = 515151;
    hMulti.ctx.waterfallWizardSelections[0].steps = 2;
    const planMulti = JSON.parse(JSON.stringify(hMulti.ctx.waterfallWizardPlan()));
    assert.equal(planMulti.valid, true, 'Multi-step High naturalized plan must be valid');
    assert.equal(planMulti.steps, 2);
    assert.equal(planMulti.naturalized, true);
    const dropStages = planMulti.stages.filter(s => s.type === 'drop');
    const poolStages = planMulti.stages.filter(s => s.type === 'pool');
    assert.equal(dropStages.length, 2, 'Must produce 2 drop stages');
    assert.equal(poolStages.length, 1 && poolStages[0].tiles.length > 0 ? 1 : 0, 'Intermediate pool must remain non-empty');
    for (const ds of dropStages) {
        const xs = new Set(ds.tiles.filter(t => t.edges.includes(0)).map(t => t.x));
        assert(xs.size >= 2, `Drop step ${ds.index} must have its own non-straight organic lip`);
    }
    hMulti.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hMulti.ctx.waterfallWizardSelections))[0].state, 'built', 'Multi-step naturalized waterfall must build cleanly');
}

// 3. 2-tile-wide waterfall:
//    - 3a: On a Riverwalk hill where row 1 flank slope holds upperWaterZ (edgeMinZ=144 >= 144),
//          exactly ONE of the two columns adjusts by +1 while the other stays anchored (0 exposed water edges!).
//    - 3b: On a 2-tile-wide waterfall where protruding would hang past a steep/low flank slope (edgeMinZ < upperWaterZ),
//          protrusion is blocked and the build STILL succeeds without blocking!
{
    // 3a: Riverwalk hill x<=24 b=20 (upperWaterZ=144), x=25 b=18 s=12 (corners [20,20,18,18] -> edgeMinZ=144 >= 144!),
    //     x=26 b=16 s=12 (edgeMinZ=128 < 144 -> +2 MUST be blocked!), x=27 b=14 s=12, x>=28 b=14.
    const hTwoOk = buildRiverWithHill(60, 40, (x) => {
        if (x <= 24) return { b: 20, s: 0 };
        if (x === 25) return { b: 18, s: 12 };
        if (x === 26) return { b: 16, s: 12 };
        if (x === 27) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    }, { width: 2, y: 20, bank: 'riverwalk', naturalize: 'high' });
    hTwoOk.ctx.waterfallWizardSelections[0].naturalizeSeed = 7777;
    const planTwoOk = JSON.parse(JSON.stringify(hTwoOk.ctx.waterfallWizardPlan()));
    assert.equal(planTwoOk.valid, true, '2-tile-wide Riverwalk waterfall must be valid');
    assert.equal(planTwoOk.naturalized, true, '2-tile-wide waterfall with bank-contained row 1 must adjust 1 tile');
    const frontTwo = planTwoOk.dropTiles.filter(t => t.edges.includes(0));
    assert.equal(frontTwo.length, 2, 'Both columns must have front drop faces');
    const xsTwo = frontTwo.map(t => t.x).sort((a, b) => a - b);
    assert.deepEqual(xsTwo, [25, 26], 'Exactly 1 tile adjusts +1 (to x=26) while other stays at x=25; +2 blocked by lower flank slope at x=26');
    hTwoOk.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hTwoOk.ctx.waterfallWizardSelections))[0].state, 'built', '2-tile-wide naturalized waterfall must build cleanly');

    // 3b: Flank ground outside the 2-tile canal drops below upperWaterZ (144) right at row 1 (x=25 flank b=16 s=12 -> edgeMinZ=128 < 144):
    //     Straight plan picks dropRow=1 (x=25, lowest exposure); indenting back is impossible (upper river),
    //     and protruding forward would expose water past the ground slope -> MUST stay straight and NEVER block build!
    const hTwoBlocked = buildRiverWithHill(60, 40, (x, y) => {
        if (x <= 24) return { b: 20, s: 0 };
        if (x === 25 && (y < 20 || y > 21)) return { b: 16, s: 12 }; // edgeMinZ = 128 < 144!
        if (x >= 26 && x <= 27 && (y < 20 || y > 21)) return { b: 14, s: 0 }; // edgeMinZ = 112 < 144!
        if (x === 25) return { b: 18, s: 12 };
        if (x === 26) return { b: 16, s: 12 };
        if (x === 27) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    }, { width: 2, y: 20, bank: 'riverwalk', naturalize: 'high' });
    const planTwoBlocked = JSON.parse(JSON.stringify(hTwoBlocked.ctx.waterfallWizardPlan()));
    assert.equal(planTwoBlocked.valid, true, 'Flank-blocked 2-tile waterfall must NEVER block the build');
    assert.equal(!!planTwoBlocked.naturalized, false, 'Must refuse to protrude past lower flank ground slope');
}

// 4. Tight 1-row drop-off (width >= 3) now naturalizes by protruding interior column(s),
//    while 1-tile-wide stream stays straight and shows the tight-cliff notice without blocking!
{
    const hTight = buildRiverWithHill(50, 40, (x) => {
        if (x <= 24) return { b: 16, s: 0 };
        if (x === 25) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    }, { width: 4, y: 20, bank: 'riverwalk', naturalize: 'high' });
    const pTight = JSON.parse(JSON.stringify(hTight.ctx.waterfallWizardPlan()));
    assert.equal(pTight.valid, true, '1-row tight drop-off must be valid');
    assert.equal(pTight.naturalized, true, '4-wide 1-row drop-off naturalizes by protruding interior tile(s)');
    assert(pTight.approachTiles.length >= 1, 'Protruded tile(s) become upper-water approach tiles');
    assert(pTight.dropTiles.some(t => t.x === 26), 'Front drop face placed on lower-river tile in front of protrusion');
    const tightNotice = hTight.getWfWin().widgets.find(w => w.name === 'waterfallNaturalizeNotice');
    assert(tightNotice && tightNotice.isVisible === false, 'Notice hidden when 1-row drop-off successfully naturalizes');
    hTight.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hTight.ctx.waterfallWizardSelections))[0].state, 'built',
        '1-row naturalized waterfall builds cleanly: ' + hTight.logs.slice(-6).join(' | '));
    const seedBeforeUndo = hTight.ctx.waterfallWizardSelections[0].naturalizeSeed;
    hTight.ctx.waterfallWizardUndo();
    const seedAfterUndo = hTight.ctx.waterfallWizardSelections[0].naturalizeSeed;
    assert.notEqual(seedAfterUndo, seedBeforeUndo, 'Waterfall Undo must rotate naturalizeSeed so rebuilds roll a fresh random shape');

    // Wide 1-row drop-off (width=8): High produces varied multi-group shapes + 2-tile juts into lower river,
    // builds cleanly, and Undo restores raised lower-river tiles; Low produces varied widths at depth 1 only.
    const hWideOne = buildRiverWithHill(55, 44, (x) => {
        if (x <= 24) return { b: 16, s: 0 };
        if (x === 25) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    }, { width: 8, y: 20, bank: 'riverwalk', naturalize: 'high' });
    let sawDepth2 = false, sawMultiGroup = false, depth2Seed = null;
    for (let seed = 10; seed <= 45; seed++) {
        hWideOne.ctx.waterfallWizardSelections[0].naturalizeSeed = seed;
        const pw = JSON.parse(JSON.stringify(hWideOne.ctx.waterfallWizardPlan()));
        assert.equal(pw.valid, true, 'Wide 1-row High plan valid for seed=' + seed);
        if (pw.approachTiles.some(t => t.x === 26)) { sawDepth2 = true; if (!depth2Seed) depth2Seed = seed; }
        if (pw.naturalizeSummary && /[2-9] group\(s\)/.test(pw.naturalizeSummary)) sawMultiGroup = true;
    }
    assert(sawDepth2, 'Wide 1-row High must produce 2-tile juts into existing lower river');
    assert(sawMultiGroup, 'Wide 1-row High must produce multi-group separated protrusions');
    // Build a depth-2 plan and verify Undo restores the raised lower-river tile back to lower water Z
    hWideOne.ctx.waterfallWizardSelections[0].naturalizeSeed = depth2Seed;
    const pD2 = JSON.parse(JSON.stringify(hWideOne.ctx.waterfallWizardPlan()));
    const raisedLower = pD2.approachTiles.find(t => t.x === 26);
    const origLowerZ = hWideOne.ctx.getSurface(raisedLower.x, raisedLower.y).waterHeight;
    hWideOne.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hWideOne.ctx.waterfallWizardSelections))[0].state, 'built',
        '1-row depth-2 waterfall builds cleanly: ' + hWideOne.logs.slice(-6).join(' | '));
    assert(hWideOne.ctx.getSurface(raisedLower.x, raisedLower.y).waterHeight > origLowerZ, 'Depth-2 protrusion raised lower-river tile to upper water level');
    hWideOne.ctx.waterfallWizardUndo();
    assert.equal(hWideOne.ctx.getSurface(raisedLower.x, raisedLower.y).waterHeight, origLowerZ, 'Undo restores depth-2 raised lower-river tile back to original lower water level');

    // Low mode on wide 1-row drop-off: stays depth 1 (never raises x=26) and varies protrusion counts > 1
    hWideOne.ctx.waterfallWizardSelections[0].naturalizeMode = 'low';
    let lowSawGt1 = false;
    for (let seed = 10; seed <= 40; seed++) {
        hWideOne.ctx.waterfallWizardSelections[0].naturalizeSeed = seed;
        const pl = JSON.parse(JSON.stringify(hWideOne.ctx.waterfallWizardPlan()));
        assert.equal(pl.valid, true, 'Wide 1-row Low plan valid for seed=' + seed);
        assert(!pl.approachTiles.some(t => t.x === 26), '1-row Low must stay depth 1 (never raise lower river)');
        if (pl.naturalizeMovedCols >= 2) lowSawGt1 = true;
    }
    assert(lowSawGt1, 'Wide 1-row Low must produce varied multi-tile protrusions across seeds');

    const hNarrow1 = buildRiverWithHill(55, 40, (x) => {
        if (x <= 24) return { b: 20, s: 0 };
        if (x === 25) return { b: 18, s: 12 };
        if (x === 26) return { b: 16, s: 12 };
        if (x === 27) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    }, { width: 1, y: 20, bank: 'riverwalk', naturalize: 'high' });
    const pNarrow1 = JSON.parse(JSON.stringify(hNarrow1.ctx.waterfallWizardPlan()));
    assert.equal(pNarrow1.valid, true, '1-tile-wide stream must never be blocked by High naturalize');
    assert.equal(!!pNarrow1.naturalized, false, '1-tile-wide stream cannot naturalize');
    const narrowNotice = hNarrow1.getWfWin().widgets.find(w => w.name === 'waterfallNaturalizeNotice');
    assert(narrowNotice && narrowNotice.isVisible === true, '1-tile-wide stream with High naturalize shows tight notice');
    hNarrow1.ctx.setWaterfallNaturalizeMode('off');
    hNarrow1.ctx.waterfallWizardSelections[0].naturalizeMode = 'off';
    hNarrow1.ctx.waterfallPreviewOpen();
    const offNotice = hNarrow1.getWfWin().widgets.find(w => w.name === 'waterfallNaturalizeNotice');
    assert(offNotice && offNotice.isVisible === false, 'Notice hidden when Naturalize is Off');
    assert.equal(!!pNarrow1.naturalized, false, '1-tile-wide stream gracefully stays straight');
}

// 5. Persistence round-trip (Auto-save / Save Now -> loadUserSettings)
{
    const sharedStore = {};
    const h1 = buildSandbox(20, 20, () => ({ b: 14 }), sharedStore);
    h1.ctx.setWaterfallNaturalizeMode('high');
    assert.equal(h1.ctx.waterfallNaturalizeMode, 'high');
    const h2 = buildSandbox(20, 20, () => ({ b: 14 }), sharedStore);
    h2.ctx.loadUserSettings();
    assert.equal(h2.ctx.waterfallNaturalizeMode, 'high', 'loadUserSettings must restore saved waterfallNaturalizeMode');
}

// 6. Bent upper Riverwalk elbow right at hill crest (Issue #73 / Fidwell_test_05 geometry):
//    Upper canal jogs sideways at crest (wider upper opening than the 4-tile hillside channel).
//    Outer Drop 1 overhang tiles facing dry hillside MUST be trimmed cleanly on BOTH Off and Low!
for (const natMode of ['off', 'low']) {
    const hillElbow = makeGentleHill(20, 8, 2);
    const hElbow = buildSandbox(60, 45, hillElbow);
    const elbowPts = [];
    for (let x = 10; x <= 20; x++) elbowPts.push({ x, y: 24 });
    for (let y = 24; y >= 20; y--) elbowPts.push({ x: 20, y });
    for (let x = 21; x <= 42; x++) elbowPts.push({ x, y: 20 });
    hElbow.ctx.riverPoints = elbowPts;
    hElbow.ctx.riverStrokeStarts = [0];
    hElbow.ctx.riverWidth = 4;
    hElbow.ctx.riverDepth = 3;
    hElbow.ctx.waterLevel = 2;
    hElbow.ctx.landscapingWidth = 2;
    hElbow.ctx.generateWater = true;
    hElbow.ctx.waterfallChurnEnabled = false;
    hElbow.ctx.selectBankType('riverwalk');
    hElbow.ctx.setRiverwalkStraightenMode('medium');
    hElbow.ctx.setWaterfallNaturalizeMode(natMode);
    hElbow.ctx.riverBuildWithFeedback();

    assert.equal(hElbow.ctx.riverWaterfallCandidates.length, 1, `${natMode}: expected 1 waterfall candidate`);
    const pElbow = JSON.parse(JSON.stringify(hElbow.ctx.waterfallWizardPlan()));
    assert.equal(pElbow.valid, true, `${natMode}: bent-elbow waterfall plan must be valid`);
    // Every tile in Drop 1 (x=21) must sit within the 4-tile hillside channel y=19..22 (never overhanging into y>=23 dry hillside!)
    const drop1 = pElbow.stages.find(s => s.type === 'drop' && s.index === 1);
    assert(drop1 && drop1.tiles.length >= 4, `${natMode}: Drop 1 must exist`);
    for (const t of drop1.tiles) {
        assert(t.y >= 19 && t.y <= 22,
            `${natMode}: Drop 1 tile (${t.x},${t.y}) must not overhang sideways into dry hillside outside y=19..22`);
    }
    hElbow.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hElbow.ctx.waterfallWizardSelections))[0].state, 'built',
        `${natMode}: bent-elbow waterfall must build cleanly`);
    // Dry hillside at (21,23) and (21,24) must remain untouched dry ground (no dead-end waterfall notch!)
    assert.equal(hElbow.cells[23 * 60 + 21].waterHeight, 0, `${natMode}: dry hillside (21,23) must stay dry`);
    assert.equal(hElbow.cells[24 * 60 + 21].waterHeight, 0, `${natMode}: dry hillside (21,24) must stay dry`);
}

// 7. Diagonal multi-step hillside waterfall curving into an angled lower river (v0.9137 regression guard):
//    Lateral shift down a multi-step slope must NEVER cascade backward to squeeze drops into a 1-tile canyon.
for (const natMode of ['off', 'low']) {
    const diagHill = makeGentleHill(20, 12, 2); // 12-row slope x=21..32 dropping from b=38 to b=14
    const hDiag = buildSandbox(70, 55, diagHill);
    const diagPts = [];
    for (let x = 8; x <= 20; x++) diagPts.push({ x, y: 22 });
    // Diagonal descent across the 12-tile hillside, then continue diagonally into the lower valley
    for (let i = 1; i <= 18; i++) {
        diagPts.push({ x: 20 + i, y: 22 + Math.round(i * 0.45) });
    }
    for (let x = 39; x <= 58; x++) diagPts.push({ x, y: 30 });
    hDiag.ctx.riverPoints = diagPts;
    hDiag.ctx.riverStrokeStarts = [0];
    hDiag.ctx.riverWidth = 2; // Natural (Plain) width=2 -> ~6-tile wet channel
    hDiag.ctx.riverDepth = 3;
    hDiag.ctx.waterLevel = 2;
    hDiag.ctx.landscapingWidth = 0;
    hDiag.ctx.generateWater = true;
    hDiag.ctx.waterfallChurnEnabled = false;
    hDiag.ctx.selectBankType('natural');
    hDiag.ctx.setWaterfallNaturalizeMode(natMode);
    hDiag.ctx.riverBuildWithFeedback();

    assert.equal(hDiag.ctx.riverWaterfallCandidates.length, 1, `${natMode}: expected 1 diagonal waterfall candidate`);
    const pDiag = JSON.parse(JSON.stringify(hDiag.ctx.waterfallWizardPlan()));
    assert.equal(pDiag.valid, true, `${natMode}: diagonal waterfall plan must be valid`);
    assert(pDiag.steps >= 3, `${natMode}: expected >= 3 stepped drops on 12-tile diagonal hill (got ${pDiag.steps})`);
    const diagDrops = pDiag.stages.filter(s => s.type === 'drop');
    assert(diagDrops[0].tiles.length >= 4, `${natMode}: upper drop must keep wide opening (got ${diagDrops[0].tiles.length})`);
    for (const ds of diagDrops) {
        assert(ds.tiles.length >= 2,
            `${natMode}: Drop ${ds.index} must not collapse to 1 tile wide on diagonal hill (got ${ds.tiles.length})`);
    }
    assert(pDiag.allTiles.length >= 35,
        `${natMode}: diagonal waterfall footprint must remain full width (got ${pDiag.allTiles.length} tiles)`);
    hDiag.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hDiag.ctx.waterfallWizardSelections))[0].state, 'built',
        `${natMode}: diagonal multi-step waterfall must build cleanly`);
}

// 8. Multi-step waterfall whose intermediate pool widens beside an angled lower river:
//    Zero planned pool/drop tiles may sit directly 4-adjacent to lower existing water without a drop wall.
for (const natMode of ['off', 'low']) {
    const turnHill = makeGentleHill(20, 9, 2); // 9-row slope x=21..29 dropping from b=32 to b=14
    const hCliff = buildSandbox(65, 55, turnHill);
    const turnPts = [];
    for (let x = 8; x <= 28; x++) turnPts.push({ x, y: 22 });
    // Bend sideways across the foot of the slope so lower-river water wraps beside the final pool row
    for (let y = 23; y <= 40; y++) turnPts.push({ x: Math.min(35, 28 + Math.floor((y - 22) / 2)), y });
    hCliff.ctx.riverPoints = turnPts;
    hCliff.ctx.riverStrokeStarts = [0];
    hCliff.ctx.riverWidth = 2;
    hCliff.ctx.riverDepth = 3;
    hCliff.ctx.waterLevel = 2;
    hCliff.ctx.landscapingWidth = 0;
    hCliff.ctx.generateWater = true;
    hCliff.ctx.waterfallChurnEnabled = false;
    hCliff.ctx.selectBankType('natural');
    hCliff.ctx.setWaterfallNaturalizeMode(natMode);
    hCliff.ctx.riverBuildWithFeedback();

    assert(hCliff.ctx.riverWaterfallCandidates.length >= 1, `${natMode}: expected waterfall candidate`);
    const pCliff = JSON.parse(JSON.stringify(hCliff.ctx.waterfallWizardPlan()));
    assert.equal(pCliff.valid, true, `${natMode}: turn-at-foot waterfall plan must be valid`);
    const dirs4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const row of pCliff.rows) {
        const rz = row.type === 'drop' ? row.toZ : row.waterZ;
        for (const t of row.tiles) {
            for (const [dx, dy] of dirs4) {
                const nsf = hCliff.cells[(t.y + dy) * 65 + (t.x + dx)];
                if (nsf && nsf.waterHeight > 0) {
                    assert(nsf.waterHeight >= rz,
                        `${natMode}: ${row.type} tile (${t.x},${t.y}) z=${rz} must not abut lower existing water (${t.x + dx},${t.y + dy}) z=${nsf.waterHeight}`);
                }
            }
        }
    }
    hCliff.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hCliff.ctx.waterfallWizardSelections))[0].state, 'built',
        `${natMode}: turn-at-foot waterfall must build cleanly`);
}

// 9. Widening multi-step waterfall with Naturalize across 20 seeds (Low and High):
//    Indenting an interior column beside a widening pool outer tile MUST NOT strand a disconnected 1x1 pool island!
{
    const wideHill = makeGentleHill(20, 9, 2); // 9-row slope x=21..29 dropping from b=32 to b=14
    const widePts = [];
    for (let x = 8; x <= 20; x++) widePts.push({ x, y: 22 });
    for (let i = 1; i <= 12; i++) widePts.push({ x: 20 + i, y: 22 + Math.floor(i / 4) });
    for (let x = 33; x <= 55; x++) widePts.push({ x, y: 25 });
    for (const natMode of ['low', 'high']) {
        const hWide = buildSandbox(65, 55, wideHill);
        hWide.ctx.riverPoints = widePts;
        hWide.ctx.riverStrokeStarts = [0];
        hWide.ctx.riverWidth = 2;
        hWide.ctx.riverDepth = 3;
        hWide.ctx.waterLevel = 2;
        hWide.ctx.landscapingWidth = 0;
        hWide.ctx.generateWater = true;
        hWide.ctx.waterfallChurnEnabled = false;
        hWide.ctx.selectBankType('natural');
        hWide.ctx.setWaterfallNaturalizeMode(natMode);
        hWide.ctx.riverBuildWithFeedback();
        assert(hWide.ctx.riverWaterfallCandidates.length >= 1, `${natMode}: expected widening candidate`);
        let natSeen = 0;
        for (let seed = 1; seed <= 20; seed++) {
            hWide.ctx.waterfallWizardSelections[0].naturalizeSeed = seed * 1009;
            const pWide = JSON.parse(JSON.stringify(hWide.ctx.waterfallWizardPlan()));
            assert.equal(pWide.valid, true, `${natMode} seed=${seed}: widening plan must remain valid`);
            if (pWide.naturalized) natSeen++;
            for (const st of pWide.stages) {
                if (st.type !== 'pool') continue;
                const stageCells = {};
                st.tiles.forEach(t => { stageCells[t.x + ',' + t.y] = t; });
                const upDrop = pWide.stages.find(s => s.type === 'drop' && s.index === st.index);
                if (upDrop) upDrop.tiles.forEach(t => { stageCells[t.x + ',' + t.y] = t; });
                const vis = {}, comps = [];
                for (const k of Object.keys(stageCells)) {
                    if (vis[k]) continue;
                    const q = [k]; vis[k] = true;
                    for (let qi = 0; qi < q.length; qi++) {
                        const pt = stageCells[q[qi]];
                        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                            const nk = (pt.x + dx) + ',' + (pt.y + dy);
                            if (stageCells[nk] && !vis[nk]) { vis[nk] = true; q.push(nk); }
                        }
                    }
                    comps.push(q);
                }
                assert.equal(comps.length, 1,
                    `${natMode} seed=${seed} stage=${st.index}: pool stage must stay a single 4-connected body (got ${comps.length} parts)`);
            }
        }
        assert(natSeen > 0, `${natMode}: connectivity filter must still allow valid naturalizations (saw ${natSeen})`);
        hWide.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
        assert.equal(JSON.parse(JSON.stringify(hWide.ctx.waterfallWizardSelections))[0].state, 'built',
            `${natMode}: widening naturalized waterfall must build cleanly`);
    }
}

// 10. Per-waterfall Naturalize & Pool width overrides work independently without changing global defaults or other candidates
{
    const hill = makeGentleHill(15, 7, 2);
    const pts = [];
    for (let x = 5; x <= 38; x++) pts.push({ x, y: 20 });
    const h = buildSandbox(50, 42, hill);
    h.ctx.riverPoints = pts;
    h.ctx.riverStrokeStarts = [0];
    h.ctx.riverWidth = 4;
    h.ctx.riverDepth = 3;
    h.ctx.waterLevel = 2;
    h.ctx.landscapingWidth = 0;
    h.ctx.generateWater = true;
    h.ctx.waterfallChurnEnabled = false;
    h.ctx.selectBankType('natural');
    h.ctx.setWaterfallNaturalizeMode('off');
    h.ctx.riverBuildWithFeedback();
    assert(h.ctx.riverWaterfallCandidates.length >= 1, 'Expected candidate for per-waterfall settings check');

    const sel0 = JSON.parse(JSON.stringify(h.ctx.waterfallWizardSelections[0]));
    assert.equal(sel0.naturalizeMode, 'off', 'Candidate inherits default Naturalize from main page');
    assert.equal(sel0.churnEnabled, false, 'Candidate inherits default Churn setting from main page');

    // Override only this candidate to Naturalize = High while main-page default stays Off
    h.ctx.waterfallWizardSelections[0].naturalizeMode = 'high';
    const natPlan = JSON.parse(JSON.stringify(h.ctx.waterfallWizardPlan()));
    assert.equal(natPlan.naturalizeMode, 'high', 'Per-waterfall Naturalize override applies even when main default is Off');
    assert.equal(h.ctx.waterfallNaturalizeMode, 'off', 'Global default remains unchanged by per-waterfall override');

    // Verify clicking Build with Disable Clearance Checks OFF opens red pseudo-modal alert dialog and leaves waterfall pending
    h.ctx.cheats.disableClearanceChecks = false;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(h.ctx.waterfallWizardSelections))[0].state, 'pending',
        'Blocked build must leave waterfall pending');
    assert(h.logs.some(l => l.startsWith('ALERT_DIALOG:') && l.includes('Disable Clearance Checks')),
        'Disable Clearance Checks off must show red alert dialog');

    // Verify Build All also blocks upfront when Disable Clearance Checks is OFF
    const prevErrCount = h.logs.filter(l => l.startsWith('ALERT_DIALOG:')).length;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build All').onClick();
    assert(h.logs.filter(l => l.startsWith('ALERT_DIALOG:')).length > prevErrCount,
        'Build All must show red alert dialog when Disable Clearance Checks is off');

    // Verify stacked alerts: Paused + Disable Clearance Checks off both appear in ONE alert dialog
    h.ctx.cheats.buildInPauseMode = false;
    h.ctx.context.paused = true;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    const stackedAlert = h.logs.filter(l => l.startsWith('ALERT_DIALOG:')).slice(-1)[0] || '';
    assert(stackedAlert.includes('2 Issues') && stackedAlert.includes('Build in Pause Mode') && stackedAlert.includes('Disable Clearance Checks'),
        'Multiple precondition failures must stack into one alert dialog; got: ' + stackedAlert);

    // Verify Game Paused alone blocks Build with a clear alert dialog
    h.ctx.cheats.disableClearanceChecks = true;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(h.ctx.waterfallWizardSelections))[0].state, 'pending',
        'Paused game without Build in Pause Mode must leave waterfall pending');
    const pauseAlert = h.logs.filter(l => l.startsWith('ALERT_DIALOG:')).slice(-1)[0] || '';
    assert(pauseAlert.includes('Game Is Paused') && pauseAlert.includes('Build in Pause Mode'),
        'Paused game without Build in Pause Mode must show clear alert dialog');

    // Verify Scenario Forbid Landscape Changes without Sandbox Mode blocks Build with a clear alert dialog
    h.ctx.cheats.buildInPauseMode = true;
    h.ctx.park = { getFlag: (f) => f === 'forbidLandscapeChanges' };
    h.ctx.cheats.sandboxMode = false;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(h.ctx.waterfallWizardSelections))[0].state, 'pending',
        'forbidLandscapeChanges without Sandbox Mode must leave waterfall pending');
    const landAlert = h.logs.filter(l => l.startsWith('ALERT_DIALOG:')).slice(-1)[0] || '';
    assert(landAlert.includes('Landscape Changes Forbidden') && landAlert.includes('Sandbox Mode'),
        'forbidLandscapeChanges without Sandbox Mode must show clear alert dialog');

    // Verify Sandbox Mode + Build in Pause Mode allow the build to proceed
    h.ctx.cheats.sandboxMode = true;
    h.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(h.ctx.waterfallWizardSelections))[0].state, 'built',
        'Enabling Build in Pause Mode and Sandbox Mode must allow waterfall build to proceed');

    // Verify Option A: hilly river blocks upfront in riverBuildWithFeedback when Disable Clearance Checks is OFF
    const hEarlyBlock = buildSandbox(55, 42, (x) => ({ b: (x >= 24 && x <= 32) ? 20 : 14, s: 0 }));
    hEarlyBlock.ctx.cheats.disableClearanceChecks = false;
    hEarlyBlock.ctx.riverWidth = 4;
    hEarlyBlock.ctx.riverDepth = 3;
    hEarlyBlock.ctx.waterLevel = 2;
    const earlyPts = [];
    for (let x = 10; x <= 44; x++) earlyPts.push({ x, y: 21 });
    hEarlyBlock.ctx.riverPoints = earlyPts;
    hEarlyBlock.ctx.riverStrokeStarts = [0];
    hEarlyBlock.ctx.riverBuildWithFeedback();
    assert(hEarlyBlock.logs.some(l => l.startsWith('ALERT_DIALOG:') && l.includes('Disable Clearance Checks')),
        'Hilly river Build River must warn upfront with red alert dialog when Disable Clearance Checks is off');
    assert.equal(hEarlyBlock.ctx.map.getTile(15, 21).elements[0].waterHeight, 0,
        'Blocked hilly river must not dig or flood any terrain');

    // Verify flat river still builds when Disable Clearance Checks is OFF
    const hFlatOk = buildSandbox(40, 30, () => ({ b: 14, s: 0 }));
    hFlatOk.ctx.cheats.disableClearanceChecks = false;
    hFlatOk.ctx.riverWidth = 2;
    hFlatOk.ctx.riverDepth = 3;
    hFlatOk.ctx.waterLevel = 2;
    const flatPts = [];
    for (let x = 8; x <= 30; x++) flatPts.push({ x, y: 15 });
    hFlatOk.ctx.riverPoints = flatPts;
    hFlatOk.ctx.riverStrokeStarts = [0];
    hFlatOk.ctx.riverBuildWithFeedback();
    assert(hFlatOk.ctx.map.getTile(18, 15).elements[0].waterHeight > 0,
        'Flat river must still build without requiring Disable Clearance Checks');
}

// 11. TC21 & TC22 regressions (v0.9201):
//     - TC21: Tight 5-row hillside with 3 drops (1-tile intermediate pools) MUST naturalize on High instead of staying straight.
//     - TC22: Detached 1-tile drop island separated by a dry cliff notch must be pruned so no isolated waterfall cube survives.
{
    // TC21: 5-row slope, 10 base units high (5 water levels), 3 drops -> rows 1..5 packed as Drop1, Pool1, Drop2, Pool2, Drop3.
    const tc21Hill = makeGentleHill(10, 5, 2);
    const hTc21 = buildRiverWithHill(55, 42, tc21Hill, { width: 4, naturalize: 'high' });
    hTc21.ctx.waterfallWizardSelections[0].steps = 3;
    hTc21.ctx.waterfallWizardSelections[0].naturalizeSeed = 424242;
    hTc21.ctx.waterfallPreviewOpen();
    const pTc21 = JSON.parse(JSON.stringify(hTc21.ctx.waterfallWizardPlan()));
    assert.equal(pTc21.valid, true, 'TC21 tight 3-drop waterfall must be valid');
    assert.equal(pTc21.steps, 3, 'TC21 must keep 3 drops');
    assert.equal(pTc21.naturalized, true, 'TC21 tight 5-row 3-drop waterfall MUST naturalize on High');
    assert(pTc21.naturalizeMovedCols >= 1, 'TC21 must adjust at least 1 column across its drops');
    const tc21Notice = hTc21.getWfWin().widgets.find(w => w.name === 'waterfallNaturalizeNotice');
    assert(tc21Notice && tc21Notice.isVisible === false, 'Notice hidden once tight 3-drop waterfall naturalizes');
    hTc21.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hTc21.ctx.waterfallWizardSelections))[0].state, 'built', 'TC21 naturalized 3-drop waterfall builds cleanly');

    // TC22: Drop row split by a 1-tile dry notch in the authorized corridor must prune the stranded 1-tile drop island.
    const hTc22 = buildRiverWithHill(55, 42, makeGentleHill(8, 4, 2), { width: 5, naturalize: 'high' });
    const cand22 = hTc22.ctx.riverWaterfallCandidates[0];
    const basePlan22 = JSON.parse(JSON.stringify(hTc22.ctx.waterfallWizardPlan()));
    assert(basePlan22.valid && basePlan22.dropTiles.length >= 5, 'TC22 setup valid');
    // Carve a 1-tile dry notch inside the water corridor one column from the edge to split the drop row
    const ys22 = [...new Set(basePlan22.dropTiles.map(t => t.y))].sort((a, b) => a - b);
    const notchY = ys22[ys22.length - 2];
    const islandY = ys22[ys22.length - 1];
    for (let x = cand22.geometry.upperMouth.long; x <= cand22.geometry.lowerMouth.long; x++) {
        delete hTc22.ctx.waterfallWaterCorridor[x + ',' + notchY];
    }
    const pTc22 = JSON.parse(JSON.stringify(hTc22.ctx.waterfallWizardPlan()));
    assert.equal(pTc22.valid, true, 'TC22 notched waterfall remains valid after pruning detached island');
    assert(!pTc22.allTiles.some(t => t.y === islandY),
        'Stranded 1-tile drop island at y=' + islandY + ' behind dry notch y=' + notchY + ' must be pruned');
}

// 12. TC23 regressions (v0.9204):
//     - 4-row steep cliff allows up to 4 drops (using 1-tile ledges when pool space < steps - 1) and builds cleanly.
//     - Elevated pool/drop tiles flanking lower dry terrain are pruned inward so zero water tiles float without sides.
{
    // 4-row steep sloped cliff (x=21..24), 16 base units high (8 water levels), width 6:
    const steep4Hill = (x) => {
        if (x <= 20) return { b: 30, s: 0 };
        if (x === 21) return { b: 26, s: 12 };
        if (x === 22) return { b: 22, s: 12 };
        if (x === 23) return { b: 18, s: 12 };
        if (x === 24) return { b: 14, s: 12 };
        return { b: 14, s: 0 };
    };
    const hTc23Drops = buildRiverWithHill(55, 42, steep4Hill, { width: 6, y: 20, bank: 'riverwalk', naturalize: 'off' });
    const pBase23 = JSON.parse(JSON.stringify(hTc23Drops.ctx.waterfallWizardPlan()));
    assert.equal(pBase23.valid, true, 'TC23 4-row steep cliff base plan valid');
    assert.equal(pBase23.maxSteps, 4, '4-row tall cliff must allow up to 4 drops (not capped at 2)');
    hTc23Drops.ctx.waterfallWizardSelections[0].steps = 3;
    const p3 = JSON.parse(JSON.stringify(hTc23Drops.ctx.waterfallWizardPlan()));
    assert.equal(p3.valid, true, 'TC23 3-drop plan on 4-row cliff must be valid');
    assert.equal(p3.steps, 3, 'TC23 3-drop plan produces 3 drops');
    hTc23Drops.ctx.waterfallWizardSelections[0].steps = 4;
    const p4 = JSON.parse(JSON.stringify(hTc23Drops.ctx.waterfallWizardPlan()));
    assert.equal(p4.valid, true, 'TC23 4-drop plan on 4-row cliff must be valid');
    assert.equal(p4.steps, 4, 'TC23 4-drop plan produces 4 drops');
    hTc23Drops.getWfWin().widgets.find(w => w.type === 'button' && w.text === 'Build').onClick();
    assert.equal(JSON.parse(JSON.stringify(hTc23Drops.ctx.waterfallWizardSelections))[0].state, 'built', 'TC23 4-drop waterfall builds cleanly');

    // Bank containment test: outer flanks outside y=18..23 drop to b=14 at x=22..23
    // while interior y=18..23 stays high (>= pool waterZ) -> exposed outer edge tiles (y=18, y=23) must be pruned inward!
    const exposedFlankHill = (x, y) => {
        if (x <= 20) return { b: 30, s: 0 };
        if (x >= 25) return { b: 14, s: 0 };
        if ((x === 22 || x === 23) && (y <= 17 || y >= 24)) return { b: 14, s: 0 };
        if (x === 21) return { b: 28, s: 12 };
        if (x === 22) return { b: 26, s: 12 };
        if (x === 23) return { b: 24, s: 12 };
        return { b: 16, s: 12 };
    };
    const hTc23Bank = buildRiverWithHill(55, 42, exposedFlankHill, { width: 6, y: 20, bank: 'riverwalk', naturalize: 'off' });
    hTc23Bank.ctx.waterfallWizardSelections[0].steps = 2;
    const pBank = JSON.parse(JSON.stringify(hTc23Bank.ctx.waterfallWizardPlan()));
    assert.equal(pBank.valid, true, 'TC23 exposed-flank cliff narrows inward cleanly instead of building floating water');
    const poolRow22 = pBank.rows.find(r => r.type === 'pool' && r.tiles.some(t => t.x === 22));
    assert(poolRow22, 'Pool row at x=22 exists');
    const poolYs = poolRow22.tiles.map(t => t.y);
    assert(!poolYs.includes(18) && !poolYs.includes(23),
        'Exposed outer pool edge tiles (y=18, y=23) beside lower dry bank must be pruned inward (got y=' + poolYs.join(',') + ')');
}

// 13. TC24 regression (v0.9212):
//     When a lower-shore single-drop waterfall has an upper corridor wider than the lower lake mouth
//     (e.g. 12-tile upper mouth dropping into 10-tile lower mouth), the 2 outer corner tiles at the
//     drop row must be promoted into the drop face instead of sticking out as protruding upper-water "ears"
//     with 90-degree side waterfall walls.
{
    const h24 = buildSandbox(40, 30, (x, y) => {
        // Upper lake on x=6..15, y=8..19 (12 tiles wide, waterHeight=144, baseHeight=14)
        if (x >= 6 && x <= 15 && y >= 8 && y <= 19) return { b: 14, s: 0, w: 144 };
        // Lower lake on x=19..28, y=9..18 (10 tiles wide — 1 tile narrower on each side, waterHeight=96, baseHeight=8)
        if (x >= 19 && x <= 28 && y >= 9 && y <= 18) return { b: 8, s: 0, w: 96 };
        // Dry corridor x=16..18, y=8..19 sloping down from upper plateau (b=20) to lower (b=14)
        if (x <= 16) return { b: 20, s: 0, w: 0 };
        if (x === 17) return { b: 18, s: 0, w: 0 };
        if (x === 18) return { b: 16, s: 0, w: 0 };
        return { b: 14, s: 0, w: 0 };
    });
    const auth = {};
    for (let x = 16; x <= 18; x++) for (let y = 8; y <= 19; y++) auth[x + ',' + y] = true;
    const upperMouth = [];
    for (let y = 8; y <= 19; y++) upperMouth.push({ x: 15, y });
    const lowerMouth = [];
    for (let y = 9; y <= 18; y++) lowerMouth.push({ x: 19, y });
    h24.ctx.riverWidth = 10;
    h24.ctx.riverDepth = 3;
    h24.ctx.waterLevel = 2;
    const cand24 = {
        upper: { z: 160, waterZ: 144 },
        lower: { z: 112, waterZ: 96 },
        requestedSteps: 1,
        guideTiles: [{ x: 16, y: 13 }, { x: 17, y: 13 }, { x: 18, y: 13 }],
        upperContact: upperMouth,
        lowerContact: lowerMouth,
        geometry: {
            axis: 'x',
            upperMouth: { long: 15, minCross: 8, maxCross: 19, width: 12 },
            lowerMouth: { long: 19, minCross: 9, maxCross: 18, width: 10 },
            mouthSpread: {}
        }
    };
    h24.ctx.waterfallGetWaterCorridor = () => auth;
    const rawPlan24 = h24.ctx.waterfallPlanTopologicalCandidate(cand24);
    h24.ctx.waterfallValidateTopologyFaces(cand24, rawPlan24);
    const plan24 = JSON.parse(JSON.stringify(rawPlan24));
    assert.equal(plan24.valid, true, 'TC24 narrower-lower-mouth waterfall plan must remain valid after topological validation; warnings=' + (plan24.warnings || []).join(' | '));
    assert.equal(plan24.dropTiles.length, 12, 'TC24 drop face must span all 12 tiles without protruding upper-water ears');
    const faceDirs = new Set();
    for (const f of plan24.dropTiles) for (const e of f.edges) faceDirs.add(e);
    assert.equal(faceDirs.size, 1, 'TC24 drop face must have 1 straight orientation (0 side-wall ears); got dirs=' + Array.from(faceDirs).join(','));

    // TC24b: When flanking banks drop down before the lower lake (e.g. x=17..18 flanked by lower ground b=14),
    // 1-drop must pull the waterfall upstream so upper water does not stick out beyond the surrounding terrain.
    const h24b = buildSandbox(40, 30, (x, y) => {
        if (x >= 6 && x <= 15 && y >= 8 && y <= 19) return { b: 14, s: 0, w: 144 };
        if (x >= 19 && x <= 28 && y >= 9 && y <= 18) return { b: 8, s: 0, w: 96 };
        const inCorridor = (x >= 16 && x <= 18 && y >= 8 && y <= 19);
        if (inCorridor) {
            if (x === 16) return { b: 20, s: 0, w: 0 };
            if (x === 17) return { b: 18, s: 0, w: 0 };
            return { b: 16, s: 0, w: 0 };
        }
        // Flanking dry banks outside y=8..19: upper plateau ends at x=16, drops to lower level b=14 at x>=17
        if (x <= 16) return { b: 20, s: 0, w: 0 };
        return { b: 14, s: 0, w: 0 };
    });
    h24b.ctx.riverWidth = 10;
    h24b.ctx.riverDepth = 3;
    h24b.ctx.waterLevel = 2;
    h24b.ctx.waterfallGetWaterCorridor = () => auth;
    const rawPlan24b = h24b.ctx.waterfallPlanTopologicalCandidate(cand24);
    h24b.ctx.waterfallValidateTopologyFaces(cand24, rawPlan24b);
    const plan24b = JSON.parse(JSON.stringify(rawPlan24b));
    assert.equal(plan24b.valid, true, 'TC24b bank-contained single-drop plan must be valid');
    const dropXs24b = new Set(plan24b.dropTiles.map(t => t.x));
    assert(!dropXs24b.has(18), 'TC24b single-drop must move upstream off x=18 so upper water does not stick out past flanking banks; got dropXs=' + Array.from(dropXs24b).join(','));
}

console.log('PASS: Waterfall Settings Naturalize (Off/Low/High), multi-step independence, 2-tile bank containment, 90-degree side walls, dead-end overhang trimming, diagonal waterfall preservation, elevated-cliff guard, widening pool connectivity, tight-hill fallback, TC21 tight 3-drop naturalize, TC22 detached drop-island pruning, TC23 max drops & bank containment, TC24 lower-shore ear trim, per-waterfall independence, popup alerts, and persistence verified');
