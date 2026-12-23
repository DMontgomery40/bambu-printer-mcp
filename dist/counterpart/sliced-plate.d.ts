/**
 * What an already-sliced plate fixes for a spool proposal, read from the file by the print path's own inspection: which
 * project filaments it prints, their materials and, on an H3C, each one's hotend group and nozzle.
 */
import { type DockTool, type SlicedNozzle } from "../h3c-nozzles.js";
import { inspectPrintFile } from "../safety/print-file.js";
import type { PaintedFilament, ProposalFilament, ProposalTray } from "./filaments.js";
/** `index` is the 1-based project filament, as in the proposal. */
export type SlicedPart = {
    index: number;
    material: string;
    filamentId?: string;
    group?: number;
    nozzle?: SlicedNozzle;
};
/** `spool285`: the dock's external spool is known to be 2.85 mm whatever file it prints. */
export type RackTool = DockTool & {
    spool285?: boolean;
};
export type SlicedPlate = {
    parts: SlicedPart[];
    /** A dual-nozzle file binds each 1-based filament to one external holder. An absent entry cannot use either holder. */
    externalByIndex?: Map<number, number>;
    /** H3C only: the verified tool at each dock, by slot. A dock missing here couldn't be verified. */
    tools?: Map<number, RackTool>;
    /** Why the file can't be printed as it is. */
    issue?: string;
};
export declare const SLICED_PROJECT_INPUT: {
    readonly type: "object";
    readonly additionalProperties: false;
    readonly required: readonly ["three_mf_path", "plate_index"];
    readonly description: "With sliced: true, the sliced 3MF and 0-based plate these filaments come from. The file is only read. Every suggestion and choice must then match the plate's printed filaments, their materials and, on an H3C, each one's nozzle diameter, flow and hotend group.";
    readonly properties: {
        readonly three_mf_path: {
            readonly type: "string";
            readonly minLength: 1;
        };
        readonly plate_index: {
            readonly type: "integer";
            readonly minimum: 0;
        };
    };
};
/** The MCP transport doesn't enforce the schema, and a dropped plate would silently lose these checks. */
export declare function readSlicedProject(args: Record<string, unknown> | undefined): {
    path: string;
    plateIndex: number;
} | undefined;
/** `tools` is used only when the file is for an H3C. */
export declare function inspectSlicedPlate({ path, plateIndex }: {
    path: string;
    plateIndex: number;
}, model: string, tools: Map<number, RackTool>): Promise<SlicedPlate>;
/** The nozzle a project filament was sliced for: its own when the file has one per filament, else the plate's. An H3C file declares one type for all. */
export declare function slicedNozzle(file: Awaited<ReturnType<typeof inspectPrintFile>>, position: number): SlicedNozzle;
/** Whether a dock's spool and tool are the ones this part was sliced for. */
export declare function serves(plate: SlicedPlate, part: SlicedPart, tray: ProposalTray): boolean;
/** Why a spool can't go through the TPU285 hotend it sits at. Only the file's own 2.85 mm filament or another known one can. */
export declare function wrongDiameter(plate: SlicedPlate, part: SlicedPart, tray: ProposalTray): string | undefined;
/** The request as the file defines it: the file's materials and printed slots, and no H3C dock that can't serve any part. */
export declare function applySlicedPlate<T extends {
    trays: ProposalTray[];
    filaments: ProposalFilament[];
    painted?: PaintedFilament[];
}>(input: T, plate: SlicedPlate): T;
