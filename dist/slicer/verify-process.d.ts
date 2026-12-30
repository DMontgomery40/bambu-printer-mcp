import { type BeamEvidenceResult } from "./beam-evidence.js";
import { type ClarityScope } from "./clarity.js";
import type { RegionalSetting } from "./section-settings.js";
import { type Controls } from "./process-project.js";
import { type Intent } from "./process-plan.js";
/** Evidence about this slice. Straight, deposited XY motions only. Neither arcs nor travel mark the grain. */
type PathStats = {
    walls: number;
    core: number;
    gap: number;
    over: number;
    first: number;
    firstOver: number;
    unknown: number;
    under: number;
    count: number;
};
export declare function depositedDirections(code: string | Buffer, slots?: number[], audit?: PathStats): {
    [k: string]: {
        stroke_deg: number;
        road_mm: number;
        within_one_degree: number;
    };
};
/** Undefined index means the CLI sliced every plate. Open the archive once.
 * The first plate retains the single-plate result shape for existing clients. */
export declare function checkProcess(path: string, plateIndex: number | undefined, requested: unknown, keys?: Controls, adjusted?: Record<string, number>, warnings?: string[], sourceRegions?: RegionalSetting[], scope?: ClarityScope): Promise<{
    verification: {
        adjusted_local_settings?: Record<string, number> | undefined;
        plates?: {
            limits: string[];
            method: string;
            sublayers?: {
                virtual_slot: number;
                physical_slots: number[];
                nominal_layers: number;
                first: {
                    z_mm: number;
                    fraction: number[];
                };
                middle: {
                    z_mm: number;
                    fraction: number[];
                };
                last: {
                    z_mm: number;
                    fraction: number[];
                };
            }[] | undefined;
            construction?: import("./section-settings.js").SectionSettings | undefined;
            clarity?: {
                wall_path_mm: number;
                skin_core_path_mm: number;
                gap_fill_path_mm: number;
                first_layer_mm: number;
                first_layer_above_20_mm_s_path_mm: number;
                observed_path_mm: number;
                above_20_mm_s_path_mm: number;
                unknown_speed_path_mm: number;
                selected_plate: {
                    [k: string]: any;
                };
                method: string;
                solid_regions?: number | undefined;
                slots: string | number[];
            } | undefined;
            beam_interlocking?: BeamEvidenceResult | undefined;
            plate_index: number;
            effective: {
                [k: string]: any;
            };
            directions: {
                [k: string]: {
                    stroke_deg: number;
                    road_mm: number;
                    within_one_degree: number;
                };
            } | undefined;
        }[] | undefined;
        limits: string[];
        method: string;
        sublayers?: {
            virtual_slot: number;
            physical_slots: number[];
            nominal_layers: number;
            first: {
                z_mm: number;
                fraction: number[];
            };
            middle: {
                z_mm: number;
                fraction: number[];
            };
            last: {
                z_mm: number;
                fraction: number[];
            };
        }[] | undefined;
        construction?: import("./section-settings.js").SectionSettings | undefined;
        clarity?: {
            wall_path_mm: number;
            skin_core_path_mm: number;
            gap_fill_path_mm: number;
            first_layer_mm: number;
            first_layer_above_20_mm_s_path_mm: number;
            observed_path_mm: number;
            above_20_mm_s_path_mm: number;
            unknown_speed_path_mm: number;
            selected_plate: {
                [k: string]: any;
            };
            method: string;
            solid_regions?: number | undefined;
            slots: string | number[];
        } | undefined;
        beam_interlocking?: BeamEvidenceResult | undefined;
        plate_index: number;
        effective: {
            [k: string]: any;
        };
        directions: {
            [k: string]: {
                stroke_deg: number;
                road_mm: number;
                within_one_degree: number;
            };
        } | undefined;
    };
    note?: string | undefined;
    evidence: {
        design: string;
        process: string;
        limits: string;
        sources: string[];
        goal: "smooth-top" | "smooth-highest" | "beam-interlocking" | "clear-through" | "diffuser" | "even-sheen" | "outside-fit" | "shell-strength" | "noncrossing-infill" | "gyroid-infill" | "layer-bond" | "compliant" | "steady-feed" | "curl-control" | "short-bridges" | "optical-mix";
    }[];
    conditions: string;
    grade?: string | undefined;
    status: string;
    process_intent: Intent;
}>;
export {};
