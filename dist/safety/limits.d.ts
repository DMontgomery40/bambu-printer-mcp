/** Independent hardware ceilings. Editable slicer profiles never raise these limits.
 * Manufacturer references (verified 2026-09-27):
 * P1P: https://public-cdn.bambulab.com/store/bambulab-P1P-tech-specs.pdf
 * P1S: https://cdn1.bambulab.com/documentation/quick-start-59b0cefdc0fc4/P1S/English%20version-Quick%20Start%20Guide%20for%20P1S.pdf
 * A1: https://bambulab.com/en/a1/tech-specs
 * A1 mini: https://us.store.bambulab.com/products/a1-mini
 * X1/X1C: https://cdn1.bambulab.com/documentation/Quick%20Start%20Guide%20for%20X1%20Combo%26X1-Carbon%20Combo-v1.pdf
 * X1E: https://cdn1.bambulab.com/x1e/spec/Bambu%20Lab%20X1E%20Technical%20Specification.pdf
 * H2D: https://cdn1.bambulab.com/documentation/h2d/en/H2D_Laser_Full_Combo_20250305.pdf
 * H2D Pro: https://bambulab.com/en/h2d-pro/tech-specs
 * H2C: https://csm.bblcdn.com/hub/eca403f48aee405393afc97adbbf6422.pdf
 * H3C: Bambu Studio 211e4497, resources/printers/N10.json and BBL/machine/Bambu Lab H3C 0.4 nozzle.json
 * H2S: https://bambulab.com/it/support/buying-guide
 * P2S: https://blog.bambulab.com/the-icon-redefined-meet-the-p2s-a-completely-reengineered-version-of-the-ultra-productive-p1-series/
 * X2D: https://csm.bblcdn.com/hub/7c58718aaa2e40edab56efb87419a96a.pdf
 * X1-family bed caps use 110 C: 120 C requires verified 110 V supply, unavailable here.
 * A zero chamber cap means no supported active chamber heater, not ambient temperature.
 */
export declare const MACHINE_LIMITS: Readonly<Record<string, {
    nozzle: number;
    bed: number;
    chamber: number;
    volume: readonly number[];
}>>;
/** Printers with two physical nozzles. Bambu Studio numbers the right/main nozzle 0
 * (MAIN_EXTRUDER_ID) and the left/deputy nozzle 1 (DEPUTY_EXTRUDER_ID), and reports one
 * virtual external-spool slot per nozzle: 255 (VIRTUAL_TRAY_MAIN_ID) and 254
 * (VIRTUAL_TRAY_DEPUTY_ID). The single-nozzle H2S is deliberately absent. */
export declare const DUAL_NOZZLE_MODELS: ReadonlySet<string>;
export declare function isDualNozzleModel(model: unknown): boolean;
/** File models a printer accepts besides its own, keyed by the printer's observed model.
 * A P1P with the enclosure upgrade kit still reports itself as a P1P, while its jobs are sliced with the P1S
 * preset. Bambu Studio sends those jobs: resources/printers/C11.json (P1P) lists C12 (P1S) in compatible_machine.
 * The two models have identical MACHINE_LIMITS, and the file is still checked against the printer's own limits. */
export declare const ACCEPTED_FILE_MODELS: Readonly<Record<string, ReadonlySet<string>>>;
export declare function fileModelFitsPrinter(fileModel: string, printerModel: string): boolean;
/** A model name as this server spells model values: case, a "Bambu Lab" prefix, spaces, underscores and hyphens don't count. */
export declare function modelSpelling(value: string): string;
export declare function normalizeModel(value: unknown): string | undefined;
export declare function normalizeMaterial(value: unknown): string | undefined;
export declare function validateTemperature(component: 'nozzle' | 'bed' | 'chamber', value: unknown, model: string, materials?: string[]): number;
/** Inspector-only exception: the caller must have verified the bounded startup
 * purge form and that no layer/deposition has begun. Never use for manual heat. */
export declare function validateStartupPurgeTemperature(value: unknown, model: string, materials: string[]): number;
