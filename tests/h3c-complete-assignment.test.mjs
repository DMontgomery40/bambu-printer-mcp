// A sliced H3C plate gets a dock for every hotend group before colours decide between docks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { proposeFilaments } from "../dist/counterpart/filaments.js";

const WHITE = "#FFFFFF", NEAR_WHITE = "#FAFAFA", BLACK = "#000000", GREY = "#808080";
const STANDARD = { diameter: 0.4, flow: "standard" }, HIGH_FLOW = { diameter: 0.4, flow: "high_flow" };

/** A dock's spool and its fixed tool. An `empty` hotend prints only a part whose file loads it (`fed`). */
const dock = (slot, colour, { empty = false, flow = "standard", material = "PLA" } = {}) => ({
  tray: { slot, label: `AMS-3H ${slot - 27}`, name: `${material} Basic`, colour, material, filamentId: "GFA00", feed: "ams", sliceable: true },
  tool: { diameterMm: 0.4, flow: flow.replace("_", ""), empty },
});
/** A printed filament. Each has its own hotend group unless `group` says otherwise. */
const part = (index, colour, { fed = false, group = index, nozzle = STANDARD, material = "PLA" } = {}) => ({
  filament: { index, name: `Part ${index}`, colour },
  sliced: { index, material, group, nozzle: { ...nozzle, ...(fed ? { autoFeed: true } : {}) } },
});
function propose(docks, parts, { painted = [], picks } = {}) {
  return proposeFilaments({
    printerModel: "h3c", sliced: true, trays: docks.map(({ tray }) => tray),
    filaments: parts.map(({ filament }) => filament),
    painted: painted.map(({ filament: { index, colour } }) => ({ index, colour })),
    ...(picks ? { chosen: parts.map(({ filament }, i) => ({ index: filament.index, slot: picks[i] })) } : {}),
    slicedPlate: { parts: [...parts, ...painted].map(({ sliced }) => sliced), tools: new Map(docks.map(({ tray, tool }) => [tray.slot, tool])) },
  });
}
const slots = answer => answer.mapping?.map(row => row.slot);
const suggested = answer => answer.proposal.map(row => row.slot);
const codes = answer => answer.problems.map(({ code, index }) => [code, index]);

test("an auto-fed part leaves the only engaged hotend to the part that needs it, even when its own colour is closer there", () => {
  const docks = [dock(28, NEAR_WHITE, { empty: true }), dock(29, WHITE)];
  const fed = part(1, WHITE, { fed: true }), unfed = part(2, WHITE);
  assert.deepEqual(slots(propose(docks, [fed, unfed], { picks: [28, 29] })), [28, 29]);
  for (const trays of [docks, [...docks].reverse()]) {
    const answer = propose(trays, [fed, unfed]);
    assert.deepEqual([answer.problems, slots(answer), suggested(answer)], [[], [28, 29], [28, 29]]);
  }
  // The same plate with the filaments the other way round, and with the later part a worse match for the engaged spool.
  assert.deepEqual(slots(propose(docks, [part(1, WHITE), part(2, WHITE, { fed: true })])), [29, 28]);
  const dark = propose(docks, [fed, part(2, BLACK)]);
  assert.deepEqual([dark.problems, slots(dark)], [[], [28, 29]]);
});

test("two parts that need engaged hotends both get one, each in its own colour", () => {
  // Part 1 fits every dock. Parts 2 and 3 fit only docks 29 and 30.
  const docks = [dock(28, BLACK, { empty: true }), dock(29, GREY), dock(30, WHITE)];
  const answer = propose(docks, [part(1, WHITE, { fed: true }), part(2, WHITE), part(3, GREY)]);
  assert.deepEqual([answer.problems, slots(answer)], [[], [28, 30, 29]]);
});

test("colour still decides between complete assignments, closest first", () => {
  const engaged = [dock(28, WHITE), dock(29, BLACK), dock(30, GREY)];
  assert.deepEqual(slots(propose(engaged, [part(1, BLACK), part(2, WHITE)])), [29, 28]);
  assert.deepEqual(slots(propose(engaged, [part(1, GREY, { fed: true }), part(2, BLACK)])), [30, 29]);
  // With a second engaged dock to spare, the auto-fed part keeps its own colour.
  const spare = [dock(28, BLACK, { empty: true }), dock(29, WHITE), dock(30, NEAR_WHITE)];
  assert.deepEqual(slots(propose(spare, [part(1, WHITE, { fed: true }), part(2, NEAR_WHITE)])), [29, 30]);
});

test("a person's pick is held, and the painted parts are completed around it", () => {
  const docks = [dock(28, NEAR_WHITE, { empty: true }), dock(29, WHITE), dock(30, BLACK, { empty: true })];
  const body = part(1, WHITE, { fed: true });
  // Both painted parts are closest to the engaged dock 29, but only the unfed one needs it.
  const painted = [part(2, WHITE, { fed: true }), part(3, WHITE)];
  assert.deepEqual(slots(propose(docks, [body], { painted, picks: [28] })), [28, 30, 29]);
  assert.deepEqual(slots(propose(docks, [body], { painted, picks: [30] })), [30, 28, 29]);
  assert.deepEqual(slots(propose(docks, [body], { painted })), [28, 30, 29]);

  // Holding the dock an unfed painted part needs is refused. The pick is never moved.
  const held = propose(docks, [body], { painted, picks: [29] });
  assert.deepEqual([codes(held), held.mapping], [[["insufficient-spools", 3]], undefined]);
});

