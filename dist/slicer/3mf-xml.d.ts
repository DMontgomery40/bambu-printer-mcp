/** Encode text for a quoted XML attribute, preserving whitespace through XML parsing. */
export declare function xmlAttribute(value: string): string;
/** Studio 02.08.02.61 bbs_3mf.cpp writes object opt_serialize values without XML escaping.
 * Only repair its single-line key/value metadata form. Unexpected malformed XML fails closed. */
export declare function escapedModelSettings(xml: string): Promise<string>;
/** Normalize only a newly produced/restored slice, before caching or handing it to the client. */
export declare function normalize3mfMetadata(filePath: string): Promise<void>;
/**
 * Bambu Studio CLI crashes with SIGSEGV (BambuStudio.cpp:2162) when a 3MF declares BambuStudio/OrcaSlicer
 * Application or BambuStudio:3mfVersion metadata in 3D/3dmodel.model without Metadata/project_settings.config.
 * Checks the central directory lazily first (zero mesh inflation for normal archives); only when that broken
 * combination is present, writes a sanitized copy into workDir so the CLI imports it cleanly as a generic 3MF.
 */
export declare function sanitizePartialStudio3mf(filePath: string, workDir: string): Promise<string>;
