export declare const inDesignWorker: boolean;
export declare function workerAllows(name: string): boolean;
type Tool = {
    name: string;
    description?: string;
    inputSchema?: unknown;
};
export declare function workerTools<T extends Tool>(tools: T[]): T[];
export {};
