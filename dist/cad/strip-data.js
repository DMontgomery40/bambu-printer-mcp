import { readFileSync } from "node:fs";
import { key, label } from "./grade-labels.js";
let data;
export const study = () => data ?? (data = JSON.parse(readFileSync(new URL("../../src/cad/tension.json", import.meta.url), "utf8")));
const shortName = (name) => key(name).replace(/^(recreus |fenner drives |fiberlogy |fiberology |guangzhou yousu )/, "");
export function stripGrade(name) {
    const candidate = label(name).replace(/^fiberology /, "fiberlogy ")
        .replace(/^(?:ninjatek|fenner drives) ninjaflex(?: 85a)?$/, "fenner drives ninjaflex 85a");
    // A recognized but wrong manufacturer cannot be discarded to make an exact match.
    return study().series.find(r => key(r.grade) === candidate || shortName(r.grade) === candidate);
}
