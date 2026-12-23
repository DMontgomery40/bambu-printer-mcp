export const EXPECTED_SPOOLS_INPUT = {
    type: "array", maxItems: 64,
    description: "The spools chosen for this print, each with the slot, colour, material and filamentId that counterpart_propose_filaments returned for it. index is the 1-based project filament. The print stops before it is sent if a filament this plate prints is mapped to another slot, or its spool no longer matches. Entries for filaments this plate doesn't print are ignored. Not checked with bambu_connect, where the spools are chosen in Bambu Connect.",
    items: {
        type: "object", additionalProperties: false, required: ["index", "slot", "colour", "material", "filamentId"],
        properties: {
            index: { type: "integer", minimum: 1, maximum: 64 }, slot: { type: "integer", minimum: 0, maximum: 4095 },
            colour: { type: "string", pattern: "^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$" }, material: { type: "string", minLength: 1, maxLength: 128 },
            filamentId: { type: "string", maxLength: 128, description: "Empty when the printer reported none." },
        },
    },
};
/** The MCP transport doesn't enforce the schema, and a dropped entry would silently lose its check. */
export function readExpectedSpools(value) {
    if (value === undefined)
        return undefined;
    const within = (number, min, max) => Number.isSafeInteger(number) && number >= min && number <= max;
    if (!Array.isArray(value) || value.length > 64 || new Set(value.map(spool => spool?.index)).size !== value.length || !value.every(spool => spool && within(spool.index, 1, 64) && within(spool.slot, 0, 4095) && typeof spool.colour === "string" && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(spool.colour)
        && typeof spool.material === "string" && spool.material.trim() && spool.material.length <= 128
        && typeof spool.filamentId === "string" && spool.filamentId.length <= 128))
        throw new Error("Invalid expected_spools. Send one entry per filament with its 1-based index, slot, colour, material and filamentId.");
    return value.map(({ index, slot, colour, material, filamentId }) => ({ index, slot, colour, material, filamentId }));
}
const rgb = (value) => typeof value === "string" ? /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(value.trim())?.[1].toUpperCase() : undefined;
const text = (value) => typeof value === "string" ? value.trim() : "";
/** `position` is the 0-based project filament, `tray` the live entry for the slot it is mapped to. */
export function checkExpectedSpool(expected, position, slot, tray) {
    const spool = expected?.find(({ index }) => index === position + 1);
    if (!spool)
        return;
    if (spool.slot !== slot)
        throw new Error(`expected_spools has filament ${spool.index} in slot ${spool.slot}, but this print takes it from slot ${slot}. Choose the spools again.`);
    if (rgb(tray?.tray_color) !== rgb(spool.colour) || text(tray?.tray_type).toUpperCase() !== text(spool.material).toUpperCase()
        || text(tray?.tray_info_idx) !== text(spool.filamentId))
        throw new Error(`The spool chosen for filament ${spool.index} changed or could not be verified. Check the loaded spools and choose again.`);
}
