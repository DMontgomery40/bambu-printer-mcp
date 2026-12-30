import { createHash } from "node:crypto";
import { readBoundedPrintFile } from "../safety/archive.js";
import { slicerReport } from "../counterpart/sliced-file.js";
/** A slicer can succeed with a different process. Preserve its actual
 * verdict, keep the engineering reason separate and don't hand out a path
 * as though this were the requested result. */
export class SliceReviewError extends Error {
    constructor(code, explanation, native, notices) {
        const report = slicerReport(native, notices);
        const text = report?.message;
        super(text && !explanation.includes(text) ? explanation + "\n" + text : explanation);
        this.code = code;
        this.explanation = explanation;
        this.native = native;
        this.name = "SliceReviewError";
        this.report = report;
    }
    toolError(tool) {
        const dispatch = tool.startsWith("print_") || tool === "process_and_print_stl";
        const detail = {
            tool, code: this.code, status: "error", retryable: false, message: this.message,
            ...(dispatch ? { printOutcome: "not-sent" } : {}),
            ...(this.native !== undefined ? { slicer_result: this.native } : {}),
            ...(this.report ? { slicer_report: this.report } : {}),
            suggestion: this.code === "process-mismatch"
                ? "Compare the effective plate with the requested process. Recheck the design against the printer profile before slicing again."
                : "Review the slicer's advice in slice_stl before printing."
        };
        return { isError: true, structuredContent: detail, content: [{ type: "text", text: this.message }] };
    }
}
export function mismatch(output, reason) {
    const why = reason instanceof Error ? reason.message : "The process could not be verified.";
    const report = slicerReport(output.slicer_result, output.notices);
    if (report?.failed)
        return new SliceReviewError("slicer-error", report.message ?? "The slicer refused this plate.", output.slicer_result, output.notices);
    return new SliceReviewError("process-mismatch", "The slicer produced a file, but the requested process could not be verified. " + why, output.slicer_result, output.notices);
}
/** Only for a new automatic slice on a direct print tool. slice_stl returns
 * the advice to its caller, and an already-sliced file stays on its existing
 * inspection path. Neither goes through this prompt a second time. */
export async function reviewAutoSlice(output, ask) {
    const raw = output.slicer_result;
    if (raw === undefined && !output.notices?.length)
        return output.path;
    const report = slicerReport(raw, output.notices);
    if (!report || report.failed)
        throw new SliceReviewError("slicer-error", report?.message ?? "No usable slicer verdict. Nothing was sent.", raw, output.notices);
    if (!report.message)
        return output.path;
    const reason = "Review the slicer's warning before printing. Nothing was sent.";
    if (!ask)
        throw new SliceReviewError("slicer-warning", reason, raw, output.notices);
    const digest = async () => createHash("sha256").update(await readBoundedPrintFile(output.path)).digest("hex");
    const initial = await digest();
    let accepted = false;
    try {
        const answer = await ask({
            mode: "form", message: report.message,
            requestedSchema: { type: "object", required: ["confirmed"], properties: {
                    confirmed: { type: "boolean", title: "Print anyway", default: false }
                } }
        });
        accepted = answer.action === "accept" && answer.content?.confirmed === true;
    }
    catch {
        throw new SliceReviewError("slicer-warning", reason, raw, output.notices);
    }
    if (!accepted)
        throw new SliceReviewError("slicer-warning", "Print declined. Nothing was sent.", raw, output.notices);
    if (await digest() !== initial)
        throw new SliceReviewError("slicer-warning", "The slice changed during review. Slice again. Nothing was sent.", raw, output.notices);
    return output.path;
}
