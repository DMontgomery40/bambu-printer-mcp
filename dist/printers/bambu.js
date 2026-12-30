import { BambuConnections, CONNECT_TIMEOUT_MS, getPrinterKey, isStatusUpdate, requestStatusUpdate, subscribePrinterReports } from "./bambu-connections.js";
import { snapshotFrame } from "../counterpart/fresh-frame.js";
import { FlightRecords, flightKey } from "../counterpart/flight-record.js";
import { geometryFromGcode, geometryFromFile } from "../counterpart/print-geometry.js";
import { PrinterRefusal, markPrintCommandSent } from "../refusal.js";
import { CameraStreams } from "./camera-stream.js";
import { openTcpCameraSource, openRtspCameraSource } from "./camera-sources.js";
import { assertBambuToken, normalizeHostIdentity } from "../host-credentials.js";
import { cameraNumber, liveCamera } from "./camera-tools.js";
import { cameraFrameParser, cameraAuth } from "./camera-wire.js";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { Writable } from "node:stream";
import { tableText } from "../counterpart/progress.js";
import { HMS_MESSAGES, PRINT_ERROR_MESSAGES } from "../safety/hms-messages.js";
import { activeFeed } from "../counterpart/active-filament.js";
import { bambuTrayLabel } from "../counterpart/spool-identity.js";
import { amsTrayRows, hasSpoolTag, trayIdNumber, trayReading } from "../counterpart/tray-presence.js";
import { controlReply, refusedControlMessage } from "../control-reply.js";
import { MODEL_IDS, SERIAL_MODELS, isFinishedIdleJob, isCancelledJob, mqttSignatureRequired, readFreshPrinterStatus, reportedExternalStorageState, internalPrintingSupported } from "../safety/printer-state.js";
import { assertBambuNativeAvailable, interruptNativeOperations, printWithBambuNative } from "../bambu-native.js";
import { assertNotStatusOnly, assertSupportedTarget, reportDisplayModel, statusOnlyDisplayNameFromSerial, statusOnlyModel } from "../safety/status-only-models.js";
import { decodeToolRack } from "./tool-rack.js";
import { activeNozzleTemperature, nozzleTemperatures } from "./extruders.js";
import { AMS_SLOT_DECLARATION_NOTE, amsSlotDifferences, buildAmsSlotPayload, describeReportedSlot, reportedAmsSlot } from "../ams-slot.js";
import { beginSpoolDeclaration, observeSpoolReport, stampSpoolReport } from "../counterpart/manual-spool.js";
import fs from "node:fs/promises";
import { closeSync, createReadStream, fstatSync, openSync, readFileSync, readdirSync, rmdirSync, existsSync, mkdirSync, statSync, writeFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { inspectSafe3mfFile } from "../safety/archive.js";
import { inspectPrintFile } from "../safety/print-file.js";
import { isDualNozzleModel, normalizeModel, validateTemperature } from "../safety/limits.js";
import { checkedDryingStart, checkRackSlot, h3cFeeds, idleZone, rackUnit } from "../safety/h3c.js";
import { rackDryingCommand, rackZones } from "../ams-3h.js";
import { AMS_3H, h3cManualFeedNote, h3cRackSlot, h3cTrayIndex, h3cTrayLabel, isH3cExternal, isH3cFeed } from "../ams-rack.js";
import { bridgeAmsMapping2Entry, bridgeAmsMappingValue, externalTrayForNozzle, describeAmsTrayRange, h3cUseAms, studioAmsMapping, studioAmsMappingInfo } from "../ams-mapping.js";
import { describeHmsKey, finiteNumber, hmsCode, hiddenHmsKeys, hiddenHmsNotices, isHiddenNotice, reportedHmsKey, unchippedNozzles, validatePrinterState, manualHeatingRequirements } from "../safety/printer-state.js";
import { withPrinterOperation, withPrintSnapshot, uniquePrintName, normalizedRemotePath, cancelPendingPrinterOperations } from "../safety/artifact.js";
import { RTSP_CAMERA_MODELS, TCP_CAMERA_MODELS } from "./camera-models.js";
import { directPrintOptionReport, resolveStudioPrintOptions } from "../studio-print-options.js";
import { Client as FTPClient } from "basic-ftp";
import { acceptUnspecifiedPasvHost } from "./ftp-passive.js";
import { pinProxiedFtps } from "./ftp-proxy.js";
import { uploadBytes } from "./ftp-upload.js";
import { mergeBambuReport } from "./report-merge.js";
import * as mqtt from "mqtt";
import { BambuClient, GCodeFileCommand, GCodeLineCommand, PrinterModel, UpdateFanCommand, UpdateLightCommand, } from "bambu-node";
/**
 * Post-Jan-2025 H2D firmware requires mTLS with a Bambu-issued client cert.
 * Loads cert+key once from:
 *   - BAMBU_CLIENT_CERT / BAMBU_CLIENT_KEY env vars (paths), or
 *   - ~/Desktop/bambu certs/embedded-cert.pem + embedded-key.pem (default)
 * Returns null if files missing — caller falls back to no-cert TLS.
 */
function loadClientCreds() {
    const defaultDir = path.join(os.homedir(), "Desktop", "bambu certs");
    const certPath = process.env.BAMBU_CLIENT_CERT || path.join(defaultDir, "embedded-cert.pem");
    const keyPath = process.env.BAMBU_CLIENT_KEY || path.join(defaultDir, "embedded-key.pem");
    try {
        if (!existsSync(certPath) || !existsSync(keyPath))
            return null;
        return { cert: readFileSync(certPath), key: readFileSync(keyPath) };
    }
    catch {
        return null;
    }
}
const CLIENT_CREDS = loadClientCreds();
const COMMAND_SETTLE_MS = 300;
/** set_ams_slot read-back: how long to wait for the slot to show the new filament, and how often to ask. */
const AMS_SLOT_READBACK_MS = 10000;
const AMS_SLOT_READBACK_INTERVAL_MS = 1000;
/** How long a stop waits for the printer's MQTT PUBACK before its client is closed (BAMBU_STOP_ACK_MS for tests). */
const stopAckMs = () => { const value = Number(process.env.BAMBU_STOP_ACK_MS); return Number.isInteger(value) && value > 0 ? value : 10000; };
let unpatchedWarningShown = false;
function isBambuNodePatched() {
    return PrinterModel?.P2S === "P2S";
}
function warnIfUnpatched() {
    if (unpatchedWarningShown || isBambuNodePatched())
        return;
    unpatchedWarningShown = true;
    console.error("[bambu-printer-mcp] Detected unpatched bambu-node (dependency postinstall script did not run). " +
        "Applying runtime string sequence_id normalization and per-connection report handling. " +
        "If you installed with Bun, run `bun pm trust bambu-printer-mcp` (or add \"bambu-printer-mcp\" to trustedDependencies); " +
        "if you installed with pnpm 10+, run `pnpm approve-builds`.");
}
function normalizeSequenceIdsObject(value, seen = new WeakSet()) {
    if (!value || typeof value !== "object")
        return value;
    if (Array.isArray(value)) {
        if (seen.has(value))
            return value;
        seen.add(value);
        let changed = false;
        const out = value.map((item) => {
            const next = normalizeSequenceIdsObject(item, seen);
            if (next !== item)
                changed = true;
            return next;
        });
        return changed ? out : value;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null)
        return value;
    if (seen.has(value))
        return value;
    seen.add(value);
    const record = value;
    let changed = false;
    const copy = {};
    for (const [key, entry] of Object.entries(record)) {
        if (key === "sequence_id" && typeof entry === "number" && Number.isFinite(entry)) {
            copy[key] = String(entry);
            changed = true;
        }
        else {
            const next = normalizeSequenceIdsObject(entry, seen);
            if (next !== entry)
                changed = true;
            copy[key] = next;
        }
    }
    return changed ? copy : value;
}
/**
 * Ensure MQTT command `sequence_id` fields are serialized as strings even if
 * `bambu-node`'s postinstall patch was skipped (for example under Bun or pnpm 10+
 * lifecycle script restrictions). P2S firmware 01.03.00.00 silently ignores
 * numeric sequence IDs (#182).
 */
export function normalizeMqttSequenceIds(payload) {
    if (typeof payload === "string") {
        try {
            const parsed = JSON.parse(payload);
            if (parsed && typeof parsed === "object") {
                const normalized = normalizeSequenceIdsObject(parsed);
                return (normalized === parsed ? payload : JSON.stringify(normalized));
            }
        }
        catch {
            return payload;
        }
        return payload;
    }
    if (payload && typeof payload === "object") {
        return normalizeSequenceIdsObject(payload);
    }
    return payload;
}
/**
 * Publish JSON exactly as Bambu Studio's MachineObject::publish_json does
 * (DeviceManager.cpp:2462): the given message on device/<serial>/request at the
 * given QoS. With QoS 1 it resolves on the printer's PUBACK. bambu-node's own
 * publish has no QoS (MQTT.js defaults to 0).
 */
function publishStudioJson(client, message, qos) {
    const normalized = normalizeMqttSequenceIds(message);
    const mqttClient = client.mqttClient;
    const serial = client.config?.serialNumber;
    if (!mqttClient || typeof mqttClient.publish !== "function" || typeof serial !== "string")
        return client.publish(normalized);
    return new Promise((resolve, reject) => {
        mqttClient.publish(`device/${serial}/request`, JSON.stringify(normalized), { qos }, (error) => {
            if (error)
                reject(new Error(`Error publishing to device/${serial}/request: ${error.message}`));
            else
                resolve();
        });
    });
}
/**
 * Bambu Studio's stop, MachineObject::command_task_abort (DeviceManager.cpp:1418-1426):
 * {"print":{"command":"stop","param":"","sequence_id":"<n>"}} at QoS 1 (bambu-node's
 * UpdateStateCommand sends no param, at QoS 0). Pause and Resume go the same way (studioControl).
 */
const studioStopCommand = {
    invoke: (client) => publishStudioJson(client, { print: { command: "stop", param: "", sequence_id: String(Date.now()) } }, 1),
};
function controlSequenceId() {
    return String(20000 + (Date.now() % 1000000));
}
/**
 * Pause, Resume or Stop exactly as Bambu Studio sends them (MachineObject::command_task_*), with this server's own
 * 32-bit sequence id, so the printer's answer to this one control can be told apart from any other report.
 */
function studioControl(command) {
    const sequenceId = controlSequenceId();
    return { command, sequenceId, invoke: (client) => publishStudioJson(client, { print: { command, param: "", sequence_id: sequenceId } }, 1) };
}
/** How long a control on the direct local network waits for the printer's answer (BAMBU_CONTROL_REPLY_MS, 0-30000). */
function controlReplyMs() {
    const configured = Number(process.env.BAMBU_CONTROL_REPLY_MS);
    return Number.isFinite(configured) && configured >= 0 ? Math.min(configured, 30000) : 5000;
}
/**
 * The printer's answer to one control on its report topic (the client re-emits every message as rawMessage).
 * Started before the publish so a fast answer is not missed; undefined when none arrives in time.
 */
function watchControlReply(client, command, sequenceId, ms) {
    const emitter = client;
    if (ms <= 0 || typeof emitter?.on !== "function" || typeof emitter?.off !== "function")
        return Promise.resolve(undefined);
    return new Promise(resolve => {
        let timer;
        const onMessage = (_topic, payload) => {
            const reply = controlReply(String(payload), command, sequenceId);
            if (reply)
                finish(reply);
        };
        const finish = (reply) => { clearTimeout(timer); emitter.off("rawMessage", onMessage); resolve(reply); };
        timer = setTimeout(() => finish(undefined), ms);
        emitter.on("rawMessage", onMessage);
    });
}
/** A cached report older than this may be refreshed once with PushAll; see readProgressReport. */
const STALE_REPORT_MS = 300000;
/** HMS 0500-0500-0001-0007: firmware 01.08.05+ rejected an unsigned MQTT command. */
const COMMAND_VERIFICATION_HMS = { attr: 0x05000500, code: 0x00010007 };
const COMMAND_REJECTED_MESSAGE = "The printer rejected the print command (HMS 0500-0500-0001-0007, \"MQTT command verification failed\"). " +
    "Bambu firmware 01.08.05 and later only accept third-party LAN control with LAN Only Mode and Developer Mode " +
    "enabled (Settings > WLAN on the printer). The checked file is on the printer's storage, but nothing is printing. " +
    "The rejection stays on the printer as a fatal HMS entry that blocks later prints: after enabling those modes, " +
    "clear it with clear_hms_errors or dismiss it on the printer's screen, then print again.";
const DISPATCH_CANCELLED_MESSAGE = "A stop or heater-off request arrived after the print command was sent, so this call does not report the print as started. " +
    "Check get_printer_status.";
/** How long to watch fresh reports after a print command (BAMBU_DISPATCH_CHECK_MS, 0 disables). */
function dispatchCheckMs() {
    const raw = process.env.BAMBU_DISPATCH_CHECK_MS?.trim();
    const value = raw ? Number(raw) : 15000;
    return Number.isInteger(value) && value >= 0 && value <= 60000 ? value : 15000;
}
const H2_MODEL_NAMES = new Set(["h2", "h2c", "h2d", "h2dpro", "h2d pro", "h2s", "x2d"]);
const SUPPRESS_STORAGE_HINT = Symbol("ftpsSuppressStorageHint");
const SUPPRESS_ALL_553_HINTS = Symbol("ftpsSuppressAll553Hints");
function isFtpCode(error, code) {
    const message = error instanceof Error ? error.message : String(error);
    return error?.code === code || new RegExp(`^${code}\\b`).test(message);
}
function ftpStorageError(originalError, detail, suppressAllHints = false) {
    const original = originalError instanceof Error ? originalError.message : String(originalError);
    const err = new Error(`${original} ${detail}`);
    err.cause = originalError;
    if (originalError instanceof Error && originalError.name)
        err.name = originalError.name;
    if (originalError?.code !== undefined)
        err.code = originalError.code;
    err[SUPPRESS_STORAGE_HINT] = true;
    if (suppressAllHints)
        err[SUPPRESS_ALL_553_HINTS] = true;
    return err;
}
/**
 * Actionable hint appended when a direct FTPS upload is refused with 553.
 * X1C firmware 01.12.00.00 was seen refusing every FTPS STOR with
 * "553 Could not create file." (card ready and writable, Developer Mode on)
 * while Bambu Studio's networking plug-in still printed. On other models,
 * 553 usually means the SD card or USB drive is not mounted for writing yet.
 */
export function ftpsRefusalHint(error, model) {
    if (!isFtpCode(error, 553))
        return "";
    if (error?.[SUPPRESS_ALL_553_HINTS])
        return "";
    if (normalizeModel(model) === "x1c") {
        return ' X1C firmware 01.12.00.00 has been seen refusing every direct FTPS upload this way. ' +
            'Retry with connection_mode: "bambu_native", which uploads through Bambu Studio\'s networking plug-in ' +
            '(the npm package includes its macOS helper; in a source checkout or the desktop extension, first run npm run build:native; on Linux, bambu-printer-mcp-native-setup).';
    }
    if (error?.[SUPPRESS_STORAGE_HINT])
        return "";
    return " Check that the printer's SD card or USB drive is inserted, mounted, and writable (a freshly formatted drive may need a printer restart).";
}
export function assertDirectPrintSupported(model, serial) {
    if (model?.trim().toLowerCase() === "x2d" || serial?.trim().toUpperCase().startsWith("20P")) {
        throw new Error("X2D direct printing is not supported through legacy MQTT/FTPS. Use the native eMMC route via print_3mf (macOS, or Linux with the native helper installed). " +
            "X2D status and slicing remain available on all supported platforms.");
    }
}
function isH2ModelName(model) {
    return H2_MODEL_NAMES.has(String(model ?? "").trim().toLowerCase().replace(/\s+/g, " "));
}
function isP2SModelName(model) {
    return String(model ?? "").trim().toLowerCase() === "p2s";
}
/** H2-series printers take files at the FTP root, by model name or an H2S/H2D/H2C/H2D Pro serial prefix. */
function isH2Series(model, serial) {
    return ["093", "094", "31B", "239"].some(prefix => serial.startsWith(prefix)) || isH2ModelName(model);
}
/**
 * Printers seen keeping uploads at the FTP root (an H2C refuses STOR under cache/). The X2D's
 * direct FTPS uploads keep cache/ until there is hardware evidence for the root.
 */
function storesAtFtpRoot(model, serial) {
    if (normalizeModel(model) === "h3c" || SERIAL_MODELS[serial.toUpperCase().slice(0, 3)] === "H3C")
        return true;
    return isH2Series(model, serial) && normalizeModel(String(model ?? "")) !== "x2d" && !serial.toUpperCase().startsWith("20P");
}
/** A1 and A1 mini store print_3mf projects at the SD root (by model or 039/030 serial prefix). */
function isA1Series(model, serial) {
    const normalized = normalizeModel(String(model ?? ""));
    return normalized === "a1" || normalized === "a1mini" ||
        (!normalized && (serial.startsWith("039") || serial.startsWith("030")));
}
/** Printers that place print_3mf or upload files at the FTP root, so listing, delete and explicit /<name> lookups see them. */
function usesRootFileAddressing(model, serial) {
    // A configured model fills in unknown prefixes only. A stale setting must
    // never redirect a known printer's file operations to a different folder.
    const identified = SERIAL_MODELS[serial.trim().toUpperCase().slice(0, 3)] ?? model;
    return storesAtFtpRoot(identified, serial) || isA1Series(identified, serial);
}
/**
 * The printer path for a file name. A single leading slash with no other ("/job.gcode") names
 * a file at the FTP root on printers that store files there, as list_printer_files reports it;
 * elsewhere, and for every other form, a bare name still means cache/<name>.
 */
function printerFilePath(filename, model, serial) {
    const normalized = normalizedRemotePath(filename);
    return /^\/[^/]+$/.test(filename) && usesRootFileAddressing(model, serial) ? filename.slice(1) : normalized;
}
/** Largest file download_printer_file pulls from the SD card. */
const MAX_PRINTER_FILE_DOWNLOAD_BYTES = 512 * 1024 * 1024;
/**
 * Resolve the SD-card path for delete_printer_file and download_printer_file.
 * Bare names mean cache/<name>; "/<name>" names a root file on printers that
 * store files there (as list_printer_files reports it); every other relative
 * path must stay under cache/, timelapse/ or logs/ with no ".." segments.
 */
function allowedRemoteFilePath(tool, action, filename, model, serial) {
    if (/[\x00-\x1f\x7f\\]/.test(filename)) {
        throw new Error(`${tool}: invalid characters in filename (got "${filename}").`);
    }
    const normalizedFileName = filename.replace(/^\/+/, "");
    if (normalizedFileName.trim().length === 0) {
        throw new Error(`${tool}: filename is required.`);
    }
    const segments = normalizedFileName.split("/");
    if (segments.some((seg) => seg === "..")) {
        throw new Error(`${tool}: path traversal segments are not allowed (got "${filename}").`);
    }
    if (segments.some((seg) => seg === "" || seg === ".")) {
        throw new Error(`${tool}: filename contains empty or "." path segments (got "${filename}").`);
    }
    const atRoot = /^\/[^/]+$/.test(filename) && usesRootFileAddressing(model, serial);
    const remotePath = atRoot || normalizedFileName.includes("/")
        ? normalizedFileName
        : `cache/${normalizedFileName}`;
    const topDir = remotePath.split("/")[0];
    const ALLOWED_DIRS = new Set(["cache", "timelapse", "logs"]);
    if (!atRoot && !ALLOWED_DIRS.has(topDir)) {
        throw new Error(`${tool}: refusing to ${action} outside cache/, timelapse/, logs/. Got "${remotePath}".`);
    }
    return remotePath;
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
async function invokeWithoutAck(printer, command) {
    await command.invoke(printer);
    await sleep(COMMAND_SETTLE_MS);
}
const MAX_MQTT_CA_FILE_BYTES = 10 * 1024 * 1024;
const PEM_CERT_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
function validateMqttCaPem(pem, source) {
    const buf = typeof pem === "string" ? Buffer.from(pem, "utf8") : pem;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
        throw new Error(`Invalid ${source}: CA certificate file is empty.`);
    }
    if (buf.length > MAX_MQTT_CA_FILE_BYTES) {
        throw new Error(`Invalid ${source}: CA certificate file exceeds ${MAX_MQTT_CA_FILE_BYTES} bytes.`);
    }
    const text = buf.toString("utf8");
    const beginCount = (text.match(/-----BEGIN CERTIFICATE-----/g) ?? []).length;
    const endCount = (text.match(/-----END CERTIFICATE-----/g) ?? []).length;
    const blocks = text.match(PEM_CERT_BLOCK);
    if (!blocks || blocks.length === 0 || blocks.length !== beginCount || blocks.length !== endCount) {
        throw new Error(`Invalid ${source}: expected one or more complete PEM certificate blocks.`);
    }
    for (const block of blocks) {
        try {
            new X509Certificate(block);
        }
        catch (error) {
            throw new Error(`Invalid ${source}: malformed X.509 PEM certificate (${error.message}).`);
        }
    }
    return Buffer.from(`${blocks.join("\n")}\n`, "utf8");
}
export class TolerantBambuClient extends BambuClient {
    constructor(config, tlsOptions) {
        super(config);
        if (tlsOptions?.ca !== undefined) {
            this.mqttCa = validateMqttCaPem(tlsOptions.ca, "MQTT CA certificate");
        }
    }
    publish(message) {
        return super.publish(normalizeMqttSequenceIds(message));
    }
    /**
     * H2D-class firmware streams push status immediately after subscribe, but
     * never answers bambu-node's initial get_version round-trip. Avoid treating
     * that missing ACK as a failed connection.
     */
    async onConnect() {
        await subscribePrinterReports(this);
    }
    /**
     * H2-series printers don't respond to get_version with module info.
     * Infer model from serial number prefix so downstream code (Job, status
     * parsing, etc.) has a valid printerModel instead of undefined.
     */
    inferModelFromSerial() {
        const sn = this.config.serialNumber;
        if (sn.startsWith("093"))
            return "H2S";
        if (sn.startsWith("094"))
            return "H2D";
        if (sn.startsWith("32X"))
            return "H3C";
        if (sn.startsWith("31B"))
            return "H2C";
        if (sn.startsWith("239"))
            return "H2DPRO";
        if (sn.startsWith("20P"))
            return "X2D";
        if (sn.startsWith("00M"))
            return "X1C";
        if (sn.startsWith("00W"))
            return "X1";
        if (sn.startsWith("03W"))
            return "X1E";
        if (sn.startsWith("01S"))
            return "P1P";
        if (sn.startsWith("01P"))
            return "P1S";
        if (sn.startsWith("22E"))
            return "P2S";
        if (sn.startsWith("039"))
            return "A1";
        if (sn.startsWith("030"))
            return "A1M";
        // A display name only: status-only printers are refused by every operation (src/safety/status-only-models.ts).
        return statusOnlyDisplayNameFromSerial(sn);
    }
    /**
     * Override bambu-node's MQTT connect to pass a client cert+key for mTLS.
     * Post-Jan-2025 H2D firmware rejects TLS handshakes without a valid Bambu-
     * issued client certificate. Options mirror the upstream implementation
     * plus `cert`/`key` when creds are available.
     */
    async connect() {
        warnIfUnpatched();
        await new Promise((resolve, reject) => {
            const self = this;
            if (self.mqttClient) {
                throw new Error("Can't establish a new connection while running another one!");
            }
            const tlsOpts = {
                username: "bblp",
                password: self.config.accessToken,
                reconnectPeriod: self.clientOptions.reconnectInterval,
                connectTimeout: self.clientOptions.connectTimeout,
                keepalive: self.clientOptions.keepAlive,
                resubscribe: true,
                rejectUnauthorized: this.mqttCa !== undefined,
            };
            if (this.mqttCa !== undefined) {
                tlsOpts.ca = this.mqttCa;
            }
            if (CLIENT_CREDS) {
                tlsOpts.cert = CLIENT_CREDS.cert;
                tlsOpts.key = CLIENT_CREDS.key;
            }
            const client = mqtt.connect(`mqtts://${self.config.host}:${self.config.port}`, tlsOpts);
            self.mqttClient = client;
            client.on("connect", async (...args) => {
                try {
                    await self.onConnect(...args);
                    self.emit("client:connect");
                    resolve();
                }
                catch (e) {
                    reject(e);
                }
            });
            client.on("disconnect", () => {
                self.emit("client:disconnect", false);
                self.emit("printer:statusUpdate", self._printerStatus, "OFFLINE");
                self._printerStatus = "OFFLINE";
                if (self.currentJob)
                    self.emit("job:pause", self.currentJob, true);
            });
            client.on("offline", () => {
                self.emit("client:disconnect", true);
                self.emit("printer:statusUpdate", self._printerStatus, "OFFLINE");
                self._printerStatus = "OFFLINE";
                if (self.currentJob)
                    self.emit("job:pause", self.currentJob, true);
            });
            client.on("message", (topic, payload, packet) => {
                // Real Bambu printers stream live non-retained telemetry. Ignoring retained
                // messages prevents a local MQTT broker/bridge from serving stale status.
                if (packet?.retain)
                    return;
                self.emit("rawMessage", topic, payload);
            });
            client.on("error", (err) => {
                self.emit("client:error", err);
                reject(err);
            });
        });
        // H2-series printers don't respond to get_version with module info.
        // Infer model from serial number prefix so downstream code works.
        if (!this.data.model) {
            const inferred = this.inferModelFromSerial();
            if (inferred) {
                this.data.model = inferred;
                this.emit("printer:dataUpdate", this.data, { model: inferred });
            }
        }
        return [undefined];
    }
}
/**
 * Build FTPS secureOptions that include the client cert+key when available.
 *
 * `host` must be included: basic-ftp opens each data connection by wrapping
 * a plain socket with tls.connect(tlsOptions), and without a host Node can bind
 * the resumable session to "localhost" instead of the printer host. Printers
 * that require TLS session reuse (vsftpd require_ssl_reuse, e.g. X2D) refuse
 * to resume the session and reply "522 SSL connection failed: session reuse
 * required", failing every LIST, STOR and RETR.
 */
function ftpsSecureOptions(host) {
    const opts = { rejectUnauthorized: false, host };
    if (CLIENT_CREDS) {
        opts.cert = CLIENT_CREDS.cert;
        opts.key = CLIENT_CREDS.key;
    }
    return opts;
}
export function resolveTimelapse(arg, env = process.env) {
    if (arg !== undefined) {
        if (typeof arg !== "boolean")
            throw new Error("timelapse must be a boolean.");
        return arg;
    }
    const raw = env.BAMBU_DEFAULT_TIMELAPSE?.trim();
    if (!raw)
        return false;
    const normalized = raw.toLowerCase();
    if (["1", "true", "yes", "on"].includes(normalized))
        return true;
    if (["0", "false", "no", "off"].includes(normalized))
        return false;
    throw new Error(`Invalid BAMBU_DEFAULT_TIMELAPSE "${raw}". Use true or false.`);
}
export function compactPrintResult(result) {
    if (!result || typeof result !== "object" || Array.isArray(result))
        return result;
    const obj = result;
    if (!Array.isArray(obj.updates))
        return result;
    const updates = obj.updates;
    const tailStart = Math.max(0, updates.length - 5);
    const important = updates.slice(0, tailStart).filter(line => typeof line === "string" && /^(?:native_error=|native_print result=|local MQTT connection)/.test(line));
    return {
        ...obj,
        updateCount: updates.length,
        updates: [...important, ...updates.slice(tailStart)],
    };
}
/**
 * Optional local MQTT broker/bridge override (BAMBU_MQTT_HOST / BAMBU_MQTT_PORT / BAMBU_MQTT_CA_FILE).
 * Operator-only environment settings; callers scope this strictly to the configured
 * default printer host so explicit multi-printer hosts are never hijacked.
 * When BAMBU_MQTT_CA_FILE is set, the file must exist and contain valid PEM
 * certificate(s); MQTT TLS verifies the peer against that CA (`rejectUnauthorized: true`).
 */
export function resolveMqttBrokerConfig(env = process.env) {
    const rawHost = env.BAMBU_MQTT_HOST?.trim();
    const rawPort = env.BAMBU_MQTT_PORT?.trim();
    const rawCaFile = env.BAMBU_MQTT_CA_FILE?.trim();
    let host;
    let port;
    let ca;
    if (rawHost) {
        const normalized = normalizeHostIdentity(rawHost);
        if (!normalized || normalized.kind !== "host") {
            throw new Error(`Invalid BAMBU_MQTT_HOST "${rawHost}". Use a hostname or IP address without a scheme, path, or credentials.`);
        }
        if (!normalized.host.startsWith("[") && normalized.host.includes(":")) {
            throw new Error(`Invalid BAMBU_MQTT_HOST "${rawHost}". Set the port separately with BAMBU_MQTT_PORT.`);
        }
        if (normalized.host.startsWith("[") && !normalized.host.endsWith("]")) {
            throw new Error(`Invalid BAMBU_MQTT_HOST "${rawHost}". Set the port separately with BAMBU_MQTT_PORT.`);
        }
        host = normalized.host;
    }
    if (rawPort) {
        const parsed = Number(rawPort);
        if (!/^\d+$/.test(rawPort) || !Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
            throw new Error(`Invalid BAMBU_MQTT_PORT "${rawPort}". Expected an integer port from 1 to 65535.`);
        }
        port = parsed;
    }
    if (rawCaFile) {
        let preStat;
        try {
            preStat = statSync(rawCaFile);
        }
        catch (error) {
            throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": cannot read file (${error.message}).`);
        }
        if (!preStat.isFile()) {
            throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": path must be a regular file.`);
        }
        if (preStat.size > MAX_MQTT_CA_FILE_BYTES) {
            throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": file exceeds ${MAX_MQTT_CA_FILE_BYTES} bytes.`);
        }
        let fd;
        let pem;
        try {
            fd = openSync(rawCaFile, "r");
            const fdStat = fstatSync(fd);
            if (!fdStat.isFile()) {
                throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": path must be a regular file.`);
            }
            if (fdStat.size > MAX_MQTT_CA_FILE_BYTES) {
                throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": file exceeds ${MAX_MQTT_CA_FILE_BYTES} bytes.`);
            }
            pem = readFileSync(fd);
        }
        catch (error) {
            if (error instanceof Error && error.message.startsWith("Invalid BAMBU_MQTT_CA_FILE ")) {
                throw error;
            }
            throw new Error(`Invalid BAMBU_MQTT_CA_FILE "${rawCaFile}": cannot read file (${error.message}).`);
        }
        finally {
            if (fd !== undefined) {
                try {
                    closeSync(fd);
                }
                catch { /* ignore close error */ }
            }
        }
        ca = validateMqttCaPem(pem, `BAMBU_MQTT_CA_FILE "${rawCaFile}"`);
    }
    return {
        ...(host ? { host } : {}),
        ...(port !== undefined ? { port } : {}),
        ...(ca !== undefined ? { ca } : {}),
    };
}
class BambuClientStore extends BambuConnections {
    /** Sees every merged report, so a resume record notices a job ending even when nobody polls. */
    constructor(onReport, mqttTarget) {
        super();
        this.onReport = onReport;
        this.mqttTarget = mqttTarget;
        this.reportSnapshots = new Map();
        /** When the last MQTT report for each printer arrived (ms since epoch). */
        this.reportTimes = new Map();
        /** When PushAll was last sent for a stale cache, so a quiet printer is not asked repeatedly. */
        this.refreshTimes = new Map();
        this.initialReportPromises = new Map();
        this.initialReportResolvers = new Map();
        this.reportWaiters = new Map();
    }
    notifyReportWaiters(key) {
        const waiters = this.reportWaiters.get(key);
        if (!waiters || waiters.size === 0)
            return;
        for (const wake of [...waiters])
            wake();
    }
    async waitForReportCondition(key, deadlineMs, predicate) {
        if (predicate())
            return;
        const remaining = deadlineMs - Date.now();
        if (remaining <= 0)
            return;
        await new Promise((resolve) => {
            let waiters = this.reportWaiters.get(key);
            if (!waiters) {
                waiters = new Set();
                this.reportWaiters.set(key, waiters);
            }
            const finish = () => {
                clearTimeout(timer);
                waiters.delete(onUpdate);
                if (waiters.size === 0)
                    this.reportWaiters.delete(key);
                resolve();
            };
            const onUpdate = () => {
                if (predicate() || Date.now() >= deadlineMs)
                    finish();
            };
            const timer = setTimeout(finish, remaining);
            waiters.add(onUpdate);
        });
    }
    ensureInitialReportPromise(key) {
        const existing = this.initialReportPromises.get(key);
        if (existing) {
            return existing;
        }
        const promise = new Promise((resolve) => {
            this.initialReportResolvers.set(key, resolve);
        });
        this.initialReportPromises.set(key, promise);
        return promise;
    }
    resolveInitialReport(key) {
        const resolve = this.initialReportResolvers.get(key);
        if (!resolve) {
            return;
        }
        this.initialReportResolvers.delete(key);
        resolve();
    }
    updateReportSnapshot(key, update) {
        if (!update || Object.keys(update).length === 0) {
            return;
        }
        this.reportSnapshots.set(key, mergeBambuReport(this.reportSnapshots.get(key), update));
        if (isStatusUpdate(update))
            this.reportTimes.set(key, Date.now());
        this.resolveInitialReport(key);
        this.notifyReportWaiters(key);
    }
    /** Merges the printer's reports into its snapshot as they arrive (tests feed a client without a connection). */
    watchReports(printer, host, serial, key, current = () => true) {
        printer.on("rawMessage", (topic, payload) => {
            if (!current() || topic !== `device/${serial}/report`)
                return;
            try {
                const parsed = JSON.parse(payload.toString());
                const printMessage = parsed?.print;
                if (printMessage && typeof printMessage === "object" && isStatusUpdate(printMessage)) {
                    this.updateReportSnapshot(key, printMessage);
                    observeSpoolReport(serial, printMessage, this.reportSnapshots.get(key));
                    this.reportObserved(host, serial, key);
                }
            }
            catch {
                // Ignore unrelated payloads.
            }
        });
        // Raw print messages above already supplied this frame. Keep only supplemental
        // changes from the library, such as inferred model and version data.
        printer.on("printer:dataUpdate", (_data, changed) => {
            if (!current() || !changed || typeof changed !== "object" || changed.command !== undefined)
                return;
            this.updateReportSnapshot(key, changed);
            if (isStatusUpdate(changed))
                this.reportObserved(host, serial, key);
        });
    }
    reportObserved(host, serial, key) {
        const report = this.reportSnapshots.get(key);
        if (!report || !this.onReport)
            return;
        try {
            this.onReport(host, serial, report);
        }
        catch { /* an observer never breaks report handling */ }
    }
    clearReports(key) {
        this.resolveInitialReport(key);
        this.reportSnapshots.delete(key);
        this.reportTimes.delete(key);
        this.refreshTimes.delete(key);
        this.initialReportPromises.delete(key);
        this.initialReportResolvers.delete(key);
        this.notifyReportWaiters(key);
    }
    /** The merged report of a connected printer and when it last arrived; none before the first report. */
    getCachedReportWithTime(host, serial, token) {
        const key = getPrinterKey(host, serial, token);
        const raw = this.reportSnapshots.get(key);
        const receivedAt = this.reportTimes.get(key);
        return raw && receivedAt !== undefined && this.printers.has(key) ? { raw, receivedAt } : null;
    }
    /** Records a stale-cache refresh; false when one was sent within minIntervalMs. */
    claimRefresh(host, serial, token, minIntervalMs) {
        const key = getPrinterKey(host, serial, token);
        const last = this.refreshTimes.get(key);
        if (last !== undefined && Date.now() - last < minIntervalMs)
            return false;
        this.refreshTimes.set(key, Date.now());
        return true;
    }
    getCachedReport(host, serial, token) {
        return this.reportSnapshots.get(getPrinterKey(host, serial, token)) || null;
    }
    async waitForUpdateSince(host, serial, token, sinceMs, timeoutMs) {
        const key = getPrinterKey(host, serial, token);
        const held = this.printers.get(key);
        const current = () => !held || this.printers.get(key) === held;
        await this.waitForReportCondition(key, Date.now() + timeoutMs, () => !current() || (this.reportTimes.get(key) ?? 0) > sinceMs);
    }
    async waitForInitialReport(host, serial, token, timeoutMs = 4000, waitAfterTime) {
        const key = getPrinterKey(host, serial, token);
        const held = this.printers.get(key);
        const current = () => !held || this.printers.get(key) === held;
        const existing = this.reportSnapshots.get(key);
        // Warm connection with a PushAll in flight: wake immediately when the fresh
        // push arrives (usually ~15 ms) instead of sleeping fixed 300 + 500 ms.
        if (waitAfterTime !== undefined && existing && typeof existing.gcode_state === "string") {
            await this.waitForReportCondition(key, Date.now() + COMMAND_SETTLE_MS, () => !current() || (this.reportTimes.get(key) ?? 0) > waitAfterTime);
            return current() ? this.reportSnapshots.get(key) ?? null : null;
        }
        const deadline = Date.now() + timeoutMs;
        const hasFullStatus = () => typeof this.reportSnapshots.get(key)?.gcode_state === "string";
        const hasFilamentData = () => {
            const snap = this.reportSnapshots.get(key);
            return Boolean(snap && (snap.ams !== undefined || snap.vt_tray !== undefined));
        };
        // Wait until a full status report (gcode_state) arrives or timeout expires.
        await this.waitForReportCondition(key, deadline, () => !current() || hasFullStatus());
        // If gcode_state arrived without AMS/vt_tray yet (split push), wait briefly
        // for the follow-up merge, returning immediately once it lands.
        if (current() && hasFullStatus() && !hasFilamentData()) {
            const settleDeadline = Math.min(deadline, Date.now() + 150);
            await this.waitForReportCondition(key, settleDeadline, () => !current() || hasFilamentData());
        }
        return current() ? this.reportSnapshots.get(key) ?? null : null;
    }
    async getPrinter(host, serial, token) {
        assertBambuToken(token);
        const key = getPrinterKey(host, serial, token);
        const target = this.mqttTarget?.(host);
        const mqttHost = target?.host || host;
        const mqttPort = target?.port;
        const mqttCa = target?.ca;
        return this.connectOnce(key, () => new TolerantBambuClient({
            host: mqttHost, ...(mqttPort !== undefined ? { port: mqttPort } : {}),
            serialNumber: serial, accessToken: token, reconnectInterval: 0, connectTimeout: CONNECT_TIMEOUT_MS,
        }, mqttCa !== undefined ? { ca: mqttCa } : undefined), (printer, current) => {
            this.ensureInitialReportPromise(key);
            this.watchReports(printer, host, serial, key, current);
        });
    }
}
/** The preflight state, checked again before dispatch. */
function printJobIdentity(raw) {
    return JSON.stringify([raw.gcode_file, raw.subtask_name, raw.task_id, raw.subtask_id, raw.job_id]);
}
/**
 * Where each printer's resume record is kept so a restart of this server (a deploy, a crash, a reboot) during a
 * pause can still resume the job it started: BAMBU_RESUME_STATE_DIR, else bambu-printer-mcp/resume in the
 * config home. Resume runs every check on a reloaded record: a fresh paused report naming this exact job, the
 * re-read bytes or its unique name, and a person for an unverified file.
 */
export function defaultResumeStateDir(env = process.env) {
    if (env.BAMBU_RESUME_STATE_DIR)
        return env.BAMBU_RESUME_STATE_DIR;
    const configHome = env.XDG_CONFIG_HOME || path.join(env.HOME || os.homedir(), ".config");
    return path.join(configHome, "bambu-printer-mcp", "resume");
}
/**
 * Where pending HMS-clear confirmations are stored per printer serial so a server
 * restart or a sibling stdio session still requires a physical check on the next
 * print: BAMBU_HMS_CLEAR_STATE_DIR, else bambu-printer-mcp/hms-clear in config home.
 */
export function defaultHmsClearStateDir(env = process.env) {
    if (env.BAMBU_HMS_CLEAR_STATE_DIR)
        return env.BAMBU_HMS_CLEAR_STATE_DIR;
    const configHome = env.XDG_CONFIG_HOME || path.join(env.HOME || os.homedir(), ".config");
    return path.join(configHome, "bambu-printer-mcp", "hms-clear");
}
const UNREADABLE_HMS_CLEAR_SENTINEL = "unknown:unreadable_hms_clear_record";
/**
 * Pending hardware-error clears keyed by printer serial.
 *
 * When backed by a directory, each clear occurrence gets its own unique ID and
 * atomic file `<dir>/<sha256(serial)>/<id>.json`. Preflight captures the exact
 * occurrence tokens it presented to the person, rechecks that no newer
 * occurrence appeared before dispatch, and acknowledges only those exact files
 * (followed by a kernel-atomic non-recursive rmdir). Unreadable/corrupt files
 * and unwritable directories fail closed.
 */
class ClearedErrorRecords {
    constructor(dir) {
        this.dir = dir;
        this.entries = new Map();
    }
    snapshot(serial) {
        if (!this.dir) {
            const list = this.entries.get(serial);
            if (!list?.length)
                return undefined;
            const codes = [...new Set(list.flatMap(item => item.codes))];
            return codes.length ? { codes, tokens: list.map(item => `mem:${item.id}`) } : undefined;
        }
        const codes = new Set();
        const tokens = [];
        for (const item of this.readDir(serial)) {
            for (const code of item.codes)
                codes.add(code);
            tokens.push(item.token);
        }
        if (!codes.size)
            return undefined;
        return { codes: [...codes], tokens };
    }
    get(serial) {
        return this.snapshot(serial)?.codes;
    }
    add(serial, codes) {
        const cleaned = [...new Set(codes.filter((code) => typeof code === "string" && code.length > 0))];
        if (!cleaned.length)
            return;
        const occurrence = { id: randomBytes(8).toString("hex"), codes: cleaned };
        if (!this.dir) {
            const list = this.entries.get(serial) ?? [];
            list.push(occurrence);
            this.entries.set(serial, list);
            return;
        }
        this.saveOccurrence(serial, occurrence);
    }
    set(serial, codes) {
        const cleaned = [...new Set(codes.filter((code) => typeof code === "string" && code.length > 0))];
        if (!cleaned.length) {
            this.delete(serial);
            return;
        }
        this.delete(serial);
        this.add(serial, cleaned);
    }
    /** Remove only the exact occurrence tokens acknowledged in preflight, leaving any newer occurrences intact. */
    acknowledgeTokens(serial, acknowledgedTokens) {
        if (!acknowledgedTokens.length)
            return;
        const ackSet = new Set(acknowledgedTokens);
        const list = this.entries.get(serial);
        if (list) {
            const remaining = list.filter(item => !ackSet.has(`mem:${item.id}`));
            if (remaining.length)
                this.entries.set(serial, remaining);
            else
                this.entries.delete(serial);
        }
        if (!this.dir)
            return;
        const sDir = this.serialDir(serial);
        for (const token of ackSet) {
            if (!token.startsWith("file:"))
                continue;
            const name = token.slice("file:".length);
            // Only remove direct child files inside this serial's state directory.
            if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..")
                continue;
            try {
                rmSync(path.join(sDir, name), { force: true });
            }
            catch { /* best-effort cleanup */ }
        }
        // Kernel-atomic non-recursive rmdir: succeeds only if no concurrent sibling added a file.
        try {
            rmdirSync(sDir);
        }
        catch { /* non-empty or already removed */ }
    }
    delete(serial) {
        const had = this.entries.delete(serial);
        if (this.dir) {
            const sDir = this.serialDir(serial);
            try {
                for (const name of readdirSync(sDir)) {
                    if (name.endsWith(".json")) {
                        try {
                            rmSync(path.join(sDir, name), { force: true });
                        }
                        catch { /* best-effort */ }
                    }
                }
                try {
                    rmdirSync(sDir);
                }
                catch { /* non-empty or already removed */ }
            }
            catch { /* directory absent or unreadable */ }
        }
        return had;
    }
    serialDir(serial) {
        return path.join(this.dir, createHash("sha256").update(serial).digest("hex").slice(0, 32));
    }
    saveOccurrence(serial, occurrence) {
        if (!this.dir)
            return;
        const sDir = this.serialDir(serial);
        const file = path.join(sDir, `${occurrence.id}.json`);
        const temporary = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
        try {
            mkdirSync(sDir, { recursive: true, mode: 0o700 });
            writeFileSync(temporary, JSON.stringify({ version: 1, id: occurrence.id, serial, codes: occurrence.codes }), { mode: 0o600 });
            renameSync(temporary, file);
        }
        catch (error) {
            try {
                rmSync(temporary, { force: true });
            }
            catch { /* ignore cleanup error */ }
            throw new Error(`Could not persist pending HMS clear confirmation for ${serial.replace(/\s+/g, " ")} (${error.message}). ` +
                "No clear command was sent; fix permissions or BAMBU_HMS_CLEAR_STATE_DIR and retry.");
        }
    }
    readDir(serial) {
        if (!this.dir)
            return [];
        const sDir = this.serialDir(serial);
        let names;
        try {
            names = readdirSync(sDir).sort();
        }
        catch (error) {
            if (error?.code === "ENOENT")
                return [];
            // Fail closed if the state directory exists but cannot be read.
            return [{ token: "dir:unreadable", codes: [UNREADABLE_HMS_CLEAR_SENTINEL] }];
        }
        const items = [];
        for (const name of names) {
            if (!name.endsWith(".json"))
                continue;
            const token = `file:${name}`;
            try {
                const saved = JSON.parse(readFileSync(path.join(sDir, name), "utf8"));
                if (saved?.version === 1 && saved.serial === serial && Array.isArray(saved.codes)) {
                    const codes = saved.codes.filter((code) => typeof code === "string" && code.length > 0);
                    if (codes.length) {
                        items.push({ token, codes });
                        continue;
                    }
                }
                items.push({ token, codes: [UNREADABLE_HMS_CLEAR_SENTINEL] });
            }
            catch {
                items.push({ token, codes: [UNREADABLE_HMS_CLEAR_SENTINEL] });
            }
        }
        return items;
    }
}
function isCheckedJob(value) {
    return Boolean(value) && typeof value === "object" && /^[a-f0-9]{64}$/.test(value.sha256 ?? "") &&
        typeof value.remotePath === "string" && value.remotePath !== "" && typeof value.model === "string" &&
        Boolean(value.requirements) && typeof value.requirements === "object" && Array.isArray(value.materials) &&
        typeof value.seenRunning === "boolean" && typeof value.uploadedHere === "boolean" &&
        [value.maxNozzleTemperature, value.maxBedTemperature, value.maxChamberTemperature].every(Number.isFinite);
}
/**
 * The resume record of each printer (keyed host and serial). With a folder, every change is written to that
 * printer's own file (private, replaced atomically) and the file is read the first time the printer is asked
 * about, so a new server process knows the job the previous one started. Without one it lives in memory only.
 */
class ResumeRecords {
    constructor(dir) {
        this.dir = dir;
        this.jobs = new Map();
        this.read = new Set();
    }
    get(key) {
        if (!this.read.has(key)) {
            this.read.add(key);
            const saved = this.dir ? this.readFile(key) : undefined;
            if (saved)
                this.jobs.set(key, saved);
        }
        return this.jobs.get(key);
    }
    set(key, job) {
        this.read.add(key);
        this.jobs.set(key, job);
        this.save(key);
    }
    delete(key) {
        this.read.add(key);
        const had = this.jobs.delete(key);
        this.save(key);
        return had;
    }
    /** Write this printer's record as it is now (or remove its file). A failed write never stops a print or a control. */
    save(key) {
        if (!this.dir)
            return;
        const file = this.file(key);
        const job = this.jobs.get(key);
        try {
            if (!job) {
                rmSync(file, { force: true });
                return;
            }
            mkdirSync(this.dir, { recursive: true, mode: 0o700 });
            const temporary = `${file}.${process.pid}.tmp`;
            writeFileSync(temporary, JSON.stringify({ version: 1, key, job }), { mode: 0o600 });
            renameSync(temporary, file);
        }
        catch (error) {
            console.error(`Could not save the resume record for ${key.replace("\n", " ")}: ${error.message}. Resume still works until this server restarts.`);
        }
    }
    file(key) {
        return path.join(this.dir, `${createHash("sha256").update(key).digest("hex").slice(0, 32)}.json`);
    }
    readFile(key) {
        try {
            const saved = JSON.parse(readFileSync(this.file(key), "utf8"));
            return saved?.version === 1 && saved.key === key && isCheckedJob(saved.job) ? saved.job : undefined;
        }
        catch {
            return undefined;
        }
    }
}
const ACTIVE_JOB_STATES = new Set(["PREPARE", "SLICING", "RUNNING", "PAUSE"]);
/** Reports after which a started job can no longer be resumed. */
const ENDED_JOB_STATES = new Set(["FINISH", "FAILED", "IDLE"]);
const jobStem = (value) => path.posix.basename(value.replace(/\\/g, "/")).replace(/(?:\.gcode)?\.3mf$|\.gcode$/i, "");
const reportedJobNames = (raw) => [raw.gcode_file, raw.subtask_name].filter((value) => typeof value === "string" && value.trim() !== "");
/** Whether a report names the job stored at remotePath (subtask_name for projects, gcode_file for raw G-code). */
function reportsJob(raw, remotePath) {
    return reportedJobNames(raw).some(value => jobStem(value) === jobStem(remotePath));
}
function lookupHmsText(entry, serial) {
    if (!entry)
        return undefined;
    if (typeof entry === "string")
        return entry;
    const prefix = serial.trim().toUpperCase().slice(0, 3);
    return entry[prefix] ?? entry["*"];
}
function formatHmsCode(hex) {
    return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12)}`;
}
function normalizeTrayColor(raw) {
    if (typeof raw !== "string")
        return undefined;
    const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(raw.trim());
    return m ? `#${m[1].toUpperCase()}` : undefined;
}
/**
 * Compact summary fields for `get_printer_status({ compact: true })`:
 * HMS (including hidden notices), print_error, and loaded/active trays
 * without the full raw MQTT payload.
 */
