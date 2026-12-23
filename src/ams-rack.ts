/**
 * Bambu Studio's DevFilaSystem (211e4497, DevFilaSystem.cpp:945) assigns
 * AMS-3H trays 28..36. Unit 32 is not an ordinary four-tray AMS and its
 * tray numbers are not hotend IDs. AMS-B and virtual feeds are separate.
 */
const FIRST_TRAY = 28;
export const AMS_3H = 32;
export const AMS_3H_DOCKS = 9;

/** The high AMS-3H slots are above bit 31. Number bitwise operators truncate them. */
export function rackBits(value: unknown): bigint | undefined {
  return typeof value === "string" && /^[0-9a-f]{1,16}$/i.test(value) ? BigInt("0x" + value) : undefined;
}

export function h3cTrayIndex(unitId: number, slotId: number): number | undefined {
  if (unitId === AMS_3H && Number.isInteger(slotId) && slotId >= 0 && slotId < AMS_3H_DOCKS)
    return FIRST_TRAY + slotId;
  return undefined;
}

export function isH3cTray(value: number): boolean {
  return Number.isInteger(value) && value >= FIRST_TRAY && value < FIRST_TRAY + AMS_3H_DOCKS;
}

export function h3cRackSlot(value: number): {ams_id: number; slot_id: number} {
  if (!isH3cTray(value))
    throw new Error("H3C requires an AMS-3H tray from 28 to 36.");
  return {ams_id: AMS_3H, slot_id: value - FIRST_TRAY};
}
