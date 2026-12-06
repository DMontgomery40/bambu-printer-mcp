/**
 * Scope configured environment printer credentials to the configured default host.
 *
 * When a caller overrides `host` (or `dev_ip`, or a `printer://<host>/...` resource URI)
 * to target a different host than the configured default, environment secrets such as
 * `BAMBU_TOKEN` / `BAMBU_PRINTER_ACCESS_TOKEN` and `BAMBU_SERIAL` must not be attached
 * automatically. Callers targeting another printer must pass that printer's own credentials.
 */
type NormalizedHost = {
    kind: "url";
    origin: string;
} | {
    kind: "host";
    host: string;
};
export declare function normalizeHostIdentity(raw: string): NormalizedHost | null;
export declare function isConfiguredDefaultHost(requestedHost: unknown, defaultHost: string): boolean;
export declare function assertBambuToken(token: string): void;
export declare function resolveBambuHostCredentials(input: {
    requestedHost: unknown;
    requestedSerial: unknown;
    requestedToken: unknown;
    defaultHost: string;
    defaultSerial: string;
    defaultToken: string;
}): {
    host: string;
    bambuSerial: string;
    bambuToken: string;
    sameDefaultHost: boolean;
};
export {};
