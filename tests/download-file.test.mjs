import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client as FTPClient } from "basic-ftp";
import { Client as MCPClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "./support/stdio.mjs";
import { trackedMkdtemp } from "./support/temp.mjs";
import { BambuImplementation } from "../dist/printers/bambu.js";

const credentials = ["192.168.1.50", "039TEST", "ACCESS_TOKEN"];
const sha256 = buffer => createHash("sha256").update(buffer).digest("hex");

function ftp(t, { files = {}, chunks = {}, reportedSizes = {}, sizeError = {}, failDownload = {}, shortWrite = 0, onDownloadStart } = {}) {
  const calls = [];
  t.mock.method(FTPClient.prototype, "access", async options => {
    calls.push(["access", options]);
  });
  t.mock.method(FTPClient.prototype, "size", async remote => {
    calls.push(["size", remote]);
    if (sizeError[remote]) throw sizeError[remote];
    if (remote in reportedSizes) return reportedSizes[remote];
    const data = files[remote];
    if (data === undefined) return -1;
    return typeof data === "number" ? data : data.length;
  });
  t.mock.method(FTPClient.prototype, "downloadTo", async (destination, remote) => {
    calls.push(["downloadTo", destination, remote]);
    await onDownloadStart?.(remote);
    if (failDownload[remote]) {
      const buffer = Buffer.from(String(files[remote] ?? ""));
      const partial = buffer.subarray(0, Math.ceil(buffer.length / 2));
      if (typeof destination === "string") {
        fs.writeFileSync(destination, partial);
      } else {
        // Queue multiple writes without waiting for drain so teardown exercises buffered chunks.
        destination.write(partial);
        destination.write(partial);
      }
      throw failDownload[remote];
    }
    if (chunks[remote]) {
      await pipeline(Readable.from(chunks[remote]), destination);
      return;
    }
    const data = files[remote];
    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data ?? ""));
    const payload = shortWrite ? buffer.subarray(0, Math.max(0, buffer.length - shortWrite)) : buffer;
    if (typeof destination === "string") {
      fs.writeFileSync(destination, payload);
    } else {
      await pipeline(Readable.from([payload]), destination);
    }
  });
  t.mock.method(FTPClient.prototype, "close", () => calls.push(["close"]));
  t.mock.method(FTPClient.prototype, "ensureDir", async () => {
    assert.fail("downloading must never create directories or change the working directory");
  });
  return calls;
}

test("download_printer_file writes the remote bytes to save_path and returns a SHA-256 receipt", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const bytes = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x01, 0xfe, 0xff]);
  const calls = ftp(t, { files: { "/timelapse/video_2026-12-26.avi": bytes } });
  const save = path.join(dir, "video.avi");

  const result = await new BambuImplementation().downloadFile(...credentials, "timelapse/video_2026-12-26.avi", save);

  assert.deepEqual(result, {
    status: "success",
    remotePath: "timelapse/video_2026-12-26.avi",
    savedTo: path.resolve(save),
    bytes: bytes.length,
    sha256: sha256(bytes),
  });
  assert.deepEqual(fs.readFileSync(save), bytes);
  assert.deepEqual(fs.readdirSync(dir), ["video.avi"], "the temporary partial file must not remain");

  const options = calls[0][1];
  assert.equal(options.host, "192.168.1.50");
  assert.equal(options.port, 990);
  assert.equal(options.user, "bblp");
  assert.equal(options.password, "ACCESS_TOKEN");
  assert.equal(options.secure, "implicit");
  assert.equal(options.secureOptions.host, "192.168.1.50");
  assert.deepEqual(calls.slice(1).map(call => call[0]), ["size", "downloadTo", "close"]);
  assert.deepEqual(calls[1], ["size", "/timelapse/video_2026-12-26.avi"]);
  assert.equal(calls[2][2], "/timelapse/video_2026-12-26.avi");
  assert.equal(typeof calls[2][1].write, "function", "downloadTo should receive a bounded writable stream");
});

