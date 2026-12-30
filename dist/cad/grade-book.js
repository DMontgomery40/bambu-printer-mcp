import { readFileSync } from "node:fs";
let records;
export function catalog() {
    return records ?? (records = JSON.parse(readFileSync(new URL("../../src/cad/materials.json", import.meta.url), "utf8")));
}
