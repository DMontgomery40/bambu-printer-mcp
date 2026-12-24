import { AMS_3H_DOCKS } from "../ams-rack.js";
import { plateLayoutSupported } from "./make-3mf.js";
import { designPrompts } from "../design-guidance.js";
import {CAD_CAPABILITY,cadEnabled} from "../cad/contracts.js";
/** counterpart_printer_info for Bambu printers (PRD §8.4). Pure: no printer traffic. */
import { RTSP_CAMERA_MODELS, TCP_CAMERA_MODELS } from "../printers/camera-models.js";
import { statusOnlyPrinterName } from "../safety/status-only-models.js";
import { normalizeModel } from "../safety/limits.js";
import { SERIAL_MODELS } from "../safety/printer-state.js";
import { COUNTERPART_CONTRACT, type PrinterInfo } from "./schemas.js";

/** Bambu's display names ("P1S", "A1 Mini", "H2D Pro"), keyed by normalized model. */
const DISPLAY_NAMES = new Map(Object.values(SERIAL_MODELS).map(name => [normalizeModel(name), name]));

/** Backends that slice through the Bambu Studio / OrcaSlicer CLI, where supports, copies and auto-orient all apply. */
export const BAMBU_CLI_SLICERS = ["bambustudio", "orcaslicer", "orcaslicer-bambulab"] as const;

/**
 * What slice_stl applies on each backend: the Bambu Studio / OrcaSlicer CLIs take all three; remote orca-slicer-api
 * takes supports and orient but refuses repetitions; PrusaSlicer, Slic3r and Cura take none of them here.
 */
export function bambuSliceCapabilities(slicerType: string | undefined): { supports: boolean; copies: boolean; orient: boolean } {
  if (slicerType === undefined || (BAMBU_CLI_SLICERS as readonly string[]).includes(slicerType)) return { supports: true, copies: true, orient: true };
  if (slicerType === "orca-slicer-api") return { supports: true, copies: false, orient: true };
  return { supports: false, copies: false, orient: false };
}

/** The maker's own name for this model ("Bambu Lab P1S"), so a client shows it as given and composes nothing. */
export const BAMBU_MAKER = "Bambu Lab";

export function bambuPrinterInfo(options: { server: { name: string; version: string }; host: string; serial?: string; model?: string; slicerType?: string }): PrinterInfo {
  const serial = options.serial?.trim();
  const statusOnly = statusOnlyPrinterName(serial, options.model);
  const model = statusOnly ? undefined : normalizeModel(options.model);
  const named = statusOnly ?? (model ? DISPLAY_NAMES.get(model) : undefined);
  return {
    contract: COUNTERPART_CONTRACT,
    server: options.server,
    designPrompts: designPrompts(cadEnabled()),
    printer: {
      kind: "bambu",
      ...(named || model ? { model: named ?? model?.toUpperCase() } : {}),
      // Only a name Bambu gives the model; nothing is composed from another value.
      ...(named ? { displayName: `${BAMBU_MAKER} ${named}` } : {}),
      ...(serial ? { serial } : {}),
      host: options.host,
    },
    capabilities: {
      ...(cadEnabled()?{cad:CAD_CAPABILITY}:{}),
      progress: true,
      layers: true,
      // camera_snapshot needs the model to choose its transport.
      camera: model && TCP_CAMERA_MODELS.has(model) ? "bambu-tcp" : model && RTSP_CAMERA_MODELS.has(model) ? "rtsp" : "none",
      cameraStream: !!model && (TCP_CAMERA_MODELS.has(model) || RTSP_CAMERA_MODELS.has(model)),
      diagnostics: true,
      partMeshes: true,
      ...(!statusOnly && plateLayoutSupported(model) && (!options.slicerType || (BAMBU_CLI_SLICERS as readonly string[]).includes(options.slicerType))
        ? {plateLayout: true, ...(model === "h3c" ? {plateFilamentLimit: AMS_3H_DOCKS} : {})} : {}),
      ...(!statusOnly && (!options.slicerType || (BAMBU_CLI_SLICERS as readonly string[]).includes(options.slicerType))
        ? {filamentPresets: true, customFilaments: true} : {}),
      filaments: statusOnly ? "none" : "ams",
      pause: !statusOnly,
      resume: !statusOnly,
      cancel: true,
      print3mf: !statusOnly,
      // X2D jobs go through its native route; FTPS/remote-file G-code starts stay blocked there.
      gcode: !statusOnly && model !== "x2d" && model !== "h3c",
      // From the configured slicer backend, as slice_stl uses it (remote orca-slicer-api makes no copies).
      slicing: statusOnly ? {supports: false, copies: false, orient: false} : bambuSliceCapabilities(options.slicerType),
    },
  };
}
