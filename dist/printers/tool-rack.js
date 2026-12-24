import { rackZones, remoteDrying } from "../ams-3h.js";
import { AMS_3H, h3cExternalTray, h3cTrayIndex, rackBits } from "../ams-rack.js";
/**
 * Read-only decoding of a tool-rack printer's report, as Bambu Studio reads it, for get_printer_status.
 *
 * Source: Bambu Studio v02.09.01.70 (commit 56a57d00a591360cf41bf21383915ee5bf357be5) and v02.09.02.62,
 * src/slic3r/GUI/DeviceCore: DevNozzleRack.h/.cpp (ParseRackInfoV1_0), DevNozzleSystem.cpp (ParseV2_0),
 * DevFilaSystem.cpp (ParseAmsInfo), DevDefs.h (DevAmsType) and DevUtil.cpp (get_flag_bits).
 * Compared with live H3C (nine docks, AMS-3H) and P3C (seven docks, B-type rack, AMS-B) reports.
 *
 * This only names what the report says. It is never safety evidence: nothing here selects a nozzle, a filament or a
 * spool, and a rack position, a nozzle id, a logical filament and a profile variant stay separate values.
 */
/** DevNozzleRack::RackStatus. A value outside -1..12 is unknown, as Studio resets it. */
const RACK_STATUS = ["idle", "hotend-centre", "toolhead-centre", "calibrate-hotend-rack", "wait-hotend-heating", "cut-material",
    "unlock-hotend", "lift-hotend-rack", "place-hotend", "pick-hotend", "lock-hotend", "move", "hotend-info-refresh"];
