/**
 * Scope configured environment printer credentials to the configured default host.
 *
 * When a caller overrides `host` (or `dev_ip`, or a `printer://<host>/...` resource URI)
 * to target a different host than the configured default, environment secrets such as
 * `BAMBU_TOKEN` / `BAMBU_PRINTER_ACCESS_TOKEN` and `BAMBU_SERIAL` must not be attached
 * automatically. Callers targeting another printer must pass that printer's own credentials.
 */

type NormalizedHost =
  | { kind: "url"; origin: string }
  | { kind: "host"; host: string };

export function normalizeHostIdentity(raw: string): NormalizedHost | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      // Never treat a URL carrying userinfo (e.g. http://192.168.1.50@evil.com) as matching the default host.
      if (parsed.username || parsed.password) return null;
      return { kind: "url", origin: `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}` };
    } catch {
      return null;
    }
  }
  // Reject whitespace, userinfo (@), paths, queries, fragments, or backslashes in bare hostnames.
  if (/[\s@/?#\\]/.test(trimmed)) return null;
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end < 2) return null;
    const after = trimmed.slice(end + 1);
    if (after && !/^:\d{1,5}$/.test(after)) return null;
    return { kind: "host", host: trimmed.toLowerCase() };
  }
  return { kind: "host", host: trimmed.toLowerCase() };
}

export function isConfiguredDefaultHost(requestedHost: unknown, defaultHost: string): boolean {
  if (requestedHost === undefined || requestedHost === null) return true;
  const raw = String(requestedHost).trim();
  if (!raw) return true;
  const req = normalizeHostIdentity(raw);
  const def = normalizeHostIdentity(defaultHost);
  if (!req || !def) return false;
  if (req.kind === "url" && def.kind === "url") return req.origin === def.origin;
  if (req.kind === "host" && def.kind === "host") return req.host === def.host;
  return false;
}

export function assertBambuToken(token: string): void {
  if (!token || !token.trim()) {
    throw new Error("Bambu LAN access code (bambu_token) is required. Configured environment credentials are only used with the configured default host.");
  }
}

export function resolveBambuHostCredentials(input: {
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
} {
  const rawHost = input.requestedHost !== undefined && input.requestedHost !== null ? String(input.requestedHost).trim() : "";
  const sameDefaultHost = isConfiguredDefaultHost(rawHost, input.defaultHost);
  const host = rawHost || input.defaultHost;
  const explicitSerial = input.requestedSerial !== undefined && input.requestedSerial !== null ? String(input.requestedSerial) : "";
  const explicitToken = input.requestedToken !== undefined && input.requestedToken !== null ? String(input.requestedToken) : "";
  return {
    host,
    bambuSerial: explicitSerial || (sameDefaultHost ? input.defaultSerial : ""),
    bambuToken: explicitToken || (sameDefaultHost ? input.defaultToken : ""),
    sameDefaultHost,
  };
}
