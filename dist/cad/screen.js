/** Compare the available inventory using the same directional observations as
 * estimate. A preference is per property. No total score, weighting across
 * properties, substitution of a missing response or material exclusion. */
import { planning, key } from "./estimate.js";
const tested = (p) => p.startsWith("hdt_");
function validate(q) {
    const used = new Set();
    for (const goal of q.criteria) {
        const { axis, property, minimum, maximum } = goal;
        if (!axis && !tested(property))
            throw new Error("Give the printed axis for " + property + ".");
        if (tested(property) && axis)
            throw new Error("HDT uses the published orientation. Omit axis for " + property + ".");
        if (minimum !== undefined && maximum !== undefined && minimum > maximum)
            throw new Error("Minimum exceeds maximum.");
        if (!goal.prefer && minimum === undefined && maximum === undefined)
            throw new Error("Give a preference, a minimum or a maximum per property.");
        const purpose = property + "_" + axis;
        if (used.has(purpose))
            throw new Error("Combine bounds on the same property and axis.");
        used.add(purpose);
    }
}
function summarize(estimate, q) {
    const { range, basis, witnesses } = estimate;
    if (!range || !witnesses?.length)
        return { basis, result: "missing" };
    const normalized = range.map(n => Number(n.toPrecision(12)));
    const [low, high] = normalized, a = q.minimum ?? -Infinity, b = q.maximum ?? Infinity;
    const result = q.minimum === undefined && q.maximum === undefined ? "unbounded" :
        high < a || low > b ? "outside" : low < a || high > b ? "overlap" : "in";
    const protocol = [...new Set(witnesses.map(r => r.method))].sort().join(" / ");
    const setups = [...new Set(witnesses.map(r => r.conditioning))];
    const sample = setups.length === 1 ? setups[0] : "Multiple conditions. See estimate.";
    return { basis, result, range: normalized, representative: estimate.representative,
        ...(basis === "family" ? { via: estimate.representative_grade } : {}),
        coverage: estimate.coverage, protocol, sample };
}
function leads(a, b, criteria) {
    // Lower-quality evidence or a dissimilar method cannot eliminate a
    // documented alternative. Direction is defined independently on each axis.
    if (a.condition !== "within" || b.condition !== "within" || a.identity !== b.identity || a.tests || b.tests)
        return false;
    let strict = false;
    for (let j = 0; j < criteria.length; j++) {
        const aa = a.results[j], bb = b.results[j], goal = criteria[j].prefer;
        if (aa.basis === "family" || aa.sample === "Multiple conditions. See estimate." || !aa.range || !bb.range || aa.protocol !== bb.protocol || aa.basis !== bb.basis || aa.sample !== bb.sample)
            return false;
        if (!goal)
            continue;
        const gap = goal === "higher" ? aa.range[0] - bb.range[1] : bb.range[0] - aa.range[1];
        if (gap < 0)
            return false;
        if (gap > 0)
            strict = true;
    }
    return strict;
}
function pointer(g) {
    return g.loaded.length ? { location: "loaded", index: g.loaded[0] } : { location: "spare", index: g.spare[0] };
}
export function screen(q, candidates, all) {
    validate(q);
    const byGrade = new Map();
    const cache = new Map();
    const targets = candidates.filter(c => !q.location || q.location === c.location);
    for (const c of targets) {
        const grade = c.grade ?? c.material ?? c.name ?? "Unidentified";
        const address = JSON.stringify([key(grade), c.status, c.role]);
        // Group equal evidence, not physical identities. Keep conflicts, unknown
        // names and local records separate. Every original index stays addressable.
        const id = (c.grade || c.material) && c.status !== "conflict" && !c.local?.length ? address : address + c.location + c.index;
        const previous = byGrade.get(id);
        if (previous) {
            previous[c.location].push(c.index);
            continue;
        }
        const results = cache.get(address) ?? q.criteria.map(g => {
            if (c.status === "conflict" || c.role === "support" || c.role === "foam")
                return { basis: c.status === "conflict" ? "identity_conflict" : "special_process", result: "missing" };
            return summarize(planning(grade, g.axis ?? "xy", all, undefined, q.exposure, g.property, q.treatment), g);
        });
        cache.set(address, results);
        const row = { grade, identity: c.status, ...(c.role ? { role: c.role } : {}), loaded: [], spare: [], results,
            ...(c.local?.length ? { tests: c.local } : {}),
            condition: results.some(r => r.result === "outside") ? "outside" : results.some(r => r.result === "missing") ? "incomplete" :
                results.some(r => r.result === "overlap") ? "overlap" : "within" };
        row[c.location].push(c.index);
        byGrade.set(id, row);
    }
    const groups = [...byGrade.values()];
    for (const b of groups) {
        const a = groups.find(other => other !== b && leads(other, b, q.criteria));
        if (a)
            b.dominated_by = pointer(a);
    }
    const tag = (g) => g.condition === "within" ? (g.dominated_by ? "dominated" : "frontier") : g.condition;
    const order = ["frontier", "overlap", "incomplete", "outside", "dominated"];
    const counts = {};
    for (const r of groups)
        counts[tag(r)] = (counts[tag(r)] ?? 0) + r.loaded.length + r.spare.length;
    const list = groups.filter(g => !q.view || q.view === "all" || tag(g) === q.view)
        .sort((a, b) => order.indexOf(tag(a)) - order.indexOf(tag(b)) || Number(!a.loaded.length) - Number(!b.loaded.length));
    const start = q.start ?? 0, end = start + Math.max(2, Math.floor(10 / q.criteria.length));
    return { status: "inventory_screen", criteria: q.criteria, exposure: q.exposure ?? "indoor", treatment: q.treatment ?? "see samples",
        counts, spools: targets.length, groups: groups.length, matching_groups: list.length, ...(end < list.length ? { next: end } : {}),
        candidates: list.slice(start, end),
        limits: "Group identical reference evidence only. Indices identify separate spools. Results follow criterion order. Ranges are reported samples, not tolerances. Frontier compares entire ranges only within like methods and states. Trials are independent, not proof one build meets every target. HDT is a test, not operating temperature. For a design pass, check stock by location/index for the actual grade, tooling and matched local tests before choosing. A spare needs loading." };
}
