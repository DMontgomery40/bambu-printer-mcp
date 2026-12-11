import { type BambuClient } from "bambu-node";
/** A changed LAN code must authenticate separately. Never put the code in a log or a connection error. */
export declare function getPrinterKey(host: string, serial: string, token: string): string;
export declare const CONNECT_TIMEOUT_MS = 8000;
/** Version replies and command acknowledgements are not telemetry. */
export declare function isStatusUpdate(change: Record<string, unknown>): boolean;
/** A queued publish can outlive a lost socket. Bound only this read, never retry a printer command. */
export declare function requestStatusUpdate(printer: BambuClient): Promise<void>;
export declare function subscribePrinterReports(client: BambuClient): Promise<void>;
/**
 * One MQTT connection attempt per set of credentials. On link loss retire the
 * socket and its reports together. Only the next caller may open a new socket.
 * A previous client's delayed close, report or connect must not affect it.
 */
export declare abstract class BambuConnections {
    protected readonly printers: Map<string, BambuClient>;
    private readonly connections;
    private readonly retired;
    /** An in-flight poll must not give a retired socket's cached data to a new session. */
    assertCurrent(client: BambuClient): void;
    protected abstract clearReports(key: string): void;
    protected connectOnce(key: string, create: () => BambuClient, observe: (client: BambuClient, current: () => boolean) => void): Promise<BambuClient>;
    /** An emergency command owns its own forced disconnect. */
    forgetPrinter(client: BambuClient): void;
    disconnectAll(): Promise<void>;
}
