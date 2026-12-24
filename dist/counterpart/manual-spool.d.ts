import { type AmsSlotRequest } from "../ams-slot.js";
/** Positive evidence of an RFID spool. Untagged spools report no tag, or one that is all zeros. */
export declare function hasSpoolTag(tray: Record<string, any> | undefined): boolean;
/**
 * The name a person gave the spool in this slot, or undefined. `slot` is the reported tray: 0-15, 28-36, 128-135, or
 * 254/255 (a single-nozzle printer's external spool is always 254). Pass the report's own tray object, not a copy: its
 * identity tells a read that started before the declaration from a current one. `present` is the feed sensor's answer.
 * A missing, removed, tagged or different tray forgets the name, so don't ask about a report that carries no trays.
 */
export declare function manualSpoolName(serial: string | undefined, slot: number, tray: Record<string, any> | undefined, present?: boolean): string | undefined;
/** Note when a report's trays were current: the request time of a fresh read, or the arrival of a pushed report. */
export declare function stampSpoolReport(raw: Record<string, any> | undefined, at: number): void;
/**
 * Check remembered names against a pushed report, so a spool pulled out between two inventory reads is noticed.
 * `update` is what the printer sent and `merged` the report it was merged into. P1 and A1 printers send only what
 * changed, so a slot or field left out says nothing here.
 */
export declare function observeSpoolReport(serial: string, update: Record<string, any>, merged?: Record<string, any>): void;
/** A slot declaration from just before its command is sent until a report confirms it. */
export type SpoolDeclaration = {
    /** Save the requested name if this report proves the whole declaration. Returns why it was not saved. */
    remember(raw: Record<string, any> | undefined): string | undefined;
    /** Drop a declaration that was never confirmed. */
    end(): void;
};
/**
 * Forget the slot's earlier name, whatever comes of this command: it is for use after a spool swap, even when the new
 * spool has the same settings. Never throws, so a name can't stop or change what is sent to the printer.
 */
export declare function beginSpoolDeclaration(serial: string, request: AmsSlotRequest, model: string): SpoolDeclaration;
