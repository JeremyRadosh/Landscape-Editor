'use strict';

// Offline regression tests for v0.9174 (TC20 issues):
// 1. Detached waterfall approach/runout island tiles split across dry peninsulas
//    are pruned by waterfallClipStraightPlan & waterfallValidateSourceFedFaces.
// 2. Painted dry riverbed mouth tiles lying on an existing sloped shoreline
//    are included in riverPlanCombinedJunctionV09008 and excavated seamlessly so
//    the new river connects directly to the existing river/lake without a Z=96 dam.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const pluginPath = process.argv[2] || path.join(__dirname, '../../src/landscape-editor.js');
const source = fs.readFileSync(pluginPath, 'utf8');

function createHarness(W, H, tileSetup) {
    const cells = new Array(W * H);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const c = tileSetup(x, y);
            cells[y * W + x] = {
                type: 'surface',
                baseHeight: c.b,
                slope: c.s || 0,
                waterHeight: c.w || 0,
                surfaceStyle: 0,
                edgeStyle: 0,
                ownership: 32,
                hasOwnership: true
            };
        }
    }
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
        registerPlugin() {},
        network: { mode: 'none' },
        cheats: { disableClearanceChecks: true },
        park: { cash: 100000 },
        context: {
            setTimeout(f) { f(); return 1; },
            clearTimeout() {},
            setInterval() { return 1; },
            clearInterval() {},
            sharedStorage: { get() { return undefined; }, set() {} },
            getObject(t) { if (t === 'wall') return { index: 0, identifier: 'fidwell.scenery_wall.wallwf32' }; return null; },
            getAllObjects(t) { if (t === 'wall') return [{ index: 0, identifier: 'fidwell.scenery_wall.wallwf32' }]; return []; },
            queryAction(n, a, cb) { if (cb) cb({ error: 0 }); },
            executeAction(n, a, cb) { if (cb) cb({ error: 0 }); }
        },
        ui: {
            tileSelection: { range: null, tiles: [] },
            tool: null,
            mainViewport: { scrollTo() {} },
            activateTool() {},
            getWindow() { return null; },
            openWindow() { return { findWidget() { return null; }, close() {}, bringToFront() {} }; },
            showError() {},
            registerMenuItem() {}
        },
        console: { log() {} }
    };
    vm.createContext(sandbox);
    new vm.Script(source, { filename: pluginPath }).runInContext(sandbox, { timeout: 30000 });
    return { sandbox, getCell(x, y) { return cells[y * W + x]; } };
}

// Test 1: waterfallClipStraightPlan & waterfallValidateSourceFedFaces prune isolated runout/approach islands
{
    const W = 20, H = 20;
    const h = createHarness(W, H, (x, y) => {
        if (y >= 12) return { b: 20, s: 0, w: 176 };
        if (y <= 8) return { b: 16, s: 0, w: 144 };
        return { b: 20, s: 0, w: 0 };
    });
    const s = h.sandbox;
    s.riverWidth = 1;
    s.riverDepth = 2;
    s.waterLevel = 2;
    s.waterfallAuthorizedFootprint = {
        '10,12': true, '10,11': true, '10,10': true, '10,9': true, '10,8': true,
        '11,12': true, '11,11': true, '11,10': true, '11,9': true, '11,8': true,
        '12,12': true, '12,11': true, '12,10': true, '12,9': true, '12,8': true,
        // Disconnected left arm in water corridor across y=9 (with peninsula gap at x=7..9)
        '6,9': true, '6,8': true
    };
    s.waterfallWaterCorridor = Object.assign({}, s.waterfallAuthorizedFootprint);
    const cand = {
        upper: { z: 176 },
        lower: { z: 144 },
        geometry: {
            axis: 'y',
            upperMouth: { long: 12, left: 10, right: 12 },
            lowerMouth: { long: 8, left: 6, right: 12, offset: 0 }
        }
    };
    const plan = {
        valid: true,
        steps: 1,
        routed: false,
        warnings: [],
        stages: [{ type: 'drop', index: 1, fromZ: 176, toZ: 144, width: 3, tiles: [] }],
        rows: [
            { type: 'approach', index: 1, stageIndex: 0, waterZ: 176, left: 10, right: 12, tiles: [{ x: 10, y: 11 }, { x: 11, y: 11 }, { x: 12, y: 11 }] },
            { type: 'drop', index: 2, stageIndex: 0, fromZ: 176, toZ: 144, left: 10, right: 12, tiles: [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }] },
            {
                type: 'runout', index: 3, stageIndex: 0, waterZ: 144, left: 6, right: 12,
                tiles: [{ x: 6, y: 9 }, { x: 10, y: 9 }, { x: 11, y: 9 }, { x: 12, y: 9 }]
            }
        ]
    };
    s.waterfallClipStraightPlan(cand, plan, true);
    s.waterfallValidateSourceFedFaces(cand, plan);
    assert.equal(plan.valid, true, 'Plan invalid: ' + (plan.warnings || []).join(' | '));
    const keys = new Set(plan.allTiles.map(t => `${t.x},${t.y}`));
    assert.equal(keys.has('6,9'), false, 'Detached runout island tile 6,9 must be pruned');
    assert.equal(plan.allTiles.length, 9, 'Only the 3x3 connected waterfall block should remain');

    // Also test post-naturalize source validation directly against a separated contiguous-span orphan
    const postNatPlan = {
        valid: true,
        steps: 1,
        warnings: [],
        stages: [{ type: 'drop', index: 1, fromZ: 176, toZ: 144, width: 3, tiles: [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }] }],
        rows: [
            { type: 'drop', index: 1, stageIndex: 0, fromZ: 176, toZ: 144, left: 10, right: 12, tiles: [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 12, y: 10 }] },
            { type: 'runout', index: 2, stageIndex: 0, waterZ: 144, left: 6, right: 12, tiles: [{ x: 6, y: 9 }, { x: 10, y: 9 }, { x: 11, y: 9 }, { x: 12, y: 9 }] }
        ]
    };
    s.waterfallValidateSourceFedFaces(cand, postNatPlan);
    const postKeys = new Set(postNatPlan.allTiles.map(t => `${t.x},${t.y}`));
    assert.equal(postKeys.has('6,9'), false, 'Post-naturalize source check must prune detached island tile');
}

