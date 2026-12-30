import type { FilamentNozzle } from "../h3c-nozzles.js";
import type { ProjectFilament } from "../ams-mapping.js";
import { type ExpectedSpool } from "./expected-spools.js";
import type { BambuClient } from "bambu-node";
export declare const MODEL_IDS: Record<string, string>;
export declare const SERIAL_MODELS: Record<string, string>;
/** Only raw reports received after this request are evidence. Never read printer.data here. */
export declare function readFreshPrinterStatus(printer: BambuClient, serial: string, timeoutMs?: number): Promise<any>;
export interface PrinterStateRequirements {
    model: string;
    nozzleDiameters: number[];
    materials?: string[];
    /** Specific material types, including additives such as PLA-CF. */
    filamentTypes?: string[];
    usedFilamentPositions?: number[];
    /** Verified physical nozzle index for each project filament, composed from the inspected plate mappings. */
    filamentNozzleIndices?: number[];
    /** Selected H3C plate's logical hotend group per filament. Each group binds one AMS-3H dock. */
    filamentNozzleGroups?: number[];
    filamentNozzles?: FilamentNozzle[];
    /** The sliced file's own filaments. An H3C external spool with the same ID is the 2.85 mm one the plate was checked for. */
    projectFilaments?: ProjectFilament[];
    /** Material positions with an inspected Studio feed sequence on this H3C plate. */
    rackAutoFeedPositions?: number[];
    amsMapping?: number[];
    /** The spools a person chose for this job. Only the ones it maps are checked. */
    expectedSpools?: ExpectedSpool[];
    /** auto_match_ams chose the spools, so nobody has agreed to load one by hand. */
    autoMatched?: boolean;
    useAMS?: boolean;
    requireIdle?: boolean;
    /** Raw gcode_file transport cannot load a mapped spool before printing. */
    requireLoadedFilament?: boolean;
    /** Upload-only identity checks do not select or consume a physical filament slot. */
    verifyMaterials?: boolean;
    /** Zero-based firmware nozzle indices corresponding positionally to nozzleDiameters. */
    usedNozzleIndices?: number[];
    nozzleTypes?: string[];
    nozzleFlows?: string[];
}
interface ReportedNozzle {
    index: number;
    diameter: number;
    type?: string;
    flow?: string;
}
interface ReportedFilament {
    position: number;
    material: string;
    trayIndex: number;
    nozzleMin?: number;
    nozzleMax?: number;
}
export interface ValidatedPrinterState {
    model: string;
    reportedNozzles: ReportedNozzle[];
    filaments: ReportedFilament[];
}
export declare function finiteNumber(value: unknown): number | undefined;
export declare const TASK_CANCELLED = 50348044;
export declare const CANCELLED_JOB_MODELS: ReadonlySet<string>;
/**
 * X1C, X2D, H2C, H2D, H3C and P2S retain FAILED after a canceled job.
 * Bambu Studio classifies FAILED as a finished job; its v02.08.02.61
 * hms_en_20P table (926a7192574bcb9b3a732e1ec59a46d79cb45466)
 * calls 0300400C "The task was canceled."
 * Only this observed terminal condition qualifies, never an arbitrary failure.
 * Callers still validate HMS, identity, hardware and material configuration,
 * and print dispatch rechecks the identity of the observed job.
 */
export declare function isCancelledJob(raw: Record<string, any>, model: string): boolean;
/** Models observed retaining FAILED for a named prior job while explicitly reporting
 * idle with no print error and no HMS: P1S (#87), A1 firmware 01.08.01.00 (#133),
 * and A1 mini (#195) after a user-stopped job. Add a model only with that hardware evidence. */
export declare const FINISHED_WHEN_FAILED_IDLE_MODELS: ReadonlySet<string>;
/** Bambu Studio 2.8.2.61 marks FAILED as finished. Limit recovery to the models above and
 * a named prior job explicitly reporting idle, no print error and no HMS.
 * Dispatch rechecks the observed job identity. */
