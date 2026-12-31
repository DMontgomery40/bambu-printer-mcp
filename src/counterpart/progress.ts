/**
 * counterpart_print_progress for Bambu printers: maps one merged MQTT report
 * to the counterpart/1 result (PRD §8.4, Bambu row). Pure, so tests and the
 * tool share it. Display data only: never a safety decision.
 */
import path from "node:path";
import { activeSpool } from "./active-filament.js";
import type { ColourNames } from "./spool-identity.js";
import { BAMBU_STAGES } from "../printers/bambu-stages.js";
import { activeNozzleTemperature } from "../printers/extruders.js";
import { HMS_MESSAGES, HMS_MESSAGES_SOURCE, PRINT_ERROR_MESSAGES, type HmsText } from "../safety/hms-messages.js";
import { studioDownloadedText } from "../studio-hms-text.js";
import { normalizeModel } from "../safety/limits.js";
import { finiteNumber, hmsCode, isHiddenNotice, mqttSignatureRequired } from "../safety/printer-state.js";
import { COUNTERPART_CONTRACT, type PrintAdvisory, type PrintProgress, type PrintState, type Problem, type ProblemSeverity, type Temperature } from "./schemas.js";

/** print_error / fail_reason 0300400C: "The task was canceled." in every bundled Bambu Studio table. */
export const TASK_CANCELLED = 0x0300400c;
/** Models whose chamber_temper is a real sensor; P1/A1 report a constant. H2-class models use the CTC value. */
const CHAMBER_SENSOR_MODELS = new Set(["x1", "x1c", "x1e"]);
/** Bambu Studio DevHMS.h HMSMessageLevel: 1 fatal, 2 serious, 3 common, 4 info. */
const HMS_SEVERITIES: Record<number, ProblemSeverity> = { 1: "fatal", 2: "error", 3: "warning", 4: "info" };

const STATES: Record<string, PrintState> = {
  IDLE: "idle", PREPARE: "preparing", SLICING: "preparing", RUNNING: "printing",
  PAUSE: "paused", FINISH: "finished", FAILED: "failed",
};

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** Bambu reports a user cancel as FAILED with 0300400C in print_error, or (X2D) in fail_reason. */
export function isCancelledReport(raw: Record<string, any>): boolean {
  return raw.gcode_state === "FAILED" &&
    (finiteNumber(raw.print_error) === TASK_CANCELLED || finiteNumber(raw.fail_reason) === TASK_CANCELLED);
}

/** gcode_state → counterpart/1 state. A connected printer with no or an unknown gcode_state is busy. */
export function bambuState(raw: Record<string, any>): PrintState {
  if (isCancelledReport(raw)) return "cancelled";
  const state = typeof raw.gcode_state === "string" ? STATES[raw.gcode_state.toUpperCase()] : undefined;
  return state ?? "busy";
}

/** 16 hex digits (attr then code) as Bambu writes them: AAAA_BBBB_CCCC_DDDD. */
export function formatHmsCode(hex: string): string {
  return `${hex.slice(0, 4)}_${hex.slice(4, 8)}_${hex.slice(8, 12)}_${hex.slice(12, 16)}`;
}

/** Bambu's page for an HMS code, as Bambu Studio's get_hms_wiki_url builds it, without the device serial. */
export function hmsUrl(hex: string): string {
  return `https://e.bambulab.com/index.php?e=${hex}&s=device_hms&lang=en`;
}

/** The table text for this printer's serial prefix, else the text most tables use. */
export function tableText(table: Readonly<Record<string, HmsText>>, code: string, serial: string): string | undefined {
  const entry = table[code];
  if (entry === undefined || typeof entry === "string") return entry;
  return entry[serial.trim().toUpperCase().slice(0, 3)] ?? entry["*"];
}

/** Bambu Studio's words for stg_cur. Like MachineObject::get_curr_stage, none without a stage list. */
export function stageWords(raw: Record<string, any>): string | undefined {
  const stage = finiteNumber(raw.stg_cur);
  if (stage === undefined || !Number.isInteger(stage) || stage < 0) return undefined;
  if (!Array.isArray(raw.stg) || raw.stg.length === 0) return undefined;
  return BAMBU_STAGES[stage];
}

function undocumented(code: string): string {
  return `Printer reported ${code}; Bambu Studio ${HMS_MESSAGES_SOURCE.studioTag} has no description for it.`;
}

