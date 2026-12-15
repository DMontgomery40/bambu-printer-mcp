/**
 * Bambu Studio's DevFilaSystem (211e4497, DevFilaSystem.cpp:945) assigns
 * AMS-3H trays 28..36. Unit 32 is not an ordinary four-tray AMS and its
 * tray numbers are not hotend IDs. AMS-B and virtual feeds are separate.
 */
const FIRST_TRAY = 28;
export const AMS_3H = 32;
const DOCKS = 9;

export function h3cTrayIndex(unitId: number, slotId: number): number | undefined {
  if (unitId === AMS_3H && Number.isInteger(slotId) && slotId >= 0 && slotId < DOCKS)
    return FIRST_TRAY + slotId;
  return undefined;
}

export function isH3cTray(value: number): boolean {
  return Number.isInteger(value) && value >= FIRST_TRAY && value < FIRST_TRAY + DOCKS;
}

export function h3cRackSlot(value: number): {ams_id: number; slot_id: number} {
  if (!isH3cTray(value))
    throw new Error("H3C requires an AMS-3H tray from 28 to 36.");
  return {ams_id: AMS_3H, slot_id: value - FIRST_TRAY};
}
