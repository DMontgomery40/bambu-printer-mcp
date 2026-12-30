export declare const insertFile = "Metadata/counterpart_inserts.config";
export declare const assemblyFile = "Metadata/counterpart_assembly.config";
export declare const partMarker = "counterpart_part_meshes CP-INSERT-PREVIEW-V1";
export declare const partNote = "Preview only. The STL lacks the hardware guide. Print the original 3MF or rebuild the complete assembly and its insert positions.";
export declare function rejectInsertPreview(buffer: Buffer): void;
export declare function checkInsertPreview(path: string): Promise<void>;
