const key = (value = "") => value.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Without a sliced nozzle there is nothing to match. An unverified tool never fits one. */
export function dockFits(tool, nozzle) {
    return !nozzle || (!!tool?.flow && Math.abs(tool.diameterMm - nozzle.diameter) <= 0.0001 && tool.flow === key(nozzle.flow)
        && (nozzle.type === undefined || tool.type === key(nozzle.type)) && (!tool.empty || !!nozzle.autoFeed));
}
/** Why a dock with the right tool still can't print this part: its hotend is empty and the file doesn't load it. */
export function unloadedDock(label, tool, nozzle) {
    return tool?.empty && !dockFits(tool, nozzle) && dockFits({ ...tool, empty: false }, nozzle)
        ? `The hotend at ${label} is empty, and this sliced file doesn’t load it. Load its spool on the printer, then try again.` : undefined;
}
/** Which of two equal docks to use. A loaded hotend needs nothing from the AMS, so it goes first, unless a part the file doesn't load may need it. */
export function dockOrder(nozzles) {
    const first = nozzles.every(nozzle => nozzle?.autoFeed) ? 1 : -1;
    return (a, b) => first * (Number(!!a?.empty) - Number(!!b?.empty));
}
export function nozzleWords(diameter, flow, type) {
    const words = { highflow: "high flow", tpuhighflow: "TPU high flow", e3dhighflow: "E3D high flow",
        stainlesssteel: "stainless steel", hardenedsteel: "hardened steel", tungstencarbide: "tungsten carbide" };
    return [`${diameter} mm`, ...[flow, type].flatMap(value => value ? words[key(value)] ?? key(value) : [])].join(" ");
}
export const FILAMENT_NOZZLE_SCHEMA = {
    type: "object", additionalProperties: false, required: ["diameter", "flow"],
    properties: {
        diameter: { type: "number", enum: [0.2, 0.4, 0.6, 0.8], description: "Nozzle diameter in mm." },
        flow: { type: "string", enum: ["standard", "high_flow"], description: "Installed hotend flow variant." },
    },
};
export function supportedNozzle(diameter, flow) {
    if (typeof diameter !== "number" || ![0.2, 0.4, 0.6, 0.8].includes(diameter))
        return;
    if (flow !== "standard" && flow !== "high_flow")
        return;
    if (diameter === 0.2 && flow !== "standard")
        return;
    return { diameter, flow };
}
export function readFilamentNozzles(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 9)
        throw new Error("H3C needs one nozzle per project filament, up to nine.");
    return Array.from(value, (entry, i) => {
        const nozzle = entry && typeof entry === "object" && !Array.isArray(entry) &&
            Object.keys(entry).every(key => key === "diameter" || key === "flow") &&
            supportedNozzle(entry.diameter, entry.flow);
        if (!nozzle)
            throw new Error(`Unsupported H3C nozzle diameter or flow at filament ${i + 1}. Use Standard for 0.2 mm.`);
        return nozzle;
    });
}
export function studioFlow(nozzle) {
    return nozzle.flow === "standard" ? "Standard" : "High Flow";
}
/** The dense nozzle indices are logical groups. The physical AMS-3H
 * tray numbers only enter the job at print time. Studio parses strings
 * with semicolons but parses the enum and numeric vectors with commas. */
export function h3cNozzleArgs(nozzles) {
    const diameters = nozzles.map(n => n.diameter);
    const mixed = new Set(diameters).size > 1;
    return [
        ...(mixed ? ["--multi-nozzle-diameter-mode", "--filament-diameter-map", diameters.join(";")] : []),
        "--nozzle-volume-type", studioFlow(nozzles[0]),
        "--filament-map-mode", "Nozzle Manual",
        "--filament-map", nozzles.map(() => 1).join(","),
        "--filament-volume-map", nozzles.map(n => n.flow === "standard" ? 0 : 1).join(","),
        "--filament-nozzle-map", nozzles.map((_, i) => i).join(","),
        "--extruder-nozzle-count", String(nozzles.length),
        "--extruder-nozzle-volume-type", nozzles.map(studioFlow).join(","),
        "--extruder-nozzle-diameter", diameters.join(","),
    ];
}
