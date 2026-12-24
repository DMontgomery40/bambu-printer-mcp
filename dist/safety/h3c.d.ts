import { type RackZone, type RackDryingOptions } from "../ams-3h.js";
import type { PrinterStateRequirements } from "./printer-state.js";
/**
 * Bambu Studio 211e4497, DeviceCore/DevFilaSystem.cpp (GetTrayId, IsExist, GetTrayIdByAmsSlotId)
 * and DevNozzleSystem.cpp (GetNozzlePosId, ParseV2_0). The direct AMS-3H's slot is a dock
 * address, not a four-tray AMS index, an extruder number or a nozzle's current id.
 */
interface RackFeed {
    position: number;
    index: number;
    diameter: number;
    type: string;
    tray: Record<string, any>;
    /** An external spool that isn't in its hotend yet. Only a person can load it. */
    handFeed?: true;
}
/**
 * Only the fresh on-wire fields are evidence here. The display decoder may fill defaults or
 * omit unknown data. Reject gaps instead, and check only the docks selected by this plate.
 */
export declare function h3cFeeds(raw: Record<string, any>, job: PrinterStateRequirements): Map<number, RackFeed>;
/**
 * An H3C hotend's `stat` without bit 0, or undefined unless bits 1–2 report a normal state (1 is abnormal, 2 unknown).
 * Bit 0 marks the reported information as unreliable. Bambu Studio 2.9.2.65 (7aff212e) ignores it when it picks, maps or
 * feeds a dock (DevicePageAmsMappingHotendVM.cpp:600–608, DevMapping.cpp:83–105) and only warns before a print, with Send
 * still enabled (SelectMachine.cpp:2330, 6642). The reported size and type are still checked against the job.
 */
export declare function h3cHotendStat(value: unknown): number | undefined;
/** A spool may be visible even if its dock cannot be used. Check the same hardware before selection and dispatch. */
export declare function checkedH3cDock(raw: Record<string, any>, trayIndex: number): {
    nozzle: Record<string, any>;
    entries: Record<string, any>[];
    index: number;
    slot_id: number;
    stat: number;
    tpu285: boolean;
};
/** The report's own entry for an external spool. A real H3C lists all nine, 247-255, with or without a filament set. */
export declare function h3cExternalSpool(raw: Record<string, any>, trayIndex: number): Record<string, any> | undefined;
/**
 * Whether an external spool is 2.85 mm. No printer measures it. `sliced` is the plate's own filament ID, whose profile the
 * file check has already found to be 2.85 mm. An external spool can report `tray_diameter` "1.75" with nothing set, and
 * Studio never reads the field, so it can support a spool here but not rule one out.
 */
export declare function is285Spool(tray: Record<string, any>, sliced?: string): boolean;
/** A person sets an external spool's filament, so these are the words for the ways that can be missing or mismatched. */
export declare function externalSpoolIssue(raw: Record<string, any>, trayIndex: number, sliced?: string, tpu285?: boolean): string | undefined;
export declare function not285(label: string, material: string, filamentId: string): string;
export declare function needsTpu285(label: string, material: string, filamentId: string): string;
/** Drying affects only the docks in that zone. */
export declare function h3cZoneReady(raw: Record<string, any>, trayIndex: number): boolean;
/** The same feed check before a spool is offered. */
export declare function h3cFeed(raw: Record<string, any>, trayIndex: number, dock: ReturnType<typeof checkedH3cDock>): "engaged" | "empty" | undefined;
/** Whether an AMS-3H dock is actively feeding or printing during a live job. */
export declare function h3cDockPrinting(raw: Record<string, any>, slotId: number): boolean;
/** The same live unit and presence bits gate printing, slot edits and drying. */
export declare function rackUnit(raw: Record<string, any>): Record<string, any>;
export declare function idleZone(zone: RackZone): boolean;
export declare function checkRackSlot(raw: Record<string, any>, slotId: number): void;
/** Read both bays, including an occupied neighbour of the requested filament. */
export declare function checkedDryingStart(raw: Record<string, any>, options: RackDryingOptions): {
    zoneId: number;
    temperature: number;
    durationHours: number;
    filament: string;
    cooling: number;
};
export {};
