import { DESIGN_PROMPTS_SCHEMA, type designPrompts } from "../design-guidance.js";
import {PHYSICAL_EVIDENCE_SCHEMA,type PhysicalEvidence} from "./physical-evidence.js";
/**
 * The Counterpart tool contract (counterpart/1): output schemas shared by the
 * tool list and the tests. mcp-3D-printer-server declares the same results.
 * Extra properties stay allowed so either server can add fields without
 * breaking clients that validate against an older schema.
 */
export const COUNTERPART_CONTRACT = "counterpart/1";

export const PRINTER_KINDS = ["bambu", "octoprint", "klipper", "prusa", "duet", "repetier", "creality"] as const;
export const PRINT_STATES = ["idle", "preparing", "printing", "paused", "finished", "failed", "cancelled", "offline", "busy"] as const;
export const PROBLEM_SEVERITIES = ["fatal", "error", "warning", "info"] as const;

export type PrintState = typeof PRINT_STATES[number];
export type ProblemSeverity = typeof PROBLEM_SEVERITIES[number];
export type Problem = { code: string; severity: ProblemSeverity; message: string; url?: string };
export type PrintAdvisory = { code: string; message: string };
export type Temperature = { actual: number; target: number };
export type PrintProgress = {
  physical?: PhysicalEvidence;
  contract: typeof COUNTERPART_CONTRACT;
  observedAt: string;
  state: PrintState;
  job?: { name: string; id?: string; progress?: number; elapsedSec?: number; remainingSec?: number; layer?: number; totalLayers?: number; stage?: string };
  temps?: { nozzle?: Temperature; bed?: Temperature; chamber?: number };
  activeFilament?: import("./active-filament.js").ActiveFilament;
  problems: Problem[];
  printAdvisory?: PrintAdvisory;
};
export type PrinterInfo = {
  contract: typeof COUNTERPART_CONTRACT;
  server: { name: string; version: string };
  designPrompts: ReturnType<typeof designPrompts>;
  /** displayName: the model with its maker ("Bambu Lab P1S"), shown as given; absent when the model is unknown. */
  printer: { kind: typeof PRINTER_KINDS[number]; model?: string; displayName?: string; serial?: string; host: string; name?: string };
  capabilities: {
    cad?: {contract: string; status: string; setup: string; run: string; checkFit: string; prompt: string};
    progress: boolean; layers: boolean;
    camera: "bambu-tcp" | "rtsp" | "http-snapshot" | "none";
    cameraStream?: boolean;
    /** counterpart_diagnostics is here: this server hands over its own redacted diagnostics bundle. */
    diagnostics?: boolean;
    filaments: "ams" | "single" | "none";
    pause: boolean; resume: boolean; cancel: boolean; print3mf: boolean; gcode: boolean;
    /** What slice_stl can apply with this server's slicer (the same field in mcp-3D-printer-server). */
    slicing?: { supports: boolean; copies: boolean; orient: boolean };
    /** counterpart_part_meshes is here: one STL per printable part of any 3MF, with its filament's colour (#691, #845). */
    partMeshes?: boolean;
    /** Independent STL projects can be placed together with counterpart_make_3mf. */
    plateLayout?: boolean;
    plateFilamentLimit?: number;
    /** counterpart_filament_presets lists installed slicer presets and slice_stl compiles custom_filaments. */
    filamentPresets?: boolean;
    customFilaments?: boolean;
  };
};

const temperature = {
  type: "object",
  properties: { actual: { type: "number" }, target: { type: "number" } },
  required: ["actual", "target"],
};