test("download_printer_file resolves bare names to cache/ and other relative paths inside the allowed directories", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, {
    files: { "/cache/part.3mf": Buffer.from("3mf-bytes"), "/logs/printer.log": Buffer.from("log"), "/timelapse/a.avi": Buffer.from("avi") },
  });
  const printer = new BambuImplementation();

  assert.equal((await printer.downloadFile("h", "01PTEST", "t", "part.3mf", path.join(dir, "part.3mf"))).remotePath, "cache/part.3mf");
  assert.equal((await printer.downloadFile("h", "01PTEST", "t", "logs/printer.log", path.join(dir, "printer.log"))).remotePath, "logs/printer.log");
  assert.equal((await printer.downloadFile("h", "01PTEST", "t", "timelapse/a.avi", path.join(dir, "a.avi"))).remotePath, "timelapse/a.avi");

  assert.deepEqual(calls.filter(call => call[0] === "size").map(call => call[1]), ["/cache/part.3mf", "/logs/printer.log", "/timelapse/a.avi"]);
  assert.equal(fs.readFileSync(path.join(dir, "part.3mf"), "utf8"), "3mf-bytes");
});

test("download_printer_file reads /<name> at the FTP root only on H2-series, A1-series and H3C printers", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, {
    files: { "/checked-1-job.gcode.3mf": Buffer.from("root"), "/cache/checked-1-job.gcode.3mf": Buffer.from("cached") },
  });
  const printer = new BambuImplementation();

  for (const serial of ["31BTEST", "32XTEST", "039TEST", "030TEST"]) {
    const result = await printer.downloadFile("h", serial, "t", "/checked-1-job.gcode.3mf", path.join(dir, `${serial}.3mf`));
    assert.equal(result.remotePath, "checked-1-job.gcode.3mf");
    assert.equal(fs.readFileSync(path.join(dir, `${serial}.3mf`), "utf8"), "root");
  }
  // A configured model fills in an unknown serial prefix, as getFiles and deleteFile use it.
  const configured = await printer.downloadFile("h", "ZZZTEST", "t", "/checked-1-job.gcode.3mf", path.join(dir, "mini.3mf"), false, "a1mini");
  assert.equal(configured.remotePath, "checked-1-job.gcode.3mf");
  // P1S and X2D keep root-style lookups in cache/, and a stale configured model never overrides a known serial prefix.
  const legacy = await printer.downloadFile("h", "01PTEST", "t", "/checked-1-job.gcode.3mf", path.join(dir, "p1s.3mf"), false, "h2c");
  assert.equal(legacy.remotePath, "cache/checked-1-job.gcode.3mf");
  assert.equal(fs.readFileSync(path.join(dir, "p1s.3mf"), "utf8"), "cached");
  const x2dBySerial = await printer.downloadFile("h", "20PTEST", "t", "/checked-1-job.gcode.3mf", path.join(dir, "x2d-serial.3mf"));
  assert.equal(x2dBySerial.remotePath, "cache/checked-1-job.gcode.3mf");
  const x2dByModel = await printer.downloadFile("h", "ZZZTEST", "t", "/checked-1-job.gcode.3mf", path.join(dir, "x2d-model.3mf"), false, "x2d");
  assert.equal(x2dByModel.remotePath, "cache/checked-1-job.gcode.3mf");

  await assert.rejects(printer.downloadFile("h", "039TEST", "t", "/userdata/secrets.bin", path.join(dir, "x")), /refusing to download outside cache\/, timelapse\/, logs\//i);
  await assert.rejects(printer.downloadFile("h", "31BTEST", "t", "/userdata/secrets.bin", path.join(dir, "y")), /refusing to download outside/i);
  assert.equal(calls.filter(call => call[0] === "downloadTo").length, 8);
});

