/** Array position is not a printer address. Ignore placeholders with no canonical unit and tray IDs. */
export declare function trayIdNumber(id: unknown): number | undefined;
/** Addressed units and trays are unique. A placeholder has no address, even for slot zero. */
export declare function reportedAt(items: unknown, id: number): Record<string, any> | undefined;
/** A single-slot HT uses its unit ID as the global slot. A second local tray is never an alias. */
export declare function amsTraySlot(unit: number, local: number, rack: boolean): number | undefined;
/** Report each physical address once. Conflicting rows have a location but no trustworthy contents. */
export declare function amsTrayRows(ams: any, rack: boolean): Generator<{
    amsId: number;
    trayId: number;
    slot: number;
    tray: Record<string, any> | undefined;
    present: boolean | undefined;
}, void, unknown>;
/**
 * Bambu Studio DevAms::GetTrayId addresses the global tray sensor mask. AMS HT may also give its own single-slot
 * mask, which dispatch reads first. A slot can retain the previous product and state after removal. A report
 * without an unambiguous address and a sensor reading says nothing about presence.
 */
export declare function trayPresent(ams: any, unit: number | null, tray: number | null): boolean | undefined;
/** Positive evidence of an RFID spool. Untagged spools report no tag, or one that is all zeros. */
export declare function hasSpoolTag(tray: Record<string, any> | undefined): boolean;
/** During a read the printer can still report the previous spool. */
export declare function trayReading(ams: any, unit: number, tray: number, tagged: boolean): boolean;
/** One logical spool UUID can cover two different physical RFID chips.
 * A chip-specific fallback may require relinking after a move. Empty and
 * initializing tags never identify a spool. */
export declare function spoolTag(tray: unknown): string | undefined;
