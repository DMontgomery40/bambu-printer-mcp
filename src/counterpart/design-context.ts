import { isH3cExternal } from "../ams-rack.js";
import { decodeToolRack } from "../printers/tool-rack.js";
import { h3cHotendStat } from "../safety/h3c.js";
import { isDualNozzleModel, MACHINE_LIMITS, normalizeModel } from "../safety/limits.js";
import { nozzleTypeAndFlow, reportedNozzles, SERIAL_MODELS } from "../safety/printer-state.js";
import { feedFromBambuReport } from "../slicer/filament-feed.js";
import { filamentOpacity, normalizeFilamentColour } from "../slicer/filament-presets.js";
import { COUNTERPART_CONTRACT } from "./schemas.js";

/** A design hint, never evidence for printing. No serials, addresses,
 * credentials, filesystem paths, raw reports or job details go to the worker. */
interface Tray {
  slot: number | null; ams_id: number | null; loaded: boolean; tray_type: string | null;
  label: string | null; tray_color: string | null; spool_name: string | null;
  tray_info_idx?: string | null; spoolTag?: string; profileSource?: "rfid"; nameSource?: "rfid" | "manual";
}
interface Tool {
  id: number; diameterMm: number; type?: string; flow?: string;
  dock?: number; slot?: number;
}
const bounded = (s: string | null | undefined) => s?.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").trim().slice(0, 80) || undefined;

export function reportedTools(raw: Record<string, any>, model: string): Tool[] {
  const tools: Tool[] = [];
  if (model !== "h3c") {
    try {
      for (const {index, diameter, type, flow} of reportedNozzles(raw, model)) {
        if (diameter > 0 && diameter <= 2 && index < 16)
          tools.push({id:index, diameterMm:diameter, ...(type ? {type} : {}), ...(flow && /^[a-z0-9]{1,24}$/.test(flow) ? {flow} : {})});
      }
    } catch { /* unreliable telemetry is unknown, never a guessed 0.4 mm */ }
  }
  if (model === "h3c" || model === "h2c") {
    // A picked H3C tool can have id 0. Its dock address remains stable.
    const rack = decodeToolRack(raw)?.nozzles ?? [];
    for (const nozzle of rack) {
      const {id, addrId, diameter, dockTray} = nozzle;
      if (nozzle.present !== true || !diameter || diameter > 2 || id >= 32 ||
          rack.filter(n => n.id === id).length !== 1 || tools.some(t => t.id === id)) continue;
      const entry = raw.device.nozzle.info.find((n:any) => n?.id === id);
      const stat = h3cHotendStat(entry?.stat);
      // Bit 0 is information only on the H3C's rack.
      if (stat === undefined || (model !== "h3c" && stat !== entry.stat)) continue;
      if (model === "h3c" && (addrId === undefined || addrId > 8 || (id !== 0 && id !== 16 + addrId)
          || rack.some(n => n !== nozzle && n.addrId === addrId))) continue;
      tools.push({id, diameterMm:diameter, ...nozzleTypeAndFlow(nozzle.type),
        ...(model === "h3c" && addrId !== undefined ? {dock:addrId + 1} : {}),
        ...(model === "h3c" && dockTray !== undefined ? {slot:dockTray} : {})});
    }
  }
  return tools.sort((a,b) => (a.dock ?? a.id) - (b.dock ?? b.id));
}