test("download_printer_file rejects path traversal and disallowed directories before contacting the printer", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, {});
  const printer = new BambuImplementation();

  for (const filename of ["../../etc/passwd", "timelapse/../cache/x.avi", "..", "cache/.."]) {
    await assert.rejects(printer.downloadFile(...credentials, filename, path.join(dir, "a")), /path traversal segments are not allowed/i, filename);
  }
  await assert.rejects(printer.downloadFile(...credentials, "userdata/secrets.bin", path.join(dir, "b")), /refusing to download outside cache\/, timelapse\/, logs\//i);
  await assert.rejects(printer.downloadFile(...credentials, "//userdata/secrets.bin", path.join(dir, "c")), /refusing to download outside/i);
  await assert.rejects(printer.downloadFile(...credentials, "", path.join(dir, "d")), /filename is required/i);
  await assert.rejects(printer.downloadFile(...credentials, "   ", path.join(dir, "d2")), /filename is required/i);
  await assert.rejects(printer.deleteFile(...credentials, "   ", true), /filename is required/i);
  await assert.rejects(printer.downloadFile(...credentials, "timelapse/a.avi", "   "), /save_path is required/i);
  for (const bad of ["cache/a.3mf\r\nDELE /cache/b.3mf", "cache/a\0b.3mf", "timelapse\\..\\secret"]) {
    await assert.rejects(printer.downloadFile(...credentials, bad, path.join(dir, "e")), /invalid characters in filename/i, JSON.stringify(bad));
    await assert.rejects(printer.deleteFile(...credentials, bad, true), /invalid characters in filename/i, JSON.stringify(bad));
  }
  for (const malformed of ["cache/", "cache//a.3mf", "cache/.", "/."]) {
    await assert.rejects(printer.downloadFile(...credentials, malformed, path.join(dir, "f")), /empty or "\." path segments/i, malformed);
    await assert.rejects(printer.deleteFile(...credentials, malformed, true), /empty or "\." path segments/i, malformed);
  }
  assert.deepEqual(calls, [], "no FTP request may be made for a rejected path");
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("download_printer_file refuses to replace an existing local file unless overwrite is literally true", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, { files: { "/timelapse/a.avi": Buffer.from("new-bytes") } });
  const save = path.join(dir, "a.avi");
  fs.writeFileSync(save, "old");
  const printer = new BambuImplementation();

  for (const overwrite of [undefined, null, false, "true", 1, "yes"]) {
    await assert.rejects(
      printer.downloadFile(...credentials, "timelapse/a.avi", save, overwrite),
      /already exists\. Pass overwrite:true to replace it\. Nothing was downloaded\./i,
      `overwrite=${JSON.stringify(overwrite)}`
    );
    assert.equal(fs.readFileSync(save, "utf8"), "old");
  }
  assert.deepEqual(calls, [], "an existing destination must be refused before any FTP request");

  const result = await printer.downloadFile(...credentials, "timelapse/a.avi", save, true);
  assert.equal(fs.readFileSync(save, "utf8"), "new-bytes");
  assert.equal(result.bytes, 9);
  assert.equal(result.savedTo, path.resolve(save));
  assert.deepEqual(fs.readdirSync(dir), ["a.avi"]);
});

test("download_printer_file requires an existing parent folder and a file destination", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, { files: { "/cache/a.3mf": Buffer.from("x") } });
  const printer = new BambuImplementation();

  await assert.rejects(printer.downloadFile(...credentials, "a.3mf", path.join(dir, "missing", "a.3mf")), /parent folder .* does not exist/);
  await assert.rejects(printer.downloadFile(...credentials, "a.3mf", dir, true), /is a directory/);
  assert.deepEqual(calls, []);
});