// Test 2: Painted dry shoreline ramp tiles between flat section and same-water lake are excavated & flooded
{
    const W = 25, H = 25;
    const h = createHarness(W, H, (x, y) => {
        // Existing river at y <= 7 (w=96, b=8 sloping up through b=10 at y=7 and b=12 at y=8 to flat b=14 at y>=9)
        if (y <= 6) return { b: 8, s: 0, w: 96 };
        if (y === 7) return { b: 8, s: 9, w: 96 };   // 8 -> 10
        if (y === 8) return { b: 10, s: 9, w: 96 };  // 10 -> 12
        if (y === 9) return { b: 12, s: 9, w: 0 };   // dry shore slope 12 -> 14
        return { b: 14, s: 0, w: 0 };
    });
    const s = h.sandbox;
    s.riverWidth = 1;
    s.riverDepth = 2;
    s.waterLevel = 1;
    s.landscapingWidth = 0;
    s.generateWater = true;
    s.selectedBankType = 'gentle_slope';
    const pts = [];
    for (let y = 16; y >= 6; y--) pts.push({ x: 12, y });
    s.riverPoints = pts;
    s.riverStrokeStarts = [0];

    s.analyzeRiverTerrain();
    s.riverBuildFromWorkflow();

    // Verify dry shore slope tile (12,9) was dug down and flooded cleanly into the lake (12,8) -> (12,6)
    for (let y = 6; y <= 16; y++) {
        const cell = h.getCell(12, y);
        assert.equal(cell.waterHeight, 96, `Channel tile (12,${y}) must be wet at Z=96`);
        const highCorners = [0, 1, 2, 3].filter(c => s.rwbWJCorner(cell.baseHeight, cell.slope, c) >= 12).length;
        assert.ok(highCorners <= 2, `Channel tile (12,${y}) blocked by dry corners: b=${cell.baseHeight} s=${cell.slope} hc=${highCorners}`);
    }
}

// Test 3 (v0.9216): Final drop row followed by partial runout row keeps drop tiles that border existing lower water
{
    const W = 24, H = 24;
    const h = createHarness(W, H, (x, y) => {
        // Upper pool at x <= 9 (Z=208, b=24), drop row at x=10, runout/lower water at x=11:
        // y=10 needs runout at x=11 (dry), y=11 and y=12 ALREADY have lower water at x=11 (Z=144),
        // y=13 faces dry hillside at x=11 (should still be trimmed).
        if (x <= 9 && y >= 10 && y <= 13) return { b: 24, s: 0, w: 208 };
        if (x === 11 && (y === 11 || y === 12)) return { b: 16, s: 0, w: 144 };
        if (x >= 12 && y >= 10 && y <= 12) return { b: 16, s: 0, w: 144 };
        return { b: 24, s: 0, w: 0 };
    });
    const s = h.sandbox;
    const corridor = {};
    for (let x = 9; x <= 12; x++) {
        for (let y = 10; y <= 13; y++) corridor[`${x},${y}`] = true;
    }
    s.waterfallWaterCorridor = corridor;
    const cand = {
        upper: { z: 208 },
        lower: { z: 144 },
        geometry: {
            axis: 'x',
            upperMouth: { long: 9, left: 10, right: 13 },
            lowerMouth: { long: 11, left: 10, right: 12, offset: 1 }
        }
    };
    const plan = {
        valid: true,
        steps: 1,
        warnings: [],
        shoreAnchored: true,
        stages: [{ type: 'drop', index: 1, fromZ: 208, toZ: 144, width: 4, tiles: [] }],
        rows: [
            {
                type: 'drop', index: 1, stageIndex: 0, fromZ: 208, toZ: 144, left: 10, right: 13,
                tiles: [{ x: 10, y: 10 }, { x: 10, y: 11 }, { x: 10, y: 12 }, { x: 10, y: 13 }]
            },
            {
                type: 'runout', index: 2, stageIndex: 0, waterZ: 144, left: 10, right: 10,
                tiles: [{ x: 11, y: 10 }]
            }
        ]
    };
    s.waterfallClipStraightPlan(cand, plan, true);
    assert.equal(plan.valid, true, 'Plan must remain valid');
    const dropKeys = new Set(plan.dropTiles.map(t => `${t.x},${t.y}`));
    assert.equal(dropKeys.has('10,10'), true, 'Drop tile feeding runout row kept');
    assert.equal(dropKeys.has('10,11'), true, 'Drop tile bordering existing lower water at (11,11) must NOT be trimmed');
    assert.equal(dropKeys.has('10,12'), true, 'Drop tile bordering existing lower water at (11,12) must NOT be trimmed');
    assert.equal(dropKeys.has('10,13'), false, 'True dead-end overhang tile facing dry hillside at (11,13) still trimmed');
}

