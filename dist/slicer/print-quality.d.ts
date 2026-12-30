export declare const PRINT_QUALITIES: readonly ["draft", "standard", "fine"];
export declare const PRINT_STRENGTHS: readonly ["standard", "strong", "max"];
export type PrintQuality = (typeof PRINT_QUALITIES)[number];
export type PrintStrength = (typeof PRINT_STRENGTHS)[number];
/** The call's arguments with `quality` and `strength` written out as slicer settings. */
export declare function withPrintQuality(args: Record<string, unknown>, nozzleDiameter?: number): Record<string, unknown>;
/** slice_stl input-schema properties for both arguments. */
export declare const PRINT_QUALITY_PROPERTIES: {
    readonly design_minimums: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly minProperties: 1;
        readonly description: "With Strong or Max, treat the design and any supplied wall and infill values as minimums. Use the larger value for each.";
        readonly properties: {
            readonly wall_loops: {
                readonly type: "integer";
                readonly minimum: 1;
                readonly maximum: 20;
            };
            readonly sparse_infill_density: {
                readonly type: "string";
                readonly pattern: "^(100|[1-9]?[0-9])%$";
            };
            readonly strength: {
                readonly type: "string";
                readonly enum: readonly ["strong", "max"];
            };
        };
    };
    readonly quality: {
        readonly type: "string";
        readonly enum: readonly ["draft", "standard", "fine"];
        readonly description: "Print quality: draft (thicker layers, faster), standard (the preset's own layer height) or fine (thinner layers). The server picks the layer height for the nozzle in use; an explicit layer_height wins.";
    };
    readonly strength: {
        readonly type: "string";
        readonly enum: readonly ["standard", "strong", "max"];
        readonly description: "Part strength: standard (the process's own walls and infill), strong or max (at least more walls and denser infill; a process that already has more keeps it). The server picks the values; explicit wall_loops or sparse_infill_density win.";
    };
};