/** DevNozzleRack::RackType from info2 bits 1-4: A and B are the ZMULTI_A (AMS-3H) and ZMULTI_B racks. */
const RACK_TYPE = { 0: "AB", 1: "A", 2: "B", 3: "C" };
/** DevNozzleRack::RackABPos, reported only by a rack that is not directly connected (type AB). */
const RACK_AB_POSITION = { 0: "unknown", 1: "a-top", 2: "b-top", 3: "centre" };
/** DevDefs.h DevAmsType for the rack AMS units (devAmsTypeUtil::IsRackAms); Studio names ZMULTI_A "AMS-3H". */
const RACK_AMS_TYPE = { 6: "AMS-3H", 7: "AMS-B" };
const SOURCE = "Bambu Studio 02.09.01.70 field layout (DevNozzleRack, DevNozzleSystem, DevFilaSystem); status fields compared with a live H3C report";
const P3C_SOURCE = "Bambu Studio 02.09.01.70 / 02.09.02.62 P3C field layout (DevNozzleRack, DevNozzleSystem V2, DevFilaSystem); status fields compared with a live P3C report";
const RACK_MODEL_CONFIG = {
    h3c: { source: SOURCE, ams3h: true },
    p3c: { source: P3C_SOURCE, ams3h: false },
};
/** An integer field, as Studio's `.get<int>()` reads it: a JSON integer only, never a numeric string. */
function int(value) {
    return typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
}
/** DevUtil::get_flag_bits on an integer: (value >> start) & mask. */
function bits(value, start, count = 1) {
    return Number((BigInt(value) >> BigInt(start)) & ((1n << BigInt(count)) - 1n));
}
function object(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
/** The holder as Studio reads it, and whether its rack is directly connected (raw type above AB). */
function decodeHolder(holder) {
    const stat = int(holder.stat);
    const info2 = int(holder.info2);
    const legacyCalibration = int(holder.info);
    let type = "unknown";
    let calibrated = legacyCalibration === 1 ? true : legacyCalibration === 0 ? false : "unknown";
    // Studio's raw rack type: -1 none, 0 AB (also implied by a legacy `info`), above 0 directly connected.
    let rackType = Object.prototype.hasOwnProperty.call(holder, "info") ? 0 : -1;
    if (rackType === 0)
        type = "AB";
    if (info2 !== undefined && info2 >= 0) {
        calibrated = bits(info2, 0) === 1;
        rackType = bits(info2, 1, 4);
        type = RACK_TYPE[rackType] ?? "unknown";
    }
    const position = int(holder.pos);
    return { directlyConnected: rackType > 0, info2: info2 !== undefined && info2 >= 0 ? info2 : undefined, holder: {
            status: stat !== undefined && stat >= 0 && stat < RACK_STATUS.length ? RACK_STATUS[stat] : "unknown",
            job: int(holder.job) ?? 0,
            steps: Array.isArray(holder.step) ? holder.step.filter((step) => Number.isSafeInteger(step)) : [],
            type, calibrated,
            // DevNozzleRack reads pos only when the rack is not directly connected (type AB or none).
            ...(rackType <= 0 && position !== undefined ? { position: RACK_AB_POSITION[position] ?? "unknown" } : {}),
        } };
}
function decodeNozzle(entry, nozzle, rack) {
    const id = int(entry.id);
    if (id === undefined || id < 0)
        return undefined;
    const decoded = { id, nozzleId: bits(id, 0, 4), onRack: bits(id, 4, 4) === 1 };
    const addrId = int(entry.addr_id);
    if (addrId !== undefined && addrId >= 0) {
        decoded.addrId = addrId;
        if (rack.info2 !== undefined && 5 + addrId < 32)
            decoded.dockCalibrated = bits(rack.info2, 5 + addrId) === 1;
    }
    const exist = int(nozzle.exist);
    if (exist !== undefined && exist >= 0 && id < 32)
        decoded.present = bits(exist, id) === 1;
    const diameter = typeof entry.diameter === "number" ? entry.diameter : typeof entry.diameter === "string" ? Number(entry.diameter) : undefined;
    if (diameter !== undefined && Number.isFinite(diameter) && diameter > 0)
        decoded.diameter = diameter;
    if (typeof entry.type === "string" && entry.type)
        decoded.type = entry.type;
    const temp = int(entry.temp);
    if (temp !== undefined && temp >= 0)
        decoded.temperature = { actual: bits(temp, 0, 16), target: bits(temp, 16, 16) };
    const stat = int(entry.stat);
    if (rack.direct && stat !== undefined && stat >= 0)
        decoded.filamentLoaded = bits(stat, 5) === 1 || bits(stat, 6, 3) !== 0;
    const snow = int(entry.snow);
    if (snow !== undefined && snow >= 0 && bits(snow, 0, 8) !== 0xff)
        decoded.feedingSlot = { amsId: bits(snow, 8, 8), slotId: bits(snow, 0, 8) };
    if (Array.isArray(entry.bind_ams))
        decoded.boundAms = entry.bind_ams.filter((value) => Number.isSafeInteger(value) && rack.amsIds.has(value));
    // DevNozzleSystem.h and ParseV2_0: p_t is seconds, c_t counts changes.
    if (Number.isSafeInteger(entry.p_t) && entry.p_t >= 0)
        decoded.printSeconds = entry.p_t;
    if (Number.isSafeInteger(entry.c_t) && entry.c_t >= 0)
        decoded.switchCount = entry.c_t;
    if (Number.isFinite(entry.wear) && entry.wear >= 0)
        decoded.wear = entry.wear;
    if (typeof entry.sn === "string" && entry.sn)
        decoded.serial = entry.sn;
    if (typeof entry.fila_id === "string" && entry.fila_id)
        decoded.filamentId = entry.fila_id;
    if (typeof entry.color_m === "string" && entry.color_m)
        decoded.colour = entry.color_m;
    return decoded;
}
function amsUnits(raw) {
    return Array.isArray(raw.ams?.ams) ? raw.ams.ams.filter(object) : [];
}
/** An AMS unit's id, which Studio requires and parses as an integer. */
function amsId(unit) {
    const id = typeof unit.id === "string" && /^\d+$/.test(unit.id.trim()) ? Number(unit.id) : int(unit.id);
    return id !== undefined && Number.isSafeInteger(id) && id >= 0 ? id : undefined;
}
/** AMS units whose `info` (a hex string) names a rack AMS type in bits 0-3, with the trays they report. */
function rackAmsUnits(raw, includeAms3hZones) {
    return amsUnits(raw).flatMap(unit => {
        const id = amsId(unit);
        if (id === undefined || typeof unit.info !== "string" || !/^[0-9a-f]{1,13}$/i.test(unit.info.trim()))
            return [];
        const type = RACK_AMS_TYPE[bits(Number.parseInt(unit.info.trim(), 16), 0, 4)];
        if (!type)
            return [];
        const zones = includeAms3hZones && id === AMS_3H && type === "AMS-3H" ? rackZones(unit) : undefined;
        return [{ id: String(id), type, trays: Array.isArray(unit.tray) ? unit.tray.length : 0,
                ...(zones ? { zones, remoteDrying: remoteDrying(raw) && zones.some(zone => zone.supportsDrying) } : {}),
            }];
    });
}
/** The tool rack, nozzles and rack AMS units a report describes, or undefined when it describes none of them. */
export function decodeToolRack(raw, model = "h3c") {
    if (!object(raw))
        return undefined;
    const config = RACK_MODEL_CONFIG[model];
    const decoded = object(raw.device?.holder) ? decodeHolder(raw.device.holder) : undefined;
    const holder = decoded?.holder;
    const rack = { direct: decoded?.directlyConnected === true, info2: decoded?.info2,
        amsIds: new Set(amsUnits(raw).flatMap(unit => { const id = amsId(unit); return id === undefined ? [] : [id]; })) };
    const nozzle = object(raw.device?.nozzle) ? raw.device.nozzle : undefined;
    const nozzles = Array.isArray(nozzle?.info)
        ? nozzle.info.flatMap((entry) => {
            const decodedNozzle = object(entry) ? decodeNozzle(entry, nozzle, rack) : undefined;
            return decodedNozzle ? [decodedNozzle] : [];
        })
        : [];
    const rackAms = rackAmsUnits(raw, config.ams3h);
    if (config.ams3h) {
        const ams3h = rackAms.some(unit => unit.id === String(AMS_3H) && unit.zones);
        const presentBits = raw.ams?.tray_exist_bits !== undefined ? rackBits(raw.ams.tray_exist_bits) ?? 0n : undefined;
        const virtual = Array.isArray(raw.vir_slot) ? raw.vir_slot : [];
        const hasConfiguredExternal = (slot) => {
            const matches = virtual.filter(item => String(item?.id) === String(slot));
            return matches.length === 1 && [matches[0]?.tray_type, matches[0]?.tray_info_idx].some(v => typeof v === "string" && v.trim() !== "");
        };
        for (const nozzle of nozzles) {
            if (nozzle.addrId === undefined)
                continue;
            const ext = h3cExternalTray(nozzle.addrId);
            const rackSlot = h3cTrayIndex(AMS_3H, nozzle.addrId);
            const externalFeeding = ext !== undefined && nozzle.feedingSlot?.amsId === ext && nozzle.feedingSlot.slotId === 0;
            const amsOccupied = rackSlot !== undefined && presentBits !== undefined && (presentBits & (1n << BigInt(rackSlot))) !== 0n;
            // Studio skips the AMS-3H slot for a TPU285 hotend on this rack (7aff212e, DevNozzleSystem.cpp:1055).
            // Any 1.75 mm dock can also feed its external spool (255 - addrId) when engaged with it or bypassing an empty AMS-3H bay.
            if (rack.direct && ext !== undefined && (/^HT\d\d/i.test(nozzle.type ?? "") || externalFeeding
                || (!amsOccupied && nozzle.feedingSlot?.amsId !== AMS_3H && hasConfiguredExternal(ext)))) {
                nozzle.dockTray = ext;
            }
            else if (ams3h) {
                nozzle.dockTray = rackSlot;
            }
        }
    }
    if (!holder && nozzles.length === 0 && rackAms.length === 0)
        return undefined;
    const sourceId = int(nozzle?.src_id);
    const targetId = int(nozzle?.tar_id);
    return {
        source: config.source,
        ...(holder ? { holder } : {}),
        nozzles,
        rackAms,
        ...(sourceId !== undefined && sourceId >= 0 ? { sourceId } : {}),
        ...(targetId !== undefined && targetId >= 0 ? { targetId } : {}),
    };
}