export function summarizeCompactStatusExtras(data, serial, model) {
    const normalizedModel = normalizeModel(model) ?? "";
    const rawPrintError = finiteNumber(data.print_error);
    const printErrorValid = rawPrintError !== undefined && Number.isInteger(rawPrintError) && rawPrintError >= 0 && rawPrintError <= 0xffffffff;
    const printErrorNum = printErrorValid ? rawPrintError : null;
    const printErrorHex = printErrorNum ? printErrorNum.toString(16).toUpperCase().padStart(8, "0") : undefined;
    const printErrorMessage = printErrorHex ? lookupHmsText(PRINT_ERROR_MESSAGES[printErrorHex], serial) : undefined;
    const hmsKnown = Array.isArray(data.hms);
    const hms = hmsKnown
        ? data.hms.map((rawEntry) => {
            const parsed = hmsCode(rawEntry);
            if (!parsed)
                return { raw: rawEntry };
            const hidden = normalizedModel ? isHiddenNotice(serial, normalizedModel, parsed) : false;
            const message = lookupHmsText(HMS_MESSAGES[parsed.hex], serial);
            return {
                code: formatHmsCode(parsed.hex),
                severity: parsed.severity,
                ...(message ? { message } : {}),
                ...(hidden ? { hidden: true } : {}),
            };
        })
        : null;
    const active = activeFeed(data, model);
    const dual = normalizedModel ? isDualNozzleModel(normalizedModel) : (Array.isArray(data.device?.extruder?.info) && data.device.extruder.info.length > 1);
    const rack = normalizedModel === "h3c";
    const trays = [];
    for (const { amsId: unitId, trayId: localId, slot, tray, present } of amsTrayRows(data.ams, rack)) {
        const isActive = Boolean(active && !active.external && active.slot === slot);
        const reading = tray ? trayReading(data.ams, unitId, localId, hasSpoolTag(tray)) : false;
        const material = !reading && typeof tray?.tray_type === "string" ? tray.tray_type.trim() : "";
        if (!isActive && (present === false || (!material && !reading)))
            continue;
        const color = !reading ? normalizeTrayColor(tray?.tray_color) : undefined;
        const remain = !reading ? finiteNumber(tray?.remain) : undefined;
        const label = unitId === AMS_3H ? h3cTrayLabel(slot) : bambuTrayLabel(unitId, localId);
        trays.push({
            slot,
            label,
            ...(material ? { material } : {}),
            ...(color ? { color } : {}),
            ...(remain !== undefined && remain >= 0 ? { remain } : {}),
            ...(reading ? { reading: true } : {}),
            ...(isActive ? { active: true } : {}),
        });
    }
    const virtualTrays = [];
    if (Array.isArray(data.vir_slot) && data.vir_slot.length > 0) {
        for (const vt of data.vir_slot) {
            const id = trayIdNumber(vt?.id);
            if (id === undefined)
                continue;
            if (normalizedModel === "h3c" && !isH3cExternal(id))
                continue;
            const slot = !dual && normalizedModel !== "h3c" && (id === 254 || id === 255) ? 254 : id;
            const label = normalizedModel === "h3c" ? h3cTrayLabel(slot)
                : !dual ? "External" : slot === 255 ? "Right external" : slot === 254 ? "Left external" : `External ${slot}`;
            virtualTrays.push({ slot, label, tray: vt });
        }
    }
    else if (data.vt_tray && typeof data.vt_tray === "object") {
        const slot = dual && active?.external && (active.slot === 254 || active.slot === 255) ? active.slot : 254;
        const label = !dual ? "External" : slot === 255 ? "Right external" : "Left external";
        virtualTrays.push({ slot, label, tray: data.vt_tray });
    }
    for (const { slot, label, tray } of virtualTrays) {
        const isActive = Boolean(active && active.external && active.slot === slot);
        const material = typeof tray?.tray_type === "string" ? tray.tray_type.trim() : "";
        if (!isActive && !material && !hasSpoolTag(tray))
            continue;
        const color = normalizeTrayColor(tray?.tray_color);
        const remain = finiteNumber(tray?.remain);
        trays.push({
            slot,
            label,
            external: true,
            ...(material ? { material } : {}),
            ...(color ? { color } : {}),
            ...(remain !== undefined && remain >= 0 ? { remain } : {}),
            ...(isActive ? { active: true } : {}),
        });
    }
    return {
        print_error: printErrorNum,
        ...(!printErrorValid ? { print_error_unknown: true } : {}),
        ...(printErrorHex ? { print_error_hex: printErrorHex } : {}),
        ...(printErrorMessage ? { print_error_message: printErrorMessage } : {}),
        hms,
        ...(!hmsKnown ? { hms_unknown: true } : {}),
        trays,
    };
}
/** What a resume needs to know about a started file (filePath, the inspected snapshot): its bytes, printed plate, limits and used materials. */
export async function checkedFile(inspection, filePath, preloadedArchive) {
    const used = inspection.usedFilamentPositions.map(position => inspection.materials[position]).filter(Boolean);
    let plate;
    let expected;
    const plateNumber = /^Metadata\/plate_(\d+)\.gcode$/i.exec(inspection.plateInternalPath ?? "");
    if (plateNumber && /\.3mf$/i.test(filePath)) {
        const archive = preloadedArchive ?? (await inspectSafe3mfFile(filePath)).archive;
        const bytes = await archive.read(inspection.plateInternalPath);
        if (bytes) {
            plate = { index: Number(plateNumber[1]), sha256: createHash("sha256").update(bytes).digest("hex") };
            if (bytes.length <= 64 * 1024 * 1024)
                expected = geometryFromGcode(bytes.toString("utf8"));
        }
    }
    else if (!/\.3mf$/i.test(filePath)) {
        expected = await geometryFromFile(filePath);
    }
    return {
        sha256: inspection.sha256, ...(plate ? { plate } : {}), ...(expected ? { expected } : {}), model: inspection.model,
        maxNozzleTemperature: inspection.maxNozzleTemperature, maxBedTemperature: inspection.maxBedTemperature, maxChamberTemperature: inspection.maxChamberTemperature,
        materials: [...new Set(used.length ? used : inspection.materials)],
    };
}
/**
 * Where a printer keeps the plate G-code it extracted from a project to print
 * it. A P1S removes the uploaded 3MF once it starts and keeps
 * cache/<name>_plate_<n>.gcode, byte-identical to the 3MF's
 * Metadata/plate_<n>.gcode (checked on a P1S for project_file and legacy
 * .gcode.3mf jobs).
 */
