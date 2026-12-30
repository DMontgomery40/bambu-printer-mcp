/** Optional, independent shop limits. Only the MCP host can supply these at
 * startup. A project, tool argument, editable preset or tag cannot set them.
 * The strict parser rejects an invalid set. The runtime isolates bad rows.
 * The caller always checks the actual machine and live feed separately. */
export type Declaration = {
    material: string;
    max_nozzle_c: number;
    source: string;
};
export declare function declarations(raw: string | undefined, builtin: (name: string) => string | undefined): (name: unknown) => Readonly<Declaration> | undefined;
/** Isolate malformed or conflicting host rows without discarding valid siblings.
 * Built-in materials can never be overridden, and duplicate names invalidate
 * both entries so a conflicting row can never raise or weaken a ceiling. */
export declare function isolatedDeclarations(raw: string | undefined, builtin: (name: string) => string | undefined): {
    lookup: (name: unknown) => Readonly<Declaration> | undefined;
    rejected: string[];
};
