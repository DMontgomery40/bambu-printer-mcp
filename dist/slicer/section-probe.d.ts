type Stiffness = {
    tool: number;
    grade: string;
    modulus_mpa: [number, number];
    source: string;
    road_axes?: {
        across_over_along: number;
        shear_over_along: number;
        nu12: number;
    };
};
type Probe = {
    window_mm?: [number, number, number, number];
    axis?: "x" | "y";
    object_id?: number;
    fixture?: "three_point" | "clamp_min" | "clamp_max";
    force_n?: number;
    materials?: Stiffness[];
};
export declare const sectionProbeInput: {
    type: string;
    additionalProperties: boolean;
    description: string;
    properties: {
        window_mm: {
            type: string;
            minItems: number;
            maxItems: number;
            items: {
                type: string;
                minimum: number;
                maximum: number;
            };
        };
        axis: {
            type: string;
            enum: string[];
        };
        object_id: {
            type: string;
            minimum: number;
            maximum: number;
        };
        fixture: {
            type: string;
            enum: string[];
        };
        force_n: {
            type: string;
            exclusiveMinimum: number;
            maximum: number;
        };
        materials: {
            type: string;
            minItems: number;
            maxItems: number;
            items: {
                type: string;
                additionalProperties: boolean;
                required: string[];
                properties: {
                    tool: {
                        type: string;
                        minimum: number;
                        maximum: number;
                    };
                    grade: {
                        type: string;
                        minLength: number;
                        maxLength: number;
                        pattern: string;
                    };
                    source: {
                        type: string;
                        minLength: number;
                        maxLength: number;
                        pattern: string;
                    };
                    road_axes: {
                        type: string;
                        additionalProperties: boolean;
                        description: string;
                        required: string[];
                        properties: {
                            across_over_along: {
                                type: string;
                                minimum: number;
                                maximum: number;
                            };
                            shear_over_along: {
                                type: string;
                                minimum: number;
                                maximum: number;
                            };
                            nu12: {
                                type: string;
                                minimum: number;
                                maximum: number;
                            };
                        };
                    };
                    modulus_mpa: {
                        type: string;
                        minItems: number;
                        maxItems: number;
                        items: {
                            type: string;
                            minimum: number;
                            maximum: number;
                        };
                    };
                };
            };
        };
    };
};
export declare function validatedProbe(value: unknown): Promise<Probe>;
export declare function probeProgram(code: string, diameters: number[], p: Probe): {
    status: string;
    reason: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    limits: string;
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
} | {
    status: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    limits: string;
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
} | {
    status: string;
    reason: string;
    window_mm: [number, number, number, number];
    span_mm: number;
    axis: "x" | "y" | undefined;
    bin_width_mm: number;
    tools: {
        tool: number;
        volume_mm3: number;
        mean_area_mm2: number;
        mean_direction_cosine_squared: number;
    }[];
    limits: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
} | {
    status: string;
    centerline_drift_mm: number;
    infill_tag_volume_fraction: number;
    area_over_centerline_envelope: number;
    flags: string[];
    area_mm2: number[];
    second_moment_mm4: number[];
    depth_mm: number[];
    window_mm: [number, number, number, number];
    span_mm: number;
    axis: "x" | "y" | undefined;
    bin_width_mm: number;
    tools: {
        tool: number;
        volume_mm3: number;
        mean_area_mm2: number;
        mean_direction_cosine_squared: number;
    }[];
    limits: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
} | {
    status: string;
    missing_tools: number[];
    reason: string;
    centerline_drift_mm: number;
    infill_tag_volume_fraction: number;
    area_over_centerline_envelope: number;
    flags: string[];
    area_mm2: number[];
    second_moment_mm4: number[];
    depth_mm: number[];
    window_mm: [number, number, number, number];
    span_mm: number;
    axis: "x" | "y" | undefined;
    bin_width_mm: number;
    tools: {
        tool: number;
        volume_mm3: number;
        mean_area_mm2: number;
        mean_direction_cosine_squared: number;
    }[];
    limits: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
} | {
    travel_mm?: number[] | undefined;
    status: string;
    fixture: "three_point" | "clamp_min" | "clamp_max";
    force_n: number;
    inputs: Stiffness[];
    scenarios: {
        coarse_travel_mm: number;
        bin_sensitivity: number;
        travel_mm: number;
        ei_n_mm2: number[];
        neutral_z_mm: number[];
        largest_compliance_contribution_at_mm: number;
        peak_nominal_fiber_strain: number;
        moduli: string;
    }[];
    flags: string[];
    centerline_drift_mm: number;
    infill_tag_volume_fraction: number;
    area_over_centerline_envelope: number;
    area_mm2: number[];
    second_moment_mm4: number[];
    depth_mm: number[];
    window_mm: [number, number, number, number];
    span_mm: number;
    axis: "x" | "y" | undefined;
    bin_width_mm: number;
    tools: {
        tool: number;
        volume_mm3: number;
        mean_area_mm2: number;
        mean_direction_cosine_squared: number;
    }[];
    limits: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
};
export declare function inspectSection(path: string, plateIndex: number, request: unknown): Promise<{
    status: string;
    reason: string;
    gcode_sha256?: undefined;
} | {
    status: string;
    objects: {
        object_id: number | null;
        path_bounds_mm: number[];
        tool_volume_mm3: {
            [k: string]: number;
        };
    }[];
    object_count: number;
    filament_diameter_mm: number[];
    limits: string;
    moves: number;
    arcs: number;
    unknown_features: string[];
    untagged_moves: number;
    instance_labels: {
        [k: string]: {
            model: number;
            copy: number;
        };
    };
    gcode_sha256: string;
    reason?: undefined;
} | {
    status: string;
    gcode_sha256: string;
    reason: string;
}>;
export {};
