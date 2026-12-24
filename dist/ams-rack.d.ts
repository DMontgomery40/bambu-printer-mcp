export declare const AMS_3H = 32;
export declare const AMS_3H_DOCKS = 9;
/** The high AMS-3H slots are above bit 31. Number bitwise operators truncate them. */
export declare function rackBits(value: unknown): bigint | undefined;
export declare function h3cTrayIndex(unitId: number, slotId: number): number | undefined;
export declare function isH3cTray(value: number): boolean;
export declare function isH3cExternal(value: number): boolean;
/** Any tray an H3C job can name: an AMS-3H slot or a dock's external spool. */
export declare function isH3cFeed(value: number): boolean;
/** The external spool of the dock at this address (0-8). */
export declare function h3cExternalTray(dock: number): number | undefined;
/** The address (0-8) of the only dock this AMS-3H or external tray feeds. */
export declare function h3cDock(value: number): number;
/** The tray's unit and slot, as a report's `snow` and ams_mapping2 carry them. An external spool is a unit with one slot. */
export declare function h3cRackSlot(value: number): {
    ams_id: number;
    slot_id: number;
};
/** What a person calls the tray. Studio labels external spools by dock too, "8-Ext" for 248 (DevFilaSystem.cpp get_slot_name). */
export declare function h3cTrayLabel(value: number): string;
/** Studio's warning for an external spool whose hotend is empty (SelectMachine.cpp CheckWarningSlotNotLoaded): it still sends the print. */
export declare function h3cManualFeedNote(value: number): string;
/** Why auto_match_ams doesn't print from that spool. Studio leaves it to a person too (DevMapping.h:80, allow_manual_feed). */
export declare function h3cManualFeedRefusal(value: number): string;
