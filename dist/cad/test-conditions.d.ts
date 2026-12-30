/** Controls that make a measurement transferable. Kept in the printing MCP.
 * The app renders the supplied fields. Incomplete measurements stay in history. */
type Field = {
    id: string;
    label: string;
    numeric?: boolean;
    preset?: string;
    options?: string[];
    example?: string;
};
export type Setup = Record<string, string>;
type Spec = {
    id: string;
    model: string;
    paired: boolean;
};
export declare function setupFields(t: Spec): Field[];
export declare function specimenGeometry(t: Spec): string;
export declare function querySetup(setup: Setup): {
    [k: string]: string;
};
export declare function testScope(t: Spec, setup?: Setup): {
    scopeNote?: string | undefined;
    setup: Setup;
    geometry: string;
    reusable: boolean;
};
export {};
