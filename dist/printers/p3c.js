/**
 * Read-only decoding of the P3C's seven-nozzle status report.
 *
 * This is deliberately separate from the H3C tool-rack decoder. P3C reports
 * nozzle entries in device.nozzle.info, but its id values and feed encoding do
 * not use the H3C rack's onRack/nozzleId interpretation.
 */
const SOURCE = "P3C device.nozzle.info report (read-only; not print safety evidence)";
function object(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
}
function integer(value) {
    return typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
}
function bit(value, position) {
    return position >= 0 && position < 32 && (value & (1 << position)) !== 0;
}
function temperature(value) {
    const packed = integer(value);
    if (packed === undefined || packed < 0 || packed > 0xffffffff)
        return undefined;
    return { actual: packed & 0xffff, target: Math.floor(packed / 0x10000) };
}
function amsUnitIds(raw) {
    if (!Array.isArray(raw.ams?.ams))
        return [];
    return raw.ams.ams.flatMap((unit) => {
        if (!object(unit))
            return [];
        const id = typeof unit.id === "string" ? unit.id.trim() : integer(unit.id)?.toString();
        return id && /^\d+$/.test(id) ? [id] : [];
    });
}
function feedingSlot(value) {
    const packed = integer(value);
    if (packed === undefined || packed < 0 || packed > 0xffffffff)
        return undefined;
    const slotId = packed & 0xff;
    const amsId = Math.floor(packed / 0x100);
    if (slotId === 0xff || amsId === 0xff)
        return undefined;
    return { amsId, slotId };
}
/** Decode P3C nozzle telemetry without making any claim about print capability. */
export function decodeP3CNozzles(raw) {
    if (!object(raw) || !object(raw.device?.nozzle) || !Array.isArray(raw.device.nozzle.info))
        return undefined;
    const nozzle = raw.device.nozzle;
    const exist = integer(nozzle.exist);
    const nozzles = nozzle.info.flatMap((entry, index) => {
        if (!object(entry))
            return [];
        const decoded = { index };
        const id = integer(entry.id);
        if (id !== undefined && id >= 0) {
            decoded.id = id;
            if (exist !== undefined && exist >= 0)
                decoded.present = bit(exist, id);
        }
        const addrId = integer(entry.addr_id);
        if (addrId !== undefined && addrId >= 0)
            decoded.addrId = addrId;
        const diameter = typeof entry.diameter === "number" ? entry.diameter : Number(entry.diameter);
        if (Number.isFinite(diameter) && diameter > 0)
            decoded.diameter = diameter;
        const packedTemperature = temperature(entry.temp);
        if (packedTemperature)
            decoded.temperature = packedTemperature;
        const status = integer(entry.stat);
        if (status !== undefined && status >= 0)
            decoded.status = status;
        const feed = feedingSlot(entry.snow);
        if (feed)
            decoded.feedingSlot = feed;
        if (typeof entry.sn === "string" && entry.sn)
            decoded.serial = entry.sn;
        if (typeof entry.fila_id === "string" && entry.fila_id)
            decoded.filamentId = entry.fila_id;
        if (typeof entry.color_m === "string" && entry.color_m)
            decoded.colour = entry.color_m;
        return [decoded];
    });
    if (nozzles.length === 0)
        return undefined;
    const sourceId = integer(nozzle.src_id);
    const targetId = integer(nozzle.tar_id);
    return {
        source: SOURCE,
        nozzleCount: nozzles.length,
        nozzles,
        ...(sourceId !== undefined ? { sourceId } : {}),
        ...(targetId !== undefined ? { targetId } : {}),
        amsUnitIds: amsUnitIds(raw),
    };
}
