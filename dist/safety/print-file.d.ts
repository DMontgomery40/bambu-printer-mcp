import { type FilamentNozzle } from '../h3c-nozzles.js';
import { type ProjectFilament } from "../ams-mapping.js";
import { type ManufacturingReport } from '../slicer/manufacturing-check.js';
import type { InsertPlan } from '../slicer/insert-check.js';
export interface PrintFileInspection {
    insert_plan?: InsertPlan;
    model: string;
    nozzleDiameters: number[];
    materials: string[];
    /** Full H3C material declarations from the selected plate, before temperature-family normalization. */
    filamentTypes?: string[];
    usedFilamentPositions: number[];
    plateInternalPath?: string;
    sha256: string;
    maxNozzleTemperature: number;
    maxBedTemperature: number;
    maxChamberTemperature: number;
    bedType?: string;
    selectsAms: boolean;
    nozzleTypes?: string[];
    nozzleFlows?: string[];
    /** Physical nozzle index for each declared filament, composed from the selected plate headers. */
    filamentNozzleIndices?: number[];
    /** H3C plate-local hotend groups, independent of its single extruder and physical rack addresses. */
    filamentNozzleGroups?: number[];
    /** H3C hotends in project filament order, independent of the primary machine preset. */
    filamentNozzles?: FilamentNozzle[];
    /** Verified AMS selections in this H3C project, starting with its initial tool. */
    rackAutoFeedPositions?: number[];
    /** Every project filament as project_settings.config declares it, for PrintParams.ams_mapping_info. */
    projectFilaments?: ProjectFilament[];
    /** Exact-artifact post-slice toolpath verification report for the selected plate. */
    manufacturing_report?: ManufacturingReport;
}
/** Inspect the exact selected plate. This does not simulate firmware or arbitrary motion:
 * only declared object bounds are checked, never purge/homing/wipe travel coordinates.
 * It also cannot authenticate self-declared metadata or the physical spool/nozzle.
 */
type InspectionOptions = {
    insertMaps?: boolean;
    model: string;
    nozzleDiameters?: number[];
    plateIndex?: number;
    bedType?: string;
    bedTypeSource?: string;
};
export declare function inspectPrintFile(filePath: string, options: InspectionOptions): Promise<PrintFileInspection>;
/** Check the actual machine, commands and per-filament tool mapping even on an
 * intermediate slice. The final artifact gets one full manufacturing analysis
 * in slice_stl with its source regions and material provenance, after any pauses. */
export declare function verifySliceRouting(filePath: string, options: InspectionOptions): Promise<{
    filamentNozzles: FilamentNozzle[] | undefined;
}>;
export {};
