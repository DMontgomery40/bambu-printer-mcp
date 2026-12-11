/** Optional setup metadata. These values describe a monitor and never enter the printer model allowlist. */
export declare function statusOnlyChoices(): {
    value: string;
    label: string;
    prefixes: string[];
}[];
/** The status-only model value ("h3c") a reported model id, model name or value names, if any. */
export declare function statusOnlyModel(value: unknown): string | undefined;
/** The status-only model value a returned serial number's prefix names, if any. */
export declare function statusOnlyModelFromSerial(serial: unknown): string | undefined;
/** Bambu's display name ("H3C") for a status-only model id, model name or value. */
export declare function statusOnlyDisplayName(value: unknown): string | undefined;
/** Bambu's display name for a status-only printer's serial number. */
export declare function statusOnlyDisplayNameFromSerial(serial: unknown): string | undefined;
/** Use only to restrict actions and describe a configured printer. Never evidence for starting a job. */
export declare function statusOnlyPrinterName(serial: unknown, model: unknown): string | undefined;
/** A saved model or serial can restrict an operation, never authorize one. */
export declare function assertSupportedTarget(serial: unknown, model?: unknown): void;
/** The printer may send a model id, a name, or just a serial in a sparse report. */
export declare function reportedStatusOnlyName(data: Record<string, any>, serial?: string): string | undefined;
/** Whether a model id ("N10"), model name ("Bambu Lab H3C") or model value ("h3c") names a status-only printer. */
export declare function isStatusOnlyModel(value: unknown): boolean;
/** Why an operation on a printer that reported itself as status-only was refused before anything was sent to it. */
export declare function statusOnlyMessage(value: unknown): string;
/** Refuses an operation on a printer whose fresh report identified it as status-only, before anything is sent. */
export declare function assertNotStatusOnly(observedModel: unknown): void;
/** Why a status-only model was refused as a bambu_model value. */
export declare function statusOnlyModelValueMessage(value: unknown): string;
