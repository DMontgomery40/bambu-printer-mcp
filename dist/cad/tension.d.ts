import { type Exposure } from "./estimate.js";
import type { Axis, Grade } from "./materials.js";
type Point = {
    strain_pct: number;
    stress_mpa: number;
};
type Spec = {
    grade: string;
    family?: string;
    axis: Axis;
    strain_pct: number;
    area_mm2: number;
    exposure?: Exposure;
    branch?: {
        source: string;
        conditions: string;
        points: Point[];
    };
};
export declare function tension(q: Spec, all: Grade[]): {
    status: string;
    next: string;
    grade: string;
    axis: Axis;
    exposure: Exposure;
    area_mm2: number;
    strain_pct: number;
} | {
    limits: string;
    status: string;
    stress_mpa: number[];
    force_n: number[];
    secant_mpa: number[];
    grade: string;
    axis: Axis;
    exposure: Exposure;
    area_mm2: number;
    strain_pct: number;
};
export {};
