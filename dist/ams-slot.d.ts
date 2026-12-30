export declare const AMS_SLOT_DECLARATION_NOTE = "Manual declaration: the printer stores what was sent. Without RFID it does not prove which filament is physically loaded.";
export type AmsSlotTarget = {
    kind: "ams";
    amsId: number;
    trayId: number;
} | {
    kind: "external";
    nozzle?: "main" | "deputy";
};
export interface AmsSlotFilament {
    trayInfoIdx: string;
    trayType: string;
    settingId: string;
    /** RRGGBBAA, upper case. */
    color: string;
    tempMin: number;
    tempMax: number;
}
/** Fields read from a resolved slicer filament profile. */
export interface FilamentProfileFields {
    filamentId?: string;
    filamentType?: string;
    settingId?: string;
    tempLow?: number;
    tempHigh?: number;
}
export interface AmsSlotRequest {
    target: AmsSlotTarget;
    clear: boolean;
    filament: AmsSlotFilament;
    /** A person's name for the spool, kept by this server (counterpart/manual-spool.ts). The printer never gets it. */
    spoolName?: string;
}
export interface AmsSlotPayload {
    print: {
        command: "ams_filament_setting";
        sequence_id: string;
        ams_id: number;
        slot_id: number;
        tray_id: number;
        tray_info_idx: string;
        setting_id: string;
        tray_color: string;
        nozzle_temp_min: number;
        nozzle_temp_max: number;
        tray_type: string;
    };
}
/** Parse the slot arguments: ams_id + tray_id, or slot "external" (+ nozzle on dual-nozzle printers). */
export declare function parseAmsSlotTarget(args: Record<string, unknown>): AmsSlotTarget;
/** "#RRGGBB", "RRGGBB" or with alpha -> "RRGGBBAA" (alpha FF when not given). */
export declare function normalizeTrayColor(value: unknown): string;
/** A spool name as a person typed it: one line of 1 to 128 characters, without the space around it. */
export declare function readSpoolName(value: unknown): string;
/**
 * Build the filament fields from a resolved profile and/or explicit arguments. Explicit
 * arguments win over the profile. Use the identified machine ceiling. Without model evidence preserve the legacy 300 °C maximum.
 */
export declare function buildAmsSlotRequest(args: Record<string, unknown>, profile?: FilamentProfileFields, machine?: string): AmsSlotRequest;
/** Wire ids for the target. External trays follow Studio: tray_id is always 254; ams_id picks the nozzle. */
export declare function amsSlotWireIds(target: AmsSlotTarget, model: string): {
    ams_id: number;
    slot_id: number;
    tray_id: number;
    report_tray: number;
};
export declare function buildAmsSlotPayload(request: AmsSlotRequest, model: string, sequenceId: string): AmsSlotPayload;
/** The tray as a report shows it, or undefined when the report does not carry it. Presence is not required. */
export declare function reportedAmsSlot(raw: Record<string, any>, target: AmsSlotTarget, model: string): Record<string, any> | undefined;
export interface ReportedFilament {
    tray_info_idx: string;
    tray_type: string;
    tray_color: string;
    nozzle_temp_min: number;
    nozzle_temp_max: number;
}
export declare function describeReportedSlot(tray: Record<string, any>): ReportedFilament;
/** Field names whose reported value differs from what was sent. Empty means the printer took it. */
export declare function amsSlotDifferences(sent: AmsSlotFilament, reported: ReportedFilament, clear: boolean): string[];
/** Read the fields set_ams_slot uses from a flattened slicer filament profile. */
export declare function filamentProfileFields(flat: Record<string, unknown>): FilamentProfileFields;