// Test 4 (v0.9216 / TC25): Stepped existing upper-water cliff adjacent to runout tiles upgrades straight plan to multi-edge topology
{
    const W = 24, H = 24;
    const h = createHarness(W, H, (x, y) => {
        // Upper pool Z=256: ends at x=9 for y=10, but steps 1 tile forward to x=10 for y=11,12.
        // Drop row at x=10 has only (10,10); runout at x=11 has (11,10),(11,11),(11,12).
        // Without stepped-lip repair, (11,11) and (11,12) would become bare dirt cliffs against (10,11) and (10,12),
        // and (10,10) would miss its side cheek against (10,11).
        if (x <= 9 && y >= 10 && y <= 12) return { b: 30, s: 0, w: 256 };
        if (x === 10 && (y === 11 || y === 12)) return { b: 30, s: 0, w: 256 };
        if (x >= 12 && y >= 10 && y <= 12) return { b: 20, s: 0, w: 176 };
        return { b: 30, s: 0, w: 0 };
    });
    const s = h.sandbox;
    const cand = {
        upper: { z: 272 },
        lower: { z: 192 },
        geometry: {
            axis: 'x',
            upperMouth: { long: 9, left: 10, right: 12 },
            lowerMouth: { long: 12, left: 10, right: 12, offset: 0 }
        }
    };
    const straightPlan = {
        valid: true,
        routed: false,
        steps: 1,
        maxSteps: 1,
        warnings: [],
        shoreAnchored: false,
        stages: [{ type: 'drop', index: 1, fromZ: 256, toZ: 176, width: 1, tiles: [{ x: 10, y: 10 }] }],
        rows: [
            { type: 'drop', index: 1, stageIndex: 0, fromZ: 256, toZ: 176, left: 10, right: 10, tiles: [{ x: 10, y: 10 }] },
            { type: 'runout', index: 2, stageIndex: 0, waterZ: 176, left: 10, right: 12, tiles: [{ x: 11, y: 10 }, { x: 11, y: 11 }, { x: 11, y: 12 }] }
        ],
        dropTiles: [{ x: 10, y: 10 }],
        poolTiles: [],
        approachTiles: [{ x: 11, y: 10 }, { x: 11, y: 11 }, { x: 11, y: 12 }],
        allTiles: [{ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 11, y: 11 }, { x: 11, y: 12 }]
    };
    s.riverDepth = 2;
    s.waterLevel = 1;
    const upgraded = s.waterfallUpgradeUnwalledUpperContactsV09216(cand, straightPlan);
    assert.equal(upgraded.routed, true, 'Stepped upper-water contact must upgrade plan to routed multi-edge topology');
    assert.equal(upgraded.topology, true, 'Upgraded plan must set topology=true');
    assert.equal(upgraded.topologyEdges, 4, 'Must cover all 4 falling edges: (10,10) front+cheek, (11,11) front, (11,12) front');
    const faceMap = new Map(upgraded.dropTiles.map(t => [`${t.x},${t.y}`, Array.from(t.edges).sort()]));
    assert.deepEqual(faceMap.get('10,10'), [0, 1], '(10,10) must wall both upstream (-x, edge 0) and side cheek (+y, edge 1)');
    assert.deepEqual(faceMap.get('11,11'), [0], '(11,11) promoted from runout to drop face against (10,11)');
    assert.deepEqual(faceMap.get('11,12'), [0], '(11,12) promoted from runout to drop face against (10,12)');
    s.waterfallValidateTopologyFaces(cand, upgraded);
    assert.equal(upgraded.valid, true, 'Upgraded multi-edge plan must pass waterfallValidateTopologyFaces');
}

console.log('tc20_runout_and_mouth_join_tests PASS');