export function designContext(model: string | undefined, observation?: {
  raw: Record<string,any>; receivedAt:number; trays:Tray[];
}, rackSlicing = false) {
  const key = normalizeModel(model);
  const limits = key && MACHINE_LIMITS[key];
  const name = key && Object.values(SERIAL_MODELS).find(s => normalizeModel(s) === key);
  const base = {
    contract: COUNTERPART_CONTRACT,
    ...(name ? {model:name} : {}),
    ...(limits ? {volumeMm:limits.volume, maxC:{nozzle:limits.nozzle, bed:limits.bed, chamber:limits.chamber},
      // This describes the current slicer route, not a hardware limitation.
      slicing:{mixedNozzleDiameters:key === "h3c" && rackSlicing, ...(key === "h3c" ? {sameFlowRequired:!rackSlicing, mixedAmsAndExternal:true} : {})}} : {}),
  };
  if (!key || !limits || !observation) return {...base, inventory:"unknown" as const};
  const {raw, receivedAt, trays} = observation;
  const feed = feedFromBambuReport(raw, true, isDualNozzleModel(key));
  const tools = reportedTools(raw, key);
  const loaded = trays.flatMap(t => {
    if (t.slot === null || !t.loaded) return [];
    const slot = t.ams_id !== null && t.ams_id >= 128 ? t.ams_id : t.slot;
    const material = bounded(t.tray_type), name = bounded(t.spool_name), label = bounded(t.label);
    const colour = normalizeFilamentColour(t.tray_color) ?? undefined;
    const opacity = filamentOpacity(t.tray_color, name ?? material);
    const filamentId = t.tray_info_idx?.trim();
    return [{slot, feed:slot >= 254 || (key === "h3c" && isH3cExternal(slot)) ? "external" : "ams", ...(label ? {label} : {}),
      // tray_info_idx is the Studio product/profile code. Slot numbers describe the actual feeds.
      ...(filamentId && /^[A-Za-z0-9_-]{1,32}$/.test(filamentId) ? {filamentId} : {}),
      ...(t.nameSource ? {nameSource:t.nameSource} : {}),
      ...(t.profileSource ? {profileSource:t.profileSource} : {}),
      ...(t.spoolTag ? {spoolTag:t.spoolTag} : {}),
      ...(material ? {material} : {}), ...(name && name !== material ? {name} : {}), ...(colour ? {colour} : {}),
      ...(opacity !== "opaque" ? {opacity} : {})}];
  }).slice(0,64);
  // On H3C, each TPU285 hotend has its own external dock spool (247-255) that can combine with AMS-3H trays
  // (28-36) on one multi-material project, matching Bambu Studio's H3C profile.
  const h3cExternalSlots = key === "h3c" ? new Set([
    ...tools.flatMap(t => t.slot !== undefined && isH3cExternal(t.slot) ? [t.slot] : []),
    ...loaded.flatMap(s => s.feed === "external" ? [s.slot] : []),
  ]) : undefined;
  const externalHolders = key === "h3c"
    ? (h3cExternalSlots!.size > 0 || tools.length > 0 ? h3cExternalSlots!.size : undefined)
    : feed.external;
  return {...base, observedAt:new Date(receivedAt).toISOString(), inventory:feed.known ? "reported" : "partial",
    ...(feed.known ? {amsSlots:feed.ams_slots} : {}), ...(externalHolders !== undefined ? {externalHolders} : {}),
    ...(tools.length ? {tools} : {}), loaded};
}

const text = {type:"string"}, integer = {type:"integer", minimum:0};
export const DESIGN_CONTEXT_OUTPUT_SCHEMA = {
  type:"object",
  properties:{
    contract:{type:"string", const:COUNTERPART_CONTRACT}, model:text, inventory:{type:"string", enum:["unknown","partial","reported"]}, observedAt:text,
    volumeMm:{type:"array", items:{type:"number"}, minItems:3, maxItems:3},
    maxC:{type:"object", properties:{nozzle:integer, bed:integer, chamber:integer}},
    slicing:{type:"object", properties:{mixedNozzleDiameters:{type:"boolean"}, sameFlowRequired:{type:"boolean"}, mixedAmsAndExternal:{type:"boolean"}}},
    amsSlots:integer, externalHolders:integer,
    tools:{type:"array", items:{type:"object", properties:{id:integer, diameterMm:{type:"number"}, type:text, flow:text, dock:integer, slot:integer},
      required:["id","diameterMm"]}},
    loaded:{type:"array", items:{type:"object", properties:{slot:integer, feed:text, label:text, material:text, name:text, colour:text, filamentId:text, nameSource:text, profileSource:text, spoolTag:text,
      opacity:{type:"string", enum:["opaque","translucent","clear"]}},
      required:["slot","feed"]}},
  },
  required:["contract","inventory"],
} as const;
