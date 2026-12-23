export const UNAVAILABLE_SPOOLS_OUTPUT = {
    type: "array",
    description: "Loaded spools this request can't use, each with a reason to show. For display only: none can be chosen. name, colour, material and filamentId are there only when the printer reported them. Omitted when every loaded spool is in trays.",
    items: { type: "object", properties: {
            slot: { type: "integer" }, label: { type: "string" }, name: { type: "string" }, colour: { type: "string" },
            opacity: { type: "string", enum: ["opaque", "translucent", "clear"] },
            material: { type: "string" },
            filamentId: { type: "string" }, feed: { type: "string" }, reason: { type: "string", minLength: 1 },
        }, required: ["slot", "label", "feed", "reason"] },
};
function unavailableSpool(spool, reason) {
    const { slot, label, name, colour, opacity, material, filamentId, feed } = spool;
    return { slot, label, ...(name ? { name } : {}), ...(colour ? { colour } : {}), ...(opacity ? { opacity } : {}), ...(material ? { material } : {}),
        ...(filamentId ? { filamentId } : {}), feed, reason };
}
function missingDetails({ material, colour, filamentId }) {
    const missing = [!material && "material", !colour && "colour", !filamentId && "filament ID"].filter(Boolean);
    const list = missing.length > 1 ? `${missing.slice(0, -1).join(", ")} or ${missing.at(-1)}` : missing[0];
    return `The printer reports a spool here but not its ${list}. Let it finish reading the spool or set the filament in Bambu Studio, then refresh the spools.`;
}
/** Every loaded spool lands in exactly one list. `canSlice` is always true for a pre-sliced file, which needs no local profile. */
export function splitSpools(loaded, canSlice, incomplete = []) {
    const trays = [], unavailable = [];
    for (const spool of loaded) {
        const reason = spool.nozzleIssue
            || (canSlice(spool) ? undefined : `No slicing profile for ${spool.name} matches this printer and nozzle. Choose another spool or install its profile.`);
        if (reason)
            unavailable.push(unavailableSpool(spool, reason));
        else
            trays.push(spool);
    }
    for (const spool of incomplete)
        unavailable.push(unavailableSpool(spool, [spool.nozzleIssue, missingDetails(spool)].filter(Boolean).join(" ")));
    return { trays, unavailable };
}
