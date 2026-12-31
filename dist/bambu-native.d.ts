export type BambuNativeProvider = "bambu" | "open-bamboo-networking";
export declare const BAMBU_NATIVE_PROVIDERS: readonly BambuNativeProvider[];
export declare function normalizeBambuNativeProvider(value?: string): BambuNativeProvider;
export declare function effectiveNativeProvider(explicit?: BambuNativeProvider, env?: NodeJS.ProcessEnv): BambuNativeProvider;
export declare function nextNativeControlSequence(): string;
export type BambuNativePrintOptions = {
    host: string;
    serial: string;
    token: string;
    filePath: string;
    remoteName?: string;
    projectName: string;
    presetName: string;
    plateIndex: number;
    bedType: string;
    useAMS: boolean;
    amsMapping?: string;
    amsMapping2?: string;
    amsMappingInfo?: string;
    nozzleMapping?: string;
    nozzlesInfo?: string;
    bedLeveling?: boolean;
    flowCalibration?: boolean;
    vibrationCalibration?: boolean;
    layerInspect?: boolean;
    /** Bambu Studio's PrintParams auto_* values (0 off, 1 on, 2 auto) and extruder_cali_manual_mode. */
    autoBedLeveling?: number;
    autoFlowCali?: number;
    autoOffsetCali?: number;
    extruderCaliManualMode?: number;
    timelapse?: boolean;
    /** true: the SD card or USB stick; false: internal storage (eMMC); unset: BAMBU_NATIVE_TRY_EMMC_PRINT or internal. Reported as the requested storage. */
    externalStorage?: boolean;
};
export type BambuNativeControlOptions = {
    host: string;
    serial: string;
    token: string;
    messageJson: string;
    qos?: number;
    flag?: number;
};
export type BambuNativeUpdateCallback = (line: string) => void;
export type BambuNativeExecution = {
    signal?: AbortSignal;
    /** Recheck the shared stop/heater-off generation while the helper runs. */
    assertActive?: () => void;
    /** Read and validate fresh printer state immediately before each guarded dispatch. */
    beforeDispatch?: () => Promise<void>;
    /** Which networking plug-in provider to load (defaults to BAMBU_NATIVE_PROVIDER, else "bambu"). */
    provider?: BambuNativeProvider;
};
export type BambuNativeFanCommand = {
    fan: "part" | "auxiliary" | "right_auxiliary" | "chamber";
    fanIndex: 1 | 2 | 3 | 10;
    requestedSpeed: number;
    speed: number;
    messageJson: string;
};
export type BambuNativeTemperatureCommand = {
    component: "bed" | "nozzle";
    requestedTemperature: number;
    temperature: number;
    messageJson: string;
};
/**
 * Hosts for which the native helper and Bambu's networking plug-in exist.
 * Bambu publishes its Linux plug-in for x86-64 only.
 */
export declare function isBambuNativePlatform(platform?: NodeJS.Platform, arch?: string): boolean;
/**
 * Private directory used by `bambu-printer-mcp-native-setup` on Linux. Mirrors
 * nativeHomeDir() in native/bambu-native-print.cpp: empty values count as unset.
 */
export declare function bambuNativeHomeDir(env?: NodeJS.ProcessEnv): string;
export declare const BAMBU_NATIVE_CERTIFICATES: readonly ["slicer_base64.cer", "printer.cer"];
/**
 * The networking plug-in followed by the library it loads from its own
 * directory for the eMMC file tunnel; without it uploads fail with -4.
 */
export declare const BAMBU_NATIVE_PLUGIN_LIBRARIES: readonly ["libbambu_networking.so", "libBambuSource.so"];
/**
 * The pinned Linux plug-in build whose PrintParams layout matches the helper
 * (Bambu Studio v02.09.02.62, network agent 02.09.02.50). The setup installs
 * exactly these files and the server refuses anything else.
 */
export declare const BAMBU_NATIVE_PINNED_PLUGIN: Readonly<{
    version: "02.09.02.50";
    sha256: Readonly<Record<"libbambu_networking.so" | "libBambuSource.so", string>>;
}>;
export type OpenBambooNetworkingTarget = "linux-x64" | "linux-arm64" | "darwin-arm64" | "darwin-x64";
export type OpenBambooNetworkingTargetPin = Readonly<{
    asset: string;
    url: string;
    sha256: string;
    memberPrefix: string;
    members: Readonly<Record<string, string>>;
}>;
/**
 * Pinned ClusterM/open-bamboo-networking release (AGPL-3.0, ABI 02.09.02.99 —
 * exact 46-field PrintParams parity with native/bambu-native-print.cpp).
 * Downloaded separately into the user's private config folder by setup; never
 * bundled into this GPL-2.0 package.
 */
