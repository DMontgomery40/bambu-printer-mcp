import { AMS_3H, h3cRackSlot } from "../ams-rack.js";
import type { PrinterStateRequirements } from "./printer-state.js";

/**
 * Bambu Studio 211e4497, DeviceCore/DevFilaSystem.cpp (GetTrayId, IsExist, GetTrayIdByAmsSlotId)
 * and DevNozzleSystem.cpp (GetNozzlePosId, ParseV2_0). The direct AMS-3H's slot is a dock
 * address, not a four-tray AMS index, an extruder number or a nozzle's current id.
 */
interface RackFeed {
  index: number;
  diameter: number;
  type: string;
  tray: Record<string, any>;
}

function flag(value: unknown, bit: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && (value & (1 << bit)) !== 0;
}

function hexBits(value: unknown): bigint {
  if (typeof value !== "string" || !/^[0-9a-f]{1,16}$/i.test(value)) throw new Error("H3C AMS bit field is missing or malformed.");
  return BigInt("0x" + value);
}

function byId(entries: unknown, id: number): Record<string, any> {
  const matches = Array.isArray(entries) ? entries.filter(item => item?.id === id || item?.id === String(id)) : [];
  if (matches.length !== 1) throw new Error(`H3C AMS unit or tray ${id} is missing or ambiguous.`);
  return matches[0];
}

/**
 * Only the fresh on-wire fields are evidence here. The display decoder may fill defaults or
 * omit unknown data. Reject gaps instead, and check only the docks selected by this plate.
 */
export function h3cFeeds(raw: Record<string, any>, job: PrinterStateRequirements): Map<number, RackFeed> {
  if (job.useAMS !== true || !Array.isArray(job.amsMapping) || !job.materials?.length || job.requireLoadedFilament) {
    throw new Error("H3C requires a sliced project with explicit AMS-3H filament mappings.");
  }
  if (job.nozzleDiameters.length !== 1 || job.usedNozzleIndices || job.nozzleFlows?.length !== 1) {
    throw new Error("H3C requires a single inspected nozzle diameter and flow for the selected AMS-3H docks.");
  }
  if (raw.mc_print_error_code !== undefined && ![0, "0"].includes(raw.mc_print_error_code)) {
    throw new Error("H3C reports a controller error.");
  }
  if (job.requireIdle !== false && [raw.queue_total, raw.queue_number].some(value => value !== undefined && value !== 0)) {
    throw new Error("H3C print queue is not empty or cannot be verified.");
  }
  const holder = raw.device?.holder;
  // DevNozzleRack::ParseRackInfoV1_0: calibrated, type A, then one calibration bit per dock.
  if (holder?.stat !== 0 || holder.job !== 0 || !flag(holder.info2, 0) || ((holder.info2 >> 1) & 15) !== 1) {
    throw new Error("H3C needs an idle, calibrated type A tool rack.");
  }
  const rack = raw.device?.nozzle;
  // DevNozzleSystem::IsIdle reads the low four bits of state while hotend data is refreshing.
  if (!rack || (rack.state !== undefined && (!Number.isSafeInteger(rack.state) || rack.state < 0 || (rack.state & 15) !== 0))) {
    throw new Error("H3C nozzle status is missing, invalid or refreshing.");
  }
  const ams = byId(raw.ams?.ams, AMS_3H);
  if ((hexBits(ams.info) & 15n) !== 6n || !(hexBits(raw.ams.ams_exist_bits) & (1n << 13n))) {
    throw new Error("H3C AMS-3H is missing or the reported unit type is wrong.");
  }
  const trayBits = hexBits(raw.ams.tray_exist_bits);
  const feeds = new Map<number, RackFeed>();
  const groups = new Map<number, number>();
  for (const position of job.usedFilamentPositions ?? job.materials.map((_, i) => i)) {
    const trayIndex = job.amsMapping[position];
    const group = job.filamentNozzleGroups?.[position];
    if (!Number.isInteger(trayIndex) || job.filamentNozzleIndices?.[position] !== 0 ||
        group === undefined || !Number.isInteger(group) || group < 0 || group > 8) {
      throw new Error(`H3C filament ${position} needs a verified extruder, hotend group and AMS-3H tray.`);
    }
    if (groups.has(group) ? groups.get(group) !== trayIndex : feeds.has(trayIndex)) {
      throw new Error("Each H3C hotend group must map to one distinct AMS-3H tray.");
    }
    groups.set(group, trayIndex);
    if (!feeds.has(trayIndex)) feeds.set(trayIndex, checkedFeed(trayIndex, trayBits, ams, rack, holder));
  }
  return feeds;
}

function checkedFeed(trayIndex: number, trayBits: bigint, ams: Record<string, any>, rack: Record<string, any>,
                     holder: Record<string, any>): RackFeed {
  const { ams_id, slot_id } = h3cRackSlot(trayIndex);
  if (!(trayBits & (1n << BigInt(trayIndex)))) throw new Error(`H3C AMS-3H tray ${trayIndex} is empty.`);
  const tray = byId(ams.tray, slot_id);
  const index = 16 + slot_id;
  const entries: Record<string, any>[] = Array.isArray(rack.info) ? rack.info : [];
  const selected = entries.filter(item => item?.addr_id === slot_id);
  const nozzle = selected[0];
  // A picked nozzle moves to id 0 but retains its dock address. The existence bit follows its id.
  if (selected.length !== 1 || (nozzle.id !== index && nozzle.id !== 0) ||
      entries.filter(item => item?.id === nozzle.id || item?.snow === nozzle.snow).length !== 1 ||
      !flag(rack.exist, nozzle.id) || !flag(rack.hc, slot_id) || !flag(holder.info2, 5 + slot_id)) {
    throw new Error(`H3C nozzle at dock ${slot_id} is missing, ambiguous or uncalibrated.`);
  }
  // stat bits 0–2 must be reliable and normal. Bits 5 and 6–8 indicate filament and engagement.
  const stat = nozzle.stat;
  if (!Number.isInteger(stat) || stat < 0 || stat > 0x1ff || (stat & 7) !== 0 ||
      typeof nozzle.sn !== "string" || !nozzle.sn.trim() || nozzle.sn.trim().toUpperCase() === "N/A") {
    throw new Error(`H3C nozzle ${index} has unreliable, unknown or abnormal hardware information.`);
  }
  if ((stat & 32) === 0 || (stat >> 6) !== 2 || nozzle.snow !== ((ams_id << 8) | slot_id)) {
    throw new Error(`H3C nozzle ${index} must report an engaged filament from AMS-3H tray ${trayIndex}.`);
  }
  if (typeof nozzle.fila_id !== "string" || !nozzle.fila_id.trim() || nozzle.fila_id !== tray.tray_info_idx ||
      typeof tray.tray_type !== "string" || !tray.tray_type.trim()) {
    throw new Error(`H3C nozzle ${index} and tray ${trayIndex} report missing or different filaments.`);
  }
  const diameter = typeof nozzle.diameter === "string" && /^\d+(?:\.\d+)?$/.test(nozzle.diameter)
    ? Number(nozzle.diameter) : nozzle.diameter;
  if (!Number.isFinite(diameter) || diameter <= 0 || typeof nozzle.type !== "string" || !/^H[SAHEXUB](00|01|05)$/.test(nozzle.type)) {
    throw new Error(`H3C nozzle ${index} diameter or hotend type is unknown.`);
  }
  return { index, diameter, type: nozzle.type, tray };
}
