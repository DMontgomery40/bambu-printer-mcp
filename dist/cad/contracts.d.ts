/** cad/1 is the design engine owned by the printer MCP: in by default, left out with CAD_ENABLED=0. Readiness comes from cad_status, not the capability. */
export declare function cadEnabled(env?: NodeJS.ProcessEnv): boolean;
export declare const CAD_CAPABILITY: {
    readonly contract: "cad/1";
    readonly status: "cad_status";
    readonly setup: "cad_setup";
    readonly run: "cad_run";
    readonly checkFit: "cad_check_fit";
    readonly view: "cad_view";
    readonly examples: "cad_examples";
    readonly prompt: "cad_design";
};
export declare const CAD_TOOLS: ({
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            install?: undefined;
            remove?: undefined;
            inputs?: undefined;
            mode?: undefined;
            example?: undefined;
            script?: undefined;
            script_path?: undefined;
            parameters?: undefined;
            output_dir?: undefined;
            name?: undefined;
            role?: undefined;
            final?: undefined;
            timeout_ms?: undefined;
            model?: undefined;
            reference?: undefined;
            transform?: undefined;
            clearance_mm?: undefined;
            compare?: undefined;
            views?: undefined;
            focus?: undefined;
            section?: undefined;
            color?: undefined;
        };
        additionalProperties: boolean;
        required?: undefined;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            install: {
                type: string;
                default: boolean;
                description: string;
            };
            remove: {
                type: string;
                default: boolean;
                description: string;
            };
            inputs?: undefined;
            mode?: undefined;
            example?: undefined;
            script?: undefined;
            script_path?: undefined;
            parameters?: undefined;
            output_dir?: undefined;
            name?: undefined;
            role?: undefined;
            final?: undefined;
            timeout_ms?: undefined;
            model?: undefined;
            reference?: undefined;
            transform?: undefined;
            clearance_mm?: undefined;
            compare?: undefined;
            views?: undefined;
            focus?: undefined;
            section?: undefined;
            color?: undefined;
        };
        additionalProperties: boolean;
        required?: undefined;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            inputs: {
                type: string;
                maxItems: number;
                items: {
                    type: string;
                    properties: {
                        name: {
                            type: string;
                        };
                        path: {
                            type: string;
                        };
                    };
                    required: string[];
                    additionalProperties: boolean;
                };
                description: string;
            };
            mode: {
                type: string;
                enum: string[];
                default: string;
                description: string;
            };
            example: {
                type: string;
                description: string;
            };
            script: {
                type: string;
                maxLength: number;
                description: string;
            };
            script_path: {
                type: string;
                description: string;
            };
            parameters: {
                type: string;
                additionalProperties: boolean;
                description: string;
            };
            output_dir: {
                type: string;
                description: string;
            };
            name: {
                type: string;
                maxLength: number;
                description: string;
            };
            role: {
                type: string;
                enum: string[];
                default: string;
                description: string;
            };
            final: {
                type: string;
                default: boolean;
                description: string;
            };
            timeout_ms: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            install?: undefined;
            remove?: undefined;
            model?: undefined;
            reference?: undefined;
            transform?: undefined;
            clearance_mm?: undefined;
            compare?: undefined;
            views?: undefined;
            focus?: undefined;
            section?: undefined;
            color?: undefined;
        };
        required: string[];
        additionalProperties: boolean;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            name: {
                type: string;
                description: string;
                maxLength?: undefined;
            };
            install?: undefined;
            remove?: undefined;
            inputs?: undefined;
            mode?: undefined;
            example?: undefined;
            script?: undefined;
            script_path?: undefined;
            parameters?: undefined;
            output_dir?: undefined;
            role?: undefined;
            final?: undefined;
            timeout_ms?: undefined;
            model?: undefined;
            reference?: undefined;
            transform?: undefined;
            clearance_mm?: undefined;
            compare?: undefined;
            views?: undefined;
            focus?: undefined;
            section?: undefined;
            color?: undefined;
        };
        additionalProperties: boolean;
        required?: undefined;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            model: {
                type: string;
                description: string;
            };
            reference: {
                type: string;
                description: string;
            };
            transform: {
                type: string;
                description: string;
                properties: {
                    translation_mm: {
                        type: string;
                        items: {
                            type: string;
                        };
                        minItems: number;
                        maxItems: number;
                    };
                    rotation_deg: {
                        type: string;
                        items: {
                            type: string;
                        };
                        minItems: number;
                        maxItems: number;
                    };
                };
                additionalProperties: boolean;
            };
            clearance_mm: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            timeout_ms: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            install?: undefined;
            remove?: undefined;
            inputs?: undefined;
            mode?: undefined;
            example?: undefined;
            script?: undefined;
            script_path?: undefined;
            parameters?: undefined;
            output_dir?: undefined;
            name?: undefined;
            role?: undefined;
            final?: undefined;
            compare?: undefined;
            views?: undefined;
            focus?: undefined;
            section?: undefined;
            color?: undefined;
        };
        required: string[];
        additionalProperties: boolean;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
} | {
    name: string;
    description: string;
    inputSchema: {
        type: "object";
        properties: {
            model: {
                type: string;
                description: string;
            };
            compare: {
                type: string;
                description: string;
            };
            views: {
                type: string;
                minItems: number;
                maxItems: number;
                description: string;
                items: {
                    anyOf: ({
                        type: string;
                        enum: string[];
                        properties?: undefined;
                        required?: undefined;
                        additionalProperties?: undefined;
                    } | {
                        type: string;
                        properties: {
                            azimuth: {
                                type: string;
                                description: string;
                            };
                            elevation: {
                                type: string;
                                minimum: number;
                                maximum: number;
                                description: string;
                            };
                        };
                        required: string[];
                        additionalProperties: boolean;
                        enum?: undefined;
                    })[];
                };
            };
            focus: {
                type: string;
                description: string;
                properties: {
                    center_mm: {
                        type: string;
                        items: {
                            type: string;
                        };
                        minItems: number;
                        maxItems: number;
                    };
                    radius_mm: {
                        type: string;
                        exclusiveMinimum: number;
                    };
                };
                required: string[];
                additionalProperties: boolean;
            };
            section: {
                type: string;
                description: string;
                properties: {
                    axis: {
                        type: string;
                        enum: string[];
                    };
                    at_mm: {
                        type: string;
                        description: string;
                    };
                    keep: {
                        type: string;
                        enum: string[];
                        description: string;
                    };
                };
                required: string[];
                additionalProperties: boolean;
            };
            color: {
                type: string;
                description: string;
            };
            output_dir: {
                type: string;
                description: string;
            };
            timeout_ms: {
                type: string;
                minimum: number;
                maximum: number;
                description: string;
            };
            install?: undefined;
            remove?: undefined;
            inputs?: undefined;
            mode?: undefined;
            example?: undefined;
            script?: undefined;
            script_path?: undefined;
            parameters?: undefined;
            name?: undefined;
            role?: undefined;
            final?: undefined;
            reference?: undefined;
            transform?: undefined;
            clearance_mm?: undefined;
        };
        required: string[];
        additionalProperties: boolean;
    };
    outputSchema: {
        type: "object";
        anyOf: ({
            type: string;
            properties: {
                status: {
                    type: string;
                    const: string;
                };
                code: {
                    type: string;
                    enum: ("cad-uv-missing" | "cad-data-volume-refused" | "cad-setup-busy" | "cad-operation-busy" | "cad-queue-timeout" | "cad-not-ready" | "cad-confinement-unavailable" | "cad-disabled" | "cad-failed")[];
                };
                message: {
                    type: string;
                };
                tool: {
                    type: string;
                };
                retryable: {
                    type: string;
                };
                suggestion: {
                    type: string;
                };
                storage: {
                    type: string;
                    properties: {
                        expected_download_bytes: {
                            type: string;
                        };
                        expected_installed_bytes: {
                            type: string;
                        };
                        installed_bytes: {
                            type: string[];
                        };
                        measurement: {
                            type: string;
                            const: string;
                        };
                        measured_at: {
                            type: string;
                        };
                    };
                    required: string[];
                };
            };
            required: string[];
        } | {
            type: string;
            properties: Record<string, unknown>;
            required: string[];
        })[];
    };
})[];
export declare const CAD_DESIGN_PROMPT: {
    name: string;
    title: string;
    description: string;
    text: string;
};