export declare function isFinishedIdleJob(raw: Record<string, any>, model: string): boolean;
export declare function nozzleTypeAndFlow(value: unknown): {
    type?: string;
    flow?: string;
};
/** Nozzles whose reported diameter and type are configured settings rather than chip readings. */
export declare function unchippedNozzles(raw: unknown): number[];
export declare function reportedNozzles(raw: Record<string, any>, model: string): ReportedNozzle[];
export type HmsEntry = {
    attr: number;
    code: number;
    severity: number;
    hex: string;
};
export declare function hmsCode(entry: any): HmsEntry | undefined;
/** The one key format for a reported entry, shared by the gate and clear_hms_errors. */
export declare function reportedHmsKey(entry: unknown): string;
/** Bambu's display form of a cleared-code key such as "hms:83887616:131184"; other keys unchanged. */
export declare function describeHmsKey(key: string): string;
/**
 * A serious or common entry that Bambu lists for this serial prefix with empty
 * text: Bambu Studio, Bambu Handy and the printer screen never show it, and
 * the printer keeps printing with it (an X2D raises 0500-0600-0002-0070 at
 * every boot). Bambu Studio selects the table by serial prefix, so this does
 * too, but only when that prefix belongs to the verified model: a sparse report
 * without a serial must not let a misconfigured serial pick another model's
 * table. Fatal, invalid-level and unlisted entries never qualify.
 */
export declare function isHiddenNotice(serial: string, model: string, entry: HmsEntry): boolean;
/** Labels of reported entries that pass only because Bambu hides them for this printer. */
export declare function hiddenHmsNotices(raw: unknown, serial: string, model: string): string[];
/** Cleared-code keys of reported hidden entries; clearing never removes them, so they are not re-acknowledged. */
export declare function hiddenHmsKeys(raw: unknown, serial: string, model: string): string[];
/**
 * 0300_8013, "Printing was paused by the user" / "paused due to the pause command added to the
 * printing file" (hms-messages.ts): the printer's report of a deliberate pause, which Resume clears.
 * A paused P1S reports it as print_error, so it is not an error for resuming a paused job.
 */
export declare const PAUSE_NOTICE = 50364435;
export declare function isPauseNotice(raw: Record<string, any>, requireIdle: boolean): boolean;
/** Verifies reported configuration, not a physical nozzle/spool inspection. */
export declare function validatePrinterState(status: any, requirements: PrinterStateRequirements): ValidatedPrinterState;
/** Manual M104 cannot remap filament slots. Validate the material already at the nozzle. */
export declare function manualHeatingRequirements(status: any, model: string, nozzleDiameter: number, material: string): PrinterStateRequirements;
export type ExternalStorageState = "none" | "normal" | "abnormal" | "readonly";
/**
 * The SD card or USB stick state, read as Bambu Studio does: the `sdcard`
 * flag, then `home_flag` bits 8-9, then on firmware that reports cfg/fun/aux/stat
 * the `aux` bits 12-13, each later source overriding the earlier one
 * (DevStorage.cpp, DeviceManager.cpp parse_home_flag and parse_new_info).
 */
export declare function reportedExternalStorageState(raw: unknown): ExternalStorageState | undefined;
/** Native X2D/X1C callers historically treat missing storage telemetry as no card. */
export declare function externalStorageState(raw: unknown): ExternalStorageState;
/** Studio DeviceManager.cpp at 926a7192574b: fun2 bit 0 advertises eMMC printing.
 * Use only a fresh raw report at the caller. Reject malformed flags rather than
 * stripping arbitrary characters as Studio's general-purpose parser does. */
/** Whether the printer explicitly reports internal-storage (eMMC) printing in raw.fun2 bit 0, or undefined when unreported. */
export declare function reportedInternalPrintingSupported(raw: unknown): boolean | undefined;
export declare function internalPrintingSupported(raw: unknown): boolean;
/**
 * Guard LAN bridge prints when the printer explicitly reports no writable storage target.
 * Unknown/unreported states, writable external storage, printer-owned internal media
 * (unreported fun2), and cloud prints are never refused here.
 */
export declare function assertLanBridgeStorage(raw: unknown, tryEmmcPrint: boolean, explicitTryEmmc: boolean): void;
/**
 * Whether `raw.fun` has bit 29 (`0x20000000`) set, indicating Bambu
 * Authorization Control requires signed MQTT commands (Bambu Cloud / Handy
 * enabled or Developer Mode off). Confirmed against live X2D captures:
 * `44029FD1B30F9CB7` (firmware 01.03.00.00, Handy/cloud enabled -> bit 29 set)
 * vs `40029FD1930F9CB7` (LAN Only + Developer Mode -> bit 29 clear).
 * Returns `undefined` when `fun` is absent or malformed.
 */
export declare function mqttSignatureRequired(raw: unknown): boolean | undefined;
export {};
