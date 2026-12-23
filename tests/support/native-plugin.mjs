// A stand-in for Bambu's macOS networking plug-in: the same exported symbols, no network code. Every call is
// appended to STUB_PLUGIN_LOG, and STUB_PLUGIN_VERSION is the version it reports.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HELPER_SOURCE = fileURLToPath(new URL("../../native/bambu-native-print.cpp", import.meta.url));

/** Compile the stand-in and create the certificate and config folders a print needs. Returns their settings. */
export function createStubPlugin(directory, { archs = [] } = {}) {
  const source = path.join(directory, "stub-plugin.cpp");
  const plugin = path.join(directory, "plugins", "libbambu_networking.dylib");
  const certDir = path.join(directory, "cert"), configDir = path.join(directory, "config"), log = path.join(directory, "plugin.log");
  for (const folder of [path.dirname(plugin), certDir, configDir]) fs.mkdirSync(folder, { recursive: true });
  for (const name of ["slicer_base64.cer", "printer.cer"]) fs.writeFileSync(path.join(certDir, name), "PLACEHOLDER");
  fs.writeFileSync(log, "");
  fs.writeFileSync(source, `
#define main unused_native_main
#include ${JSON.stringify(HELPER_SOURCE)}
#undef main
#define API extern "C" __attribute__((visibility("default")))
static void note(const std::string &line) { std::ofstream(envOr("STUB_PLUGIN_LOG"), std::ios::app) << line << std::endl; }
static BBL::OnLocalConnectedFn connected;
API std::string bambu_network_get_version() { return envOr("STUB_PLUGIN_VERSION"); }
API void *bambu_network_create_agent(std::string dir) { note("create_agent " + dir); return reinterpret_cast<void *>(1); }
API int bambu_network_destroy_agent(void *) { return 0; }
API int bambu_network_init_log(void *) { return 0; }
API int bambu_network_set_config_dir(void *, std::string dir) { note("config " + dir); return 0; }
API int bambu_network_set_cert_file(void *, std::string dir, std::string file) { note("cert " + dir + "/" + file); return 0; }
API int bambu_network_set_country_code(void *, std::string) { return 0; }
API int bambu_network_start(void *) { return 0; }
API int bambu_network_set_on_local_connect_fn(void *, BBL::OnLocalConnectedFn callback) { connected = callback; return 0; }
API int bambu_network_set_on_printer_connected_fn(void *, std::function<void(std::string)>) { return 0; }
API int bambu_network_set_on_message_fn(void *, std::function<void(std::string, std::string)>) { return 0; }
API int bambu_network_set_on_local_message_fn(void *, std::function<void(std::string, std::string)>) { return 0; }
API int bambu_network_set_queue_on_main_fn(void *, std::function<void(std::function<void()>)>) { return 0; }
API int bambu_network_connect_printer(void *, std::string serial, std::string, std::string, std::string, bool) { connected(0, serial, ""); return 0; }
API int bambu_network_send_message_to_printer(void *, std::string, std::string message, int, int) { note("message " + message); return 0; }
API void bambu_network_install_device_cert(void *, std::string, bool) {}
API int bambu_network_update_cert(void *) { return 0; }
API int bambu_network_start_local_print(void *, BBL::PrintParams p, BBL::OnUpdateStatusFn, BBL::WasCancelledFn) {
    note("print internal=" + std::to_string(p.try_emmc_print) + " mapping=" + p.ams_mapping + " host=" + p.dev_ip + " last=[" + p.queue_plate_id + "]");
    return 0;
}
API int bambu_network_start_send_gcode_to_sdcard(void *, BBL::PrintParams, BBL::OnUpdateStatusFn, BBL::WasCancelledFn, std::function<bool(int, std::string)>) { note("upload"); return 0; }
API int ft_abi_version() { return 1; }
API int ft_tunnel_create(const char *, FT_TunnelHandle **) { return -1; }
API int ft_tunnel_sync_connect(FT_TunnelHandle *) { return -1; }
API void ft_tunnel_release(FT_TunnelHandle *) {}
`);
  execFileSync("clang++", ["-std=c++17", "-O0", "-w", "-dynamiclib", ...archs.flatMap(arch => ["-arch", arch]), source, "-o", plugin],
    // Given two architectures, clang leaves empty folders in TMPDIR.
    { timeout: 120_000, stdio: "pipe", env: { ...process.env, TMPDIR: directory } });
  return {
    plugin, certDir, configDir, log,
    env: { BAMBU_NATIVE_PLUGIN: plugin, BAMBU_NATIVE_CERT_DIR: certDir, BAMBU_NATIVE_CONFIG_DIR: configDir, STUB_PLUGIN_LOG: log, STUB_PLUGIN_VERSION: "02.08.02.60" },
    calls: () => fs.readFileSync(log, "utf8").split("\n").filter(Boolean),
    clear: () => fs.writeFileSync(log, ""),
  };
}

/** The runner's environment without its own Bambu settings, so a developer's real Studio is never used. */
export function withoutBambuSettings(env = process.env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !/^(?:BAMBU|STUB)_/.test(name)));
}