test("download_printer_file rejects empty, unreadable, or over-512 MiB remote files without downloading", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, {
    files: { "/cache/zero.bin": 0, "/cache/unknown.bin": NaN, "/cache/huge.bin": 512 * 1024 * 1024 + 1 },
  });
  const printer = new BambuImplementation();

  for (const filename of ["cache/zero.bin", "cache/unknown.bin", "cache/huge.bin"]) {
    await assert.rejects(
      printer.downloadFile(...credentials, filename, path.join(dir, "out.bin")),
      /empty, has no readable size, or exceeds the 512 MiB download limit/,
      filename
    );
  }
  assert.equal(calls.some(call => call[0] === "downloadTo"), false);
  assert.equal(calls.filter(call => call[0] === "close").length, 3);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("download_printer_file propagates a missing-file error, closes the client and leaves nothing behind", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const missing = Object.assign(new Error("550 Could not get file size."), { code: 550 });
  const calls = ftp(t, { sizeError: { "/timelapse/missing.avi": missing } });

  await assert.rejects(
    new BambuImplementation().downloadFile(...credentials, "timelapse/missing.avi", path.join(dir, "out.avi")),
    error => error === missing
  );
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.deepEqual(calls.at(-1), ["close"]);
});

test("download_printer_file keeps an existing destination and removes the partial file on a short transfer", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, { files: { "/timelapse/clip.avi": Buffer.from("0123456789") }, shortWrite: 2 });
  const save = path.join(dir, "clip.avi");
  fs.writeFileSync(save, "previous");

  await assert.rejects(
    new BambuImplementation().downloadFile(...credentials, "timelapse/clip.avi", save, true),
    /received 8 of 10 bytes for timelapse\/clip\.avi; nothing was saved/
  );
  assert.deepEqual(fs.readdirSync(dir), ["clip.avi"], "no partial file may remain");
  assert.equal(fs.readFileSync(save, "utf8"), "previous");
  assert.deepEqual(calls.at(-1), ["close"]);
});

test("download_printer_file cleans up the partial file when the transfer itself fails", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const failure = Object.assign(new Error("426 Transfer aborted"), { code: 426 });
  const calls = ftp(t, { files: { "/logs/printer.log": "partial-log-bytes" }, failDownload: { "/logs/printer.log": failure } });

  await assert.rejects(
    new BambuImplementation().downloadFile(...credentials, "logs/printer.log", path.join(dir, "printer.log")),
    error => error === failure
  );
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.deepEqual(calls.at(-1), ["close"]);
});

test("download_printer_file aborts mid-stream when bytes exceed the reported SIZE and cleans up", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, {
    chunks: { "/timelapse/oversized.avi": [Buffer.alloc(12, 0x41), Buffer.alloc(12, 0x42)] },
    reportedSizes: { "/timelapse/oversized.avi": 16 },
  });
  const save = path.join(dir, "oversized.avi");
  fs.writeFileSync(save, "keep-me");

  await assert.rejects(
    new BambuImplementation().downloadFile(...credentials, "timelapse/oversized.avi", save, true),
    /transfer exceeded reported size 16 bytes for timelapse\/oversized\.avi; nothing was saved/
  );
  assert.deepEqual(fs.readdirSync(dir), ["oversized.avi"]);
  assert.equal(fs.readFileSync(save, "utf8"), "keep-me");
  assert.deepEqual(calls.at(-1), ["close"]);
});

test("download_printer_file refuses to overwrite a destination created while downloading when overwrite is false", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const save = path.join(dir, "raced.avi");
  const calls = ftp(t, {
    files: { "/timelapse/raced.avi": Buffer.from("downloaded-bytes") },
    onDownloadStart: () => {
      fs.writeFileSync(save, "raced-in-place");
    },
  });

  await assert.rejects(
    new BambuImplementation().downloadFile(...credentials, "timelapse/raced.avi", save, false),
    /already exists\. Pass overwrite:true to replace it\. Nothing was saved\./
  );
  assert.deepEqual(fs.readdirSync(dir), ["raced.avi"]);
  assert.equal(fs.readFileSync(save, "utf8"), "raced-in-place");
  assert.deepEqual(calls.at(-1), ["close"]);
});

