export declare function embeddedPrusa(path: string): Promise<string>;
type Control = Partial<Record<string, string>>;
export declare function prusaPlain(files: string[], embedded?: string): string[];
export declare function prusaProcess(keys: Control, files: string[], embedded?: string): string[];
export {};
