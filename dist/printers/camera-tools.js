/** Additive stream tools; discovery is the capability check for older clients. */
const routing = {
    host: { type: "string", description: "Printer LAN host or IP; defaults to the configured Bambu host." },
    bambu_serial: { type: "string", description: "Printer serial number; defaults to the configured serial and identifies its shared stream." },
    bambu_token: { type: "string", description: "Printer LAN access code; defaults to the configured access code." },
};
const frameSchema = {
    type: "object", properties: {
        status: { type: "string", enum: ["frame", "unchanged", "stopped", "unavailable"] }, seq: { type: "integer", minimum: 0 },
        capturedAt: { type: "string" }, width: { type: "integer" }, height: { type: "integer" },
        format: { type: "string", const: "image/jpeg" }, base64: { type: "string" }, change: { type: "number" },
        reason: { type: "string", enum: ["no-camera", "auth", "unreachable"] },
    }, required: ["status", "seq"],
};
const lenses = ["main", "birdseye"];
const lensName = (id) => id === 4 ? "main" : id === 5 ? "birdseye" : undefined;
export function liveCamera(raw) {
    const info = raw?.ipcam ?? raw?.print?.ipcam;
    const active = lensName(info?.current_liveview);
    const ids = info?.support_liveview_cams;
    if (!active || !Array.isArray(ids))
        return;
    const available = lenses.filter((_, i) => ids.includes(i + 4));
    if (available.includes(active))
        return { active, available };
}
export const CAMERA_STREAM_TOOLS = [
    { name: "camera_select", description: "Switch the H3C live view for all viewers. A change closes the local cached stream. Restart it to watch the new camera.",
        inputSchema: { type: "object", properties: { ...routing, camera: { type: "string", enum: [...lenses], description: "Choose main for the chamber view or birdseye for the optional overhead camera." } }, required: ["camera"], additionalProperties: false },
        outputSchema: { type: "object", properties: { active: { type: "string", enum: [...lenses] }, changed: { type: "boolean" } }, required: ["active", "changed"] } },
    { name: "camera_stream_start", description: "Start or renew one persistent camera connection for this printer. Call only while watched; it closes automatically after idle_timeout_ms without a viewer request. camera_snapshot then reuses its latest frame. No printer motion or print commands.",
        inputSchema: { type: "object", properties: { ...routing, bambu_model: { type: "string", description: "Bambu model used to select the camera transport; defaults to BAMBU_MODEL." }, fps: { type: "number", minimum: 0.2, maximum: 2, default: 1, description: "Maximum processed frames per second. The first viewer sets the rate until the stream closes." }, idle_timeout_ms: { type: "integer", minimum: 5000, maximum: 120000, default: 30000, description: "Close the shared connection after this many milliseconds without a viewer request." } }, additionalProperties: false },
        outputSchema: { type: "object", properties: { status: { type: "string", enum: ["started", "running"] }, transport: { type: "string", enum: ["tcp-6000", "rtsps-322"] }, fps: { type: "number" }, startedAt: { type: "string" } }, required: ["status", "transport", "fps", "startedAt"] } },
    { name: "camera_frame", description: "Read the shared camera stream, optionally waiting up to 10 seconds. Returns JPEG only when newer than since_seq and visibly changed (32×18 grayscale difference). Retain the last delivered frame's seq on unchanged. max_width resizes JPEG to the viewer. Does not start a stopped stream.",
        inputSchema: { type: "object", properties: { ...routing, since_seq: { type: "integer", minimum: 0, default: 0, description: "Sequence of the last delivered JPEG; retain it when a result is unchanged." }, wait_ms: { type: "integer", minimum: 0, maximum: 10000, default: 0, description: "Maximum time to await a newer changed frame; zero returns immediately." }, max_width: { type: "integer", minimum: 1, maximum: 4096, description: "Optional maximum JPEG width in pixels, preserving aspect ratio and never enlarging." }, max_bytes: { type: "integer", minimum: 4096, maximum: 5000000, description: "Optional maximum encoded JPEG bytes. Downscales further at quality 70 when needed; base64 adds about one third plus protocol overhead. Use 42000 for a two-second 30 KB/s viewer budget." }, changed_only: { type: "boolean", default: true, description: "Return JPEG only when its thumbnail differs enough from the last delivered frame." }, min_change: { type: "number", minimum: 0, maximum: 1, default: 0.02, description: "Minimum mean absolute grayscale thumbnail difference, normalized from zero to one." } }, additionalProperties: false }, outputSchema: frameSchema },
    { name: "camera_stream_stop", description: "Close this printer's camera connection and free its cached frames. Other printers keep their own streams. Active viewers may restart it; normally let the idle timeout close a shared stream.",
        inputSchema: { type: "object", properties: routing, additionalProperties: false }, outputSchema: { type: "object", properties: { status: { type: "string", const: "stopped" } }, required: ["status"] } },
];
export function cameraNumber(value, fallback, min, max, name, integer = false) {
    const n = value === undefined ? fallback : value;
    if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isSafeInteger(n)))
        throw new Error(`${name} must be ${integer ? "an integer" : "a number"} from ${min} to ${max}`);
    return n;
}
