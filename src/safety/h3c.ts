import { rackZones, remoteDrying, type RackZone, type RackDryingOptions } from "../ams-3h.js";
import { AMS_3H, h3cRackSlot, isH3cTray, rackBits } from "../ams-rack.js";
import type { PrinterStateRequirements } from "./printer-state.js";
import { readFilamentNozzles } from "../h3c-nozzles.js";
import { PrinterRefusal } from "../refusal.js";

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

function flag(value: unknown, bit: number): boolean {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && (value & (1 << bit)) !== 0;
}

function hexBits(value: unknown): bigint {
  const bits = rackBits(value);
  if (bits === undefined) throw new Error("H3C AMS bit field is missing or malformed.");
  return bits;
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
    throw new Error("H3C requires a single inspected nozzle diameter and flow for the primary extruder.");
  }
  checkRackController(raw, job.requireIdle !== false);
  const holder = raw.device?.holder;
  // DevNozzleRack::ParseRackInfoV1_0: calibrated, type A, then one calibration bit per dock.
  if (!flag(holder.info2, 0) || ((holder.info2 >> 1) & 15) !== 1) {
    throw new Error("H3C needs an idle, calibrated type A tool rack.");
  }
  const rack = raw.device?.nozzle;
  // Studio checks both IsIdle (low nibble) and the number of pending reads (next nibble).
  if (!rack || !Number.isSafeInteger(rack.state) || rack.state < 0 || (rack.state & 0xff) !== 0) {
    throw new Error("H3C nozzle status is missing, invalid or refreshing.");
  }
  if (Array.isArray(rack.info) && rack.info.some((tool: any) =>
    Number.isInteger(tool?.addr_id) && tool.addr_id >= 0 && tool.addr_id < 9 && flag(rack.hc, tool.addr_id) &&
    (!Number.isInteger(tool.id) || tool.id < 0 || tool.id >= 32 || !flag(rack.exist, tool.id)))) {
    throw new Error("H3C nozzle is missing from the tool rack or extruder.");
  }
  const ams = rackUnit(raw);
  const zones = rackZones(ams);
  const trayBits = hexBits(raw.ams.tray_exist_bits);
  const feeds = new Map<number, RackFeed>();
  const tools = job.filamentNozzles && readFilamentNozzles(job.filamentNozzles);
  if (tools && tools.length !== job.materials.length) throw new Error("Incomplete H3C nozzle mapping.");
  const groups = new Map<number, number>();
  for (const position of job.usedFilamentPositions ?? job.materials.map((_, i) => i)) {
    const trayIndex = job.amsMapping[position];
    const group = job.filamentNozzleGroups?.[position];
    if (!isH3cTray(trayIndex) || job.filamentNozzleIndices?.[position] !== 0 ||
        group === undefined || !Number.isInteger(group) || group < 0 || group > 8) {
      throw new Error(`H3C filament ${position} needs a verified extruder, hotend group and AMS-3H tray.`);
    }
    if (groups.has(group) ? groups.get(group) !== trayIndex : feeds.has(trayIndex)) {
      throw new Error("Each H3C hotend group must map to one distinct AMS-3H tray.");
    }
    if (!zoneReady(zones, trayIndex)) throw new Error("Selected AMS-3H tray has a busy or unknown drying zone.");
    groups.set(group, trayIndex);
    const autoFeed = job.requireIdle !== false && job.rackAutoFeedPositions?.includes(position) === true;
    const prior = feeds.get(trayIndex);
    if (tools && prior && (tools[prior.position].diameter !== tools[position].diameter || tools[prior.position].flow !== tools[position].flow))
      throw new Error("An H3C hotend group cannot use different diameters or flows.");
    feeds.set(trayIndex, checkedFeed(trayIndex, trayBits, ams, raw, autoFeed, position));
  }
  return feeds;
}

/**
 * An H3C hotend's `stat` without bit 0, or undefined unless bits 1–2 report a normal state (1 is abnormal, 2 unknown).
 * Bit 0 marks the reported information as unreliable. Bambu Studio 2.9.2.65 (7aff212e) ignores it when it picks, maps or
 * feeds a dock (DevicePageAmsMappingHotendVM.cpp:600–608, DevMapping.cpp:83–105) and only warns before a print, with Send
 * still enabled (SelectMachine.cpp:2330, 6642). The reported size and type are still checked against the job.
 */
export function h3cHotendStat(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0x1ff && (value & 6) === 0 ? value & ~1 : undefined;
}

