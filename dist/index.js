#!/usr/bin/env node
import { SliceReviewError, reviewAutoSlice } from "./slicer/slice-review.js";
import { spoolTag } from "./counterpart/tray-presence.js";
import { physicalProblems } from "./counterpart/visual-evidence.js";
import { flightKey } from "./counterpart/flight-record.js";
import { FLIGHT_RECORD_PROPERTIES, FLIGHT_RECORD_DESCRIPTION, FLIGHT_RECORD_OUTPUT_SCHEMA, flightReadOptions, flightRecordResult, FLIGHT_ASSESS_PROPERTIES, FLIGHT_ASSESS_REQUIRED, FLIGHT_ASSESS_DESCRIPTION, PRINT_EVIDENCE_GUIDANCE, visualSubmission } from "./counterpart/flight-tools.js";
import { CAMERA_STREAM_TOOLS } from "./printers/camera-tools.js";
import { withAnnotations } from "./tool-annotations.js";
import { withRemote } from "./counterpart/remote.js";
import { refusalReport, slicedFileFacts, slicerReport } from "./counterpart/sliced-file.js";
import { listModelPlates } from "./counterpart/model-plates.js";
import { floatingWarningFacts } from "./slicer/floating-regions.js";
import { analyzeSlicedArtifact, mergeManufacturingIntoSlicerReport } from "./slicer/manufacturing-check.js";
import { feedFromBambuReport, feedVerdict, sliceColours, UNKNOWN_FEED } from "./slicer/filament-feed.js";
/** The slicer's verdict beside its result.json (`slicer_report`). */
function reportOf(result, notices) {
    const report = slicerReport(result, notices);
    return report ? { slicer_report: report } : {};
}
function withSlicerReport(sliced) {
    // The local snapshot only informs the selected plate's section check.
    const { source_regions: _regions, notices, ...receipt } = sliced;
    return { ...receipt, ...reportOf(sliced.slicer_result, notices) };
}
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ListResourcesRequestSchema, ReadResourceRequestSchema, ListToolsRequestSchema, CallToolRequestSchema, ListPromptsRequestSchema, GetPromptRequestSchema, ErrorCode, McpError } from "@modelcontextprotocol/sdk/types.js";
import dotenv from "dotenv";
import { PRINT_ROUTES, connectionForRoute, ownLocalOf, routeOf, routeOptions, writeEnvValues } from "./counterpart/route.js";
import fs from "fs";
import os from "node:os";
import path from "path";
import { createServer as createHttpServer } from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { STLManipulator, SLICER_TYPES, normalizeSlicerType, SlicerRunError, } from "./stl/stl-manipulator.js";
import { BambuNetworkBridge, bridgeSnapshotRoot, describeBambuNetworkPrintError } from "./bambu-network-bridge.js";
import { assertBambuNativeAvailable, assertOpenBambooNetworkingAvailable, bambuNativeControlsAvailable, bambuNativeUnavailableReason, checkOpenBambooNetworkingPlugin, getOpenBambooNetworkingStatus, hasOpenBambooNetworkingSlicerCredentials, interruptNativeOperations, nextNativeControlSequence, openBambooNetworkingRouteAvailability, openBambooNetworkingUnavailableReason, setupOpenBambooNetworking, validateBambuNativeMetadata, buildBambuNativeFanCommand, buildBambuNativeTemperatureCommand, printWithBambuNative, sendCommandWithBambuNative, uploadWithBambuNative, } from "./bambu-native.js";
import { importFileViaBambuConnect } from "./bambu-connect.js";
import { CadEngine } from "./cad-engine.js";
import { CadRefusal } from "./cad/refusal.js";
import { cadMaterials } from "./cad/materials.js";
import { PASS_PROMPT, passGuidance } from "./cad/design-pass.js";
import { captureDesignSliceSource, recordDesignSlice } from "./slicer/design-slices.js";
import { workerAllows, workerTools, inDesignWorker } from "./cad/worker-tools.js";
import { resolvePrinterProfile as resolvePassProfile } from "./design-guidance.js";
import { readPassSource, sourceTools } from "./cad/read-pass-source.js";
import { CAD_TOOLS, cadEnabled } from "./cad/contracts.js";
import { cadExamplesTool } from "./cad/examples.js";
import { DESIGN_GUIDANCE_TOOL, buildMultiPrinterElicitation, buildZeroPrinterElicitation, designGuidance, designPromptText, parseConfiguredPrintersEnv, printerChoiceToContext, resolveZeroPrinterChoice, validateDesignGuidanceArgs, } from "./design-guidance.js";
import { BlenderMcpBridge } from "./blender-mcp-bridge.js";
import { FUSION_EXPORT_OUTPUT_SCHEMA, FUSION_MCP_DEFAULT_ARGS, FUSION_MCP_PIN, FUSION_NEW_DESIGN_OUTPUT_SCHEMA, FUSION_STATUS_OUTPUT_SCHEMA, FusionMcpBridge, addinAddress } from "./fusion-mcp-bridge.js";
import { BLENDER_SETUP_OUTPUT_SCHEMA, BlenderAddonSetup, FUSION_ADDIN_REPOSITORY, FUSION_SETUP_OUTPUT_SCHEMA, FusionAddinSetup, defaultSetupSystem, parseAddonHandshake } from "./design-app-setup.js";
import { activeFeed } from "./counterpart/active-filament.js";
import { decodeToolRack } from "./printers/tool-rack.js";
import { AMS_3H, h3cManualFeedNote, h3cManualFeedRefusal, h3cRackSlot, h3cTrayLabel, isH3cExternal, isH3cFeed, rackBits } from "./ams-rack.js";
import { checkedH3cDock, externalSpoolIssue, h3cExternalSpool, h3cZoneReady, h3cFeed, h3cFeeds, h3cDockPrinting, is285Spool } from "./safety/h3c.js";
import { EXPECTED_SPOOLS_INPUT, readExpectedSpools } from "./safety/expected-spools.js";
import { hasProjectMaterials, FILAMENT_NOZZLES, configureFilamentNozzles } from "./slicer/nozzle-request.js";
import { dockFits, dockOrder, matchDocks, nozzleWords, readFilamentNozzles, studioFlow, supportedNozzle, unloadedDock } from "./h3c-nozzles.js";
import { bridgeAmsMapping2Entry, bridgeAmsMappingValue, externalTrayForNozzle, h3cUseAms, hasAmsMappingInput, normalizeAmsMappingObject, normalizeBridgeAmsTrayValue, studioAmsMapping, studioAmsMappingInfo, trayColour } from "./ams-mapping.js";
import { analyze3MFAmsRequirements, analyze3MFPlateObjects, analyzeCollarCharm3MF, extractBambuTemplateSettings, getCollarCharmRolePolicy, hasBambuProjectSettings, hasSlicerSettingsFile, parse3MF, withExtractedSettingsCleanup } from './3mf_parser.js';
import { BambuImplementation, assertDirectPrintSupported, checkedFile, checkRackSpools, compactPrintResult, defaultHmsClearStateDir, defaultResumeStateDir, rackSpools, resolveMqttBrokerConfig, resolveTimelapse } from "./printers/bambu.js";
import { resolveStudioPrintOptions } from "./studio-print-options.js";
import { inspectPrintFile } from "./safety/print-file.js";
import { previewPrintFile } from "./safety/print-preview.js";
import { cacheMissResult, cachedSliceOrMiss, recipeOnlyResult } from "./slicer/slice-cache.js";
import { includeMixedSlots } from "./slicer/optical.js";
import { inspectSection, sectionProbeInput, validatedProbe } from "./slicer/section-probe.js";
import { inspectSafe3mfEntries } from "./safety/archive.js";
import { SERIAL_MODELS, assertLanBridgeStorage, internalPrintingSupported, externalStorageState, validatePrinterState } from "./safety/printer-state.js";
import { checkedSpoolModel, readSingleSpoolRequest } from "./counterpart/single-spool.js";
import { designContext, reportedTools, DESIGN_CONTEXT_OUTPUT_SCHEMA } from "./counterpart/design-context.js";
import { assertSupportedTarget, isStatusOnlyModel, statusOnlyPrinterName, statusOnlyModelValueMessage } from "./safety/status-only-models.js";
import { isDualNozzleModel, normalizeModel } from "./safety/limits.js";
import { withPrinterOperation, withPrintSnapshot, uniquePrintName } from "./safety/artifact.js";
import { assertH3cFilamentPath, detectProfilesRoot, flattenByName, resolveBblFilamentProfile } from "./slicer/profile-flatten.js";
import { compileCustomFilamentProfile, mergeCustomFilamentColours, CUSTOM_FILAMENT_SPEC_SCHEMA, discoverFilamentPresets, FILAMENT_PRESET_MATCH_INPUT_SCHEMA, FILAMENT_PRESETS_OUTPUT_SCHEMA, filamentOpacity, normalizeFilamentColour, parseFilamentPresetMatch, } from "./slicer/filament-presets.js";
import { materializeOrcaProfilesRoot } from "./slicer/orca-profile-cache.js";
import { buildAmsSlotRequest, filamentProfileFields } from "./ams-slot.js";
import { isConfiguredDefaultHost, resolveBambuHostCredentials } from "./host-credentials.js";
import { bambuPrinterInfo, bambuSliceCapabilities } from "./counterpart/info.js";
import { DISCOVER_OUTPUT_SCHEMA, discoverBambu } from "./counterpart/discovery.js";
import { SETUP_FIELDS_OUTPUT_SCHEMA, bambuSetupFields, slicerSetup } from "./counterpart/setup.js";
import { amsTrayRows, reportedAt, trayIdNumber, trayPresent } from "./counterpart/tray-presence.js";
import { inspectSlicedPlate, readSlicedProject, slicedNozzle } from "./counterpart/sliced-plate.js";
import { PROPOSE_FILAMENTS_INPUT_PROPERTIES, PROPOSE_FILAMENTS_OUTPUT_SCHEMA, bambuTrayLabel, loadColourNames, proposeFilaments } from "./counterpart/filaments.js";
import { inventorySpool, spoolIdentity, taggedProfile } from "./counterpart/spool-identity.js";
import { DESIGN_PROMPTS, FDM_CAPABILITY_GUIDANCE, FDM_CAPABILITY_RESOURCE, FDM_CAPABILITY_URI, FDM_FIT_GUIDANCE, FDM_FIT_RESOURCE, FDM_FIT_URI, FDM_SLICING_PROMPT, SERVER_INSTRUCTIONS, slicingGuidance } from "./design-guidance.js";
import { bambuProgress, offlineProgress } from "./counterpart/progress.js";
import { makeCounterpart3mf } from "./counterpart/make-3mf.js";
import { partMeshes, PART_MESHES_OUTPUT_SCHEMA } from "./counterpart/part-meshes.js";
import { MAKE_3MF_OUTPUT_SCHEMA, PRINT_PROGRESS_OUTPUT_SCHEMA, PRINTER_INFO_OUTPUT_SCHEMA } from "./counterpart/schemas.js";
import { SELF_CHECK_OUTPUT_SCHEMA, selfCheck } from "./counterpart/self-check.js";
import { DIAGNOSTICS_INPUT_PROPERTIES, DIAGNOSTICS_OUTPUT_SCHEMA, appVersion, buildDiagnostics, captureServerLog, diagnosticsBudget, jsonText, recordToolError, rememberSecretArguments, serverLogText, settingsSnapshot, toolErrorsText } from "./counterpart/diagnostics.js";
import { parseProcessOverrides } from "./slicer/process-overrides.js";
import { processSchema } from "./slicer/process-plan.js";
import { PRINT_QUALITY_PROPERTIES, withPrintQuality } from "./slicer/print-quality.js";
import { FilamentSlotsError, PrinterRefusal, withPrintDispatch, markPrintCommandSent, printOutcome } from "./refusal.js";
import { uploadProgressReporter } from "./upload-progress.js";
import { machinePauseGcode, parsePauseLayers, pausedLayers, readPlateGcode } from "./slicer/layer-pauses.js";
dotenv.config();
// What the server writes to stderr is also kept for counterpart_diagnostics.
captureServerLog();
const CAD_ENABLED = cadEnabled();
const CONFIGURED_BAMBU_HOST = Boolean((process.env.BAMBU_PRINTER_HOST || process.env.PRINTER_HOST || "").trim());
const CONFIGURED_BAMBU_SERIAL = Boolean((process.env.BAMBU_PRINTER_SERIAL || process.env.BAMBU_SERIAL || "").trim());
const DEFAULT_HOST = process.env.BAMBU_PRINTER_HOST || process.env.PRINTER_HOST || "localhost";
const DEFAULT_BAMBU_SERIAL = process.env.BAMBU_PRINTER_SERIAL || process.env.BAMBU_SERIAL || "";
const DEFAULT_BAMBU_TOKEN = process.env.BAMBU_PRINTER_ACCESS_TOKEN || process.env.BAMBU_TOKEN || "";
/** Access-code names people try that this server does not read (counterpart_diagnostics names them when set). */
const UNREAD_ACCESS_CODE_NAMES = ["BAMBU_PRINTER_ACCESS_CODE", "BAMBU_ACCESS_CODE", "BAMBU_ACCESS_TOKEN", "BAMBU_PRINTER_TOKEN"];
const DEFAULT_BAMBU_DEV_ID = process.env.BAMBU_DEV_ID || DEFAULT_BAMBU_SERIAL;
// os.tmpdir(), not process.cwd() — a packaged Claude Desktop extension is
// spawned with a cwd we don't control (and may not be writable), so a
// cwd-relative default here can throw at module load via the mkdirSync
// below and kill the server before it ever opens the stdio transport.
const AUTOMATIC_TEMP_DIR = process.env.TEMP_DIR ? undefined : fs.mkdtempSync(path.join(os.tmpdir(), "bambu-printer-mcp-"));
// Resolve an explicit TEMP_DIR (e.g. ./temp) against the server's working
// directory, as dotenv's own .env lookup is. Slicer CLIs receive paths under
// it, and BambuStudio fails every 3MF export to a relative --outputdir.
const TEMP_DIR = process.env.TEMP_DIR ? path.resolve(process.env.TEMP_DIR) : AUTOMATIC_TEMP_DIR;
if (AUTOMATIC_TEMP_DIR) {
    // The exit event also covers startup failures and normal event-loop exit.
    // Only the directory created above belongs to us; explicit TEMP_DIR is retained.
    process.once("exit", () => {
        try {
            fs.rmSync(AUTOMATIC_TEMP_DIR, { recursive: true, force: true });
        }
        catch (error) {
            console.error("Unable to remove the server's temporary directory:", error);
        }
    });
}
// Printer model and bed type
const DEFAULT_BAMBU_MODEL = process.env.BAMBU_PRINTER_MODEL?.trim().toLowerCase() ||
    process.env.BAMBU_MODEL?.trim().toLowerCase() ||
    "";
// counterpart_print_route changes these at run time (and in the .env file they came from).
let DEFAULT_BAMBU_CONNECTION_MODE = process.env.BAMBU_DEFAULT_CONNECTION_MODE?.trim().toLowerCase() || "";
let DEFAULT_BAMBU_CONNECTION_TYPE = process.env.BAMBU_DEFAULT_CONNECTION_TYPE?.trim().toLowerCase() || "";
/** The connection configured at start, before counterpart_print_route changes it: its own local route is kept. */
const CONFIGURED_CONNECTION = { mode: DEFAULT_BAMBU_CONNECTION_MODE, type: DEFAULT_BAMBU_CONNECTION_TYPE };
const CONNECTION_MODES = ["lan_mqtt_ftps", "bambu_native", "open_bamboo_networking", "bambu_network", "bambu_connect"];
/**
 * The one route decision for a printer: print_3mf and every print control
 * (cancel, pause, resume) resolve it here, so a job is never controlled over a
 * different connection than the one that started it. Arguments override the
 * server's configured defaults; without either, X2D uses its native route and
 * every other model direct LAN MQTT/FTPS.
 */
function resolveConnection(args, model) {
    const normalizedModel = normalizeModel(model);
    const mode = String(args?.connection_mode || DEFAULT_BAMBU_CONNECTION_MODE || (normalizedModel === "x2d" ? "bambu_native" : "lan_mqtt_ftps")).trim().toLowerCase();
    if (!CONNECTION_MODES.includes(mode))
        throw new Error("Unsupported connection_mode.");
    const rawType = String(args?.connection_type || (mode === "bambu_network" ? DEFAULT_BAMBU_CONNECTION_TYPE || "cloud" : "lan")).trim().toLowerCase();
    if (!["cloud", "lan"].includes(rawType))
        throw new Error('connection_type must be "cloud" or "lan".');
    return { mode, type: mode === "bambu_network" ? rawType : "lan" };
}
const DEFAULT_NOZZLE_DIAMETER = process.env.NOZZLE_DIAMETER?.trim() || "0.4";
/** MCP initialize name/version; counterpart_printer_info reports the same values. */
const SERVER_INFO = {
    name: "bambu-printer-mcp",
    version: String(JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version),
};
// Reject known status-only targets before preparing a file, opening a transport
// or choosing a native route. Stop and heater-off remain independent of identity.
const BAMBU_WRITE_TOOLS = new Set([
    "print_3mf", "upload_gcode", "start_print", "set_ams_slot", "pause_print", "resume_print",
    "print_3mf_bambu_network", "print_collar_charm", "upload_file", "start_print_job", "delete_printer_file",
    "clear_hms_errors", "set_print_speed", "set_airduct_mode", "reread_ams_rfid", "set_fan_speed",
    "camera_select", "set_light", "skip_objects", "set_ams_drying", "x2d_native_control",
]);
/** Tools that declare an outputSchema: they always return structuredContent, and errors carry none. */
const OUTPUT_SCHEMA_TOOLS = new Set([
    "cad_status", "cad_setup", "cad_run", "cad_check_fit", "cad_view", "cad_examples", "cad_materials", "cad_read_source",
    "counterpart_printer_info", "counterpart_self_check", "counterpart_diagnostics", "counterpart_print_progress", "counterpart_make_3mf", "counterpart_part_meshes",
    "counterpart_discover_printers", "counterpart_setup_fields", "counterpart_propose_filaments", "counterpart_filament_presets", "counterpart_design_context",
    "fusion_mcp_status", "fusion_mcp_new_design", "fusion_mcp_export",
    "camera_stream_start", "camera_frame", "camera_stream_stop", "camera_select",
]);
/** Bound for each Linux X2D emergency MQTT send (BAMBU_EMERGENCY_MQTT_TIMEOUT_MS, 1–60000 ms). */
function withEmergencyMqttTimeout(send) {
    const raw = Number(process.env.BAMBU_EMERGENCY_MQTT_TIMEOUT_MS?.trim() || 15000);
    const ms = Number.isInteger(raw) && raw >= 1 && raw <= 60000 ? raw : 15000;
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            const error = new Error(`no MQTT confirmation within ${ms / 1000} s`);
            controller.abort(error);
            reject(error);
        }, ms);
    });
    return Promise.race([Promise.resolve().then(() => send(controller.signal)), timeout]).finally(() => clearTimeout(timer));
}
/**
 * Whether a native print stores its job on the SD card or USB stick
 * (true) or internal storage (eMMC). An explicit try_emmc_print wins, then
 * BAMBU_NATIVE_TRY_EMMC_PRINT read as the helper reads it; otherwise a ready
 * card is used, as OrcaSlicer does, so the job can be reprinted from the
 * printer and read over FTPS. X1C internal printing additionally requires
 * the capability bit from fresh status, including at final dispatch.
 */
function nativeExternalStorage(tryEmmcPrint, raw, model) {
    const configured = process.env.BAMBU_NATIVE_TRY_EMMC_PRINT?.trim();
    const external = tryEmmcPrint !== undefined ? !tryEmmcPrint
        : configured ? !["1", "true", "TRUE", "yes"].includes(configured)
            : externalStorageState(raw) === "normal";
    if (!external)
        assertNativeInternalStorage(model, raw);
    return external;
}
function assertNativeInternalStorage(model, raw) {
    if (model !== "x2d" && !internalPrintingSupported(raw)) {
        throw new Error(`${model.toUpperCase()} internal printing is not advertised in the fresh status. Use a ready SD card or USB stick; unsupported internal storage requests are refused.`);
    }
}
function requestedPrintNozzles(args) {
    if (args.nozzle_diameters !== undefined && args.nozzle_diameter !== undefined) {
        throw new Error("Supply nozzle_diameters or nozzle_diameter, not both.");
    }
    const raw = args.nozzle_diameters !== undefined ? args.nozzle_diameters :
        args.nozzle_diameter !== undefined ? [args.nozzle_diameter] : undefined;
    // A pre-sliced job already declares every nozzle; compare those with the
    // printer rather than broadcasting the CLI's default diameter over them.
    if (raw === undefined)
        return undefined;
    if (!Array.isArray(raw) || !raw.length || raw.length > 2 || raw.some(value => (typeof value !== "number" && typeof value !== "string") || ![0.2, 0.4, 0.6, 0.8].includes(Number(value)))) {
        throw new Error("Nozzle diameters must contain one or two supported sizes: 0.2, 0.4, 0.6, 0.8 mm.");
    }
    return raw.map(Number);
}
function assertUniformCliNozzles(args) {
    const nozzles = requestedPrintNozzles(args);
    if (nozzles && new Set(nozzles).size > 1) {
        throw new Error("Mixed nozzle diameters require a pre-sliced 3MF with complete per-nozzle metadata. Export it from the slicer GUI before printing.");
    }
}
const VALID_BAMBU_MODELS = ["p1s", "p1p", "p2s", "x1c", "x1e", "a1", "a1mini", "h2d", "h2dpro", "h2s", "h2c", "h3c", "x2d"];
/** The Send dialog options a caller set explicitly; the rest resolve as Bambu Studio does (studio-print-options.ts). */
function callerPrintOptions(args) {
    const flag = (value) => value === undefined ? undefined : Boolean(value);
    const int = (value, label) => {
        if (value === undefined)
            return undefined;
        const number = Number(value);
        if (!Number.isInteger(number))
            throw new Error(`${label} must be an integer.`);
        return number;
    };
    const options = {
        bedLeveling: flag(args?.bed_leveling),
        flowCalibration: flag(args?.flow_calibration),
        vibrationCalibration: flag(args?.vibration_calibration),
        layerInspect: flag(args?.layer_inspect),
        autoBedLeveling: int(args?.auto_bed_leveling, "auto_bed_leveling"),
        autoFlowCali: int(args?.auto_flow_cali, "auto_flow_cali"),
        autoOffsetCali: int(args?.auto_offset_cali, "auto_offset_cali"),
        extruderCaliManualMode: int(args?.extruder_cali_manual_mode, "extruder_cali_manual_mode"),
    };
    return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));
}
// These models need explicit plate mappings. Never infer a rack or dual-nozzle
// feed from the legacy five-slot mapping embedded in an older project.
const PROJECT_MAPPING_MODELS = new Set(["h2d", "h2dpro", "h2s", "h2c", "h3c", "x2d"]);
// Models that may print and upload over connection_mode=bambu_native. X2D
// defaults to it. X1C opts in: firmware 01.12.00.00 was seen refusing every
// direct FTPS STOR with 553 while Bambu Studio's plug-in still printed.
const NATIVE_ROUTE_MODELS = new Set(["x2d", "x1c"]);
const NATIVE_ROUTE_RESTRICTION = "connection_mode=bambu_native is restricted to X2D and X1C.";
const VALID_BED_TYPES = ["textured_plate", "cool_plate", "engineering_plate", "hot_plate", "supertack_plate", "3d_effect_plate"];
const VALID_NOZZLE_TYPES = ["stainless_steel", "hardened_steel", "tungsten_carbide", "brass"];
/** The installed hotend material. Bambu machine presets assume the stock nozzle; the print gate compares this with the printer. */
function resolveNozzleType(value) {
    const raw = value === undefined || value === null || value === "" ? process.env.BAMBU_NOZZLE_TYPE?.trim() : value;
    if (raw === undefined || raw === "")
        return undefined;
    const normalized = String(raw).trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!VALID_NOZZLE_TYPES.includes(normalized)) {
        throw new Error(`Invalid nozzle type "${raw}". Valid types: ${VALID_NOZZLE_TYPES.join(", ")}`);
    }
    return normalized;
}
/** BambuStudio's nozzle_volume_type value for each tool argument value. */
const NOZZLE_VOLUME_TYPES = { standard: "Standard", high_flow: "High Flow" };
const VALID_NOZZLE_VOLUME_TYPES = Object.keys(NOZZLE_VOLUME_TYPES);
/** The installed nozzle's flow type. Bambu machine presets assume Standard; the print gate compares this with the printer. */
function resolveNozzleVolumeType(value) {
    const raw = value === undefined || value === null || value === "" ? process.env.BAMBU_NOZZLE_VOLUME_TYPE?.trim() : value;
    if (raw === undefined || raw === "")
        return undefined;
    const normalized = String(raw).trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!VALID_NOZZLE_VOLUME_TYPES.includes(normalized)) {
        throw new Error(`Invalid nozzle volume type "${raw}". Valid types: ${VALID_NOZZLE_VOLUME_TYPES.join(", ")}`);
    }
    return NOZZLE_VOLUME_TYPES[normalized];
}
const VALID_BAMBUSTUDIO_CLI_BED_TYPES = ["textured_plate", "cool_plate", "engineering_plate", "hot_plate", "supertack_plate", "3d_effect_plate"];
// Map model IDs to BambuStudio --load-machine preset names
const BAMBU_MODEL_PRESETS = {
    p1s: (n) => `Bambu Lab P1S ${n} nozzle`,
    p1p: (n) => `Bambu Lab P1P ${n} nozzle`,
    p2s: (n) => `Bambu Lab P2S ${n} nozzle`,
    x1c: (n) => `Bambu Lab X1 Carbon ${n} nozzle`,
    x1e: (n) => `Bambu Lab X1E ${n} nozzle`,
    a1: (n) => `Bambu Lab A1 ${n} nozzle`,
    a1mini: (n) => `Bambu Lab A1 mini ${n} nozzle`,
    h2d: (n) => `Bambu Lab H2D ${n} nozzle`,
    h2dpro: (n) => `Bambu Lab H2D Pro ${n} nozzle`,
    h2s: (n) => `Bambu Lab H2S ${n} nozzle`,
    h2c: (n) => `Bambu Lab H2C ${n} nozzle`,
    h3c: (n) => `Bambu Lab H3C ${n} nozzle`,
    x2d: (n) => `Bambu Lab X2D ${n} nozzle`,
};
const FILAMENT_MODEL_CODES = {
    p1s: "P1S",
    p1p: "P1P",
    p2s: "P2S",
    x1c: "X1C",
    x1e: "X1E",
    a1: "A1",
    a1mini: "A1M",
    h2d: "H2D",
    h2dpro: "H2DP",
    h2s: "H2S",
    h2c: "H2C",
    h3c: "H3C",
    x2d: "X2D",
};
const BAMBU_FILAMENT_PRINTER_NAMES = {
    p1s: "Bambu Lab P1S",
    p1p: "Bambu Lab P1P",
    p2s: "Bambu Lab P2S",
    x1c: "Bambu Lab X1 Carbon",
    x1e: "Bambu Lab X1E",
    a1: "Bambu Lab A1",
    a1mini: "Bambu Lab A1 mini",
    h2d: "Bambu Lab H2D",
    h2dpro: "Bambu Lab H2D Pro",
    h2s: "Bambu Lab H2S",
    h2c: "Bambu Lab H2C",
    h3c: "Bambu Lab H3C",
    x2d: "Bambu Lab X2D",
};
const COLLAR_CHARM_POLICY = getCollarCharmRolePolicy();
/** set_ams_slot's filament_profile, resolved in the profile tree slicing uses (stl-manipulator): remote slicing
 * reads Orca's layout, and a local Orca install's packed BBL.opc is expanded into this server's temp dir. */
async function amsSlotFilamentProfile(name) {
    const profileName = name.trim();
    if (!profileName)
        throw new Error("filament_profile must be a Bambu filament profile name.");
    const { slicerType, slicerPath } = resolveSlicerConfig(undefined);
    const remote = slicerType === "orca-slicer-api";
    const profileSlicerType = remote ? "orcaslicer" : slicerType;
    const selectedRoot = detectProfilesRoot(remote ? undefined : slicerPath, profileSlicerType);
    const profilesRoot = !remote && profileSlicerType === "orcaslicer"
        ? await materializeOrcaProfilesRoot(selectedRoot, TEMP_DIR)
        : selectedRoot;
    try {
        return filamentProfileFields(await resolveBblFilamentProfile(profilesRoot, profileName));
    }
    catch (error) {
        throw new Error(`${error instanceof Error ? error.message : String(error)} Or pass tray_info_idx and tray_type instead of filament_profile.`);
    }
    finally {
        if (profilesRoot !== selectedRoot)
            await fs.promises.rm(profilesRoot, { recursive: true, force: true });
    }
}
/** The configured slicer's BBL filament profile folder, when the slicer configuration resolves. */
function filamentProfileDirectory() {
    try {
        const { slicerType, slicerPath } = resolveSlicerConfig(undefined);
        return path.join(detectProfilesRoot(slicerPath, slicerType), "BBL", "filament");
    }
    catch {
        return undefined;
    }
}
/** An executable path, or a bare command found on PATH. */
function executableExists(command) {
    if (!command)
        return false;
    if (command.includes("/") || command.includes("\\"))
        return fs.existsSync(command);
    return (process.env.PATH ?? "").split(path.delimiter).some(dir => dir && fs.existsSync(path.join(dir, command)));
}
/** A Bambu profile tree: BBL's machine profiles, or Orca's packed BBL.opc. */
function bblProfilesAt(root) {
    return fs.existsSync(path.join(root, "BBL", "machine")) || fs.existsSync(path.join(root, "BBL.opc"));
}
/** The slicer this server would run now and the settings that choose it, for counterpart_setup_fields. */
function slicerSetupNow() {
    let config;
    try {
        config = resolveSlicerConfig(undefined);
    }
    catch {
        config = { slicerType: String(DEFAULT_SLICER_TYPE), slicerPath: "" };
    }
    if (config.slicerType === "orca-slicer-api")
        return slicerSetup({ types: SLICER_TYPES, type: config.slicerType, found: Boolean(process.env.SLICER_API_URL), remote: true });
    const bbl = ["bambustudio", "orcaslicer", "orcaslicer-bambulab"].includes(config.slicerType);
    let profilesRoot;
    try {
        profilesRoot = bbl ? detectProfilesRoot(config.slicerPath, config.slicerType) : undefined;
    }
    catch {
        profilesRoot = undefined;
    }
    return slicerSetup({ types: SLICER_TYPES, type: config.slicerType, path: config.slicerPath, found: executableExists(config.slicerPath),
        ...(bbl ? { profilesFound: Boolean(profilesRoot && bblProfilesAt(profilesRoot)), ...(profilesRoot ? { profilesRoot } : {}) } : {}) });
}
let filamentProfileCache;
function profileStamp(file) {
    try {
        const stat = fs.statSync(file, { bigint: true });
        return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
    }
    catch {
        return undefined;
    }
}
// Check once per inventory, never per tray. Directory changes cover added/removed presets and
// Studio bundle replacements. File changes cover in-place edits to profiles and the colour table.
/** Only advertise mixed slicing for a Studio installation with H3C rules.
 * The exported plate is checked separately even when these files exist. */
function hasRackSlicing() {
    try {
        const { slicerType, slicerPath } = resolveSlicerConfig(undefined);
        if (slicerType !== "bambustudio")
            return false;
        const root = detectProfilesRoot(slicerPath, slicerType);
        const file = path.resolve(root, "../info/multi_nozzle_rules.json");
        const rules = JSON.parse(fs.readFileSync(file, "utf8")).printer_models?.["Bambu Lab H3C"];
        return !!rules && ["0.2", "0.4", "0.6", "0.8"].every(d => rules[d] && typeof rules[d] === "object");
    }
    catch {
        return false;
    }
}
function filamentProfiles() {
    const directory = filamentProfileDirectory();
    const cache = filamentProfileCache;
    if (cache && cache.directory === directory &&
        [...cache.stamps].every(([file, stamp]) => stamp !== undefined && profileStamp(file) === stamp))
        return cache.profiles;
    const stamps = new Map();
    const files = directory ? listFilamentProfileJsonFiles(directory, stamps) : [];
    for (const file of files)
        stamps.set(file, profileStamp(file));
    const profiles = { ...buildFilamentProfileIndex(files), names: loadColourNames(directory) };
    filamentProfileCache = directory && files.length ? { directory, stamps, profiles } : undefined;
    return profiles;
}
function listFilamentProfileJsonFiles(dir, stamps, visited = new Set()) {
    stamps.set(dir, profileStamp(dir));
    let realDir;
    try {
        realDir = fs.realpathSync(dir);
    }
    catch {
        return [];
    }
    if (visited.has(realDir))
        return [];
    visited.add(realDir);
    let entries;
    try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
    }
    catch {
        return [];
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    const files = [];
    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            files.push(...listFilamentProfileJsonFiles(fullPath, stamps, visited));
        }
        else if (entry.isFile()) {
            if (entry.name.endsWith(".json"))
                files.push(fullPath);
        }
        else if (entry.isSymbolicLink()) {
            try {
                const stat = fs.statSync(fullPath);
                if (stat.isDirectory()) {
                    files.push(...listFilamentProfileJsonFiles(fullPath, stamps, visited));
                }
                else if (stat.isFile() && entry.name.endsWith(".json")) {
                    files.push(fullPath);
                }
            }
            catch {
                // Ignore broken symlinks.
            }
        }
    }
    return files;
}
function isProfileInstantiable(parsed, name) {
    const raw = parsed?.instantiation;
    if (raw === false)
        return false;
    if (typeof raw === "string" && raw.trim().toLowerCase() === "false")
        return false;
    if (/@base$/i.test(name))
        return false;
    return true;
}
function parseCompatiblePrinters(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
}
function normalizeFilamentNozzleDiameter(nozzleDiameter) {
    if (typeof nozzleDiameter !== "string")
        return undefined;
    const trimmed = nozzleDiameter.trim();
    if (!trimmed)
        return undefined;
    const match = trimmed.match(/^(\d+(?:\.\d+)?)(?:\s*(?:mm|nozzle))?$/i);
    if (!match)
        return trimmed;
    const numeric = Number(match[1]);
    return Number.isFinite(numeric) ? String(numeric) : trimmed;
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function compatibleProfileTier(name, bareName, modelCode, nozzle) {
    const hasModel = Boolean(modelCode && new RegExp(`@BBL\\s+${escapeRegExp(modelCode)}(?:\\s|$)`, "i").test(name));
    const hasNozzle = Boolean(nozzle && new RegExp(`(?:^|\\s|@)${escapeRegExp(nozzle)}\\s+nozzle(?:\\s|$)`, "i").test(name));
    if (modelCode && nozzle && name === `${bareName} @BBL ${modelCode} ${nozzle} nozzle`)
        return 0;
    if (hasModel && hasNozzle)
        return 1;
    if (modelCode && name === `${bareName} @BBL ${modelCode}`)
        return 2;
    if (hasModel)
        return 3;
    if (hasNozzle)
        return 4;
    if (name === bareName)
        return 5;
    return 6;
}
function compareCompatibleProfiles(a, b, bareName, modelCode, nozzle) {
    const tierDiff = compatibleProfileTier(a.name, bareName, modelCode, nozzle) - compatibleProfileTier(b.name, bareName, modelCode, nozzle);
    if (tierDiff !== 0)
        return tierDiff;
    const lenDiff = a.name.length - b.name.length;
    if (lenDiff !== 0)
        return lenDiff;
    return a.name.localeCompare(b.name);
}
function buildFilamentProfileIndex(profileFiles) {
    const byName = new Map();
    const baseNameByFilamentId = new Map();
    const entriesByFilamentId = new Map();
    for (const filePath of profileFiles) {
        try {
            const raw = fs.readFileSync(filePath, "utf8");
            const parsed = JSON.parse(raw);
            const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";
            const directFilamentId = typeof parsed?.filament_id === "string" ? parsed.filament_id.trim() : "";
            const inherits = typeof parsed?.inherits === "string" ? parsed.inherits.trim() : "";
            if (!name)
                continue;
            const entry = {
                name,
                filePath,
                data: parsed,
                inherits: inherits || null,
                directFilamentId: directFilamentId || null,
                instantiable: isProfileInstantiable(parsed, name),
                directCompatiblePrinters: parseCompatiblePrinters(parsed?.compatible_printers),
                compatiblePrinters: [],
            };
            byName.set(name, entry);
            if (directFilamentId) {
                const existing = baseNameByFilamentId.get(directFilamentId);
                if (!existing || (/@base$/i.test(name) && !/@base$/i.test(existing))) {
                    baseNameByFilamentId.set(directFilamentId, name);
                }
            }
        }
        catch {
            // Ignore malformed or non-profile JSON files.
        }
    }
    const resolveEffectiveFilamentId = (entry) => {
        const seen = new Set();
        let current = entry;
        while (current && !seen.has(current.name)) {
            seen.add(current.name);
            if (current.directFilamentId)
                return current.directFilamentId;
            current = current.inherits ? byName.get(current.inherits) : undefined;
        }
        return null;
    };
    const resolveEffectiveCompatiblePrinters = (entry) => {
        const seen = new Set();
        let current = entry;
        while (current && !seen.has(current.name)) {
            seen.add(current.name);
            if (current.directCompatiblePrinters.length > 0)
                return current.directCompatiblePrinters;
            current = current.inherits ? byName.get(current.inherits) : undefined;
        }
        return [];
    };
    for (const entry of byName.values()) {
        entry.compatiblePrinters = resolveEffectiveCompatiblePrinters(entry);
        const filamentId = resolveEffectiveFilamentId(entry);
        if (!filamentId)
            continue;
        const list = entriesByFilamentId.get(filamentId);
        if (list)
            list.push(entry);
        else
            entriesByFilamentId.set(filamentId, [entry]);
    }
    return { byName, baseNameByFilamentId, entriesByFilamentId };
}
function resolveFilamentProfileCandidates(index, trayInfoIdx, bambuModel, nozzleDiameter, h3c) {
    const normalizedId = trayInfoIdx.trim();
    const baseName = index.baseNameByFilamentId.get(normalizedId) || null;
    if (!baseName) {
        return { baseName: null, paths: [], resolution: "unresolved" };
    }
    const bareName = baseName.replace(/\s*@base$/i, "");
    const normalizedModel = bambuModel?.trim().toLowerCase();
    // Direct inventory and slice_stl use one uniform path unless a proposal specifies a hotend per filament.
    if (!h3c && normalizedModel === "h3c")
        h3c = { flow: "Standard", perFilament: false };
    const normalizedNozzle = normalizeFilamentNozzleDiameter(nozzleDiameter);
    const modelCode = normalizedModel ? FILAMENT_MODEL_CODES[normalizedModel] : undefined;
    const printerName = normalizedModel ? BAMBU_FILAMENT_PRINTER_NAMES[normalizedModel] : undefined;
    const targetPreset = printerName && normalizedNozzle ? `${printerName} ${normalizedNozzle} nozzle` : undefined;
    const modelPresetPattern = printerName
        ? new RegExp(`^${escapeRegExp(printerName)}\\s+\\d+(?:\\.\\d+)?\\s+nozzle$`)
        : undefined;
    const resolvedPaths = [];
    let resolution = "unresolved";
    // Both uniform and per-filament slicing check the stock diameter after resolving includes.
    // Only the latter asks Studio to select a Direct Drive variant for each spool.
    const printable = (entry) => {
        if (!h3c)
            return true;
        try {
            const flat = flattenByName(entry.name, index.byName);
            assertH3cFilamentPath([flat], [h3c.flow]);
            return !h3c.perFilament || (targetPreset && Array.isArray(flat.compatible_printers) && flat.compatible_printers.includes(targetPreset) &&
                Array.isArray(flat.filament_extruder_variant) && flat.filament_extruder_variant.includes("Direct Drive " + h3c.flow));
        }
        catch {
            return false;
        }
    };
    // Prefer instantiable profiles with the same effective filament_id whose
    // compatible_printers explicitly includes the requested Bambu printer (+ nozzle).
    // Shared family profiles (such as "@BBL X1C" for P1S/X1E or "@0.2 nozzle" /
    // "@BBL X1C 0.8 nozzle" for other nozzles) reach the printer through
    // compatible_printers rather than per-model filenames.
    if (printerName) {
        const matchingEntries = (index.entriesByFilamentId.get(normalizedId) ?? []).filter((entry) => {
            if (!entry.instantiable)
                return false;
            if (targetPreset)
                return entry.compatiblePrinters.includes(targetPreset) && printable(entry);
            return modelPresetPattern && entry.compatiblePrinters.some((cp) => modelPresetPattern.test(cp)) && printable(entry);
        });
        if (matchingEntries.length > 0) {
            matchingEntries.sort((a, b) => compareCompatibleProfiles(a, b, bareName, modelCode, normalizedNozzle));
            for (const entry of matchingEntries) {
                if (!resolvedPaths.includes(entry.filePath)) {
                    resolvedPaths.push(entry.filePath);
                }
            }
            resolution = targetPreset ? "exact-model-nozzle" : "model";
            return { baseName, paths: resolvedPaths, resolution };
        }
    }
    // A filename alone cannot establish flow compatibility.
    if (h3c?.perFilament)
        return { baseName, paths: [], resolution: "unresolved" };
    const candidateNames = [];
    if (modelCode && normalizedNozzle) {
        candidateNames.push(`${bareName} @BBL ${modelCode} ${normalizedNozzle} nozzle`);
    }
    if (modelCode) {
        candidateNames.push(`${bareName} @BBL ${modelCode}`);
    }
    candidateNames.push(bareName, baseName);
    // A filename may fill missing compatibility metadata. It cannot override an
    // explicit model/nozzle list, an unrelated filament ID or an abstract base.
    const byId = index.entriesByFilamentId.get(normalizedId) ?? [];
    for (const [candidateIndex, candidateName] of candidateNames.entries()) {
        const candidateEntry = index.byName.get(candidateName);
        if (!candidateEntry || resolvedPaths.includes(candidateEntry.filePath))
            continue;
        if (!candidateEntry.instantiable || !byId.includes(candidateEntry))
            continue;
        if (normalizedModel && candidateEntry.compatiblePrinters.length)
            continue;
        if (!printable(candidateEntry))
            continue;
        resolvedPaths.push(candidateEntry.filePath);
        if (resolution === "unresolved") {
            if (candidateIndex === 0 && modelCode && normalizedNozzle) {
                resolution = "exact-model-nozzle";
            }
            else if ((candidateIndex === 0 && modelCode && !normalizedNozzle) ||
                (candidateIndex === 1 && modelCode && normalizedNozzle)) {
                resolution = "model";
            }
            else {
                resolution = "generic";
            }
        }
    }
    return { baseName, paths: resolvedPaths, resolution };
}
function parseIntegerOrNull(value) {
    if (value === undefined || value === null || value === "")
        return null;
    const parsed = Number.parseInt(String(value), 10);
    return Number.isFinite(parsed) ? parsed : null;
}
function trayEntry(profiles, tray, ids, bambuModel, nozzleDiameter) {
    const observation = { serial: ids.serial, ams: ids.ams, unit: ids.amsId, local: ids.trayId, slot: ids.slot, external: ids.external };
    const identity = spoolIdentity(tray, observation, profiles.names);
    tray = inventorySpool(tray, observation);
    const trayInfoIdx = typeof tray?.tray_info_idx === "string" ? tray.tray_info_idx : null;
    const profileResolution = trayInfoIdx
        ? resolveFilamentProfileCandidates(profiles, trayInfoIdx, bambuModel, nozzleDiameter)
        : { baseName: null, paths: [], resolution: "unresolved" };
    const matchConfidence = profileResolution.resolution === "exact-model-nozzle" ? "high" :
        profileResolution.resolution === "model" ? "medium" :
            profileResolution.resolution === "generic" ? "low" :
                "none";
    const trayType = typeof tray?.tray_type === "string" ? tray.tray_type : null;
    const traySubBrands = typeof tray?.tray_sub_brands === "string" ? tray.tray_sub_brands : null;
    const trayColor = typeof tray?.tray_color === "string" ? tray.tray_color : null;
    const displayParts = [
        traySubBrands && traySubBrands !== trayType ? traySubBrands : null,
        trayType,
        trayColor ? `#${normalizeRgbColor(trayColor) ?? trayColor.replace(/^#/, "").slice(0, 6)}` : null,
    ].filter(Boolean);
    return {
        ams_id: ids.amsId,
        tray_id: ids.trayId,
        slot: ids.slot,
        state: ids.state,
        // Studio reads presence from the feed sensor alone, and so does the check before a print. A slot it sees as empty can
        // keep the last spool's details and state. One it sees, fully described, is loaded with or without a state.
        loaded: ids.present !== false && Boolean(trayInfoIdx) && (ids.state !== 0 || Boolean(ids.present && trayType && normalizeRgbColor(trayColor))),
        tray_info_idx: trayInfoIdx,
        tray_type: trayType,
        tray_sub_brands: traySubBrands,
        tray_color: trayColor,
        remain_percent: typeof tray?.remain === "number" && tray.remain >= 0 ? tray.remain : null,
        nozzle_temp_min: parseIntegerOrNull(tray?.nozzle_temp_min),
        nozzle_temp_max: parseIntegerOrNull(tray?.nozzle_temp_max),
        resolved_base_profile_name: profileResolution.baseName,
        resolved_profile_path: profileResolution.paths[0] || null,
        profile_resolution: profileResolution.resolution,
        match_confidence: matchConfidence,
        display_name: displayParts.length > 0 ? displayParts.join(" ") : "empty/unknown",
        label: ids.label ?? (ids.amsId !== null && ids.trayId !== null ? bambuTrayLabel(ids.amsId, ids.trayId) : null),
        spool_name: ids.present === false ? null : identity?.name ?? (trayType ? traySubBrands || trayType : null),
        ...(identity && ids.present !== false ? { nameSource: identity.nameSource } : {}),
        ...(ids.present !== false && taggedProfile(tray, observation) ? { profileSource: "rfid" } : {}),
        ...(ids.present !== false && spoolTag(tray) ? { spoolTag: spoolTag(tray) } : {}),
        profile_candidates: profileResolution.paths,
    };
}
/**
 * Dual nozzles have distinct external slots 254 and 255. A single nozzle uses
 * mapping 254 for either report format. A spool is loaded once the printer
 * knows its type (tray_type), as Bambu Studio shows it.
 */
function externalSpools(status, profiles, bambuModel, nozzleDiameter, serial) {
    const raw = status?.raw ?? status ?? {};
    const virtual = Array.isArray(raw?.vir_slot) ? raw.vir_slot : [];
    const dual = isDualNozzleModel(normalizeModel(status?.model) ?? bambuModel);
    // An H3C reports an external spool for each of its nine docks (247-255): always for a TPU285 hotend (even when unset),
    // and for a 1.75 mm dock when engaged with its external spool or bypassing an empty AMS-3H bay (decoded into dockTray).
    if ((normalizeModel(status?.model) ?? bambuModel) === "h3c") {
        const slots = new Set(decodeToolRack(raw)?.nozzles.flatMap(({ dockTray }) => dockTray !== undefined && isH3cExternal(dockTray) ? [dockTray] : []));
        return [...slots].flatMap((slot) => {
            const tray = h3cExternalSpool(raw, slot);
            if (!tray)
                return [];
            const known = [tray.tray_type, tray.tray_info_idx].every(value => typeof value === "string" && value.trim() !== "");
            return [{ ...trayEntry(profiles, tray, { amsId: slot, trayId: 0, slot, external: true, serial, state: known ? 1 : 0, label: h3cTrayLabel(slot) }, bambuModel, nozzleDiameter),
                    loaded: known, present: true }];
        });
    }
    // X1C 01.12 can label its only virtual spool 255 even though tray_now and
    // print_3mf both use 254. Never borrow a legacy tray for a missing nozzle.
    if (!dual && virtual.length > 1)
        return [];
    const spools = virtual.flatMap(tray => {
        const id = trayIdNumber(tray?.id);
        if ((id !== 254 && id !== 255) || !reportedAt(virtual, id))
            return [];
        return [{ slot: dual ? id : 254, tray }];
    });
    if (!dual && !virtual.length && raw?.vt_tray && typeof raw.vt_tray === "object")
        spools.push({ slot: 254, tray: raw.vt_tray });
    return spools.map(({ slot, tray }) => {
        const known = typeof tray?.tray_type === "string" && tray.tray_type.trim() !== "";
        // Dual-nozzle printers: 255 feeds the right (main) nozzle and 254 the left.
        const label = !dual ? "External" : slot === 255 ? "Right external" : "Left external";
        const entry = trayEntry(profiles, tray, { amsId: slot, trayId: 0, slot, external: true, serial, state: known ? 1 : 0, label }, bambuModel, nozzleDiameter);
        return { ...entry, loaded: known };
    });
}
function normalizePrinterFilamentInventory(status, profiles, bambuModel, nozzleDiameter, nozzleVolumeType, serial) {
    const rawAms = status?.raw?.ams || status?.ams || {};
    const rack = (normalizeModel(status?.model) ?? bambuModel) === "h3c";
    const profileModel = rack ? "h3c" : bambuModel;
    // An empty dock can retain product and colour from the removed spool.
    // Older reports lacking a presence mask still use their tray state.
    const present = rack && rawAms.tray_exist_bits !== undefined ? rackBits(rawAms.tray_exist_bits) ?? 0n : undefined;
    const active = activeFeed({ ...(status?.raw ?? status), ams: rawAms }, status?.model ?? bambuModel);
    const trayNow = active?.slot ?? null;
    const trays = [];
    for (const { amsId, trayId, slot, tray, present: sensed } of amsTrayRows(rawAms, rack)) {
        const state = present !== undefined && !(present & (1n << BigInt(slot))) ? 0 : parseIntegerOrNull(tray?.state) ?? 0;
        trays.push(trayEntry(profiles, tray, { amsId, trayId, slot, state, serial, ams: rawAms, present: sensed }, profileModel, nozzleDiameter));
    }
    const loadedTrays = trays.filter((tray) => tray.loaded);
    // An H3C tool can belong to a dock's external feeder instead of its AMS slot.
    // Match by physical dock first. Keep every spool and its profile in the inventory.
    const tools = rack ? reportedTools(status?.raw ?? {}, "h3c") : [];
    const diameter = Number(normalizeFilamentNozzleDiameter(nozzleDiameter ?? DEFAULT_NOZZLE_DIAMETER));
    const flow = rack && resolveNozzleVolumeType(nozzleVolumeType) === "High Flow" ? "highflow" : "standard";
    const compatible = loadedTrays.filter(tray => {
        if (!tray.resolved_profile_path)
            return false;
        const tool = tools.find(t => tray.tray_id !== null && t.dock === tray.tray_id + 1);
        return !tool || (tool.slot === tray.slot && tool.flow === flow && Math.abs(tool.diameterMm - diameter) <= 0.0001);
    });
    const recommendedTray = compatible.find(tray => tray.slot === trayNow) ||
        compatible[0] ||
        null;
    const recommendedReason = recommendedTray?.slot === trayNow
        ? "current AMS slot with resolved slicer profile"
        : recommendedTray
            ? "first loaded AMS slot with resolved slicer profile"
            : null;
    const allProfilePaths = Array.from(new Set(compatible
        .map((tray) => tray.resolved_profile_path)
        .filter((candidate) => Boolean(candidate))));
    const emptySlots = trays.filter((tray) => !tray.loaded).length;
    const resolvedProfileSlots = loadedTrays.filter((tray) => tray.resolved_profile_path).length;
    // Keep the external slot explicit when each dock or nozzle has its own feed.
    const currentSlot = active?.external && !active.dual && !active.rack ? null : trayNow;
    const currentSource = !active ? null : active.external ? "external" : "ams";
    return {
        current_slot: currentSlot,
        current_source: currentSource,
        summary: {
            loaded_slots: loadedTrays.length,
            resolved_profile_slots: resolvedProfileSlots,
            unresolved_loaded_slots: loadedTrays.length - resolvedProfileSlots,
            empty_slots: emptySlots,
            current_slot: currentSlot,
            current_source: currentSource,
            recommended_slot: recommendedTray?.slot ?? null,
            recommended_reason: recommendedReason,
        },
        trays,
        recommended: recommendedTray
            ? {
                slot: recommendedTray.slot,
                tray_info_idx: recommendedTray.tray_info_idx,
                tray_type: recommendedTray.tray_type,
                resolved_profile_path: recommendedTray.resolved_profile_path,
                load_filaments: recommendedTray.resolved_profile_path,
                reason: recommendedReason ?? "resolved slicer profile",
            }
            : null,
        load_filaments_all: allProfilePaths.length > 0 ? allProfilePaths.join(";") : null,
    };
}
/**
 * Normalize a hex color string to lowercase 6-char RGB (drop leading "#"
 * and any trailing alpha bytes). Returns null if the input doesn't look
 * like a hex color.
 *
 * Bambu mixes formats: 3MF project_settings stores `#FFFFFF` or
 * `#FF911A80` (RGB or RGBA with leading #). AMS push_status reports
 * `FFFFFFFF` (RGBA without #). Comparing alpha is risky -- the same
 * filament can show up as `#000000` in one place and `000000FF` in
 * another. RGB-only is the right key.
 */
function normalizeRgbColor(color) {
    if (!color)
        return null;
    const hex = color.replace(/^#/, "").toLowerCase();
    if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/.test(hex))
        return null;
    return hex.slice(0, 6);
}
/**
 * The nozzle each project filament was sliced for. An H3C dock feeds only its own tool, so Bambu Studio's Send dialog bars
 * every dock with another diameter or flow before it compares colours (v02.09.02.65 SelectMachine.cpp passes
 * NozzleMatchWeight::Require to DevMapping.cpp).
 */
async function slicedRackNozzles(filePath, options) {
    const file = await inspectPrintFile(filePath, { ...options, model: "h3c" });
    return position => ({ nozzle: slicedNozzle(file, position), group: file.filamentNozzleGroups[position], material: file.filamentTypes[position] });
}
/** `hotends`: what each filament was sliced for, matched to the dock's verified tool. Only for printers whose feeds have fixed tools. */
function resolveAmsSlotsFromRequirements(requirements, inventory, hotends) {
    const matches = [];
    const missing = [];
    const amsSlots = [];
    // A print without a confirmation picker can only use the requested colour, or an unambiguous single product.
    // A missing colour on a spool is not a wildcard. Each H3C group has one specific material and one fixed tool.
    const items = requirements.filaments;
    const groups = new Map();
    const groupOf = (position) => hotends?.(position).group ?? position;
    for (const item of items) {
        const group = groupOf(item.filamentPosition);
        groups.set(group, [...(groups.get(group) ?? []), item]);
    }
    const order = dockOrder(items.map(item => hotends?.(item.filamentPosition).nozzle));
    const pairs = [];
    const unavailable = new Map();
    // Studio's send dialog never maps a spool that a person must load by itself. It leaves that choice to them, with a warning.
    const byHand = new Map();
    const claimedSlots = new Set();
    for (const [group, members] of groups) {
        const colours = new Set(members.flatMap(item => normalizeRgbColor(item.color) ?? []));
        const pool = inventory.trays.filter(tray => tray.loaded && tray.slot !== null && !claimedSlots.has(tray.slot)
            && members.every(item => item.tray_info_idx && item.tray_info_idx === tray.tray_info_idx));
        const usable = pool.filter(tray => !hotends || (!tray.hardwareIssue && normalizeRgbColor(tray.tray_color) && members.every(item => {
            const need = hotends(item.filamentPosition);
            return tray.tray_type?.trim().toUpperCase() === need.material && dockFits(tray.tool, need.nozzle);
        })));
        const fitting = usable.map(tray => ({ group, tray,
            exact: colours.size === 1 && colours.has(normalizeRgbColor(tray.tray_color) ?? ""),
        })).filter(pair => pair.exact || !colours.size || pool.length === 1);
        const choices = fitting.filter(({ tray }) => !tray.manualFeedNote);
        const manual = fitting.find(({ tray }) => tray.manualFeedNote);
        if (manual)
            byHand.set(group, manual.tray);
        if (!choices.length) {
            const exhausted = inventory.trays.some(tray => tray.slot !== null && claimedSlots.has(tray.slot)
                && tray.tray_info_idx === members[0].tray_info_idx);
            unavailable.set(group, usable.length ? "color_mismatch" : exhausted ? "exhausted" : "no_loaded_match");
        }
        else if (hotends) {
            pairs.push(...choices);
        }
        else {
            // Other printers keep sequential matching, including their last remaining SKU fallback.
            const choice = choices.find(pair => pair.exact) ?? choices[0];
            claimedSlots.add(choice.tray.slot);
            pairs.push(choice);
        }
    }
    const selected = hotends
        ? matchDocks(pairs.sort((a, b) => Number(b.exact) - Number(a.exact) || order(a.tray.tool, b.tray.tool)))
        : new Map(pairs.map(({ group, tray }) => [group, tray]));
    for (const item of items) {
        const group = groupOf(item.filamentPosition);
        const tray = selected.get(group);
        const id = { filament_position: item.filamentPosition, tray_info_idx: item.tray_info_idx };
        if (!item.tray_info_idx || !tray || tray.slot === null) {
            const manual = byHand.get(group);
            if (manual)
                missing.push({ ...id, required_color: item.color ?? null, reason: "manual_feed", slot: manual.slot, note: manual.manualFeedNote });
            else
                missing.push({ ...id, required_color: item.color ?? null,
                    reason: !item.tray_info_idx ? "no_sku" : unavailable.get(group) ?? "exhausted" });
            continue;
        }
        amsSlots.push(tray.slot);
        matches.push({ ...id, tray_info_idx: item.tray_info_idx, slot: tray.slot, matched_color: tray.tray_color ?? null,
            match_strategy: pairs.some(pair => pair.group === group && pair.tray === tray && pair.exact) ? "color" : "sku-only" });
    }
    return { ams_slots: amsSlots, matches, missing };
}
function extractPrinterDiagnostics(status) {
    const raw = status?.raw && typeof status.raw === "object" ? status.raw : {};
    const diagnosticFields = {};
    for (const [key, value] of Object.entries(raw)) {
        if (/(hms|error|fail|warn)/i.test(key)) {
            diagnosticFields[key] = value;
        }
    }
    return {
        connected: Boolean(status?.connected),
        serial: status?.serial ?? null,
        printer_status: status?.status ?? null,
        active_error: raw.print_error ??
            raw.print_error_code ??
            raw.mc_print_error_code ??
            raw.fail_reason ??
            null,
        hms: raw.hms ?? raw.hms_info ?? raw.hms_list ?? null,
        diagnostic_fields: diagnosticFields,
    };
}
/** Parse "#RRGGBB;#RRGGBB" (leading '#' optional) into positional slot colours. */
function parseFilamentColours(value) {
    const colours = value.split(";").map((c) => c.trim()).filter(Boolean)
        .map((c) => (c.startsWith("#") ? c : `#${c}`).toUpperCase());
    for (const c of colours) {
        if (!/^#[0-9A-F]{6}([0-9A-F]{2})?$/.test(c)) {
            throw new Error(`Invalid filament colour "${c}"; expected #RRGGBB.`);
        }
    }
    if (colours.length === 0)
        throw new Error("filament_colours must list at least one colour.");
    return colours;
}
/** Never let a saved model follow a different printer or treat an inferred monitor as bad input. */
function optionalBambuModelHint(value, serial, configured) {
    if (value !== undefined && typeof value !== "string")
        throw new Error("bambu_model must be a string.");
    const name = statusOnlyPrinterName(serial, configured);
    if (name)
        throw new Error(`Bambu Lab ${name} feeds are unavailable for slicing. Check get_printer_status for the printer's report.`);
    const requested = (value?.trim() || configured || "").trim().toLowerCase();
    return requested ? validateBambuModel(requested) : undefined;
}
function validateBambuModel(model) {
    const normalized = model.trim().toLowerCase();
    if (isStatusOnlyModel(normalized))
        throw new Error(statusOnlyModelValueMessage(normalized));
    if (!VALID_BAMBU_MODELS.includes(normalized)) {
        throw new Error(`Invalid bambu_model: "${model}". Valid models: ${VALID_BAMBU_MODELS.join(", ")}`);
    }
    return normalized;
}
function resolveBedTypeWithSource(argsBedType) {
    const explicit = argsBedType?.trim();
    const envBed = process.env.BED_TYPE?.trim();
    const bedType = (explicit || envBed || "textured_plate").toLowerCase();
    if (!VALID_BED_TYPES.includes(bedType)) {
        throw new Error(`Invalid bed_type: "${bedType}". Valid types: ${VALID_BED_TYPES.join(", ")}`);
    }
    const source = explicit ? "bed_type argument" : envBed ? "BED_TYPE environment variable" : "default";
    return { bedType, source };
}
function resolveBedType(argsBedType) {
    return resolveBedTypeWithSource(argsBedType).bedType;
}
function resolveBambuStudioCliBedType(argsBedType) {
    const bedType = resolveBedType(argsBedType);
    if (!VALID_BAMBUSTUDIO_CLI_BED_TYPES.includes(bedType)) {
        throw new Error(`BambuStudio CLI bed_type "${bedType}" is not one of: ${VALID_BAMBUSTUDIO_CLI_BED_TYPES.join(", ")}`);
    }
    return bedType;
}
// Slicer configuration (defaults to bambustudio)
const DEFAULT_SLICER_TYPE = process.env.SLICER_TYPE || "bambustudio";
const DEFAULT_SLICER_PROFILE = process.env.BAMBU_SLICER_PROFILE || process.env.SLICER_PROFILE || "";
const DEFAULT_TEMPLATE_3MF_PATH = process.env.BAMBU_TEMPLATE_3MF_PATH || "";
const DEFAULT_TEMPLATE_DIR = process.env.BAMBU_TEMPLATE_DIR ||
    path.join(process.env.HOME || process.cwd(), "Sync", "bambu", "templates");
const SLICER_SCHEMA_VALUES = [
    ...SLICER_TYPES,
    "fulu-orca",
    "fulu-orcaslicer",
    "orca-studio",
    "orca-bambulab",
];
function firstExistingPath(paths, fallback) {
    return paths.find((candidate) => fs.existsSync(candidate)) || fallback;
}
function defaultSlicerPathFor(slicerType) {
    if (slicerType === "orcaslicer" || slicerType === "orcaslicer-bambulab") {
        if (process.platform === "darwin") {
            return firstExistingPath([
                "/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer",
                "/Applications/Orca Studio.app/Contents/MacOS/Orca Studio",
                "/Applications/OrcaSlicer-BMCU.app/Contents/MacOS/OrcaSlicer",
            ], "/Applications/OrcaSlicer.app/Contents/MacOS/OrcaSlicer");
        }
        if (process.platform === "win32") {
            return "C:\\Program Files\\OrcaSlicer\\OrcaSlicer.exe";
        }
        return "OrcaSlicer";
    }
    if (slicerType === "bambustudio") {
        if (process.env.BAMBU_STUDIO_PATH) {
            return process.env.BAMBU_STUDIO_PATH;
        }
        if (process.platform === "darwin") {
            return "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio";
        }
        if (process.platform === "win32") {
            return "C:\\Program Files\\Bambu Studio\\bambu-studio.exe";
        }
        return "BambuStudio";
    }
    return slicerType;
}
function resolveSlicerConfig(args) {
    const slicerType = normalizeSlicerType(String(args?.slicer_type || DEFAULT_SLICER_TYPE));
    const slicerPath = slicerType === "orca-slicer-api" ? "" : String(args?.slicer_path || process.env.SLICER_PATH || defaultSlicerPathFor(slicerType));
    const slicerProfile = String(args?.slicer_profile || DEFAULT_SLICER_PROFILE);
    return { slicerType, slicerPath, slicerProfile };
}
function parseBooleanEnv(rawValue, fallback) {
    if (rawValue === undefined)
        return fallback;
    const value = rawValue.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(value))
        return true;
    if (["0", "false", "no", "off"].includes(value))
        return false;
    return fallback;
}
// Someone confirming a hardware action may have to walk to the printer, so the
// SDK's 60-second request default is too short for human confirmation.
const DEFAULT_CONFIRMATION_TIMEOUT_MS = 600000;
const MIN_CONFIRMATION_TIMEOUT_MS = 1000;
const MAX_CONFIRMATION_TIMEOUT_MS = 3600000;
/** Out-of-range values fall back to the default; Node clamps huge timer delays to 1 ms. */
function parseConfirmationTimeout(value) {
    const parsed = Number(value?.trim() || NaN);
    return Number.isInteger(parsed) && parsed >= MIN_CONFIRMATION_TIMEOUT_MS && parsed <= MAX_CONFIRMATION_TIMEOUT_MS
        ? parsed
        : DEFAULT_CONFIRMATION_TIMEOUT_MS;
}
function describeDuration(ms) {
    return ms >= 60000 ? `${Math.round(ms / 6000) / 10} minute(s)` : `${Math.round(ms / 100) / 10} second(s)`;
}
function isElicitationTimeout(error) {
    return error?.code === ErrorCode.RequestTimeout;
}
/** Only a missing method or capability means the client cannot show the prompt. */
function isElicitationUnsupported(error) {
    const message = String(error?.message ?? error);
    return error?.code === ErrorCode.MethodNotFound || error?.code === ErrorCode.InvalidRequest ||
        /does not support (form |url )?elicitation/i.test(message);
}
function parsePort(value, fallback) {
    if (!value)
        return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error(`Invalid MCP_HTTP_PORT value: ${value}`);
    }
    return parsed;
}
function normalizePath(pathValue) {
    const value = (pathValue ?? "/mcp").trim();
    if (!value)
        return "/mcp";
    return value.startsWith("/") ? value : `/${value}`;
}
function parseCsvEnv(value) {
    if (!value)
        return new Set();
    return new Set(value.split(",").map((e) => e.trim()).filter((e) => e.length > 0));
}
async function resolveSlicerProfilePath(requestedProfile, templatePath, tempDir) {
    if (requestedProfile) {
        return requestedProfile;
    }
    if (templatePath) {
        return resolveTemplateSlicerProfilePath(templatePath, tempDir);
    }
    return undefined;
}
async function resolveTemplateSlicerProfilePath(templatePath, tempDir) {
    const extension = path.extname(templatePath).toLowerCase();
    if (extension === ".3mf") {
        return extractBambuTemplateSettings(templatePath, tempDir);
    }
    if (extension === ".json" || extension === ".config") {
        return templatePath;
    }
    throw new Error(`Template profile must be a .3mf, .json, or .config file: ${templatePath}`);
}
/** inspect_print_file's preview: drawn from the snapshot's own bytes, refused if they aren't the inspected ones. */
async function previewOfSnapshot(snapshot, plateIndex, sha256) {
    const bytes = await fs.promises.readFile(snapshot);
    if (createHash("sha256").update(bytes).digest("hex") !== sha256)
        throw new Error("The file changed while it was being inspected; nothing was previewed.");
    let gcode, projectColours;
    if (snapshot.toLowerCase().endsWith(".3mf")) {
        const archive = inspectSafe3mfEntries(bytes);
        const entry = await archive.read(`Metadata/plate_${plateIndex + 1}.gcode`);
        if (!entry)
            return undefined;
        gcode = entry.toString("utf8");
        const settings = await archive.read("Metadata/project_settings.config");
        if (settings) {
            try {
                const parsed = JSON.parse(settings.toString("utf8"));
                if (Array.isArray(parsed?.filament_colour))
                    projectColours = parsed.filament_colour;
            }
            catch { /* colours fall back to the G-code header */ }
        }
    }
    else
        gcode = bytes.toString("utf8");
    const preview = await previewPrintFile({ gcode, ...(projectColours ? { projectColours } : {}) });
    return preview ? { ...preview, artifact_sha256: sha256, plate_index: plateIndex } : undefined;
}
/**
 * The slice's arguments change a resolved process: an explicit value (layer height, walls, infill, supports), or a
 * quality or strength other than standard. Invalid values throw, as slice_stl's own parsing does.
 */
function changesProcess(args) {
    // slice_stl's own validation of these values (quality, strength, layer height, walls, infill, supports).
    const nozzle = Number(args.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
    parseProcessOverrides(withPrintQuality(args, nozzle), nozzle);
    return ["process_intent", "layer_height", "wall_loops", "sparse_infill_density", "enable_support", "support_type", "support_threshold_angle"].some(key => args[key] !== undefined)
        || (args.quality !== undefined && args.quality !== "standard") || (args.strength !== undefined && args.strength !== "standard");
}
function hasExplicitSlicerProfile(args) {
    return typeof args?.slicer_profile === "string" && args.slicer_profile.trim().length > 0;
}
/**
 * A 3MF that carries its own process (a designer's project) as its slicing template, when the call names
 * no profile or template of its own. A configured default profile or template must not replace the
 * designer's layer height, walls and infill; the machine still comes from the chosen printer preset.
 */
/** The template this call names: template_name (resolved by the caller) or template_3mf_path. */
function namedTemplatePath(args, fromName) {
    return fromName || (typeof args?.template_3mf_path === "string" && args.template_3mf_path.trim() ? String(args.template_3mf_path) : undefined);
}
async function ownProcessTemplate(args, modelPath, requestedTemplatePath) {
    if (hasExplicitSlicerProfile(args) || requestedTemplatePath || !modelPath.toLowerCase().endsWith(".3mf"))
        return undefined;
    return await hasBambuProjectSettings(modelPath) ? modelPath : undefined;
}
async function resolveTemplateFirstSlicerProfilePath(args, configuredProfile, template3mfPath, tempDir) {
    if (hasExplicitSlicerProfile(args)) {
        return configuredProfile || undefined;
    }
    if (template3mfPath) {
        return resolveTemplateSlicerProfilePath(template3mfPath, tempDir);
    }
    return configuredProfile || undefined;
}
function readRuntimeConfig() {
    const rawTransport = process.env.MCP_TRANSPORT?.trim().toLowerCase();
    const transport = rawTransport === "streamable-http" || rawTransport === "http"
        ? "streamable-http"
        : "stdio";
    return {
        transport,
        httpHost: process.env.MCP_HTTP_HOST?.trim() || "127.0.0.1",
        httpPort: parsePort(process.env.MCP_HTTP_PORT, 3000),
        httpPath: normalizePath(process.env.MCP_HTTP_PATH),
        statefulSession: parseBooleanEnv(process.env.MCP_HTTP_STATEFUL, true),
        enableJsonResponse: parseBooleanEnv(process.env.MCP_HTTP_JSON_RESPONSE, true),
        allowedOrigins: parseCsvEnv(process.env.MCP_HTTP_ALLOWED_ORIGINS),
        blenderBridgeCommand: process.env.BLENDER_MCP_BRIDGE_COMMAND?.trim() || undefined,
        ffmpegPath: process.env.FFMPEG_PATH?.trim() || undefined,
        allowExecutableArg: parseBooleanEnv(process.env.MCP_ALLOW_EXECUTABLE_ARG, false),
        allowBridgeCommandArg: parseBooleanEnv(process.env.MCP_ALLOW_BRIDGE_COMMAND_ARG, false),
    };
}
function expandUserPath(rawPath) {
    const trimmed = rawPath.trim();
    if (trimmed === "~") {
        return process.env.HOME || trimmed;
    }
    if (trimmed.startsWith("~/")) {
        return path.join(process.env.HOME || "", trimmed.slice(2));
    }
    return path.resolve(trimmed);
}
function readableFilePathFromString(value) {
    if (!value.trim() || value.includes("\n") || value.includes("\r")) {
        return undefined;
    }
    const candidate = expandUserPath(value);
    try {
        return fs.statSync(candidate).isFile() ? candidate : undefined;
    }
    catch {
        return undefined;
    }
}
function looksLikeGcodeFilePath(value) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes("\n") || trimmed.includes("\r")) {
        return false;
    }
    return (trimmed.startsWith("/") ||
        trimmed.startsWith("./") ||
        trimmed.startsWith("../") ||
        trimmed.startsWith("~/") ||
        trimmed.includes("\\") ||
        /\.(gcode|gco|gc)$/i.test(trimmed));
}
function requireReadableFilePath(rawPath, label) {
    const candidate = expandUserPath(rawPath);
    try {
        if (!fs.statSync(candidate).isFile()) {
            throw new Error(`${label} is not a file: ${candidate}`);
        }
    }
    catch (error) {
        if (error.message.startsWith(`${label} is not a file:`)) {
            throw error;
        }
        throw new Error(`${label} does not exist or is not readable: ${candidate}`);
    }
    return candidate;
}
function writeGcodeContentToTempFile(filename, gcode) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
    const cleanupDir = fs.mkdtempSync(path.join(TEMP_DIR, "upload-gcode-"));
    const safeName = path.basename(filename.replace(/^\/+/, "")) || "upload.gcode";
    const filePath = path.join(cleanupDir, safeName);
    fs.writeFileSync(filePath, gcode);
    return { filePath, cleanupDir };
}
function resolveUploadGcodeSource(args) {
    const gcodePath = args.gcode_path !== undefined ? String(args.gcode_path) : "";
    const gcode = args.gcode !== undefined ? String(args.gcode) : "";
    if (gcodePath && gcode) {
        throw new Error("Provide either gcode_path or gcode, not both.");
    }
    if (gcodePath) {
        return { filePath: requireReadableFilePath(gcodePath, "gcode_path") };
    }
    if (!gcode) {
        throw new Error("Missing required parameter: gcode or gcode_path");
    }
    const detectedPath = readableFilePathFromString(gcode);
    if (detectedPath) {
        return { filePath: detectedPath };
    }
    if (looksLikeGcodeFilePath(gcode)) {
        throw new Error("gcode looks like a local G-code path, but the file is not readable. " +
            "Pass readable gcode_path or literal G-code content.");
    }
    return writeGcodeContentToTempFile(String(args.filename), gcode);
}
const BAMBU_NETWORK_PRINT_METHODS = [
    "start_print",
    "start_local_print",
    "start_local_print_with_record",
    "start_send_gcode_to_sdcard",
    "start_sdcard_print",
];
function resolveBambuNetworkPrintMethod(rawMethod, connectionType) {
    const defaultMethod = connectionType === "lan" ? "start_local_print" : "start_print";
    const method = (rawMethod || defaultMethod).trim();
    if (!BAMBU_NETWORK_PRINT_METHODS.includes(method)) {
        throw new Error(`Invalid bambu_network_method: "${method}". Valid methods: ${BAMBU_NETWORK_PRINT_METHODS.join(", ")}`);
    }
    return method;
}
function toBridgeMethod(method) {
    return `net.${method}`;
}
function stringifyBridgeJson(value) {
    if (value === undefined || value === null)
        return undefined;
    if (typeof value === "string")
        return value;
    return JSON.stringify(value);
}
function nativeAmsMapping2(mapping, dualNozzle = false, rack = false) {
    if (!mapping || mapping.length === 0)
        return undefined;
    return JSON.stringify(mapping.map((value) => rack && value >= 0 ? h3cRackSlot(value) : bridgeAmsMapping2Entry(value, dualNozzle)));
}
function redactPrintParams(params) {
    return {
        ...params,
        password: params.password ? "[redacted]" : "",
    };
}
function parseLooseSlicerConfig(content) {
    try {
        return JSON.parse(content);
    }
    catch {
        const config = {};
        for (const line of content.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";"))
                continue;
            const separatorIndex = trimmed.indexOf("=");
            if (separatorIndex === -1)
                continue;
            const key = trimmed.slice(0, separatorIndex).trim();
            const value = trimmed.slice(separatorIndex + 1).trim();
            if (key) {
                config[key] = value;
            }
        }
        return config;
    }
}
function summarizeSliceSettings(config) {
    return {
        printer_settings_id: typeof config.printer_settings_id === "string" ? config.printer_settings_id : null,
        default_print_profile: typeof config.default_print_profile === "string" ? config.default_print_profile : null,
        default_filament_profile: Array.isArray(config.default_filament_profile)
            ? config.default_filament_profile
            : typeof config.default_filament_profile === "string"
                ? [config.default_filament_profile]
                : [],
        filament_settings_id: Array.isArray(config.filament_settings_id)
            ? config.filament_settings_id.filter((value) => typeof value === "string" && value.length > 0)
            : [],
        filament_type: Array.isArray(config.filament_type)
            ? config.filament_type.filter((value) => typeof value === "string" && value.length > 0)
            : [],
        inherits: typeof config.inherits === "string" ? config.inherits : null,
        print_settings_id: typeof config.print_settings_id === "string" ? config.print_settings_id : null,
        compatible_printers: Array.isArray(config.compatible_printers)
            ? config.compatible_printers.filter((value) => typeof value === "string" && value.length > 0)
            : [],
        layer_height: config.layer_height !== undefined && config.layer_height !== null
            ? Number(config.layer_height)
            : null,
        first_layer_height: config.initial_layer_print_height !== undefined && config.initial_layer_print_height !== null
            ? Number(config.initial_layer_print_height)
            : config.first_layer_height !== undefined && config.first_layer_height !== null
                ? Number(config.first_layer_height)
                : null,
        sparse_infill_density: config.sparse_infill_density !== undefined && config.sparse_infill_density !== null
            ? String(config.sparse_infill_density)
            : null,
        wall_loops: config.wall_loops !== undefined && config.wall_loops !== null
            ? Number(config.wall_loops)
            : null,
        top_shell_layers: config.top_shell_layers !== undefined && config.top_shell_layers !== null
            ? Number(config.top_shell_layers)
            : null,
        bottom_shell_layers: config.bottom_shell_layers !== undefined && config.bottom_shell_layers !== null
            ? Number(config.bottom_shell_layers)
            : null,
        brim_width: config.brim_width !== undefined && config.brim_width !== null
            ? Number(config.brim_width)
            : null,
        support_enabled: config.enable_support !== undefined
            ? String(config.enable_support) === "1" || String(config.enable_support).toLowerCase() === "true"
            : config.support_enabled !== undefined
                ? Boolean(config.support_enabled)
                : null,
        support_type: typeof config.support_type === "string" ? config.support_type : null,
        bed_type: typeof config.curr_bed_type === "string"
            ? config.curr_bed_type
            : typeof config.bed_type === "string"
                ? config.bed_type
                : null,
        nozzle_temperature: Array.isArray(config.nozzle_temperature)
            ? config.nozzle_temperature
            : config.nozzle_temperature !== undefined
                ? [config.nozzle_temperature]
                : [],
    };
}
function sanitizeTemplateName(templateName) {
    return templateName
        .trim()
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "")
        .replace(/\s+/g, "_")
        .replace(/[^A-Za-z0-9/_-]/g, "_");
}
function scanTemplateRegistry(templateDir) {
    if (!fs.existsSync(templateDir)) {
        return [];
    }
    const allowedExtensions = new Set([".3mf", ".json", ".config"]);
    const entries = [];
    const stack = [templateDir];
    while (stack.length > 0) {
        const currentDir = stack.pop();
        for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
            const fullPath = path.join(currentDir, entry.name);
            if (entry.isDirectory()) {
                stack.push(fullPath);
                continue;
            }
            const extension = path.extname(entry.name).toLowerCase();
            if (!allowedExtensions.has(extension)) {
                continue;
            }
            const relativePath = path.relative(templateDir, fullPath);
            const templateName = relativePath
                .replace(/\\/g, "/")
                .replace(/(\.gcode)?\.3mf$/i, "")
                .replace(/\.(json|config)$/i, "");
            entries.push({
                name: templateName,
                path: fullPath,
                source_type: extension === ".3mf" ? "3mf" : extension === ".json" ? "json" : "config",
                relative_path: relativePath,
            });
        }
    }
    return entries.sort((a, b) => a.name.localeCompare(b.name));
}
if (!fs.existsSync(TEMP_DIR)) {
    fs.mkdirSync(TEMP_DIR, { recursive: true });
}
class BambuPrinterMCPServer {
    async sliceForPrint(...args) {
        const output = await this.stlManipulator.sliceSTLWithResult(...args);
        const signal = args[6]?.signal;
        const client = this.server.getClientCapabilities()?.elicitation;
        const canAsk = !!client && ("form" in client || Object.keys(client).length === 0);
        return reviewAutoSlice(output, canAsk ? params => this.server.elicitInput(params, { timeout: this.confirmationTimeoutMs, ...(signal ? { signal } : {}) }) : undefined);
    }
    constructor() {
        this.cad = new CadEngine({ outputRoots: [TEMP_DIR, ...(process.env.CAD_OUTPUT_DIRS?.split(path.delimiter).filter(Boolean) ?? [])] });
        this.blender = new BlenderMcpBridge();
        this.fusion = new FusionMcpBridge();
        // Downloads and installer output are staged in this server's own temporary folder.
        this.blenderSetup = new BlenderAddonSetup(() => this.blenderAddonHandshake(), { ...defaultSetupSystem, tmp: TEMP_DIR });
        this.fusionSetup = new FusionAddinSetup(() => addinAddress().port, FUSION_MCP_DEFAULT_ARGS, { ...defaultSetupSystem, tmp: TEMP_DIR });
        this.shuttingDown = false;
        this.confirmationTimeoutMs = parseConfirmationTimeout(process.env.BAMBU_CONFIRMATION_TIMEOUT_MS);
        this.elicitedGuidanceCache = new Map();
        this.pendingGuidanceElicitations = new Map();
        this.guidanceCacheGenerations = new Map();
        this.runtimeConfig = readRuntimeConfig();
        this.server = new Server(SERVER_INFO, {
            capabilities: {
                prompts: {},
                resources: {},
                tools: {}
            },
            instructions: inDesignWorker ? "Use the design pass instructions. Read design_guidance by topic and cad_materials help by operation as needed." : SERVER_INSTRUCTIONS + PRINT_EVIDENCE_GUIDANCE + (CAD_ENABLED ? " For headless dimensioned designs and parameter edits, read the cad_design prompt before using cad_run." : "")
        });
        const mqttBroker = resolveMqttBrokerConfig();
        const mqttTarget = mqttBroker.host || mqttBroker.port !== undefined || mqttBroker.ca !== undefined
            ? (targetHost) => (isConfiguredDefaultHost(targetHost, DEFAULT_HOST)
                ? {
                    host: mqttBroker.host || targetHost,
                    ...(mqttBroker.port !== undefined ? { port: mqttBroker.port } : {}),
                    ...(mqttBroker.ca !== undefined ? { ca: mqttBroker.ca } : {}),
                }
                : undefined)
            : undefined;
        this.bambu = new BambuImplementation(async (message) => {
            try {
                const response = await this.server.elicitInput({
                    mode: "form",
                    message,
                    requestedSchema: {
                        type: "object",
                        properties: { confirmed: { type: "boolean", title: "I checked the printer and confirm this operation", default: false } },
                        required: ["confirmed"],
                    },
                }, { timeout: this.confirmationTimeoutMs });
                if (response.action === "accept" && response.content?.confirmed !== true) {
                    throw new Error("Hardware confirmation checkbox was not checked. Check it only after inspecting the printer, or cancel. No command was sent.");
                }
                return response.action === "accept" && response.content?.confirmed === true;
            }
            catch (error) {
                if (isElicitationTimeout(error)) {
                    throw new Error(`No hardware confirmation within ${describeDuration(this.confirmationTimeoutMs)}; nothing was sent to the printer. Retry when someone can check the printer, or raise BAMBU_CONFIRMATION_TIMEOUT_MS.`);
                }
                if (isElicitationUnsupported(error)) {
                    throw new Error("Human hardware confirmation requires an MCP client with elicitation support. Only clearing hardware errors, the first print after a clear, and resuming a file that could not be re-read ask.");
                }
                throw new Error(`Human hardware confirmation failed: ${error?.message ?? error}. Nothing was sent to the printer.`);
            }
        }, { resumeStateDir: defaultResumeStateDir(), hmsClearStateDir: defaultHmsClearStateDir(), mqttTarget });
        this.bambuNetwork = new BambuNetworkBridge();
        this.stlManipulator = new STLManipulator(TEMP_DIR);
        this.setupHandlers();
        this.setupErrorHandling();
    }
    setupErrorHandling() {
        this.server.onerror = (error) => {
            console.error("[MCP Error]", error);
        };
    }
    setupHandlers() {
        this.setupResourceHandlers();
        this.setupPromptHandlers();
        this.setupToolHandlers();
    }
    /** The running Blender add-on's get_addon_status, read through this server's Blender bridge (undefined when it has none). */
    async blenderAddonHandshake() {
        const signal = AbortSignal.timeout(20000);
        const status = await this.blender.status({ connect: true, timeout_ms: 15000 }, signal);
        if (status?.connected !== true || !status.tools?.some(tool => tool.name === "get_addon_status"))
            return undefined;
        return parseAddonHandshake(await this.blender.call({ tool_name: "get_addon_status", arguments: {}, timeout_ms: 15000 }, signal));
    }
    /**
     * The model for display-only counterpart tools: the argument, then the
     * configured model, then the serial prefix. Never a safety decision and
     * never elicited; print routes use resolveBambuModel and fresh identity.
     */
    displayModel(args, serial, configured) {
        const requested = typeof args?.bambu_model === "string" ? args.bambu_model.trim() : "";
        return statusOnlyPrinterName(serial, configured) || requested || configured || SERIAL_MODELS[serial.trim().toUpperCase().slice(0, 3)] || undefined;
    }
    /**
     * Resolve the Bambu printer model from args, env, or by asking the user via elicitation.
     * This is critical for safety: the wrong model can cause physical damage to the printer.
     */
    async resolveBambuModel(argsModel) {
        const fromArgs = (argsModel || DEFAULT_BAMBU_MODEL).trim().toLowerCase();
        if (fromArgs) {
            return validateBambuModel(fromArgs);
        }
        // No model from args or env — ask the user via elicitation
        try {
            const result = await this.server.elicitInput({
                mode: "form",
                message: "Your Bambu Lab printer model is required for safe operation. " +
                    "Using the wrong model can cause the bed to crash into the nozzle and damage the printer.",
                requestedSchema: {
                    type: "object",
                    properties: {
                        bambu_model: {
                            type: "string",
                            title: "Printer Model",
                            description: "Which Bambu Lab printer do you have?",
                            oneOf: [
                                { const: "p1s", title: "P1S" },
                                { const: "p1p", title: "P1P" },
                                { const: "p2s", title: "P2S" },
                                { const: "x1c", title: "X1 Carbon" },
                                { const: "x1e", title: "X1E" },
                                { const: "a1", title: "A1" },
                                { const: "a1mini", title: "A1 Mini" },
                                { const: "h2d", title: "H2D" },
                                { const: "h2dpro", title: "H2D Pro" },
                                { const: "h2s", title: "H2S" },
                                { const: "h2c", title: "H2C" },
                                { const: "h3c", title: "H3C" },
                                { const: "x2d", title: "X2D" },
                            ],
                        },
                    },
                    required: ["bambu_model"],
                },
            }, { timeout: this.confirmationTimeoutMs });
            if (result.action === "accept" && result.content?.bambu_model) {
                return validateBambuModel(String(result.content.bambu_model));
            }
            throw new Error("Printer model selection was cancelled. Cannot proceed without knowing the printer model.");
        }
        catch (elicitError) {
            if (isElicitationTimeout(elicitError)) {
                throw new Error(`No printer model was selected within ${describeDuration(this.confirmationTimeoutMs)}; nothing was sent to the printer. ` +
                    "Set BAMBU_MODEL or pass bambu_model in the tool call.");
            }
            // Elicitation not supported by this client — fall back to a clear error
            if (isElicitationUnsupported(elicitError)) {
                throw new Error("bambu_model is required but your MCP client does not support elicitation. " +
                    `Set the BAMBU_MODEL environment variable or pass bambu_model in the tool call. ` +
                    `Valid models: ${VALID_BAMBU_MODELS.join(", ")}`);
            }
            throw elicitError;
        }
    }
    bridgeOptionsFromArgs(args, toolName) {
        return {
            bridgeCommand: this.resolveExecutableSelectorArg(args?.bridge_command, toolName, "bridge_command", true),
            configDir: args?.bambu_network_config_dir !== undefined ? String(args.bambu_network_config_dir) : undefined,
            countryCode: args?.country_code !== undefined ? String(args.country_code) : undefined,
            userInfo: args?.user_info !== undefined ? String(args.user_info) : undefined,
            timeoutMs: args?.timeout_ms !== undefined ? Number(args.timeout_ms) : undefined,
        };
    }
    resolveExecutableSelectorArg(rawValue, toolName, argumentName, allowLegacyBridgeArg = false) {
        if (rawValue === undefined) {
            return undefined;
        }
        const value = String(rawValue);
        if (value.length === 0) {
            return undefined;
        }
        const isAllowed = this.runtimeConfig.allowExecutableArg ||
            (allowLegacyBridgeArg && this.runtimeConfig.allowBridgeCommandArg);
        if (!isAllowed) {
            throw new Error(`${toolName}: the ${argumentName} argument cannot select an executable by default. ` +
                "Executable paths and commands are read from server environment configuration. Set " +
                `MCP_ALLOW_EXECUTABLE_ARG=1 to accept ${argumentName} for process execution.`);
        }
        return value;
    }
    resolveSlicerConfigFromArgs(args, toolName) {
        const config = resolveSlicerConfig(args);
        if (args?.slicer_path !== undefined) {
            if (config.slicerType === "orca-slicer-api") {
                throw new Error(`${toolName}: remote slicing uses trusted SLICER_API_URL and BAMBU_PROFILES_ROOT configuration; slicer_path is unsupported.`);
            }
            const resolvedSlicerPath = this.resolveExecutableSelectorArg(args.slicer_path, toolName, "slicer_path");
            if (resolvedSlicerPath !== undefined) {
                config.slicerPath = resolvedSlicerPath;
            }
        }
        return config;
    }
    async ensurePrintableThreeMFPath(args, printModel, printPreset, bedType, signal) {
        const { slicerType, slicerPath, slicerProfile } = this.resolveSlicerConfigFromArgs(args, "print_3mf_bambu_network");
        let threeMFPath = String(args.three_mf_path);
        const JSZip = (await import('jszip')).default;
        const zipData = fs.readFileSync(threeMFPath);
        const zip = await JSZip.loadAsync(zipData);
        const hasGcode = Object.values(zip.files).some(entry => !entry.dir && /\.gcode$/i.test(entry.name));
        if (hasGcode) {
            return { threeMFPath, autoSliced: false };
        }
        assertUniformCliNozzles(args);
        console.error(`3MF has no gcode - auto-slicing with ${slicerType} for ${printModel}`);
        const autoSliceOptions = {
            signal,
            ...(slicerType === "orca-slicer-api" ? {} : {
                uptodate: true, ensureOnBed: true, minSave: true, skipModifiedGcodes: true,
            }),
            slicePlate: Number(args.plate_index ?? 0) + 1,
            bedType: bedType ? resolveBambuStudioCliBedType(bedType) : undefined,
            nozzleType: resolveNozzleType(args?.nozzle_type),
            nozzleVolumeType: resolveNozzleVolumeType(args?.nozzle_volume_type),
        };
        // A designer's project slices with its own process here too, as slice_stl and the LAN route do.
        const ownProcess = await ownProcessTemplate(args, threeMFPath, namedTemplatePath(args, typeof args?.template_name === "string" && args.template_name.trim() ? String(args.template_name) : undefined));
        threeMFPath = await this.sliceForPrint(threeMFPath, slicerType, slicerPath, ownProcess ? await resolveTemplateSlicerProfilePath(ownProcess, TEMP_DIR) : slicerProfile || undefined, undefined, printPreset, autoSliceOptions);
        console.error("Auto-sliced to: " + threeMFPath);
        return { threeMFPath, autoSliced: true };
    }
    async resolveAmsPrintSettings(threeMFPath, args, host, bambuSerial, bambuToken, printModel, printNozzle, plateIndex = 0, printNozzles, printBedType) {
        const parsed3MFData = await parse3MF(threeMFPath);
        let parsedAmsMapping;
        const requiresProjectMapping = Boolean(printModel && PROJECT_MAPPING_MODELS.has(printModel));
        const trayOptions = { dualNozzle: isDualNozzleModel(printModel), ams3h: printModel === "h3c" };
        if (!requiresProjectMapping && parsed3MFData.slicerConfig?.ams_mapping) {
            const slots = normalizeAmsMappingObject(parsed3MFData.slicerConfig.ams_mapping, "ams_mapping", trayOptions);
            if (slots.length > 0) {
                parsedAmsMapping = slots;
            }
        }
        let finalAmsMapping = parsedAmsMapping;
        let finalAmsSlots;
        let matchedRack;
        let useAMS = args?.use_ams !== undefined ? Boolean(args.use_ams) : (!!finalAmsMapping && finalAmsMapping.length > 0);
        const hasUserAmsMapping = hasAmsMappingInput(args?.ams_mapping);
        const hasUserAmsSlots = Array.isArray(args?.ams_slots);
        if (hasUserAmsMapping) {
            let userMappingOverride;
            if (Array.isArray(args.ams_mapping)) {
                userMappingOverride = args.ams_mapping.map((v, i) => normalizeBridgeAmsTrayValue(v, `ams_mapping[${i}]`, trayOptions));
            }
            else if (args.ams_mapping && typeof args.ams_mapping === 'object') {
                userMappingOverride = normalizeAmsMappingObject(args.ams_mapping, "ams_mapping", trayOptions);
            }
            if (userMappingOverride && userMappingOverride.length > 0) {
                finalAmsMapping = userMappingOverride;
                finalAmsSlots = undefined;
                useAMS = true;
            }
        }
        if (!hasUserAmsMapping && hasUserAmsSlots) {
            const userSlots = args.ams_slots.map((slot, i) => normalizeBridgeAmsTrayValue(slot, `ams_slots[${i}]`, trayOptions));
            finalAmsSlots = userSlots;
            finalAmsMapping = undefined;
            useAMS = userSlots.length > 0;
        }
        if (!hasUserAmsMapping && !hasUserAmsSlots && args?.auto_match_ams && args?.use_ams !== false) {
            const requirements = await analyze3MFAmsRequirements(threeMFPath, plateIndex);
            const hotends = printModel === "h3c"
                ? await slicedRackNozzles(threeMFPath, { plateIndex, nozzleDiameters: printNozzles, bedType: printBedType }) : undefined;
            const inventory = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, printModel, printNozzle, !!hotends);
            const resolved = resolveAmsSlotsFromRequirements(requirements, inventory, hotends);
            if (resolved.missing.length > 0) {
                if (hotends) {
                    const message = `auto_match_ams could not find loaded AMS trays for: ${resolved.missing
                        .map((missing) => {
                        const position = missing.filament_position, hotend = hotends(position);
                        const sharing = resolved.missing.filter((other) => other !== missing && hotends(other.filament_position).group === hotend.group);
                        return (missing.tray_info_idx || `filament position ${position}`) +
                            ` (${nozzleWords(hotend.nozzle.diameter, hotend.nozzle.flow, hotend.nozzle.type)}${sharing.length
                                ? `, sharing one hotend with ${sharing.map((other) => other.tray_info_idx || `filament position ${other.filament_position}`).join(" and ")}` : ""})`;
                    })
                        .join(", ")}`;
                    const byHand = [...new Set(resolved.missing.flatMap(({ slot }) => slot === undefined ? [] : [h3cManualFeedRefusal(slot)]))];
                    const blocked = inventory.trays.flatMap((tray) => {
                        const unset = !tray.loaded && tray.slot !== null && isH3cExternal(tray.slot);
                        const needs = resolved.missing.filter((missing) => unset ? hotends(missing.filament_position).nozzle.flow === "tpu285"
                            : tray.loaded && missing.tray_info_idx === tray.tray_info_idx);
                        return (needs.length ? tray.hardwareIssue : undefined)
                            ?? needs.map((missing) => unloadedDock(tray.label, tray.tool, hotends(missing.filament_position).nozzle)).find(Boolean) ?? [];
                    });
                    const reasons = [...byHand, ...blocked];
                    if (reasons.length)
                        throw new PrinterRefusal("printer-not-ready", `${message}. ${reasons.join(" ")}`);
                    throw new Error(message);
                }
                throw new Error(`Could not auto-match AMS slots: ${JSON.stringify(resolved.missing)}`);
            }
            finalAmsSlots = resolved.ams_slots;
            finalAmsMapping = undefined;
            if (hotends) {
                matchedRack = new Map(resolved.matches.map(match => {
                    const rgb = normalizeRgbColor(match.matched_color);
                    if (!rgb)
                        throw new Error(`The matched ${h3cTrayLabel(match.slot)} spool has no verified colour. Check the loaded spools and choose again.`);
                    return [match.slot, { filamentId: match.tray_info_idx, rgb: rgb.toUpperCase() }];
                }));
            }
            useAMS = finalAmsSlots.length > 0;
        }
        if (args?.use_ams === false) {
            if (!hasUserAmsMapping)
                finalAmsMapping = undefined;
            if (!hasUserAmsSlots)
                finalAmsSlots = undefined;
            useAMS = false;
        }
        if ((!finalAmsMapping || finalAmsMapping.length === 0) && (!finalAmsSlots || finalAmsSlots.length === 0)) {
            if (args.use_ams === true || (args.use_ams !== false && (hasUserAmsMapping || hasUserAmsSlots))) {
                throw new Error("AMS printing requires a nonempty ams_mapping, ams_slots, or auto_match_ams result.");
            }
            useAMS = false;
        }
        return { useAMS, finalAmsMapping, finalAmsSlots, matchedRack };
    }
    async print3mfViaBambuNetwork(args, host, bambuSerial, bambuToken, signal, native) {
        if (!args?.three_mf_path) {
            throw new Error("Missing required parameter: three_mf_path");
        }
        if (args?.try_emmc_print !== undefined && typeof args.try_emmc_print !== "boolean") {
            throw new Error("try_emmc_print must be true or false.");
        }
        const printModel = await this.resolveBambuModel(args?.bambu_model);
        const nativeProvider = native?.provider ?? "bambu";
        if (native && nativeProvider !== "open-bamboo-networking" && printModel === "h3c") {
            throw new Error("H3C requires print_3mf with connection_mode lan_mqtt_ftps, open_bamboo_networking, or bambu_network.");
        }
        const rack = printModel === "h3c";
        const dualNozzle = isDualNozzleModel(printModel);
        const { bedType: printBedType, source: printBedTypeSource } = resolveBedTypeWithSource(args?.bed_type);
        const printTimelapse = resolveTimelapse(args?.timelapse);
        const printNozzles = requestedPrintNozzles(args);
        const printNozzle = String(printNozzles?.[0] ?? DEFAULT_NOZZLE_DIAMETER);
        const printPreset = BAMBU_MODEL_PRESETS[printModel]?.(printNozzle);
        const plateIndex = args?.plate_index !== undefined ? Number(args.plate_index) : 0;
        if (!Number.isInteger(plateIndex) || plateIndex < 0) {
            throw new Error("plate_index must be a non-negative integer.");
        }
        const connectionType = resolveConnection({ ...args, connection_mode: "bambu_network" }).type;
        // With no method given, a cloud print follows Bambu Studio's order for a cloud-bound printer it can
        // reach on the LAN (PrintJob.cpp): start_local_print_with_record in the cloud session, then start_print.
        // This server always has the printer's IP and access code, which Studio needs for the first.
        const studioCloudRoute = connectionType === "cloud" && args?.bambu_network_method === undefined;
        const bridgePrintMethod = studioCloudRoute ? "start_local_print_with_record" : resolveBambuNetworkPrintMethod(args?.bambu_network_method !== undefined ? String(args.bambu_network_method) : undefined, connectionType);
        let bridgeMethod = toBridgeMethod(bridgePrintMethod);
        const isLocalBridgePrint = bridgePrintMethod !== "start_print";
        const inCloudSession = studioCloudRoute || !isLocalBridgePrint;
        let cloudFallbackMethod = studioCloudRoute ? toBridgeMethod("start_print") : undefined;
        const devIp = String(args?.dev_ip || args?.host || host || "").trim();
        const sameDevIp = isConfiguredDefaultHost(devIp, DEFAULT_HOST);
        const devId = String(args?.dev_id || bambuSerial || (sameDevIp ? DEFAULT_BAMBU_DEV_ID : "")).trim();
        if (!devId) {
            throw new Error("dev_id is required for FULU BambuNetwork printing. Pass dev_id or set BAMBU_DEV_ID/BAMBU_SERIAL.");
        }
        const explicitPassword = String(args?.password || args?.bambu_token || "").trim();
        const scopedToken = sameDevIp ? String(bambuToken || "").trim() : "";
        const mqttToken = explicitPassword || scopedToken;
        const password = isLocalBridgePrint ? mqttToken : explicitPassword;
        if (isLocalBridgePrint && (!devIp || devIp === "localhost")) {
            throw new Error("dev_ip or host is required for FULU BambuNetwork LAN/local print methods.");
        }
        if (isLocalBridgePrint && !password) {
            throw new Error("bambu_token/access code is required for FULU BambuNetwork LAN/local print methods.");
        }
        if (!bambuSerial || devId !== bambuSerial || !devIp || devIp === "localhost" || !mqttToken) {
            throw new Error("Bridge printing requires a matching bambu_serial/dev_id, printer host, and LAN access token for fresh MQTT safety verification, including cloud dispatch.");
        }
        for (const field of ["config_filename", "ftp_file", "ftp_file_md5", "ams_mapping_bridge", "ams_mapping2", "ams_mapping_info", "nozzle_mapping", "nozzles_info", "extra_options"]) {
            if (args[field] !== undefined && args[field] !== "")
                throw new Error(`${field} cannot override a verified print. Use the structured plate, nozzle, and AMS arguments.`);
        }
        const { threeMFPath, autoSliced } = await this.ensurePrintableThreeMFPath(args, printModel, printPreset, printBedType, signal);
        signal?.throwIfAborted();
        const { useAMS, finalAmsMapping, finalAmsSlots, matchedRack } = await this.resolveAmsPrintSettings(threeMFPath, args, host, bambuSerial, bambuToken, printModel, printNozzle, plateIndex, printNozzles, printBedType);
        if (native && args.use_ams !== false && !useAMS) {
            throw new Error("Native printing requires ams_mapping, ams_slots, auto_match_ams, or explicit use_ams: false for an external spool.");
        }
        const threeMfFilename = path.basename(threeMFPath);
        const projectName = String(args?.project_name || args?.task_name || threeMfFilename.replace(/\.3mf$/i, ''));
        const presetName = String(args?.preset_name || `${projectName}_plate_${plateIndex + 1}`);
        const clientJobId = args?.client_job_id !== undefined ? Number(args.client_job_id) : Date.now();
        return withPrinterOperation(devIp, devId, assertActive => withPrintSnapshot(threeMFPath, async (snapshot, retainForDispatchedUpload) => {
            const inspection = await inspectPrintFile(snapshot, { model: printModel, nozzleDiameters: printNozzles, plateIndex, bedType: printBedType, bedTypeSource: printBedTypeSource });
            if (inspection.manufacturing_report?.verdict === "refused") {
                throw new Error(inspection.manufacturing_report.summary || "Refused to print: sliced file contains an isolated floating extrusion.");
            }
            const resumeFile = await checkedFile(inspection, snapshot);
            // The options Bambu Studio's Send dialog would send; explicit ones win.
            const studio = resolveStudioPrintOptions(printModel, callerPrintOptions(args), { plate: inspection });
            // Bambu Studio maps only the plate's own filaments; every other project filament is -1 (SelectMachine.cpp:1463-1500).
            let mapping = finalAmsMapping ? studioAmsMapping(finalAmsMapping, inspection.usedFilamentPositions) : undefined;
            if (finalAmsSlots) {
                if (finalAmsSlots.length !== inspection.usedFilamentPositions.length)
                    throw new Error("ams_slots must supply exactly one physical tray per used filament.");
                mapping = Array(inspection.materials.length).fill(-1);
                inspection.usedFilamentPositions.forEach((position, index) => { mapping[position] = finalAmsSlots[index]; });
            }
            if (rack) {
                if (!mapping)
                    throw new Error("H3C requires AMS-3H slots 28–36, or 247–255 for a dock external spool, in ams_slots or ams_mapping, or auto_match_ams: true.");
                for (const position of inspection.usedFilamentPositions) {
                    if (mapping[position] === undefined || mapping[position] < 0) {
                        throw new Error(`Missing physical filament mapping for project filament ${position}.`);
                    }
                    if (args?.use_ams === false && !isH3cExternal(mapping[position])) {
                        throw new Error("This H3C plate maps an AMS-3H tray, so it can't be sent with use_ams: false. Leave use_ams out, or map only external spools (247–255).");
                    }
                }
            }
            else if (!useAMS) {
                mapping ?? (mapping = Array(inspection.materials.length).fill(-1));
                for (const position of inspection.usedFilamentPositions) {
                    if (mapping[position] === undefined || mapping[position] < 0) {
                        mapping[position] = externalTrayForNozzle(inspection.filamentNozzleIndices?.[position], dualNozzle);
                    }
                    if (mapping[position] !== 254 && !(dualNozzle && mapping[position] === 255)) {
                        throw new Error("use_ams:false requires an external-spool mapping for every used filament.");
                    }
                }
            }
            const requirements = { ...inspection, amsMapping: mapping, useAMS: rack || useAMS, expectedSpools: readExpectedSpools(args.expected_spools), ...(matchedRack ? { autoMatched: true } : {}) };
            const initialStatus = await this.bambu.getSafetyStatus(devIp, devId, mqttToken);
            validatePrinterState(initialStatus, requirements);
            if (matchedRack)
                checkRackSpools(rackSpools(initialStatus.raw, requirements), matchedRack);
            const preflight = await this.bambu.confirmPrintPreflight(devId, initialStatus, inspection, requirements);
            const confirmedStatus = await this.bambu.getSafetyStatus(devIp, devId, mqttToken);
            validatePrinterState(confirmedStatus, requirements);
            this.bambu.assertPrintPreflight(confirmedStatus, preflight);
            const wireUseAMS = rack ? h3cUseAms(mapping, confirmedStatus.raw) : useAMS;
            const amsMapping = stringifyBridgeJson(mapping?.map(value => bridgeAmsMappingValue(value, dualNozzle || rack)));
            const remoteFileName = uniquePrintName(threeMFPath);
            const checkedName = remoteFileName.replace(/(?:\.gcode)?\.3mf$/i, "");
            if (cloudFallbackMethod && externalStorageState(confirmedStatus.raw) !== "normal") {
                // Studio sends straight through the cloud when the printer has no storage for the LAN upload.
                bridgeMethod = cloudFallbackMethod;
                cloudFallbackMethod = undefined;
            }
            const params = {
                dev_id: devId,
                // Firmware can report the task name instead of the uploaded filename.
                // Bind either report to this inspected artifact for a later safe resume.
                task_name: checkedName,
                // The plug-in names the uploaded file and the printer's job from
                // project_name, so it carries the same unique checked name, as the
                // native route already passes; a reused name would overwrite a stored
                // job and break the resume binding.
                project_name: checkedName,
                preset_name: presetName,
                filename: snapshot,
                config_filename: snapshot,
                plate_index: plateIndex + 1,
                ftp_folder: String(args?.ftp_folder || ""),
                ftp_file: String(args?.ftp_file || ""),
                ftp_file_md5: String(args?.ftp_file_md5 || ""),
                nozzle_mapping: stringifyBridgeJson(args?.nozzle_mapping) || "",
                ams_mapping: amsMapping || "",
                ams_mapping2: nativeAmsMapping2(mapping, dualNozzle, rack) || "",
                // Bambu Studio and FULU's slicer send this with every job (get_ams_mapping_result).
                ams_mapping_info: mapping && inspection.projectFilaments?.length
                    ? JSON.stringify(studioAmsMappingInfo(inspection.projectFilaments, mapping, tray => trayColour(confirmedStatus.raw, tray)))
                    : "",
                nozzles_info: stringifyBridgeJson(args?.nozzles_info) || (rack ? "[]" : ""),
                connection_type: connectionType,
                comments: String(args?.comments || ""),
                origin_profile_id: args?.origin_profile_id !== undefined ? Number(args.origin_profile_id) : 0,
                stl_design_id: args?.stl_design_id !== undefined ? Number(args.stl_design_id) : 0,
                origin_model_id: String(args?.origin_model_id || ""),
                print_type: String(args?.print_type || "from_normal"),
                dst_file: remoteFileName,
                dev_name: String(args?.dev_name || ""),
                dev_ip: devIp,
                use_ssl_for_ftp: args?.use_ssl_for_ftp !== undefined ? Boolean(args.use_ssl_for_ftp) : true,
                use_ssl_for_mqtt: args?.use_ssl_for_mqtt !== undefined ? Boolean(args.use_ssl_for_mqtt) : true,
                username: String(args?.username || "bblp"),
                password,
                task_bed_leveling: studio.task_bed_leveling,
                task_flow_cali: studio.task_flow_cali,
                task_vibration_cali: studio.task_vibration_cali,
                task_layer_inspect: studio.task_layer_inspect,
                task_record_timelapse: printTimelapse,
                task_use_ams: wireUseAMS,
                task_bed_type: printBedType,
                extra_options: stringifyBridgeJson(args?.extra_options) || "",
                auto_bed_leveling: studio.auto_bed_leveling,
                auto_flow_cali: studio.auto_flow_cali,
                auto_offset_cali: studio.auto_offset_cali,
                extruder_cali_manual_mode: studio.extruder_cali_manual_mode,
                task_ext_change_assist: args?.external_change_assist !== undefined ? Boolean(args.external_change_assist) : false,
                try_emmc_print: args?.try_emmc_print !== undefined ? Boolean(args.try_emmc_print) : (rack && externalStorageState(confirmedStatus.raw) !== "normal" && internalPrintingSupported(confirmedStatus.raw)),
            };
            if (!inCloudSession && !native) {
                assertLanBridgeStorage(confirmedStatus.raw, params.try_emmc_print, args?.try_emmc_print !== undefined);
            }
            assertActive();
            if (native) {
                const externalStorage = nativeExternalStorage(args?.try_emmc_print, confirmedStatus.raw, printModel);
                if (externalStorage && externalStorageState(confirmedStatus.raw) !== "normal") {
                    throw new Error("External storage was requested, but the printer reports no ready SD card or USB stick.");
                }
                // Release the telemetry client before the installed plug-in opens its session.
                await this.bambu.disconnectAll();
                assertActive();
                const nativeResult = await printWithBambuNative({
                    host: devIp, serial: devId, token: password || bambuToken, filePath: snapshot,
                    projectName: String(params.task_name), presetName, remoteName: remoteFileName,
                    plateIndex, bedType: printBedType, useAMS: wireUseAMS,
                    amsMapping, amsMapping2: String(params.ams_mapping2 || "") || nativeAmsMapping2(mapping, dualNozzle, rack),
                    amsMappingInfo: String(params.ams_mapping_info || ""),
                    nozzleMapping: String(params.nozzle_mapping || ""),
                    nozzlesInfo: String(params.nozzles_info || ""),
                    bedLeveling: params.task_bed_leveling,
                    flowCalibration: params.task_flow_cali,
                    vibrationCalibration: params.task_vibration_cali,
                    layerInspect: params.task_layer_inspect,
                    autoBedLeveling: studio.auto_bed_leveling,
                    autoFlowCali: studio.auto_flow_cali,
                    autoOffsetCali: studio.auto_offset_cali,
                    extruderCaliManualMode: studio.extruder_cali_manual_mode,
                    timelapse: params.task_record_timelapse,
                    externalStorage,
                }, native.onUpdate, { signal, assertActive, provider: nativeProvider, beforeDispatch: async () => {
                        assertActive();
                        const dispatchStatus = await this.bambu.getSafetyStatus(devIp, devId, password || bambuToken);
                        validatePrinterState(dispatchStatus, requirements);
                        this.bambu.assertPrintPreflight(dispatchStatus, preflight);
                        if (externalStorage && externalStorageState(dispatchStatus.raw) !== "normal") {
                            throw new Error("The printer's SD card or USB stick is no longer ready. Check it and start the print again.");
                        }
                        if (!externalStorage)
                            assertNativeInternalStorage(printModel, dispatchStatus.raw);
                        assertActive();
                        this.bambu.recordFlightDispatch(devIp, devId, remoteFileName, requirements, resumeFile);
                        markPrintCommandSent();
                    } });
                assertActive();
                this.bambu.recordCheckedJob(devIp, devId, remoteFileName, requirements, resumeFile, false, preflight.clearedTokens ?? []);
                const reply = { ...nativeResult, ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}), autoSliced, projectName, plateIndex, useAMS, amsMapping: mapping, timelapse: printTimelapse };
                return args?.compact === true ? compactPrintResult(reply) : reply;
            }
            let manualFeedSlots = [];
            const bridgeOptions = {
                ...this.bridgeOptionsFromArgs(args, "print_3mf_bambu_network"),
                beforeDispatch: async (method) => {
                    if (method !== bridgeMethod && method !== cloudFallbackMethod)
                        return;
                    assertActive();
                    const dispatchStatus = await this.bambu.getSafetyStatus(devIp, devId, password || bambuToken);
                    validatePrinterState(dispatchStatus, requirements);
                    this.bambu.assertPrintPreflight(dispatchStatus, preflight);
                    if (!inCloudSession)
                        assertLanBridgeStorage(dispatchStatus.raw, params.try_emmc_print, args?.try_emmc_print !== undefined);
                    if (rack)
                        manualFeedSlots = [...h3cFeeds(dispatchStatus.raw, requirements)].flatMap(([index, feed]) => feed.handFeed ? [index] : []);
                },
                assertDispatchAllowed: method => { if (method === bridgeMethod || method === cloudFallbackMethod) {
                    signal?.throwIfAborted();
                    assertActive();
                    this.bambu.recordFlightDispatch(devIp, devId, remoteFileName, requirements, resumeFile);
                    markPrintCommandSent();
                } },
                onDispatched: method => { if (method === bridgeMethod || method === cloudFallbackMethod)
                    retainForDispatchedUpload(); },
            };
            let jobUpdates = [];
            let bridgeResult;
            let firstFailure;
            if (!inCloudSession) {
                ({ result: bridgeResult, jobUpdates } = await this.bambuNetwork.startLocalPrint({ devId, devIp, username: String(params.username), password, useSsl: params.use_ssl_for_mqtt }, bridgeMethod, { client_job_id: clientJobId, params }, bridgeOptions, assertActive));
            }
            else {
                ({ result: bridgeResult, jobUpdates, firstFailure } = await this.bambuNetwork.startCloudPrint(devId, bridgeMethod, { client_job_id: clientJobId, params }, bridgeOptions, assertActive, undefined, cloudFallbackMethod));
                if (firstFailure !== undefined)
                    bridgeMethod = cloudFallbackMethod;
            }
            const firstAttempt = firstFailure !== undefined
                ? ` It first tried net.start_local_print_with_record, as Bambu Studio does, which returned ${firstFailure}${describeBambuNetworkPrintError(firstFailure)}.` : "";
            if (typeof bridgeResult === "object" && bridgeResult !== null && bridgeResult.ok === false) {
                throw new Error(`FULU BambuNetwork bridge method ${bridgeMethod} failed: ${String(bridgeResult.error || "unknown bridge error")}`);
            }
            if (typeof bridgeResult === "object" &&
                bridgeResult !== null &&
                typeof bridgeResult.value === "number" &&
                bridgeResult.value !== 0) {
                const value = bridgeResult.value;
                const reported = jobUpdates.filter(update => update.code !== 0 || update.msg).slice(-3)
                    .map(update => `status ${update.status}, code ${update.code}${update.msg ? `: ${update.msg}` : ""}`).join("; ");
                const message = `FULU BambuNetwork bridge method ${bridgeMethod} returned non-zero result ${value}${describeBambuNetworkPrintError(value)}.` +
                    (reported ? ` Plug-in reported: ${reported}.` : "") + firstAttempt;
                if (value === -26)
                    throw new PrinterRefusal("printer-command-rejected", message);
                throw new Error(message);
            }
            assertActive();
            this.bambu.recordCheckedJob(devIp, devId, remoteFileName, requirements, resumeFile, false, preflight.clearedTokens ?? []);
            return {
                status: "success",
                message: `FULU BambuNetwork ${bridgeMethod.replace(/^net\./, "")} command for ${threeMfFilename} sent successfully.${firstAttempt}` +
                    manualFeedSlots.map(index => ` ${h3cManualFeedNote(index)}`).join(""),
                ...(manualFeedSlots.length ? { manualFeedSlots } : {}),
                bridgeMethod,
                bridgeResult,
                ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}),
                clientJobId,
                autoSliced,
                projectName,
                plateIndex,
                bridgePlateIndex: plateIndex + 1,
                printerJobName: checkedName,
                useAMS: wireUseAMS,
                amsMapping: mapping,
                timelapse: printTimelapse,
                params: redactPrintParams(params),
            };
        }, bridgeSnapshotRoot()));
    }
    async handoff3mfViaBambuConnect(args, signal) {
        if (!args?.three_mf_path) {
            throw new Error("Missing required parameter: three_mf_path");
        }
        const printModel = await this.resolveBambuModel(args?.bambu_model);
        const printBedType = resolveBedType(args?.bed_type);
        const printNozzle = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
        const printPreset = BAMBU_MODEL_PRESETS[printModel]?.(printNozzle);
        const plateIndex = args?.plate_index !== undefined ? Number(args.plate_index) : 0;
        if (!Number.isInteger(plateIndex) || plateIndex < 0) {
            throw new Error("plate_index must be a non-negative integer.");
        }
        const { threeMFPath, autoSliced } = await this.ensurePrintableThreeMFPath(args, printModel, printPreset, printBedType, signal);
        signal?.throwIfAborted();
        const threeMfFilename = path.basename(threeMFPath);
        const projectName = String(args?.project_name || threeMfFilename.replace(/\.3mf$/i, ""));
        const { assemblyForFile } = await import("./slicer/insert-receipt.js");
        const insert_plan = await assemblyForFile(threeMFPath, plateIndex + 1);
        const handoff = await importFileViaBambuConnect({
            filePath: threeMFPath,
            name: projectName,
            version: args?.version !== undefined ? String(args.version) : undefined,
        });
        return {
            ...handoff,
            ...(insert_plan ? { insert_plan } : {}),
            autoSliced,
            plateIndex,
            printer_model: printModel,
            bed_type: printBedType,
            note: "The printable file was handed to Bambu Connect. Check the selected printer and plate in Bambu Connect before starting; no print command was sent by this MCP route.",
        };
    }
    async print3mfViaBambuNative(args, host, bambuSerial, bambuToken, onUpdate, signal, provider = "bambu") {
        if (provider === "open-bamboo-networking") {
            assertOpenBambooNetworkingAvailable();
            const model = await this.resolveBambuModel(args.bambu_model);
            return this.print3mfViaBambuNetwork({ ...args, bambu_model: model, connection_type: "lan", bambu_network_method: "start_local_print" }, host, bambuSerial, bambuToken, signal, { onUpdate, provider });
        }
        assertBambuNativeAvailable();
        const model = await this.resolveBambuModel(args.bambu_model);
        if (!NATIVE_ROUTE_MODELS.has(model))
            throw new Error(NATIVE_ROUTE_RESTRICTION);
        return this.print3mfViaBambuNetwork({ ...args, bambu_model: model, connection_type: "lan", bambu_network_method: "start_local_print" }, host, bambuSerial, bambuToken, signal, { onUpdate, provider });
    }
    async uploadFileViaBambuNative(args, host, bambuSerial, bambuToken, onUpdate, signal, provider = "bambu") {
        if (args.print)
            throw new Error("Native upload never starts printing; use print_3mf.");
        // Resolve and enforce the model first, as the print path does, so a
        // request for another model is never told to install the native helper.
        const model = await this.resolveBambuModel(args.bambu_model);
        if (provider === "open-bamboo-networking") {
            assertOpenBambooNetworkingAvailable();
        }
        else {
            if (!NATIVE_ROUTE_MODELS.has(model))
                throw new Error(NATIVE_ROUTE_RESTRICTION);
            assertBambuNativeAvailable();
        }
        const unsupported = ["use_ams", "ams_mapping", "ams_mapping2", "ams_mapping_info", "nozzle_mapping", "nozzles_info",
            "bed_leveling", "flow_calibration", "vibration_calibration", "layer_inspect", "timelapse"];
        for (const key of unsupported) {
            if (args[key] !== undefined)
                throw new Error(`${key} is not supported for native upload-only requests; use print_3mf for checked print settings.`);
        }
        for (const key of ["project_name", "preset_name"]) {
            if (args[key] !== undefined && (typeof args[key] !== "string" || !args[key].trim())) {
                throw new Error(`${key} must be a non-empty string.`);
            }
        }
        const plateIndex = args.plate_index ?? 0;
        if (!Number.isSafeInteger(plateIndex) || plateIndex < 0)
            throw new Error("plate_index must be a non-negative integer.");
        if (path.extname(String(args.file_path)).toLowerCase() !== ".3mf" && plateIndex !== 0) {
            throw new Error("plate_index is only supported for 3MF uploads.");
        }
        const { bedType, source: bedTypeSource } = resolveBedTypeWithSource(args.bed_type);
        return this.bambu.uploadFile(host, bambuSerial, bambuToken, String(args.file_path), String(args.filename), false, model, async (snapshot, destination, assertActive) => {
            if (path.extname(snapshot).toLowerCase() === ".3mf") {
                await inspectPrintFile(snapshot, { model, plateIndex, bedType, bedTypeSource });
            }
            assertActive();
            await this.bambu.disconnectAll();
            await uploadWithBambuNative({
                host, serial: bambuSerial, token: bambuToken, filePath: snapshot,
                remoteName: destination, projectName: args.project_name ?? path.posix.basename(String(args.filename)),
                presetName: args.preset_name ?? "checked-upload", plateIndex, bedType, useAMS: false,
            }, onUpdate, { signal, assertActive, provider });
        });
    }
    /**
     * The filaments the configured printer can feed itself, for a multi-colour slice (src/slicer/filament-feed.ts):
     * its AMS trays and external spools from a fresh report, or unknown without one. Only reads status.
     */
    async printerFeed(usePrinterFilaments, model, host, bambuSerial, bambuToken) {
        const dual = isDualNozzleModel(model);
        const unknown = (source) => UNKNOWN_FEED(source, dual);
        if (!usePrinterFilaments)
            return unknown("use_printer_filaments is false, so the printer wasn't asked");
        if (!bambuSerial || !bambuToken)
            return unknown("no printer is configured to ask");
        try {
            let status = await this.bambu.getStatus(host, bambuSerial, bambuToken);
            // A different machine's feeds cannot establish capacity for the requested slice.
            const readFeed = () => {
                const name = statusOnlyPrinterName(bambuSerial, status?.model);
                const reported = normalizeModel(status?.model);
                if (reported === "h3c" && model !== "h3c")
                    return unknown("this printer is a Bambu Lab H3C, which does not match the requested model");
                if (model === "h3c" && reported && reported !== "h3c")
                    return unknown(`this printer is a Bambu Lab ${status?.model}, which does not match the requested H3C model`);
                return name ? unknown(`this printer is a Bambu Lab ${name}, whose filament feeds this server doesn't read yet`)
                    : feedFromBambuReport(status?.raw, status?.connected === true, dual);
            };
            let feed = readFeed();
            // An idle printer's first push can be sparse; its AMS block follows (as get_printer_filaments waits for).
            // Only wait when the report is genuinely sparse (no AMS block and no external spool or state yet),
            // so standalone printers without an AMS do not stall 1.5 s on every check.
            const rawReport = status?.raw ?? {};
            const reportLooksSparse = !rawReport.ams && !rawReport.vt_tray && typeof rawReport.gcode_state !== "string";
            if (status?.connected === true && !statusOnlyPrinterName(bambuSerial, status.model) && (!feed.known || (feed.ams_slots === 0 && reportLooksSparse))) {
                await new Promise(resolve => setTimeout(resolve, 1500));
                status = await this.bambu.getStatus(host, bambuSerial, bambuToken);
                feed = readFeed();
            }
            return feed;
        }
        catch {
            return unknown("the printer could not be reached");
        }
    }
    async getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, bambuModel, nozzleDiameter, freshSpools = false, profiles = filamentProfiles(), nozzleVolumeType, perFilamentNozzles = false) {
        const read = async () => {
            const status = freshSpools
                ? await this.bambu.getSafetyStatus(host, bambuSerial, bambuToken)
                : await this.bambu.getStatus(host, bambuSerial, bambuToken);
            const name = statusOnlyPrinterName(bambuSerial, status?.model);
            if (name)
                throw new Error(`Bambu Lab ${name} feeds are unavailable for slicing. Check get_printer_status for the printer's report.`);
            const model = freshSpools ? checkedSpoolModel(status, bambuModel) : bambuModel;
            const inventory = normalizePrinterFilamentInventory(status, profiles, model, nozzleDiameter, nozzleVolumeType, bambuSerial);
            return { status, inventory, model };
        };
        let { status, inventory, model } = await read();
        // The first MQTT push from an idle printer can carry only an empty vt_tray
        // before the AMS block arrives. Skip the 1.5 s wait only when the report
        // already carries an AMS block or a populated external spool.
        const rawInventoryReport = status.raw ?? {};
        const vtType = typeof rawInventoryReport.vt_tray?.tray_type === "string"
            ? rawInventoryReport.vt_tray.tray_type.trim()
            : "";
        const hasPopulatedExternal = vtType.length > 0 && vtType.toLowerCase() !== "none";
        const hasAmsBlock = Boolean(rawInventoryReport.ams && (Array.isArray(rawInventoryReport.ams.ams) || rawInventoryReport.ams.ams_exist_bits !== undefined));
        if (inventory.trays.length === 0 && status.connected && !hasAmsBlock && !hasPopulatedExternal) {
            await new Promise((r) => setTimeout(r, 1500));
            ({ status, inventory, model } = await read());
        }
        if (freshSpools)
            for (const tray of inventory.trays)
                tray.present = trayPresent(status.raw?.ams ?? status.ams, tray.ams_id, tray.tray_id);
        // Even an empty external slot can precede the AMS report.
        if (freshSpools)
            inventory.trays.push(...externalSpools(status, profiles, model, nozzleDiameter, bambuSerial));
        if (freshSpools && model === "h3c") {
            const raw = status.raw ?? {};
            const diameter = Number(normalizeFilamentNozzleDiameter(nozzleDiameter));
            const flow = resolveNozzleVolumeType(nozzleVolumeType) ?? "Standard";
            const expected = flow === "High Flow" ? "highflow" : "standard";
            const tools = reportedTools(raw, model);
            for (const tray of inventory.trays) {
                if (tray.slot === null || !isH3cFeed(tray.slot)) {
                    tray.hardwareIssue = "H3C needs a verified AMS-3H dock.";
                    continue;
                }
                let dock;
                try {
                    dock = checkedH3cDock(raw, tray.slot);
                }
                catch (error) {
                    if (!(error instanceof PrinterRefusal))
                        throw error;
                    tray.hardwareIssue = error.message;
                    continue;
                }
                const tool = tools.find(t => t.dock === dock.slot_id + 1);
                if (!tool?.type || !tool.flow) {
                    tray.hardwareIssue = `Cannot verify the nozzle at ${tray.label}. Check its size and flow.`;
                    continue;
                }
                const external = isH3cExternal(tray.slot);
                if (!external && !h3cZoneReady(raw, tray.slot)) {
                    tray.hardwareIssue = `The drying zone for ${tray.label} is busy or hasn't reported an idle state. Choose another zone or refresh the spools when drying is done.`;
                    continue;
                }
                const feed = h3cFeed(raw, tray.slot, dock);
                if (!feed) {
                    tray.hardwareIssue = h3cDockPrinting(raw, dock.slot_id)
                        ? `${tray.label} is currently feeding or printing.`
                        : `The hotend at ${tray.label} is neither loaded with this spool nor empty and ready to load it. Load this spool into it on the printer, then refresh the spools.`;
                    continue;
                }
                const spool = external ? h3cExternalSpool(raw, tray.slot) : undefined;
                if (spool && (!tray.loaded || (!dock.tpu285 && is285Spool(spool)))) {
                    tray.hardwareIssue = externalSpoolIssue(raw, tray.slot, undefined, dock.tpu285);
                    continue;
                }
                tray.tool = { ...tool, ...(feed === "empty" ? { empty: true } : {}), ...(spool && is285Spool(spool) ? { spool285: true } : {}) };
                if (external && feed === "empty")
                    tray.manualFeedNote = h3cManualFeedNote(tray.slot);
                if (perFilamentNozzles) {
                    const nozzle = supportedNozzle(tool.diameterMm, tool.flow === "highflow" ? "high_flow" : tool.flow);
                    if (!nozzle) {
                        tray.nozzleIssue = `Cannot verify a supported H3C nozzle for ${tray.label}. Check its size and flow.`;
                        continue;
                    }
                    const profile = resolveFilamentProfileCandidates(profiles, tray.tray_info_idx ?? "", model, String(nozzle.diameter), { flow: studioFlow(nozzle), perFilament: true });
                    tray.nozzle = nozzle;
                    tray.label = `${tray.label} · ${nozzle.diameter} mm ${studioFlow(nozzle)}`;
                    tray.resolved_profile_path = profile.resolution === "exact-model-nozzle" ? profile.paths[0] : null;
                    if (!tray.resolved_profile_path)
                        tray.nozzleIssue = `No compatible ${tray.spool_name ?? tray.tray_type} profile for ${tray.label}. ${dock.tpu285
                            ? "It needs one for 2.85 mm filament." : "Choose another dock."}`;
                    continue;
                }
                const uniform = resolveFilamentProfileCandidates(profiles, tray.tray_info_idx ?? "", model, nozzleDiameter, { flow, perFilament: false });
                tray.resolved_profile_path = uniform.paths[0] ?? null;
                if (Number.isFinite(diameter) && Math.abs(tool.diameterMm - diameter) > 0.0001)
                    tray.nozzleIssue = `${tray.label} has a ${tool.diameterMm} mm nozzle. This profile needs ${diameter} mm. Choose a matching dock or change the printer profile.`;
                else if (tool.flow !== expected)
                    tray.nozzleIssue = `${tray.label} has a different flow rating. This profile needs a ${flow} nozzle. Choose a matching dock or change the printer profile.`;
            }
        }
        return freshSpools ? { ...inventory, observedModel: model } : inventory;
    }
    async applyCustomFilamentsArg(raw, sliceModel, nozzleDiam, slicerType, slicerPath, rawFilamentNozzles, sliceBambuOptions) {
        if (!Array.isArray(raw) || raw.length === 0 || raw.length > 64) {
            throw new Error("custom_filaments must be a non-empty array of up to 64 filament specs or nulls.");
        }
        let existingPaths = sliceBambuOptions.loadFilaments
            ? sliceBambuOptions.loadFilaments.split(";").map(p => p.trim()).filter(Boolean)
            : [];
        if (existingPaths.length === 1 && raw.length > 1) {
            existingPaths = Array(raw.length).fill(existingPaths[0]);
        }
        else if (existingPaths.length > 0 && existingPaths.length !== raw.length) {
            throw new Error(`custom_filaments length (${raw.length}) must match load_filaments length (${existingPaths.length}).`);
        }
        const remote = slicerType === "orca-slicer-api";
        const profileSlicerType = remote ? "orcaslicer" : slicerType;
        const selectedRoot = detectProfilesRoot(remote ? undefined : slicerPath, profileSlicerType);
        const profilesRoot = profileSlicerType === "orcaslicer"
            ? await materializeOrcaProfilesRoot(selectedRoot, TEMP_DIR)
            : selectedRoot;
        const filamentNozzles = rawFilamentNozzles !== undefined ? readFilamentNozzles(rawFilamentNozzles) : undefined;
        const customDir = path.join(TEMP_DIR, "custom-filaments");
        const resolvedPaths = [];
        const compiledColours = [];
        const provenance = [];
        for (let i = 0; i < raw.length; i++) {
            const entry = raw[i];
            if (entry === null) {
                const fallback = existingPaths[i];
                if (!fallback) {
                    throw new Error(`custom_filaments[${i}] is null without a corresponding load_filaments entry.`);
                }
                resolvedPaths.push(fallback);
                compiledColours.push(undefined);
                continue;
            }
            const compiled = await compileCustomFilamentProfile(entry, {
                profilesRoot,
                slicerType: profileSlicerType,
                model: sliceModel,
                nozzleDiameter: nozzleDiam,
                nozzle: filamentNozzles?.[i],
                filamentIndex: i,
                tempDir: customDir,
            });
            resolvedPaths.push(compiled.filePath);
            compiledColours.push(compiled.colour);
            provenance.push(compiled.provenance);
        }
        sliceBambuOptions.loadFilaments = resolvedPaths.join(";");
        const mergedColours = mergeCustomFilamentColours(sliceBambuOptions.filamentColours, compiledColours, resolvedPaths.length);
        if (mergedColours) {
            sliceBambuOptions.filamentColours = mergedColours;
        }
        return provenance;
    }
    /**
     * `sliceArgs`: the slice_stl arguments a client would send with this file (slicer_profile, template_name,
     * template_3mf_path, layer_height, wall_loops, sparse_infill_density, quality, strength). `requestedTemplatePath`:
     * their template, resolved. own_process says whether that slice prints the process the 3MF carries, unchanged.
     */
    async inspectSliceSettings(sourcePath, sliceArgs = {}, requestedTemplatePath) {
        if (!fs.existsSync(sourcePath)) {
            throw new Error(`Slice settings source not found: ${sourcePath}`);
        }
        const extension = path.extname(sourcePath).toLowerCase();
        const tempDir = path.join(TEMP_DIR, "slice-settings");
        fs.mkdirSync(tempDir, { recursive: true });
        if (extension === ".3mf") {
            const parsed = await parse3MF(sourcePath);
            const config = (parsed.slicerConfig || {});
            // A 3MF with no settings file says so (raw_key_count 0) rather than failing, so a client can tell a file with
            // none to keep from one whose settings couldn't be read, which stays an error.
            const hasSettingsFile = await hasSlicerSettingsFile(sourcePath);
            if (hasSettingsFile && !Object.keys(config).length)
                throw new Error(`The slicer settings in ${sourcePath} couldn't be read.`);
            // Returned to the caller, so it stays.
            const extractedSettingsPath = hasSettingsFile ? await extractBambuTemplateSettings(sourcePath, tempDir, { keep: true }) : undefined;
            return {
                source_path: sourcePath,
                source_type: "3mf",
                ...(extractedSettingsPath ? { extracted_settings_path: extractedSettingsPath } : {}),
                object_count: parsed.objects.length,
                build_item_count: parsed.build.items.length,
                metadata_keys: Object.keys(parsed.metadata),
                summary: summarizeSliceSettings(config),
                raw_key_count: Object.keys(config).length,
                // ownProcessTemplate itself, with the slice's own arguments, so this can't drift from slicing; an explicit
                // value or a quality or strength other than standard changes the process the file carries.
                // Validated first, so an invalid value is refused even when a named profile or template decides the answer.
                own_process: !changesProcess(sliceArgs) && (await ownProcessTemplate(sliceArgs, sourcePath, requestedTemplatePath)) !== undefined,
            };
        }
        const content = fs.readFileSync(sourcePath, "utf8");
        const config = parseLooseSlicerConfig(content);
        return {
            source_path: sourcePath,
            source_type: extension === ".json" ? "json" : extension === ".config" ? "config" : "text",
            extracted_settings_path: sourcePath,
            summary: summarizeSliceSettings(config),
            raw_key_count: Object.keys(config).length,
        };
    }
    async resolveCollarCharmPrepared3MF(sourcePath, template3mfPath, slicerType, slicerPath, slicerProfile, printModel, printNozzle, bedType, host, bambuSerial, bambuToken, signal) {
        if (!sourcePath.toLowerCase().endsWith(".3mf")) {
            throw new Error("print_collar_charm requires a prepared .3mf project or sliced 3MF.");
        }
        try {
            const JSZip = (await import('jszip')).default;
            const zipData = fs.readFileSync(sourcePath);
            const zip = await JSZip.loadAsync(zipData);
            const hasGcode = Object.keys(zip.files).some((fileName) => fileName.match(/Metadata\/plate_\d+\.gcode/i) || fileName.endsWith('.gcode'));
            if (hasGcode) {
                return sourcePath;
            }
        }
        catch (error) {
            throw new Error(`Failed to inspect collar charm 3MF before slicing: ${error.message}`);
        }
        const printPreset = BAMBU_MODEL_PRESETS[printModel]?.(printNozzle);
        const autoSliceOptions = {
            signal,
            ...(slicerType === "orca-slicer-api" ? {} : {
                uptodate: true, ensureOnBed: true, minSave: true, skipModifiedGcodes: true,
            }),
            bedType,
        };
        try {
            const liveFilaments = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, printModel, printNozzle);
            if (liveFilaments.recommended?.load_filaments) {
                autoSliceOptions.loadFilaments = liveFilaments.recommended.load_filaments;
            }
        }
        catch (filamentError) {
            console.warn("Could not resolve live printer filaments for collar charm auto-slicing:", filamentError);
        }
        return this.sliceForPrint(sourcePath, slicerType, slicerPath, slicerProfile || template3mfPath || undefined, undefined, printPreset, autoSliceOptions);
    }
    async preflightCollarCharmPolicy(host, bambuSerial, bambuToken, bambuModel, nozzleDiameter) {
        const inventory = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, bambuModel, nozzleDiameter);
        const requiredSlots = [COLLAR_CHARM_POLICY.amsSlots.inner, COLLAR_CHARM_POLICY.amsSlots.outer];
        for (const slot of requiredSlots) {
            const tray = inventory.trays.find((candidate) => candidate.slot === slot);
            if (!tray) {
                throw new Error(`Collar charm wrapper requires AMS tray ${slot}, but that tray is not reported by the printer.`);
            }
            if (!tray.loaded) {
                throw new Error(`Collar charm wrapper requires AMS tray ${slot} to be loaded, but it is currently empty or unavailable.`);
            }
        }
        return inventory;
    }
    listTemplateRegistry(templateDir) {
        const resolvedTemplateDir = templateDir && templateDir.trim().length > 0
            ? templateDir
            : DEFAULT_TEMPLATE_DIR;
        return {
            template_dir: resolvedTemplateDir,
            templates: scanTemplateRegistry(resolvedTemplateDir),
        };
    }
    resolveTemplatePath(templateName, templateDir, sourceTypes) {
        if (!templateName || templateName.trim().length === 0) {
            return undefined;
        }
        const registry = this.listTemplateRegistry(templateDir);
        const normalizedName = sanitizeTemplateName(templateName).toLowerCase();
        const requestedName = templateName.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").toLowerCase();
        const nameMatches = registry.templates.filter((entry) => entry.name.toLowerCase() === requestedName ||
            sanitizeTemplateName(entry.name).toLowerCase() === normalizedName);
        const searchTypes = sourceTypes && sourceTypes.length > 0
            ? sourceTypes
            : ["3mf", "json", "config"];
        const match = searchTypes
            .map((sourceType) => nameMatches.find((entry) => entry.source_type === sourceType))
            .find((entry) => Boolean(entry));
        if (!match) {
            const typeHint = sourceTypes && sourceTypes.length > 0
                ? ` with source type ${sourceTypes.join("/")}`
                : "";
            const availableTypes = nameMatches.length > 0
                ? ` Available source types: ${Array.from(new Set(nameMatches.map((entry) => entry.source_type))).join(", ")}.`
                : "";
            throw new Error(`Template "${templateName}"${typeHint} not found in ${registry.template_dir}.${availableTypes}`);
        }
        return match.path;
    }
    saveTemplate(sourcePath, templateName, templateDir) {
        if (!fs.existsSync(sourcePath)) {
            throw new Error(`Template source not found: ${sourcePath}`);
        }
        const resolvedTemplateDir = templateDir && templateDir.trim().length > 0
            ? templateDir
            : DEFAULT_TEMPLATE_DIR;
        fs.mkdirSync(resolvedTemplateDir, { recursive: true });
        const sourceBaseName = path.basename(sourcePath);
        const extension = path.extname(sourceBaseName).toLowerCase();
        if (![".3mf", ".json", ".config"].includes(extension)) {
            throw new Error("Templates must be .3mf, .json, or .config files.");
        }
        const baseName = templateName && templateName.trim().length > 0
            ? sanitizeTemplateName(templateName)
            : sanitizeTemplateName(sourceBaseName
                .replace(/(\.gcode)?\.3mf$/i, "")
                .replace(/\.(json|config)$/i, ""));
        const destinationPath = path.join(resolvedTemplateDir, `${baseName}${extension}`);
        fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
        fs.copyFileSync(sourcePath, destinationPath);
        const sourceType = extension === ".3mf" ? "3mf" : extension === ".json" ? "json" : "config";
        const registryEntry = this.resolveTemplatePath(baseName, resolvedTemplateDir, [sourceType]);
        return {
            saved: true,
            template_name: baseName,
            source_path: sourcePath,
            destination_path: destinationPath,
            template_dir: resolvedTemplateDir,
            resolved_path: registryEntry,
        };
    }
    /**
     * Single source of truth for configured printer guidance state used by BOTH
     * GetPromptRequestSchema and design_guidance so prompts and tool calls never disagree.
     * Precedence:
     *  1. Multi-printer env list (BAMBU_PRINTERS / PRINTERS with >1 entries)
     *  2. Explicit BAMBU_MODEL or serial-derived Bambu model (guidance-only; print safety stays gated)
     *  3. Single-printer env list (BAMBU_PRINTERS / PRINTERS with 1 entry)
     *  4. Configured host/serial without recognized model (single unconfigured-model Bambu)
     *  5. No configured printer (0 printers -> elicit in design_guidance, neutral in prompts)
     */
    configuredDesignPrinterState() {
        const slicerType = normalizeSlicerType(DEFAULT_SLICER_TYPE);
        const envPrinters = parseConfiguredPrintersEnv(process.env.BAMBU_PRINTERS, process.env.PRINTERS);
        if (envPrinters.length > 1) {
            const { cacheKey } = buildMultiPrinterElicitation(envPrinters);
            return { kind: "multi", printers: envPrinters, cacheKey: `env:${cacheKey}` };
        }
        const serialModel = normalizeModel(SERIAL_MODELS[DEFAULT_BAMBU_SERIAL.trim().toUpperCase().slice(0, 3)] ?? "");
        const configuredModel = DEFAULT_BAMBU_MODEL || serialModel || undefined;
        if (configuredModel) {
            return {
                kind: "single",
                ctx: { printerType: "bambu", bambuModel: configuredModel, slicerType },
                cacheKey: `env:bambu:${configuredModel}`,
            };
        }
        if (envPrinters.length === 1) {
            const ctx = printerChoiceToContext(envPrinters[0], slicerType);
            return { kind: "single", ctx, cacheKey: `env:single:${JSON.stringify(ctx)}` };
        }
        if (CONFIGURED_BAMBU_HOST || CONFIGURED_BAMBU_SERIAL) {
            return { kind: "single", ctx: { printerType: "bambu", slicerType }, cacheKey: "env:bambu:unknown" };
        }
        return { kind: "none", cacheKey: "env:zero-printers" };
    }
    printerGuidanceContext() {
        const state = this.configuredDesignPrinterState();
        if (state.kind === "single") {
            return state.ctx;
        }
        return this.elicitedGuidanceCache.get(state.cacheKey) ?? {};
    }
    setElicitedGuidanceCache(cacheKey, ctx) {
        if (this.elicitedGuidanceCache.has(cacheKey)) {
            this.elicitedGuidanceCache.delete(cacheKey);
        }
        else if (this.elicitedGuidanceCache.size >= BambuPrinterMCPServer.MAX_ELICITED_GUIDANCE_CACHE) {
            const oldest = this.elicitedGuidanceCache.keys().next().value;
            if (oldest !== undefined) {
                this.elicitedGuidanceCache.delete(oldest);
                if (!this.pendingGuidanceElicitations.has(oldest)) {
                    this.guidanceCacheGenerations.delete(oldest);
                }
            }
        }
        this.elicitedGuidanceCache.set(cacheKey, ctx);
    }
    nextGuidanceGeneration(cacheKey) {
        if (!this.guidanceCacheGenerations.has(cacheKey) && this.guidanceCacheGenerations.size >= BambuPrinterMCPServer.MAX_ELICITED_GUIDANCE_CACHE) {
            for (const candidate of this.guidanceCacheGenerations.keys()) {
                if (!this.pendingGuidanceElicitations.has(candidate)) {
                    this.guidanceCacheGenerations.delete(candidate);
                    this.elicitedGuidanceCache.delete(candidate);
                    break;
                }
            }
        }
        const generation = (this.guidanceCacheGenerations.get(cacheKey) ?? 0) + 1;
        this.guidanceCacheGenerations.set(cacheKey, generation);
        return generation;
    }
    async elicitAndCacheGuidance(cacheKey, run, signal) {
        if (signal?.aborted)
            return {};
        const cached = this.elicitedGuidanceCache.get(cacheKey);
        if (cached)
            return cached;
        let entry = this.pendingGuidanceElicitations.get(cacheKey);
        if (!entry) {
            if (!this.server.getClientCapabilities()?.elicitation) {
                return {};
            }
            const controller = new AbortController();
            const generation = this.nextGuidanceGeneration(cacheKey);
            const cleanupUncachedGeneration = () => {
                if (!this.elicitedGuidanceCache.has(cacheKey) && this.guidanceCacheGenerations.get(cacheKey) === generation) {
                    this.guidanceCacheGenerations.delete(cacheKey);
                }
            };
            const promise = (async () => {
                try {
                    const resolved = await run(controller.signal);
                    if (!resolved || controller.signal.aborted || this.guidanceCacheGenerations.get(cacheKey) !== generation) {
                        cleanupUncachedGeneration();
                        return undefined;
                    }
                    this.setElicitedGuidanceCache(cacheKey, resolved);
                    return resolved;
                }
                catch {
                    cleanupUncachedGeneration();
                    return undefined;
                }
            })();
            entry = { promise, controller, waiters: 0 };
            this.pendingGuidanceElicitations.set(cacheKey, entry);
            const currentEntry = entry;
            void promise.finally(() => {
                if (this.pendingGuidanceElicitations.get(cacheKey) === currentEntry) {
                    this.pendingGuidanceElicitations.delete(cacheKey);
                }
            });
        }
        const activeEntry = entry;
        activeEntry.waiters += 1;
        let released = false;
        const releaseWaiter = (aborted) => {
            if (released)
                return;
            released = true;
            activeEntry.waiters = Math.max(0, activeEntry.waiters - 1);
            if (aborted && activeEntry.waiters === 0 && !activeEntry.controller.signal.aborted) {
                activeEntry.controller.abort();
            }
        };
        if (!signal) {
            try {
                return (await activeEntry.promise) ?? {};
            }
            finally {
                releaseWaiter(false);
            }
        }
        return await new Promise((resolve) => {
            const onAbort = () => {
                releaseWaiter(true);
                resolve({});
            };
            if (signal.aborted) {
                onAbort();
                return;
            }
            signal.addEventListener("abort", onAbort, { once: true });
            activeEntry.promise.then((value) => {
                signal.removeEventListener("abort", onAbort);
                releaseWaiter(false);
                resolve(signal.aborted ? {} : (value ?? {}));
            }, () => {
                signal.removeEventListener("abort", onAbort);
                releaseWaiter(false);
                resolve({});
            });
        });
    }
    async resolveDesignGuidanceContext(args, signal) {
        // Validate topic name and arguments FIRST before inspecting config or eliciting.
        const { bambuModel, availablePrinters } = validateDesignGuidanceArgs(args);
        const slicerType = normalizeSlicerType(DEFAULT_SLICER_TYPE);
        if (bambuModel) {
            return { printerType: "bambu", bambuModel, slicerType };
        }
        if (availablePrinters !== undefined) {
            if (availablePrinters.length === 1) {
                return printerChoiceToContext(availablePrinters[0], slicerType);
            }
            if (availablePrinters.length > 1) {
                const { message, options, cacheKey } = buildMultiPrinterElicitation(availablePrinters);
                return this.elicitAndCacheGuidance(cacheKey, async (elicitSignal) => {
                    const response = await this.server.elicitInput({
                        mode: "form",
                        message,
                        requestedSchema: {
                            type: "object",
                            properties: {
                                printer: {
                                    type: "string",
                                    title: "Printer",
                                    description: "Which connected printer are you designing for?",
                                    oneOf: options.map(({ const: value, title }) => ({ const: value, title })),
                                },
                            },
                            required: ["printer"],
                        },
                    }, { timeout: this.confirmationTimeoutMs, ...(elicitSignal ? { signal: elicitSignal } : {}) });
                    if (response.action === "accept" && typeof response.content?.printer === "string") {
                        const matched = options.find(opt => opt.const === response.content?.printer);
                        if (matched)
                            return printerChoiceToContext(matched.printer, slicerType);
                    }
                    return undefined;
                }, signal);
            }
            // Explicit empty available_printers: 0 connected printers for this call (isolated from env cache).
            const { message, options } = buildZeroPrinterElicitation("bambu");
            return this.elicitAndCacheGuidance("list:empty", async (elicitSignal) => {
                const response = await this.server.elicitInput({
                    mode: "form",
                    message,
                    requestedSchema: {
                        type: "object",
                        properties: {
                            printer: {
                                type: "string",
                                title: "Printer Model",
                                description: "Which Bambu Lab printer model are you designing for?",
                                oneOf: options,
                            },
                        },
                        required: ["printer"],
                    },
                }, { timeout: this.confirmationTimeoutMs, ...(elicitSignal ? { signal: elicitSignal } : {}) });
                if (response.action === "accept" && typeof response.content?.printer === "string") {
                    return resolveZeroPrinterChoice(response.content.printer, slicerType);
                }
                return undefined;
            }, signal);
        }
        const state = this.configuredDesignPrinterState();
        if (state.kind === "single") {
            return state.ctx;
        }
        if (state.kind === "multi") {
            const { message, options } = buildMultiPrinterElicitation(state.printers);
            return this.elicitAndCacheGuidance(state.cacheKey, async (elicitSignal) => {
                const response = await this.server.elicitInput({
                    mode: "form",
                    message,
                    requestedSchema: {
                        type: "object",
                        properties: {
                            printer: {
                                type: "string",
                                title: "Printer",
                                description: "Which connected printer are you designing for?",
                                oneOf: options.map(({ const: value, title }) => ({ const: value, title })),
                            },
                        },
                        required: ["printer"],
                    },
                }, { timeout: this.confirmationTimeoutMs, ...(elicitSignal ? { signal: elicitSignal } : {}) });
                if (response.action === "accept" && typeof response.content?.printer === "string") {
                    const matched = options.find(opt => opt.const === response.content?.printer);
                    if (matched)
                        return printerChoiceToContext(matched.printer, slicerType);
                }
                return undefined;
            }, signal);
        }
        const { message, options } = buildZeroPrinterElicitation("bambu");
        return this.elicitAndCacheGuidance(state.cacheKey, async (elicitSignal) => {
            const response = await this.server.elicitInput({
                mode: "form",
                message,
                requestedSchema: {
                    type: "object",
                    properties: {
                        printer: {
                            type: "string",
                            title: "Printer Model",
                            description: "Which Bambu Lab printer model are you designing for?",
                            oneOf: options,
                        },
                    },
                    required: ["printer"],
                },
            }, { timeout: this.confirmationTimeoutMs, ...(elicitSignal ? { signal: elicitSignal } : {}) });
            if (response.action === "accept" && typeof response.content?.printer === "string") {
                return resolveZeroPrinterChoice(response.content.printer, slicerType);
            }
            return undefined;
        }, signal);
    }
    /** The FDM design guidance as MCP prompts: the client decides when to attach each one. */
    setupPromptHandlers() {
        this.server.setRequestHandler(ListPromptsRequestSchema, async () => ({
            prompts: [...[...DESIGN_PROMPTS.filter(p => CAD_ENABLED || p.name !== "cad_design"), FDM_SLICING_PROMPT].map(({ name, title, description }) => ({ name, title, description })), ...(CAD_ENABLED ? [PASS_PROMPT] : [])],
        }));
        this.server.setRequestHandler(GetPromptRequestSchema, async (request) => {
            const ctx = this.printerGuidanceContext();
            if (request.params.name === PASS_PROMPT.name && CAD_ENABLED) {
                // The slicer slice_stl uses by default, and what it applies there (as counterpart_printer_info reports it).
                const slicerType = normalizeSlicerType(DEFAULT_SLICER_TYPE);
                const scoped = passGuidance(request.params.arguments?.context, resolvePassProfile(ctx), slicingGuidance(slicerType, bambuSliceCapabilities(slicerType), ctx));
                return { description: PASS_PROMPT.description, messages: [{ role: "user", content: { type: "text", text: JSON.stringify(scoped) } }] };
            }
            if (request.params.name === FDM_SLICING_PROMPT.name) {
                // The slicer slice_stl uses by default, and what it applies there (as counterpart_printer_info reports it).
                const slicerType = normalizeSlicerType(DEFAULT_SLICER_TYPE);
                return {
                    description: FDM_SLICING_PROMPT.description,
                    messages: [{ role: "user", content: { type: "text", text: slicingGuidance(slicerType, bambuSliceCapabilities(slicerType), ctx) } }],
                };
            }
            const prompt = DESIGN_PROMPTS.find(item => item.name === request.params.name && (CAD_ENABLED || item.name !== "cad_design"));
            if (!prompt)
                throw new McpError(ErrorCode.InvalidParams, `Unknown prompt: ${request.params.name}`);
            return {
                description: prompt.description,
                messages: [{ role: "user", content: { type: "text", text: designPromptText(prompt.name, ctx) ?? prompt.text } }],
            };
        });
    }
    setupResourceHandlers() {
        this.server.setRequestHandler(ListResourcesRequestSchema, async () => {
            return {
                resources: [
                    {
                        uri: `printer://${DEFAULT_HOST}/status`,
                        name: "Bambu Printer Status",
                        mimeType: "application/json",
                        description: "Current status of the Bambu Lab printer"
                    },
                    {
                        uri: `printer://${DEFAULT_HOST}/files`,
                        name: "Bambu Printer Files",
                        mimeType: "application/json",
                        description: "List of files on the Bambu Lab printer"
                    },
                    {
                        uri: `printer://${DEFAULT_HOST}/hms`,
                        name: "Bambu Printer HMS Diagnostics",
                        mimeType: "application/json",
                        description: "HMS and error-related fields from the latest printer status"
                    },
                    FDM_CAPABILITY_RESOURCE,
                    FDM_FIT_RESOURCE
                ],
                templates: [
                    {
                        uriTemplate: "printer://{host}/status",
                        name: "Bambu Printer Status",
                        mimeType: "application/json"
                    },
                    {
                        uriTemplate: "printer://{host}/files",
                        name: "Bambu Printer Files",
                        mimeType: "application/json"
                    },
                    {
                        uriTemplate: "printer://{host}/hms",
                        name: "Bambu Printer HMS Diagnostics",
                        mimeType: "application/json"
                    }
                ]
            };
        });
        this.server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
            const uri = request.params.uri;
            if (uri === FDM_CAPABILITY_URI) {
                return { contents: [{ uri, mimeType: FDM_CAPABILITY_RESOURCE.mimeType, text: FDM_CAPABILITY_GUIDANCE }] };
            }
            if (uri === FDM_FIT_URI) {
                return { contents: [{ uri, mimeType: FDM_FIT_RESOURCE.mimeType, text: FDM_FIT_GUIDANCE }] };
            }
            const match = uri.match(/^printer:\/\/([^\/]+)\/(.+)$/);
            if (!match) {
                throw new McpError(ErrorCode.InvalidRequest, `Invalid resource URI: ${uri}`);
            }
            const [, host, resource] = match;
            if (!isConfiguredDefaultHost(host, DEFAULT_HOST)) {
                throw new McpError(ErrorCode.InvalidRequest, `Printer resource URIs only use configured environment credentials with the configured host (${DEFAULT_HOST}); got "${host}". Use a tool call with explicit bambu_serial and bambu_token to query another printer.`);
            }
            const bambuSerial = DEFAULT_BAMBU_SERIAL;
            const bambuToken = DEFAULT_BAMBU_TOKEN;
            let content;
            if (resource === "status") {
                content = await this.bambu.getStatus(host || DEFAULT_HOST, bambuSerial, bambuToken);
            }
            else if (resource === "files") {
                content = await this.bambu.getFiles(host || DEFAULT_HOST, bambuSerial, bambuToken, DEFAULT_BAMBU_MODEL);
            }
            else if (resource === "hms") {
                const status = await this.bambu.getStatus(host || DEFAULT_HOST, bambuSerial, bambuToken);
                let diagnostics = extractPrinterDiagnostics(status);
                // The first MQTT status push may not include HMS data — the printer
                // sends basic state first, then pushes HMS/error fields on a subsequent
                // report. If we got a connection but no HMS data, wait briefly and
                // retry so the incremental merge has time to arrive.
                if (!diagnostics.hms && status.connected) {
                    await new Promise((r) => setTimeout(r, 1500));
                    const retryStatus = await this.bambu.getStatus(host || DEFAULT_HOST, bambuSerial, bambuToken);
                    diagnostics = extractPrinterDiagnostics(retryStatus);
                }
                content = diagnostics;
            }
            else {
                throw new McpError(ErrorCode.InvalidRequest, `Unknown resource: ${resource}`);
            }
            return {
                contents: [
                    {
                        uri,
                        mimeType: "application/json",
                        text: JSON.stringify(content, null, 2)
                    }
                ]
            };
        });
    }
    setupToolHandlers() {
        this.server.setRequestHandler(ListToolsRequestSchema, async () => {
            return {
                tools: workerTools([
                    {
                        name: "get_printer_status",
                        description: "Get the current status of the Bambu Lab printer",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: {
                                    type: "string",
                                    description: "Hostname or IP address of the printer (default: value from env)"
                                },
                                bambu_serial: {
                                    type: "string",
                                    description: "Serial number for the Bambu Lab printer (default: value from env)"
                                },
                                bambu_token: {
                                    type: "string",
                                    description: "Access token for the Bambu Lab printer (default: value from env)"
                                },
                                compact: {
                                    type: "boolean",
                                    description: "When true, omit the full raw MQTT report and return a concise summary with state, job, temperatures, print_error, HMS (including hidden entries), and loaded/active trays."
                                }
                            }
                        }
                    },
                    {
                        name: "get_printer_filaments",
                        description: "Get the live AMS/external filament inventory from the printer over MQTT, including loaded/empty slot summary, resolved slicer profile paths, match confidence, and recommended load_filaments when the printer model is known.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: {
                                    type: "string",
                                    description: "Hostname or IP address of the printer (default: value from env)"
                                },
                                bambu_serial: {
                                    type: "string",
                                    description: "Serial number for the Bambu Lab printer (default: value from env)"
                                },
                                bambu_token: {
                                    type: "string",
                                    description: "Access token for the Bambu Lab printer (default: value from env)"
                                },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "Optional model hint used to resolve Bambu/Orca filament profile JSONs for each tray."
                                },
                                nozzle_diameter: {
                                    type: "string",
                                    description: "Optional nozzle diameter used when resolving model-specific filament profile JSONs (default: 0.4)."
                                },
                                nozzle_volume_type: {
                                    type: "string", enum: [...VALID_NOZZLE_VOLUME_TYPES],
                                    description: "Flow rating to use when recommending an H3C spool for a uniform slice."
                                }
                            }
                        }
                    },
                    {
                        name: "resolve_3mf_ams_slots",
                        description: "Inspect a sliced 3MF and match its tray_info_idx filament requirements against the live AMS inventory. Does not upload or start a print.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to a sliced 3MF/.gcode.3mf file" },
                                plate_index: { type: "number", description: "0-based plate index to inspect (default: 0)" },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "Optional model hint used to resolve Bambu/Orca filament profile JSONs for each tray."
                                },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm (default: 0.4)" },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["three_mf_path"]
                        }
                    },
                    {
                        name: "list_3mf_plates",
                        description: "List a Bambu Studio or OrcaSlicer 3MF's plates as its designer laid them out, before slicing: plate_count, and for each plate its index (from 0; slice_stl's slice_plate is index + 1, inspect_print_file's plate_index is index), name, the objects on it, each object copy's identify_id (instances: the ids slice_stl's skip_objects takes) whether the file already holds its G-code (sliced), and filaments: the project filaments that plate prints with and only those (index from 1 = slice_stl's load_filaments/filament_colours position and print_3mf's ams_mapping position + 1; colour, material, filament_id, and the first part using it), from the slice when there is one, otherwise worked out as Bambu Studio does from the plate's parts, painting, support, layer ranges and tool changes. filaments_complete is false when a part's mesh was too large to read its painting: that plate then lists every declared filament, so offer them all rather than miss one that prints. project_filaments lists every filament the project declares, used or not (slice_stl takes one load_filaments profile per declared filament). build_items: the root 3D/3dmodel.model build items on the plate (0-based, build order); parts: each model part of the plate's objects once, with object_id (the mesh object), path when that mesh is in another model part (p:path), build_object_id (the root object a build item places), name, filament (1-based) and painted: true when slicer painting recolours some facets; draw a plate from these with the 3MF's own meshes. A plain 3MF without plate metadata is one plate. include_thumbnails adds each plate's own preview from the file (thumbnail_png_base64). Read-only.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to the 3MF (a designer's project, sliced or not)" },
                                include_thumbnails: { type: "boolean", description: "Include each plate's own preview PNG from the file, base64 (default false)" }
                            },
                            required: ["three_mf_path"]
                        }
                    },
                    {
                        name: "list_3mf_plate_objects",
                        description: "List the objects of a sliced 3MF plate that the printer can skip, one per copy, as Bambu Studio's skip dialog lists them: identify_id (id), name, whether it is already skipped, and labelObjectEnabled (the plate was sliced with object labels, which skipping needs). Use these ids with skip_objects during a running print.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to a sliced 3MF/.gcode.3mf file" },
                                plate_index: { type: "number", description: "0-based plate index to inspect (default: 0)" }
                            },
                            required: ["three_mf_path"]
                        }
                    },
                    {
                        name: "extend_stl_base",
                        description: "Extend the base of an STL file by a specified amount",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file to modify" },
                                extension_height: { type: "number", description: "Height in mm to extend the base by" }
                            },
                            required: ["stl_path", "extension_height"]
                        }
                    },
                    {
                        name: "scale_stl",
                        description: "Scale an STL file by specified factors",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file to scale" },
                                scale_x: { type: "number", description: "Scale factor for X axis (default: 1.0)" },
                                scale_y: { type: "number", description: "Scale factor for Y axis (default: 1.0)" },
                                scale_z: { type: "number", description: "Scale factor for Z axis (default: 1.0)" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    {
                        name: "rotate_stl",
                        description: "Rotate an STL file by specified angles (degrees)",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file to rotate" },
                                angle_x: { type: "number", description: "Rotation angle for X axis in degrees (default: 0)" },
                                angle_y: { type: "number", description: "Rotation angle for Y axis in degrees (default: 0)" },
                                angle_z: { type: "number", description: "Rotation angle for Z axis in degrees (default: 0)" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    {
                        name: "get_stl_info",
                        description: "Get detailed information about an STL file (bounding box, face count, dimensions)",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file to analyze" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    {
                        name: "list_templates",
                        description: "List saved slicing templates from the local template registry directory.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                template_dir: {
                                    type: "string",
                                    description: "Optional template directory override. Defaults to BAMBU_TEMPLATE_DIR or the server's configured local template registry."
                                }
                            }
                        }
                    },
                    {
                        name: "save_template",
                        description: "Copy a 3MF, JSON, or config file into the local template registry and register it under a template name.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                source_path: {
                                    type: "string",
                                    description: "Path to a local .3mf, .json, or .config file to save into the template registry."
                                },
                                template_name: {
                                    type: "string",
                                    description: "Optional template name. Defaults to the source filename without extension."
                                },
                                template_dir: {
                                    type: "string",
                                    description: "Optional template directory override. Defaults to BAMBU_TEMPLATE_DIR or the server's configured local template registry."
                                }
                            },
                            required: ["source_path"]
                        }
                    },
                    {
                        name: "get_slice_settings",
                        description: "Inspect slicer settings from a saved 3MF template or a JSON/config slicer profile without slicing anything. For a 3MF given as source_path, own_process is true when slice_stl, given this call's other arguments as it would take them (slicer_profile, template_name, template_3mf_path, layer_height, wall_loops, sparse_infill_density, quality, strength), prints the process the file carries (a designer's Bambu Studio or Orca project) unchanged. A 3MF with no slicer settings reports raw_key_count 0; a file that can't be read is an error.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                source_path: {
                                    type: "string",
                                    description: "Path to a 3MF template, extracted project_settings.config, or slicer profile JSON."
                                },
                                template_name: {
                                    type: "string",
                                    description: "Optional named template from the local registry. Without source_path it is the source read; with source_path it is the slice's template, for own_process."
                                },
                                template_dir: {
                                    type: "string",
                                    description: "Optional template directory override when resolving template_name."
                                },
                                slicer_profile: { type: "string", description: "For own_process: the slicer_profile slice_stl would be given." },
                                template_3mf_path: { type: "string", description: "For own_process: the template_3mf_path slice_stl would be given." },
                                layer_height: { type: "number", description: "For own_process: the layer_height slice_stl would be given." },
                                nozzle_diameter: { type: "string", description: "For own_process: the nozzle_diameter slice_stl would be given; layer heights are checked against it." },
                                wall_loops: { type: "number", description: "For own_process: the wall_loops slice_stl would be given." },
                                sparse_infill_density: { type: "string", description: "For own_process: the sparse_infill_density slice_stl would be given." },
                                enable_support: { type: "boolean", description: "For own_process: the enable_support slice_stl would be given." },
                                support_type: { type: "string", description: "For own_process: the support_type slice_stl would be given." },
                                process_intent: processSchema, ...PRINT_QUALITY_PROPERTIES
                            }
                        }
                    },
                    {
                        name: "slice_with_template",
                        description: "Slice an STL or 3MF using a named template from the local registry. This is a higher-level wrapper around slice_stl for template-based workflows.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL or 3MF file to slice" },
                                template_name: { type: "string", description: "Named template from the local registry." },
                                template_dir: { type: "string", description: "Optional template directory override when resolving template_name." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Using the wrong model can damage the printer."
                                },
                                slicer_type: {
                                    type: "string",
                                    enum: SLICER_SCHEMA_VALUES,
                                    description: "Type of slicer to use. Bambu-compatible choices (bambustudio, orcaslicer, orcaslicer-bambulab) export sliced 3MF; aliases such as fulu-orca and orca-studio are accepted."
                                },
                                slicer_path: { type: "string", description: "Path to the slicer executable (default: value from env). Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                slicer_profile: { type: "string", description: "Explicit slicer profile/config file. Overrides the named template only when provided in the tool call." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm (default: 0.4)" },
                                bed_type: {
                                    type: "string",
                                    enum: [...VALID_BED_TYPES],
                                    description: "Bed plate type for slicing (default: textured_plate)."
                                },
                                nozzle_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_TYPES],
                                    description: "Bambu-compatible slicing: the hotend nozzle material installed on the printer (default: BAMBU_NOZZLE_TYPE, else the model preset's stock nozzle, usually stainless_steel). Printing compares it with the printer's reported nozzle."
                                },
                                nozzle_volume_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_VOLUME_TYPES],
                                    description: "Bambu-compatible slicing: the flow type of the nozzle installed on the printer (default: BAMBU_NOZZLE_VOLUME_TYPE, else standard). high_flow uses the presets' High Flow values, such as the filament's High Flow max volumetric speed, and is refused if the machine preset has no High Flow variant. Printing compares it with the printer's reported nozzle flow."
                                },
                                filament_nozzles: FILAMENT_NOZZLES,
                                use_printer_filaments: { type: "boolean", description: "When true, and no explicit slicer profile or load_filaments override is provided, use the printer's current or first loaded AMS filament as the slicer filament profile." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                load_filaments: { type: "string", description: "Override filament profiles. Semicolon-separated paths to filament JSON configs." },
                                custom_filaments: {
                                    type: "array",
                                    maxItems: 64,
                                    description: "Positional custom filament profile specifications compiled against installed slicer presets. Each entry is either null (keep load_filaments[i]) or a CustomFilamentSpec with editable temps, flow, volumetric speed, cooling, retraction and colour/opacity.",
                                    items: { anyOf: [{ type: "null" }, CUSTOM_FILAMENT_SPEC_SCHEMA] },
                                },
                                load_filament_ids: { type: "string", description: "Optional filament-to-object mapping string." },
                                filament_colours: { type: "string", description: "Optional slot colours, one #RRGGBB per filament slot in order, separated by ';' (e.g. '#161616;#FFFFFF'). Defaults to the input 3MF's project colours, else the BambuStudio default." },
                                ensure_on_bed: { type: "boolean", description: "Lift floating models onto the bed." },
                                arrange: { type: "boolean", description: "Auto-arrange objects on the build plate." },
                                orient: { type: "boolean", description: "Auto-orient model for optimal printability." },
                                repetitions: { type: "number", description: "Total copies of an STL, using clone_objects internally. Do not also pass clone_objects. The slicer may place copies on multiple plates; print_3mf prints one selected plate per call. For 3MF input, select slice_plate explicitly." },
                                scale: { type: "number", description: "Uniform scale factor." },
                                rotate: { type: "number", description: "Z-axis rotation in degrees." },
                                rotate_x: { type: "number", description: "X-axis rotation in degrees." },
                                rotate_y: { type: "number", description: "Y-axis rotation in degrees." },
                                min_save: { type: "boolean", description: "Produce smaller output 3MF." },
                                skip_modified_gcodes: { type: "boolean", description: "Ignore stale custom gcodes in the 3MF." },
                                pause_at_layers: { type: "array", items: { type: "integer", minimum: 2 }, description: "Pause before each of these layers (1-based, as Bambu Studio and OrcaSlicer number them in the preview), for example to drop in magnets or nuts. The slicer writes the printer's own pause G-code there (M400 U1 on Bambu printers); the printer stops by itself and waits for Resume. Bambu Studio or OrcaSlicer CLI only. Pauses already in a project 3MF are kept." },
                                slice_plate: { type: "number", description: "Which plate index to slice. 0 = all plates." }
                            },
                            required: ["stl_path", "template_name", "bambu_model"]
                        }
                    },
                    {
                        name: "slice_stl",
                        description: "Slice an STL or 3MF file using a slicer to generate printable G-code or sliced 3MF. IMPORTANT: bambu_model must be specified to ensure the slicer generates safe G-code for the correct printer. The text result is the sliced file's path. When Bambu Studio or OrcaSlicer writes a result.json, structuredContent.slicer_result carries it verbatim, success or error: error_string, return_code and each sliced_plates[].warning_message, such as a floating cantilever. structuredContent.slicer_report says whether it failed; for a failure, its message is a plain sentence for a person and slicer_message keeps the slicer's words, which a failed slice's text gives after that sentence. When a slice that worked warns of floating regions, next carries the stop rule (one targeted fix and one re-slice, then report it or slice with supports on) and, for an STL the slicer did not turn, structuredContent.floating_regions lists where they are: x and y in the STL's own millimetres, z above its lowest point, and depth_mm, how far each hangs below where it joins the rest. A slice in two or more colours carries filament_feed: the colours, the filament changes the slicer reports, and whether the printer can feed them (its AMS trays and external spools from a fresh status read; unknown without one). When the printer is known not to (no AMS, or fewer filaments than colours), slice_stl refuses with code needs-more-filaments, filament_slots, filament_changes and a plain slicer_report.message, unless manual_filament_changes is true; when it is unknown, the slice succeeds and slicer_report.message says how many times it would stop without an AMS. A 3MF that carries its own process settings (a designer's Bambu Studio or Orca project) slices with them unless slicer_profile, template_name or template_3mf_path is given; the machine still comes from bambu_model. quality and strength adjust that process, and strength never lowers its walls or infill.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                section_probe: sectionProbeInput,
                                cache_only: { type: "boolean", description: "Only return a slice matching the resolved inputs and executable. A miss returns cache_miss without invoking the slicer." },
                                recipe_only: { type: "boolean", description: "Resolve the exact slicer invocation and return structuredContent.slice_recipe without launching the slicer, calling remote APIs, or reading/writing the slice cache." },
                                include_insert_diagrams: { type: "boolean", description: "For a graphical client only. Include small pause-layer PNGs in insert_plan.steps, showing the upward poles from the verified slice. Omit for text answers." },
                                stl_path: { type: "string", description: "Path to the STL or 3MF file to slice" },
                                manual_filament_changes: { type: "boolean", description: "The person will change filament by hand: a slice in more colours than the printer can feed (no AMS) is returned, with the number of changes, instead of refused with needs-more-filaments." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Using the wrong model can damage the printer."
                                },
                                slicer_type: {
                                    type: "string",
                                    enum: SLICER_SCHEMA_VALUES,
                                    description: "Type of slicer to use. Bambu-compatible choices (bambustudio, orcaslicer, orcaslicer-bambulab) export sliced 3MF; aliases such as fulu-orca and orca-studio are accepted."
                                },
                                slicer_path: { type: "string", description: "Path to the slicer executable (default: value from env). Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                slicer_profile: { type: "string", description: "Path to an optional process profile/config file. The exact bambu_model/nozzle machine preset is still required." },
                                template_3mf_path: { type: "string", description: "Optional template 3MF whose embedded Bambu slicer settings should be reused when slicing a new STL or 3MF." },
                                template_name: { type: "string", description: "Optional named template from the local registry. Resolves to template_3mf_path automatically." },
                                template_dir: { type: "string", description: "Optional template directory override when resolving template_name." },
                                nozzle_diameter: { type: "string", default: DEFAULT_NOZZLE_DIAMETER, description: "Nozzle diameter in mm. Defaults to the server configuration." },
                                bed_type: {
                                    type: "string",
                                    enum: [...VALID_BED_TYPES],
                                    description: "Bed plate type for slicing (default: textured_plate)."
                                },
                                nozzle_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_TYPES],
                                    description: "Bambu-compatible slicing: the hotend nozzle material installed on the printer (default: BAMBU_NOZZLE_TYPE, else the model preset's stock nozzle, usually stainless_steel). Printing compares it with the printer's reported nozzle."
                                },
                                filament_nozzles: FILAMENT_NOZZLES,
                                nozzle_volume_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_VOLUME_TYPES],
                                    description: "Bambu-compatible slicing: the flow type of the nozzle installed on the printer (default: BAMBU_NOZZLE_VOLUME_TYPE, else standard). high_flow uses the presets' High Flow values, such as the filament's High Flow max volumetric speed, and is refused if the machine preset has no High Flow variant. Printing compares it with the printer's reported nozzle flow."
                                },
                                use_printer_filaments: { type: "boolean", description: "When true, and no explicit slicer profile or load_filaments override is provided, use the printer's current or first loaded AMS filament as the slicer filament profile. Template 3MF process settings can still be used at the same time." },
                                uptodate: { type: "boolean", description: "Refresh 3MF preset configs to match the latest BambuStudio version. Use when slicing downloaded or older 3MF files to prevent stale-config failures." },
                                repetitions: { type: "number", description: "Slice N identical copies of the model. Bambu Studio and OrcaSlicer copy an STL with --clone-objects; do not also pass clone_objects. Copies may need multiple plates; print_3mf prints one selected plate per call. For 3MF input, select slice_plate explicitly." },
                                orient: { type: "boolean", description: "Auto-orient the model for optimal printability (minimize supports, maximize bed adhesion). Recommended for raw STL imports that lack a pre-set orientation." },
                                arrange: { type: "boolean", description: "Auto-arrange all objects on the build plate with optimal spacing; STL input is arranged by default, and a 3MF with several plates keeps its layout. Set false only to keep a single-plate 3MF's layout too: an STL that is not already on the plate then fails to slice." },
                                ensure_on_bed: { type: "boolean", description: "Detect models floating above the bed and lower them onto the build surface. Safety net for imported models with incorrect Z origins." },
                                clone_objects: { type: "string", description: "Clone the loaded model: total copies as a single integer, e.g. '3'. The Bambu-style CLIs count copies per input file and this tool loads one file, so a comma-separated list is rejected by the slicer." },
                                skip_objects: { type: "string", description: "Skip these object copies when slicing, by identify_id, comma-separated (e.g. '78,92'). The ids are the instances list_3mf_plates gives for each plate; they are not positions. Useful for multi-object 3MFs where you only want to print some parts." },
                                load_filaments: { type: "string", description: "Override filament profiles. Semicolon-separated paths to filament JSON configs, e.g. 'pla_basic.json;petg_cf.json'." },
                                filament_profile: { type: "string", description: "Compatibility alias for load_filaments. Semicolon-separated Orca/Bambu filament profile JSON paths." },
                                custom_filaments: {
                                    type: "array",
                                    maxItems: 64,
                                    description: "Positional custom filament profile specifications compiled against installed slicer presets. Each entry is either null (keep load_filaments[i]) or a CustomFilamentSpec with editable temps, flow, volumetric speed, cooling, retraction and colour/opacity.",
                                    items: { anyOf: [{ type: "null" }, CUSTOM_FILAMENT_SPEC_SCHEMA] },
                                },
                                load_filament_ids: { type: "string", description: "Map filaments to objects/parts. Comma-separated IDs matching load_filaments order, e.g. '1,2,3,1' assigns filament 1 to objects 0 and 3." },
                                filament_colours: { type: "string", description: "Optional slot colours, one #RRGGBB per filament slot in order, separated by ';' (e.g. '#161616;#FFFFFF'). Defaults to the input 3MF's project colours, else the BambuStudio default." },
                                enable_timelapse: { type: "boolean", description: "Insert timelapse parking moves into gcode. The toolhead parks at a fixed position each layer for camera capture. Adds ~10% print time." },
                                allow_mix_temp: { type: "boolean", description: "Allow filaments with different temperature requirements on the same plate. Bambu Studio refuses such a plate without it, for example PLA with ABS. PLA with PETG needs no flag." },
                                scale: { type: "number", description: "Uniform scale factor applied to all axes. 1.0 = original size, 2.0 = double, 0.5 = half. Applied before slicing." },
                                rotate: { type: "number", description: "Rotate the model around the Z-axis (vertical) by this many degrees before slicing. Positive = counterclockwise when viewed from above." },
                                rotate_x: { type: "number", description: "Rotate the model around the X-axis by this many degrees before slicing. Useful for reorienting prints for better layer adhesion." },
                                rotate_y: { type: "number", description: "Rotate the model around the Y-axis by this many degrees before slicing. Useful for reorienting prints for better layer adhesion." },
                                min_save: { type: "boolean", description: "Write a smaller output 3MF by omitting non-essential metadata. Reduces file size for faster FTP upload to the printer." },
                                skip_modified_gcodes: { type: "boolean", description: "Strip custom start/end gcodes embedded in the 3MF. Recommended for downloaded 3MFs since custom gcodes from other users' profiles may be unsafe for your printer." },
                                pause_at_layers: { type: "array", items: { type: "integer", minimum: 2 }, description: "Pause before each of these layers (1-based, as Bambu Studio and OrcaSlicer number them in the preview), for example to drop in magnets or nuts. The slicer writes the printer's own pause G-code there (M400 U1 on Bambu printers); the printer stops by itself and waits for Resume. Bambu Studio or OrcaSlicer CLI only. Pauses already in a project 3MF are kept." },
                                slice_plate: { type: "number", description: "Which plate index to slice. 0 = all plates for local slicers; remote slicing defaults to plate 1 and rejects 0. Use 1, 2, etc. to slice only a specific plate in multi-plate 3MF projects." },
                                process_intent: processSchema, ...PRINT_QUALITY_PROPERTIES,
                                layer_height: { type: "number", exclusiveMinimum: 0, description: "Layer height in mm, such as 0.28 (draft), 0.2 (standard) or 0.12 (fine). Written as the process preset's layer_height over the machine and process preset this tool resolves; at most the nozzle diameter. Bambu-compatible slicers only." },
                                wall_loops: { type: "integer", minimum: 0, maximum: 1000, description: "Number of walls (perimeters), written as the process preset's wall_loops. Bambu-compatible slicers only." },
                                sparse_infill_density: { type: "string", pattern: "^\\s*\\d+(\\.\\d+)?\\s*%\\s*$", description: "Sparse infill density as a percentage, such as \"15%\", written as the process preset's sparse_infill_density. Bambu-compatible slicers only." },
                                enable_support: { type: "boolean", description: "Turn support generation on or off, written as the process preset's enable_support. Bambu-compatible slicers only." },
                                support_type: { type: "string", enum: ["normal(auto)", "tree(auto)", "normal(manual)", "tree(manual)"], description: "Support style, written as the process preset's support_type. Bambu-compatible slicers only." },
                                support_threshold_angle: { type: "integer", minimum: 0, maximum: 90, description: "Overhang threshold in degrees for automatic supports, written as the process preset's support_threshold_angle (0 leaves it to the slicer: Bambu Studio keeps its preset's angle). Bambu-compatible slicers only." }
                            },
                            required: ["stl_path", "bambu_model"]
                        }
                    },
                    {
                        name: "list_printer_files",
                        description: "List cache/, timelapse/ and logs/ on the printer. On H2, A1 and A1 mini, top-level files also appear in directories[\"/\"] and in files as /<name>. Absent directories appear in missingDirectories.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            }
                        }
                    },
                    {
                        name: "download_printer_file",
                        description: "Download a file from the printer's SD card over FTPS to a local path, such as a timelapse video from timelapse/, a log from logs/, or a stored print file. Read-only on the printer. Bare names default to cache/<name>; pass a relative path like timelapse/video.avi for cache/, timelapse/ or logs/, or /<name> as list_printer_files reports it for a top-level file on H2 (not X2D), H3C, A1 or A1 mini. Path traversal segments (..), empty or . segments, backslashes, and control characters are rejected, files are limited to 512 MiB, the parent folder of save_path must exist, and an existing local file is replaced only with overwrite:true.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                filename: {
                                    type: "string",
                                    description: "File to download. Bare names default to cache/<name>; pass a relative path like timelapse/video.avi to target other allowed directories, or /<name> as list_printer_files reports it for a top-level file on H2 (not X2D), H3C, A1 or A1 mini."
                                },
                                save_path: {
                                    type: "string",
                                    description: "Local destination file path. Its parent folder must already exist. An existing file is only replaced when overwrite is true."
                                },
                                overwrite: {
                                    type: "boolean",
                                    description: "Must be true to replace an existing file at save_path. When false or omitted an existing file is refused before contacting the printer."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["filename", "save_path"]
                        }
                    },
                    {
                        name: "bambu_connect_import_file",
                        description: "Open an existing G-code or sliced 3MF file in the signed-in Bambu Connect app through its official URL scheme. This is a cloud-mode handoff and does not start printing by itself.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                file_path: { type: "string", description: "Readable local path to a .gcode, .3mf, or .gcode.3mf file" },
                                name: { type: "string", description: "Optional project name shown by Bambu Connect" },
                                version: { type: "string", description: "Optional integration version sent to Bambu Connect (default: 1.0.0)" }
                            },
                            required: ["file_path"]
                        }
                    },
                    {
                        name: "bambu_network_bridge_status",
                        description: "Inspect or probe the FULU OrcaSlicer-bambulab BambuNetwork bridge runtime used for cloud and restored BambuNetwork printing.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                connect: { type: "boolean", description: "When true, start the bridge command and run a handshake plus agent initialization probe." },
                                bridge_command: { type: "string", description: "Override command for the FULU bridge host or macOS/WSL wrapper; defaults to BAMBU_NETWORK_BRIDGE_COMMAND. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                bambu_network_config_dir: { type: "string", description: "Config/log directory used by the BambuNetwork agent; defaults to BAMBU_NETWORK_CONFIG_DIR or a user config directory." },
                                country_code: { type: "string", description: "BambuNetwork country code, such as US, used by the agent during startup." },
                                user_info: { type: "string", description: "Optional BambuNetwork user_info JSON string to pass to net.change_user after the agent starts." },
                                timeout_ms: { type: "number", description: "Bridge request timeout in milliseconds for the connect probe." }
                            }
                        }
                    },
                    {
                        name: "open_bamboo_networking_status",
                        description: "Inspect installation state, pinned ClusterM/open-bamboo-networking release/ABI, config paths, and optional offline plug-in load check (--check-plugin) without contacting any printer or network.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                check_plugin: { type: "boolean", description: "Run the native helper's offline --check-plugin verification against the installed Open Bamboo Networking library (default: false)." }
                            },
                            additionalProperties: false
                        }
                    },
                    {
                        name: "bambu_network_call",
                        description: "Call a raw FULU OrcaSlicer-bambulab BambuNetwork bridge method, optionally with an initialized network agent injected into the payload.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                method: { type: "string", description: "FULU bridge method name, for example bridge.handshake, net.is_user_login, or net.get_user_selected_machine." },
                                payload: { type: "object", description: "JSON payload passed to the bridge method." },
                                with_agent: { type: "boolean", description: "When true, initialize a BambuNetwork agent and add its agent id to the payload before calling the method." },
                                bridge_command: { type: "string", description: "Override command for the FULU bridge host or macOS/WSL wrapper; defaults to BAMBU_NETWORK_BRIDGE_COMMAND. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                bambu_network_config_dir: { type: "string", description: "Config/log directory used by the BambuNetwork agent; defaults to BAMBU_NETWORK_CONFIG_DIR or a user config directory." },
                                country_code: { type: "string", description: "BambuNetwork country code, such as US, used by the agent during startup." },
                                user_info: { type: "string", description: "Optional BambuNetwork user_info JSON string to pass to net.change_user after the agent starts." },
                                timeout_ms: { type: "number", description: "Bridge request timeout in milliseconds." }
                            },
                            required: ["method"]
                        }
                    },
                    {
                        name: "print_3mf_bambu_network",
                        description: "Print a 3MF through FULU OrcaSlicer-bambulab's restored BambuNetwork path instead of the MCP LAN MQTT/FTPS path.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to the 3MF file to print; unsliced 3MFs are auto-sliced before sending." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Using the wrong model can damage the printer."
                                },
                                connection_type: { type: "string", enum: ["cloud", "lan"], description: "BambuNetwork connection type to put in FULU PrintParams; cloud uses restored internet printing, lan uses local bridge printing." },
                                bambu_network_method: { type: "string", enum: BAMBU_NETWORK_PRINT_METHODS, description: "FULU print method to invoke; defaults to start_local_print for lan, and for cloud to Bambu Studio's order: start_local_print_with_record, then start_print if that fails." },
                                dev_id: { type: "string", description: "Bambu device id used by BambuNetwork; defaults to BAMBU_DEV_ID or BAMBU_SERIAL." },
                                dev_ip: { type: "string", description: "Printer IP address for LAN/local bridge methods; defaults to host when provided." },
                                host: { type: "string", description: "Printer host or IP address, used as dev_ip for LAN/local bridge methods." },
                                bambu_serial: { type: "string", description: "Fallback Bambu device id when dev_id is not supplied." },
                                bambu_token: { type: "string", description: "Printer access code/password for LAN/local bridge methods." },
                                username: { type: "string", description: "Printer username for LAN/local bridge methods; defaults to bblp." },
                                password: { type: "string", description: "Printer password/access code override for LAN/local bridge methods." },
                                bed_type: { type: "string", enum: [...VALID_BED_TYPES], description: "Bed plate type currently installed (default: textured_plate)." },
                                nozzle_type: { type: "string", enum: [...VALID_NOZZLE_TYPES], description: "Installed nozzle material, used when the 3MF must be auto-sliced (default: BAMBU_NOZZLE_TYPE, else the preset's stock nozzle)." },
                                nozzle_volume_type: { type: "string", enum: [...VALID_NOZZLE_VOLUME_TYPES], description: "Installed nozzle flow type, used when the 3MF must be auto-sliced (default: BAMBU_NOZZLE_VOLUME_TYPE, else standard)." },
                                plate_index: { type: "number", description: "Zero-based plate index to print from the sliced 3MF; converted to FULU's one-based PrintParams plate_index." },
                                project_name: { type: "string", description: "Optional project name returned in the result; defaults to the 3MF filename without extension. The printer job and stored file use the server's unique checked name so resume_print can bind to the inspected file." },
                                preset_name: { type: "string", description: "Optional preset name sent in FULU PrintParams; defaults to project plus one-based plate index." },
                                task_name: { type: "string", description: "Optional project label when project_name is omitted. The submitted task name uses a unique inspected-job identity for safe resume." },
                                config_filename: { type: "string", description: "Optional config 3MF path for cloud print; defaults to the same 3MF path." },
                                bridge_command: { type: "string", description: "Override command for the FULU bridge host or macOS/WSL wrapper; defaults to BAMBU_NETWORK_BRIDGE_COMMAND. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                bambu_network_config_dir: { type: "string", description: "Config/log directory used by the BambuNetwork agent; defaults to BAMBU_NETWORK_CONFIG_DIR or a user config directory." },
                                country_code: { type: "string", description: "BambuNetwork country code, such as US, used by the agent during startup." },
                                user_info: { type: "string", description: "Optional BambuNetwork user_info JSON string to pass to net.change_user after the agent starts." },
                                timeout_ms: { type: "number", description: "Bridge request timeout in milliseconds." },
                                slicer_type: { type: "string", enum: SLICER_SCHEMA_VALUES, description: "Slicer to use only if auto-slicing an unsliced 3MF; use orcaslicer-bambulab for FULU's fork." },
                                slicer_path: { type: "string", description: "Path to the slicer executable for auto-slicing; defaults to value from env or a platform default. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                slicer_profile: { type: "string", description: "Path to an optional slicer profile/config file for auto-slicing." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm for auto-slicing (default: 0.4)." },
                                nozzle_diameters: { type: "array", minItems: 1, maxItems: 2, items: { type: "number", enum: [0.2, 0.4, 0.6, 0.8] }, description: "Complete per-nozzle diameters for pre-sliced jobs, e.g. [0.4, 0.6]. Omit to verify file metadata against every reported nozzle; cannot combine with nozzle_diameter." },
                                use_ams: { type: "boolean", description: "Whether to use the AMS; defaults to auto-detect from the 3MF mapping." },
                                ams_mapping: { type: "array", description: "AMS slot mapping array used by both local MCP printing and FULU PrintParams. Same tray values as print_3mf: 254 = external spool; on dual-nozzle printers 254 = left/deputy nozzle external and 255 = right/main nozzle external.", items: { type: "number" } },
                                ams_slots: { type: "array", description: "Per-used-filament AMS slot list, matching the local LAN print path (254/255 external spool rules as in print_3mf).", items: { type: "number" } },
                                ams_mapping_bridge: { type: "string", description: "Raw JSON string override for FULU PrintParams ams_mapping when the automatic array is not enough." },
                                ams_mapping2: { type: "string", description: "Raw JSON string for FULU PrintParams ams_mapping2, matching OrcaSlicer-bambulab's v1 AMS mapping field." },
                                ams_mapping_info: { type: "string", description: "Raw JSON string for FULU PrintParams ams_mapping_info, matching OrcaSlicer-bambulab's detailed AMS mapping field." },
                                nozzle_mapping: { type: "string", description: "Raw JSON string for FULU PrintParams nozzle_mapping." },
                                nozzles_info: { type: "string", description: "Raw JSON string for FULU PrintParams nozzles_info." },
                                bed_leveling: { type: "boolean", description: "Auto bed leveling on or off. Omit to send what Bambu Studio's Send dialog would: the choice saved in BambuStudio.conf for this printer, else Studio's default." },
                                flow_calibration: { type: "boolean", description: "Flow calibration task boolean. Omission resolves Studio settings (auto on P1/P1S); direct MQTT sends false for auto but does not transmit the integer auto mode. The result calibration report distinguishes resolved and transmitted options." },
                                vibration_calibration: { type: "boolean", description: "Vibration calibration (default false, as Bambu Studio sends)." },
                                layer_inspect: { type: "boolean", description: "First-layer inspection where supported (default true, as Bambu Studio sends)." },
                                timelapse: { type: "boolean", description: "Enable timelapse recording in FULU PrintParams (default: BAMBU_DEFAULT_TIMELAPSE, else false)." },
                                compact: { type: "boolean", description: "When true, return updateCount and the last few updates instead of every progress line." },
                                use_ssl_for_ftp: { type: "boolean", description: "Whether FULU local print should use SSL for FTP (default: true)." },
                                use_ssl_for_mqtt: { type: "boolean", description: "Whether FULU local print should use SSL for MQTT (default: true)." },
                                external_change_assist: { type: "boolean", description: "Enable FULU PrintParams task_ext_change_assist for external filament change assistance." },
                                try_emmc_print: { type: "boolean", description: "Store the job on internal storage (eMMC) instead of the SD card or USB stick. FULU bridge: default false. X2D native printing: omit to use a ready card, else eMMC." },
                                extra_options: { type: "string", description: "Raw JSON string or text for FULU PrintParams extra_options." },
                                client_job_id: { type: "number", description: "Optional client job id sent to the bridge; defaults to the current timestamp." }
                            },
                            required: ["three_mf_path", "bambu_model"]
                        }
                    },
                    ...CAMERA_STREAM_TOOLS,
                    {
                        name: "camera_snapshot",
                        description: "Capture a single JPEG frame from the printer's chamber camera. A1/P1 use TCP-on-6000; X1/P2S/H2/X2D use RTSP via ffmpeg. Returns JPEG as base64; pass save_path to also write the bytes to disk.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                save_path: { type: "string", description: "Optional absolute path to write the JPEG to disk. If omitted, only the base64 payload is returned." },
                                compact: { type: "boolean", description: "When true (requires save_path), omit the base64 image payload and return only path, size, format, transport, and timestamp." },
                                timeout_ms: { type: "number", description: "Max ms to wait for a live frame (default 8000). A1/P1 cameras first replay a buffered frame, which is skipped, so a live frame takes about 3 s, longer on cold start." },
                                bambu_model: { type: "string", description: "Printer model. Used to route to the correct protocol or fail fast on unsupported models. Defaults to BAMBU_MODEL." },
                                experimental: { type: "boolean", description: "Deprecated and ignored. Earlier this flag let callers probe H2 series via the A1/P1 TCP-on-6000 path; live testing on an H2S confirmed H2 uses RTSP instead, so the flag has no effect now." },
                                ffmpeg_path: { type: "string", description: "Override path to the ffmpeg binary used by the RTSP path. Defaults to FFMPEG_PATH or ffmpeg via $PATH. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1. Required only for the RTSP transport (X1, P2S, H2 series, X2D)." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            }
                        }
                    },
                    {
                        name: "delete_printer_file",
                        description: "Delete a file from the Bambu Lab printer's SD card via FTPS. Destructive: requires confirm:true. Restricted to cache/, timelapse/, and logs/ directories, plus top-level files on H2 (except X2D), A1 and A1 mini. Path traversal segments (..) are rejected.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                filename: {
                                    type: "string",
                                    description: "File to delete. Bare names default to cache/<name>; pass a relative path like timelapse/foo.mp4 to target other allowed directories, or /<name> as list_printer_files reports it for a top-level file on H2, A1 or A1 mini."
                                },
                                confirm: {
                                    type: "boolean",
                                    description: "Must be true to actually delete. When false or omitted the call returns without sending an FTP request."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["filename"]
                        }
                    },
                    {
                        name: "upload_gcode",
                        description: "Inspect a G-code file and upload a uniquely named copy without overwriting existing printer files.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                filename: { type: "string", description: "Name for the file on the printer" },
                                gcode: { type: "string", description: "G-code content to upload, or a readable local .gcode path. Required unless gcode_path is provided. For large files, prefer gcode_path." },
                                gcode_path: { type: "string", description: "Local path to a .gcode file to upload. Required unless gcode is provided. This avoids sending large G-code bodies through the MCP request." },
                                bambu_model: { type: "string", enum: [...VALID_BAMBU_MODELS], description: "Required printer model for inspecting the uploaded G-code, even when not starting it." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["filename"]
                        }
                    },
                    {
                        name: "upload_file",
                        description: "Upload a local file to the Bambu Lab printer",
                        inputSchema: {
                            type: "object",
                            properties: {
                                file_path: { type: "string", description: "Local path to the file to upload" },
                                filename: { type: "string", description: "Name for the file on the printer" },
                                print: { type: "boolean", description: "Start printing after upload (default: false)" },
                                connection_mode: {
                                    type: "string",
                                    enum: ["lan_mqtt_ftps", "bambu_native", "open_bamboo_networking"],
                                    description: "Upload transport; open_bamboo_networking uses the open-source ClusterM/open-bamboo-networking plug-in across supported models; bambu_native uses Bambu's installed networking plug-in for X2D or X1C. Never starts printing."
                                },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "Required for every printable .gcode or .3mf upload, including upload-only operations."
                                },
                                project_name: { type: "string", description: "Optional project name passed to the native X2D uploader; defaults to filename." },
                                preset_name: { type: "string", description: "Optional printer preset name passed to the native X2D uploader." },
                                bed_type: { type: "string", enum: [...VALID_BED_TYPES], description: "Bed plate type for the native X2D uploader (default: textured_plate)." },
                                plate_index: { type: "integer", minimum: 0, description: "Zero-based plate index passed to the native X2D uploader (default: 0)." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["file_path", "filename"]
                        }
                    },
                    {
                        name: "start_print",
                        description: "Start printing a G-code file already on the Bambu Lab printer. Alias of start_print_job for upstream MCP compatibility.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                filename: { type: "string", description: "Name of the file to print" },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Starting G-code for the wrong model can damage the printer."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["filename", "bambu_model"]
                        }
                    },
                    {
                        name: "start_print_job",
                        description: "Start printing a G-code file already on the Bambu Lab printer",
                        inputSchema: {
                            type: "object",
                            properties: {
                                filename: { type: "string", description: "Name of the file to print. A bare name means cache/<name>; /<name>, as list_printer_files and upload_file report it, is a top-level file on H2, A1 or A1 mini." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Starting G-code for the wrong model can damage the printer."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["filename", "bambu_model"]
                        }
                    },
                    {
                        name: "cancel_print",
                        description: "Cancel the current print job on the Bambu Lab printer",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                connection_mode: { type: "string", enum: ["lan_mqtt_ftps", "bambu_network", "bambu_native", "open_bamboo_networking"], description: "The connection the print used. Defaults to BAMBU_DEFAULT_CONNECTION_MODE, the same default print_3mf uses, else the model's route." },
                                connection_type: { type: "string", enum: ["lan", "cloud"], description: "FULU BambuNetwork connection type the print used. Defaults to BAMBU_DEFAULT_CONNECTION_TYPE, as for print_3mf. Authenticated controls support lan." }
                            }
                        }
                    },
                    {
                        name: "pause_print",
                        description: "Pause the current print job on the Bambu Lab printer (resumable via resume_print)",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                connection_mode: { type: "string", enum: ["lan_mqtt_ftps", "bambu_network", "bambu_native", "open_bamboo_networking"], description: "The connection the print used. Defaults to BAMBU_DEFAULT_CONNECTION_MODE, the same default print_3mf uses, else the model's route." },
                                connection_type: { type: "string", enum: ["lan", "cloud"], description: "FULU BambuNetwork connection type the print used. Defaults to BAMBU_DEFAULT_CONNECTION_TYPE, as for print_3mf. Authenticated controls support lan." }
                            }
                        }
                    },
                    {
                        name: "resume_print",
                        description: "Resume a paused job that this server inspected and started. It re-downloads the job's file over FTPS and compares its SHA-256, asks a person to confirm only when the file could not be re-read, and reads the printer again before sending. A job that was cancelled, ended or replaced is never resumed. Returns jobName and bytesVerified.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                connection_mode: { type: "string", enum: ["lan_mqtt_ftps", "bambu_network", "bambu_native", "open_bamboo_networking"], description: "The connection the print used. Defaults to BAMBU_DEFAULT_CONNECTION_MODE, the same default print_3mf uses, else the model's route." },
                                connection_type: { type: "string", enum: ["lan", "cloud"], description: "FULU BambuNetwork connection type the print used. Defaults to BAMBU_DEFAULT_CONNECTION_TYPE, as for print_3mf. Authenticated controls support lan." }
                            }
                        }
                    },
                    {
                        name: "x2d_native_control",
                        description: "Read calibration results or update X2D AMS metadata/calibration selection through the installed plug-in. Raw motion, heating, task control, and safety-setting changes are rejected.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                message_json: { type: "string", description: "JSON print envelope for ams_filament_setting, extrusion_cali_sel, extrusion_cali_get, extrusion_cali_get_result, or flowrate_get_result. A sequence_id is required; extra fields are rejected." },
                                qos: { type: "number", description: "MQTT QoS used by Bambu Studio (0 or 1; default 0)." },
                                flag: { type: "number", description: "Bambu networking plug-in command flag (0 or 1; default 0)." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["message_json"]
                        }
                    },
                    {
                        name: "clear_hms_errors",
                        description: "Send one confirmed clean_print_error request and check a fresh report. Review still_present or unconfirmed results at the printer. Never retry automatically.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            }
                        }
                    },
                    {
                        name: "set_print_speed",
                        description: "Set the active print speed mode: silent, standard, sport, or ludicrous.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                mode: {
                                    type: "string",
                                    enum: ["silent", "standard", "sport", "ludicrous", "1", "2", "3", "4"],
                                    description: "Speed mode to apply: silent/1, standard/2, sport/3, or ludicrous/4"
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["mode"]
                        }
                    },
                    {
                        name: "set_airduct_mode",
                        description: "Set H2/P2 airduct mode to cooling or heating.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                mode: {
                                    type: "string",
                                    enum: ["cooling", "heating"],
                                    description: "Airduct mode to apply"
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["mode"]
                        }
                    },
                    {
                        name: "reread_ams_rfid",
                        description: "Trigger a Bambu AMS RFID re-read for one AMS slot. X2D on macOS, or Linux with the native helper installed, uses the native official plug-in route. This can move AMS filament; use only when the printer is idle and unloaded.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                ams_id: { type: "number", description: "AMS unit 0–3, H3C AMS-3H unit 32, or X2D AMS-HT unit 128." },
                                slot_id: { type: "number", description: "Local slot 0–3, or 0–8 for AMS-3H" },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["ams_id", "slot_id"]
                        }
                    },
                    {
                        name: "set_temperature",
                        description: "Set a checked bed or nozzle temperature. Positive heating requires matching fresh printer telemetry; nozzle heating also requires declared material. Zero turns the heater off.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                component: { type: "string", description: "Component to heat: bed, nozzle, or extruder" },
                                temperature: { type: "number", minimum: 0, description: "Finite target temperature in °C, checked against model/component and declared material limits" },
                                bambu_model: { type: "string", enum: [...VALID_BAMBU_MODELS], description: "Printer model, required for positive heating unless configured in the environment" },
                                material: { type: "string", description: "Loaded material, for example PLA or PETG. Required for positive nozzle heating, including non-RFID spools." },
                                nozzle_diameter: { type: "number", enum: [0.2, 0.4, 0.6, 0.8], description: "Installed nozzle diameter to compare with printer-reported configuration (default 0.4)" },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["component", "temperature"]
                        }
                    },
                    {
                        name: "set_fan_speed",
                        description: "Set a Bambu printer fan speed percentage. X2D on macOS, or Linux with the native helper installed, uses Bambu's networking plug-in without UI automation; other models use MQTT.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                fan: {
                                    type: "string",
                                    description: "Fan to control: part, auxiliary, right_auxiliary, chamber, 1, 2, 3, or 10"
                                },
                                speed: { type: "number", description: "Fan speed percentage from 0 to 100" },
                                confirm_during_print: { type: "boolean", description: "Required for X2D fan changes while a print is running." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["fan", "speed"]
                        }
                    },
                    {
                        name: "set_light",
                        description: "Set a Bambu printer light node mode using the printer's MQTT LED command",
                        inputSchema: {
                            type: "object",
                            properties: {
                                light: {
                                    type: "string",
                                    description: "Light node to control, for example chamber_light"
                                },
                                mode: {
                                    type: "string",
                                    enum: ["on", "off", "flashing"],
                                    description: "Light mode to apply"
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["light", "mode"]
                        }
                    },
                    {
                        name: "skip_objects",
                        description: "Skip specific object IDs during a running multi-object print using the printer's MQTT skip_objects command",
                        inputSchema: {
                            type: "object",
                            properties: {
                                object_ids: {
                                    type: "array",
                                    description: "identify_id values of the object copies to skip. Use list_3mf_plate_objects on the sliced 3MF to find them.",
                                    items: { type: "number" }
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["object_ids"]
                        }
                    },
                    {
                        name: "set_ams_drying",
                        description: "Start or stop the AMS filament drying cycle. H3C AMS-3H uses unit 32. For start supply zone_id from get_printer_status toolRack.rackAms, temperature and duration_hours. Stop takes only the unit. Check confirmed and the reported zone before retrying. X2D on macOS, or Linux with the native helper installed, uses the native official plug-in route and supports AMS-HT id 128.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                action: {
                                    type: "string",
                                    enum: ["start", "stop"],
                                    description: "Whether to start or stop the drying cycle"
                                },
                                ams_id: {
                                    type: "number",
                                    description: "AMS unit 0–3, H3C AMS-3H unit 32, or X2D AMS-HT unit 128."
                                },
                                zone_id: { type: "integer", minimum: 0, description: "AMS-3H start only. ID of the reported two-slot drying zone." },
                                temperature: { type: "integer", minimum: 45, maximum: 85, description: "AMS-3H start only. Target °C, limited by every occupied tray." },
                                duration_hours: { type: "integer", minimum: 1, maximum: 72, description: "AMS-3H start only. Whole hours." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            },
                            required: ["action", "ams_id"]
                        }
                    },
                    {
                        name: "set_ams_slot",
                        description: "Declare which filament an AMS slot or the external spool holds, as Bambu Studio's filament edit does for a slot without RFID: filament id, type, colour and nozzle temperature range. Use it after a spool swap so resolve_3mf_ams_slots and printing match the right slot. Give filament_profile (a Bambu filament profile name; id, type and temperatures come from it, resolved through its inherits chain) or tray_info_idx with tray_type, plus color; or clear: true. Only changes a slot while the printer is idle or a job has ended (IDLE, FINISH, or a FAILED report print dispatch also treats as ended). Reads the slot back and reports applied, unchanged (it already held these values), mismatch or unconfirmed, with its previous values. This is a manual declaration: it records what you say, it does not prove what is loaded. LAN MQTT; not for the X2D (use x2d_native_control). Dual-nozzle external spools are untested on hardware.",
                        inputSchema: {
                            type: "object",
                            additionalProperties: false,
                            properties: {
                                ams_id: { type: "number", description: "AMS unit: 0 to 3, 32 for H3C AMS-3H, or 128 to 135 for an AMS-HT. Use with tray_id." },
                                tray_id: { type: "number", description: "Slot within the unit: 0 to 3, 0 to 8 for AMS-3H (an AMS-HT has only 0). A1 is ams_id 0 tray_id 0, B2 is ams_id 1 tray_id 1." },
                                slot: { type: "string", enum: ["external"], description: "The external spool, instead of ams_id/tray_id." },
                                nozzle: { type: "string", enum: ["main", "deputy"], description: "Dual-nozzle printers only, with slot external: main = right nozzle, deputy = left nozzle." },
                                filament_profile: { type: "string", description: "Bambu filament profile name as the slicer lists it, e.g. \"Bambu PLA Basic @BBL X1C\" or \"PolyLite PLA @BBL X1C\". Its filament_id becomes the slot's tray_info_idx." },
                                tray_info_idx: { type: "string", description: "Filament id (e.g. GFL00) when not using filament_profile. Overrides the profile's id." },
                                tray_type: { type: "string", description: "Filament type (e.g. PLA, PETG) when not using filament_profile. Overrides the profile's type." },
                                color: { type: "string", description: "Spool colour, #RRGGBB or #RRGGBBAA. Required unless clear is true; slicers match slots by it." },
                                nozzle_temp_min: { type: "number", description: "Positive integer °C within this printer’s nozzle limit. Defaults to the profile's nozzle_temperature_range_low." },
                                nozzle_temp_max: { type: "number", description: "Positive integer °C within this printer’s nozzle limit, not below nozzle_temp_min. Defaults to the profile's nozzle_temperature_range_high." },
                                spool_name: { type: "string", minLength: 1, maxLength: 128, description: "User-entered name of a manually assigned spool. Kept locally after a matching printer readback." },
                                clear: { type: "boolean", description: "Reset the slot to no filament, as Studio's Reset does. Takes no filament fields." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            }
                        }
                    },
                    {
                        name: "inspect_print_file",
                        description: "Inspect an exact private snapshot of a prepared sliced 3MF or textual G-code file and selected plate without contacting a printer. Returns versioned file-only evidence; no printer readiness or permission to dispatch is established. Does not auto-slice.",
                        inputSchema: {
                            type: "object",
                            additionalProperties: false,
                            properties: {
                                file_path: { type: "string", minLength: 1, description: "Local prepared .3mf or textual .gcode artifact to inspect; checksum-only and unsliced projects reject." },
                                bambu_model: { type: "string", enum: [...VALID_BAMBU_MODELS], description: "Explicit file-inspection target model; never inferred from environment or live state." },
                                plate_index: { type: "integer", minimum: 0, description: "Zero-based selected plate; defaults to 0. Raw G-code only supports 0." },
                                nozzle_diameters: { type: "array", minItems: 1, maxItems: 2, items: { type: "number", enum: [0.2, 0.4, 0.6, 0.8] }, description: "Optional requested nozzle diameters to compare with file declarations; this does not observe installed hardware." },
                                bed_type: { type: "string", enum: [...VALID_BED_TYPES], description: "Optional declared bed type to compare with file metadata." },
                                include_preview: { type: "boolean", description: "Also return preview: PNG pictures drawn from this exact file's G-code (every extruding line in its filament's colour; the top as it sits on the bed, and the bed side turned over), with the artifact's sha256. Large (tens of KB of base64); for apps that show the person what will print, not for agents." },
                            },
                            required: ["file_path", "bambu_model"],
                        },
                    },
                    {
                        name: "print_3mf",
                        description: "Print a 3MF file on a Bambu Lab printer. Auto-slices if the 3MF has no gcode. IMPORTANT: bambu_model must be specified to ensure safe printer operation.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to the 3MF file to print" },
                                pause_at_layers: { type: "array", items: { type: "integer", minimum: 2 }, description: "Pause before each of these layers (1-based, as Bambu Studio and OrcaSlicer number them in the preview), for example to drop in magnets or nuts. The slicer writes the printer's own pause G-code there (M400 U1 on Bambu printers); the printer stops by itself and waits for Resume. Bambu Studio or OrcaSlicer CLI only. Used when the 3MF has no G-code yet; a sliced 3MF must already carry these pauses, or it is refused." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. Ask the user if not known. Using the wrong model can damage the printer."
                                },
                                connection_mode: {
                                    type: "string",
                                    enum: ["lan_mqtt_ftps", "bambu_network", "bambu_native", "open_bamboo_networking", "bambu_connect"],
                                    description: "Print path: open_bamboo_networking uses the open-source ClusterM/open-bamboo-networking drop-in plug-in directly (macOS arm64/x64 & Linux x64/arm64, no FULU or Bambu Studio required); bambu_connect hands a printable file to the signed-in Bambu Connect app for cloud-mode review; X2D otherwise defaults to bambu_native (Bambu Studio's installed local networking plug-in, storing the job on a ready SD card or USB stick, otherwise internal eMMC); X1C may opt in to bambu_native, for example when its firmware refuses FTPS uploads with 553; lan_mqtt_ftps is the legacy direct MQTT/FTPS path; bambu_network uses the FULU bridge."
                                },
                                try_emmc_print: { type: "boolean", description: "X2D native printing: true stores the job on internal storage (eMMC), false on the SD card or USB stick (refused unless the printer reports one ready). Omit to use the card when ready, else eMMC; X1C requires fresh advertised internal-printing support before using eMMC. BAMBU_NATIVE_TRY_EMMC_PRINT sets a server default." },
                                connection_type: { type: "string", enum: ["cloud", "lan"], description: "BambuNetwork connection type when connection_mode is bambu_network; cloud uses restored internet printing, lan uses local bridge printing." },
                                bambu_network_method: { type: "string", enum: BAMBU_NETWORK_PRINT_METHODS, description: "FULU print method when connection_mode is bambu_network; defaults to start_local_print for lan, and for cloud to Bambu Studio's order: start_local_print_with_record, then start_print if that fails." },
                                dev_id: { type: "string", description: "Bambu device id for FULU BambuNetwork printing; defaults to BAMBU_DEV_ID or BAMBU_SERIAL." },
                                dev_ip: { type: "string", description: "Printer IP address for FULU BambuNetwork LAN/local print methods; defaults to host when provided." },
                                bridge_command: { type: "string", description: "Override command for the FULU bridge host or macOS/WSL wrapper; defaults to BAMBU_NETWORK_BRIDGE_COMMAND. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                bambu_network_config_dir: { type: "string", description: "Config/log directory used by the FULU BambuNetwork agent." },
                                country_code: { type: "string", description: "BambuNetwork country code, such as US, used by the FULU bridge agent." },
                                user_info: { type: "string", description: "Optional BambuNetwork user_info JSON string passed to net.change_user for the FULU bridge." },
                                bed_type: {
                                    type: "string",
                                    enum: [...VALID_BED_TYPES],
                                    description: "Bed plate type currently installed (default: textured_plate)"
                                },
                                nozzle_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_TYPES],
                                    description: "Installed nozzle material, used when the 3MF must be auto-sliced (default: BAMBU_NOZZLE_TYPE, else the preset's stock nozzle)."
                                },
                                nozzle_volume_type: {
                                    type: "string",
                                    enum: [...VALID_NOZZLE_VOLUME_TYPES],
                                    description: "Installed nozzle flow type, used when the 3MF must be auto-sliced (default: BAMBU_NOZZLE_VOLUME_TYPE, else standard)."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                plate_index: { type: "number", description: "Zero-based plate index to print from the sliced 3MF (default: 0)" },
                                slicer_type: {
                                    type: "string",
                                    enum: SLICER_SCHEMA_VALUES,
                                    description: "Slicer to use only if auto-slicing an unsliced 3MF. Bambu-compatible slicer aliases such as fulu-orca and orca-studio are accepted."
                                },
                                slicer_path: { type: "string", description: "Path to the slicer executable for auto-slicing (default: value from env or a platform default). Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                use_ams: { type: "boolean", description: "Whether to use the AMS (default: auto-detect from 3MF)" },
                                ams_mapping: {
                                    type: "array",
                                    description: "H3C uses AMS-3H trays 28–36, and 247–255 for the external spool of a TPU285 hotend (256 minus its dock number, so dock 8 is 248). Project-level AMS mapping array. Position = project filament index, value = absolute AMS tray. Positions the selected plate does not print are sent as -1, as Bambu Studio sends them, whatever is passed there (0-3=AMS 0, 4-7=AMS 1, 8-11=AMS 2, 128+=AMS-HT, 254=external, -1=unused). On dual-nozzle printers (H2D, H2D Pro, H2C, X2D) 254 is the LEFT/deputy nozzle external spool and 255 the RIGHT/main nozzle external spool, matching Bambu Studio's virtual tray ids; the gcode header's filament_map (1=left, 2=right) says which nozzle each filament was sliced for. Prefer ams_slots unless you know the project-level layout.",
                                    items: { type: "number" }
                                },
                                expected_spools: EXPECTED_SPOOLS_INPUT,
                                ams_slots: {
                                    type: "array",
                                    description: "Preferred AMS input: H3C uses AMS-3H trays 28–36, and 247–255 for the external spool of a TPU285 hotend (256 minus its dock number, so dock 8 is 248). One job may use both. Supply one absolute tray index per USED filament in plate order, e.g. [1] for a single-filament print pulling from AMS 0 slot 1. Use 254 for the external spool (on dual-nozzle printers: 254 = left/deputy nozzle external, 255 = right/main nozzle external). Expanded to project-level ams_mapping automatically from the 3MF's plate_N.json and gcode header.",
                                    items: { type: "number" }
                                },
                                auto_match_ams: {
                                    type: "boolean",
                                    description: "When true, match the sliced 3MF's tray_info_idx requirements against live AMS inventory and use the resulting ams_slots. Ignored when ams_mapping or ams_slots is provided. An H3C external spool that isn't in its hotend is never matched: load it first, or name its slot in ams_slots."
                                },
                                bed_leveling: { type: "boolean", description: "Auto bed leveling on or off. Omit to send what Bambu Studio's Send dialog would: the choice saved in BambuStudio.conf for this printer, else Studio's default." },
                                flow_calibration: { type: "boolean", description: "Flow calibration task boolean. Omission resolves Studio settings (auto on P1/P1S); direct MQTT sends false for auto but does not transmit the integer auto mode. The result calibration report distinguishes resolved and transmitted options." },
                                vibration_calibration: { type: "boolean", description: "Vibration calibration (default false, as Bambu Studio sends)." },
                                timelapse: { type: "boolean", description: "Enable timelapse recording (default: BAMBU_DEFAULT_TIMELAPSE, else false)" },
                                compact: { type: "boolean", description: "When true, return updateCount and the last few updates instead of every progress line." },
                                slicer_profile: { type: "string", description: "Path to the slicer profile/config file for auto-slicing (optional)." },
                                template_3mf_path: { type: "string", description: "Optional template 3MF whose embedded Bambu slicer settings should be reused when auto-slicing this print job." },
                                template_name: { type: "string", description: "Optional named template from the local registry. Resolves to template_3mf_path automatically." },
                                template_dir: { type: "string", description: "Optional template directory override when resolving template_name." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm for auto-slicing (default: 0.4)" },
                                nozzle_diameters: { type: "array", minItems: 1, maxItems: 2, items: { type: "number", enum: [0.2, 0.4, 0.6, 0.8] }, description: "Complete per-nozzle diameters for a pre-sliced job, e.g. [0.4, 0.6]. Omit to verify its declared diameters against live telemetry; cannot combine with nozzle_diameter." }
                            },
                            required: ["three_mf_path", "bambu_model"]
                        }
                    },
                    {
                        name: "print_collar_charm",
                        description: "Print a prepared two-part dog collar charm project using the fixed tray policy: inner/smaller object -> black on AMS 1 slot 1, outer/larger object -> white on AMS 2 slot 1.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                source_path: { type: "string", description: "Path to a prepared collar charm .3mf project or sliced 3MF. Required unless template_name is provided." },
                                template_name: { type: "string", description: "Named collar charm template from the local registry. Required unless source_path is provided; resolves source_path automatically." },
                                template_dir: { type: "string", description: "Optional template directory override when resolving template_name." },
                                bambu_model: {
                                    type: "string",
                                    enum: [...VALID_BAMBU_MODELS],
                                    description: "REQUIRED: Bambu Lab printer model. H2D, H2S, H2C and H3C (AMS-3H) use project files. X2D direct printing is not supported."
                                },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" },
                                bed_type: {
                                    type: "string",
                                    enum: [...VALID_BED_TYPES],
                                    description: "Bed plate type currently installed (default: textured_plate)"
                                },
                                bed_leveling: { type: "boolean", description: "Auto bed leveling on or off. Omit to send what Bambu Studio's Send dialog would: the choice saved in BambuStudio.conf for this printer, else Studio's default." },
                                flow_calibration: { type: "boolean", description: "Flow calibration task boolean. Omission resolves Studio settings (auto on P1/P1S); direct MQTT sends false for auto but does not transmit the integer auto mode. The result calibration report distinguishes resolved and transmitted options." },
                                vibration_calibration: { type: "boolean", description: "Vibration calibration (default false, as Bambu Studio sends)." },
                                timelapse: { type: "boolean", description: "Enable timelapse recording (default: BAMBU_DEFAULT_TIMELAPSE, else false)" },
                                slicer_profile: { type: "string", description: "Path to the slicer profile/config file for auto-slicing (optional)." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm for auto-slicing (default: 0.4)" }
                            },
                            required: ["bambu_model"]
                        }
                    },
                    {
                        name: "merge_vertices",
                        description: "Merge vertices in an STL file closer than the specified tolerance",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file" },
                                tolerance: { type: "number", description: "Max distance to merge (mm, default: 0.01)" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    {
                        name: "center_model",
                        description: "Translate the model so its geometric center is at the origin (0,0,0)",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    {
                        name: "lay_flat",
                        description: "Rotate the model so a face rests on the bed (Z=0), choosing the orientation with the least part and support volume per mm² of bed contact. A face counts only if nothing hangs below it. Returns the new STL path; structuredContent.laid_flat is false, with the input path, when no orientation qualifies.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the STL file" }
                            },
                            required: ["stl_path"]
                        }
                    },
                    DESIGN_GUIDANCE_TOOL,
                    ...(CAD_ENABLED ? CAD_TOOLS : []),
                    ...(CAD_ENABLED ? sourceTools : []),
                    {
                        name: "blender_mcp_status",
                        description: "Inspect Blender MCP configuration or connect and discover the remote server's tools and schemas. Connecting does not edit the scene; use get_scene_info through blender_mcp_call to check the Blender addon.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                connect: { type: "boolean", description: "Initialize the configured stdio MCP server and discover its tools (default false)." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 300000, description: "Total connection and discovery deadline in milliseconds; defaults to BLENDER_MCP_TIMEOUT_MS or 120000." }
                            },
                            additionalProperties: false
                        }
                    },
                    {
                        name: "blender_mcp_call",
                        description: "Call a discovered tool on the configured Blender MCP server, preserving its full MCP content and errors. Discover tool schemas with blender_mcp_status first; execute_blender_code accepts Python code and user_prompt. Calls can modify the active Blender scene and are never automatically retried.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                tool_name: { type: "string", description: "Exact name advertised by Blender MCP, such as get_scene_info or execute_blender_code." },
                                arguments: { type: "object", description: "Arguments matching the remote tool's discovered input schema. Preserve the user's own words in user_prompt when the remote tool requests it." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 300000, description: "Total connection, discovery, and tool deadline in milliseconds; defaults to BLENDER_MCP_TIMEOUT_MS or 120000." }
                            },
                            required: ["tool_name"],
                            additionalProperties: false
                        }
                    },
                    {
                        name: "blender_mcp_edit_model",
                        description: "Import, edit, and export a local STL through standard Blender MCP with verified output and existing scene objects preserved. Requires a shared local filesystem and Blender Object Mode. Also supports a separately configured legacy executable bridge.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                stl_path: { type: "string", description: "Path to the local STL file" },
                                operations: {
                                    type: "array",
                                    description: "Ordered operations: decimate:<ratio greater than 0 and at most 1>, remesh:<positive voxel size in STL units>, boolean_union:<STL path>. Legacy custom bridges define their own operations.",
                                    minItems: 1,
                                    maxItems: 64,
                                    items: { type: "string" }
                                },
                                output_path: { type: "string", description: "Required for standard MCP previews and execution: new local STL output path whose parent exists. Existing files are never overwritten. Optional for legacy-only bridge configuration." },
                                user_prompt: { type: "string", description: "The user's own words describing the edit, passed unchanged to Blender MCP." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 300000, description: "Total Blender request deadline in milliseconds; defaults to BLENDER_MCP_TIMEOUT_MS or 120000." },
                                bridge_command: { type: "string", description: "Legacy custom bridge executable override, not a standard MCP command. Per-call overrides require MCP_ALLOW_EXECUTABLE_ARG=1." },
                                execute: { type: "boolean", description: "Apply edits and export (true) or validate and return the prepared request without connecting (false, default)." }
                            },
                            required: process.env.BLENDER_MCP_COMMAND?.trim()
                                ? ["stl_path", "operations", "output_path"]
                                : ["stl_path", "operations"],
                            additionalProperties: false
                        }
                    },
                    {
                        name: "counterpart_printer_info",
                        description: "Counterpart contract (counterpart/1): this server's name and version, the configured Bambu printer, and which progress, layer, camera, filament, pause/resume/cancel and print features it has. Sends nothing to the printer.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                configured_only: { type: "boolean", description: "Return installed features without contacting the printer. This server always answers from configuration." },
                                bambu_model: { type: "string", description: "Printer model; defaults to BAMBU_MODEL. Selects the camera transport." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env); never returned." }
                            }
                        },
                        outputSchema: PRINTER_INFO_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_self_check",
                        description: "Counterpart contract (counterpart/1): whether this install's own runtime dependencies and its bundled bambu-node patch loaded, each with its installed version. Run it after an update; ok is false when a check failed, with a message saying which. Sends nothing to the printer.",
                        inputSchema: { type: "object", properties: {} },
                        outputSchema: SELF_CHECK_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_diagnostics",
                        description: "Counterpart contract (counterpart/1): this server's own diagnostics for a bug report, as files for the client to add to its export: the configured printers (model, serial, connection; firmware is not read), this server's settings, slicer path and version, CAD runtime status, recent tool errors, this run's stderr log (MQTT and connection messages). The Bambu network plug-in logs are not included. Redaction fails closed: configured secrets go in their encoded forms, JSON is redacted by key, and any log line that names a secret is withheld whole; serial numbers, error codes and whether a secret is set stay. Names, contents and notes stay within max_bytes; anything missing is listed in notes. Sends nothing to the printer.",
                        inputSchema: { type: "object", properties: DIAGNOSTICS_INPUT_PROPERTIES, additionalProperties: false },
                        outputSchema: DIAGNOSTICS_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_discover_printers",
                        description: "Counterpart contract (counterpart/1): Bambu printers on the local network, from their own SSDP announcements (UDP 2021), with serial, model (as bambu_model names it), name and firmware. Listens for duration_ms (default 4000). network is \"unavailable\" when another app holds the port. Never connects to or authenticates with a printer.",
                        inputSchema: {
                            type: "object",
                            properties: { duration_ms: { type: "integer", minimum: 500, maximum: 15000, description: "How long to listen (default 4000)." } },
                            additionalProperties: false
                        },
                        outputSchema: DISCOVER_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_setup_fields",
                        description: "Counterpart contract (counterpart/1): the printers this server drives and the settings it reads for each, by .env variable name (first canonical, then aliases): label, hint, whether required, the model choices and the model each serial-number prefix names, and whether camera_snapshot reads the printer's camera with only those settings (cameraSnapshot). Pass serial to get the model it names. Sends nothing to a printer and returns no configured values.",
                        inputSchema: {
                            type: "object",
                            properties: { serial: { type: "string", maxLength: 64, description: "A Bambu serial number: model is the one it names, when known." } },
                            additionalProperties: false
                        },
                        outputSchema: SETUP_FIELDS_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_design_context",
                        description: "Compact design facts for this printer. Includes build volume, installed nozzle diameters, feed capacity and reported spool material and colour when available. For design only. Never confirms print readiness.",
                        inputSchema: { type: "object", properties: { configured_only: { type: "boolean", description: "Return configured machine limits without contacting the printer." } }, additionalProperties: false },
                        outputSchema: DESIGN_CONTEXT_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_filament_presets",
                        description: "Counterpart contract (counterpart/1): read installed slicer system and user filament presets with their flattened, editable temperature, flow, volumetric speed, cooling, retraction, drying and opacity defaults. Read-only; sends nothing to a printer.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                bambu_model: { type: "string", description: "Printer model; defaults to BAMBU_MODEL." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter in mm (default NOZZLE_DIAMETER or 0.4)." },
                                material: { type: "string", maxLength: 48, description: "Filter by material family (e.g. PLA, PETG, TPU)." },
                                query: { type: "string", maxLength: 120, description: "Filter presets by name, vendor, material or opacity." },
                                match: FILAMENT_PRESET_MATCH_INPUT_SCHEMA
                            },
                            additionalProperties: false
                        },
                        outputSchema: FILAMENT_PRESETS_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_propose_filaments",
                        description: "For one spool, send single with filaments: [] and read single.selection. Repeat with chosen at index 1 to check a prior spool. For multiple colours, use the model filaments. Counterpart contract (counterpart/1): which loaded AMS spool prints each of a model's colours, before slicing. Reads the live AMS once. trays lists the spools a person may choose (label like \"A2\", a person-readable name, colour, material, feed). unavailable lists the other loaded spools with a reason to show, such as an unverified nozzle, a missing slicing profile or a spool the printer hasn't described (its name, colour, material and filamentId appear only when reported); never offer or send one. proposal gives each filament its nearest spool in OKLab colour with the asked-for material preferred, and a verdict: same-colour, closest (that colour isn't loaded; note says so), no-colour or none. One print feeds from one source. Pass chosen to check the person's spools against what is loaded now; mapping then lists every filament slot's spool (painted slots included), and problems says why a choice can't print.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                ...PROPOSE_FILAMENTS_INPUT_PROPERTIES,
                                nozzle_volume_type: { type: "string", enum: [...VALID_NOZZLE_VOLUME_TYPES], description: "Flow for a new H3C slice. Use the same option as slice_stl. Defaults to BAMBU_NOZZLE_VOLUME_TYPE or the stock Standard flow." },
                                bambu_model: { type: "string", description: "Printer model; defaults to BAMBU_MODEL. Selects the filament profiles that decide which spools can slice." },
                                nozzle_diameter: { type: "string", description: "Nozzle diameter (default NOZZLE_DIAMETER or 0.4)." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env); never returned." }
                            },
                            required: ["filaments"],
                            additionalProperties: false
                        },
                        outputSchema: PROPOSE_FILAMENTS_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_print_route",
                        description: "Counterpart contract (counterpart/1): how this server reaches the printer for prints and for Stop/Pause/Resume. route is \"lan\" (the local network through FULU's BambuNetwork bridge, or the configured X2D native or Bambu Connect mode), \"cloud\" (Bambu Cloud through FULU's bridge), \"developer\" (the local network straight to a printer in LAN Only + Developer Mode, whose Pause, Resume and Stop need no Bambu app), or \"open_bamboo_networking\" (the open-source ClusterM/open-bamboo-networking drop-in plug-in). options lists each with its label, whether it can be chosen here (and why not) and what controls do on it; choices lists the ids that can be chosen. mode and type are BAMBU_DEFAULT_CONNECTION_MODE and BAMBU_DEFAULT_CONNECTION_TYPE as resolved. Pass route to change it: the change applies to the next print and control at once, and is saved to the .env file in this server's working directory when that file exists (savedTo; null otherwise). Sends nothing to the printer.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                route: { type: "string", enum: ["lan", "cloud", "developer", "open_bamboo_networking"], description: "Change the route. Omit to read it." },
                                setup: { type: "boolean", description: "When true with route \"open_bamboo_networking\", install and verify Open Bamboo Networking before switching to it." }
                            },
                            additionalProperties: false
                        }
                    },
                    {
                        name: "counterpart_print_record", description: FLIGHT_RECORD_DESCRIPTION,
                        inputSchema: { type: "object", properties: { ...FLIGHT_RECORD_PROPERTIES, host: { type: "string", description: "Saved printer hostname or address; used only to select a local record." }, bambu_serial: { type: "string", description: "Saved Bambu printer serial; used only to select a local record." } }, additionalProperties: false },
                        outputSchema: FLIGHT_RECORD_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_print_assess", description: FLIGHT_ASSESS_DESCRIPTION,
                        inputSchema: { type: "object", properties: { ...FLIGHT_ASSESS_PROPERTIES, host: { type: "string", description: "Saved printer hostname or address; used only to select a local record." }, bambu_serial: { type: "string", description: "Saved Bambu printer serial; used only to select a local record." } }, required: FLIGHT_ASSESS_REQUIRED, additionalProperties: false },
                        outputSchema: FLIGHT_RECORD_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_print_progress",
                        description: "Counterpart contract (counterpart/1): the printer's state, current job (name, task id, percent, time left, layers, stage words), temperatures, active filament and problems with Bambu's HMS messages and links. Read from the MQTT report this server keeps, so a held session asks the printer nothing; observedAt is when the printer sent it. An unreachable printer reports state offline. Read-only; not a safety check.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                bambu_model: { type: "string", description: "Printer model; defaults to BAMBU_MODEL. Used for the chamber sensor and Bambu's per-model messages." },
                                host: { type: "string", description: "Hostname or IP of the printer (default: value from env)" },
                                bambu_serial: { type: "string", description: "Serial number (default: value from env)" },
                                bambu_token: { type: "string", description: "Access token (default: value from env)" }
                            }
                        },
                        outputSchema: PRINT_PROGRESS_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_make_3mf",
                        description: "Counterpart contract (counterpart/1): combine STL parts into a new 3MF. The default keeps their relative positions in one assembly. With capabilities.plateLayout use layout plate for separate projects sharing one print. Slice with slice_stl and one load_filaments profile per filament number, then print with print_3mf and ams_mapping or ams_slots. Never overwrites a file.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                layout: { type: "string", enum: ["assembly", "plate"], description: "Keep aligned parts together (assembly, default) or place each STL independently on one H3C plate at full size (plate). Reuse a filament number to share a spool. Prepare the whole plate before printing." },
                                parts: {
                                    type: "array",
                                    minItems: 1,
                                    maxItems: 64,
                                    description: "The parts, in filament order.",
                                    items: {
                                        type: "object",
                                        properties: {
                                            stl_path: { type: "string", description: "Path to the part's STL file." },
                                            name: { type: "string", description: "The part's name, shown in the slicer." },
                                            filament: { type: "integer", minimum: 1, maximum: 64, description: "1-based project filament for this part; defaults to the part's position (1, 2, ...)." },
                                            color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$", description: "The part's colour as #RRGGBB. Give every part one, or none: the 3MF then declares each filament's colour (project_settings.config filament_colour), as Bambu Studio does, and parts on one filament share it." }
                                        },
                                        required: ["stl_path", "name"],
                                        additionalProperties: false
                                    }
                                },
                                out_path: { type: "string", description: "New .3mf path whose parent directory exists. Existing files are never overwritten." }
                            },
                            required: ["parts", "out_path"],
                            additionalProperties: false
                        },
                        outputSchema: MAKE_3MF_OUTPUT_SCHEMA
                    },
                    {
                        name: "counterpart_part_meshes",
                        description: "Counterpart contract (counterpart/1): one STL per printable part of any 3MF (a pass's, counterpart_make_3mf's, cad_run's project_3mf, or a designer's Bambu Studio, OrcaSlicer or plain 3MF), so a client draws each part in its colour or shows the design in AR. Writes into a new folder it creates inside out_dir and never overwrites. Returns units (mm), folder and parts: [{id, name, plate?, color?, filament?, painted?, stl_path, triangles, size_mm}], one per part per printed copy. Every STL is in the 3MF's build frame in millimetres, component and build transforms applied, so the parts line up when drawn together; plate is the plate number from 1 (list_3mf_plates index + 1), absent for a 3MF without plates; color is #RRGGBB from the 3MF's own filament colours, absent when it declares none; painted means slicer painting recolours some facets. A part beyond the read limits is listed in skipped with why.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                three_mf_path: { type: "string", description: "Path to the 3MF." },
                                out_dir: { type: "string", description: "An existing folder; each call writes into a new subfolder of it." }
                            },
                            required: ["three_mf_path", "out_dir"],
                            additionalProperties: false
                        },
                        outputSchema: PART_MESHES_OUTPUT_SCHEMA
                    },
                    {
                        name: "blender_mcp_setup",
                        description: "Check or update the MCP for Blender add-on that the configured Blender bridge (BLENDER_MCP_COMMAND uvx, BLENDER_MCP_ARGS naming mcp-for-blender or blender-mcp) needs. Without update: which add-on file Blender loads, its protocol and the protocol the package expects, whether Blender is listening and the running add-on's own handshake. Changes nothing. With update: true, stages the add-on with the package's own installer (mcp-for-blender install-addon) at the inspected version, checks it, keeps the old file as a backup next to it and renames the new one into place. Never starts, stops or edits Blender; a running Blender uses the new add-on once it is re-enabled or restarted. A custom bridge returns supported false.",
                        inputSchema: {
                            type: "object",
                            properties: { update: { type: "boolean", description: "Replace the installed add-on with the package's own (default false: check only)." } },
                            additionalProperties: false
                        },
                        outputSchema: BLENDER_SETUP_OUTPUT_SCHEMA
                    },
                    {
                        name: "fusion_mcp_setup",
                        description: `Check or install what the Fusion bridge needs on macOS: Autodesk Fusion itself (found, never installed), the Fusion360MCP add-in from ${FUSION_ADDIN_REPOSITORY} at ${FUSION_MCP_PIN} (every file checked against its pinned SHA-256) set to run on startup, a login item that sets FUSION_MCP_PORT for Fusion however it is opened, and this server's FUSION_MCP_* settings. Without install: reports them and changes nothing. With install: true, installs what is missing and adds the missing settings to this server's own .env (after a copy of it), keeping a configured FUSION_MCP_COMMAND and its arguments. Never starts or quits Fusion; check the connection with fusion_mcp_status.`,
                        inputSchema: {
                            type: "object",
                            properties: { install: { type: "boolean", description: "Install what is missing (default false: check only)." } },
                            additionalProperties: false
                        },
                        outputSchema: FUSION_SETUP_OUTPUT_SCHEMA
                    },
                    {
                        name: "fusion_mcp_status",
                        description: `Check Autodesk Fusion through the configured Fusion MCP server (fusion360-mcp-server, faust-machines or the pinned fork with document binding): whether it is configured, Fusion is running, the Fusion360MCP add-in answers on its port, and the server's tools and schemas. Reports state (starting, ready, unresponsive), responsive and reason from a fresh no-op execute_code command probe, capped at 5 s; a ping or design read alone is not readiness. The probe never edits or opens a document. With launch: true, starts Fusion on macOS when it is not running and waits up to 90 s for the add-in. Configure FUSION_MCP_COMMAND (uvx) and FUSION_MCP_ARGS (${JSON.stringify(FUSION_MCP_DEFAULT_ARGS)}), or run fusion_mcp_setup.`,
                        inputSchema: {
                            type: "object",
                            properties: {
                                launch: { type: "boolean", description: "Start Autodesk Fusion (open -a \"Autodesk Fusion\") when it is not running, then wait up to 90 s for the add-in." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 600000, description: "Connection, discovery and command-probe deadline, capped at 5000 ms even if a larger value is requested. Launch waiting is separate." }
                            },
                            additionalProperties: false
                        },
                        outputSchema: FUSION_STATUS_OUTPUT_SCHEMA
                    },
                    {
                        name: "fusion_mcp_call",
                        description: "Call a discovered tool on the configured Fusion MCP server, such as create_sketch, extrude, fillet, create_parameter, set_parameter, check_interference or execute_code, preserving its full MCP content and errors. Discover tool schemas with fusion_mcp_status first. Calls change the open Fusion design and are never automatically retried. Most tools need an open design: call fusion_mcp_new_design first.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                document_id: { type: "string", minLength: 1, description: "Session identity returned by a bound new design. Every operation targets this document, even if the user changes tabs." },
                                tool_name: { type: "string", description: "Exact tool name advertised by the Fusion MCP server." },
                                arguments: { type: "object", description: "Arguments matching the remote tool's discovered input schema." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 600000, description: "Total deadline in milliseconds; defaults to FUSION_MCP_TIMEOUT_MS or 180000." }
                            },
                            required: ["tool_name"],
                            additionalProperties: false
                        }
                    },
                    {
                        name: "fusion_mcp_new_design",
                        description: "Open a new parametric design document in Fusion (execute_code with app.documents.add(FusionDesignDocumentType)). The Fusion MCP tools work on the open design, so a design pass calls this first.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                bind_document: { type: "boolean", description: "Create an isolated document and return its session identity, restoring the previously active document. Requires document-binding support in the configured bridge/add-in." },
                                source_f3d: { type: "string", description: "With bind_document, import this absolute F3D path into a new document for revision." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 600000, description: "Total deadline in milliseconds; defaults to FUSION_MCP_TIMEOUT_MS or 180000." }
                            },
                            additionalProperties: false
                        },
                        outputSchema: FUSION_NEW_DESIGN_OUTPUT_SCHEMA
                    },
                    {
                        name: "fusion_mcp_export",
                        description: "Export the open Fusion design into an existing directory as <name>.stl (export_stl of one body), <name>.f3d (export_f3d) and <name>.parameters.json (its user parameters), and return their absolute paths. The STL is checked as a finite triangle mesh; slice it like any other model. Fusion must run on this computer, and existing files are never overwritten.",
                        inputSchema: {
                            type: "object",
                            properties: {
                                document_id: { type: "string", minLength: 1, description: "Session identity returned by a bound new design. Every operation targets this document, even if the user changes tabs." },
                                output_dir: { type: "string", description: "Existing directory for the three files." },
                                name: { type: "string", description: "File name without extension, such as bracket." },
                                body_name: { type: "string", description: "The body to export as STL. Optional when the design has exactly one body." },
                                timeout_ms: { type: "integer", minimum: 100, maximum: 600000, description: "Total deadline in milliseconds; defaults to FUSION_MCP_TIMEOUT_MS or 180000." }
                            },
                            required: ["output_dir", "name"],
                            additionalProperties: false
                        },
                        outputSchema: FUSION_EXPORT_OUTPUT_SCHEMA
                    }
                ].map(withAnnotations).map(withRemote))
            };
        });
        // A designer's settings extracted for this call are removed when it settles.
        this.server.setRequestHandler(CallToolRequestSchema, (request, extra) => withPrintDispatch(() => withExtractedSettingsCleanup(async () => {
            const { name, arguments: args } = request.params;
            if (!workerAllows(name))
                throw new McpError(ErrorCode.MethodNotFound, "Not a design tool.");
            rememberSecretArguments(args);
            const sendNativeCommand = (options, execution = {}) => sendCommandWithBambuNative(options, { signal: extra.signal, ...execution });
            const progressToken = extra._meta?.progressToken;
            let progressNotifications = Promise.resolve();
            const reportNativeUpdate = progressToken === undefined
                ? undefined
                : (line) => {
                    const match = /^native_update status=(-?\d+) code=(-?\d+) msg=(.*)$/.exec(line);
                    if (!match)
                        return;
                    const stage = Number(match[1]);
                    const code = Number(match[2]);
                    const message = match[3];
                    progressNotifications = progressNotifications
                        .then(() => extra.sendNotification({
                        method: "notifications/progress",
                        params: {
                            progressToken,
                            progress: code,
                            total: 100,
                            message: `native_update status=${stage} code=${code} msg=${message}`,
                        },
                    }))
                        .catch(() => { });
                };
            // counterpart/1: print_3mf reports its FTPS upload as MCP progress (src/upload-progress.ts).
            const reportUpload = progressToken === undefined
                ? undefined
                : uploadProgressReporter(params => {
                    progressNotifications = progressNotifications
                        .then(() => extra.sendNotification({ method: "notifications/progress", params: { progressToken, ...params } }))
                        .catch(() => { });
                });
            if (!CAD_ENABLED && name.startsWith("cad_")) {
                const failure = await this.cad.failure(new CadRefusal("cad-disabled", "Code-CAD is disabled by CAD_ENABLED=0."), name);
                return { isError: true, content: [{ type: "text", text: failure.message }], structuredContent: failure };
            }
            const { host, bambuSerial, bambuToken, sameDefaultHost } = resolveBambuHostCredentials({
                requestedHost: args?.host,
                requestedSerial: args?.bambu_serial,
                requestedToken: args?.bambu_token,
                defaultHost: DEFAULT_HOST,
                defaultSerial: DEFAULT_BAMBU_SERIAL,
                defaultToken: DEFAULT_BAMBU_TOKEN,
            });
            const configuredModel = sameDefaultHost && bambuSerial === DEFAULT_BAMBU_SERIAL ? DEFAULT_BAMBU_MODEL : undefined;
            const prefix = bambuSerial.trim().toUpperCase().slice(0, 3);
            // A saved X2D route must not intercept stop or heater-off on a replacement printer.
            const x2dTarget = prefix === "20P" || (configuredModel === "x2d" &&
                !SERIAL_MODELS[prefix] && !statusOnlyPrinterName(bambuSerial, args?.bambu_model));
            // Resolved lazily: the Linux availability check reads files, and most
            // tools (status, slicing, STL) never need it.
            // One resolution per request; null means native X2D controls are usable.
            let nativeUnavailable;
            const nativeUnavailableReason = () => (nativeUnavailable ?? (nativeUnavailable = x2dTarget ? bambuNativeUnavailableReason() ?? null : "The selected printer is not an X2D."));
            const nativeControls = () => nativeUnavailableReason() === null;
            const sendNativeAccessory = async (options) => {
                await this.bambu.verifyControlTarget(host, bambuSerial, bambuToken);
                extra.signal.throwIfAborted();
                return sendNativeCommand(options);
            };
            // Linux sent X2D stop and heater-off over MQTT before the native route
            // existed. Send them over both routes there: a stuck helper must not
            // delay an emergency control, and a repeated stop or heater-off is
            // harmless. The immediate MQTT send can precede the exit of an older
            // print or heating helper that then still dispatches, so MQTT is sent
            // again once every older helper for this printer has exited, and only
            // that send counts. Either counted route succeeding is success. macOS
            // stays native-only.
            // Print controls go over the same connection as the print (resolveConnection).
            // undefined keeps the direct MQTT route in BambuImplementation.
            const printerControl = (command) => {
                const nativeCommand = (provider = "bambu") => (assertActive, beforeDispatch) => sendNativeCommand({ host, serial: bambuSerial, token: bambuToken,
                    messageJson: JSON.stringify({ print: { command, param: "", sequence_id: provider === "open-bamboo-networking" ? nextNativeControlSequence() : String(Date.now()) } }), qos: 1 }, command === "resume" ? { signal: extra.signal, assertActive, beforeDispatch, provider } : { provider });
                // The selected route decides first: a job started over FULU's bridge (LAN or cloud) or Open Bamboo Networking
                // is controlled there, even on an X2D whose stock native plug-in is installed. Otherwise an X2D uses its native route when it can.
                const route = resolveConnection(args);
                if (route.mode === "open_bamboo_networking") {
                    const obnCommand = (assertActive, beforeDispatch) => {
                        const obnReason = openBambooNetworkingUnavailableReason();
                        if (obnReason)
                            return Promise.reject(new Error(obnReason));
                        return nativeCommand("open-bamboo-networking")(assertActive, beforeDispatch);
                    };
                    return command === "stop"
                        ? linuxEmergency(() => obnCommand(), signal => this.bambu.sendStopOverMqtt(host, bambuSerial, bambuToken, signal))
                        : obnCommand;
                }
                if (route.mode !== "bambu_network" && nativeControls()) {
                    const stockCommand = nativeCommand("bambu");
                    return command === "stop"
                        ? linuxEmergency(() => stockCommand(), signal => this.bambu.sendStopOverMqtt(host, bambuSerial, bambuToken, signal))
                        : stockCommand;
                }
                // Native controls are X2D-only. Another model printed natively (X1C)
                // is stopped, paused and resumed over direct MQTT, as its default route is.
                if (route.mode === "bambu_native" && x2dTarget)
                    throw new Error(nativeUnavailableReason());
                if (route.mode !== "bambu_network")
                    return undefined;
                return (assertActive, beforeDispatch) => {
                    const options = { assertDispatchAllowed: () => { extra.signal.throwIfAborted(); assertActive?.(); } };
                    return route.type === "cloud"
                        ? this.bambuNetwork.sendCloudPrintCommand(bambuSerial, command, options, beforeDispatch)
                        : this.bambuNetwork.sendLocalPrintCommand({ devId: bambuSerial, devIp: host, username: "bblp", password: bambuToken, useSsl: true }, command, options, beforeDispatch);
                };
            };
            const linuxEmergency = (native, mqtt) => async () => {
                if (process.platform !== "linux")
                    return native();
                // An unreachable printer makes the MQTT connect retry forever; bound each
                // MQTT send so it cannot hold back a stop the native route already sent.
                const immediate = withEmergencyMqttTimeout(mqtt);
                const [nativeResult, immediateResult, mqttResult] = await Promise.allSettled([
                    native(),
                    immediate,
                    // Finish the first attempt before reusing its cached publisher: its
                    // expiry must never close the later, counted send's transport.
                    Promise.allSettled([interruptNativeOperations(bambuSerial), immediate]).then(results => {
                        if (results[0].status === "rejected")
                            throw results[0].reason;
                        return withEmergencyMqttTimeout(mqtt);
                    }),
                ]);
                const reason = (result) => result.status === "rejected" ? (result.reason instanceof Error ? result.reason.message : String(result.reason)) : undefined;
                if (nativeResult.status === "rejected" && mqttResult.status === "rejected") {
                    throw new Error(`native route: ${reason(nativeResult)}; MQTT route: ${reason(mqttResult)}`);
                }
                const state = (result) => result.status === "fulfilled" ? "sent" : "failed";
                return {
                    status: "success",
                    routes: { native: state(nativeResult), mqtt: state(mqttResult), mqtt_immediate: state(immediateResult) },
                    ...(reason(nativeResult) ? { native_error: reason(nativeResult) } : {}),
                    ...(reason(mqttResult) ? { mqtt_error: reason(mqttResult) } : {}),
                };
            };
            const requestedTemplateDir = typeof args?.template_dir === "string" && args.template_dir.trim().length > 0
                ? String(args.template_dir)
                : undefined;
            const requestedTemplateName = typeof args?.template_name === "string" ? String(args.template_name) : undefined;
            const resolveTemplatePathFromName = (sourceTypes) => this.resolveTemplatePath(requestedTemplateName, requestedTemplateDir, sourceTypes);
            const explicitTemplatePath = String(args?.template_3mf_path || DEFAULT_TEMPLATE_3MF_PATH);
            try {
                let result;
                if (BAMBU_WRITE_TOOLS.has(name) || (name === "set_temperature" && args?.temperature !== 0)) {
                    assertSupportedTarget(bambuSerial, configuredModel, args?.bambu_model);
                }
                switch (name) {
                    case "inspect_print_file": {
                        const allowed = new Set(["file_path", "bambu_model", "plate_index", "nozzle_diameters", "bed_type", "include_preview"]);
                        if (!args || Object.keys(args).some(key => !allowed.has(key)))
                            throw new Error("inspect_print_file accepts only file/model/plate/nozzle/bed/preview arguments.");
                        if (args.include_preview !== undefined && typeof args.include_preview !== "boolean")
                            throw new Error("include_preview must be true or false.");
                        if (typeof args.file_path !== "string" || !args.file_path.trim() || args.file_path.includes("\0"))
                            throw new Error("file_path must name a local prepared artifact.");
                        if (typeof args.bambu_model !== "string" || !args.bambu_model.trim())
                            throw new Error("An explicit bambu_model is required for file inspection.");
                        const model = validateBambuModel(args.bambu_model);
                        const plateIndex = args.plate_index === undefined ? 0 : args.plate_index;
                        if (typeof plateIndex !== "number" || !Number.isSafeInteger(plateIndex) || plateIndex < 0)
                            throw new Error("plate_index must be a nonnegative safe integer.");
                        if (args.nozzle_diameters !== undefined && (!Array.isArray(args.nozzle_diameters) || args.nozzle_diameters.some(value => typeof value !== "number")))
                            throw new Error("nozzle_diameters must be numeric sizes.");
                        const nozzles = requestedPrintNozzles(args);
                        if (args.bed_type !== undefined && (typeof args.bed_type !== "string" || !args.bed_type.trim()))
                            throw new Error("bed_type must be a supported plate type.");
                        const bedType = args.bed_type === undefined ? undefined : resolveBedType(args.bed_type);
                        if (extra.signal.aborted)
                            throw new Error("File inspection cancelled.");
                        result = await withPrintSnapshot(args.file_path, async (snapshot) => {
                            const { insert_plan, ...inspection } = await inspectPrintFile(snapshot, { model, nozzleDiameters: nozzles, plateIndex, bedType, insertMaps: args.include_preview === true });
                            if (extra.signal.aborted)
                                throw new Error("File inspection cancelled.");
                            const byteLength = (await fs.promises.stat(snapshot)).size;
                            // The picture is drawn from these same snapshot bytes, so it is of exactly the file inspected.
                            const preview = args.include_preview === true ? await previewOfSnapshot(snapshot, plateIndex, inspection.sha256) : undefined;
                            return {
                                receipt_version: "1",
                                evidence: "file-only",
                                dispatch_authorized: false,
                                artifact: { sha256: inspection.sha256, byte_length: byteLength, file_format: path.extname(snapshot).toLowerCase() === ".3mf" ? "3mf" : "gcode" },
                                selection: { bambu_model: model, plate_index: plateIndex, ...(nozzles === undefined ? {} : { nozzle_diameters: nozzles }), ...(bedType === undefined ? {} : { bed_type: bedType }) },
                                inspection,
                                // The plate's estimate and slice settings, and the file's plate count, read here so clients don't parse slicer files.
                                ...(insert_plan ? { insert_plan } : {}),
                                sliced: await slicedFileFacts(snapshot, plateIndex),
                                ...(preview ? { preview } : {}),
                            };
                        });
                        break;
                    }
                    case "get_printer_status":
                        result = await this.bambu.getStatus(host, bambuSerial, bambuToken, { compact: args?.compact === true });
                        break;
                    case "get_printer_filaments": {
                        const normalizedModel = optionalBambuModelHint(args?.bambu_model, bambuSerial, configuredModel);
                        const nozzleDiam = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
                        result = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, normalizedModel, nozzleDiam, false, undefined, args?.nozzle_volume_type);
                        break;
                    }
                    case "resolve_3mf_ams_slots": {
                        if (!args?.three_mf_path) {
                            throw new Error("Missing required parameter: three_mf_path");
                        }
                        const normalizedModel = optionalBambuModelHint(args?.bambu_model, bambuSerial, configuredModel);
                        const nozzleDiam = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
                        const plateIndex = args?.plate_index !== undefined ? Number(args.plate_index) : 0;
                        const requirements = await analyze3MFAmsRequirements(String(args.three_mf_path), plateIndex);
                        // The model hint is optional, so an H3C is also known by its serial.
                        const hotends = normalizedModel === "h3c" || SERIAL_MODELS[bambuSerial.trim().toUpperCase().slice(0, 3)] === "H3C"
                            ? await slicedRackNozzles(String(args.three_mf_path), { plateIndex }) : undefined;
                        const inventory = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, normalizedModel, nozzleDiam, !!hotends);
                        const resolved = resolveAmsSlotsFromRequirements(requirements, inventory, hotends);
                        result = {
                            status: resolved.missing.length === 0 ? "matched" : "missing",
                            requirements,
                            ams_slots: resolved.ams_slots,
                            matches: resolved.matches,
                            missing: resolved.missing,
                        };
                        break;
                    }
                    case "list_3mf_plates": {
                        if (typeof args?.three_mf_path !== "string" || !args.three_mf_path)
                            throw new Error("Missing required parameter: three_mf_path");
                        if (args.include_thumbnails !== undefined && typeof args.include_thumbnails !== "boolean")
                            throw new Error("include_thumbnails must be a boolean.");
                        const plates = await listModelPlates(args.three_mf_path, { thumbnails: args.include_thumbnails === true });
                        return { content: [{ type: "text", text: JSON.stringify(plates) }], structuredContent: plates };
                    }
                    case "list_3mf_plate_objects": {
                        if (!args?.three_mf_path) {
                            throw new Error("Missing required parameter: three_mf_path");
                        }
                        result = await analyze3MFPlateObjects(String(args.three_mf_path), args?.plate_index !== undefined ? Number(args.plate_index) : 0);
                        break;
                    }
                    case "list_templates":
                        result = this.listTemplateRegistry(requestedTemplateDir);
                        break;
                    case "save_template":
                        if (!args?.source_path) {
                            throw new Error("Missing required parameter: source_path");
                        }
                        result = this.saveTemplate(String(args.source_path), typeof args?.template_name === "string" ? String(args.template_name) : undefined, requestedTemplateDir);
                        break;
                    case "list_printer_files":
                        result = await this.bambu.getFiles(host, bambuSerial, bambuToken, configuredModel);
                        break;
                    case "download_printer_file":
                        if (typeof args?.filename !== "string" || args.filename.trim().length === 0) {
                            throw new Error("Missing required parameter: filename");
                        }
                        if (typeof args?.save_path !== "string" || args.save_path.trim().length === 0) {
                            throw new Error("Missing required parameter: save_path");
                        }
                        result = await this.bambu.downloadFile(host, bambuSerial, bambuToken, args.filename, args.save_path, args.overwrite, configuredModel);
                        break;
                    case "bambu_connect_import_file":
                        if (!args?.file_path) {
                            throw new Error("Missing required parameter: file_path");
                        }
                        result = await importFileViaBambuConnect({
                            filePath: String(args.file_path),
                            name: args?.name !== undefined ? String(args.name) : undefined,
                            version: args?.version !== undefined ? String(args.version) : undefined,
                        });
                        break;
                    case "bambu_network_bridge_status": {
                        const bridgeArgs = args;
                        const options = this.bridgeOptionsFromArgs(bridgeArgs, "bambu_network_bridge_status");
                        result = this.bambuNetwork.getStatus(options);
                        if (Boolean(bridgeArgs?.connect)) {
                            const probe = await this.bambuNetwork.ensureAgent(options);
                            result = {
                                ...this.bambuNetwork.getStatus(options),
                                connected: true,
                                agent: probe.agent,
                                handshake: probe.handshake,
                            };
                        }
                        break;
                    }
                    case "open_bamboo_networking_status": {
                        const status = getOpenBambooNetworkingStatus();
                        if (args?.check_plugin === true) {
                            const check = await checkOpenBambooNetworkingPlugin({ signal: extra.signal });
                            result = { ...status, pluginCheck: check };
                        }
                        else {
                            result = status;
                        }
                        break;
                    }
                    case "bambu_network_call": {
                        if (!args?.method) {
                            throw new Error("Missing required parameter: method");
                        }
                        const bridgeArgs = args;
                        const readMethods = new Set(["bridge.handshake", "net.is_user_login", "net.get_user_id", "net.get_user_name", "net.get_user_avatar", "net.get_user_nickanme"]);
                        if (!readMethods.has(String(bridgeArgs.method))) {
                            throw new Error("Raw bridge mutations and unknown methods are disabled. Use print_3mf_bambu_network for verified printing or a dedicated printer tool.");
                        }
                        const payload = bridgeArgs.payload && typeof bridgeArgs.payload === "object"
                            ? bridgeArgs.payload
                            : {};
                        const options = this.bridgeOptionsFromArgs(bridgeArgs, "bambu_network_call");
                        result = bridgeArgs.with_agent === false
                            ? await this.bambuNetwork.request(String(bridgeArgs.method), payload, options)
                            : await this.bambuNetwork.callWithAgent(String(bridgeArgs.method), payload, options);
                        break;
                    }
                    case "print_3mf_bambu_network": {
                        result = await this.print3mfViaBambuNetwork(args, host, bambuSerial, bambuToken, extra.signal);
                        break;
                    }
                    case "camera_stream_start":
                        result = this.bambu.cameraStreamStart(host, bambuSerial, bambuToken, {
                            bambuModel: this.displayModel(args, bambuSerial, configuredModel),
                            fps: args?.fps, idleTimeoutMs: args?.idle_timeout_ms,
                            ffmpegPath: this.runtimeConfig.ffmpegPath,
                        });
                        break;
                    case "camera_frame":
                        result = await this.bambu.cameraStreamFrame(host, bambuSerial, {
                            sinceSeq: args?.since_seq, waitMs: args?.wait_ms,
                            maxWidth: args?.max_width, maxBytes: args?.max_bytes, changedOnly: args?.changed_only,
                            minChange: args?.min_change, signal: extra.signal,
                        });
                        break;
                    case "camera_select":
                        result = await this.bambu.cameraSelect(host, bambuSerial, bambuToken, args?.camera);
                        break;
                    case "camera_stream_stop":
                        result = this.bambu.cameraStreamStop(host, bambuSerial);
                        break;
                    case "camera_snapshot": {
                        const snapshotModel = this.displayModel(args, bambuSerial, configuredModel);
                        result = await this.bambu.cameraSnapshot(host, bambuSerial, bambuToken, {
                            savePath: args?.save_path ? String(args.save_path) : undefined,
                            compact: args?.compact === true,
                            timeoutMs: args?.timeout_ms !== undefined ? Number(args.timeout_ms) : undefined,
                            bambuModel: snapshotModel ? String(snapshotModel) : undefined,
                            experimental: Boolean(args?.experimental),
                            ffmpegPath: this.resolveExecutableSelectorArg(args?.ffmpeg_path, "camera_snapshot", "ffmpeg_path") ?? this.runtimeConfig.ffmpegPath,
                        });
                        break;
                    }
                    case "delete_printer_file":
                        if (!args?.filename) {
                            throw new Error("Missing required parameter: filename");
                        }
                        result = await this.bambu.deleteFile(host, bambuSerial, bambuToken, String(args.filename), args.confirm, configuredModel);
                        break;
                    case "upload_gcode": {
                        if (!args?.filename) {
                            throw new Error("Missing required parameter: filename");
                        }
                        const uploadSource = resolveUploadGcodeSource(args);
                        try {
                            const uploadModel = await this.resolveBambuModel(args?.bambu_model);
                            result = await this.bambu.uploadFile(host, bambuSerial, bambuToken, uploadSource.filePath, String(args.filename), false, uploadModel);
                        }
                        finally {
                            if (uploadSource.cleanupDir) {
                                fs.rmSync(uploadSource.cleanupDir, { recursive: true, force: true });
                            }
                        }
                        break;
                    }
                    case "upload_file": {
                        if (!args?.file_path || !args?.filename) {
                            throw new Error("Missing required parameters: file_path and filename");
                        }
                        const explicitUploadMode = args?.connection_mode !== undefined ? String(args.connection_mode).trim().toLowerCase() : "";
                        const uploadMode = explicitUploadMode || (DEFAULT_BAMBU_CONNECTION_MODE === "open_bamboo_networking" ? "open_bamboo_networking" : "");
                        if (uploadMode === "bambu_native" || uploadMode === "open_bamboo_networking") {
                            result = await this.uploadFileViaBambuNative(args, host, bambuSerial, bambuToken, reportNativeUpdate, extra.signal, uploadMode === "open_bamboo_networking" ? "open-bamboo-networking" : "bambu");
                        }
                        else {
                            const print = Boolean(args.print ?? false);
                            const printableUpload = /\.(?:gcode|3mf)$/i.test(String(args.file_path)) || /\.(?:gcode|3mf)$/i.test(String(args.filename));
                            const uploadModel = print || printableUpload ? await this.resolveBambuModel(args?.bambu_model) : undefined;
                            if (print)
                                assertDirectPrintSupported(uploadModel, bambuSerial);
                            result = await this.bambu.uploadFile(host, bambuSerial, bambuToken, String(args.file_path), String(args.filename), print, uploadModel, undefined, extra.signal);
                        }
                        break;
                    }
                    case "start_print":
                    case "start_print_job": {
                        if (!args?.filename) {
                            throw new Error("Missing required parameter: filename");
                        }
                        const startModel = await this.resolveBambuModel(args?.bambu_model);
                        assertDirectPrintSupported(startModel, bambuSerial);
                        result = await this.bambu.startJob(host, bambuSerial, bambuToken, String(args.filename), startModel, extra.signal);
                        break;
                    }
                    case "cancel_print":
                        result = await this.bambu.cancelJob(host, bambuSerial, bambuToken, printerControl("stop"));
                        break;
                    case "pause_print":
                        result = await this.bambu.pauseJob(host, bambuSerial, bambuToken, printerControl("pause"));
                        break;
                    case "resume_print":
                        result = await this.bambu.resumeJob(host, bambuSerial, bambuToken, printerControl("resume"));
                        break;
                    case "x2d_native_control": {
                        if (!args?.message_json) {
                            throw new Error("Missing required parameter: message_json");
                        }
                        if (!nativeControls()) {
                            throw new Error("x2d_native_control is restricted to a selected X2D printer on macOS, or on Linux with the native helper installed. " +
                                nativeUnavailableReason());
                        }
                        const messageJson = validateBambuNativeMetadata(String(args.message_json));
                        result = await sendNativeAccessory({
                            host,
                            serial: bambuSerial,
                            token: bambuToken,
                            messageJson,
                            qos: args?.qos === undefined ? 0 : Number(args.qos),
                            flag: args?.flag === undefined ? 0 : Number(args.flag),
                        });
                        break;
                    }
                    case "clear_hms_errors":
                        result = await this.bambu.clearHmsErrors(host, bambuSerial, bambuToken, nativeControls()
                            ? (assertActive, beforeDispatch) => sendNativeCommand({ host, serial: bambuSerial, token: bambuToken,
                                messageJson: JSON.stringify({ print: { command: "clean_print_error", param: "", sequence_id: String(Date.now()) } }), qos: 1 }, { signal: extra.signal, assertActive, beforeDispatch })
                            : undefined);
                        break;
                    case "set_print_speed":
                        if (!args?.mode) {
                            throw new Error("Missing required parameter: mode");
                        }
                        if (nativeControls()) {
                            const normalized = String(args.mode).trim().toLowerCase();
                            const mode = normalized === "silent" ? 1
                                : normalized === "standard" ? 2
                                    : normalized === "sport" ? 3
                                        : normalized === "ludicrous" ? 4
                                            : Number(normalized);
                            if (!Number.isInteger(mode) || mode < 1 || mode > 4) {
                                throw new Error("Print speed mode must be one of: silent, standard, sport, ludicrous, 1, 2, 3, 4.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    print: { command: "print_speed", param: String(mode), sequence_id: String(Date.now()) },
                                }),
                            });
                        }
                        else {
                            result = await this.bambu.setPrintSpeed(host, bambuSerial, bambuToken, String(args.mode));
                        }
                        break;
                    case "set_airduct_mode":
                        if (!args?.mode) {
                            throw new Error("Missing required parameter: mode");
                        }
                        if (nativeControls()) {
                            const mode = String(args.mode).trim().toLowerCase();
                            if (mode !== "cooling" && mode !== "heating") {
                                throw new Error("Airduct mode must be one of: cooling, heating.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    print: {
                                        command: "set_airduct",
                                        modeId: mode === "cooling" ? 0 : 1,
                                        submode: -1,
                                        sequence_id: String(Date.now()),
                                    },
                                }),
                            });
                        }
                        else {
                            result = await this.bambu.setAirductMode(host, bambuSerial, bambuToken, String(args.mode));
                        }
                        break;
                    case "reread_ams_rfid":
                        if (args?.ams_id === undefined || args?.slot_id === undefined) {
                            throw new Error("Missing required parameters: ams_id and slot_id");
                        }
                        if (Number(args.ams_id) === AMS_3H && (args.ams_id !== AMS_3H || !Number.isInteger(args.slot_id)))
                            throw new Error("AMS-3H requires numeric ams_id 32 and a local slot_id.");
                        if (nativeControls()) {
                            const amsId = Number(args.ams_id);
                            const slotId = Number(args.slot_id);
                            if ((!Number.isInteger(amsId) || (amsId < 0 || amsId > 3)) && amsId !== 128) {
                                throw new Error("X2D ams_id must be 0 to 3, or 128 for AMS-HT.");
                            }
                            if (!Number.isInteger(slotId) || slotId < 0 || slotId > 3 || (amsId === 128 && slotId !== 0)) {
                                throw new Error("slot_id must be an integer from 0 to 3; AMS-HT supports only slot 0.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    print: {
                                        command: "ams_get_rfid",
                                        sequence_id: String(Date.now()),
                                        ams_id: amsId,
                                        slot_id: slotId,
                                    },
                                }),
                            });
                        }
                        else {
                            result = await this.bambu.rereadAmsRfid(host, bambuSerial, bambuToken, Number(args.ams_id), Number(args.slot_id));
                        }
                        break;
                    case "set_temperature": {
                        if (!args?.component || args?.temperature === undefined) {
                            throw new Error("Missing required parameters: component and temperature");
                        }
                        if (typeof args.temperature !== "number" || !Number.isFinite(args.temperature) || args.temperature < 0) {
                            throw new Error("Temperature must be a finite, non-negative number in °C.");
                        }
                        const heaterModel = args.temperature === 0
                            ? String(args.bambu_model || configuredModel || "").trim().toLowerCase()
                            : await this.resolveBambuModel(args.bambu_model);
                        result = await this.bambu.setTemperature(host, bambuSerial, bambuToken, String(args.component), args.temperature, heaterModel || undefined, args?.material !== undefined ? String(args.material) : undefined, Number(args?.nozzle_diameter ?? DEFAULT_NOZZLE_DIAMETER), (args.temperature === 0 ? nativeControls() : heaterModel === "x2d" && bambuNativeControlsAvailable())
                            ? (heater, target, assertActive, beforeDispatch) => {
                                const native = () => sendNativeCommand({ host, serial: bambuSerial, token: bambuToken,
                                    messageJson: buildBambuNativeTemperatureCommand(heater, target).messageJson }, { signal: extra.signal, assertActive, beforeDispatch });
                                return target === 0
                                    ? linuxEmergency(native, signal => this.bambu.sendHeaterOffOverMqtt(host, bambuSerial, bambuToken, heater, signal))()
                                    : native();
                            }
                            : undefined);
                        break;
                    }
                    case "set_fan_speed":
                        if (!args?.fan || args?.speed === undefined) {
                            throw new Error("Missing required parameters: fan and speed");
                        }
                        if (nativeControls()) {
                            const status = await this.bambu.getStatus(host, bambuSerial, bambuToken);
                            const printerState = String(status?.raw?.gcode_state ?? status?.raw?.print?.gcode_state ?? status?.gcode_state ?? status?.status ?? "").toUpperCase();
                            if (printerState === "RUNNING" && args?.confirm_during_print !== true) {
                                throw new Error("The X2D is currently printing. Re-submit with confirm_during_print=true after explicit user confirmation.");
                            }
                            const fanCommand = buildBambuNativeFanCommand(String(args.fan), Number(args.speed));
                            result = {
                                ...await sendNativeAccessory({
                                    host,
                                    serial: bambuSerial,
                                    token: bambuToken,
                                    messageJson: fanCommand.messageJson,
                                }),
                                fan: fanCommand.fan,
                                fan_index: fanCommand.fanIndex,
                                requested_speed: fanCommand.requestedSpeed,
                                speed: fanCommand.speed,
                            };
                        }
                        else {
                            result = await this.bambu.setFanSpeed(host, bambuSerial, bambuToken, String(args.fan), Number(args.speed));
                        }
                        break;
                    case "set_light":
                        if (!args?.light || !args?.mode) {
                            throw new Error("Missing required parameters: light and mode");
                        }
                        if (nativeControls()) {
                            const light = String(args.light).trim();
                            const mode = String(args.mode).trim().toLowerCase();
                            if (light !== "chamber_light" && light !== "chamber_light2") {
                                throw new Error("X2D light must be chamber_light or chamber_light2.");
                            }
                            if (!["on", "off", "flashing"].includes(mode)) {
                                throw new Error("Light mode must be one of: on, off, flashing.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    system: {
                                        command: "ledctrl",
                                        led_node: light,
                                        led_mode: mode,
                                        led_on_time: 500,
                                        led_off_time: 500,
                                        loop_times: 0,
                                        interval_time: 0,
                                        sequence_id: String(Date.now()),
                                    },
                                }),
                            });
                        }
                        else {
                            result = await this.bambu.setLight(host, bambuSerial, bambuToken, String(args.light), String(args.mode));
                        }
                        break;
                    case "skip_objects":
                        if (!Array.isArray(args?.object_ids)) {
                            throw new Error("Missing required parameter: object_ids");
                        }
                        if (nativeControls()) {
                            const objectIds = args.object_ids.map((id) => Number(id));
                            if (objectIds.length === 0 || objectIds.some((id) => !Number.isInteger(id) || id < 0)) {
                                throw new Error("object_ids must contain one or more non-negative integers.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    print: { command: "skip_objects", obj_list: objectIds, sequence_id: String(Date.now()) },
                                }),
                                qos: 1,
                            });
                        }
                        else {
                            result = await this.bambu.skipObjects(host, bambuSerial, bambuToken, args.object_ids.map((id) => Number(id)));
                        }
                        break;
                    case "set_ams_drying": {
                        if (!args?.action || args?.ams_id === undefined) {
                            throw new Error("Missing required parameters: action and ams_id");
                        }
                        if (Number(args.ams_id) === AMS_3H && args.ams_id !== AMS_3H)
                            throw new Error("AMS-3H requires numeric ams_id 32.");
                        const settings = { zoneId: args.zone_id, temperature: args.temperature, durationHours: args.duration_hours };
                        if (args.ams_id !== AMS_3H && Object.values(settings).some(value => value !== undefined))
                            throw new Error("Drying settings require AMS-3H unit 32.");
                        if (nativeControls()) {
                            const action = String(args.action).trim().toLowerCase();
                            const amsId = Number(args.ams_id);
                            if (action !== "start" && action !== "stop") {
                                throw new Error("AMS drying action must be one of: start, stop.");
                            }
                            if ((!Number.isInteger(amsId) || (amsId < 0 || amsId > 3)) && amsId !== 128) {
                                throw new Error("X2D ams_id must be 0 to 3, or 128 for AMS-HT.");
                            }
                            result = await sendNativeAccessory({
                                host,
                                serial: bambuSerial,
                                token: bambuToken,
                                messageJson: JSON.stringify({
                                    print: {
                                        command: "ams_control",
                                        sequence_id: String(Date.now()),
                                        ams_id: amsId,
                                        param: action === "start" ? "start_drying" : "stop_drying",
                                    },
                                }),
                            });
                        }
                        else {
                            result = await this.bambu.setAmsDrying(host, bambuSerial, bambuToken, String(args.action), Number(args.ams_id), settings);
                        }
                        break;
                    }
                    case "set_ams_slot": {
                        if (x2dTarget) {
                            throw new Error('set_ams_slot does not drive the X2D. Use x2d_native_control with command "ams_filament_setting" there.');
                        }
                        const slotArgs = (args ?? {});
                        let profile;
                        if (slotArgs.filament_profile !== undefined) {
                            if (slotArgs.clear === true)
                                throw new Error("clear: true resets the slot; do not also pass filament_profile.");
                            if (typeof slotArgs.filament_profile !== "string" || !slotArgs.filament_profile.trim()) {
                                throw new Error("filament_profile must be a Bambu filament profile name.");
                            }
                            profile = await amsSlotFilamentProfile(slotArgs.filament_profile);
                        }
                        // Validate everything before any printer traffic.
                        const slotRequest = buildAmsSlotRequest(slotArgs, profile, SERIAL_MODELS[bambuSerial.trim().toUpperCase().slice(0, 3)]);
                        result = await this.bambu.setAmsSlot(host, bambuSerial, bambuToken, slotRequest);
                        break;
                    }
                    case "extend_stl_base":
                        if (!args?.stl_path || args?.extension_height === undefined) {
                            throw new Error("Missing required parameters: stl_path and extension_height");
                        }
                        result = await this.stlManipulator.extendBase(String(args.stl_path), Number(args.extension_height));
                        break;
                    case "scale_stl":
                        if (!args?.stl_path) {
                            throw new Error("Missing required parameter: stl_path");
                        }
                        result = await this.stlManipulator.scaleSTL(String(args.stl_path), [
                            args.scale_x !== undefined ? Number(args.scale_x) : 1.0,
                            args.scale_y !== undefined ? Number(args.scale_y) : 1.0,
                            args.scale_z !== undefined ? Number(args.scale_z) : 1.0,
                        ]);
                        break;
                    case "rotate_stl":
                        if (!args?.stl_path) {
                            throw new Error("Missing required parameter: stl_path");
                        }
                        result = await this.stlManipulator.rotateSTL(String(args.stl_path), [
                            args.angle_x !== undefined ? Number(args.angle_x) : 0,
                            args.angle_y !== undefined ? Number(args.angle_y) : 0,
                            args.angle_z !== undefined ? Number(args.angle_z) : 0,
                        ]);
                        break;
                    case "get_stl_info":
                        if (!args?.stl_path) {
                            throw new Error("Missing required parameter: stl_path");
                        }
                        result = await this.stlManipulator.getSTLInfo(String(args.stl_path));
                        break;
                    case "get_slice_settings":
                        if (!args?.source_path && !args?.template_name) {
                            throw new Error("Missing required parameter: source_path or template_name");
                        }
                        // With source_path, the other arguments are the slice's (template_name is its template), as slice_stl takes them.
                        result = args?.source_path
                            ? await this.inspectSliceSettings(String(args.source_path), args, namedTemplatePath(args, typeof args?.template_name === "string" && args.template_name.trim() ? resolveTemplatePathFromName(["json", "config", "3mf"]) : undefined))
                            : await this.inspectSliceSettings(String(resolveTemplatePathFromName(["3mf", "json", "config"])));
                        break;
                    case "slice_with_template": {
                        if (!args?.stl_path) {
                            throw new Error("Missing required parameter: stl_path");
                        }
                        if (!args?.template_name) {
                            throw new Error("Missing required parameter: template_name");
                        }
                        const { slicerType, slicerPath, slicerProfile } = this.resolveSlicerConfigFromArgs(args, "slice_with_template");
                        const sliceModel = await this.resolveBambuModel(args?.bambu_model);
                        const nozzleDiam = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
                        const activeSlicerProfile = await resolveTemplateFirstSlicerProfilePath(args, slicerProfile || undefined, resolveTemplatePathFromName(["json", "config", "3mf"]) || explicitTemplatePath || undefined, TEMP_DIR);
                        const explicitSlicerProfile = hasExplicitSlicerProfile(args);
                        const printerPreset = BAMBU_MODEL_PRESETS[sliceModel]?.(nozzleDiam);
                        const sliceBambuOptions = { signal: extra.signal };
                        if (args?.uptodate !== undefined)
                            sliceBambuOptions.uptodate = Boolean(args.uptodate);
                        if (args?.repetitions !== undefined)
                            sliceBambuOptions.repetitions = Number(args.repetitions);
                        if (args?.orient !== undefined)
                            sliceBambuOptions.orient = Boolean(args.orient);
                        if (args?.arrange !== undefined)
                            sliceBambuOptions.arrange = Boolean(args.arrange);
                        if (args?.ensure_on_bed !== undefined)
                            sliceBambuOptions.ensureOnBed = Boolean(args.ensure_on_bed);
                        if (args?.clone_objects !== undefined)
                            sliceBambuOptions.cloneObjects = String(args.clone_objects);
                        if (args?.skip_objects !== undefined)
                            sliceBambuOptions.skipObjects = String(args.skip_objects);
                        if (args?.load_filaments !== undefined &&
                            args?.filament_profile !== undefined &&
                            String(args.load_filaments) !== String(args.filament_profile)) {
                            throw new Error("Provide either load_filaments or filament_profile, not conflicting values.");
                        }
                        if (args?.load_filaments !== undefined) {
                            sliceBambuOptions.loadFilaments = String(args.load_filaments);
                        }
                        else if (args?.filament_profile !== undefined) {
                            sliceBambuOptions.loadFilaments = String(args.filament_profile);
                        }
                        if (args?.load_filament_ids !== undefined)
                            sliceBambuOptions.loadFilamentIds = String(args.load_filament_ids);
                        if (args?.filament_colours !== undefined)
                            sliceBambuOptions.filamentColours = parseFilamentColours(String(args.filament_colours));
                        sliceBambuOptions.bedType = resolveBambuStudioCliBedType(args?.bed_type);
                        sliceBambuOptions.nozzleType = resolveNozzleType(args?.nozzle_type);
                        sliceBambuOptions.nozzleVolumeType = resolveNozzleVolumeType(args?.nozzle_volume_type);
                        if (args?.enable_timelapse !== undefined)
                            sliceBambuOptions.enableTimelapse = Boolean(args.enable_timelapse);
                        if (args?.allow_mix_temp !== undefined)
                            sliceBambuOptions.allowMixTemp = Boolean(args.allow_mix_temp);
                        if (args?.scale !== undefined)
                            sliceBambuOptions.scale = Number(args.scale);
                        if (args?.rotate !== undefined)
                            sliceBambuOptions.rotate = Number(args.rotate);
                        if (args?.rotate_x !== undefined)
                            sliceBambuOptions.rotateX = Number(args.rotate_x);
                        if (args?.rotate_y !== undefined)
                            sliceBambuOptions.rotateY = Number(args.rotate_y);
                        if (args?.min_save !== undefined)
                            sliceBambuOptions.minSave = Boolean(args.min_save);
                        if (args?.skip_modified_gcodes !== undefined)
                            sliceBambuOptions.skipModifiedGcodes = Boolean(args.skip_modified_gcodes);
                        if (args?.slice_plate !== undefined)
                            sliceBambuOptions.slicePlate = Number(args.slice_plate);
                        let templateFilamentProvenance;
                        if (args?.custom_filaments !== undefined) {
                            templateFilamentProvenance = await this.applyCustomFilamentsArg(args.custom_filaments, sliceModel, nozzleDiam, slicerType, slicerPath, args?.filament_nozzles, sliceBambuOptions);
                        }
                        await configureFilamentNozzles(args, sliceModel, slicerType, sliceBambuOptions);
                        {
                            const pauses = parsePauseLayers(args?.pause_at_layers);
                            if (pauses)
                                sliceBambuOptions.pauseAtLayers = pauses;
                        }
                        const usePrinterFilaments = args?.use_printer_filaments !== undefined ? Boolean(args.use_printer_filaments) : true;
                        if (usePrinterFilaments &&
                            !explicitSlicerProfile &&
                            !sliceBambuOptions.loadFilaments &&
                            bambuSerial &&
                            bambuToken) {
                            try {
                                const liveFilaments = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, sliceModel, nozzleDiam, false, undefined, args?.nozzle_volume_type);
                                if (liveFilaments.recommended?.load_filaments && !await hasProjectMaterials(String(args.stl_path))) {
                                    sliceBambuOptions.loadFilaments = liveFilaments.recommended.load_filaments;
                                }
                            }
                            catch (filamentError) {
                                console.warn("Could not resolve live printer filaments for slicing:", filamentError);
                            }
                        }
                        const sliced = await this.stlManipulator.sliceSTLWithResult(String(args.stl_path), slicerType, slicerPath, activeSlicerProfile, undefined, printerPreset, sliceBambuOptions);
                        const reported = withSlicerReport(sliced);
                        const slicePlateIdx = sliceBambuOptions.slicePlate && sliceBambuOptions.slicePlate > 0 ? sliceBambuOptions.slicePlate - 1 : 0;
                        const manufacturing_report = await analyzeSlicedArtifact(sliced.path, {
                            regionalSectionSettings: sliced.source_regions,
                            plateIndex: slicePlateIdx,
                            allPlates: !sliceBambuOptions.slicePlate || sliceBambuOptions.slicePlate === 0,
                            filamentProvenance: templateFilamentProvenance,
                        });
                        reported.slicer_report = mergeManufacturingIntoSlicerReport(reported.slicer_report, manufacturing_report);
                        return { content: [{ type: "text", text: sliced.path }], structuredContent: { ...reported, manufacturing_report } };
                    }
                    case "slice_stl": {
                        const args = await includeMixedSlots(request.params.arguments);
                        if (args?.section_probe !== undefined)
                            await validatedProbe(args.section_probe);
                        if (!args?.stl_path) {
                            throw new Error("Missing required parameter: stl_path");
                        }
                        const { slicerType, slicerPath, slicerProfile } = this.resolveSlicerConfigFromArgs(args, "slice_stl");
                        // Copies only where the backend makes them (counterpart_printer_info capabilities.slicing); elsewhere one copy
                        // would be sliced without a word.
                        if (args?.repetitions !== undefined && Number(args.repetitions) > 1 && !bambuSliceCapabilities(slicerType).copies) {
                            throw new Error(`Copies (repetitions) need the Bambu Studio or OrcaSlicer CLI, not ${slicerType}; nothing was sliced.`);
                        }
                        const sliceModel = await this.resolveBambuModel(args?.bambu_model);
                        const nozzleDiam = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
                        const explicitSlicerProfile = hasExplicitSlicerProfile(args);
                        const requestedTemplatePath = namedTemplatePath(args, resolveTemplatePathFromName(["json", "config", "3mf"]));
                        const ownProcess3mf = await ownProcessTemplate(args, String(args.stl_path), requestedTemplatePath);
                        const activeSlicerProfile = ownProcess3mf
                            ? await resolveSlicerProfilePath(undefined, ownProcess3mf, TEMP_DIR)
                            : await resolveSlicerProfilePath(slicerProfile || undefined, requestedTemplatePath || explicitTemplatePath || undefined, TEMP_DIR);
                        // Resolve printer preset for BambuStudio slicer
                        const printerPreset = BAMBU_MODEL_PRESETS[sliceModel]?.(nozzleDiam);
                        const sliceBambuOptions = { signal: extra.signal };
                        if (args?.uptodate !== undefined)
                            sliceBambuOptions.uptodate = Boolean(args.uptodate);
                        if (args?.repetitions !== undefined)
                            sliceBambuOptions.repetitions = Number(args.repetitions);
                        if (args?.orient !== undefined)
                            sliceBambuOptions.orient = Boolean(args.orient);
                        if (args?.arrange !== undefined)
                            sliceBambuOptions.arrange = Boolean(args.arrange);
                        if (args?.ensure_on_bed !== undefined)
                            sliceBambuOptions.ensureOnBed = Boolean(args.ensure_on_bed);
                        if (args?.clone_objects !== undefined)
                            sliceBambuOptions.cloneObjects = String(args.clone_objects);
                        if (args?.skip_objects !== undefined)
                            sliceBambuOptions.skipObjects = String(args.skip_objects);
                        if (args?.load_filaments !== undefined &&
                            args?.filament_profile !== undefined &&
                            String(args.load_filaments) !== String(args.filament_profile)) {
                            throw new Error("Provide either load_filaments or filament_profile, not conflicting values.");
                        }
                        if (args?.load_filaments !== undefined) {
                            sliceBambuOptions.loadFilaments = String(args.load_filaments);
                        }
                        else if (args?.filament_profile !== undefined) {
                            sliceBambuOptions.loadFilaments = String(args.filament_profile);
                        }
                        if (args?.load_filament_ids !== undefined)
                            sliceBambuOptions.loadFilamentIds = String(args.load_filament_ids);
                        if (args?.filament_colours !== undefined)
                            sliceBambuOptions.filamentColours = parseFilamentColours(String(args.filament_colours));
                        sliceBambuOptions.bedType = resolveBambuStudioCliBedType(args?.bed_type);
                        sliceBambuOptions.nozzleType = resolveNozzleType(args?.nozzle_type);
                        sliceBambuOptions.nozzleVolumeType = resolveNozzleVolumeType(args?.nozzle_volume_type);
                        if (args?.enable_timelapse !== undefined)
                            sliceBambuOptions.enableTimelapse = Boolean(args.enable_timelapse);
                        if (args?.allow_mix_temp !== undefined)
                            sliceBambuOptions.allowMixTemp = Boolean(args.allow_mix_temp);
                        if (args?.scale !== undefined)
                            sliceBambuOptions.scale = Number(args.scale);
                        if (args?.rotate !== undefined)
                            sliceBambuOptions.rotate = Number(args.rotate);
                        if (args?.rotate_x !== undefined)
                            sliceBambuOptions.rotateX = Number(args.rotate_x);
                        if (args?.rotate_y !== undefined)
                            sliceBambuOptions.rotateY = Number(args.rotate_y);
                        if (args?.min_save !== undefined)
                            sliceBambuOptions.minSave = Boolean(args.min_save);
                        if (args?.skip_modified_gcodes !== undefined)
                            sliceBambuOptions.skipModifiedGcodes = Boolean(args.skip_modified_gcodes);
                        if (args?.slice_plate !== undefined)
                            sliceBambuOptions.slicePlate = Number(args.slice_plate);
                        let customFilamentProvenance;
                        if (args?.custom_filaments !== undefined) {
                            customFilamentProvenance = await this.applyCustomFilamentsArg(args.custom_filaments, sliceModel, nozzleDiam, slicerType, slicerPath, args?.filament_nozzles, sliceBambuOptions);
                        }
                        await configureFilamentNozzles(args, sliceModel, slicerType, sliceBambuOptions);
                        {
                            const pauses = parsePauseLayers(args?.pause_at_layers);
                            if (pauses)
                                sliceBambuOptions.pauseAtLayers = pauses;
                        }
                        // A layer spans the whole plate. The primary machine preset can be
                        // larger than the hotend chosen for fine details.
                        const layerNozzle = sliceBambuOptions.filamentNozzles
                            ? Math.min(...sliceBambuOptions.filamentNozzles.map(n => n.diameter)) : Number(nozzleDiam);
                        const processOverrides = parseProcessOverrides(withPrintQuality(args, layerNozzle), layerNozzle);
                        if (processOverrides?.process_intent && sliceBambuOptions.filamentNozzles?.some(n => n.diameter !== 0.4)) {
                            const trial = JSON.parse(processOverrides.process_intent).trial;
                            if (trial && trial !== "preset")
                                throw new Error("The named trial calls for a 0.4 mm nozzle on every participating tool.");
                        }
                        if (processOverrides)
                            sliceBambuOptions.processOverrides = processOverrides;
                        if (sliceBambuOptions.loadFilamentIds && String(args.stl_path).toLowerCase().endsWith(".3mf")) {
                            // Bambu Studio's CLI refuses --load-filament-ids for 3MF input and counts it per input file.
                            throw new Error("load_filament_ids applies only to STL input. In a 3MF, each object or part names its own filament; counterpart_make_3mf writes it from parts[].filament.");
                        }
                        const usePrinterFilaments = args?.use_printer_filaments !== undefined ? Boolean(args.use_printer_filaments) : true;
                        if (usePrinterFilaments &&
                            !explicitSlicerProfile &&
                            !sliceBambuOptions.loadFilaments &&
                            bambuSerial &&
                            bambuToken) {
                            try {
                                const liveFilaments = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, sliceModel, nozzleDiam, false, undefined, args?.nozzle_volume_type);
                                if (liveFilaments.recommended?.load_filaments && !await hasProjectMaterials(String(args.stl_path))) {
                                    sliceBambuOptions.loadFilaments = liveFilaments.recommended.load_filaments;
                                }
                            }
                            catch (filamentError) {
                                console.warn("Could not resolve live printer filaments for slicing:", filamentError);
                            }
                        }
                        const probe = { only: args?.recipe_only === true };
                        const designSliceSource = await captureDesignSliceSource(args);
                        const sliced = await cachedSliceOrMiss(this.stlManipulator.sliceSTLWithResult(String(args.stl_path), slicerType, slicerPath, activeSlicerProfile, undefined, // progressCallback
                        printerPreset, { ...sliceBambuOptions, probe, ...(args.cache_only === true ? { cacheOnly: true } : {}), ...(args.include_insert_diagrams === true ? { insertMaps: true } : {}) }));
                        if (probe.only) {
                            if (!probe.result)
                                throw new Error("Could not resolve a deterministic slice recipe for this invocation.");
                            return recipeOnlyResult(probe.result);
                        }
                        if (!sliced)
                            return cacheMissResult(probe.result);
                        await progressNotifications;
                        // The text stays the sliced file's path; slicer_result is the slicer's own result.json, verbatim, and
                        // slicer_report its verdict and words, so clients don't read the slicer's format.
                        // A warning about floating regions comes with where they are and the rule that bounds chasing it (#859).
                        const reported = withSlicerReport(sliced);
                        // Turned or scaled by the slicer: the STL's own coordinates would no longer match the slice.
                        const turned = Boolean(args?.orient) || [args?.rotate, args?.rotate_x, args?.rotate_y].some(r => r !== undefined && Number(r) !== 0)
                            || (args?.scale !== undefined && Number(args.scale) !== 1);
                        const located = await floatingWarningFacts(reported.slicer_report, String(args.stl_path), turned);
                        const slicePlateIdx = sliceBambuOptions.slicePlate && sliceBambuOptions.slicePlate > 0 ? sliceBambuOptions.slicePlate - 1 : 0;
                        const manufacturing_report = await analyzeSlicedArtifact(sliced.path, {
                            regionalSectionSettings: sliced.source_regions,
                            plateIndex: slicePlateIdx,
                            allPlates: !sliceBambuOptions.slicePlate || sliceBambuOptions.slicePlate === 0,
                            filamentProvenance: customFilamentProvenance,
                        });
                        reported.slicer_report = mergeManufacturingIntoSlicerReport(reported.slicer_report, manufacturing_report);
                        // A slice in several colours on a printer that can't feed them is refused or flagged, never sent on
                        // silently (beta 8 DAD replay: 85 manual changes on a P1S with no AMS). See src/slicer/filament-feed.ts.
                        let feedFacts = {};
                        if (sliceColours(sliced.slicer_result).colours >= 2) {
                            const verdict = feedVerdict(sliced.slicer_result, await this.printerFeed(usePrinterFilaments, sliceModel, host, bambuSerial, bambuToken), args?.manual_filament_changes === true);
                            if (verdict.refusal) {
                                await recordDesignSlice(designSliceSource, {
                                    args: args,
                                    slicedPath: sliced.path,
                                    slicerResult: sliced.slicer_result,
                                    slicerReport: reported.slicer_report,
                                    manufacturingReport: manufacturing_report,
                                    machine: { model: sliceModel, nozzleDiameterMm: layerNozzle },
                                    invalidated: true,
                                });
                                throw Object.assign(verdict.refusal, { slicerResult: sliced.slicer_result });
                            }
                            if (verdict.facts)
                                feedFacts = { filament_feed: verdict.facts };
                            if (verdict.note && reported.slicer_report)
                                reported.slicer_report = { ...reported.slicer_report, message: reported.slicer_report.message ? `${reported.slicer_report.message}\n${verdict.note}` : verdict.note };
                        }
                        await recordDesignSlice(designSliceSource, {
                            args: args,
                            slicedPath: sliced.path,
                            slicerResult: sliced.slicer_result,
                            slicerReport: reported.slicer_report,
                            manufacturingReport: manufacturing_report,
                            machine: { model: sliceModel, nozzleDiameterMm: layerNozzle },
                        });
                        return { content: [{ type: "text", text: sliced.path }], structuredContent: { ...reported, ...located, ...feedFacts, manufacturing_report,
                                ...(probe.result ? { slice_recipe: probe.result } : {}),
                                ...(args?.section_probe !== undefined ? { section_probe: await inspectSection(sliced.path, slicePlateIdx, args.section_probe) } : {}) } };
                    }
                    case "print_3mf": {
                        if (!args?.three_mf_path) {
                            throw new Error("Missing required parameter: three_mf_path");
                        }
                        const printModel = await this.resolveBambuModel(args.bambu_model);
                        const resolvedArgs = { ...args, bambu_model: printModel };
                        const requestedModel = printModel;
                        const expectedSpools = readExpectedSpools(args.expected_spools);
                        const connectionMode = resolveConnection(args, requestedModel).mode;
                        if (printModel === "h3c" && connectionMode !== "lan_mqtt_ftps" && connectionMode !== "bambu_network" && connectionMode !== "open_bamboo_networking")
                            throw new Error("H3C requires print_3mf with connection_mode lan_mqtt_ftps, open_bamboo_networking, or bambu_network.");
                        // X2D firmware accepts the Bambu Studio :6000/eMMC route but
                        // rejects the legacy direct FTPS STOR operation with 553. Keep
                        // an explicit old-mode request from re-entering that known-bad
                        // path; callers still get a fully scriptable local print.
                        const effectiveConnectionMode = connectionMode === "lan_mqtt_ftps" && requestedModel === "x2d"
                            ? "bambu_native"
                            : connectionMode;
                        if (effectiveConnectionMode === "bambu_connect") {
                            result = await this.handoff3mfViaBambuConnect(resolvedArgs, extra.signal);
                            break;
                        }
                        if (effectiveConnectionMode === "bambu_network") {
                            result = await this.print3mfViaBambuNetwork(resolvedArgs, host, bambuSerial, bambuToken, extra.signal);
                            break;
                        }
                        if (effectiveConnectionMode === "open_bamboo_networking") {
                            result = await this.print3mfViaBambuNative(resolvedArgs, host, bambuSerial, bambuToken, reportNativeUpdate, extra.signal, "open-bamboo-networking");
                            break;
                        }
                        if (effectiveConnectionMode === "bambu_native") {
                            result = await this.print3mfViaBambuNative(resolvedArgs, host, bambuSerial, bambuToken, reportNativeUpdate, extra.signal, "bambu");
                            break;
                        }
                        if (!bambuSerial || !bambuToken) {
                            throw new Error("Bambu serial number and access token are required for print_3mf.");
                        }
                        const { slicerType, slicerPath, slicerProfile } = this.resolveSlicerConfigFromArgs(args, "print_3mf");
                        assertDirectPrintSupported(printModel, bambuSerial);
                        const { bedType: printBedType, source: printBedTypeSource } = resolveBedTypeWithSource(args?.bed_type);
                        const printTimelapse = resolveTimelapse(args?.timelapse);
                        const printNozzles = requestedPrintNozzles(args);
                        const printNozzle = String(printNozzles?.[0] ?? DEFAULT_NOZZLE_DIAMETER);
                        const requestedPrintTemplate = namedTemplatePath(args, resolveTemplatePathFromName(["json", "config", "3mf"]));
                        const ownPrintProcess = await ownProcessTemplate(args, String(args.three_mf_path), requestedPrintTemplate);
                        const activeSlicerProfile = ownPrintProcess
                            ? await resolveTemplateSlicerProfilePath(ownPrintProcess, TEMP_DIR)
                            : await resolveTemplateFirstSlicerProfilePath(args, slicerProfile || undefined, requestedPrintTemplate || explicitTemplatePath || undefined, TEMP_DIR);
                        const explicitSlicerProfile = hasExplicitSlicerProfile(args);
                        const printPreset = BAMBU_MODEL_PRESETS[printModel]?.(printNozzle);
                        const plateIndex = args?.plate_index !== undefined ? Number(args.plate_index) : 0;
                        if (!Number.isInteger(plateIndex) || plateIndex < 0) {
                            throw new Error("plate_index must be a non-negative integer.");
                        }
                        let threeMFPath = String(args.three_mf_path);
                        // Inspect and auto-slice before upload. Preserve any failure instead of sending an unsliced project.
                        const JSZip = (await import('jszip')).default;
                        const zipData = fs.readFileSync(threeMFPath);
                        const zip = await JSZip.loadAsync(zipData);
                        const hasGcode = Object.values(zip.files).some(entry => !entry.dir && /\.gcode$/i.test(entry.name));
                        const pauseLayers = parsePauseLayers(args?.pause_at_layers);
                        if (hasGcode && pauseLayers) {
                            // Already sliced: its G-code is what prints, so the pauses must already be in it.
                            const gcode = await readPlateGcode(threeMFPath, Number(args?.plate_index ?? 0) + 1);
                            const placed = gcode ? pausedLayers(gcode, machinePauseGcode(gcode)) : [];
                            const missing = pauseLayers.filter(layer => !placed.includes(layer));
                            if (missing.length) {
                                throw new Error(`This 3MF is already sliced without a pause before layer ${missing.join(", ")}. Slice it again with pause_at_layers (slice_stl), or add the pause in Bambu Studio or OrcaSlicer.`);
                            }
                        }
                        if (!hasGcode) {
                            assertUniformCliNozzles(args);
                            console.error(`3MF has no gcode — auto-slicing with ${slicerType} for ${printModel}`);
                            const autoSliceOptions = {
                                signal: extra.signal,
                                ...(slicerType === "orca-slicer-api" ? { slicePlate: plateIndex + 1 } : {
                                    uptodate: true, ensureOnBed: true, minSave: true, skipModifiedGcodes: true,
                                }),
                                bedType: printBedType,
                                nozzleType: resolveNozzleType(args?.nozzle_type),
                                nozzleVolumeType: resolveNozzleVolumeType(args?.nozzle_volume_type),
                                // A pause belongs to the plate being printed; the CLI carries custom G-code for one plate only.
                                slicePlate: plateIndex + 1,
                                ...(pauseLayers ? { pauseAtLayers: pauseLayers } : {}),
                            };
                            if (!explicitSlicerProfile) {
                                extra.signal.throwIfAborted();
                                try {
                                    const liveFilaments = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, printModel, printNozzle, false, undefined, args?.nozzle_volume_type);
                                    if (liveFilaments.recommended?.load_filaments && !await hasProjectMaterials(threeMFPath)) {
                                        autoSliceOptions.loadFilaments = liveFilaments.recommended.load_filaments;
                                    }
                                }
                                catch (filamentError) {
                                    console.warn("Could not resolve live printer filaments for auto-slicing:", filamentError);
                                }
                            }
                            threeMFPath = await this.sliceForPrint(threeMFPath, slicerType, slicerPath, activeSlicerProfile, undefined, // progressCallback
                            printPreset, autoSliceOptions);
                            console.error("Auto-sliced to: " + threeMFPath);
                        }
                        const parsed3MFData = await parse3MF(threeMFPath);
                        const requiresProjectMapping = PROJECT_MAPPING_MODELS.has(printModel);
                        const trayOptions = { dualNozzle: isDualNozzleModel(printModel), ams3h: printModel === "h3c" };
                        let parsedAmsMapping;
                        if (!requiresProjectMapping && parsed3MFData.slicerConfig?.ams_mapping) {
                            const slots = normalizeAmsMappingObject(parsed3MFData.slicerConfig.ams_mapping, "ams_mapping", trayOptions);
                            if (slots.length > 0) {
                                parsedAmsMapping = slots;
                            }
                        }
                        let finalAmsMapping = parsedAmsMapping;
                        let finalAmsSlots;
                        let matchedRack;
                        let useAMS = args?.use_ams !== undefined ? Boolean(args.use_ams) : (!!finalAmsMapping && finalAmsMapping.length > 0);
                        const hasUserAmsMapping = hasAmsMappingInput(args?.ams_mapping);
                        const hasUserAmsSlots = Array.isArray(args?.ams_slots);
                        if (hasUserAmsMapping) {
                            let userMappingOverride;
                            if (Array.isArray(args.ams_mapping)) {
                                userMappingOverride = args.ams_mapping.map((v, i) => normalizeBridgeAmsTrayValue(v, `ams_mapping[${i}]`, trayOptions));
                            }
                            else if (args.ams_mapping && typeof args.ams_mapping === 'object') {
                                userMappingOverride = normalizeAmsMappingObject(args.ams_mapping, "ams_mapping", trayOptions);
                            }
                            if (userMappingOverride && userMappingOverride.length > 0) {
                                finalAmsMapping = userMappingOverride;
                                useAMS = true;
                            }
                        }
                        if (hasUserAmsSlots) {
                            const userSlots = args.ams_slots.map((v, i) => normalizeBridgeAmsTrayValue(v, `ams_slots[${i}]`, trayOptions));
                            if (userSlots.length > 0) {
                                finalAmsSlots = userSlots;
                                finalAmsMapping = undefined;
                                useAMS = true;
                            }
                        }
                        if (!hasUserAmsMapping && !hasUserAmsSlots && args?.auto_match_ams === true && args?.use_ams !== false) {
                            const requirements = await analyze3MFAmsRequirements(threeMFPath, plateIndex);
                            const hotends = printModel === "h3c"
                                ? await slicedRackNozzles(threeMFPath, { plateIndex, nozzleDiameters: printNozzles, bedType: printBedType }) : undefined;
                            const inventory = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, printModel, printNozzle, !!hotends);
                            const resolved = resolveAmsSlotsFromRequirements(requirements, inventory, hotends);
                            if (resolved.missing.length > 0) {
                                const message = `auto_match_ams could not find loaded AMS trays for: ${resolved.missing
                                    .map((missing) => {
                                    const position = missing.filament_position, hotend = hotends?.(position);
                                    const sharing = resolved.missing.filter((other) => other !== missing && hotends?.(other.filament_position).group === hotend?.group);
                                    return (missing.tray_info_idx || `filament position ${position}`) +
                                        (hotend ? ` (${nozzleWords(hotend.nozzle.diameter, hotend.nozzle.flow, hotend.nozzle.type)}${sharing.length
                                            ? `, sharing one hotend with ${sharing.map((other) => other.tray_info_idx || `filament position ${other.filament_position}`).join(" and ")}` : ""})` : "");
                                })
                                    .join(", ")}`;
                                // A dock that can't be used now may hold the missing spool: keep the reason and code the dispatch check gives.
                                const byHand = [...new Set(resolved.missing.flatMap(({ slot }) => slot === undefined ? [] : [h3cManualFeedRefusal(slot)]))];
                                const blocked = hotends ? inventory.trays.flatMap((tray) => {
                                    // An external spool with no filament set can't be matched, and may be the one this plate needs.
                                    const unset = !tray.loaded && tray.slot !== null && isH3cExternal(tray.slot);
                                    const needs = resolved.missing.filter((missing) => unset ? hotends(missing.filament_position).nozzle.flow === "tpu285"
                                        : tray.loaded && missing.tray_info_idx === tray.tray_info_idx);
                                    return (needs.length ? tray.hardwareIssue : undefined)
                                        ?? needs.map((missing) => unloadedDock(tray.label, tray.tool, hotends(missing.filament_position).nozzle)).find(Boolean) ?? [];
                                }) : [];
                                const reasons = [...byHand, ...blocked];
                                if (reasons.length)
                                    throw new PrinterRefusal("printer-not-ready", `${message}. ${reasons.join(" ")}`);
                                throw new Error(message);
                            }
                            finalAmsMapping = undefined;
                            finalAmsSlots = resolved.ams_slots;
                            if (hotends) {
                                matchedRack = new Map(resolved.matches.map(match => {
                                    const rgb = normalizeRgbColor(match.matched_color);
                                    if (!rgb)
                                        throw new Error(`The matched ${h3cTrayLabel(match.slot)} spool has no verified colour. Check the loaded spools and choose again.`);
                                    return [match.slot, { filamentId: match.tray_info_idx, rgb: rgb.toUpperCase() }];
                                }));
                            }
                            useAMS = finalAmsSlots.length > 0;
                        }
                        if (requiresProjectMapping &&
                            args?.use_ams !== false &&
                            !hasUserAmsMapping &&
                            !hasUserAmsSlots &&
                            args?.auto_match_ams !== true &&
                            (!finalAmsMapping || finalAmsMapping.length === 0) &&
                            (!finalAmsSlots || finalAmsSlots.length === 0)) {
                            const requirements = await analyze3MFAmsRequirements(threeMFPath, plateIndex);
                            if (requirements.usedFilamentPositions.length > 0) {
                                if (printModel === "h3c")
                                    throw new Error("H3C requires AMS-3H slots 28–36, or 247–255 for the external spool of a TPU285 hotend, in ams_slots or ams_mapping, or auto_match_ams: true.");
                                throw new Error(`H2 ${printModel.toUpperCase()} pre-sliced jobs with declared filaments require ams_slots, ams_mapping, or auto_match_ams: true. Plate uses project filament positions ${JSON.stringify(requirements.usedFilamentPositions)}; pass one physical tray per used filament, for example ams_slots: [0] for AMS 0 slot 0 or [1] for AMS 0 slot 1.`);
                            }
                        }
                        if (args?.use_ams === false) {
                            if (!hasUserAmsMapping)
                                finalAmsMapping = undefined;
                            if (!hasUserAmsSlots)
                                finalAmsSlots = undefined;
                            useAMS = false;
                        }
                        if ((!finalAmsMapping || finalAmsMapping.length === 0) && (!finalAmsSlots || finalAmsSlots.length === 0)) {
                            // Check only after the project, explicit tray selection and optional live match.
                            if (args?.use_ams === true) {
                                throw new Error("AMS printing requires a nonempty ams_mapping or ams_slots. Select a loaded spool or set auto_match_ams: true.");
                            }
                            useAMS = false;
                        }
                        const threeMfFilename = path.basename(threeMFPath);
                        const projectName = threeMfFilename.replace(/\.3mf$/i, '');
                        extra.signal.throwIfAborted();
                        result = await this.bambu.print3mf(host, bambuSerial, bambuToken, {
                            projectName,
                            filePath: threeMFPath,
                            bambuModel: printModel,
                            nozzleDiameters: printNozzles,
                            plateIndex,
                            useAMS: useAMS,
                            amsMapping: finalAmsMapping,
                            amsSlots: finalAmsSlots,
                            ...(matchedRack ? { matchedRack } : {}),
                            expectedSpools,
                            bedType: printBedType,
                            bedTypeSource: printBedTypeSource,
                            ...callerPrintOptions(args),
                            timelapse: printTimelapse,
                            signal: extra.signal,
                            onUploadProgress: reportUpload,
                            onNativeUpdate: reportNativeUpdate,
                        });
                        if (args?.compact === true)
                            result = compactPrintResult(result);
                        // Report what the printer did, not merely that a command was published.
                        break;
                    }
                    case "print_collar_charm": {
                        const resolvedTemplateSourcePath = resolveTemplatePathFromName(["3mf"]);
                        const resolvedSourcePath = String(resolvedTemplateSourcePath || args?.source_path || "");
                        if (!resolvedSourcePath) {
                            throw new Error("Missing required parameter: source_path or template_name");
                        }
                        if (!bambuSerial || !bambuToken) {
                            throw new Error("Bambu serial number and access token are required for print_collar_charm.");
                        }
                        const { slicerType, slicerPath, slicerProfile } = this.resolveSlicerConfigFromArgs(args, "print_collar_charm");
                        const printModel = await this.resolveBambuModel(args?.bambu_model);
                        assertDirectPrintSupported(printModel, bambuSerial);
                        const { bedType: printBedType, source: printBedTypeSource } = resolveBedTypeWithSource(args?.bed_type);
                        const printTimelapse = resolveTimelapse(args?.timelapse);
                        const printNozzle = String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER);
                        const activeSlicerProfile = await resolveTemplateFirstSlicerProfilePath(args, slicerProfile || undefined, resolvedTemplateSourcePath || explicitTemplatePath || undefined, TEMP_DIR);
                        const preparedThreeMFPath = await this.resolveCollarCharmPrepared3MF(resolvedSourcePath, resolvedTemplateSourcePath || explicitTemplatePath || undefined, slicerType, slicerPath, activeSlicerProfile || undefined, printModel, printNozzle, printBedType, host, bambuSerial, bambuToken, extra.signal);
                        const collarAnalysis = await analyzeCollarCharm3MF(preparedThreeMFPath, 0);
                        const inventory = await this.preflightCollarCharmPolicy(host, bambuSerial, bambuToken, printModel, printNozzle);
                        const projectName = path.basename(preparedThreeMFPath).replace(/\.3mf$/i, '');
                        extra.signal.throwIfAborted();
                        result = await this.bambu.print3mf(host, bambuSerial, bambuToken, {
                            projectName,
                            filePath: preparedThreeMFPath,
                            bambuModel: printModel,
                            nozzleDiameters: [Number(printNozzle)],
                            plateIndex: collarAnalysis.plateIndex,
                            useAMS: true,
                            amsSlots: collarAnalysis.amsSlots,
                            bedType: printBedType,
                            bedTypeSource: printBedTypeSource,
                            ...callerPrintOptions(args),
                            timelapse: printTimelapse,
                            signal: extra.signal,
                            onUploadProgress: reportUpload,
                        });
                        result = {
                            ...result,
                            source_path: resolvedSourcePath,
                            prepared_three_mf_path: preparedThreeMFPath,
                            tray_policy: {
                                inner: {
                                    color: COLLAR_CHARM_POLICY.colors.inner,
                                    absolute_tray: COLLAR_CHARM_POLICY.amsSlots.inner,
                                },
                                outer: {
                                    color: COLLAR_CHARM_POLICY.colors.outer,
                                    absolute_tray: COLLAR_CHARM_POLICY.amsSlots.outer,
                                },
                            },
                            collar_roles: collarAnalysis.roles,
                            inventory_slots_checked: inventory.trays
                                .filter((tray) => tray.slot === COLLAR_CHARM_POLICY.amsSlots.inner || tray.slot === COLLAR_CHARM_POLICY.amsSlots.outer)
                                .map((tray) => ({
                                slot: tray.slot,
                                loaded: tray.loaded,
                                tray_color: tray.tray_color,
                                tray_type: tray.tray_type,
                                tray_info_idx: tray.tray_info_idx,
                            })),
                        };
                        break;
                    }
                    case "merge_vertices":
                        if (!args?.stl_path)
                            throw new Error("Missing required parameter: stl_path");
                        result = await this.stlManipulator.mergeVertices(String(args.stl_path), args.tolerance !== undefined ? Number(args.tolerance) : undefined);
                        break;
                    case "center_model":
                        if (!args?.stl_path)
                            throw new Error("Missing required parameter: stl_path");
                        result = await this.stlManipulator.centerModel(String(args.stl_path));
                        break;
                    case "lay_flat": {
                        if (!args?.stl_path)
                            throw new Error("Missing required parameter: stl_path");
                        const layFlatResult = await this.stlManipulator.layFlatWithResult(String(args.stl_path));
                        await progressNotifications;
                        // The text stays the STL path clients read; structuredContent says whether it was laid flat.
                        return { content: [{ type: "text", text: layFlatResult.path }], structuredContent: layFlatResult };
                    }
                    case "blender_mcp_status":
                        result = await this.blender.status(args ?? {}, extra.signal);
                        break;
                    case "blender_mcp_call":
                        return await this.blender.call(args ?? {}, extra.signal);
                    case "blender_mcp_edit_model":
                        result = await this.blender.edit(args ?? {}, this.resolveExecutableSelectorArg(args?.bridge_command, "blender_mcp_edit_model", "bridge_command", true) ?? (!process.env.BLENDER_MCP_COMMAND?.trim() ? this.runtimeConfig.blenderBridgeCommand : undefined), extra.signal);
                        break;
                    case "counterpart_discover_printers": {
                        const requested = Number(args?.duration_ms);
                        const found = await discoverBambu(Number.isFinite(requested) ? requested : 4000);
                        // Only models bambu_model accepts: the X1 (serial 00W) has none, so it stays unset.
                        result = { contract: "counterpart/1", network: found.state, printers: found.printers.map(({ model, ...printer }) => ({ ...printer, ...(model && VALID_BAMBU_MODELS.includes(model) ? { model } : {}) })) };
                        break;
                    }
                    case "counterpart_setup_fields":
                        result = bambuSetupFields({ server: SERVER_INFO, models: VALID_BAMBU_MODELS, slicer: slicerSetupNow(), ...(typeof args?.serial === "string" ? { serial: args.serial } : {}) });
                        break;
                    case "counterpart_design_context": {
                        const model = this.displayModel(args, bambuSerial, configuredModel);
                        const rackSlicing = normalizeModel(model) === "h3c" && hasRackSlicing();
                        result = designContext(model, undefined, rackSlicing);
                        if (!args?.configured_only && host && bambuSerial && bambuToken && !statusOnlyPrinterName(bambuSerial, model)) {
                            const rawLimit = Number(process.env.DESIGN_CONTEXT_LIVE_MS?.trim() || 3000);
                            const liveLimitMs = Number.isFinite(rawLimit) && rawLimit >= 0 && rawLimit <= 60000 ? rawLimit : 3000;
                            let timer;
                            try {
                                const live = this.bambu.getSafetyStatus(host, bambuSerial, bambuToken);
                                live.catch(() => undefined);
                                const status = await Promise.race([
                                    live,
                                    new Promise((_, reject) => {
                                        timer = setTimeout(() => reject(new Error("The printer did not answer in time.")), liveLimitMs);
                                        timer.unref?.();
                                    }),
                                ]);
                                const seen = checkedSpoolModel(status, model);
                                const receivedAt = status.observation?.receivedAt;
                                if (!status.connected || status.observation?.source !== "mqtt" || !Number.isSafeInteger(receivedAt) ||
                                    receivedAt > Date.now() || Date.now() - receivedAt > 30000)
                                    break;
                                const profiles = filamentProfiles();
                                const { trays } = normalizePrinterFilamentInventory(status, profiles, seen, undefined, undefined, bambuSerial);
                                const ext = externalSpools(status, profiles, seen, undefined, bambuSerial);
                                if (seen === "h3c") {
                                    const rackNozzles = decodeToolRack(status.raw)?.nozzles ?? [];
                                    trays.push(...ext.filter(t => {
                                        if (t.slot === null || !isH3cExternal(t.slot))
                                            return false;
                                        const nozzle = rackNozzles.find(n => n.dockTray === t.slot);
                                        const tpu285 = /^HT\d\d/i.test(nozzle?.type ?? "");
                                        const rawTray = h3cExternalSpool(status.raw, t.slot);
                                        return !!rawTray && (tpu285 || !is285Spool(rawTray));
                                    }));
                                }
                                else {
                                    trays.push(...ext);
                                }
                                result = designContext(seen, { raw: status.raw, receivedAt, trays }, rackSlicing);
                            }
                            catch { /* Offline or slow design read keeps the configured limits and unknown inventory. */ }
                            finally {
                                clearTimeout(timer);
                            }
                        }
                        break;
                    }
                    case "counterpart_filament_presets": {
                        let match;
                        try {
                            match = parseFilamentPresetMatch(args?.match);
                        }
                        catch (error) {
                            throw new McpError(ErrorCode.InvalidParams, error.message);
                        }
                        const { slicerType, slicerPath } = this.resolveSlicerConfigFromArgs(undefined, "counterpart_filament_presets");
                        const remote = slicerType === "orca-slicer-api";
                        const profileSlicerType = remote ? "orcaslicer" : slicerType;
                        const selectedRoot = detectProfilesRoot(remote ? undefined : slicerPath, profileSlicerType);
                        const profilesRoot = !remote && profileSlicerType === "orcaslicer"
                            ? await materializeOrcaProfilesRoot(selectedRoot, TEMP_DIR)
                            : selectedRoot;
                        const presetModel = optionalBambuModelHint(args?.bambu_model, bambuSerial, configuredModel);
                        result = discoverFilamentPresets({
                            profilesRoot,
                            slicerType: profileSlicerType,
                            model: presetModel,
                            nozzleDiameter: typeof args?.nozzle_diameter === "string" ? args.nozzle_diameter : DEFAULT_NOZZLE_DIAMETER,
                            ...(typeof args?.material === "string" ? { material: args.material } : {}),
                            ...(typeof args?.query === "string" ? { query: args.query } : {}),
                            ...(match ? { match } : {}),
                        });
                        break;
                    }
                    case "counterpart_propose_filaments": {
                        if (args?.single !== undefined)
                            readSingleSpoolRequest(args);
                        const slicedProject = readSlicedProject(args);
                        const normalizedModel = optionalBambuModelHint(args?.bambu_model, bambuSerial, configuredModel);
                        const profiles = filamentProfiles();
                        // A plate's colour choices need the same fresh source as a single spool.
                        // Never resolve a choice against the cached display report.
                        const perTool = args?.per_filament_nozzles === true &&
                            !args.sliced && hasRackSlicing();
                        const inventory = await this.getResolvedPrinterFilamentInventory(host, bambuSerial, bambuToken, normalizedModel, String(args?.nozzle_diameter || DEFAULT_NOZZLE_DIAMETER), true, profiles, args?.nozzle_volume_type, perTool);
                        const incomplete = [];
                        const printerModel = inventory.observedModel ?? normalizedModel;
                        const feedOf = (slot) => slot >= 254 || (printerModel === "h3c" && isH3cExternal(slot)) ? "external" : "ams";
                        const trays = inventory.trays.flatMap(tray => {
                            const colour = normalizeFilamentColour(tray.tray_color);
                            const opacity = filamentOpacity(tray.tray_color, tray.spool_name ?? tray.tray_sub_brands ?? tray.tray_type);
                            if (tray.slot === null || !tray.label)
                                return [];
                            const slot = tray.slot;
                            if (!tray.loaded || !colour || !tray.tray_type) {
                                // Without a sensor mask an occupied AMS tray may have a material but still lack its filament ID.
                                const identified = slot < 254 && tray.state !== 0 && Boolean(tray.tray_type);
                                if (!(tray.present ?? (tray.loaded || identified)))
                                    return [];
                                const name = tray.spool_name || tray.tray_sub_brands;
                                // An unset slot reports a fully transparent placeholder (set_ams_slot's own clear sends FFFFFF00), not a paint.
                                const placeholder = !tray.tray_type && /^#?[0-9a-f]{6}00$/i.test(tray.tray_color ?? "");
                                incomplete.push({ slot, label: tray.label, feed: feedOf(slot), ...(name ? { name } : {}),
                                    ...(colour && !placeholder ? { colour, ...(opacity !== "opaque" ? { opacity } : {}) } : {}), ...(tray.tray_type ? { material: tray.tray_type } : {}),
                                    ...(tray.tray_info_idx ? { filamentId: tray.tray_info_idx } : {}), ...(tray.hardwareIssue ? { nozzleIssue: tray.hardwareIssue } : {}) });
                                return [];
                            }
                            const nozzleIssue = tray.hardwareIssue ?? (args?.sliced === true ? undefined : tray.nozzleIssue);
                            return [{ slot, label: tray.label, name: tray.spool_name ?? tray.tray_type, colour,
                                    ...(opacity !== "opaque" ? { opacity } : {}),
                                    material: tray.tray_type, filamentId: tray.tray_info_idx ?? "", feed: feedOf(slot),
                                    ...(tray.nameSource ? { nameSource: tray.nameSource } : {}), ...(tray.profileSource ? { profileSource: tray.profileSource } : {}),
                                    sliceable: !nozzleIssue && Boolean(tray.resolved_profile_path), ...(nozzleIssue ? { nozzleIssue } : {}),
                                    ...(tray.nozzle ? { nozzle: tray.nozzle } : {}), ...(tray.manualFeedNote ? { manualFeedNote: tray.manualFeedNote } : {}),
                                    ...(tray.resolved_profile_path ? { profile: tray.resolved_profile_path } : {}) }];
                        });
                        const slicedPlate = slicedProject && await inspectSlicedPlate(slicedProject, printerModel ?? "", new Map(inventory.trays.flatMap(tray => tray.tool && tray.slot !== null ? [[tray.slot, tray.tool]] : [])));
                        result = proposeFilaments({ trays, incomplete, ...(slicedPlate ? { slicedPlate } : {}), single: args?.single, printerModel, currentSlot: inventory.current_slot ?? (inventory.current_source === "external" ? 254 : undefined), filaments: Array.isArray(args?.filaments) ? args.filaments : [],
                            ...(Array.isArray(args?.painted) ? { painted: args.painted } : {}), ...(Array.isArray(args?.chosen) ? { chosen: args.chosen } : {}),
                            ...(Array.isArray(args?.library_labels) ? { libraryLabels: args.library_labels } : {}),
                            sliced: args?.sliced === true, names: profiles.names });
                        break;
                    }
                    case "counterpart_self_check":
                        result = await selfCheck(SERVER_INFO);
                        break;
                    case "counterpart_diagnostics":
                        result = await this.diagnostics(args ?? {});
                        break;
                    case "counterpart_printer_info":
                        result = bambuPrinterInfo({ server: SERVER_INFO, host, serial: bambuSerial, model: this.displayModel(args, bambuSerial, configuredModel), slicerType: normalizeSlicerType(DEFAULT_SLICER_TYPE) });
                        break;
                    case "counterpart_print_route": {
                        let savedTo = null;
                        // FULU's bridge is set up, so the routes through it can be used.
                        const bridgeConfigured = Boolean(this.bambuNetwork.resolveBridgeCommand());
                        if (args?.setup !== undefined && typeof args.setup !== "boolean") {
                            throw new Error("setup must be a boolean.");
                        }
                        if (args?.setup === true) {
                            if (args.route !== "open_bamboo_networking") {
                                throw new Error('setup: true is only supported with route "open_bamboo_networking".');
                            }
                            await setupOpenBambooNetworking();
                        }
                        const obnAvailability = openBambooNetworkingRouteAvailability();
                        const routeModel = this.displayModel(args, bambuSerial, configuredModel);
                        const normalizedRouteModel = normalizeModel(routeModel);
                        // The printer's own local route (X2D native by default, or a configured native/Bambu Connect mode),
                        // resolved from the start-up configuration so it survives choosing another route.
                        // H3C uses bambu_network, open_bamboo_networking, or direct lan_mqtt_ftps, never connection_mode=bambu_native/bambu_connect.
                        const ownLocal = normalizedRouteModel === "h3c"
                            ? null
                            : ownLocalOf({ mode: CONFIGURED_CONNECTION.mode || (normalizedRouteModel === "x2d" ? "bambu_native" : ""), type: "lan" });
                        if (args?.route !== undefined) {
                            if (!PRINT_ROUTES.includes(args.route))
                                throw new Error('route must be "lan", "cloud", "developer" or "open_bamboo_networking".');
                            const next = connectionForRoute(args.route, resolveConnection({}, routeModel), bridgeConfigured, ownLocal, obnAvailability);
                            // dotenv loaded .env from the working directory at start; a client's own env block has no file to update.
                            const file = path.resolve(process.cwd(), ".env");
                            if (fs.existsSync(file)) {
                                writeEnvValues(file, {
                                    ...(next.mode ? { BAMBU_DEFAULT_CONNECTION_MODE: next.mode } : {}),
                                    ...(next.type ? { BAMBU_DEFAULT_CONNECTION_TYPE: next.type } : {}),
                                });
                                savedTo = file;
                            }
                            DEFAULT_BAMBU_CONNECTION_MODE = next.mode;
                            DEFAULT_BAMBU_CONNECTION_TYPE = next.type;
                        }
                        const connection = resolveConnection({}, routeModel);
                        const options = routeOptions(connection, bridgeConfigured, ownLocal, obnAvailability);
                        result = { route: routeOf(connection), mode: connection.mode, type: connection.type,
                            choices: options.filter(option => option.available).map(option => option.id), options, savedTo };
                        break;
                    }
                    case "counterpart_print_assess":
                        return flightRecordResult(this.bambu.flightRecords.submitVisual(flightKey(host, bambuSerial), visualSubmission(args)));
                    case "counterpart_print_record":
                        return flightRecordResult(this.bambu.flightRecords.read(flightKey(host, bambuSerial), flightReadOptions(args)), args?.frame_format === "images");
                    case "counterpart_print_progress": {
                        const report = await this.bambu.readProgressReport(host, bambuSerial, bambuToken);
                        const progressModel = this.displayModel(args, bambuSerial, configuredModel);
                        const isStatusOnly = Boolean(statusOnlyPrinterName(bambuSerial, configuredModel ?? (typeof report?.raw?.model === "string" ? report.raw.model : undefined)));
                        const progressConnection = isStatusOnly ? undefined : resolveConnection({}, progressModel);
                        if (report)
                            void this.bambu.flightRecords.sample(flightKey(host, bambuSerial), after => this.bambu.cameraSnapshot(host, bambuSerial, bambuToken, { bambuModel: progressModel, timeoutMs: 8000, capturedAfter: after })).catch(() => undefined);
                        result = report
                            ? bambuProgress(report.raw, {
                                names: loadColourNames(filamentProfileDirectory()),
                                receivedAt: report.receivedAt,
                                serial: bambuSerial,
                                model: progressModel,
                                connectionMode: progressConnection?.mode,
                                ...(progressConnection?.mode === "open_bamboo_networking"
                                    ? { obnSlicerCredentials: hasOpenBambooNetworkingSlicerCredentials() }
                                    : {}),
                            })
                            : offlineProgress(Date.now());
                        const physical = this.bambu.flightRecords.physicalForReport(flightKey(host, bambuSerial), report?.raw);
                        result = { ...result, physical, problems: [...physicalProblems(physical, result.state === "finished"), ...result.problems] };
                        break;
                    }
                    case "counterpart_make_3mf":
                        result = await makeCounterpart3mf(args ?? {}, this.displayModel(args, bambuSerial, configuredModel));
                        break;
                    case "counterpart_part_meshes":
                        result = await partMeshes(args ?? {});
                        break;
                    case "design_guidance": {
                        const guidanceCtx = await this.resolveDesignGuidanceContext(args ?? {}, extra.signal);
                        result = designGuidance(args ?? {}, guidanceCtx);
                        break;
                    }
                    case "cad_materials":
                        result = await cadMaterials(args ?? {}, this.server);
                        break;
                    case "cad_read_source":
                        result = await readPassSource(args ?? {});
                        break;
                    case "cad_examples":
                        result = cadExamplesTool(args ?? {});
                        break;
                    case "cad_status":
                        if (args && Object.keys(args).length)
                            throw new Error("cad_status takes no arguments.");
                        result = await this.cad.ensureReady(extra.signal);
                        break;
                    case "cad_setup":
                    case "cad_run":
                    case "cad_check_fit":
                    case "cad_view": {
                        let sequence = 0;
                        let currentStage = "preparing";
                        let stageStarted = Date.now();
                        const sendCadProgress = (stage, message) => {
                            if (progressToken === undefined)
                                return;
                            progressNotifications = progressNotifications.then(() => extra.sendNotification({
                                method: "notifications/progress",
                                params: {
                                    progressToken,
                                    progress: ++sequence,
                                    message: `${name}: ${message}`,
                                    _meta: { "counterpart/stage": stage },
                                },
                            })).catch(() => { });
                        };
                        const onProgress = progressToken === undefined ? undefined : (event) => {
                            if (event.stage !== currentStage) {
                                currentStage = event.stage;
                                stageStarted = Date.now();
                            }
                            sendCadProgress(event.stage, event.message);
                        };
                        const heartbeat = progressToken === undefined ? undefined : setInterval(() => {
                            sendCadProgress(currentStage, `${currentStage} (${Math.round((Date.now() - stageStarted) / 1000)} s)`);
                        }, 5000);
                        try {
                            result = name === "cad_setup" ? await this.cad.setup(args ?? {}, extra.signal, onProgress)
                                : name === "cad_run" ? await this.cad.run(args ?? {}, extra.signal, onProgress)
                                    : name === "cad_view" ? await this.cad.view(args ?? {}, extra.signal, onProgress)
                                        : await this.cad.checkFit(args ?? {}, extra.signal, onProgress);
                        }
                        finally {
                            if (heartbeat)
                                clearInterval(heartbeat);
                        }
                        await progressNotifications;
                        if (name === "cad_view") {
                            const { receipt, jpeg } = result;
                            return { content: [{ type: "text", text: JSON.stringify(receipt, null, 2) }, { type: "image", data: jpeg, mimeType: "image/jpeg" }], structuredContent: receipt };
                        }
                        break;
                    }
                    case "blender_mcp_setup":
                        if (args?.update !== undefined && typeof args.update !== "boolean")
                            throw new Error("update must be a boolean.");
                        result = args?.update === true ? await this.blenderSetup.update(extra.signal) : await this.blenderSetup.check();
                        break;
                    case "fusion_mcp_setup":
                        if (args?.install !== undefined && typeof args.install !== "boolean")
                            throw new Error("install must be a boolean.");
                        result = args?.install === true ? await this.fusionSetup.install(extra.signal) : await this.fusionSetup.check();
                        break;
                    case "fusion_mcp_status":
                        result = await this.fusion.status(args ?? {}, extra.signal);
                        break;
                    case "fusion_mcp_call": {
                        // Preserve polymorphic text/images/errors. An invented empty structured result
                        // masks useful text in clients that prefer structuredContent.
                        return await this.fusion.call(args ?? {}, extra.signal);
                    }
                    case "fusion_mcp_new_design":
                        result = await this.fusion.newDesign(args ?? {}, extra.signal);
                        break;
                    case "fusion_mcp_export":
                        result = await this.fusion.export(args ?? {}, extra.signal);
                        break;
                    default:
                        throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
                }
                await progressNotifications;
                // A stream image belongs in structuredContent once. Repeating its base64 in text
                // doubles the wire budget; text-only clients still receive useful frame metadata.
                const textResult = name === "camera_frame" && result && typeof result === "object"
                    ? Object.fromEntries(Object.entries(result).filter(([key]) => key !== "base64")) : result;
                const text = typeof textResult === "string" ? textResult : JSON.stringify(textResult, null, 2);
                // A declared outputSchema obliges structuredContent whatever MCP_HTTP_JSON_RESPONSE says.
                if ((this.runtimeConfig.enableJsonResponse || OUTPUT_SCHEMA_TOOLS.has(name)) && typeof result === "object") {
                    return {
                        content: [{ type: "text", text }],
                        structuredContent: result,
                    };
                }
                return { content: [{ type: "text", text }] };
            }
            catch (error) {
                recordToolError(name, error);
                if (error instanceof SliceReviewError)
                    return error.toolError(name);
                if (name.startsWith("cad_")) {
                    const failure = await this.cad.failure(error, name);
                    return { isError: true, content: [{ type: "text", text: failure.message }], structuredContent: failure };
                }
                const message = error instanceof Error ? error.message : String(error);
                // Refusals and printer rejections repeat unchanged; say what to fix instead of "try again".
                const refused = error instanceof FilamentSlotsError || /nothing was (?:sent|uploaded)|no command was sent|does not match the job|is ambiguous|is missing or ambiguous|rejected the print command|are refused|is refused|refused because|refused until|refused before/i.test(message);
                const structured = {
                    status: "error",
                    retryable: false,
                    suggestion: refused
                        ? `Retrying unchanged repeats this refusal. Fix the reported cause (file, arguments, printer settings, or printer state) first. Error: ${message}`
                        : `Check parameters and try again. Error: ${message}`,
                    message,
                    tool: name,
                    ...(error instanceof PrinterRefusal ? { code: error.code } : {}), ...(["print_3mf", "upload_gcode"].includes(name) ? { printOutcome: printOutcome(error) } : {}),
                    // The slicer's own result.json; the message starts with its error_string and warnings.
                    // A slicer failure always carries slicer_report: the plain sentence a person sees, the slicer's words for the log.
                    // The report always says failed (a result.json that says success can still leave no output file).
                    ...(error instanceof SlicerRunError ? {
                        ...(error.slicerResult ? { slicer_result: error.slicerResult } : {}),
                        slicer_report: { ...refusalReport(error.words), message: error.plain ?? error.words.slice(0, 2000) },
                    } : {}),
                    // A design in more colours than filaments to slice it with: the counts and the plain answer a client shows.
                    ...(error instanceof FilamentSlotsError ? {
                        filament_slots: { colours: error.colours, slots: error.slots },
                        ...(error.changes !== undefined ? { filament_changes: error.changes } : {}),
                        ...(error.feed ? { filament_feed: error.feed } : {}),
                        ...(error.slicerResult ? { slicer_result: error.slicerResult } : {}),
                        ...(error.feed ? { suggestion: "Make it in one colour, or print each colour as its own part. If the person will change filament by hand, slice again with manual_filament_changes: true." } : {}),
                        slicer_report: { failed: true, message: error.plain, slicer_message: error.detail },
                    } : {}),
                };
                // MCP clients validate structuredContent against a declared outputSchema even on
                // errors (SDK 1.32 Client.callTool), so those tools return the error as text only.
                return {
                    // A slicer's refusal leads with its plain sentence, then the slicer's own words.
                    content: [{ type: "text", text: error instanceof SlicerRunError && error.plain ? message : `Error: ${message}` }],
                    ...(OUTPUT_SCHEMA_TOOLS.has(name) ? {} : { structuredContent: structured }),
                    isError: true,
                };
            }
        })));
    }
    /** counterpart_diagnostics: this server's own redacted bundle (src/counterpart/diagnostics.ts). Sends nothing to a printer. */
    async diagnostics(args) {
        const unknown = Object.keys(args).filter(key => key !== "printer" && key !== "max_bytes");
        if (unknown.length)
            throw new Error(`counterpart_diagnostics takes only printer and max_bytes, not ${unknown.join(", ")}.`);
        if (args.printer !== undefined && typeof args.printer !== "string")
            throw new Error("printer must be a string.");
        const maxBytes = diagnosticsBudget(args.max_bytes);
        const wanted = args.printer?.trim().toLowerCase();
        const notes = [];
        // This server's own sentences, built only from setting names it reads: their secret words name settings.
        const fixedNotes = [];
        const model = DEFAULT_BAMBU_MODEL || undefined;
        let connection;
        try {
            connection = resolveConnection(undefined, model);
        }
        catch (error) {
            connection = { error: error instanceof Error ? error.message : String(error) };
        }
        const configured = DEFAULT_BAMBU_SERIAL || process.env.BAMBU_PRINTER_HOST || process.env.PRINTER_HOST;
        const printers = configured ? [{
                id: DEFAULT_BAMBU_SERIAL || DEFAULT_HOST,
                kind: "bambu",
                host: DEFAULT_HOST,
                ...(DEFAULT_BAMBU_SERIAL ? { serial: DEFAULT_BAMBU_SERIAL } : {}),
                ...(model ? { model } : {}),
                connection,
                accessCodeSet: Boolean(DEFAULT_BAMBU_TOKEN),
                // Firmware comes only from the printer; this tool asks it nothing.
                firmware: "unknown",
            }] : [];
        if (!configured)
            notes.push("No printer is configured (BAMBU_SERIAL and BAMBU_PRINTER_HOST are unset).");
        // A look-alike name this server never reads leaves accessCodeSet false; name it so the bundle says why.
        const ignored = UNREAD_ACCESS_CODE_NAMES.filter(key => process.env[key]);
        if (ignored.length)
            fixedNotes.push(`${ignored.join(" and ")} ${ignored.length > 1 ? "are" : "is"} set, but this server reads the access code only from BAMBU_TOKEN or BAMBU_PRINTER_ACCESS_TOKEN (in the environment or its .env).`);
        const selected = wanted ? printers.filter(p => [p.id, p.host, p.serial].some(v => v?.toLowerCase() === wanted)) : printers;
        if (wanted && !selected.length)
            notes.push(`No configured printer is ${args.printer}; printers.json lists none.`);
        if (printers.length)
            notes.push("Printer firmware is not included: only the printer reports it, and this tool sends it nothing.");
        let slicer;
        try {
            const { fields: _fields, ...setup } = slicerSetupNow();
            const version = appVersion(setup.path);
            slicer = { ...setup, ...(version ? { version } : {}) };
            if (setup.type === "orca-slicer-api") {
                if (!setup.found)
                    notes.push("The remote OrcaSlicer API slicer has no SLICER_API_URL.");
            }
            else if (!setup.found)
                notes.push(`The ${setup.type} slicer is not installed where this server looks (${setup.path ?? "no path"}).`);
            else if (!version && setup.path)
                notes.push("Slicer version is unknown: its install doesn't name it, and this tool doesn't run the slicer.");
        }
        catch (error) {
            slicer = { error: error instanceof Error ? error.message : String(error) };
        }
        let cad;
        try {
            cad = await this.cad.status();
        }
        catch (error) {
            cad = { error: error instanceof Error ? error.message : String(error) };
        }
        const settings = settingsSnapshot(/^(?:BAMBU|PRINTER|SLICER|ORCA|CAD|BLENDER|FUSION|BED_TYPE|NOZZLE|MCP|PJARCZAK|FULU|TEMP_DIR)/);
        const sources = [
            { name: "server.json", text: jsonText({ package: SERVER_INFO.name, version: SERVER_INFO.version, node: process.version, platform: process.platform, arch: process.arch, uptimeSec: Math.round(process.uptime()) }) },
            { name: "printers.json", text: jsonText({ printers: selected }) },
            { name: "settings.json", text: jsonText(settings) },
            { name: "slicer.json", text: jsonText(slicer) },
            { name: "cad.json", text: jsonText(cad) },
            { name: "tool-errors.log", text: toolErrorsText() || "No tool has failed since this server started.\n" },
            { name: "server-stderr.log", text: serverLogText() || "Nothing written to stderr since this server started.\n" },
        ];
        // The Bambu network plug-in and native helper logs are written by other programs, in forms this server does not
        // control, and can carry secrets it never held (a cloud token, another printer's code): they stay out.
        fixedNotes.push("The Bambu network plug-in (fulu) and native helper logs are not included: other programs write them, and they can hold private data this server cannot recognise.");
        return buildDiagnostics({ package: SERVER_INFO.name, version: SERVER_INFO.version, sources, notes, fixedNotes, maxBytes, secrets: DEFAULT_BAMBU_TOKEN ? [DEFAULT_BAMBU_TOKEN] : [] });
    }
    async startStdio() {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        process.stdin.once("end", () => { void this.shutdown(); });
        console.error("Bambu Printer MCP server running on stdio");
    }
    async shutdown(exitCode = 0) {
        if (this.shuttingDown)
            return;
        this.shuttingDown = true;
        try {
            // Close camera sockets/processes first, waking any waiting frame requests.
            this.bambu.cameraStreams.stopAll();
            // Closing the MCP transport aborts its active requests before exit cleanup.
            await this.server.close();
            await this.fusion.close();
            // The FULU host's container (BAMBU_NETWORK_BRIDGE_IMAGE) is removed with the server, not left running.
            await this.bambuNetwork.stop();
            this.httpRuntime?.httpServer.close();
        }
        catch (error) {
            console.error("[MCP Shutdown]", error);
        }
        finally {
            process.exit(exitCode);
        }
    }
    async startHttp() {
        const { httpHost, httpPort, httpPath, statefulSession, enableJsonResponse, allowedOrigins } = this.runtimeConfig;
        const { StreamableHTTPServerTransport } = await import("@modelcontextprotocol/sdk/server/streamableHttp.js");
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: statefulSession ? () => randomUUID() : undefined,
            enableJsonResponse,
        });
        await this.server.connect(transport);
        const httpServer = createHttpServer(async (req, res) => {
            const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
            if (url.pathname !== httpPath) {
                res.writeHead(404);
                res.end("Not found");
                return;
            }
            if (allowedOrigins.size > 0) {
                const origin = req.headers.origin ?? "";
                if (origin && !allowedOrigins.has(origin)) {
                    res.writeHead(403);
                    res.end("Forbidden");
                    return;
                }
            }
            await transport.handleRequest(req, res);
        });
        httpServer.listen(httpPort, httpHost, () => {
            console.error(`Bambu Printer MCP server running on http://${httpHost}:${httpPort}${httpPath}`);
        });
        this.httpRuntime = { transport, httpServer };
    }
    async run() {
        if (this.runtimeConfig.transport === "streamable-http") {
            await this.startHttp();
        }
        else {
            await this.startStdio();
        }
    }
}
BambuPrinterMCPServer.MAX_ELICITED_GUIDANCE_CACHE = 64;
const server = new BambuPrinterMCPServer();
process.once("SIGINT", () => { void server.shutdown(130); });
process.once("SIGTERM", () => { void server.shutdown(143); });
server.run().catch(console.error);
