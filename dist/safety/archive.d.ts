import type JSZip from 'jszip';
export declare const MAX_PRINT_FILE_BYTES: number;
/** Read no more than the fixed print-artifact limit, even if the file grows. */
export declare function readBoundedPrintFile(filePath: string): Promise<Buffer>;
export interface Safe3mfInspector {
    has(name: string): boolean;
    names(): string[];
    sizeOf(name: string): number | undefined;
    read(name: string): Promise<Buffer | undefined>;
}
/**
 * Inspect verified ZIP entries without inflating meshes, then inflate only named entries under
 * archive.ts's fixed bounds (MAX_ENTRY_BYTES, MAX_TOTAL_BYTES, native maxOutputLength, CRC32).
 */
export declare function inspectSafe3mfEntries(bytes: Buffer): Safe3mfInspector;
export declare function inspectSafe3mfFile(filePath: string): Promise<{
    bytes: Buffer;
    archive: Safe3mfInspector;
}>;
/** JSZip stamps every rebuilt entry with the current second, even if the input
 * was identical. Normalize timestamps only in the new archive we are writing.
 * The actual slicer input (including all metadata and insert plans) stays hashed. */
export declare function reproducibleProject(zip: JSZip): JSZip;
/** Bounded native inflation prevents false size fields from making JSZip allocate
 * unbounded output. Populate JSZip only with the verified, uniquely named bytes. */
export declare function loadSafe3mfArchive(bytes: Buffer): Promise<JSZip>;
export declare function readSafe3mfArchive(filePath: string): Promise<{
    bytes: Buffer;
    zip: JSZip;
}>;
