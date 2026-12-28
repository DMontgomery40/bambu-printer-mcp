type Purpose = {
    declared?: boolean;
    assembly?: boolean;
    payloads?: {
        body: string;
        mass_g: number;
    }[];
    requirements?: {
        requirement: string;
        status: string;
        says: string;
        contact_body?: string;
        demand_nm?: number;
        capacity_nm?: number | null;
    }[];
    bound_parameters?: Record<string, number>;
    motions?: {
        name: string;
        poses: number;
    }[];
    structural?: {
        status: string;
        assumptions?: {
            material: {
                name: string;
                source: string;
                modulus_range_mpa: number[];
            };
            print: {
                infill_percent: number;
            };
            temperature: {
                service_c: number;
            };
        };
        loads?: {
            name: string;
            force_n: number[];
        }[];
    };
    not_checked?: string[];
    load_pose?: string;
    mount_types?: string[];
};
type Files = {
    lineage_id: string;
    parameters_sha256: string;
    input_hashes: Record<string, string>;
    stl: string;
    three_mf?: string;
    problems?: string[];
    not_checked?: string[];
    manufacturability?: {
        checked?: boolean;
        issues?: string[];
    };
};
/** Compact findings come from the inspector. The build script's stdout is never evidence. */
export declare function designChecks(p: Purpose | undefined, files: Files, signal?: AbortSignal): Promise<{}>;
export {};
