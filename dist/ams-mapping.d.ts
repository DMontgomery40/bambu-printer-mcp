/** Tray-value options. `dualNozzle` admits 255, the right/main nozzle external spool that
 * dual-nozzle printers report beside the left/deputy external spool 254 (Bambu Studio
 * VIRTUAL_TRAY_MAIN_ID / VIRTUAL_TRAY_DEPUTY_ID). Single-nozzle printers keep 254 only. */
export interface AmsTrayValueOptions {
    dualNozzle?: boolean;
    ams3h?: boolean;
}
export declare function describeAmsTrayRange(options?: AmsTrayValueOptions): string;
export declare function normalizeBridgeAmsTrayValue(value: unknown, label: string, options?: AmsTrayValueOptions): number;
export declare function normalizeAmsMappingObject(mapping: Record<string, unknown>, label?: string, options?: AmsTrayValueOptions): number[];
export declare function hasAmsMappingInput(value: unknown): boolean;
/**
 * use_ams as Bambu Studio 7aff212e sends it for an H3C (SelectMachine.cpp:3009-3033, 3836-3851). It counts only 254 and
 * 255 as external, so a job on 247-253 alone still sends true, and one on 254 or 255 alone, or without an AMS, false.
 */
export declare function h3cUseAms(mapping: number[], raw: Record<string, any>): boolean;
/** Flat wire entries use -1 for dual-nozzle virtual trays, and for the same two on an H3C; ams_mapping2 identifies their spool. */
export declare function bridgeAmsMappingValue(value: number, dualNozzle?: boolean): number;
/** Select an external spool only from a verified physical nozzle on dual-nozzle printers. */
export declare function externalTrayForNozzle(nozzle: number | undefined, dualNozzle?: boolean): number;
/** Virtual trays use slot zero on dual-nozzle printers; retain the historical single-nozzle form. */
export declare function bridgeAmsMapping2Entry(value: number, dualNozzle?: boolean): {
    ams_id: number;
    slot_id: number;
};
/** A project filament as the sliced 3MF's Metadata/project_settings.config declares it. */
export interface ProjectFilament {
    type: string;
    filamentId: string;
    colour: string;
    nozzle?: number;
}
/** Read every project filament (not just the plate's used ones) from project_settings.config. */
export declare function projectFilaments(projectSettings: Record<string, unknown>): ProjectFilament[];
/** The colour the printer reports for an absolute tray value (AMS, AMS-HT or external spool). */
export declare function trayColour(rawStatus: any, tray: number): string | undefined;
/**
 * PrintParams.ams_mapping_info exactly as Bambu Studio and FULU's slicer build it
 * (SelectMachineDialog::get_ams_mapping_result) and send it with every print: one entry per
 * project filament. A mapped filament names its tray, its filament id and type, its colour as
 * #RRGGBBAA and the tray's colour as the printer reports it; an unmapped one carries ams -1.
 * Filament-map nozzle 1 (left) is cloud nozzle 1 and 2 (right) is 0 (CloudTaskNozzleId).
 */
export declare function studioAmsMappingInfo(filaments: ProjectFilament[], mapping: number[], colourOfTray: (tray: number) => string | undefined): Array<Record<string, unknown>>;
/**
 * A project-level ams_mapping as Bambu Studio sends it: the caller's tray for each filament the selected plate prints,
 * -1 for every project filament it doesn't (SelectMachineDialog::get_ams_mapping_result, SelectMachine.cpp:1463-1500,
 * maps only the plate's own filaments). A tray for an unused filament is never sent to the printer.
 */
export declare function studioAmsMapping(mapping: number[], usedPositions: number[]): number[];
