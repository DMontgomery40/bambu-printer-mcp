type Finding = {
    name: string;
    status: "checked" | "issue" | "unresolved";
    detail: string;
};
type Purpose = {
    declared?: boolean;
    interlocks?: {
        status: string;
        reason?: string;
        unverified_components?: number;
        partial_directions?: boolean;
        inferred_screen?: {
            advisory_only?: boolean;
            assumed_free_play_mm?: number;
            total_soft_components?: number;
            screened_components?: number;
            not_screened?: number;
            locked_all_axes?: number;
            initial_overlap?: number;
            contact_slop?: number;
            inconclusive?: number;
            open_path?: number;
            excessive_play?: number;
            objects?: {
                parts?: {
                    open_axes?: string[];
                    excessive_play_axes?: string[];
                }[];
            }[];
        };
        coverage?: {
            total_unverified?: number;
            partial_directions?: number;
            partial_direction_interfaces?: {
                name: string;
                tested: string[];
                untested_axes: string[];
            }[];
        };
    };
    assembly?: boolean;
    payloads?: {
        body: string;
        mass_g: number;
    }[];
    requirements?: {
        requirement: string;
        status: string;
        says: string;
        unverified_capacity?: boolean;
        unverified_mass?: boolean;
        unverified_contact?: boolean;
        sampled_only?: boolean;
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
            weight_of?: string;
            area_mm2?: number;
        }[];
    };
    not_checked?: string[];
    load_pose?: string;
    press_n?: number;
    jolt_g?: number;
    mass_basis?: {
        name: string;
        basis: string;
        g_cm3?: number;
        scenario_g_cm3?: number;
        source?: string;
    }[];
    rest_friction?: {
        body: string;
        static_mu: number;
        source: string;
    }[];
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
        complete?: boolean;
        reason?: string;
        incomplete_reason?: string;
        issues?: string[];
    };
};
export declare function interlockAdvice(p?: Purpose): string;
/** Compact findings come from the inspector. The build script's stdout is never evidence. */
export declare function designChecks(p: Purpose | undefined, files: Files, signal?: AbortSignal): Promise<{
    three_mf_sha256?: string | undefined;
    stl_sha256: string;
} | {
    design_checks: {
        scope: string;
        conditions: string[];
        findings: Finding[];
        limitations: string[];
        id: string;
    };
    three_mf_sha256?: string | undefined;
    stl_sha256: string;
}>;
export {};