test("download_printer_file preserves atomic no-overwrite via exclusive copy when hard links are unavailable", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const saveOk = path.join(dir, "exfat-ok.avi");
  const saveRaced = path.join(dir, "exfat-raced.avi");
  const payload = Buffer.from("exfat-payload-bytes");
  t.mock.method(fs.promises, "link", async () => {
    throw Object.assign(new Error("hard links unsupported"), { code: "EISDIR" });
  });
  ftp(t, {
    files: { "/timelapse/ok.avi": payload, "/timelapse/raced.avi": payload },
    onDownloadStart: remote => {
      if (remote === "/timelapse/raced.avi") fs.writeFileSync(saveRaced, "winner");
    },
  });

  const printer = new BambuImplementation();
  const ok = await printer.downloadFile(...credentials, "timelapse/ok.avi", saveOk, false);
  assert.equal(ok.bytes, payload.length);
  assert.equal(ok.sha256, sha256(payload));
  assert.deepEqual(fs.readFileSync(saveOk), payload);

  await assert.rejects(
    printer.downloadFile(...credentials, "timelapse/raced.avi", saveRaced, false),
    /already exists\. Pass overwrite:true to replace it\. Nothing was saved\./
  );
  assert.equal(fs.readFileSync(saveRaced, "utf8"), "winner");
  assert.deepEqual(fs.readdirSync(dir).sort(), ["exfat-ok.avi", "exfat-raced.avi"]);
});

test("download_printer_file handles dangling, directory, and file symlinks safely", async t => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-"));
  const calls = ftp(t, { files: { "/timelapse/a.avi": Buffer.from("fresh") } });
  const printer = new BambuImplementation();

  const dangling = path.join(dir, "dangling.avi");
  fs.symlinkSync(path.join(dir, "does-not-exist"), dangling);
  await assert.rejects(
    printer.downloadFile(...credentials, "timelapse/a.avi", dangling, false),
    /already exists\. Pass overwrite:true to replace it\. Nothing was downloaded\./
  );

  const loopA = path.join(dir, "loop-a.avi");
  const loopB = path.join(dir, "loop-b.avi");
  fs.symlinkSync(loopB, loopA);
  fs.symlinkSync(loopA, loopB);
  await assert.rejects(
    printer.downloadFile(...credentials, "timelapse/a.avi", loopA, false),
    /already exists\. Pass overwrite:true to replace it\. Nothing was downloaded\./
  );

  const subdir = path.join(dir, "subdir");
  fs.mkdirSync(subdir);
  const dirLink = path.join(dir, "dir-link");
  fs.symlinkSync(subdir, dirLink);
  await assert.rejects(
    printer.downloadFile(...credentials, "timelapse/a.avi", dirLink, true),
    /is a directory/
  );
  assert.deepEqual(calls, [], "refused symlink destinations must not contact the printer");

  const target = path.join(dir, "original.avi");
  fs.writeFileSync(target, "untouched-target");
  const fileLink = path.join(dir, "file-link.avi");
  fs.symlinkSync(target, fileLink);
  await printer.downloadFile(...credentials, "timelapse/a.avi", fileLink, true);
  assert.equal(fs.lstatSync(fileLink).isSymbolicLink(), false, "overwrite replaces the symlink itself");
  assert.equal(fs.readFileSync(fileLink, "utf8"), "fresh");
  assert.equal(fs.readFileSync(target, "utf8"), "untouched-target", "overwrite must not follow the symlink target");
});