function extractedPlatePath(remotePath, index) {
    const directory = path.posix.dirname(remotePath);
    const stem = path.posix.basename(remotePath).replace(/(?:\.gcode)?\.3mf$/i, "");
    return `${directory === "." ? "" : `${directory}/`}${stem}_plate_${index}.gcode`;
}
/** The name counterpart_print_progress reports for the job: subtask_name, else the G-code file's basename. */
function reportedJobName(raw) {
    const subtask = typeof raw.subtask_name === "string" ? raw.subtask_name.trim() : "";
    if (subtask)
        return subtask;
    return typeof raw.gcode_file === "string" ? path.posix.basename(raw.gcode_file.replace(/\\/g, "/").replace(/^\d+:/, "")) || undefined : undefined;
}
// H3C exposes its USB drive through FTPS. Studio's internal storage path is a
// different protocol (PrintJob.cpp, v02.09.02.65). Decide before any upload.
function h3cPrintStorage(raw) {
    if (mqttSignatureRequired(raw) === true)
        throw new PrinterRefusal("printer-not-ready", "H3C authorization control is active. Direct LAN printing requires LAN Only and Developer Mode. No print was sent.");
    const storage = reportedExternalStorageState(raw);
    if (storage === undefined) {
        // Retain FTPS for older reports without storage fields. Never infer eMMC
        // support or a ready drive if the storage report disappears mid-flight.
        if (!("sdcard" in raw || "home_flag" in raw || "aux" in raw))
            return "unreported";
        throw new PrinterRefusal("printer-not-ready", "Could not read the H3C USB storage state.");
    }
    if (storage === "normal")
        return "usb";
    if (storage !== "none")
        throw new PrinterRefusal("printer-not-ready", "H3C USB storage is read-only or abnormal. Check the drive before printing.");
    if (!internalPrintingSupported(raw))
        throw new PrinterRefusal("printer-not-ready", "H3C reports no ready USB drive and internal printing could not be verified.");
    return "internal";
}
// The plate can deliberately use a substitute for its project filament. Bind the
// actual selected trays by value before any confirmation or upload can yield.
export function rackSpools(raw, job) {
    const spools = new Map();
    for (const [index, { tray }] of h3cFeeds(raw, job)) {
        const rgb = typeof tray.tray_color === "string"
            ? /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(tray.tray_color.trim())?.[1].toUpperCase()
            : undefined;
        spools.set(index, { filamentId: tray.tray_info_idx, rgb });
    }
    return spools;
}
export function checkRackSpools(fresh, expected) {
    for (const [index, spool] of expected) {
        const actual = fresh.get(index);
        if (!actual || actual.filamentId !== spool.filamentId || (spool.rgb !== undefined && actual.rgb !== spool.rgb)) {
            throw new Error(`The ${h3cTrayLabel(index)} spool changed or could not be verified. Check the loaded spools and choose again.`);
        }
    }
    if (fresh.size !== expected.size)
        throw new Error("The mapped H3C spools changed. Check the loaded spools and choose again.");
}
export { cameraFrameParser } from "./camera-wire.js";
export class BambuImplementation {
    constructor(confirm, options = {}) {
        this.confirm = confirm;
        this.flightRecords = new FlightRecords();
        this.cameraStreams = new CameraStreams();
        /** In-flight counterpart_print_progress reads, one per printer. */
        this.progressReads = new Map();
        /** FFmpeg binaries known on this host to reject `-tls_verify` on RTSPS. */
        this.ffmpegWithoutTlsVerify = new Set();
        this.checkedJobs = new ResumeRecords(options.resumeStateDir);
        this.clearedErrors = new ClearedErrorRecords(options.hmsClearStateDir);
        this.printerStore = new BambuClientStore((host, serial, report) => this.observeReport(host, serial, report), options.mqttTarget);
    }
    /**
     * Ask a person through MCP elicitation, only for a physical check or a prompt with
     * requiredBecause (why a person must accept it). Ordinary print, heating and resume
     * starts do not ask: the client's own button is the yes, and the printer runs its
     * own checks.
     */
    async confirmHardwareAction(message, physicalCheck = false, requiredBecause) {
        if (!physicalCheck && requiredBecause === undefined)
            return;
        if (!this.confirm) {
            throw new Error("Hardware safety confirmation is unavailable. Use an MCP client with elicitation support. No command was sent." + (requiredBecause ? ` ${requiredBecause}` : ""));
        }
        if (!(await this.confirm(message))) {
            throw new Error("Hardware safety confirmation was declined or cancelled in the MCP client. No command was sent. " + (physicalCheck
                ? "This confirmation covers a physical check at the printer and always needs a person to accept it."
                : requiredBecause ?? "Some clients decline prompts automatically, for example in a non-interactive permission mode."));
        }
    }
    finishedJobIdentity(status) {
        const raw = status.raw;
        return raw.gcode_state === "FINISH" || (isCancelledJob(raw, String(status.model ?? "")) || isFinishedIdleJob(raw, String(status.model ?? "")))
            ? printJobIdentity(raw)
            : undefined;
    }
    /**
     * Record the current job and notices during preflight so a changed printer state
     * is detected before dispatch.
     */
    async confirmPrintPreflight(serial, status, inspection, job = inspection) {
        const rack = inspection.model === "h3c" ? { job, spools: rackSpools(status.raw, job) } : undefined;
        const finishedJob = this.finishedJobIdentity(status);
        const clearedSnapshot = this.clearedErrors.snapshot(serial);
        const cleared = clearedSnapshot?.codes;
        const notices = hiddenHmsNotices(status?.raw, serial, inspection.model);
        const unchipped = unchippedNozzles(status?.raw);
        await this.confirmHardwareAction(`Start a checked print on ${inspection.model.toUpperCase()} (${serial})? Nozzles: ${inspection.nozzleDiameters.join(", ")} mm. ` +
            `Materials: ${inspection.materials.join(", ")}. Peak targets: nozzle ${inspection.maxNozzleTemperature}°C, bed ${inspection.maxBedTemperature}°C, chamber ${inspection.maxChamberTemperature}°C. ` +
            `File SHA-256: ${inspection.sha256}. Confirm the physical spool labels.` +
            (status.raw.gcode_state === "FAILED" && finishedJob !== undefined ? " The previous job reports FAILED; the current printer report meets the checked idle and error requirements. No error-reset command is sent." : "") +
            (cleared ? ` Hardware codes submitted for clearing: ${cleared.map(describeHmsKey).join(", ")}. Confirm their physical causes have been resolved.` : "") +
            (notices.length ? ` The printer also reports ${notices.join(", ")}, which Bambu lists for this model without text and never shows as a fault; ` +
                `${notices.length === 1 ? "it does" : "they do"} not block printing.` : "") +
            (unchipped.length ? ` Printer ${unchipped.length === 1 ? `nozzle ${unchipped[0]} reports` : `nozzles ${unchipped.join(" and ")} report`} no identity chip, ` +
                `so ${unchipped.length === 1 ? "its" : "their"} diameter and type are the printer's configured settings; confirm they match the installed ${unchipped.length === 1 ? "hotend" : "hotends"}.` : ""), !!cleared);
        return { finishedJob, serial, model: inspection.model, notices, ...(clearedSnapshot ? { clearedTokens: clearedSnapshot.tokens } : {}), ...(rack ? { rack } : {}) };
    }
    /** Recheck the finished job, selected rack spools, pending HMS clears and any hidden HMS notices before upload and dispatch. */
    assertPrintPreflight(status, preflight) {
        const current = this.finishedJobIdentity(status);
        if ((preflight.finishedJob !== undefined && printJobIdentity(status.raw) !== preflight.finishedJob)
            || (current !== undefined && preflight.finishedJob === undefined)) {
            throw new Error("Printer job changed during preflight. Review the current printer status and retry.");
        }
        if (preflight.rack) {
            const fresh = rackSpools(status.raw, preflight.rack.job);
            checkRackSpools(fresh, preflight.rack.spools);
        }
        const currentCleared = this.clearedErrors.snapshot(preflight.serial);
        if (currentCleared?.tokens.length) {
            const acknowledged = new Set(preflight.clearedTokens ?? []);
            if (currentCleared.tokens.some(token => !acknowledged.has(token))) {
                throw new Error(`New hardware error clears were recorded during preflight (${currentCleared.codes.map(describeHmsKey).join(", ")}). ` +
                    "Confirm their physical causes have been resolved before starting the print.");
            }
        }
        // An X2D raises its hidden camera notice about 15 seconds after boot, so it
        // can appear after the preflight. Never pass a notice the preflight did not name.
        const unnamed = hiddenHmsNotices(status?.raw, preflight.serial, preflight.model).filter(notice => !preflight.notices.includes(notice));
        if (unnamed.length) {
            throw new Error(`Printer reported ${unnamed.join(", ")} after the print confirmation. ` +
                "Bambu hides it and it does not block printing, but it was not named when you confirmed; start the print again to review it.");
        }
    }
    async getPrinter(host, serial, token) {
        return this.printerStore.getPrinter(host, serial, token);
    }
    /**
     * Internal handoff from a successful inspected transport; never exposed as
     * an MCP tool. uploadedHere is false for the plug-in routes, where Bambu's
     * plug-in or cloud put the file on the printer at a path this server has not
     * verified: a resume then re-reads it if it can and otherwise matches the
     * unique name, as KAN-216 does for firmware that cannot download a file.
     */
    /** At the existing send-authorization boundary: record evidence even if the reply/helper is lost. */
    recordFlightDispatch(host, serial, remotePath, requirements, file) {
        this.flightRecords.begin(flightKey(host, serial), { sha256: file.sha256, jobName: remotePath, mapping: requirements.amsMapping, materials: file.materials, plate: file.plate, expected: file.expected });
    }
    recordCheckedJob(host, serial, remotePath, requirements, file, uploadedHere = true, acknowledgedClearedTokens) {
        if (!/^[a-f0-9]{64}$/.test(file?.sha256 ?? ""))
            throw new Error("A started job needs the SHA-256 of its inspected bytes.");
        // A person may replace a spool that runs out, so the ones chosen at the start don't hold back a resume.
        const { expectedSpools: _spools, autoMatched: _matched, ...resumable } = requirements;
        this.checkedJobs.set(`${host}\n${serial}`, {
            ...structuredClone(file), remotePath, requirements: structuredClone(resumable), seenRunning: false, uploadedHere,
        });
        if (!this.flightRecords.accept(flightKey(host, serial), remotePath)) {
            this.recordFlightDispatch(host, serial, remotePath, requirements, file);
            this.flightRecords.accept(flightKey(host, serial), remotePath);
        }
        if (acknowledgedClearedTokens?.length) {
            this.clearedErrors.acknowledgeTokens(serial, acknowledgedClearedTokens);
        }
    }
    /** Feed one merged report to the resume record (internal; the client store calls it for every report). */
    observeReport(host, serial, raw) {
        if (raw)
            this.flightRecords.observe(flightKey(host, serial), raw);
        const key = `${host}\n${serial}`;
        const checked = this.checkedJobs.get(key);
        if (!checked || !raw || typeof raw.gcode_state !== "string")
            return;
        const state = raw.gcode_state.toUpperCase();
        if (ACTIVE_JOB_STATES.has(state) && reportsJob(raw, checked.remotePath)) {
            if (!checked.seenRunning) {
                checked.seenRunning = true;
                this.checkedJobs.save(key);
            }
            return;
        }
        if (checked.seenRunning && (ENDED_JOB_STATES.has(state) || (ACTIVE_JOB_STATES.has(state) && reportedJobNames(raw).length > 0))) {
            this.checkedJobs.delete(key);
        }
    }
    validateLoadedGcodeState(status, inspection) {
        if (inspection.model === "h3c" || normalizeModel(status.model) === "h3c")
            throw new Error("H3C requires a matching sliced 3MF project with AMS-3H mappings. Use print_3mf.");
        const usedMaterials = inspection.usedFilamentPositions.map(position => inspection.materials[position]);
        if (new Set(usedMaterials).size !== 1)
            throw new Error("gcode_file printing cannot verify physical changes between different materials. Use a mapped .3mf project.");
        const loaded = manualHeatingRequirements(status, inspection.model, inspection.nozzleDiameters[0], usedMaterials[0]);
        const mapping = Array(inspection.materials.length).fill(-1);
        inspection.usedFilamentPositions.forEach(position => { mapping[position] = loaded.amsMapping?.[0] ?? 254; });
        const requirements = { ...inspection, useAMS: loaded.useAMS, amsMapping: mapping, usedNozzleIndices: loaded.usedNozzleIndices, requireLoadedFilament: true };
        validatePrinterState(status, requirements);
        return requirements;
    }
    async resolveProjectFileMetadata(localThreeMfPath, plateIndex, inspectedPlatePath, preloadedArchive) {
        const archive = preloadedArchive ?? (await inspectSafe3mfFile(localThreeMfPath)).archive;
        const expectedEntryName = `Metadata/plate_${(plateIndex ?? 0) + 1}.gcode`;
        if (inspectedPlatePath !== undefined && inspectedPlatePath !== expectedEntryName) {
            throw new Error("Inspected plate path does not match the requested print plate.");
        }
        const targetName = inspectedPlatePath ?? expectedEntryName;
        const gcodeBuffer = await archive.read(targetName);
        if (!gcodeBuffer) {
            throw new Error(`Selected inspected plate ${expectedEntryName} is not present in 3MF. Re-slice that plate.`);
        }
        const md5 = createHash("md5").update(gcodeBuffer).digest("hex");
        // Project filament count: parse the gcode header line
        // `; filament_colour = #FFFFFF;#FF911A80;#DCF478;#DCF478`
        // This is the authoritative source -- it always reflects the slicer's
        // project filament list length. We only scan the first ~32KB of the
        // gcode to keep this cheap even on large plates.
        let projectFilamentCount = 1;
        const head = gcodeBuffer.subarray(0, 32 * 1024).toString("utf8");
        const colourLine = head.match(/;\s*filament_colour\s*=\s*([^\n\r]+)/i);
        if (colourLine) {
            projectFilamentCount = colourLine[1].split(";").filter((s) => s.trim()).length;
        }
        else {
            // Fallback: count filament_ids header entries.
            const idsLine = head.match(/;\s*filament_ids\s*=\s*([^\n\r]+)/i);
            if (idsLine) {
                projectFilamentCount = idsLine[1].split(";").filter((s) => s.trim()).length;
            }
        }
        // Used filament positions: from Metadata/plate_<n>.json.filament_ids.
        // These are 0-based positions into the project filament list that the
        // selected plate actually consumes.
        let usedFilamentPositions = [];
        const plateJsonName = targetName.replace(/\.gcode$/i, ".json");
        const plateJsonBytes = await archive.read(plateJsonName);
        if (plateJsonBytes) {
            try {
                const json = JSON.parse(plateJsonBytes.toString("utf8"));
                if (Array.isArray(json.filament_ids)) {
                    usedFilamentPositions = json.filament_ids
                        .filter((n) => Number.isInteger(n))
                        .map((n) => n);
                }
            }
            catch {
                // tolerate malformed plate_N.json -- caller can pass amsMapping directly
            }
        }
        if (usedFilamentPositions.length === 0)
            usedFilamentPositions = [0];
        return {
            plateFileName: path.posix.basename(targetName),
            plateInternalPath: targetName,
            md5,
            projectFilamentCount,
            usedFilamentPositions,
        };
    }
    /** Never send accessory changes to an unverified model, even with stale saved settings. */
    async verifyControlTarget(host, serial, token, conventionalAms = false) {
        assertSupportedTarget(serial);
        const status = await this.getSafetyStatus(host, serial, token);
        assertNotStatusOnly(status.model);
        if (conventionalAms && normalizeModel(status.model) === "h3c")
            throw new Error("H3C AMS-3H does not support conventional AMS slot commands here.");
        if (!normalizeModel(status.model))
            throw new Error("Cannot verify this printer for a control change.");
    }
    async controlPrinter(host, serial, token, conventionalAms = false) {
        await this.verifyControlTarget(host, serial, token, conventionalAms);
        return this.getPrinter(host, serial, token);
    }
    /** Safety reads never use the display cache or configured-serial model inference. */
    async getSafetyStatus(host, serial, token) {
        const status = await readFreshPrinterStatus(await this.getPrinter(host, serial, token), serial);
        // Its trays may have arrived any time after the request, so that is the only time they are sure to follow.
        stampSpoolReport(status.raw, status.observation.requestedAt);
        return status;
    }
    /**
     * The merged MQTT report for counterpart_print_progress and when it arrived.
     * On a held session it comes from the cache with no printer traffic. PushAll
     * is sent only to fill a cold cache, or at most once per STALE_REPORT_MS when
     * the printer has been quiet for longer than that (P1-series firmware lags
     * when asked often). The whole read, connection and publish included, is
     * bounded by timeoutMs: the MQTT connect to an unreachable printer keeps
     * retrying, so it must not hold the call. Then the result is null, or a stale
     * report that could not be refreshed in time. Display data only; safety
     * checks use getSafetyStatus.
     */
    async readProgressReport(host, serial, token, timeoutMs = 8000) {
        const cached = this.printerStore.getCachedReportWithTime(host, serial, token);
        const warm = cached !== null && typeof cached.raw.gcode_state === "string";
        if (warm && Date.now() - cached.receivedAt <= STALE_REPORT_MS)
            return cached;
        // One first read or refresh per printer at a time. Callers that gave up share
        // it, so a printer that comes back gets one PushAll, not one per expired poll.
        const key = getPrinterKey(host, serial, token);
        let read = this.progressReads.get(key);
        if (!read) {
            if (warm && !this.printerStore.claimRefresh(host, serial, token, STALE_REPORT_MS))
                return cached;
            const started = warm ? this.refreshProgressReport(host, serial, token, cached) : this.firstProgressReport(host, serial, token);
            read = started.finally(() => { if (this.progressReads.get(key) === read)
                this.progressReads.delete(key); });
            read.catch(() => { });
            this.progressReads.set(key, read);
        }
        const latest = () => warm ? this.printerStore.getCachedReportWithTime(host, serial, token) : null;
        let timer;
        const expired = new Promise(resolve => { timer = setTimeout(() => resolve(null), timeoutMs); });
        try {
            return (await Promise.race([read, expired])) ?? latest();
        }
        catch {
            return latest();
        }
        finally {
            clearTimeout(timer);
        }
    }
    async firstProgressReport(host, serial, token) {
        const printer = await this.getPrinter(host, serial, token);
        // The printer may already have pushed its full status while connecting.
        if (typeof this.printerStore.getCachedReportWithTime(host, serial, token)?.raw.gcode_state !== "string") {
            try {
                await requestStatusUpdate(printer);
            }
            catch { /* the printer pushes on its own too */ }
        }
        this.printerStore.assertCurrent(printer);
        await this.printerStore.waitForInitialReport(host, serial, token, 4000);
        this.printerStore.assertCurrent(printer);
        // A connected printer whose report still lacks gcode_state is busy, not offline.
        return this.printerStore.getCachedReportWithTime(host, serial, token);
    }
    async refreshProgressReport(host, serial, token, cached) {
        try {
            const printer = await this.getPrinter(host, serial, token);
            await requestStatusUpdate(printer);
            this.printerStore.assertCurrent(printer);
            await this.printerStore.waitForUpdateSince(host, serial, token, cached.receivedAt, 2000);
            this.printerStore.assertCurrent(printer);
        }
        catch {
            // A failed refresh leaves the cached report, which still carries its own time.
        }
        return this.printerStore.getCachedReportWithTime(host, serial, token);
    }
    async getStatus(host, serial, token, options = {}) {
        try {
            const printer = await this.getPrinter(host, serial, token);
            const beforePush = this.printerStore.getCachedReportWithTime(host, serial, token)?.receivedAt;
            try {
                await requestStatusUpdate(printer);
            }
            catch (error) {
                console.warn("PushAllCommand failed, continuing with cached status", error);
            }
            this.printerStore.assertCurrent(printer);
            const cachedData = await this.printerStore.waitForInitialReport(host, serial, token, 4000, beforePush);
            this.printerStore.assertCurrent(printer);
            const receivedAt = this.printerStore.getCachedReportWithTime(host, serial, token)?.receivedAt;
            const stale = beforePush !== undefined && (receivedAt === undefined || receivedAt <= beforePush);
            const data = cachedData && Object.keys(cachedData).length > 0
                ? cachedData
                : printer.data;
            const ctcTemperature = data.device?.ctc?.info?.temp;
            // CTC packs the current temperature in the low 16 bits and the target in the high 16 bits.
            const chamberTemperature = typeof ctcTemperature === "number" && Number.isInteger(ctcTemperature) && ctcTemperature >= 0 && ctcTemperature <= 0xffffffff
                ? ctcTemperature & 0xffff
                : data.chamber_temper || data.frame_temper || 0;
            const model = reportDisplayModel(data, serial, MODEL_IDS, SERIAL_MODELS);
            // Display only. Print checks use the fresh rack and AMS fields directly.
            const displayModel = normalizeModel(model) ?? statusOnlyModel(model);
            const toolRack = displayModel === "h3c" || displayModel === "p3c"
                ? decodeToolRack(data, displayModel)
                : undefined;
            // V2 extruder temperatures (src/printers/extruders.ts). Display only: never safety evidence.
            const activeNozzle = activeNozzleTemperature(data);
            const nozzles = nozzleTemperatures(data);
            const signatureRequired = mqttSignatureRequired(data);
            const camera = displayModel === "h3c" ? liveCamera(data) : undefined;
            const base = {
                ...(camera ? { camera } : {}),
                status: data.gcode_state || "UNKNOWN",
                ...(receivedAt !== undefined ? { observedAt: new Date(receivedAt).toISOString() } : {}),
                ...(stale ? { stale: true } : {}),
                connected: true,
                temperatures: {
                    nozzle: activeNozzle ?? {
                        actual: data.nozzle_temper || 0,
                        target: data.nozzle_target_temper || 0,
                    },
                    ...(nozzles ? { nozzles } : {}),
                    bed: {
                        actual: data.bed_temper || 0,
                        target: data.bed_target_temper || 0,
                    },
                    chamber: chamberTemperature,
                },
                print: {
                    filename: data.subtask_name || data.gcode_file || "None",
                    progress: data.mc_percent || 0,
                    timeRemaining: data.mc_remaining_time || 0,
                    currentLayer: data.layer_num || 0,
                    totalLayers: data.total_layer_num || 0,
                },
                ...(toolRack ? { toolRack } : {}),
                ...(signatureRequired !== undefined ? { mqttSignatureRequired: signatureRequired } : {}),
                model,
                serial,
            };
            if (options.compact) {
                return {
                    ...base,
                    ...summarizeCompactStatusExtras(data, serial, model),
                };
            }
            return {
                ...base,
                ams: data.ams || null,
                raw: data,
            };
        }
        catch (error) {
            console.error(`Failed to get Bambu status for ${serial}:`, error);
            return { status: "error", connected: false, error: error.message };
        }
    }
    async print3mf(host, serial, token, options) {
        assertDirectPrintSupported(options.bambuModel, serial);
        return withPrinterOperation(host, serial, assertActive => withPrintSnapshot(options.filePath, filePath => this.print3mfPrepared(host, serial, token, { ...options, filePath }, assertActive)));
    }
    async print3mfPrepared(host, serial, token, options, assertActive) {
        const model = normalizeModel(options.bambuModel);
        if (!model)
            throw new Error("A supported bambuModel is required before printing.");
        if (!options.filePath.toLowerCase().endsWith(".3mf")) {
            throw new Error("print3mf requires a .3mf input file.");
        }
        // Normalise remote filename: collapse double-extension artifacts like
        // "Cube.gcode.3mf.gcode.3mf" -> "Cube.gcode.3mf" so firmware can identify
        // the container format from the extension.
        let remoteFileName = uniquePrintName(options.filePath);
        remoteFileName = remoteFileName.replace(/\.gcode\.3mf\.gcode\.3mf$/i, ".gcode.3mf");
        // H2-series printers land files at the FTP root and reference them via ftp:///<name>.
        // A1 and A1 mini use SD root/project_file (reported on A1 firmware 01.08.01.00 and
        // A1 mini firmware 01.09.00.00, #209).
        // P1/X1 retain their legacy cache/gcode_file route.
        // P2S keeps the /cache/<name> upload but only accepts the H2-style
        // project_file command, referenced via ftp:///cache/<name> (verified on
        // P2S firmware 01.02.00.00; file:///sdcard/... fails with ERROR STATE).
        const isH2 = isH2Series(options.bambuModel, serial);
        const isP2S = serial.startsWith("22E") || isP2SModelName(options.bambuModel);
        const isA1 = model === "a1" || model === "a1mini";
        const rack = model === "h3c";
        const usesH2ProjectFile = isH2 || isP2S || rack;
        if (rack && !options.amsMapping?.length && !options.amsSlots?.length)
            throw new Error("H3C printing requires an explicit AMS-3H mapping, or a dock external spool mapping.");
        const remoteProjectPath = isH2 || isA1 || rack ? remoteFileName : `cache/${remoteFileName}`;
        const remoteUploadPath = `/${remoteProjectPath}`;
        const projectUrl = rack ? `ftp://${remoteProjectPath}` : usesH2ProjectFile
            ? `ftp:///${remoteProjectPath}`
            : `file:///sdcard/${remoteProjectPath}`;
        const inspection = await inspectPrintFile(options.filePath, {
            model, nozzleDiameters: options.nozzleDiameters, plateIndex: options.plateIndex ?? 0, bedType: options.bedType, bedTypeSource: options.bedTypeSource,
        });
        if (inspection.manufacturing_report?.verdict === "refused") {
            throw new Error(inspection.manufacturing_report.summary || "Refused to print: sliced file contains an isolated floating extrusion.");
        }
        const { archive: snapshotArchive } = await inspectSafe3mfFile(options.filePath);
        const resumeFile = await checkedFile(inspection, options.filePath, snapshotArchive);
        // The options Bambu Studio's Send dialog would send; explicit ones win.
        const caller = {
            bedLeveling: options.bedLeveling, flowCalibration: options.flowCalibration,
            vibrationCalibration: options.vibrationCalibration, layerInspect: options.layerInspect,
            autoBedLeveling: options.autoBedLeveling, autoFlowCali: options.autoFlowCali,
            autoOffsetCali: options.autoOffsetCali, extruderCaliManualMode: options.extruderCaliManualMode,
        };
        const studio = resolveStudioPrintOptions(model, caller, { plate: inspection });
        const projectMetadata = await this.resolveProjectFileMetadata(options.filePath, options.plateIndex, inspection.plateInternalPath, snapshotArchive);
        // Send project_file command via bambu-node MQTT (bypasses bambu-js
        // hardcoded use_ams=true and missing ams_mapping support)
        const md5 = projectMetadata.md5;
        if (options.md5 !== undefined && options.md5 !== md5)
            throw new Error("Provided checksum does not match the inspected plate G-code.");
        // Build AMS mapping.
        //
        // Convention: position = project-level filament index, value = absolute
        // tray index (0-3 = AMS 0 trays, 4-7 = AMS 1, 8-11 = AMS 2, 128+ = AMS-HT,
        // 254 = external spool, -1 = unused). Required on AMS-equipped printers
        // even when you think "no AMS" -- firmware looks up the mapping table
        // whenever the 3MF declares filaments, and a missing/invalid mapping
        // fails with 0700-8012-032015 "Failed to get AMS mapping table".
        //
        // For H2-series the array length MUST equal the project-level filament
        // count declared by the slicer (parsed from the gcode header's
        // `filament_colour` list). For P1/A1/X1 we pad to length 5 per the
        // historical bambu-js behavior.
        //
        // Caller ergonomics: callers typically know only "I want to pull this
        // print's filaments from these AMS slots" in the order the plate uses
        // them. We expose `amsSlots` for that -- one entry per position in
        // `plate_N.json.filament_ids` -- and expand to a full project-level
        // array here. `amsMapping` is the raw escape hatch (takes precedence
        // when both are supplied).
        // Dual-nozzle printers address two external spools: 254 feeds the left/deputy
        // nozzle and 255 the right/main nozzle (Bambu Studio VIRTUAL_TRAY_DEPUTY_ID /
        // VIRTUAL_TRAY_MAIN_ID). Single-nozzle printers keep 254 as the only external tray.
        const dualNozzle = isDualNozzleModel(model);
        const externalTrays = dualNozzle ? [254, 255] : [254];
        const validateTrayValue = (v, label) => {
            if (rack) {
                if (v !== -1 && (typeof v !== "number" || !isH3cFeed(v)))
                    throw new Error(`${label} values must be in ${describeAmsTrayRange({ ams3h: true })}.`);
                return;
            }
            if (!Number.isInteger(v) ||
                v < -1 ||
                (v > 15 && v < 128) ||
                v > (dualNozzle ? 255 : 254)) {
                throw new Error(`${label} values must be integers in ${describeAmsTrayRange({ dualNozzle })}; got ${v}`);
            }
        };
        let baseMapping;
        if (options.amsMapping && options.amsMapping.length > 0) {
            for (const v of options.amsMapping)
                validateTrayValue(v, "ams_mapping");
            // Bambu Studio sends a tray only for the filaments the plate prints and -1 for every other project filament
            // (SelectMachineDialog::get_ams_mapping_result, SelectMachine.cpp:1463-1500): so does this route.
            baseMapping = studioAmsMapping(options.amsMapping, inspection.usedFilamentPositions);
        }
        else if (options.amsSlots && options.amsSlots.length > 0) {
            for (const v of options.amsSlots)
                validateTrayValue(v, "amsSlots");
            const positions = projectMetadata.usedFilamentPositions;
            if (options.amsSlots.length !== positions.length) {
                throw new Error(`amsSlots length ${options.amsSlots.length} does not match used filament count ${positions.length} (plate uses positions ${JSON.stringify(positions)}). Provide one tray per used filament, or use amsMapping for a raw project-level array.`);
            }
            const projectLen = Math.max(projectMetadata.projectFilamentCount, ...positions.map((p) => p + 1));
            baseMapping = Array(projectLen).fill(-1);
            positions.forEach((pos, i) => {
                baseMapping[pos] = options.amsSlots[i];
            });
        }
        else {
            if (options.useAMS !== false && projectMetadata.usedFilamentPositions.length > 0) {
                throw new Error(`H2 project_file requires amsSlots or amsMapping for sliced files with declared filaments. Plate uses project filament positions ${JSON.stringify(projectMetadata.usedFilamentPositions)}.`);
            }
            const positions = projectMetadata.usedFilamentPositions;
            const projectLen = Math.max(projectMetadata.projectFilamentCount, ...positions.map((p) => p + 1), 1);
            baseMapping = Array(projectLen).fill(-1);
            positions.forEach((pos, i) => {
                baseMapping[pos] = options.useAMS === false ? externalTrayForNozzle(inspection.filamentNozzleIndices?.[pos], dualNozzle) : i;
            });
        }
        let amsMapping;
        let amsMapping2;
        if (usesH2ProjectFile) {
            const projLen = Math.max(projectMetadata.projectFilamentCount, baseMapping.length, 1);
            amsMapping = Array.from({ length: projLen }, (_, i) => i < baseMapping.length ? baseMapping[i] : -1);
            amsMapping2 = amsMapping.map(v => rack && v >= 0 ? h3cRackSlot(v) : bridgeAmsMapping2Entry(v, dualNozzle));
        }
        else {
            amsMapping = Array.from({ length: Math.max(5, baseMapping.length, projectMetadata.projectFilamentCount) }, (_, i) => i < baseMapping.length ? baseMapping[i] : -1);
            amsMapping2 = [];
        }
        for (const position of inspection.usedFilamentPositions) {
            if (baseMapping[position] === undefined || baseMapping[position] < 0) {
                throw new Error(`Missing physical filament mapping for project filament ${position}.`);
            }
            if (options.useAMS === false && !(rack ? isH3cExternal(baseMapping[position]) : externalTrays.includes(baseMapping[position]))) {
                throw new Error(rack ? "This H3C plate maps an AMS-3H tray, so it can't be sent with use_ams: false. Leave use_ams out, or map only external spools (247–255)."
                    : `External-spool printing requires external spool mapping (${externalTrays.join(" or ")}).`);
            }
        }
        const legacyContainer = options.filePath.toLowerCase().endsWith(".gcode.3mf") && !usesH2ProjectFile && !isA1;
        if (legacyContainer) {
            if (options.useAMS !== false || inspection.selectsAms) {
                throw new Error("Legacy .gcode.3mf transport cannot apply verified AMS mappings. Export a .3mf project for AMS printing, or use an external-spool-only job with use_ams:false.");
            }
            const plates = snapshotArchive.names().filter(name => !name.endsWith("/") && /^Metadata\/plate_\d+\.gcode$/i.test(name));
            if (plates.length !== 1 || inspection.plateInternalPath?.toLowerCase() !== "metadata/plate_1.gcode") {
                throw new Error("Legacy gcode_file printing requires a single plate_1.gcode. Export only the selected plate or use a .3mf project_file export.");
            }
        }
        // An H3C plate is always checked against its mapping. use_ams on the wire follows from it.
        const plate = { ...inspection, expectedSpools: options.expectedSpools, ...(options.matchedRack ? { autoMatched: true } : {}) };
        let requirements = { ...plate, amsMapping: baseMapping, useAMS: rack || options.useAMS !== false };
        options.signal?.throwIfAborted();
        const initialStatus = await this.getSafetyStatus(host, serial, token);
        if (legacyContainer)
            requirements = this.validateLoadedGcodeState(initialStatus, plate);
        else
            validatePrinterState(initialStatus, requirements);
        if (options.matchedRack)
            checkRackSpools(rackSpools(initialStatus.raw, requirements), options.matchedRack);
        const storage = rack ? h3cPrintStorage(initialStatus.raw) : undefined;
        if (storage === "internal") {
            try {
                assertBambuNativeAvailable();
            }
            catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                throw new PrinterRefusal("printer-upload-failed", "This H3C has no USB drive. Internal storage requires Bambu Studio's networking plug-in and the native helper. " + reason);
            }
        }
        const checkStorage = (raw) => {
            if (storage && h3cPrintStorage(raw) !== storage)
                throw new PrinterRefusal("printer-not-ready", "H3C storage changed during preflight. Check the printer and start again.");
        };
        options.signal?.throwIfAborted();
        const preflight = await this.confirmPrintPreflight(serial, initialStatus, inspection, requirements);
        const confirmedStatus = await this.getSafetyStatus(host, serial, token);
        if (legacyContainer)
            requirements = this.validateLoadedGcodeState(confirmedStatus, plate);
        else
            validatePrinterState(confirmedStatus, requirements);
        this.assertPrintPreflight(confirmedStatus, preflight);
        checkStorage(confirmedStatus.raw);
        const feeds = rack ? h3cFeeds(confirmedStatus.raw, requirements) : undefined;
        const useAMS = rack ? h3cUseAms(amsMapping, confirmedStatus.raw) : options.useAMS !== false;
        const wireMapping = amsMapping.map(value => bridgeAmsMappingValue(value, dualNozzle || rack));
        // Read from the last report before the print command: a spool can be loaded or pulled out during the upload.
        const handFed = (raw) => rack ? [...h3cFeeds(raw, requirements)].flatMap(([index, feed]) => feed.handFeed ? [index] : []) : [];
        const handFeedNotes = (slots) => slots.map(index => ` ${h3cManualFeedNote(index)}`).join("");
        assertActive();
        options.signal?.throwIfAborted();
        if (storage === "internal") {
            const plateIndex = options.plateIndex ?? 0;
            const checkedName = remoteFileName.replace(/(?:\.gcode)?\.3mf$/i, "");
            const filaments = inspection.projectFilaments;
            if (!filaments?.length || amsMapping.length !== filaments.length)
                throw new Error("H3C internal printing requires a complete sliced project filament table.");
            const info = studioAmsMappingInfo(filaments, amsMapping, index => feeds.get(index)?.tray.tray_color);
            let manualFeedSlots = [];
            // The Studio plug-in owns the transfer and project_file submission.
            // There is no FTPS retry, including after an uncertain helper result.
            const result = await printWithBambuNative({
                host, serial, token, filePath: options.filePath, projectName: checkedName,
                presetName: `${checkedName}_plate_${plateIndex + 1}`, remoteName: remoteFileName, plateIndex,
                bedType: options.bedType ?? inspection.bedType ?? "auto", useAMS, externalStorage: false,
                amsMapping: JSON.stringify(wireMapping), amsMapping2: JSON.stringify(amsMapping2),
                amsMappingInfo: JSON.stringify(info), nozzlesInfo: "[]",
                bedLeveling: studio.task_bed_leveling, flowCalibration: studio.task_flow_cali,
                vibrationCalibration: studio.task_vibration_cali, layerInspect: studio.task_layer_inspect,
                autoBedLeveling: studio.auto_bed_leveling, autoFlowCali: studio.auto_flow_cali,
                autoOffsetCali: studio.auto_offset_cali, extruderCaliManualMode: studio.extruder_cali_manual_mode,
                timelapse: options.timelapse,
            }, options.onNativeUpdate, { signal: options.signal, assertActive, beforeDispatch: async () => {
                    assertActive();
                    const dispatchStatus = await this.getSafetyStatus(host, serial, token);
                    validatePrinterState(dispatchStatus, requirements);
                    this.assertPrintPreflight(dispatchStatus, preflight);
                    checkStorage(dispatchStatus.raw);
                    manualFeedSlots = handFed(dispatchStatus.raw);
                    assertActive();
                    options.signal?.throwIfAborted();
                    this.recordFlightDispatch(host, serial, remoteFileName, requirements, resumeFile);
                    markPrintCommandSent();
                } });
            assertActive();
            this.recordCheckedJob(host, serial, remoteFileName, requirements, resumeFile, false, preflight.clearedTokens ?? []);
            return { ...result, ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}), projectName: checkedName, subtaskName: checkedName, plateIndex, useAMS, amsMapping,
                timelapse: Boolean(options.timelapse),
                platePath: inspection.plateInternalPath, md5, ...(manualFeedSlots.length ? { manualFeedSlots, message: `${result.message ?? ""}${handFeedNotes(manualFeedSlots)}`.trim() } : {}) };
        }
        try {
            await this.ftpUpload(host, token, options.filePath, remoteUploadPath, options.onUploadProgress);
        }
        catch (error) {
            // Nothing has been sent to the printer but (part of) a file, so the print certainly did not start.
            throw new PrinterRefusal("printer-upload-failed", `The print file did not reach the printer (${error instanceof Error ? error.message : String(error)}). No print was started.${ftpsRefusalHint(error, model)}`);
        }
        // Uploads can be long. Recheck current state before the command is dispatched.
        options.signal?.throwIfAborted();
        const dispatchStatus = await this.getSafetyStatus(host, serial, token);
        if (legacyContainer)
            requirements = this.validateLoadedGcodeState(dispatchStatus, plate);
        else
            validatePrinterState(dispatchStatus, requirements);
        this.assertPrintPreflight(dispatchStatus, preflight);
        checkStorage(dispatchStatus.raw);
        const manualFeedSlots = handFed(dispatchStatus.raw);
        const printer = await this.getPrinter(host, serial, token);
        assertActive();
        options.signal?.throwIfAborted();
        if (legacyContainer) {
            const watcher = this.watchDispatch(printer, host, serial, token, dispatchStatus, assertActive);
            this.recordFlightDispatch(host, serial, remoteProjectPath, requirements, resumeFile);
            markPrintCommandSent();
            try {
                await invokeWithoutAck(printer, new GCodeFileCommand({ fileName: remoteProjectPath }));
            }
            catch (error) {
                watcher.dispose();
                throw error;
            }
            this.recordCheckedJob(host, serial, remoteProjectPath, requirements, resumeFile, true, preflight.clearedTokens ?? []);
            const dispatch = await watcher.settled();
            return {
                status: "success", dispatch, remoteProjectPath,
                ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}),
                timelapse: Boolean(options.timelapse),
                calibration: directPrintOptionReport(caller, studio, {}),
                message: dispatch === "started"
                    ? `The printer accepted and started the checked gcode.3mf print: ${options.projectName}`
                    : `Uploaded the checked gcode.3mf and sent the print command for ${options.projectName}; the printer has not reported starting yet. ` +
                        "Check get_printer_status before assuming it is printing.",
            };
        }
        const b = (v) => (v ? 1 : 0);
        let projectFileCmd;
        // The printer reports these back as subtask_name/task_id, so the result
        // returns exactly what was sent. Only the H2-style route sends a real task id.
        const subtaskName = remoteFileName.replace(/\.3mf$/i, "");
        let taskId;
        if (usesH2ProjectFile) {
            const submissionId = String(Date.now() & 0x7fffffff);
            taskId = submissionId;
            projectFileCmd = {
                print: {
                    sequence_id: "0",
                    command: "project_file",
                    param: projectMetadata.plateInternalPath,
                    url: projectUrl,
                    file: remoteFileName,
                    md5,
                    bed_type: options.bedType || "auto",
                    timelapse: rack ? Boolean(options.timelapse) : b(options.timelapse),
                    bed_leveling: b(studio.task_bed_leveling),
                    auto_bed_leveling: studio.auto_bed_leveling,
                    // No verified project_file field requests automatic flow calibration
                    // (Studio's PrintParams auto_flow_cali reaches the printer through the
                    // plug-in, whose MQTT form is not public), so "auto" sends 0 as before,
                    // and extrude_cali_flag keeps its existing 0. The bridge and native
                    // routes carry auto_flow_cali.
                    flow_cali: b(studio.task_flow_cali),
                    vibration_cali: b(studio.task_vibration_cali),
                    layer_inspect: b(studio.task_layer_inspect),
                    use_ams: useAMS,
                    cfg: "0",
                    extrude_cali_flag: 0,
                    extrude_cali_manual_mode: studio.extruder_cali_manual_mode,
                    nozzle_offset_cali: studio.auto_offset_cali,
                    subtask_name: subtaskName,
                    profile_id: "0",
                    project_id: submissionId,
                    subtask_id: submissionId,
                    task_id: submissionId,
                    ams_mapping: wireMapping,
                    ams_mapping2: amsMapping2,
                },
            };
        }
        else {
            projectFileCmd = {
                print: {
                    command: "project_file",
                    param: projectMetadata.plateInternalPath,
                    url: projectUrl,
                    subtask_name: subtaskName,
                    md5,
                    flow_cali: studio.task_flow_cali,
                    layer_inspect: studio.task_layer_inspect,
                    vibration_cali: studio.task_vibration_cali,
                    bed_leveling: studio.task_bed_leveling,
                    bed_type: options.bedType || "textured_plate",
                    timelapse: options.timelapse ?? false,
                    use_ams: options.useAMS !== false,
                    ams_mapping: amsMapping,
                    profile_id: "0",
                    project_id: "0",
                    sequence_id: "0",
                    subtask_id: "0",
                    task_id: "0",
                },
            };
        }
        const calibration = directPrintOptionReport(caller, studio, projectFileCmd.print);
        const watcher = this.watchDispatch(printer, host, serial, token, dispatchStatus, assertActive);
        this.recordFlightDispatch(host, serial, remoteProjectPath, requirements, resumeFile);
        markPrintCommandSent();
        try {
            await printer.publish(projectFileCmd);
        }
        catch (error) {
            watcher.dispose();
            throw error;
        }
        this.recordCheckedJob(host, serial, remoteProjectPath, requirements, resumeFile, true, preflight.clearedTokens ?? []);
        await new Promise((resolve) => setTimeout(resolve, 300));
        const dispatch = await watcher.settled();
        return {
            status: "success",
            calibration,
            dispatch,
            message: (dispatch === "started"
                ? `The printer accepted and started the checked 3MF print: ${options.projectName}`
                : `Uploaded the checked 3MF and sent the print command for ${options.projectName}; the printer has not reported starting yet. ` +
                    "Check get_printer_status before assuming it is printing.") + handFeedNotes(manualFeedSlots),
            ...(manualFeedSlots.length ? { manualFeedSlots } : {}),
            remoteProjectPath,
            plateFile: projectMetadata.plateFileName,
            ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}),
            platePath: projectMetadata.plateInternalPath,
            md5,
            amsMapping,
            timelapse: Boolean(options.timelapse),
            subtaskName,
            ...(taskId !== undefined ? { taskId } : {}),
        };
    }
    async cancelJob(host, serial, token, dispatch) {
        cancelPendingPrinterOperations(host, serial);
        this.checkedJobs.delete(`${host}\n${serial}`);
        // H3C controls still go over MQTT. An authorized internal transfer must
        // have exited before the stop, or its later project_file could undo it.
        if (SERIAL_MODELS[serial.trim().toUpperCase().slice(0, 3)] === "H3C")
            await interruptNativeOperations(serial);
        const printer = dispatch ? undefined : await this.getPrinter(host, serial, token);
        try {
            if (dispatch)
                return await dispatch();
            // A stop with no PUBACK must not stay queued in MQTT.js and reach a later job.
            const ackMs = stopAckMs();
            const deadline = new AbortController();
            const timer = setTimeout(() => deadline.abort(Object.assign(new Error("stop not acknowledged"), { name: "TimeoutError" })), ackMs);
            const stop = studioControl("stop");
            const answered = watchControlReply(printer, stop.command, stop.sequenceId, controlReplyMs());
            try {
                await this.invokeEmergencyCommand(printer, stop, deadline.signal);
            }
            catch (error) {
                if (error?.name === "TimeoutError")
                    throw new Error(`The printer did not acknowledge the stop within ${ackMs / 1000} s; its MQTT client was closed so the stop cannot be sent late. Check the printer.`);
                throw error;
            }
            finally {
                clearTimeout(timer);
            }
            this.checkedJobs.delete(`${host}\n${serial}`);
            // A printer that is not in LAN Only + Developer Mode answers an unsigned Stop with a refusal.
            const reply = await answered;
            if (reply && !reply.accepted)
                throw new Error(refusedControlMessage("stop", "the local network", reply.errCode, true));
            return { status: "success", confirmed: Boolean(reply), message: reply
                    ? "The printer accepted Stop."
                    : "Stop sent and acknowledged by the printer (MQTT QoS 1), as Bambu Studio sends it. Check get_printer_status to confirm the job stopped." };
        }
        catch (error) {
            throw new Error(`Failed to cancel print: ${error.message}`);
        }
    }
    async invokeEmergencyCommand(printer, command, signal) {
        if (!signal)
            return invokeWithoutAck(printer, command);
        let onAbort;
        try {
            await new Promise((resolve, reject) => {
                onAbort = () => {
                    // Force-close the actual transport: a raced publish may be queued
                    // inside MQTT.js and otherwise dispatch after a later reconnect.
                    this.printerStore.forgetPrinter(printer);
                    void printer.disconnect(true).catch(() => {
                        console.error("Failed to close an expired emergency MQTT client.");
                    });
                    reject(signal.reason);
                };
                signal.addEventListener("abort", onAbort, { once: true });
                if (signal.aborted)
                    onAbort();
                else
                    command.invoke(printer).then(resolve, reject);
            });
        }
        finally {
            signal.removeEventListener("abort", onAbort);
        }
        await sleep(COMMAND_SETTLE_MS);
    }
    /** Raw MQTT stop for routes that already ran the shared cancellation steps. */
    async sendStopOverMqtt(host, serial, token, signal) {
        signal?.throwIfAborted();
        const printer = await this.getPrinter(host, serial, token);
        signal?.throwIfAborted();
        await this.invokeEmergencyCommand(printer, studioStopCommand, signal);
        return { status: "success", message: "Stop sent over MQTT and acknowledged by the printer (QoS 1)." };
    }
    /** Raw MQTT heater-off; switching off needs no material or model declaration. */
    async sendHeaterOffOverMqtt(host, serial, token, heater, signal) {
        signal?.throwIfAborted();
        const printer = await this.getPrinter(host, serial, token);
        signal?.throwIfAborted();
        const gcode = `${heater === "bed" ? "M140" : "M104"} S0`;
        await this.invokeEmergencyCommand(printer, new GCodeLineCommand({ gcodes: [gcode] }), signal);
        return { status: "success", message: `Heater-off sent over MQTT for ${heater}.`, command: gcode };
    }
    async pauseJob(host, serial, token, dispatch) {
        // Keep pause immediate on established models, including native and bridge connections.
        // An unfamiliar prefix must not silently inherit the previous printer's controls.
        if (!SERIAL_MODELS[serial.trim().slice(0, 3).toUpperCase()])
            await this.verifyControlTarget(host, serial, token);
        const printer = dispatch ? undefined : await this.getPrinter(host, serial, token);
        try {
            if (dispatch)
                return await dispatch();
            const pause = studioControl("pause");
            const answered = watchControlReply(printer, pause.command, pause.sequenceId, controlReplyMs());
            await invokeWithoutAck(printer, pause);
            const reply = await answered;
            if (reply && !reply.accepted)
                throw new Error(refusedControlMessage("pause", "the local network", reply.errCode, true));
            return { status: "success", confirmed: Boolean(reply), message: reply ? "The printer accepted Pause." : "Pause command sent successfully." };
        }
        catch (error) {
            throw new Error(`Failed to pause print: ${error.message}`);
        }
    }
    /**
     * Resume reheats and moves the printer, so it is gated like a print start:
     * only the job this server inspected and started, while a fresh report shows
     * it paused, with its bytes re-read over FTPS and compared. Only a file that
     * could not be re-read asks a person. The record must still
     * be current at every check, including the native helper's last one.
     */
    async resumeJob(host, serial, token, dispatch) {
        return withPrinterOperation(host, serial, async (assertActive) => {
            const key = `${host}\n${serial}`;
            const checked = this.checkedJobs.get(key);
            if (!checked)
                throw new Error("Resume requires a job inspected and started by this server instance. Verify other jobs on the printer before resuming them there.");
            let jobName = path.posix.basename(checked.remotePath);
            const pausedJob = async () => {
                assertActive();
                const status = await this.getSafetyStatus(host, serial, token);
                this.observeReport(host, serial, status.raw);
                if (this.checkedJobs.get(key) !== checked) {
                    throw new Error(`${jobName} is no longer the job this server started: it was cancelled, it ended, or another job took its place. Nothing was sent; check the printer and resume it there.`);
                }
                validatePrinterState(status, { ...checked.requirements, requireIdle: false });
                if (status.raw.gcode_state !== "PAUSE")
                    throw new Error("Resume requires a freshly reported paused job.");
                if (!reportsJob(status.raw, checked.remotePath))
                    throw new Error("Paused job identity does not match this server's inspected artifact.");
                jobName = reportedJobName(status.raw) ?? jobName;
                assertActive();
            };
            await pausedJob();
            const reread = await this.rereadJob(host, token, checked);
            if ("changed" in reread) {
                if (this.checkedJobs.get(key) === checked)
                    this.checkedJobs.delete(key);
                throw new Error(`${jobName} on the printer is no longer the file this server inspected (SHA-256 of ${reread.changed} changed). Nothing was sent, and this job can no longer be resumed from here.`);
            }
            const unread = "unread" in reread ? reread.unread : undefined;
            if (unread !== undefined && checked.uploadedHere) {
                throw new Error(`Could not re-read ${jobName} from the printer over FTPS to confirm it is the inspected file (${unread}). Nothing was sent; resume it at the printer.`);
            }
            const bytesVerified = "verified" in reread;
            assertActive();
            await this.confirmHardwareAction(`Resume ${jobName} on ${checked.model.toUpperCase()} (${serial})? It reheats to its targets (peak nozzle ${checked.maxNozzleTemperature}°C, ` +
                `bed ${checked.maxBedTemperature}°C, chamber ${checked.maxChamberTemperature}°C) and moves. Materials: ${checked.materials.length ? checked.materials.join(", ") : "none declared"}. ` +
                `File SHA-256: ${checked.sha256}${"verified" in reread ? ` (re-read from the printer${reread.verified === checked.remotePath ? "" : ` as its extracted plate ${reread.verified}`})` : ` (Bambu's plug-in placed the file, and it could not be re-read over FTPS: ${unread}; matched by its unique name)`}. ` +
                "Confirm the nozzle path is clear and the filament is still loaded.", false, 
            // A resume whose bytes were checked does not ask; an unverified file always needs a person.
            bytesVerified ? undefined : "The printer's copy of this file could not be re-read, so this resume always needs a person to accept it.");
            // The job may have been resumed, stopped or replaced at the printer while the prompt was open.
            await pausedJob();
            const printer = dispatch ? undefined : await this.getPrinter(host, serial, token);
            assertActive();
            if (dispatch) {
                await dispatch(assertActive, pausedJob);
                return { status: "success", message: `Resume command sent for ${jobName}.`, jobName, bytesVerified };
            }
            const resume = studioControl("resume");
            const answered = watchControlReply(printer, resume.command, resume.sequenceId, controlReplyMs());
            await invokeWithoutAck(printer, resume);
            const reply = await answered;
            if (reply && !reply.accepted)
                throw new Error(refusedControlMessage("resume", "the local network", reply.errCode, true));
            return { status: "success", confirmed: Boolean(reply), message: reply ? `The printer accepted Resume for ${jobName}.` : `Resume command sent for ${jobName}.`, jobName, bytesVerified };
        });
    }
    /**
     * Re-read a started job's bytes over FTPS: the uploaded file, else the plate
     * G-code the printer extracted from the project to print it. The first file
     * that can be read decides; a mismatch is reported as changed.
     */
    async rereadJob(host, token, checked) {
        const candidates = [{ remote: checked.remotePath, sha256: checked.sha256 }];
        if (checked.plate)
            candidates.push({ remote: extractedPlatePath(checked.remotePath, checked.plate.index), sha256: checked.plate.sha256 });
        const failures = [];
        for (const candidate of candidates) {
            let sha256;
            try {
                sha256 = await this.remoteSha256(host, token, candidate.remote);
            }
            catch (error) {
                failures.push(`${candidate.remote}: ${error.message}`);
                continue;
            }
            return sha256 === candidate.sha256 ? { verified: candidate.remote } : { changed: candidate.remote };
        }
        return { unread: failures.join("; ") };
    }
    /** SHA-256 of a printer file, streamed from an FTPS download into a private directory. */
    async remoteSha256(host, token, remotePath) {
        const directory = await fs.mkdtemp(path.join(os.tmpdir(), "bambu-resume-check-"));
        try {
            const localPath = path.join(directory, "job");
            await this.ftpDownload(host, token, remotePath, localPath);
            const hash = createHash("sha256");
            for await (const chunk of createReadStream(localPath))
                hash.update(chunk);
            return hash.digest("hex");
        }
        finally {
            await fs.rm(directory, { recursive: true, force: true });
        }
    }
    async clearHmsErrors(host, serial, token, dispatch) {
        return withPrinterOperation(host, serial, async (assertActive) => {
            const codesFor = (status) => {
                assertNotStatusOnly(status.model);
                const printError = finiteNumber(status.raw?.print_error);
                if (printError === undefined || !Number.isInteger(printError) || printError < 0 || printError > 0xffffffff ||
                    !Array.isArray(status.raw?.hms) || status.raw.hms.some((entry) => !hmsCode(entry))) {
                    throw new Error("Fresh error codes are required before clearing hardware errors.");
                }
                // Pinned hidden notices survive clean_print_error. Zero is the absence of a print error.
                const hidden = new Set(hiddenHmsKeys(status.raw, serial, String(status.model ?? "")));
                const codes = status.raw.hms.map(reportedHmsKey).filter((key) => !hidden.has(key));
                if (printError !== 0)
                    codes.push(`print_error:${printError}`);
                return codes.sort();
            };
            const initialStatus = await this.getSafetyStatus(host, serial, token);
            const codes = codesFor(initialStatus);
            // Bind the physical inspection to the job observed before asking the
            // person. Identical error codes alone cannot identify a different job.
            const confirmedJob = printJobIdentity(initialStatus.raw);
            const sameJob = (status) => status.model === initialStatus.model && status.observedSerial === initialStatus.observedSerial &&
                printJobIdentity(status.raw) === confirmedJob;
            const jobName = initialStatus.raw.subtask_name || initialStatus.raw.gcode_file;
            await this.confirmHardwareAction(`Clear reported hardware errors on ${serial}: ${codes.map(describeHmsKey).join(", ") || "no active codes"}?${jobName ? ` Current job: ${String(jobName)}.` : ""} Inspect the printer and resolve the physical cause first. Confirm only after correcting the fault.`, true);
            const beforeDispatch = async () => {
                assertActive();
                const currentStatus = await this.getSafetyStatus(host, serial, token);
                if (!sameJob(currentStatus))
                    throw new Error("Printer job changed before clearing hardware errors. Inspect the current job and confirm again; nothing further sent.");
                const current = codesFor(currentStatus);
                if (JSON.stringify(current) !== JSON.stringify(codes))
                    throw new Error("Hardware errors changed before clearing. Inspect the new report before retrying.");
                assertActive();
            };
            await beforeDispatch();
            const printer = dispatch ? undefined : await this.getPrinter(host, serial, token);
            assertActive();
            // Persist pending codes right before dispatch so a crash mid-send or an
            // unconfirmed readback (#196) never drops the next-print physical check.
            const beforeDispatchAndRecord = async () => {
                await beforeDispatch();
                if (codes.length)
                    this.clearedErrors.add(serial, codes);
            };
            if (dispatch)
                await dispatch(assertActive, beforeDispatchAndRecord);
            else {
                await beforeDispatchAndRecord();
                await printer.publish({ print: { command: "clean_print_error", sequence_id: "0" } });
            }
            await sleep(COMMAND_SETTLE_MS);
            let remaining;
            try {
                assertActive();
                const after = await this.getSafetyStatus(host, serial, token);
                assertActive();
                if (!sameJob(after))
                    throw new Error("Printer job changed.");
                remaining = codesFor(after);
            }
            catch {
                return {
                    status: "unconfirmed", requested_codes: codes, cleared_codes: [],
                    message: "Sent the clear request once. Could not verify a fresh report for the same job. Check the printer and its current errors before continuing.",
                };
            }
            const cleared = codes.filter(code => !remaining.includes(code));
            return {
                status: remaining.length ? "still_present" : "success",
                requested_codes: codes, cleared_codes: cleared, remaining_codes: remaining,
                message: remaining.length
                    ? `The printer still reports ${remaining.map(describeHmsKey).join(", ")}. Inspect the printer before continuing. No further clear was sent.`
                    : "The printer reports no remaining error codes. Check the physical cause before printing.",
            };
        });
    }
    async setPrintSpeed(host, serial, token, speedMode) {
        const normalized = typeof speedMode === "number" ? String(Math.trunc(speedMode)) : speedMode.trim().toLowerCase();
        const mode = normalized === "silent" ? 1 :
            normalized === "standard" ? 2 :
                normalized === "sport" ? 3 :
                    normalized === "ludicrous" ? 4 :
                        Number(normalized);
        if (!Number.isInteger(mode) || mode < 1 || mode > 4) {
            throw new Error("Print speed mode must be one of: silent, standard, sport, ludicrous, 1, 2, 3, 4.");
        }
        const printer = await this.controlPrinter(host, serial, token);
        await printer.publish({
            print: {
                command: "print_speed",
                param: String(mode),
                sequence_id: "0",
            },
        });
        await sleep(COMMAND_SETTLE_MS);
        const names = ["", "silent", "standard", "sport", "ludicrous"];
        return {
            status: "success",
            message: `Print speed command sent for ${names[mode]}.`,
            mode,
            label: names[mode],
        };
    }
    async setAirductMode(host, serial, token, mode) {
        const normalizedMode = mode.trim().toLowerCase();
        if (normalizedMode !== "cooling" && normalizedMode !== "heating") {
            throw new Error("Airduct mode must be one of: cooling, heating.");
        }
        const printer = await this.controlPrinter(host, serial, token);
        await printer.publish({
            print: {
                command: "set_airduct",
                modeId: normalizedMode === "cooling" ? 0 : 1,
                submode: -1,
                sequence_id: "0",
            },
        });
        await sleep(COMMAND_SETTLE_MS);
        return {
            status: "success",
            message: `Airduct mode command sent for ${normalizedMode}.`,
            mode: normalizedMode,
        };
    }
    async rereadAmsRfid(host, serial, token, amsId, slotId) {
        const normalizedAmsId = amsId;
        const normalizedSlotId = slotId;
        if (amsId === AMS_3H) {
            assertSupportedTarget(serial);
            if (h3cTrayIndex(amsId, slotId) === undefined)
                throw new Error("AMS-3H slot_id must be an integer from 0 to 8.");
            return withPrinterOperation(host, serial, async (assertActive) => {
                const status = await this.getSafetyStatus(host, serial, token);
                validatePrinterState(status, { model: "h3c", nozzleDiameters: [], verifyMaterials: false });
                checkRackSlot(status.raw, slotId);
                const printer = await this.getPrinter(host, serial, token);
                assertActive();
                await printer.publish({ print: {
                        command: "ams_get_rfid", sequence_id: String(Date.now()), ams_id: amsId, slot_id: slotId, mode: 0,
                    } });
                return { status: "sent", ams_id: amsId, slot_id: slotId, message: "AMS-3H RFID refresh requested. Check the next tray report." };
            });
        }
        if (!Number.isInteger(normalizedAmsId) || normalizedAmsId < 0 || normalizedAmsId > 3) {
            throw new Error("ams_id must be an integer from 0 to 3.");
        }
        if (!Number.isInteger(normalizedSlotId) || normalizedSlotId < 0 || normalizedSlotId > 3) {
            throw new Error("slot_id must be an integer from 0 to 3.");
        }
        const printer = await this.controlPrinter(host, serial, token, true);
        await printer.publish({
            print: {
                command: "ams_get_rfid",
                ams_id: normalizedAmsId,
                slot_id: normalizedSlotId,
                sequence_id: "0",
            },
        });
        await sleep(COMMAND_SETTLE_MS);
        return {
            status: "success",
            message: `AMS RFID re-read command sent for AMS ${normalizedAmsId} slot ${normalizedSlotId}.`,
            ams_id: normalizedAmsId,
            slot_id: normalizedSlotId,
        };
    }
    async setTemperature(host, serial, token, component, temperature, bambuModel, material, nozzleDiameter = 0.4, dispatch) {
        const normalizedComponent = component.toLowerCase();
        const heater = normalizedComponent === "bed" ? "bed" :
            ["extruder", "nozzle", "tool", "tool0"].includes(normalizedComponent) ? "nozzle" : undefined;
        if (!heater) {
            throw new Error(`Unsupported temperature component: ${component}. Use one of: bed, nozzle, extruder.`);
        }
        if (typeof temperature !== "number" || !Number.isFinite(temperature) || temperature < 0) {
            throw new Error("Temperature must be a finite, non-negative number in °C.");
        }
        const model = normalizeModel(bambuModel);
        if (temperature > 0 && !model)
            throw new Error("bambu_model is required before heating.");
        if (temperature > 0 && heater === "nozzle" && !material?.trim()) {
            throw new Error("Declare material before nozzle heating, including non-RFID external spools.");
        }
        const targetTemperature = temperature === 0 ? 0 : validateTemperature(heater, temperature, model, material ? [material] : undefined);
        const gcode = `${heater === "bed" ? "M140" : "M104"}${heater === "nozzle" && targetTemperature > 0 ? " T0" : ""} S${targetTemperature}`;
        const send = async (assertActive) => {
            let beforeDispatch;
            if (targetTemperature > 0) {
                const status = await this.getSafetyStatus(host, serial, token);
                const validateHeatingStatus = (current) => validatePrinterState(current, heater === "nozzle"
                    ? manualHeatingRequirements(current, model, nozzleDiameter, material)
                    : { model: model, nozzleDiameters: [] });
                validateHeatingStatus(status);
                await this.confirmHardwareAction(`Heat ${heater} on ${model.toUpperCase()} (${serial}) to ${targetTemperature}°C?${material ? ` Declared material: ${material}. Confirm the physical spool label.` : ""}`);
                beforeDispatch = async () => {
                    assertActive();
                    const confirmedStatus = await this.getSafetyStatus(host, serial, token);
                    validateHeatingStatus(confirmedStatus);
                    assertActive();
                };
                await beforeDispatch();
            }
            const printer = dispatch ? undefined : await this.getPrinter(host, serial, token);
            assertActive();
            const dispatched = dispatch ? await dispatch(heater, targetTemperature, assertActive, beforeDispatch) : undefined;
            if (!dispatch)
                await invokeWithoutAck(printer, new GCodeLineCommand({ gcodes: [gcode] }));
            // Keep route details from a dual-route Linux heater-off.
            const routeDetails = dispatched && typeof dispatched === "object" && "routes" in dispatched
                ? { routes: dispatched.routes, native_error: dispatched.native_error, mqtt_error: dispatched.mqtt_error } : {};
            return { status: "success", message: `Temperature command sent for ${normalizedComponent}.`, command: gcode, ...routeDetails };
        };
        if (targetTemperature === 0) {
            cancelPendingPrinterOperations(host, serial);
            if (SERIAL_MODELS[serial.trim().toUpperCase().slice(0, 3)] === "H3C")
                await interruptNativeOperations(serial);
            return send(() => undefined);
        }
        return withPrinterOperation(host, serial, send);
    }
    async setFanSpeed(host, serial, token, fan, speed) {
        const normalizedFan = typeof fan === "number" ? fan : fan.trim().toLowerCase();
        const fanId = normalizedFan === 1 || normalizedFan === "1" || normalizedFan === "part" || normalizedFan === "part_cooling"
            ? 1
            : normalizedFan === 2 || normalizedFan === "2" || normalizedFan === "aux" || normalizedFan === "auxiliary"
                ? 2
                : normalizedFan === 3 || normalizedFan === "3" || normalizedFan === "chamber"
                    ? 3
                    : null;
        if (fanId === null) {
            throw new Error("Unsupported fan. Use one of: part, auxiliary, chamber, 1, 2, 3.");
        }
        const targetSpeed = Math.round(speed);
        if (targetSpeed < 0 || targetSpeed > 100) {
            throw new Error("Fan speed must be between 0 and 100 percent.");
        }
        const printer = await this.controlPrinter(host, serial, token);
        await invokeWithoutAck(printer, new UpdateFanCommand({ fan: fanId, speed: targetSpeed }));
        return {
            status: "success",
            message: `Fan speed command sent for fan ${fanId}.`,
            fan: fanId,
            speed: targetSpeed,
        };
    }
    async setLight(host, serial, token, light, mode) {
        const normalizedLight = light.trim();
        const normalizedMode = mode.trim().toLowerCase();
        const validModes = new Set(["on", "off", "flashing"]);
        if (!normalizedLight) {
            throw new Error("Light node is required, for example: chamber_light.");
        }
        if (!validModes.has(normalizedMode)) {
            throw new Error("Light mode must be one of: on, off, flashing.");
        }
        const printer = await this.controlPrinter(host, serial, token);
        await invokeWithoutAck(printer, new UpdateLightCommand({
            light: normalizedLight,
            mode: normalizedMode,
        }));
        return {
            status: "success",
            message: `Light command sent for ${normalizedLight}.`,
            light: normalizedLight,
            mode: normalizedMode,
        };
    }
    /** A publish or ACK is not a drying-state transition. Read the zone back, without resending. */
    async setRackDrying(host, serial, token, start, options) {
        if (start)
            assertSupportedTarget(serial);
        const send = async (assertActive) => {
            const before = await this.getSafetyStatus(host, serial, token);
            if (normalizeModel(before.model) !== "h3c")
                throw new Error("AMS-3H requires a live H3C report.");
            // A stop only needs the target. An active dryer fault must not block it.
            if (start)
                validatePrinterState(before, { model: "h3c", nozzleDiameters: [], verifyMaterials: false });
            else
                rackUnit(before.raw);
            const settings = start ? checkedDryingStart(before.raw, options) : undefined;
            const printer = await this.getPrinter(host, serial, token);
            assertActive();
            const command = rackDryingCommand(controlSequenceId(), settings);
            const answered = watchControlReply(printer, command.print.command, command.print.sequence_id, controlReplyMs());
            await printer.publish(command);
            const reply = await answered;
            if (reply && !reply.accepted) {
                const code = (reply.errCode >>> 0).toString(16).toUpperCase().padStart(8, "0");
                const detail = tableText(PRINT_ERROR_MESSAGES, code, serial);
                throw new Error(`AMS-3H drying ${start ? "start" : "stop"} refused (${code}). ${detail ?? "Check the printer."}`);
            }
            const result = { ams_id: AMS_3H, action: start ? "start" : "stop",
                ...(settings && { zone_id: settings.zoneId, temperature: settings.temperature,
                    duration_hours: settings.durationHours, filament: settings.filament }) };
            try {
                await sleep(COMMAND_SETTLE_MS);
                const after = await this.getSafetyStatus(host, serial, token);
                const zones = normalizeModel(after.model) === "h3c" ? rackZones(rackUnit(after.raw)) : undefined;
                const heaters = zones?.filter(zone => zone.supportsDrying);
                const zone = heaters?.length === 1 ? heaters[0] : undefined;
                if (zone && (settings === undefined || zone.id === settings.zoneId)) {
                    // N10 can change the timer before it changes the heater state in either direction.
                    const confirmed = settings
                        ? zone.dryingState === "drying" && zone.targetTemperature === settings.temperature &&
                            zone.durationHours === settings.durationHours && zone.filament === settings.filament &&
                            zone.remainingMinutes !== undefined && zone.remainingMinutes > 0
                        : idleZone(zone);
                    return { ...result, status: confirmed ? "success" : "unconfirmed", confirmed, zone };
                }
            }
            catch { /* Command already sent. A missing report cannot prove success or justify a retry. */ }
            return { ...result, status: "unconfirmed", confirmed: false, message: "Command sent. Check get_printer_status before retrying." };
        };
        if (!start) {
            // Heater-off must bypass pending uploads and invalidate queued starts.
            cancelPendingPrinterOperations(host, serial);
            await interruptNativeOperations(serial);
            return send(() => undefined);
        }
        return withPrinterOperation(host, serial, send);
    }
    async setAmsDrying(host, serial, token, action, amsId, options = {}) {
        const normalizedAction = action.trim().toLowerCase();
        if (normalizedAction !== "start" && normalizedAction !== "stop") {
            throw new Error("AMS drying action must be one of: start, stop.");
        }
        if (amsId === AMS_3H) {
            if (normalizedAction === "stop" && Object.values(options).some(value => value !== undefined))
                throw new Error("AMS-3H stop applies to the whole unit. Omit zone, temperature and duration.");
            return this.setRackDrying(host, serial, token, normalizedAction === "start", options);
        }
        if (Object.values(options).some(value => value !== undefined))
            throw new Error("Drying settings are only supported on AMS-3H unit 32.");
        const normalizedAmsId = amsId;
        if (!Number.isInteger(normalizedAmsId) || normalizedAmsId < 0 || normalizedAmsId > 3) {
            throw new Error("ams_id must be an integer from 0 to 3.");
        }
        const param = normalizedAction === "start" ? "start_drying" : "stop_drying";
        const printer = await this.controlPrinter(host, serial, token, true);
        await printer.publish({
            print: {
                command: "ams_control",
                ams_id: normalizedAmsId,
                param,
                sequence_id: "0",
            },
        });
        await sleep(COMMAND_SETTLE_MS);
        const label = normalizedAction === "start" ? "started" : "stopped";
        return {
            status: "success",
            message: `AMS drying ${label} for AMS ${normalizedAmsId}.`,
            action: normalizedAction,
            ams_id: normalizedAmsId,
        };
    }
    /**
     * Declare an AMS slot's or the external spool's filament (set_ams_slot). Reads a fresh report first and refuses
     * while a job is active, sends Studio's ams_filament_setting, then reads fresh reports until the slot shows what
     * was sent (applied), shows something else (mismatch), or the read-back window ends (unconfirmed). A spool name
     * stays on this server, and is saved only when the same read-back proves the whole declaration.
     */
    async setAmsSlot(host, serial, token, request, options = {}) {
        assertSupportedTarget(serial);
        const readBackMs = options.readBackMs ?? AMS_SLOT_READBACK_MS;
        const intervalMs = options.readBackIntervalMs ?? AMS_SLOT_READBACK_INTERVAL_MS;
        let declaration;
        return withPrinterOperation(host, serial, async (assertActive) => {
            const before = await this.getSafetyStatus(host, serial, token);
            const model = String(before?.model ?? "");
            assertNotStatusOnly(model);
            if (normalizeModel(model) === "h3c") {
                if (request.target?.kind !== "ams" || request.target.amsId !== AMS_3H)
                    throw new Error("H3C requires AMS-3H unit 32 and a local tray from 0 to 8.");
                validatePrinterState(before, { model: "h3c", nozzleDiameters: [], verifyMaterials: false });
                checkRackSlot(before.raw, request.target.trayId);
            }
            // The fresh model decides too: a serial the X2D check did not recognise must not reach it over plain MQTT.
            if (normalizeModel(model) === "x2d") {
                throw new Error('set_ams_slot does not drive the X2D. Use x2d_native_control with command "ams_filament_setting" there.');
            }
            // Fail closed, with the same readiness print dispatch uses: IDLE, FINISH, or a FAILED report the repo
            // already treats as an ended job (isCancelledJob / isFinishedIdleJob). Anything else is refused.
            const raw = before?.raw ?? {};
            const state = String(raw.gcode_state ?? "").toUpperCase();
            if (!["IDLE", "FINISH"].includes(state) && !isCancelledJob(raw, model) && !isFinishedIdleJob(raw, model)) {
                throw new PrinterRefusal("printer-not-ready", `The printer reports ${state || "no state"}: AMS slots are only changed while it is idle or a job has ended. Try again once it reports IDLE or FINISH.`);
            }
            const payload = buildAmsSlotPayload(request, model, String(Date.now()));
            const sent = request.filament;
            const previousTray = reportedAmsSlot(before.raw, request.target, model);
            const previous = previousTray ? describeReportedSlot(previousTray) : undefined;
            const alreadySet = previous !== undefined && amsSlotDifferences(sent, previous, request.clear).length === 0;
            assertActive();
            const printer = await this.getPrinter(host, serial, token);
            declaration = beginSpoolDeclaration(serial, request, model);
            await printer.publish(payload);
            const deadline = Date.now() + readBackMs;
            let reported;
            let confirmed;
            let differences = ["no report"];
            const reportTopic = `device/${serial}/report`;
            const canListen = typeof printer?.on === "function" && typeof printer?.off === "function";
            const waitNextPoll = async (ms) => {
                if (!canListen) {
                    await sleep(ms);
                    return;
                }
                await new Promise((resolve) => {
                    const finish = () => {
                        clearTimeout(timer);
                        printer.off("rawMessage", onRaw);
                        resolve();
                    };
                    const onRaw = (topic, payload) => {
                        if (topic !== reportTopic)
                            return;
                        try {
                            const print = JSON.parse(payload.toString())?.print;
                            if (print && (print.ams !== undefined || print.vt_tray !== undefined))
                                finish();
                        }
                        catch { /* ignore */ }
                    };
                    const timer = setTimeout(finish, ms);
                    printer.on("rawMessage", onRaw);
                });
            };
            // One read may still be in flight at the deadline (a fresh read is bounded by its own timeout).
            while (Date.now() + intervalMs <= deadline) {
                await waitNextPoll(intervalMs);
                assertActive();
                let raw;
                try {
                    raw = (await this.getSafetyStatus(host, serial, token))?.raw;
                }
                catch {
                    raw = undefined;
                }
                const tray = raw ? reportedAmsSlot(raw, request.target, model) : undefined;
                if (tray) {
                    reported = describeReportedSlot(tray);
                    differences = amsSlotDifferences(sent, reported, request.clear);
                    if (differences.length === 0) {
                        confirmed = raw;
                        break;
                    }
                }
            }
            const nameNotSaved = declaration.remember(confirmed);
            // "applied" means the slot was seen to change to what was sent; a slot that already said so is "unchanged",
            // since that report cannot show whether the printer took the command.
            const status = differences.length === 0 ? (alreadySet ? "unchanged" : "applied") : reported ? "mismatch" : "unconfirmed";
            const where = request.target.kind === "ams"
                ? `AMS ${request.target.amsId} tray ${request.target.trayId}`
                : `external spool${request.target.nozzle ? ` (${request.target.nozzle} nozzle)` : ""}`;
            const message = status === "applied" ? `${where} now reports ${request.clear ? "no filament (cleared)" : `${sent.trayType} ${sent.trayInfoIdx} #${sent.color.slice(0, 6)}`}.` :
                status === "unchanged" ? `${where} already reported these values before the command and still does; the command was sent, but this cannot confirm the printer took it.` :
                    status === "mismatch" ? `${where} still reports different ${differences.join(", ")} after the command; the printer may have rejected or adjusted it.` :
                        `${where} was not in a fresh report within ${Math.round(readBackMs / 1000)} s; the command was sent but not confirmed.`;
            return {
                status,
                message,
                model,
                slot: request.target,
                requested: payload.print,
                previous: previous ?? null,
                reported: reported ?? null,
                ...(status === "mismatch" ? { differences } : {}),
                ...(request.spoolName ? { spool_name: request.spoolName, spool_name_saved: !nameNotSaved, ...(nameNotSaved ? { spool_name_note: `The name was not saved. ${nameNotSaved}` } : {}) } : {}),
                declaration: "manual",
                note: AMS_SLOT_DECLARATION_NOTE,
            };
        }).finally(() => declaration?.end());
    }
    async skipObjects(host, serial, token, objectIds) {
        const normalizedObjectIds = objectIds
            .map((id) => Math.trunc(id))
            .filter((id) => Number.isInteger(id) && id >= 0);
        if (normalizedObjectIds.length === 0) {
            throw new Error("At least one non-negative object id is required.");
        }
        const printer = await this.controlPrinter(host, serial, token);
        await printer.publish({
            print: {
                sequence_id: "0",
                command: "skip_objects",
                obj_list: normalizedObjectIds,
            },
        });
        await sleep(COMMAND_SETTLE_MS);
        return {
            status: "success",
            message: "Skip objects command sent.",
            object_ids: normalizedObjectIds,
        };
    }
    async getFiles(host, serial, token, model) {
        assertBambuToken(token);
        const client = acceptUnspecifiedPasvHost(new FTPClient(15000));
        const directories = ["cache", "timelapse", "logs"];
        const filesByDirectory = {};
        const missingDirectories = [];
        try {
            await client.access({
                host,
                port: 990,
                user: "bblp",
                password: token,
                secure: "implicit",
                secureOptions: ftpsSecureOptions(host),
            });
            pinProxiedFtps(client, host);
            await this.waitForTlsSession(client);
            // Discover absent optional directories without creating them or treating
            // ambiguous FTP 550 responses (including permission errors) as emptiness.
            const root = await client.list("/");
            // H3C, H2-series and A1-series printers keep print files at the root, beside these directories.
            // `files` names them with a leading slash, the form delete_printer_file and start_print_job accept.
            if (usesRootFileAddressing(model, serial))
                filesByDirectory["/"] = root.filter(entry => !entry.isDirectory && !entry.isSymbolicLink).map(entry => entry.name);
            for (const directory of directories) {
                const match = root.find(entry => entry.name.toLowerCase() === directory && (entry.isDirectory || entry.isSymbolicLink));
                if (match) {
                    filesByDirectory[directory] = (await client.list(`/${match.name}`)).map(entry => entry.name);
                }
                else {
                    filesByDirectory[directory] = [];
                    missingDirectories.push(directory);
                }
            }
        }
        finally {
            client.close();
        }
        const files = Object.entries(filesByDirectory).flatMap(([directory, names]) => names.map((name) => directory === "/" ? `/${name}` : `${directory}/${name}`));
        return {
            files,
            directories: filesByDirectory,
            ...(missingDirectories.length > 0 ? { missingDirectories } : {}),
        };
    }
    async uploadFile(host, serial, token, filePath, filename, print, bambuModel, upload, signal) {
        assertSupportedTarget(serial, bambuModel);
        const remotePath = normalizedRemotePath(filename);
        if (!print) {
            const sourceExtension = path.extname(filePath).toLowerCase();
            const destinationExtension = path.posix.extname(remotePath).toLowerCase();
            const printable = [sourceExtension, destinationExtension].some(extension => extension === ".gcode" || extension === ".3mf");
            const model = normalizeModel(bambuModel);
            if (printable && !model)
                throw new Error("A supported bambuModel is required to inspect printable uploads, even when print is false.");
            if (printable && sourceExtension !== destinationExtension) {
                throw new Error("Printable uploads require matching .gcode or .3mf source and destination extensions.");
            }
            return withPrinterOperation(host, serial, assertActive => withPrintSnapshot(filePath, async (snapshot) => {
                const inspections = [];
                if (printable) {
                    if (sourceExtension === ".3mf") {
                        const { archive } = await inspectSafe3mfFile(snapshot);
                        const plates = archive.names().filter(name => !name.endsWith("/") && /\.gcode$/i.test(name));
                        if (!plates.length)
                            throw new Error("Printable 3MF uploads require a sliced archive containing Metadata/plate_<n>.gcode.");
                        // A later touchscreen start may select any plate in this archive.
                        for (const plateName of plates) {
                            const match = plateName.match(/^Metadata\/plate_([1-9]\d*)\.gcode$/);
                            const plateNumber = match ? Number(match[1]) : NaN;
                            if (!Number.isSafeInteger(plateNumber)) {
                                throw new Error(`Noncanonical printable G-code entry '${plateName}'. Re-export using exact Metadata/plate_<positive integer>.gcode paths without aliases.`);
                            }
                            const inspection = await inspectPrintFile(snapshot, { model: model, plateIndex: plateNumber - 1 });
                            if (inspection.plateInternalPath !== plateName) {
                                throw new Error(`Printable G-code entry '${plateName}' does not match the inspected plate path.`);
                            }
                            inspections.push(inspection);
                        }
                    }
                    else {
                        inspections.push(await inspectPrintFile(snapshot, { model: model }));
                    }
                }
                // Upload-only still writes to the printer, including files the slicer never sees.
                signal?.throwIfAborted();
                const status = await this.getSafetyStatus(host, serial, token);
                assertNotStatusOnly(status.model);
                for (const inspection of inspections) {
                    validatePrinterState(status, { ...inspection, verifyMaterials: false, requireIdle: false });
                }
                signal?.throwIfAborted();
                assertActive();
                // H2-series printers take files at the FTP root, where print_3mf lands its project, and
                // refuse a write under cache/ ("553 Could not create file." on an H2C). A bare filename
                // goes to the root on the direct FTPS route; an explicit directory and the native
                // uploader's destination are kept. A root path is returned as "/<name>".
                const bare = !filename.replace(/^\/+/, "").includes("/");
                const atRoot = !upload && bare && storesAtFtpRoot(bambuModel, serial);
                const destination = path.posix.join(atRoot ? "" : path.posix.dirname(remotePath), uniquePrintName(remotePath));
                if (upload)
                    await upload(snapshot, destination, assertActive);
                else {
                    try {
                        await this.ftpUpload(host, token, snapshot, `/${destination}`);
                    }
                    catch (error) {
                        const hint = ftpsRefusalHint(error, model);
                        if (hint) {
                            if (error instanceof Error)
                                error.message += hint;
                            else
                                throw new Error(`${String(error)}${hint}`);
                        }
                        throw error;
                    }
                }
                return { status: "success", uploaded: true, remotePath: atRoot ? `/${destination}` : destination, printRequested: false, inspected: printable };
            }));
        }
        assertDirectPrintSupported(bambuModel, serial);
        if (!remotePath.toLowerCase().endsWith(".gcode") || !filePath.toLowerCase().endsWith(".gcode")) {
            throw new Error("Automatic print after upload requires .gcode. Use print_3mf for inspected .3mf project prints.");
        }
        return withPrinterOperation(host, serial, assertActive => withPrintSnapshot(filePath, snapshot => this.printRawPrepared(host, serial, token, snapshot, remotePath, bambuModel, assertActive, signal)));
    }
    async printRawPrepared(host, serial, token, filePath, filename, bambuModel, assertActive, signal) {
        const model = normalizeModel(bambuModel);
        if (!model)
            throw new Error("A supported bambuModel is required before printing.");
        const inspection = await inspectPrintFile(filePath, { model });
        if (inspection.manufacturing_report?.verdict === "refused") {
            throw new Error(inspection.manufacturing_report.summary || "Refused to print: sliced file contains an isolated floating extrusion.");
        }
        if (inspection.selectsAms)
            throw new Error("Raw G-code with AMS selection requires a .3mf project export with verified physical slot mappings.");
        const resumeFile = await checkedFile(inspection, filePath);
        signal?.throwIfAborted();
        const initialStatus = await this.getSafetyStatus(host, serial, token);
        let requirements = this.validateLoadedGcodeState(initialStatus, inspection);
        signal?.throwIfAborted();
        const preflight = await this.confirmPrintPreflight(serial, initialStatus, inspection);
        const confirmedStatus = await this.getSafetyStatus(host, serial, token);
        requirements = this.validateLoadedGcodeState(confirmedStatus, inspection);
        this.assertPrintPreflight(confirmedStatus, preflight);
        assertActive();
        signal?.throwIfAborted();
        const remotePath = path.posix.join(path.posix.dirname(filename), uniquePrintName(filename));
        try {
            await this.ftpUpload(host, token, filePath, `/${remotePath}`);
        }
        catch (error) {
            const hint = ftpsRefusalHint(error, model);
            if (hint) {
                if (error instanceof Error)
                    error.message += hint;
                else
                    throw new Error(`${String(error)}${hint}`);
            }
            throw error;
        }
        signal?.throwIfAborted();
        const dispatchStatus = await this.getSafetyStatus(host, serial, token);
        requirements = this.validateLoadedGcodeState(dispatchStatus, inspection);
        this.assertPrintPreflight(dispatchStatus, preflight);
        const printer = await this.getPrinter(host, serial, token);
        assertActive();
        signal?.throwIfAborted();
        const watcher = this.watchDispatch(printer, host, serial, token, dispatchStatus, assertActive);
        this.recordFlightDispatch(host, serial, remotePath, requirements, resumeFile);
        markPrintCommandSent();
        try {
            await invokeWithoutAck(printer, new GCodeFileCommand({ fileName: remotePath }));
        }
        catch (error) {
            watcher.dispose();
            throw error;
        }
        this.recordCheckedJob(host, serial, remotePath, requirements, resumeFile, true, preflight.clearedTokens ?? []);
        const dispatch = await watcher.settled();
        return {
            status: "success", uploaded: true, printRequested: true, dispatch, remotePath,
            ...(inspection.insert_plan ? { insert_plan: inspection.insert_plan } : {}),
            // counterpart_print_progress reports this as job.name (the printer reports no subtask_name for raw G-code).
            jobName: path.posix.basename(remotePath),
            message: dispatch === "started"
                ? `The printer accepted and started ${remotePath}.`
                : `Sent the print command for ${remotePath}; the printer has not reported starting yet. Check get_printer_status before assuming it is printing.`,
        };
    }
    /**
     * A published print command is not proof the printer took it. Listen to the
     * reports the printer pushes anyway (no extra pushall polling on weak P1
     * boards): a new command-verification HMS means the firmware refused the
     * command; PREPARE/SLICING/RUNNING means it started. Attach before publishing.
     */
    watchDispatch(printer, host, serial, token, before, assertActive) {
        const windowMs = dispatchCheckMs();
        if (windowMs === 0)
            return { settled: async () => { assertActive(); return "unconfirmed"; }, dispose: () => { } };
        const key = (entry) => `${Number(entry?.attr)}:${Number(entry?.code)}:${entry?.timestamp ?? ""}`;
        const known = new Set((Array.isArray(before?.raw?.hms) ? before.raw.hms : []).map(key));
        const judge = (report) => {
            const hms = Array.isArray(report?.hms) ? report.hms : [];
            if (hms.some((entry) => Number(entry?.attr) === COMMAND_VERIFICATION_HMS.attr &&
                Number(entry?.code) === COMMAND_VERIFICATION_HMS.code && !known.has(key(entry))))
                return "rejected";
            if (["PREPARE", "SLICING", "RUNNING"].includes(String(report?.gcode_state ?? "").toUpperCase()))
                return "started";
            return undefined;
        };
        let resolveOutcome;
        const outcome = new Promise((resolve) => { resolveOutcome = resolve; });
        const onRaw = (topic, payload) => {
            if (topic !== `device/${serial}/report`)
                return;
            let parsed;
            try {
                parsed = JSON.parse(payload.toString());
            }
            catch {
                return;
            }
            const verdict = judge(parsed?.print);
            if (verdict)
                resolveOutcome(verdict);
        };
        const cancelled = () => { try {
            assertActive();
            return false;
        }
        catch {
            return true;
        } };
        printer?.on?.("rawMessage", onRaw);
        const timer = setTimeout(() => resolveOutcome(undefined), windowMs);
        // A stop during the window must not end as "accepted and started".
        const cancelCheck = setInterval(() => { if (cancelled())
            resolveOutcome("cancelled"); }, 250);
        const dispose = () => {
            clearTimeout(timer);
            clearInterval(cancelCheck);
            printer?.off?.("rawMessage", onRaw);
            resolveOutcome(undefined);
        };
        return {
            dispose,
            settled: async () => {
                let verdict;
                try {
                    verdict = await outcome;
                }
                finally {
                    dispose();
                }
                // Nothing pushed during the window: take one full report, not a polling loop.
                if (verdict === undefined && !cancelled()) {
                    try {
                        verdict = judge((await this.getSafetyStatus(host, serial, token))?.raw);
                    }
                    catch { /* stays unconfirmed */ }
                }
                if (verdict === "rejected") {
                    // Nothing started, so there is no checked job to resume or clear later.
                    this.checkedJobs.delete(`${host}\n${serial}`);
                    throw new PrinterRefusal("printer-command-rejected", COMMAND_REJECTED_MESSAGE);
                }
                if (verdict === "cancelled" || cancelled())
                    throw new Error(DISPATCH_CANCELLED_MESSAGE);
                return verdict ?? "unconfirmed";
            },
        };
    }
    async startJob(host, serial, token, filename, bambuModel, signal) {
        assertDirectPrintSupported(bambuModel, serial);
        const normalizedModel = normalizeModel(bambuModel);
        if (!normalizedModel)
            throw new Error("A supported bambuModel is required before printing.");
        if (normalizedModel === "h3c" || SERIAL_MODELS[serial.trim().toUpperCase().slice(0, 3)] === "H3C") {
            throw new Error("H3C requires a matching sliced 3MF project with AMS-3H mappings. Use print_3mf.");
        }
        const remotePath = printerFilePath(filename, bambuModel, serial);
        if (!remotePath.toLowerCase().endsWith(".gcode")) {
            throw new Error("Remote starts require inspectable .gcode. Use print_3mf with the local project for .3mf printing.");
        }
        return withPrinterOperation(host, serial, async (assertActive) => {
            const directory = await fs.mkdtemp(path.join(os.tmpdir(), "bambu-remote-check-"));
            const localPath = path.join(directory, path.basename(remotePath));
            try {
                await this.ftpDownload(host, token, remotePath, localPath);
                // Send a unique copy of the downloaded, inspected bytes. Starting the
                // original remote name would allow it to change after inspection.
                return await withPrintSnapshot(localPath, snapshot => this.printRawPrepared(host, serial, token, snapshot, remotePath, bambuModel, assertActive, signal));
            }
            finally {
                await fs.rm(directory, { recursive: true, force: true });
            }
        });
    }
    async ftpDownload(host, token, remotePath, localPath) {
        assertBambuToken(token);
        const client = acceptUnspecifiedPasvHost(new FTPClient(15000));
        try {
            await client.access({ host, port: 990, user: "bblp", password: token, secure: "implicit", secureOptions: ftpsSecureOptions(host) });
            pinProxiedFtps(client, host);
            await this.waitForTlsSession(client);
            const size = await client.size(`/${remotePath}`);
            if (!Number.isFinite(size) || size <= 0 || size > 512 * 1024 * 1024)
                throw new Error("Remote print file is empty or exceeds the 512 MiB inspection limit.");
            await client.downloadTo(localPath, `/${remotePath}`);
        }
        finally {
            client.close();
        }
    }
    /**
     * Capture a single JPEG frame from the printer's chamber camera.
     *
     * Protocol per https://github.com/Doridian/OpenBambuAPI/blob/main/video.md
     *
     *   Connect TLS to <host>:6000 (self-signed cert -- skip verification).
     *   Send an 80-byte auth packet:
     *     [0..4]   uint32 LE  payload size = 0x40  (64)
     *     [4..8]   uint32 LE  type         = 0x3000
     *     [8..12]  uint32 LE  flags        = 0
     *     [12..16] uint32 LE  0
     *     [16..48] "bblp" + null padding to 32 bytes
     *     [48..80] access token + null padding to 32 bytes
     *
     *   The server then streams frames as repeating:
     *     [0..4]   uint32 LE  payload size
     *     [4..8]   uint32 LE  itrack (0)
     *     [8..12]  uint32 LE  flags  (1)
     *     [12..16] uint32 LE  0
     *     [16..16+payloadSize] JPEG (FF D8 ... FF D9)
     *
     * Verified models per upstream docs: A1, A1 mini, P1S, P1P. X1/X1C/X1E
     * and P2S use RTSP on port 322 instead. H2/H2S/H2D/H2C/H3C/X2D
     * use the same RTSP path.
     *
     * Read-only; no confirm gate. Default 8s timeout for cold-start latency.
     */
    cameraStreamStart(host, serial, token, options = {}) {
        assertSupportedTarget(serial, options.bambuModel);
        const fps = cameraNumber(options.fps, 1, 0.2, 2, "fps");
        const idleTimeoutMs = cameraNumber(options.idleTimeoutMs, 30000, 5000, 120000, "idle_timeout_ms", true);
        const model = normalizeModel(options.bambuModel) ?? "";
        const tcp = TCP_CAMERA_MODELS.has(model);
        if (!tcp && !RTSP_CAMERA_MODELS.has(model))
            throw new Error("camera_stream_start requires a supported bambu_model or BAMBU_MODEL");
        assertBambuToken(token);
        const { stream, status } = this.cameraStreams.start(JSON.stringify([host, serial]), { transport: tcp ? "tcp-6000" : "rtsps-322", fps, idleTimeoutMs,
            skipFirstFrame: tcp, open: handlers => tcp ? openTcpCameraSource(host, token, handlers) : openRtspCameraSource(host, token, fps, handlers, options.ffmpegPath) });
        return { status, transport: stream.transport, fps: stream.fps, startedAt: stream.startedAt };
    }
    async cameraStreamFrame(host, serial, options = {}) {
        const sinceSeq = cameraNumber(options.sinceSeq, 0, 0, Number.MAX_SAFE_INTEGER, "since_seq", true);
        const waitMs = cameraNumber(options.waitMs, 0, 0, 10000, "wait_ms", true);
        const minChange = cameraNumber(options.minChange, 0.02, 0, 1, "min_change");
        const maxWidth = options.maxWidth === undefined ? undefined : cameraNumber(options.maxWidth, 300, 1, 4096, "max_width", true);
        const maxBytes = options.maxBytes === undefined ? undefined : cameraNumber(options.maxBytes, 42000, 4096, 5000000, "max_bytes", true);
        if (options.changedOnly !== undefined && typeof options.changedOnly !== "boolean")
            throw new Error("changed_only must be a boolean");
        return this.cameraStreams.get(JSON.stringify([host, serial]))?.frame({ ...options, sinceSeq, waitMs, minChange, maxWidth, maxBytes }) ?? { status: "stopped", seq: 0 };
    }
    async cameraSelect(host, serial, token, camera) {
        if (camera !== "main" && camera !== "birdseye")
            throw new Error("Choose main or birdseye.");
        assertSupportedTarget(serial);
        const read = async () => {
            const status = await this.getSafetyStatus(host, serial, token);
            const observation = status.observation;
            if (normalizeModel(status.model) !== "h3c" || status.stale || observation?.source !== "mqtt" ||
                !Number.isFinite(observation.requestedAt) || !Number.isFinite(observation.receivedAt) ||
                observation.receivedAt < observation.requestedAt || observation.receivedAt > Date.now()) {
                throw new Error("A fresh H3C camera report is required.");
            }
            const view = liveCamera(status.raw);
            if (!view || view.available.length < 2)
                throw new Error("The printer did not report both live cameras.");
            return view.active;
        };
        if (await read() === camera)
            return { active: camera, changed: false };
        const printer = await this.getPrinter(host, serial, token);
        // Snapshots reuse stream frames. Discard the previous lens even if confirmation times out.
        this.cameraStreamStop(host, serial);
        await printer.publish({ camera: {
                command: "change_liveview_cam_idx", camera_id: camera === "main" ? 4 : 5,
                peer_name: "studio", version: 1, sequence_id: "0",
            } });
        for (const delay of [650, 1200, 2000]) {
            await new Promise(resolve => setTimeout(resolve, delay));
            try {
                if (await read() === camera)
                    return { active: camera, changed: true };
            }
            catch {
                // Command already published. Ignore transient mid-switch reports until the confirmation window ends.
            }
        }
        throw new Error("Camera change unconfirmed. Check get_printer_status before retrying.");
    }
    cameraStreamStop(host, serial) { this.cameraStreams.stop(JSON.stringify([host, serial])); return { status: "stopped" }; }
    async cameraSnapshot(host, serial, token, options = {}) {
        if (options.compact && !options.savePath) {
            throw new Error("camera_snapshot with compact: true requires save_path so the captured image is written to disk.");
        }
        const timeoutMs = options.timeoutMs ?? 8000;
        assertSupportedTarget(serial, options.bambuModel);
        const stream = this.cameraStreams.get(JSON.stringify([host, serial]));
        if (stream && !stream.stopped) {
            const frame = await snapshotFrame(stream, timeoutMs, options.capturedAfter);
            if (frame.status !== "frame" || !frame.base64)
                throw new Error("The active camera stream has not produced a live frame");
            const jpeg = Buffer.from(frame.base64, "base64");
            if (options.savePath)
                await (await import("node:fs/promises")).writeFile(options.savePath, jpeg);
            return { status: "success", format: "image/jpeg", sizeBytes: jpeg.length,
                ...(options.compact ? {} : { base64: jpeg.toString("base64") }),
                transport: stream.transport, capturedAt: frame.capturedAt,
                ...(options.savePath ? { savedTo: options.savePath } : {}) };
        }
        const model = (options.bambuModel ?? "").toLowerCase();
        const RTSP_MODELS = RTSP_CAMERA_MODELS;
        if (!model) {
            throw new Error("camera_snapshot requires bambu_model or BAMBU_MODEL so it can choose the correct Bambu camera protocol.");
        }
        if (RTSP_MODELS.has(model)) {
            assertBambuToken(token);
            const jpeg = await this.fetchRtspCameraFrame(host, token, timeoutMs, options.ffmpegPath);
            const result = {
                status: "success",
                format: "image/jpeg",
                sizeBytes: jpeg.length,
                ...(options.compact ? {} : { base64: jpeg.toString("base64") }),
                transport: "rtsps-322",
                capturedAt: new Date().toISOString(),
            };
            if (options.savePath) {
                const fsSync = await import("node:fs");
                fsSync.writeFileSync(options.savePath, jpeg);
                result.savedTo = options.savePath;
            }
            return result;
        }
        if (model && !TCP_CAMERA_MODELS.has(model)) {
            throw new Error(`camera_snapshot: model "${model}" is not a known Bambu Lab printer model. Supported: ${[...TCP_CAMERA_MODELS, ...RTSP_MODELS].sort().join(", ")}`);
        }
        assertBambuToken(token);
        const jpeg = await this.fetchTcpCameraFrame(host, token, timeoutMs);
        const result = {
            status: "success",
            format: "image/jpeg",
            sizeBytes: jpeg.length,
            ...(options.compact ? {} : { base64: jpeg.toString("base64") }),
            transport: "tcp-6000",
            capturedAt: new Date().toISOString(),
        };
        if (options.savePath) {
            const fsSync = await import("node:fs");
            fsSync.writeFileSync(options.savePath, jpeg);
            result.savedTo = options.savePath;
        }
        return result;
    }
    /**
     * Pull a single JPEG frame from the printer's RTSP/RTSPS stream using
     * ffmpeg. Used for X1, P2S, H2-family printers, and X2D.
     *
     * URL pattern verified against HA bambulab's models.py example:
     *   rtsps://bblp:<access_code>@<host>:322/streaming/live/1
     *
     * ffmpeg invocation:
     *   ffmpeg -tls_verify 0 -rtsp_transport tcp -i <url> -frames:v 1 -f image2 -c:v mjpeg -y <out>
     *
     * -tls_verify 0 accepts the printer's self-signed certificate. This is
     * consistent with the existing local-device TLS/FTPS paths, which do not
     * have a public CA chain or hostname that ffmpeg can validate. The
     * connection is still encrypted and remains scoped to the configured
     * printer host. -rtsp_transport tcp avoids UDP NAT/firewall issues.
     * -frames:v 1 makes ffmpeg exit as soon as one frame lands. -y overwrites
     * the temp file.
     */
    async fetchRtspCameraFrame(host, token, timeoutMs, ffmpegPath, explicitTlsOption = true) {
        const fsSync = await import("node:fs");
        const os = await import("node:os");
        const pathMod = await import("node:path");
        const { spawn } = await import("node:child_process");
        const deadline = Date.now() + timeoutMs;
        const tmpOut = pathMod.join(os.tmpdir(), `bambu-snap-${Date.now()}-${Math.random().toString(16).slice(2)}.jpg`);
        const url = `rtsps://bblp:${encodeURIComponent(token)}@${host}:322/streaming/live/1`;
        const bin = ffmpegPath ?? "ffmpeg";
        const useTlsOption = explicitTlsOption && !this.ffmpegWithoutTlsVerify.has(bin);
        // Note: ffmpeg's `-stimeout` was removed in 8.0 and renamed across the
        // 5.x/6.x line; we rely on the outer kill timer instead so we don't
        // have to detect ffmpeg version. -rtsp_transport tcp avoids UDP NAT
        // headaches; -frames:v 1 makes ffmpeg exit on first frame.
        const args = [
            ...(useTlsOption ? ["-tls_verify", "0"] : []),
            "-rtsp_transport", "tcp",
            "-i", url,
            "-frames:v", "1",
            "-f", "image2",
            "-c:v", "mjpeg",
            "-y",
            "-loglevel", "error",
            tmpOut,
        ];
        return new Promise((resolve, reject) => {
            let stderr = "";
            const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
            const killTimer = setTimeout(() => {
                try {
                    proc.kill("SIGKILL");
                }
                catch { /* ignore */ }
                reject(new Error(`camera_snapshot: ffmpeg timed out after ${timeoutMs}ms`));
            }, timeoutMs + 1000);
            proc.stderr.on("data", (d) => { stderr += d.toString(); });
            proc.on("error", (err) => {
                clearTimeout(killTimer);
                if (err.code === "ENOENT") {
                    reject(new Error(`camera_snapshot: ffmpeg binary not found at "${bin}". Install with \`brew install ffmpeg\` or pass ffmpegPath.`));
                }
                else {
                    reject(err);
                }
            });
            proc.on("close", (code) => {
                clearTimeout(killTimer);
                if (code !== 0) {
                    // Some Linux builds accept RTSPS but reject the TLS option on the
                    // RTSP demuxer. Retry only this local argument error, once.
                    const remaining = deadline - Date.now();
                    if (useTlsOption && remaining > 0 && /Option tls_verify not found\./.test(stderr)) {
                        this.ffmpegWithoutTlsVerify.add(bin);
                        fsSync.rmSync(tmpOut, { force: true });
                        resolve(this.fetchRtspCameraFrame(host, token, remaining, ffmpegPath, false));
                        return;
                    }
                    // Strip access code from error messages so we don't leak credentials.
                    const safeStderr = stderr.split(encodeURIComponent(token)).join("<token-redacted>").split(token).join("<token-redacted>").trim();
                    reject(new Error(`camera_snapshot: ffmpeg exited ${code}. stderr: ${safeStderr.slice(-1000)}`));
                    try {
                        fsSync.unlinkSync(tmpOut);
                    }
                    catch { /* ignore */ }
                    return;
                }
                try {
                    const jpeg = fsSync.readFileSync(tmpOut);
                    fsSync.unlinkSync(tmpOut);
                    if (jpeg.length < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
                        reject(new Error("camera_snapshot: ffmpeg produced output that does not start with JPEG SOI"));
                        return;
                    }
                    resolve(jpeg);
                }
                catch (err) {
                    reject(err);
                }
            });
        });
    }
    /**
     * Open the TLS-on-6000 socket, send the 80-byte auth packet, and return
     * a live JPEG frame. The printer first replays the last frame it buffered,
     * which after an idle period can show the chamber as it was long ago (a
     * finished part still on the bed), so that frame and any byte-identical
     * repeat of it are discarded and the next frame returned; live frames always
     * differ by sensor noise. If no live frame arrives in time, this fails rather
     * than return a possibly stale image.
     */
    async fetchTcpCameraFrame(host, token, timeoutMs, port = 6000) {
        const tls = await import("node:tls");
        const auth = cameraAuth(token);
        return new Promise((resolve, reject) => {
            let settled = false;
            let frames = 0;
            let buffered;
            const finish = (err, jpeg) => {
                if (settled)
                    return;
                settled = true;
                clearTimeout(timer);
                socket.destroy();
                if (err)
                    reject(err);
                else if (jpeg)
                    resolve(jpeg);
                else
                    reject(new Error("camera_snapshot: ended without jpeg payload"));
            };
            const unfinished = (reason) => new Error(frames
                ? `camera_snapshot: ${reason} after only the printer's buffered frame, which may be stale; no live frame arrived. Retry, or raise timeout_ms.`
                : `camera_snapshot: ${reason} before a full JPEG frame arrived`);
            const timer = setTimeout(() => finish(unfinished(`timed out after ${timeoutMs}ms`)), timeoutMs);
            const parse = cameraFrameParser(jpeg => {
                frames++;
                if (!buffered)
                    buffered = jpeg;
                else if (!jpeg.equals(buffered))
                    finish(null, jpeg);
            }, error => finish(error));
            const socket = tls.connect({
                host,
                port,
                rejectUnauthorized: false,
                // The printer uses TLS for confidentiality but presents a self-signed cert.
                // Same trust posture as the FTPS path (basic-ftp with rejectUnauthorized: false).
            }, () => {
                socket.write(auth);
            });
            socket.on("data", parse);
            socket.on("error", (err) => finish(err));
            socket.on("end", () => finish(unfinished("connection ended")));
        });
    }
    /**
     * Delete a single file from the printer's SD card via FTPS.
     *
     * Destructive. Caller MUST set confirm=true; otherwise we return without
     * touching the printer. Path is normalized the same way uploadFile()
     * normalizes -- if the caller passes a bare filename, we look in cache/.
     * Path traversal (`..`) is rejected.
     *
     * Only the printer-managed directories (cache/, timelapse/, logs/) are
     * accepted as parents to avoid letting an agent wander further into the
     * filesystem than expected. On printers that store files at the FTP root,
     * "/<name>" (as list_printer_files reports it) names a file there.
     */
    async deleteFile(host, serial, token, filename, confirm, model) {
        if (confirm !== true) {
            return {
                status: "skipped",
                deleted: false,
                remotePath: filename,
                message: "delete_printer_file requires confirm:true. No FTP request was made.",
            };
        }
        const remotePath = allowedRemoteFilePath("delete_printer_file", "delete", filename, model, serial);
        assertSupportedTarget(serial, model);
        await this.verifyControlTarget(host, serial, token);
        await this.ftpDelete(host, token, `/${remotePath}`);
        return {
            status: "success",
            deleted: true,
            remotePath,
        };
    }
    /**
     * Download a single file from the printer's SD card via FTPS.
     *
     * Read-only toward the printer: nothing on the SD card is deleted, replaced
     * or moved, and no MQTT connection is opened. Path addressing and allowed
     * directories match deleteFile(). The bytes land in a temporary sibling of
     * save_path and are renamed into place only after the received size matches
     * the printer's SIZE reply, so a failed or short transfer leaves no partial
     * file behind and an existing local file is replaced only with
     * overwrite:true.
     */
    async downloadFile(host, serial, token, filename, savePath, overwrite, model) {
        if (typeof savePath !== "string" || savePath.trim().length === 0) {
            throw new Error("download_printer_file: save_path is required.");
        }
        const remotePath = allowedRemoteFilePath("download_printer_file", "download", filename, model, serial);
        const destination = path.resolve(savePath);
        const missing = (error) => {
            if (error?.code === "ENOENT")
                return undefined;
            throw error;
        };
        const missingOrLoop = (error) => {
            if (error?.code === "ENOENT" || error?.code === "ELOOP")
                return undefined;
            throw error;
        };
        const existingLink = await fs.lstat(destination).catch(missing);
        const existingTarget = existingLink?.isSymbolicLink()
            ? await fs.stat(destination).catch(missingOrLoop)
            : existingLink;
        if (existingLink?.isDirectory() || existingTarget?.isDirectory()) {
            throw new Error(`download_printer_file: save_path ${destination} is a directory; pass a file path.`);
        }
        if (existingLink && overwrite !== true) {
            throw new Error(`download_printer_file: ${destination} already exists. Pass overwrite:true to replace it. Nothing was downloaded.`);
        }
        const parent = path.dirname(destination);
        const parentInfo = await fs.stat(parent).catch(missing);
        if (!parentInfo?.isDirectory()) {
            throw new Error(`download_printer_file: parent folder ${parent} does not exist.`);
        }
        const partial = path.join(parent, `.download-${randomBytes(8).toString("hex")}.part`);
        let bytes;
        let sha256;
        try {
            const transfer = await this.ftpDownloadFile(host, token, remotePath, partial);
            bytes = transfer.size;
            sha256 = transfer.sha256;
            const received = (await fs.stat(partial)).size;
            if (transfer.received !== bytes || received !== bytes) {
                throw new Error(`download_printer_file: received ${received} of ${bytes} bytes for ${remotePath}; nothing was saved.`);
            }
            if (overwrite === true) {
                await fs.rename(partial, destination);
            }
            else {
                try {
                    await fs.link(partial, destination);
                    await fs.rm(partial, { force: true }).catch(() => { });
                }
                catch (error) {
                    const code = error?.code;
                    if (code === "EEXIST") {
                        throw new Error(`download_printer_file: ${destination} already exists. Pass overwrite:true to replace it. Nothing was saved.`);
                    }
                    if (code === "EPERM" ||
                        code === "ENOTSUP" ||
                        code === "EOPNOTSUPP" ||
                        code === "ENOSYS" ||
                        code === "EISDIR" ||
                        code === "EINVAL") {
                        let destHandle;
                        try {
                            destHandle = await fs.open(destination, "wx");
                        }
                        catch (openError) {
                            if (openError?.code === "EEXIST") {
                                throw new Error(`download_printer_file: ${destination} already exists. Pass overwrite:true to replace it. Nothing was saved.`);
                            }
                            throw openError;
                        }
                        let closePending = true;
                        try {
                            const srcHandle = await fs.open(partial, "r");
                            try {
                                const buffer = Buffer.allocUnsafe(64 * 1024);
                                for (;;) {
                                    const { bytesRead } = await srcHandle.read(buffer, 0, buffer.length, null);
                                    if (bytesRead === 0)
                                        break;
                                    for (let offset = 0; offset < bytesRead;) {
                                        const { bytesWritten } = await destHandle.write(buffer, offset, bytesRead - offset);
                                        if (bytesWritten <= 0)
                                            throw new Error("download_printer_file: short local write.");
                                        offset += bytesWritten;
                                    }
                                }
                            }
                            finally {
                                await srcHandle.close().catch(() => { });
                            }
                            closePending = false;
                            await destHandle.close();
                        }
                        catch (copyError) {
                            if (closePending)
                                await destHandle.close().catch(() => { });
                            await fs.rm(destination, { force: true }).catch(() => { });
                            throw copyError;
                        }
                        await fs.rm(partial, { force: true }).catch(() => { });
                    }
                    else {
                        throw error;
                    }
                }
            }
        }
        catch (error) {
            await fs.rm(partial, { force: true }).catch(() => { });
            throw error;
        }
        return {
            status: "success",
            remotePath,
            savedTo: destination,
            bytes,
            sha256,
        };
    }
    /**
     * Download one SD-card file over FTPS into an exclusively created partial
     * file, hashing on the fly and aborting immediately if the transfer exceeds
     * the printer's reported size (which is capped at 512 MiB).
     */
    async ftpDownloadFile(host, token, remotePath, localPath) {
        assertBambuToken(token);
        const client = acceptUnspecifiedPasvHost(new FTPClient(15000));
        let handle;
        let sink;
        let closing = false;
        let pendingWrite = Promise.resolve();
        try {
            await client.access({
                host,
                port: 990,
                user: "bblp",
                password: token,
                secure: "implicit",
                secureOptions: ftpsSecureOptions(host),
            });
            pinProxiedFtps(client, host);
            await this.waitForTlsSession(client);
            const absoluteRemote = remotePath.startsWith("/") ? remotePath : `/${remotePath}`;
            const size = await client.size(absoluteRemote);
            if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_PRINTER_FILE_DOWNLOAD_BYTES) {
                throw new Error(`download_printer_file: ${remotePath} is empty, has no readable size, or exceeds the 512 MiB download limit.`);
            }
            handle = await fs.open(localPath, "wx");
            const fileHandle = handle;
            const hash = createHash("sha256");
            let received = 0;
            sink = new Writable({
                write(chunk, _encoding, callback) {
                    if (closing) {
                        callback(new Error(`download_printer_file: transfer aborted for ${remotePath}; nothing was saved.`));
                        return;
                    }
                    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                    received += buf.length;
                    if (received > size) {
                        callback(new Error(`download_printer_file: transfer exceeded reported size ${size} bytes for ${remotePath}; nothing was saved.`));
                        return;
                    }
                    hash.update(buf);
                    const task = (async () => {
                        for (let offset = 0; offset < buf.length;) {
                            if (closing)
                                throw new Error(`download_printer_file: transfer aborted for ${remotePath}; nothing was saved.`);
                            const { bytesWritten } = await fileHandle.write(buf, offset, buf.length - offset);
                            if (bytesWritten <= 0)
                                throw new Error("download_printer_file: short local write.");
                            offset += bytesWritten;
                        }
                    })();
                    pendingWrite = task.catch(() => { });
                    task.then(() => callback(), callback);
                },
            });
            await client.downloadTo(sink, absoluteRemote);
            await pendingWrite;
            const completedHandle = handle;
            handle = undefined;
            await completedHandle.close();
            return { size, received, sha256: hash.digest("hex") };
        }
        finally {
            closing = true;
            if (sink) {
                sink.on("error", () => { });
                sink.destroy();
            }
            await pendingWrite;
            await handle?.close().catch(() => { });
            client.close();
        }
    }
    /**
     * Delete a single remote file via FTPS, using basic-ftp directly so we
     * get the same TLS-session-ticket handshake as ftpUpload().
     */
    async ftpDelete(host, token, remotePath) {
        assertBambuToken(token);
        const client = acceptUnspecifiedPasvHost(new FTPClient(15000));
        try {
            await client.access({
                host,
                port: 990,
                user: "bblp",
                password: token,
                secure: "implicit",
                secureOptions: ftpsSecureOptions(host),
            });
            pinProxiedFtps(client, host);
            await this.waitForTlsSession(client);
            const absoluteRemote = remotePath.startsWith("/") ? remotePath : `/${remotePath}`;
            await client.remove(absoluteRemote);
        }
        finally {
            client.close();
        }
    }
    /**
     * Upload a file to the printer via FTP using basic-ftp directly.
     * Bypasses bambu-js's sendFile which has a double-path bug (ensureDir CDs
     * into the target directory, then uploadFrom uses the full relative path
     * again, resulting in e.g. /cache/cache/file.3mf).
     */
    async ftpUpload(host, token, localPath, remotePath, onProgress) {
        assertBambuToken(token);
        const client = acceptUnspecifiedPasvHost(new FTPClient(15000));
        try {
            await client.access({
                host,
                port: 990,
                user: "bblp",
                password: token,
                secure: "implicit",
                secureOptions: ftpsSecureOptions(host),
            });
            // With TLS 1.3 the session ticket arrives asynchronously; basic-ftp calls
            // getSession() when opening the data channel and gets undefined if the
            // ticket hasn't arrived yet, causing a fresh TLS negotiation that Bambu
            // printers reject. Wait for the session ticket before proceeding.
            pinProxiedFtps(client, host);
            await this.waitForTlsSession(client);
            // Use absolute path to avoid CWD side-effects
            const absoluteRemote = remotePath.startsWith("/") ? remotePath : `/${remotePath}`;
            const parentDir = path.posix.dirname(absoluteRemote);
            let createdCacheDir = false;
            let entries;
            try {
                entries = await client.list(parentDir);
            }
            catch (error) {
                if (parentDir === "/cache" && isFtpCode(error, 550)) {
                    await this.createMissingCacheDir(client, error);
                    createdCacheDir = true;
                    entries = [];
                }
                else {
                    throw error;
                }
            }
            const destinationName = path.posix.basename(absoluteRemote).toLowerCase();
            if (entries.some(entry => entry.name.toLowerCase() === destinationName)) {
                throw new Error(`Refusing to overwrite existing printer file ${absoluteRemote}. Choose a new filename.`);
            }
            const fileData = await fs.readFile(localPath);
            // Small writes, so a multi-megabyte job on a slow SD card is not mistaken for a stall.
            try {
                await uploadBytes(client, fileData, absoluteRemote, { onProgress });
            }
            catch (error) {
                // Freshly formatted drives (e.g. P2S USB drives running vsFTPd 3.0.5) may have no
                // cache/ folder yet: LIST /cache returns empty and STOR fails with 553. Check the
                // root and create /cache once with an absolute MKD (no CWD mutation), then retry.
                if (parentDir === "/cache" && !createdCacheDir && isFtpCode(error, 553)) {
                    await this.createMissingCacheDir(client, error);
                    createdCacheDir = true;
                    await uploadBytes(client, fileData, absoluteRemote, { onProgress });
                }
                else {
                    throw error;
                }
            }
        }
        finally {
            client.close();
        }
    }
    /**
     * Create /cache on the printer's drive only when a fresh root listing confirms
     * no cache entry exists. If /cache already exists (or the root cannot be listed),
     * rethrow the original error so real permission or firmware refusals stay intact.
     */
    async createMissingCacheDir(client, originalError) {
        let root;
        try {
            root = await client.list("/");
        }
        catch {
            throw originalError;
        }
        const cacheEntry = root.find(entry => entry.name.toLowerCase() === "cache");
        if (cacheEntry) {
            if (!cacheEntry.isDirectory && !cacheEntry.isSymbolicLink) {
                throw ftpStorageError(originalError, `The printer's storage has a file named ${cacheEntry.name} at the root instead of a cache/ directory.`, true);
            }
            throw originalError;
        }
        try {
            await client.send("MKD /cache");
        }
        catch (mkdError) {
            const detail = mkdError instanceof Error ? mkdError.message : String(mkdError);
            throw ftpStorageError(originalError, `The printer's storage has no cache/ folder and refused to create it (${detail}); ` +
                "check that the SD card or USB drive is mounted and writable, or restart the printer.");
        }
    }
    async waitForTlsSession(ftpClient) {
        const socket = ftpClient.ftp?.socket;
        if (!socket || typeof socket.getSession !== "function")
            return;
        if (socket.getSession())
            return;
        // Only TLS 1.3 sends NewSessionTicket post-handshake; TLS 1.2 already has
        // its session after handshake (or never sends one), so do not stall 1 s.
        const protocol = typeof socket.getProtocol === "function" ? socket.getProtocol() : undefined;
        if (protocol && protocol !== "TLSv1.3")
            return;
        await new Promise((resolve) => {
            const timeout = setTimeout(resolve, 1000);
            socket.once("session", () => {
                clearTimeout(timeout);
                resolve();
            });
        });
    }
    async disconnectAll() {
        await this.printerStore.disconnectAll();
    }
}