test("filaments that share a hotend count as one part with the strictest needs", () => {
  const docks = [dock(28, NEAR_WHITE, { empty: true }), dock(29, WHITE)];
  // Group 7 has a filament the file doesn't load, so the whole group needs the engaged dock.
  const shared = [part(2, WHITE, { fed: true, group: 7 }), part(3, BLACK, { group: 7 })];
  const parts = [part(1, WHITE, { fed: true }), ...shared];
  const answer = propose(docks, parts);
  assert.deepEqual([answer.problems, slots(answer)], [[], [28, 29, 29]]);
  assert.deepEqual(slots(propose(docks, parts, { picks: [28, 29, 29] })), [28, 29, 29]);
  assert.deepEqual(codes(propose(docks, parts, { picks: [28, 29, 28] })), [["nozzle-mismatch", 3]]);

  // A painted filament on a chosen part's hotend prints from the chosen dock.
  assert.deepEqual(slots(propose(docks, [parts[0], shared[0]], { painted: [shared[1]], picks: [28, 29] })), [28, 29, 29]);
  const unfed = propose(docks, [shared[0]], { painted: [shared[1]], picks: [28] });
  assert.equal(unfed.mapping, undefined);
  assert.deepEqual(unfed.problems.map(problem => problem.index), [3]);
});

test("an impossible plate names the part without a dock and still places every other one", () => {
  // Two unfed parts, one engaged hotend: the closer colour gets it.
  const contested = propose([dock(28, WHITE), dock(29, WHITE, { empty: true })], [part(1, BLACK), part(2, WHITE), part(3, WHITE, { fed: true })]);
  assert.deepEqual([codes(contested), contested.mapping, suggested(contested)], [[["insufficient-spools", 1]], undefined, [undefined, 28, 29]]);

  // No dock fits part 3. That must not cost part 2 the engaged hotend.
  const docks = [dock(28, NEAR_WHITE, { empty: true }), dock(29, WHITE)];
  const unfit = propose(docks, [part(1, WHITE, { fed: true }), part(2, WHITE), part(3, WHITE, { nozzle: HIGH_FLOW })]);
  assert.deepEqual([codes(unfit), unfit.mapping, suggested(unfit)], [[["nozzle-mismatch", 3]], undefined, [28, 29, undefined]]);
  assert.match(unfit.problems[0].message, /^“Part 3” was sliced for PLA on a 0\.4 mm high flow nozzle, and no verified dock has both\./);

  for (const [picks, expected] of [[[29, 28], ["nozzle-mismatch", 2]], [[29, 29], ["reused-spool", 2]]]) {
    const answer = propose(docks, [part(1, WHITE, { fed: true }), part(2, WHITE)], { picks });
    assert.deepEqual([codes(answer), answer.mapping], [[expected], undefined], String(picks));
  }
});

test("random plates are mapped exactly when some complete assignment exists", () => {
  let seed = 20261223;
  const random = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };
  const either = values => values[random(values.length)];
  const COLOURS = [WHITE, NEAR_WHITE, GREY, BLACK, undefined], seen = { complete: 0, impossible: 0, held: 0, blocked: 0 };
  for (let round = 0; round < 3000; round++) {
    const docks = Array.from({ length: 2 + random(5) }, (_, i) => dock(28 + i, either(COLOURS.slice(0, 4)),
      { empty: !random(2), flow: random(6) ? "standard" : "high_flow", material: random(6) ? "PLA" : "PETG" }));
    const kinds = Array.from({ length: 1 + random(4) }, () => ({ nozzle: random(6) ? STANDARD : HIGH_FLOW, material: random(6) ? "PLA" : "PETG" }));
    const parts = Array.from({ length: kinds.length + random(3) }, (_, i) => {
      const group = i < kinds.length ? i : random(kinds.length);
      return part(i + 1, either(COLOURS), { fed: !random(2), group, ...kinds[group] });
    });
    // What the plate allows, worked out by trying every dock for every group.
    const fits = (group, { tray, tool }) => parts.every(({ sliced }) => sliced.group !== group || (tray.material === sliced.material
      && tool.flow === sliced.nozzle.flow.replace("_", "") && (!tool.empty || sliced.nozzle.autoFeed)));
    const options = kinds.map((_, group) => docks.filter(item => fits(group, item)));
    const most = (group, taken) => group === kinds.length ? 0 : Math.max(most(group + 1, taken),
      ...options[group].filter(item => !taken.includes(item)).map(item => 1 + most(group + 1, [...taken, item])));
    const best = most(0, []), label = `round ${round}`;

    const answer = propose(docks, parts);
    const placed = new Map(answer.proposal.flatMap((row, i) => row.slot === undefined ? [] : [[parts[i].sliced.group, row.slot]]));
    assert.equal(placed.size, best, label);
    assert.equal(new Set(placed.values()).size, best, label);
    assert.equal(!!answer.mapping, best === kinds.length, label);
    if (!answer.mapping) { seen.impossible++; assert.ok(answer.problems.length, label); continue; }
    seen.complete++;
    // What is suggested is accepted when a person chooses it.
    assert.deepEqual(propose(docks, parts, { picks: slots(answer) }).mapping, answer.mapping, label);

    // Hold group 0 to any dock that fits it: the rest is painted, and completed exactly when that is possible.
    const [named, painted] = [parts.filter(({ sliced }) => sliced.group === 0), parts.filter(({ sliced }) => sliced.group !== 0)];
    for (const item of options[0]) {
      const held = propose(docks, named, { painted, picks: named.map(() => item.tray.slot) });
      const possible = most(1, [item]) === kinds.length - 1;
      seen[possible ? "held" : "blocked"]++;
      assert.equal(!!held.mapping, possible, label);
      if (possible) assert.ok(held.mapping.filter(row => named.some(({ filament }) => filament.index === row.index)).every(row => row.slot === item.tray.slot), label);
    }
  }
  assert.ok(Object.values(seen).every(count => count >= 25), JSON.stringify(seen));
});