/** A spool may be visible even if its dock cannot be used. Check the same hardware before selection and dispatch. */
export function checkedH3cDock(raw: Record<string, any>, trayIndex: number) {
  const {nozzle: rack, holder} = raw.device ?? {};
  const { slot_id } = h3cRackSlot(trayIndex);
  const index = 16 + slot_id;
  const entries: Record<string, any>[] = Array.isArray(rack?.info) ? rack.info : [];
  const selected = entries.filter(item => item?.addr_id === slot_id);
  const nozzle = selected[0];
  // A picked nozzle moves to id 0 but retains its dock address. The existence bit follows its id.
  if (selected.length !== 1 || (nozzle.id !== index && nozzle.id !== 0) ||
      entries.filter(item => item?.id === nozzle.id || item?.snow === nozzle.snow).length !== 1 ||
      !flag(rack.exist, nozzle.id) || !flag(rack.hc, slot_id) || !flag(holder?.info2, 5 + slot_id)) {
    throw new PrinterRefusal("printer-not-ready", `H3C nozzle at AMS-3H dock ${slot_id + 1} is missing, ambiguous or uncalibrated.`);
  }
  // Studio 7aff212e gives a TPU285 hotend on this rack the external spool 255 - addr_id instead of its AMS-3H slot
  // (DevNozzleSystem.cpp:1055, snow 0xF800 at dock 8, where it is stock) and matches it only with 2.85 mm filament
  // (FilamentGroup.cpp:43, filaments_blacklist.json). The AMS-3H's 1.75 mm spool can't print there, whatever `stat` says.
  if (/^HT\d\d/i.test(String(nozzle.type))) {
    throw new PrinterRefusal("printer-not-ready", `H3C nozzle at AMS-3H dock ${slot_id + 1} is a TPU285 hotend, which only prints 2.85 mm TPU from an external spool. Use another dock for this spool.`);
  }
  // Bits 5 and 6–8 indicate filament and engagement. A hotend with bit 0 set may not have its serial yet, which Studio
  // never asks for. One reported as reliable must have it.
  const stat = h3cHotendStat(nozzle.stat);
  const serial = typeof nozzle.sn === "string" ? nozzle.sn.trim().toUpperCase() : "";
  if (stat === undefined || (stat === nozzle.stat && (!serial || serial === "N/A"))) {
    throw new PrinterRefusal("printer-not-ready", `H3C nozzle at AMS-3H dock ${slot_id + 1} is unverified. Re-read that hotend in Bambu Studio, then refresh the spools.`);
  }
  return {nozzle, entries, index, slot_id, stat};
}

/**
 * `engaged`: the hotend holds this tray's spool. `empty`: it can load it, if the file does so and the AMS is idle.
 * Studio 2.9.2 DevMapping::QuerySlotFeedBlock permits the motorized AMS-3H to load an empty inlet. On 01.01.03.00 the
 * empty slot byte is FF and the upper byte is 255 - addr_id. A partially loaded tool is neither state.
 * During preview/listing while another dock is actively printing (`allowBusyAms: true`), `ams_status` is non-zero
 * (e.g. 768) because the active dock is printing; idle empty docks with `tray.print_status === 0` remain valid
 * auto-feed docks to display/preview, while actual print dispatch (`checkedFeed`) keeps strict `raw.ams_status === 0`.
 */
function dockFeed(raw: Record<string, any>, trayIndex: number, tray: Record<string, any>,
                  {nozzle, entries, slot_id, stat}: ReturnType<typeof checkedH3cDock>, allowBusyAms = false): "engaged" | "empty" | undefined {
  const source = (AMS_3H << 8) | slot_id;
  if ((stat & 32) !== 0 && (stat >> 6) === 2 && nozzle.snow === source) return "engaged";
  const printing = ["RUNNING", "PREPARE", "PAUSE"].includes(String(raw.gcode_state ?? "").toUpperCase());
  const amsOk = raw.ams_status === 0 || (allowBusyAms && printing);
  if (stat === 0 && amsOk && rackBits(raw.ams?.tray_reading_bits) === 0n && nozzle.base_type === 0 && /^HS(00|01|05)$/.test(nozzle.type) &&
      nozzle.fila_id === "" && nozzle.snow === (((255 - slot_id) << 8) | 255) &&
      !entries.some(item => item?.snow === source) && tray.print_status === 0 && [1.75, "1.75"].includes(tray.tray_diameter) &&
      ((rackBits(raw.ams?.tray_read_done_bits) ?? 0n) & (1n << BigInt(trayIndex))) !== 0n) return "empty";
}

