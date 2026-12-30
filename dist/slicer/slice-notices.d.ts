/** Only the small, actionable part of a slicer diagnostic follows the job.
 * The CLI can print its full arguments, paths and substituted scripts. */
export type NativeNotice = {
    kind: "review" | "advice";
    text: string;
};
export declare function validNotices(items: unknown): items is NativeNotice[];
/** Inspect whole lines from each stream without retaining the log or
 * relying on the last 64 KiB. A bad diagnostic can't fail a valid slice. */
export declare class CliNotices {
    readonly items: NativeNotice[];
    private readonly streams;
    private stream;
    write(name: "out" | "err", bytes: Buffer): void;
    finish(): NativeNotice[];
}
export declare function nativeFeedback(result: Record<string, unknown>, plateWarnings: string[], stream: NativeNotice[]): {
    review: string;
    advice: string;
};
