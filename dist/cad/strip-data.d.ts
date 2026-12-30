type Series = {
    grade: string;
    stress_mpa: number[];
};
type Test = {
    strain_pct: number[];
    series: Series[];
    source: string;
    sha256: string;
    conditions: string;
    author: string;
    license: string;
    changes: string;
    paper: string;
};
export declare const study: () => Test;
export declare function stripGrade(name: string): Series | undefined;
export {};