function zoneReady(zones: RackZone[] | undefined, trayIndex: number): boolean {
  const zone = zones?.find(entry => entry.trays.includes(trayIndex));
  return !!zone && idleZone(zone);
}

/** Drying affects only the docks in that zone. */
export function h3cZoneReady(raw: Record<string, any>, trayIndex: number): boolean {
  const units = raw.ams?.ams;
  const unit = Array.isArray(units) && units.find(item => String(item?.id) === String(AMS_3H));
  return !!unit && zoneReady(rackZones(unit), trayIndex);
}

/** The same feed check before a spool is offered. */
export function h3cFeed(raw: Record<string, any>, trayIndex: number, dock: ReturnType<typeof checkedH3cDock>): "engaged" | "empty" | undefined {
  const find = (entries: unknown, id: number) => Array.isArray(entries) ? entries.find(item => String(item?.id) === String(id)) : undefined;
  const tray = find(find(raw.ams?.ams, AMS_3H)?.tray, dock.slot_id) ?? {};
  const feed = dockFeed(raw, trayIndex, tray, dock, true);
  // A spool the printer hasn't described yet has its own reason.
  return feed === "engaged" && tray.tray_info_idx && dock.nozzle.fila_id !== tray.tray_info_idx ? undefined : feed;
}

/** Whether an AMS-3H dock is actively feeding or printing during a live job. */
export function h3cDockPrinting(raw: Record<string, any>, slotId: number): boolean {
  if (!["RUNNING", "PREPARE", "PAUSE"].includes(String(raw.gcode_state ?? "").toUpperCase())) return false;
  const find = (entries: unknown, id: number) => Array.isArray(entries) ? entries.find(item => String(item?.id) === String(id)) : undefined;
  const tray = find(find(raw.ams?.ams, AMS_3H)?.tray, slotId);
  return tray?.print_status === 1 || tray?.print_status === "1";
}

function checkedFeed(trayIndex: number, trayBits: bigint, ams: Record<string, any>, raw: Record<string, any>,
                     autoFeed: boolean, position: number): RackFeed {
  if (!(trayBits & (1n << BigInt(trayIndex)))) throw new Error(`H3C AMS-3H tray ${trayIndex} is empty.`);
  const dock = checkedH3cDock(raw, trayIndex);
  const {nozzle, index} = dock;
  const tray = byId(ams.tray, dock.slot_id);
  const feed = dockFeed(raw, trayIndex, tray, dock);
  const engaged = feed === "engaged";
  if (!engaged && !(autoFeed && feed === "empty")) {
    throw new Error(`H3C nozzle ${index} must be engaged with AMS-3H tray ${trayIndex} or verified ready to load it.`);
  }
  if (typeof tray.tray_info_idx !== "string" || !tray.tray_info_idx.trim() || (engaged && nozzle.fila_id !== tray.tray_info_idx) ||
      typeof tray.tray_type !== "string" || !tray.tray_type.trim()) {
    throw new Error(`H3C nozzle ${index} and tray ${trayIndex} report missing or different filaments.`);
  }
  const diameter = typeof nozzle.diameter === "string" && /^\d+(?:\.\d+)?$/.test(nozzle.diameter)
    ? Number(nozzle.diameter) : nozzle.diameter;
  if (!Number.isFinite(diameter) || diameter <= 0 || typeof nozzle.type !== "string" || !/^H[SAHEXUB](00|01|05)$/.test(nozzle.type)) {
    throw new Error(`H3C nozzle ${index} diameter or hotend type is unknown.`);
  }
  return { position, index, diameter, type: nozzle.type, tray };
}

/** The same live unit and presence bits gate printing, slot edits and drying. */
export function rackUnit(raw: Record<string, any>): Record<string, any> {
  const ams = byId(raw.ams?.ams, AMS_3H);
  if ((hexBits(ams.info) & 15n) !== 6n || !(hexBits(raw.ams.ams_exist_bits) & (1n << 13n))) {
    throw new Error("H3C AMS-3H is missing or the reported unit type is wrong.");
  }
  return ams;
}

