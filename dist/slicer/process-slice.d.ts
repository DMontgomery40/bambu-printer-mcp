import type { NativeNotice } from "./slice-notices.js";
import type { RegionalSetting } from "./section-settings.js";
import { type Controls } from "./process-project.js";
import { checkProcess } from "./verify-process.js";
/** Shared boundary for manual slicing, template slicing, cached results and
 * print-time slicing. A model with a virtual mixture carries its own intent. */
export type SlicePlan = Awaited<ReturnType<typeof checkProcess>>;
export declare function runProcessSlice<T extends {
    path: string;
    notices?: NativeNotice[];
}>(model: string, slicer: string, plate: number | undefined, original: Controls, run: (file: string, keys: Controls, clearSlots?: number[]) => Promise<T>, stage?: "final" | "measure-pauses", loadFilaments?: string): Promise<T & {
    process_plan?: SlicePlan;
    source_regions?: RegionalSetting[];
}>;
