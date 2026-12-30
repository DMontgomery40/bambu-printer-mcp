import { type BuiltInsert, type Installed } from "./insert-project.js";
import { type InsertPlan } from "./insert-check.js";
/** Only created on slicer output. The project stores seats in part coordinates.
 * The receipt binds them to this exact plate, its transformed coordinates, and
 * the native toolpath. Rebuild instructions from those data on every read.
 * The checksum detects stale files. It cannot authenticate a publisher. */
export { assemblyFile } from "./insert-marker.js";
export declare const plainMarker = ";CP-INSERT-V1 ";
type Output = {
    path: string;
    insert_plan?: InsertPlan;
};
export declare function readAssembly(bytes: Buffer, plate?: number, maps?: boolean): Promise<InsertPlan | undefined>;
export declare function assemblyForFile(path: string, plate?: number, maps?: boolean): Promise<InsertPlan | undefined>;
export declare function retainAssembly<T extends Output>(result: T, source: string, plate: number | undefined, seats: BuiltInsert[], assembly: Installed[], maps?: boolean, options?: {
    expectedStopLayers?: number[];
}): Promise<T>;