export declare const OPEN_BAMBOO_NETWORKING_PINNED: Readonly<{
    repository: "ClusterM/open-bamboo-networking";
    license: "AGPL-3.0";
    release: "v2.4.1";
    abi: "02.09.02";
    version: "02.09.02.99";
    fuluAbi: "02.05.02";
    targets: Readonly<Record<OpenBambooNetworkingTarget, Readonly<{
        asset: string;
        url: string;
        sha256: string;
        memberPrefix: string;
        members: Readonly<Record<string, string>>;
    }>>>;
}>;
export declare function openBambooNetworkingTarget(platform?: NodeJS.Platform, arch?: string): OpenBambooNetworkingTarget | undefined;
export declare function isOpenBambooNetworkingPlatform(platform?: NodeJS.Platform, arch?: string): boolean;
export declare function openBambooNetworkingPluginLibraries(platform?: NodeJS.Platform): readonly [string, string];
export declare function openBambooNetworkingHomeDir(env?: NodeJS.ProcessEnv): string;
export declare function openBambooNetworkingManagedPaths(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform): {
    home: string;
    helper: string;
    plugin: string;
    sourceLibrary: string;
    certDir: string;
    configDir: string;
    receipt: string;
};
/** Layout shared by the Linux setup script, the server and the helper's environment. */
export declare function bambuNativeManagedPaths(env?: NodeJS.ProcessEnv): {
    home: string;
    helper: string;
    plugin: string;
    certDir: string;
    configDir: string;
    receipt: string;
};
export declare const BAMBU_NATIVE_SOURCE: string;
export declare function sha256Hex(data: Buffer | string): string;
export declare function sha256File(file: string): string;
/**
 * Name the setup from this server's own version, whose helper source it
 * accepts, and its own install directory when that is not the default.
 */
export declare function bambuNativeSetupCommand(version?: string, env?: NodeJS.ProcessEnv): string;
export declare function openBambooNetworkingSetupCommand(version?: string, env?: NodeJS.ProcessEnv): string;
type NativeInstall = {
    helper: string;
    env: Record<string, string>;
};
/**
 * Studio's own plug-in, settings folder and certificates on macOS; each has a setting that replaces it. Mirrors the
 * defaults in native/bambu-native-print.cpp, including its preference for an installed Bambu Connect's plug-in.
 */
export declare function bambuNativeMacPaths(env?: NodeJS.ProcessEnv, isFile?: (file: string) => boolean): {
    plugin: string;
    configDir: string;
    certDir: string;
    certFile: string;
};
/**
 * Check whether the user supplied their own Bambu slicer credentials for OBN
 * Option B (non-Developer Mode signed commands). Only checks file presence;
 * never reads or exposes private key material.
 */
export declare function hasOpenBambooNetworkingSlicerCredentials(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform): boolean;
/**
 * Resolve a complete Open Bamboo Networking installation (ClusterM/open-bamboo-networking).
 * Supports macOS (arm64, x64) and Linux (x64, arm64). Never falls back to Bambu's closed-source
 * plug-in. Verifies SHA-256 of both libraries against OPEN_BAMBOO_NETWORKING_PINNED unless
 * BAMBU_NATIVE_ALLOW_UNPINNED_PLUGIN=1 is explicitly set.
 */
export declare function resolveOpenBambooNetworkingInstall(sendsFile?: boolean): NativeInstall;
export declare function assertOpenBambooNetworkingAvailable(): void;
export declare function openBambooNetworkingUnavailableReason(): string | undefined;
export declare function openBambooNetworkingAvailable(): boolean;
/**
 * Concise, human-readable availability for `counterpart_print_route` (fits well inside
 * Counterpart's route option schema and avoids exposing raw local filesystem paths).
 */
export declare function openBambooNetworkingRouteAvailability(): {
    available: boolean;
    canSetUp?: boolean;
    reason?: string;
};
/**
 * Run this package's own `setup-bambu-native.mjs --provider open-bamboo-networking` installer
 * out of process (so the MCP event loop stays responsive during download and helper compilation),
 * then verify the installed SHA-256-pinned libraries and helper.
 */
export declare function setupOpenBambooNetworking(timeoutMs?: number): Promise<void>;
export declare function getOpenBambooNetworkingStatus(env?: NodeJS.ProcessEnv): Record<string, unknown>;
export declare function checkOpenBambooNetworkingPlugin(execution?: Pick<BambuNativeExecution, "signal">): Promise<Record<string, unknown>>;
export declare function assertBambuNativeAvailable(provider?: BambuNativeProvider): void;
/**
 * True when X2D controls should use the native route. macOS keeps its
 * unconditional routing. Linux opts in only with a complete installation, so
 * stop, pause and heater-off keep their MQTT route otherwise.
 */
export declare function bambuNativeControlsAvailable(): boolean;
/** Why native X2D controls are not used on this host, or undefined when they are. */
export declare function bambuNativeUnavailableReason(): string | undefined;
/**
 * Interrupt this printer's pending print, upload and heating helpers and
 * resolve once they have exited, so none can still dispatch afterwards.
 */
export declare function interruptNativeOperations(serial: string): Promise<void>;
export declare function buildBambuNativeFanCommand(fan: string | number, speed: number, sequenceId?: string): BambuNativeFanCommand;
export declare function buildBambuNativeTemperatureCommand(component: string, temperature: number, sequenceId?: string): BambuNativeTemperatureCommand;
export declare function validateBambuNativeControlMessage(messageJson: string): {
    messageJson: string;
    command: string;
};
/** Public raw input is limited to metadata and read-only calibration queries. */
export declare function validateBambuNativeMetadata(messageJson: string): string;
export declare function sendCommandWithBambuNative(options: BambuNativeControlOptions, execution?: BambuNativeExecution): Promise<Record<string, unknown>>;
export declare function probeBambuNative(host: string, token: string, provider?: BambuNativeProvider): Promise<Record<string, unknown>>;
export declare function printWithBambuNative(options: BambuNativePrintOptions, onUpdate: BambuNativeUpdateCallback | undefined, execution: BambuNativeExecution & {
    beforeDispatch: () => Promise<void>;
}): Promise<Record<string, unknown>>;
export declare function uploadWithBambuNative(options: BambuNativePrintOptions, onUpdate?: BambuNativeUpdateCallback, execution?: BambuNativeExecution): Promise<Record<string, unknown>>;
export {};
