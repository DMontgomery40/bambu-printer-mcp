/** Studio 2.9.2 CLI and selected-plate metadata use one logical extruder
 * and a separate, ordered hotend choice for each project filament. */
export type FilamentNozzle = {
    diameter: number;
    flow: "standard" | "high_flow" | "tpu285";
};
export type StudioFlow = "Standard" | "High Flow" | "TPU285";
/**
 * The nozzle a sliced file needs, in the file's words, and the tool a dock reports, in the printer's. `type` is there only
 * when the file declares one. An `empty` hotend prints only from a file that loads it (`autoFeed`).
 */
export type SlicedNozzle = {
    diameter: number;
    flow: string;
    type?: string;
    autoFeed?: boolean;
};
export type DockTool = {
    diameterMm: number;
    flow?: string;
    type?: string;
    empty?: boolean;
};
/** Without a sliced nozzle there is nothing to match. An unverified tool never fits one. */
export declare function dockFits(tool: DockTool | undefined, nozzle: SlicedNozzle | undefined): boolean;
/** Why a dock with the right tool still can't print this part: its hotend is empty and the file doesn't load it. */
export declare function unloadedDock(label: string | null, tool: DockTool | undefined, nozzle: SlicedNozzle | undefined): string | undefined;
/** Which of two equal docks to use. A loaded hotend needs nothing from the AMS, so it goes first, unless a part the file doesn't load may need it. */
export declare function dockOrder(nozzles: (SlicedNozzle | undefined)[]): (a: DockTool | undefined, b: DockTool | undefined) => number;
/** Place as many hotend groups as possible. Pairs arrive in preference order and held choices never move. */
export declare function matchDocks<T>(pairs: Array<{
    group: number;
    tray: T;
}>, docks?: Map<number, T>): Map<number, T>;
export declare function nozzleWords(diameter: number, flow?: string, type?: string): string;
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
            readonly enum: readonly ["standard", "high_flow", "tpu285"];
            readonly description: "Installed hotend flow variant. tpu285 is the 2.85 mm TPU hotend (0.4, 0.6 or 0.8 mm). Only 2.85 mm filament profiles use it, and they use no other.";
        };
    };
};
export declare function supportedNozzle(diameter: unknown, flow: unknown): FilamentNozzle | undefined;
/** Studio's FilamentGroup.cpp:19 (`ENUM_MAX_FILAMENT_NUM = 64`) caps project filaments at 64,
 * while H3C carries at most 9 physical hotends. */
export declare const H3C_MAX_PROJECT_FILAMENTS = 64;
export declare function readFilamentNozzles(value: unknown, maxFilaments?: number): FilamentNozzle[];
export declare function studioFlow(nozzle: FilamentNozzle): StudioFlow;
export declare function studioVolume(nozzle: FilamentNozzle): number;
/** Read the profile's filament stock diameter, not the diameter of the nozzle. */
export declare function filamentDiameter(value: unknown): number | undefined;
/** Studio groups filament above 2.5 mm with 2.85 mm TPU (v02.09.02.65, FilamentGroup.cpp:43). */
export declare function is285Filament(diameter: number): boolean;
/** The dense nozzle indices are logical groups. The physical AMS-3H
 * tray numbers only enter the job at print time. Studio parses strings
 * with semicolons but parses the enum and numeric vectors with commas. */
export declare function h3cNozzleArgs(nozzles: FilamentNozzle[]): string[];