function checkRackController(raw: Record<string, any>, checkQueue: boolean): void {
  if (raw.mc_print_error_code !== undefined && ![0, "0"].includes(raw.mc_print_error_code))
    throw new Error("H3C reports a controller error.");
  if (checkQueue && [raw.queue_total, raw.queue_number].some(value => value !== undefined && value !== 0))
    throw new Error("H3C print queue is not empty or cannot be verified.");
  if (raw.device?.holder?.stat !== 0 || raw.device.holder.job !== 0)
    throw new Error("H3C rack is busy or its state is unknown.");
}

function requireIdleRack(raw: Record<string, any>): void {
  checkRackController(raw, true);
  if (hexBits(raw.ams?.tray_reading_bits) !== 0n)
    throw new Error("H3C rack is busy or its state is unknown.");
}

export function idleZone(zone: RackZone): boolean {
  return zone.dryingState === "off" && zone.dryingPhase === "off" && zone.remainingMinutes === 0;
}

export function checkRackSlot(raw: Record<string, any>, slotId: number): void {
  requireIdleRack(raw);
  const ams = rackUnit(raw);
  const zone = rackZones(ams)?.find(z => z.slots.includes(slotId));
  if (!zone || !idleZone(zone) || byId(ams.tray, slotId).print_status !== 0)
    throw new Error("AMS-3H slot is missing, in use or its drying zone is not idle.");
}

// Studio 2.9.2 BBL filament profiles: AMS-3H drying ceiling and softening
// temperature (AMSDryControl.cpp:1305). A tray may require a lower ceiling.
const DRYING = new Map([
  ["PLA", {maximum: 55, cooling: 65}], ["PETG", {maximum: 65, cooling: 75}],
  ["ABS", {maximum: 80, cooling: 95}], ["ASA", {maximum: 80, cooling: 95}],
  ["TPU", {maximum: 65, cooling: 70}], ["PC", {maximum: 80, cooling: 90}],
  ["PA6-CF", {maximum: 85, cooling: 150}],
]);

/** Read both bays, including an occupied neighbour of the requested filament. */
export function checkedDryingStart(raw: Record<string, any>, options: RackDryingOptions) {
  const {zoneId, temperature, durationHours} = options;
  if (zoneId === undefined || !Number.isSafeInteger(zoneId) || zoneId < 0 ||
      temperature === undefined || !Number.isInteger(temperature) || temperature < 45 || temperature > 85 ||
      durationHours === undefined || !Number.isInteger(durationHours) || durationHours < 1 || durationHours > 72)
    throw new Error("AMS-3H start requires zone_id, temperature (45–85 °C) and duration_hours (1–72), all integers.");
  requireIdleRack(raw);
  const ams = rackUnit(raw);
  const zones = rackZones(ams);
  const dryable = zones?.filter(zone => zone.supportsDrying);
  if (!remoteDrying(raw) || !zones || dryable?.length !== 1 || dryable[0].id !== zoneId ||
      zones.flatMap(zone => zone.slots).length !== 9)
    throw new Error("No matching AMS-3H drying zone with verified remote drying support.");
  const zone = dryable[0];
  if (!idleZone(zone) || zone.blockedReasons?.length !== 0 || zone.temperature === undefined || zone.temperature > 85)
    throw new Error("AMS-3H drying zone is busy, blocked or missing a reliable idle report.");
  const bits = hexBits(raw.ams.tray_exist_bits);
  let filament: string | undefined, cooling: number | undefined;
  for (const [i, slot] of zone.slots.entries()) {
    const tray = byId(ams.tray, slot);
    if (tray.print_status !== 0) throw new Error("An AMS-3H drying slot is in use or unverified.");
    if (!(bits & (1n << BigInt(zone.trays[i])))) {
      if (tray.tray_type || tray.tray_info_idx) throw new Error("Contradictory AMS-3H tray presence.");
      continue;
    }
    const material = tray.tray_type;
    const limits = DRYING.get(material);
    const rated = typeof tray.drying_temp === "string" && /^[0-9]{2}$/.test(tray.drying_temp)
      ? Number(tray.drying_temp) : tray.drying_temp;
    if (!limits || typeof tray.tray_info_idx !== "string" || !tray.tray_info_idx.trim() ||
        (filament && material !== filament) || !Number.isInteger(rated) || rated > 85 ||
        temperature > Math.min(limits.maximum, rated))
      throw new Error("Unknown or mixed drying materials, or temperature exceeds an occupied tray's limit.");
    filament = material;
    cooling = limits.cooling;
  }
  if (!filament || !cooling) throw new Error("The AMS-3H drying zone is empty.");
  return {zoneId, temperature, durationHours, filament, cooling};
}
