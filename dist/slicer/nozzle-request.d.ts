import type { BambuSliceOptions } from "../stl/stl-manipulator.js";
export declare const FILAMENT_NOZZLES: {
    type: string;
    minItems: number;
    maxItems: number;
    items: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["diameter", "flow"];
        readonly properties: {
            readonly diameter: {
                readonly type: "number";
                readonly enum: readonly [0.2, 0.4, 0.6, 0.8];
                readonly description: "Nozzle diameter in mm.";
            };
            readonly flow: {
                readonly type: "string";
                readonly enum: readonly ["standard", "high_flow", "tpu285"];
                readonly description: "Installed hotend flow variant. tpu285 is the 2.85 mm TPU hotend (0.4, 0.6 or 0.8 mm). Only 2.85 mm filament profiles use it, and they use no other.";
            };
        };
    };
    description: string;
};
/** An AMS auto-pick is a convenience for an unassigned model. It's never a
 * material override for a project with assigned flexible, structural or support parts. */
export declare function hasProjectMaterials(input: string): Promise<boolean>;
export declare function configureFilamentNozzles(args: Record<string, unknown>, model: string, slicer: string, options: BambuSliceOptions): Promise<void>;
