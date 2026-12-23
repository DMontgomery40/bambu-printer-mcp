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
}
/**
 * Only the fresh on-wire fields are evidence here. The display decoder may fill defaults or
 * omit unknown data. Reject gaps instead, and check only the docks selected by this plate.
 */
export declare function h3cFeeds(raw: Record<string, any>, job: PrinterStateRequirements): Map<number, RackFeed>;
/** A spool may be visible even if its dock cannot be used. Check the same hardware before selection and dispatch. */
export declare function checkedH3cDock(raw: Record<string, any>, trayIndex: number): {
    nozzle: Record<string, any>;
    entries: Record<string, any>[];
    index: number;
    slot_id: number;
};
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
