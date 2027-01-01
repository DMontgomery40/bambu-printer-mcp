/** counterpart_print_route: how this server reaches the printer for prints and controls (PRD §8.4). */
import fs from "node:fs";
import path from "node:path";
export const PRINT_ROUTES = ["lan", "cloud", "developer", "open_bamboo_networking"];
/** Modes that are their own local-network route and stay as configured. */
const OWN_LOCAL_MODES = new Set(["bambu_native", "bambu_connect"]);
export function routeOf(connection) {
    if (connection.mode === "open_bamboo_networking")
        return "open_bamboo_networking";
    if (connection.mode === "bambu_network")
        return connection.type === "cloud" ? "cloud" : "lan";
    if (connection.mode === "lan_mqtt_ftps")
        return "developer";
    return "lan";
}
/** The current connection when it is its own local route (X2D native or Bambu Connect); otherwise none. */
export function ownLocalOf(current) {
    return OWN_LOCAL_MODES.has(current.mode) ? current : undefined;
}
/**
 * Every connection, and whether this server can use it (bridgeConfigured: BAMBU_NETWORK_BRIDGE_COMMAND is set).
 * ownLocal is the printer's own local route (X2D native or Bambu Connect), kept apart from the current choice
 * so switching to Developer Mode, Open Bamboo Networking or Bambu Cloud and back returns to it.
 */
export function routeOptions(current, bridgeConfigured, ownLocal = ownLocalOf(current), obn = { available: false, reason: "Open Bamboo Networking is not installed here." }) {
    const signedControls = "Uses the configured authenticated connection for Print, Pause, Resume and Stop.";
    const nativeControls = process.platform === "darwin"
        ? "Uses Bambu Studio's local networking plug-in for Print, Pause, Resume and Stop. On macOS, a locally built helper needs LAN Only and Developer Mode on the printer; Bambu Cloud and Bambu Handy stop working while it is on."
        : "Uses Bambu Studio's local networking plug-in for Print, Pause, Resume and Stop.";
    const obnControls = "Uses the open-source Open Bamboo Networking plug-in (ClusterM/open-bamboo-networking) for Print, Pause, Resume and Stop over your local network. " +
        "Works in LAN Only + Developer Mode with no Bambu software or cloud; also supports user-supplied slicer credentials in obn.conf for non-Developer Mode.";
    const needsBridge = "Needs FULU's BambuNetwork bridge (BAMBU_NETWORK_BRIDGE_COMMAND).";
    const local = bridgeConfigured || Boolean(ownLocal);
    const localControls = ownLocal?.mode === "bambu_native" ? nativeControls : signedControls;
    return [
        { id: "lan", label: "Local network", available: local, ...(local ? {} : { reason: needsBridge }), controls: localControls },
        { id: "cloud", label: "Bambu Cloud", available: bridgeConfigured, ...(bridgeConfigured ? {} : { reason: needsBridge }), controls: signedControls },
        { id: "developer", label: "Local network, Developer Mode", available: true,
            controls: "Pause, Resume and Stop go straight to the printer. Turn on LAN Only and Developer Mode on the printer first; Bambu Cloud and Bambu Handy then stop working for it." },
        { id: "open_bamboo_networking", label: "Open Bamboo Networking", available: obn.available,
            ...(!obn.available && obn.canSetUp ? { canSetUp: true } : {}),
            ...(obn.available ? {} : { reason: obn.reason ?? "Not set up yet. Set up Open Bamboo Networking to use the open-source networking library." }), controls: obnControls },
    ];
}
/**
 * The configured defaults for a route. Cloud and the local network use FULU's BambuNetwork; an X2D native or
 * Bambu Connect setup keeps its own mode for the local network. Developer Mode is the direct LAN route.
 * Open Bamboo Networking uses the open-source drop-in networking plug-in directly through the native helper.
 */
export function connectionForRoute(route, current, bridgeConfigured = true, ownLocal = ownLocalOf(current), obn = { available: false, reason: "Open Bamboo Networking is not installed here." }) {
    const option = routeOptions(current, bridgeConfigured, ownLocal, obn).find(item => item.id === route);
    if (!option?.available)
        throw new Error(`The ${option?.label ?? route} connection isn't available here. ${option?.reason ?? ""}`.trim());
    if (route === "open_bamboo_networking")
        return { mode: "open_bamboo_networking", type: "lan" };
    if (route === "cloud")
        return { mode: "bambu_network", type: "cloud" };
    if (route === "developer")
        return { mode: "lan_mqtt_ftps", type: "lan" };
    return ownLocal ?? { mode: "bambu_network", type: "lan" };
}
/** Set KEY=value lines in a dotenv file, keeping every other line and the file's permissions. */
export function writeEnvValues(file, values) {
    const original = fs.readFileSync(file, "utf8");
    const lines = original.split("\n");
    for (const [key, value] of Object.entries(values)) {
        const pattern = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);
        let found = false;
        for (let index = lines.length - 1; index >= 0; index--) {
            if (!pattern.test(lines[index]))
                continue;
            if (!found) {
                lines[index] = `${key}=${value}`;
                found = true;
            }
            // dotenv lets a later line win: keep one line per key, the one written here.
            else
                lines.splice(index, 1);
        }
        if (!found) {
            if (lines.length && lines[lines.length - 1] === "")
                lines.splice(lines.length - 1, 0, `${key}=${value}`);
            else
                lines.push(`${key}=${value}`);
        }
    }
    const mode = fs.statSync(file).mode & 0o777;
    const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
    fs.writeFileSync(temporary, lines.join("\n"), { mode });
    fs.chmodSync(temporary, mode);
    fs.renameSync(temporary, file);
}