test("MCP download_printer_file tool is listed, validates save_path, and writes the remote file with a JSON receipt", async () => {
  const dir = await trackedMkdtemp(path.join(tmpdir(), "download-file-mcp-"));
  const payload = Buffer.from("timelapse-bytes-for-mcp\n");
  const preload = `
    import { Readable } from "node:stream";
    import { pipeline } from "node:stream/promises";
    import { Client } from ${JSON.stringify(import.meta.resolve("basic-ftp"))};
    Client.prototype.access = async () => {};
    Client.prototype.size = async remote => {
      if (remote !== "/timelapse/video_1.avi") throw Object.assign(new Error("550 " + remote), { code: 550 });
      return ${payload.length};
    };
    Client.prototype.downloadTo = async (destination, remote) => {
      await pipeline(Readable.from([Buffer.from(${JSON.stringify(payload.toString("utf8"))})]), destination);
    };
    Client.prototype.close = () => {};
    Client.prototype.ensureDir = async () => { throw new Error("download_printer_file must not create printer directories"); };
  `;
  const client = new MCPClient({ name: "download-file-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", `data:text/javascript;base64,${Buffer.from(preload).toString("base64")}`, fileURLToPath(new URL("../dist/index.js", import.meta.url))],
    cwd: dir,
    env: { PATH: process.env.PATH || "", HOME: dir, MCP_TRANSPORT: "stdio", PRINTER_HOST: "127.0.0.1", BAMBU_SERIAL: "039TESTFILES", BAMBU_TOKEN: "DUMMY", BAMBU_MODEL: "a1" },
    stderr: "pipe",
  });
  transport.stderr.on("data", () => {});
  try {
    await client.connect(transport);
    const tool = (await client.listTools()).tools.find(candidate => candidate.name === "download_printer_file");
    assert.ok(tool, "download_printer_file must be listed");
    assert.deepEqual(tool.inputSchema.required, ["filename", "save_path"]);
    assert.equal(tool.annotations.readOnlyHint, false);
    assert.equal(tool.annotations.openWorldHint, true);

    const save = path.join(dir, "video_1.avi");
    const result = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi", save_path: save } });
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse(result.content[0].text), {
      status: "success",
      remotePath: "timelapse/video_1.avi",
      savedTo: path.resolve(save),
      bytes: payload.length,
      sha256: sha256(payload),
    });
    assert.deepEqual(fs.readFileSync(save), payload);

    const refusedOverwrite = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi", save_path: save, overwrite: false } });
    assert.equal(refusedOverwrite.isError, true);
    assert.match(refusedOverwrite.content[0].text, /already exists/);

    const allowedOverwrite = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi", save_path: save, overwrite: true } });
    assert.notEqual(allowedOverwrite.isError, true);
    assert.equal(JSON.parse(allowedOverwrite.content[0].text).sha256, sha256(payload));

    const missingFilename = await client.callTool({ name: "download_printer_file", arguments: { save_path: path.join(dir, "no-name.avi") } });
    assert.equal(missingFilename.isError, true);
    assert.match(missingFilename.content[0].text, /filename/);

    const nonStringFilename = await client.callTool({ name: "download_printer_file", arguments: { filename: 42, save_path: path.join(dir, "num-name.avi") } });
    assert.equal(nonStringFilename.isError, true);
    assert.match(nonStringFilename.content[0].text, /filename/);

    const missingSavePath = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi" } });
    assert.equal(missingSavePath.isError, true);
    assert.match(missingSavePath.content[0].text, /save_path/);

    const nonStringSavePath = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi", save_path: true } });
    assert.equal(nonStringSavePath.isError, true);
    assert.match(nonStringSavePath.content[0].text, /save_path/);

    const overrideHostNoToken = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/video_1.avi", save_path: path.join(dir, "other.avi"), host: "192.168.1.99" } });
    assert.equal(overrideHostNoToken.isError, true);
    assert.match(overrideHostNoToken.content[0].text, /bambu_token|token|credentials/i);

    const missingFile = await client.callTool({ name: "download_printer_file", arguments: { filename: "timelapse/absent.avi", save_path: path.join(dir, "absent.avi") } });
    assert.equal(missingFile.isError, true);
    assert.match(missingFile.content[0].text, /550 \/timelapse\/absent\.avi/);
    assert.equal(fs.existsSync(path.join(dir, "absent.avi")), false);
  } finally {
    await client.close();
  }
});
