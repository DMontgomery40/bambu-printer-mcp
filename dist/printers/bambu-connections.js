import { createHash } from "node:crypto";
import { PushAllCommand } from "bambu-node";
/** A changed LAN code must authenticate separately. Never put the code in a log or a connection error. */
export function getPrinterKey(host, serial, token) {
    return createHash("sha256").update(JSON.stringify([host, serial, token])).digest("hex");
}
// Covers the MQTT handshake *and* subscription setup. The transport's own
// timeout stops at CONNACK, before a printer has a usable report stream.
export const CONNECT_TIMEOUT_MS = 8000;
/** Version replies and command acknowledgements are not telemetry. */
export function isStatusUpdate(change) {
    if (change.command !== undefined && change.command !== "push_status")
        return false;
    return Object.keys(change).some(key => !["model", "modules", "command", "sequence_id", "result"].includes(key));
}
/** A queued publish can outlive a lost socket. Bound only this read, never retry a printer command. */
export async function requestStatusUpdate(printer) {
    let timer;
    try {
        await Promise.race([
            new PushAllCommand().invoke(printer),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error("Printer status request timed out.")), 2000);
            }),
        ]);
    }
    finally {
        clearTimeout(timer);
    }
}
const TRACKING_ERRORS = new Set([
    "Printer model not supported!",
    "OTA module version data not found, unable to determine printer model!",
    "Edge case detected while updating printer status!",
]);
export async function subscribePrinterReports(client) {
    const transport = client;
    const topic = "device/" + client.config.serialNumber + "/report";
    client.on("rawMessage", (source, payload) => {
        if (source !== topic)
            return;
        void transport.onMessage(payload.toString(), topic).catch(error => {
            if (error instanceof SyntaxError)
                return; // Truncated JSON has no usable status.
            if (error instanceof Error && TRACKING_ERRORS.has(error.message) && /[\\/]bambu-node[\\/]/.test(error.stack ?? "")) {
                console.error("[bambu-node] Ignored internal status-tracking error: " + error.message);
                return;
            }
            // Fail this connection on an unexpected parser error. Never log the payload.
            client.emit("client:error", new Error("Could not read the printer report."));
        });
    });
    await new Promise((resolve, reject) => {
        transport.mqttClient.subscribe(topic, (error, grants) => {
            const grant = grants?.find(granted => granted.topic === topic);
            if (error || !grant || ![0, 1, 2].includes(grant.qos)) {
                reject(new Error("Printer report subscription refused. Check the printer serial and LAN access."));
            }
            else
                resolve();
        });
    });
}
/**
 * One MQTT connection attempt per set of credentials. On link loss retire the
 * socket and its reports together. Only the next caller may open a new socket.
 * A previous client's delayed close, report or connect must not affect it.
 */
export class BambuConnections {
    constructor() {
        this.printers = new Map();
        this.connections = new Map();
        this.retired = new WeakSet();
    }
    /** An in-flight poll must not give a retired socket's cached data to a new session. */
    assertCurrent(client) {
        if (this.retired.has(client))
            throw new Error("Printer connection closed during status read.");
    }
    connectOnce(key, create, observe) {
        const connected = this.printers.get(key);
        if (connected)
            return Promise.resolve(connected);
        const existing = this.connections.get(key);
        if (existing)
            return existing.ready;
        const client = create();
        let active = true;
        const transport = client;
        let rejectClosed;
        const closed = new Promise((_, reject) => { rejectClosed = reject; });
        const retire = async (error = new Error("Printer connection closed."), disconnect = true) => {
            if (!active)
                return;
            active = false;
            this.retired.add(client);
            this.connections.delete(key);
            this.printers.delete(key);
            this.clearReports(key);
            rejectClosed(error);
            // bambu-node awaits mqttClient?.end(..., resolve) forever with no socket.
            if (disconnect && transport.mqttClient) {
                try {
                    await client.disconnect(true);
                }
                catch { /* the connection is already retired */ }
            }
        };
        client.on("client:error", error => { void retire(error); });
        client.on("client:disconnect", () => { void retire(); });
        observe(client, () => active);
        // Register before connecting, even if connect() emits an error synchronously.
        const open = async () => {
            if (!active)
                throw new Error("Printer connection closed.");
            const handshake = client.connect();
            // With automatic reconnect disabled MQTT.js can close without emitting
            // "offline" or receiving a DISCONNECT packet (e.g. Wi-Fi goes away).
            transport.mqttClient?.once("close", () => {
                // A socket can disappear without an MQTT DISCONNECT. Notify in-flight
                // fresh reads as well as retiring the cached client and its reports.
                if (active)
                    client.emit("client:disconnect", false);
            });
            await handshake;
            if (!active)
                throw new Error("Printer connection closed.");
            this.printers.set(key, client);
            return client;
        };
        const deadline = setTimeout(() => {
            void retire(new Error("Printer connection timed out. Check the printer and the local network."));
        }, CONNECT_TIMEOUT_MS);
        const ready = Promise.race([closed, Promise.resolve().then(open)]).catch(error => {
            void retire();
            throw error;
        }).finally(() => clearTimeout(deadline));
        this.connections.set(key, { ready, retire });
        return ready;
    }
    /** An emergency command owns its own forced disconnect. */
    forgetPrinter(client) {
        for (const [key, cached] of this.printers) {
            if (cached !== client)
                continue;
            const connection = this.connections.get(key);
            if (connection)
                void connection.retire(undefined, false);
            else {
                this.printers.delete(key);
                this.clearReports(key);
            }
        }
    }
    async disconnectAll() {
        await Promise.all([...this.connections.values()].map(connection => connection.retire()));
    }
}
