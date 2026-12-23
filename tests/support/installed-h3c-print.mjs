// Usage: node installed-h3c-print.mjs <installed package>. Prints an H3C job without a USB drive through that
// package's own code and prints one JSON line. The printer is a stand-in: status is fixed and FTPS/MQTT only record.
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { freshH3c, job } from "./h3c.mjs";

const root = process.argv[2];
const JSZip = createRequire(path.join(root, "package.json"))("jszip");
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "installed-h3c-print-"));
const direct = [], updates = [];
let outcome;
try {
  Object.assign(process.env, { BAMBU_STUDIO_CONFIG: "", BAMBU_RESUME_STATE_DIR: directory, COUNTERPART_RECORD_DIR: directory, BAMBU_DISPATCH_CHECK_MS: "0" });
  const zip = new JSZip();
  zip.file("Metadata/plate_1.gcode", "; filament_colour = #FEC600;#5B6579\n" + job);
  zip.file("Metadata/plate_1.json", JSON.stringify({ filament_ids: [0, 1] }));
  zip.file("Metadata/project_settings.config", JSON.stringify({ printer_model: "Bambu Lab H3C", nozzle_diameter: ["0.4"],
    filament_map: ["1", "1"], filament_type: ["PLA", "PLA"], filament_ids: ["GFA00", "GFA00"], filament_colour: ["#FEC600", "#5B6579"] }));
  const filePath = path.join(directory, "box.gcode.3mf");
  fs.writeFileSync(filePath, await zip.generateAsync({ type: "nodebuffer" }));
  const { BambuImplementation } = await import(pathToFileURL(path.join(root, "dist/printers/bambu.js")).href);
  const printer = new BambuImplementation();
  printer.ftpUpload = async () => direct.push("upload");
  printer.getPrinter = async () => ({ publish: async () => direct.push("publish") });
  printer.getSafetyStatus = async () => {
    const status = freshH3c();
    Object.assign(status.raw, { sdcard: false, home_flag: 0, fun2: "1" });
    return status;
  };
  const { status, storage } = await printer.print3mf("127.0.0.1", "32XTEST", "DUMMY", { projectName: "box", filePath, bambuModel: "h3c",
    plateIndex: 0, nozzleDiameters: [0.4], useAMS: true, amsSlots: [36, 28], onNativeUpdate: line => updates.push(line) });
  outcome = { status, storage };
} catch (error) {
  outcome = { error: error.message, code: error.code };
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
console.log(JSON.stringify({ ...outcome, direct, updates }));
process.exit(0);
