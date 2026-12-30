import { type InsertPlan } from "./insert-check.js";
import type { BuiltInsert, Installed } from "./insert-project.js";
type Result = {
    path: string;
    insert_plan?: InsertPlan;
};
export declare function nativeInsertSlice<T extends Result>(file: string, root: string, slicer: "prusaslicer" | "orcaslicer", sites: BuiltInsert[], assembly: Installed[], manual: number[], slice: (file: string, custom?: string) => Promise<T>, includeMaps?: boolean): Promise<T>;
export {};
