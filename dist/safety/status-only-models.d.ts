/** Optional setup metadata. These values describe a monitor and never enter the printer model allowlist. */
export declare function statusOnlyChoices(): {
    value: string;
    label: string;
    prefixes: string[];
}[];
/** The status-only model value ("p3c") a reported model id, model name or value names, if any. */
export declare function statusOnlyModel(value: unknown): string | undefined;
/** The status-only model value a returned serial number's prefix names, if any. */
export declare function statusOnlyModelFromSerial(serial: unknown): string | undefined;
/** Bambu's display name ("P3C") for a status-only model id, model name or value. */
export declare function statusOnlyDisplayName(value: unknown): string | undefined;
/** Bambu's display name for a status-only printer's serial number. */
export declare function statusOnlyDisplayNameFromSerial(serial: unknown): string | undefined;
/** Use only to restrict actions and describe a configured printer. Never evidence for starting a job. */
export declare function statusOnlyPrinterName(serial: unknown, model: unknown): string | undefined;
/** A saved model or serial can restrict an operation, never authorize one. */
export declare function assertSupportedTarget(serial: unknown, model?: unknown, requested?: unknown): void;
/** Additional IDs from Bambu Studio device definitions for discovery and display only. */
export declare const ANNOUNCED_MODEL_IDS: Readonly<Record<string, string>>;
/**
 * Display only. Firmware IDs take priority over a model inferred by the MQTT
 * library. A configured serial is the last resort, never live safety evidence.
 * N1 and N7 are the discovery IDs for A1 mini and P2S.
 */
export declare function reportDisplayModel(data: Record<string, any>, serial: string, modelIds: Readonly<Record<string, string>>, serialModels: Readonly<Record<string, string>>): string;
/** Whether a model id ("N11"), model name ("Bambu Lab P3C") or model value ("p3c") names a status-only printer. */
export declare function isStatusOnlyModel(value: unknown): boolean;
/** Why an operation on a printer that reported itself as status-only was refused before anything was sent to it. */
export declare function statusOnlyMessage(value: unknown): string;
/** Refuses an operation on a printer whose fresh report identified it as status-only, before anything is sent. */
export declare function assertNotStatusOnly(observedModel: unknown): void;
/** Why a status-only model was refused as a bambu_model value. */
export declare function statusOnlyModelValueMessage(value: unknown): string;
