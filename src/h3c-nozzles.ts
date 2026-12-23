/** Studio 2.9.2 CLI and selected-plate metadata use one logical extruder
 * and a separate, ordered hotend choice for each project filament. */
export type FilamentNozzle = { diameter: number; flow: "standard" | "high_flow" };

export const FILAMENT_NOZZLE_SCHEMA = {
  type: "object", additionalProperties: false, required: ["diameter", "flow"],
  properties: {
    diameter: {type:"number", enum:[0.2,0.4,0.6,0.8], description:"Nozzle diameter in mm."},
    flow: {type:"string", enum:["standard","high_flow"], description:"Installed hotend flow variant."},
  },
} as const;

export function supportedNozzle(diameter: unknown, flow: unknown): FilamentNozzle | undefined {
  if (typeof diameter !== "number" || ![0.2,0.4,0.6,0.8].includes(diameter)) return;
  if (flow !== "standard" && flow !== "high_flow") return;
  if (diameter === 0.2 && flow !== "standard") return;
  return {diameter, flow};
}

export function readFilamentNozzles(value:unknown): FilamentNozzle[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 9)
    throw new Error("H3C needs one nozzle per project filament, up to nine.");
  return Array.from(value, (entry, i) => {
    const nozzle = entry && typeof entry === "object" && !Array.isArray(entry) &&
      Object.keys(entry).every(key => key === "diameter" || key === "flow") &&
      supportedNozzle(entry.diameter, entry.flow);
    if (!nozzle) throw new Error(`Unsupported H3C nozzle diameter or flow at filament ${i+1}. Use Standard for 0.2 mm.`);
    return nozzle;
  });
}

export function studioFlow(nozzle:FilamentNozzle): "Standard" | "High Flow" {
  return nozzle.flow === "standard" ? "Standard" : "High Flow";
}

/** The dense nozzle indices are logical groups. The physical AMS-3H
 * tray numbers only enter the job at print time. Studio parses strings
 * with semicolons but parses the enum and numeric vectors with commas. */
export function h3cNozzleArgs(nozzles:FilamentNozzle[]): string[] {
  const diameters = nozzles.map(n => n.diameter);
  const mixed = new Set(diameters).size > 1;
  return [
    ...(mixed ? ["--multi-nozzle-diameter-mode", "--filament-diameter-map", diameters.join(";")] : []),
    "--nozzle-volume-type", studioFlow(nozzles[0]),
    "--filament-map-mode", "Nozzle Manual",
    "--filament-map", nozzles.map(() => 1).join(","),
    "--filament-volume-map", nozzles.map(n => n.flow === "standard" ? 0 : 1).join(","),
    "--filament-nozzle-map", nozzles.map((_,i) => i).join(","),
    "--extruder-nozzle-count", String(nozzles.length),
    "--extruder-nozzle-volume-type", nozzles.map(studioFlow).join(","),
    "--extruder-nozzle-diameter", diameters.join(","),
  ];
}
