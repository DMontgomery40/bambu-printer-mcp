/** Studio 2.9.2 CLI and selected-plate metadata use one logical extruder
 * and a separate, ordered hotend choice for each project filament. */
export type FilamentNozzle = {
    diameter: number;
    flow: "standard" | "high_flow";
};
export declare const FILAMENT_NOZZLE_SCHEMA: {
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
            readonly enum: readonly ["standard", "high_flow"];
            readonly description: "Installed hotend flow variant.";
        };
    };
};
export declare function supportedNozzle(diameter: unknown, flow: unknown): FilamentNozzle | undefined;
export declare function readFilamentNozzles(value: unknown): FilamentNozzle[];
export declare function studioFlow(nozzle: FilamentNozzle): "Standard" | "High Flow";
/** The dense nozzle indices are logical groups. The physical AMS-3H
 * tray numbers only enter the job at print time. Studio parses strings
 * with semicolons but parses the enum and numeric vectors with commas. */
export declare function h3cNozzleArgs(nozzles: FilamentNozzle[]): string[];