/** print_error and hms[] as problems, in report order, without duplicates. */
export function bambuProblems(raw: Record<string, any>, serial: string, model: string): Problem[] {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  const add = (problem: Problem) => { if (!seen.has(problem.code)) { seen.add(problem.code); problems.push(problem); } };
  const error = finiteNumber(raw.print_error);
  // 0300400C only records a cancel; it is the state, not a problem.
  if (error !== undefined && Number.isInteger(error) && error > 0 && error <= 0xffffffff && error !== TASK_CANCELLED) {
    const code = error.toString(16).padStart(8, "0").toUpperCase();
    add({ code, severity: "error", message: tableText(PRINT_ERROR_MESSAGES, code, serial) ?? studioDownloadedText("error", code, serial) ?? undocumented(code) });
  }
  for (const reported of Array.isArray(raw.hms) ? raw.hms : []) {
    const entry = hmsCode(reported);
    if (!entry) {
      add({ code: "HMS_MALFORMED", severity: "error", message: "The printer reported an HMS entry that cannot be read." });
      continue;
    }
    const code = formatHmsCode(entry.hex);
    if (isHiddenNotice(serial, model, entry)) {
      add({ code, severity: "info", message: "Bambu lists this code for this printer without a description; the printer and Bambu Studio do not show it.", url: hmsUrl(entry.hex) });
      continue;
    }
    add({
      code,
      severity: HMS_SEVERITIES[entry.severity] ?? "error",
      // The pinned tag bundles no P1, X1 or A1 table; the user's own Studio download may have the text.
      message: tableText(HMS_MESSAGES, entry.hex, serial) ?? studioDownloadedText("hms", entry.hex, serial) ?? undocumented(code),
      url: hmsUrl(entry.hex),
    });
  }
  return problems;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function temperature(actual: unknown, target: unknown) {
  const current = finiteNumber(actual), wanted = finiteNumber(target);
  return current !== undefined && wanted !== undefined ? { actual: round1(current), target: round1(wanted) } : undefined;
}

function chamber(raw: Record<string, any>, model: string): number | undefined {
  // CTC packs the current temperature in the low 16 bits and the target in the high 16 bits.
  const ctc = raw.device?.ctc?.info?.temp;
  if (typeof ctc === "number" && Number.isInteger(ctc) && ctc >= 0 && ctc <= 0xffffffff) return ctc & 0xffff;
  const sensor = finiteNumber(raw.chamber_temper);
  return CHAMBER_SENSOR_MODELS.has(normalizeModel(model) ?? "") && sensor !== undefined ? round1(sensor) : undefined;
}

/** V2 reports pack the active nozzle's current temperature in the low 16 bits and its target in the high 16. */
function nozzleTemperature(raw: Record<string, any>): Temperature | undefined {
  return activeNozzleTemperature(raw) ?? temperature(raw.nozzle_temper, raw.nozzle_target_temper);
}

/** A printer file path's basename (the jobName raw G-code prints return), as KAN-216 reads it. */
export function remoteJobName(value: unknown): string | undefined {
  const name = text(value);
  if (!name) return undefined;
  return path.posix.basename(name.replace(/\\/g, "/").replace(/^\d+:/, "")) || undefined;
}

function job(raw: Record<string, any>, state: PrintState): PrintProgress["job"] {
  if (state === "idle" || state === "busy" || state === "offline") return undefined;
  // subtask_name is the project name; a raw G-code print reports only its file path.
  const name = text(raw.subtask_name) ?? remoteJobName(raw.gcode_file);
  if (!name) return undefined;
  const result: NonNullable<PrintProgress["job"]> = { name };
  // LAN prints on P1/X1/A1 report task_id "0"; that identifies no job.
  const taskId = typeof raw.task_id === "number" ? String(raw.task_id) : text(raw.task_id);
  if (taskId && taskId !== "0") result.id = taskId;
  const progress = finiteNumber(raw.mc_percent);
  if (progress !== undefined && progress >= 0 && progress <= 100) result.progress = progress;
  // mc_remaining_time is in minutes.
  const remaining = finiteNumber(raw.mc_remaining_time);
  if (remaining !== undefined && remaining >= 0) result.remainingSec = Math.round(remaining * 60);
  const total = finiteNumber(raw.total_layer_num), layer = finiteNumber(raw.layer_num);
  if (total !== undefined && Number.isInteger(total) && total > 0) {
    result.totalLayers = total;
    if (layer !== undefined && Number.isInteger(layer) && layer >= 0) result.layer = layer;
  }
  const stage = stageWords(raw);
  if (stage) result.stage = stage;
  return result;
}

/**
 * Pre-print route warning from live printer telemetry, kept separate from active
 * print `problems[]` so idle status reads never trigger print-failure alerts.
 */
export function bambuPrintAdvisory(
  raw: Record<string, any>,
  options: { connectionMode?: string; platform?: NodeJS.Platform; obnSlicerCredentials?: boolean } = {},
): PrintAdvisory | undefined {
  if (mqttSignatureRequired(raw) !== true) return undefined;
  const mode = options.connectionMode?.trim().toLowerCase();
  const platform = options.platform ?? process.platform;
  if (mode === "open_bamboo_networking") {
    if (options.obnSlicerCredentials) return undefined;
    return {
      code: "authorization-control-active",
      message:
        "This printer has Bambu authorization control active (Developer Mode is off), and no user-supplied slicer credentials (slicer_cert.pem, slicer_key.pem, slicer_crl.pem) were found in Open Bamboo Networking's config folder. " +
        "Turn on LAN Only Mode and Developer Mode on the printer (Settings → WLAN; Bambu Cloud and Bambu Handy stop working while active), " +
        "or configure your own slicer credentials in obn.conf (see docs/OPEN-BAMBOO-NETWORKING.md).",
    };
  }
  if (mode === "bambu_native" && platform === "darwin") {
    return {
      code: "authorization-control-active",
      message:
        "This printer has Bambu authorization control active (Bambu Cloud / Handy enabled or Developer Mode off). " +
        "On macOS, the native helper will be refused (result=-26) and cannot start prints. " +
        "Turn on LAN Only Mode and Developer Mode on the printer (Settings → WLAN; Bambu Cloud and Bambu Handy stop working while active), " +
        'or keep Cloud/Handy active by sending the sliced 3MF through Bambu Studio or Bambu Connect (connection_mode: "bambu_connect").',
    };
  }
  if (mode === "lan_mqtt_ftps") {
    return {
      code: "authorization-control-active",
      message:
        "This printer has Bambu authorization control active (Developer Mode is off), which blocks direct LAN MQTT print and control commands. " +
        "Turn on LAN Only Mode and Developer Mode on the printer (Settings → WLAN; Bambu Cloud and Bambu Handy stop working while active), " +
        "or switch to a supported authenticated route.",
    };
  }
  return undefined;
}

/** One merged MQTT report and the time it arrived → counterpart/1 progress. */
export function bambuProgress(
  raw: Record<string, any>,
  options: { receivedAt: number; serial: string; names?: ColourNames; model?: string; connectionMode?: string; platform?: NodeJS.Platform; obnSlicerCredentials?: boolean },
): PrintProgress {
  const model = options.model ?? "";
  const state = bambuState(raw);
  const result: PrintProgress = { contract: COUNTERPART_CONTRACT, observedAt: new Date(options.receivedAt).toISOString(), state, problems: [] };
  const printJob = job(raw, state);
  if (printJob) result.job = printJob;
  const nozzle = nozzleTemperature(raw);
  const bed = temperature(raw.bed_temper, raw.bed_target_temper);
  const chamberTemperature = chamber(raw, model);
  if (nozzle || bed || chamberTemperature !== undefined) {
    result.temps = { ...(nozzle ? { nozzle } : {}), ...(bed ? { bed } : {}), ...(chamberTemperature !== undefined ? { chamber: chamberTemperature } : {}) };
  }
  const filament = activeSpool(raw, model, options.serial, options.names);
  if (filament) result.activeFilament = filament;
  result.problems = bambuProblems(raw, options.serial, model);
  const printAdvisory = bambuPrintAdvisory(raw, options);
  if (printAdvisory) result.printAdvisory = printAdvisory;
  return result;
}

/** No report arrived: the printer is unreachable over MQTT. */
export function offlineProgress(observedAt: number): PrintProgress {
  return { contract: COUNTERPART_CONTRACT, observedAt: new Date(observedAt).toISOString(), state: "offline", problems: [] };
}