export const PRINTER_INFO_OUTPUT_SCHEMA = {
  type: "object" as const,
  properties: {
    contract: { type: "string", const: COUNTERPART_CONTRACT },
    designPrompts: DESIGN_PROMPTS_SCHEMA,
    server: {
      type: "object",
      properties: { name: { type: "string" }, version: { type: "string" } },
      required: ["name", "version"],
    },
    printer: {
      type: "object",
      properties: {
        kind: { type: "string", enum: [...PRINTER_KINDS] },
        model: { type: "string" },
        displayName: { type: "string" },
        serial: { type: "string" },
        host: { type: "string" },
        name: { type: "string" },
      },
      required: ["kind", "host"],
    },
    capabilities: {
      type: "object",
      properties: {
        cad: {type: "object", properties: {contract: {type: "string", const: "cad/1"}, status: {type: "string"}, setup: {type: "string"}, run: {type: "string"}, checkFit: {type: "string"}, prompt: {type: "string"}}, required: ["contract", "status", "setup", "run", "checkFit", "prompt"]},
        progress: { type: "boolean" },
        layers: { type: "boolean" },
        camera: { type: "string", enum: ["bambu-tcp", "rtsp", "http-snapshot", "none"] },
        cameraStream: { type: "boolean" },
        diagnostics: { type: "boolean", description: "counterpart_diagnostics is available." },
        partMeshes: { type: "boolean", description: "counterpart_part_meshes is available." },
        plateFilamentLimit: {type:"integer", minimum:1, description:"Maximum separate spool groups on an independent plate."},
        plateLayout: { type: "boolean", description: "counterpart_make_3mf accepts layout plate for separate projects." },
        filamentPresets: { type: "boolean", description: "counterpart_filament_presets reads installed slicer presets and their editable parameters." },
        customFilaments: { type: "boolean", description: "slice_stl accepts custom_filaments to compile editable filament profiles for the slicer." },
        filaments: { type: "string", enum: ["ams", "single", "none"] },
        pause: { type: "boolean" },
        resume: { type: "boolean" },
        cancel: { type: "boolean" },
        print3mf: { type: "boolean" },
        gcode: { type: "boolean" },
        slicing: {
          type: "object",
          required: ["supports", "copies", "orient"],
          properties: { supports: { type: "boolean" }, copies: { type: "boolean" }, orient: { type: "boolean" } },
        },
      },
      required: ["progress", "layers", "camera", "filaments", "pause", "resume", "cancel", "print3mf", "gcode"],
    },
  },
  required: ["contract", "server", "printer", "capabilities"],
};

export const PRINT_PROGRESS_OUTPUT_SCHEMA = {
  type: "object" as const,
  properties: {
    physical: PHYSICAL_EVIDENCE_SCHEMA,
    contract: { type: "string", const: COUNTERPART_CONTRACT },
    observedAt: { type: "string", description: "When the printer reported this (MQTT report time), ISO 8601." },
    state: { type: "string", enum: [...PRINT_STATES] },
    job: {
      type: "object",
      properties: {
        name: { type: "string" },
        id: { type: "string" },
        progress: { type: "number", minimum: 0, maximum: 100 },
        elapsedSec: { type: "number", minimum: 0 },
        remainingSec: { type: "number", minimum: 0 },
        layer: { type: "integer", minimum: 0 },
        totalLayers: { type: "integer", minimum: 0 },
        stage: { type: "string" },
      },
      required: ["name"],
    },
    temps: {
      type: "object",
      properties: { nozzle: temperature, bed: temperature, chamber: { type: "number" } },
    },
    activeFilament: {
      type: "object",
      properties: {
        slot: { type: "string" }, label: { type: "string", maxLength: 64 }, material: { type: "string" },
        name: { type: "string", maxLength: 128 }, nameSource: { type: "string", enum: ["rfid", "manual"] },
        color: { type: "string", pattern: "^#[0-9A-Fa-f]{6}$" },
      },
    },
    problems: {
      type: "array",
      items: {
        type: "object",
        properties: {
          code: { type: "string" },
          severity: { type: "string", enum: [...PROBLEM_SEVERITIES] },
          message: { type: "string" },
          url: { type: "string" },
        },
        required: ["code", "severity", "message"],
      },
    },
    printAdvisory: {
      type: "object",
      description: "Pre-print route or configuration warning derived from live printer status, kept separate from active print problems.",
      properties: {
        code: { type: "string" },
        message: { type: "string" },
      },
      required: ["code", "message"],
    },
  },
  required: ["contract", "observedAt", "state", "problems"],
};

export const MAKE_3MF_OUTPUT_SCHEMA = {
  type: "object" as const,
  properties: {
    contract: { type: "string", const: COUNTERPART_CONTRACT },
    path: { type: "string", description: "Absolute path of the written 3MF." },
    objects: { type: "integer", minimum: 1, description: "Build objects in the 3MF. A shared plate contains one per project." },
    filaments: { type: "integer", minimum: 1, description: "Highest filament number any part uses; pass that many load_filaments to slice_stl." },
    parts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          stl_path: { type: "string" },
          filament: { type: "integer", minimum: 1 },
          triangles: { type: "integer", minimum: 1 },
          color: { type: "string", pattern: "^#[0-9A-F]{6}$" },
        },
        required: ["name", "stl_path", "filament", "triangles"],
      },
    },
  },
  required: ["contract", "path", "objects", "filaments", "parts"],
};
