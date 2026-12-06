import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  assertBambuToken,
  isConfiguredDefaultHost,
  normalizeHostIdentity,
  resolveBambuHostCredentials,
} from "../dist/host-credentials.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.resolve(__dirname, "../dist/index.js");

test("normalizeHostIdentity and isConfiguredDefaultHost reject userinfo, path tricks, and mismatches", () => {
  assert.equal(isConfiguredDefaultHost(undefined, "192.168.1.50"), true);
  assert.equal(isConfiguredDefaultHost("", "192.168.1.50"), true);
  assert.equal(isConfiguredDefaultHost(" 192.168.1.50 ", "192.168.1.50"), true);
  assert.equal(isConfiguredDefaultHost("PRINTER.LOCAL", "printer.local"), true);

  for (const hostile of [
    "192.168.1.51",
    "evil.example.com",
    "192.168.1.50@evil.example.com",
    "http://192.168.1.50@evil.example.com",
    "http://192.168.1.50",
    "192.168.1.50/extra",
    "192.168.1.50?x=1",
    "192.168.1.50 evil.example.com",
  ]) {
    assert.equal(isConfiguredDefaultHost(hostile, "192.168.1.50"), false, hostile);
  }
  assert.equal(normalizeHostIdentity("http://192.168.1.50@evil.com"), null);
  assert.equal(normalizeHostIdentity("192.168.1.50@evil.com"), null);
});

test("resolveBambuHostCredentials inherits env secrets only on the configured host", () => {
  const defaults = {
    defaultHost: "192.168.1.50",
    defaultSerial: "01P00A000000000",
    defaultToken: "ENV_SECRET_TOKEN",
  };
  assert.deepEqual(
    resolveBambuHostCredentials({ ...defaults, requestedHost: undefined, requestedSerial: undefined, requestedToken: undefined }),
    { host: "192.168.1.50", bambuSerial: "01P00A000000000", bambuToken: "ENV_SECRET_TOKEN", sameDefaultHost: true },
  );
  assert.deepEqual(
    resolveBambuHostCredentials({ ...defaults, requestedHost: "192.168.1.50", requestedSerial: undefined, requestedToken: undefined }),
    { host: "192.168.1.50", bambuSerial: "01P00A000000000", bambuToken: "ENV_SECRET_TOKEN", sameDefaultHost: true },
  );
  assert.deepEqual(
    resolveBambuHostCredentials({ ...defaults, requestedHost: "192.168.1.99", requestedSerial: undefined, requestedToken: undefined }),
    { host: "192.168.1.99", bambuSerial: "", bambuToken: "", sameDefaultHost: false },
  );
  assert.deepEqual(
    resolveBambuHostCredentials({ ...defaults, requestedHost: "192.168.1.99", requestedSerial: "01P00B111111111", requestedToken: "OTHER_TOKEN" }),
    { host: "192.168.1.99", bambuSerial: "01P00B111111111", bambuToken: "OTHER_TOKEN", sameDefaultHost: false },
  );
  assert.throws(() => assertBambuToken(""), /bambu_token.*required/i);
  assert.throws(() => assertBambuToken("   "), /bambu_token.*required/i);
  assert.doesNotThrow(() => assertBambuToken("12345678"));
});

test("stdio server refuses per-call host overrides and resource URIs without explicit credentials before opening any socket", async (t) => {
  let connections = 0;
  const listener = net.createServer((sock) => {
    connections += 1;
    sock.destroy();
  });
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => listener.close(resolve)));

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_ENTRY],
    env: {
      ...process.env,
      MCP_TRANSPORT: "stdio",
      PRINTER_HOST: "192.0.2.10",
      BAMBU_PRINTER_HOST: "192.0.2.10",
      BAMBU_SERIAL: "01P00A000000000",
      BAMBU_TOKEN: "ENV_SUPER_SECRET_TOKEN",
      BAMBU_PRINTER_ACCESS_TOKEN: "ENV_SUPER_SECRET_TOKEN",
      BAMBU_MODEL: "p1s",
    },
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "host-credentials-test", version: "1.0.0" });
  t.after(() => client.close());
  await client.connect(transport);

  const statusRes = await client.callTool({ name: "get_printer_status", arguments: { host: "127.0.0.1" } });
  const statusJson = JSON.parse(statusRes.content[0].text);
  assert.equal(statusJson.connected, false);
  assert.match(String(statusJson.error), /bambu_token.*required|configured default host/i);

  const filesRes = await client.callTool({ name: "list_printer_files", arguments: { host: "127.0.0.1" } });
  assert.equal(filesRes.isError, true);
  assert.match(JSON.stringify(filesRes), /bambu_token.*required|configured default host/i);

  const camRes = await client.callTool({ name: "camera_snapshot", arguments: { host: "127.0.0.1", bambu_model: "p1s" } });
  assert.equal(camRes.isError, true);
  assert.match(JSON.stringify(camRes), /bambu_token.*required|configured default host/i);

  const spoofRes = await client.callTool({ name: "get_printer_status", arguments: { host: "192.0.2.10@127.0.0.1" } });
  const spoofJson = JSON.parse(spoofRes.content[0].text);
  assert.equal(spoofJson.connected, false);
  assert.match(String(spoofJson.error), /bambu_token.*required|configured default host/i);

  await assert.rejects(
    client.readResource({ uri: "printer://127.0.0.1/status" }),
    /configured host|environment credentials/i,
  );

  assert.equal(connections, 0, "no outbound socket should open when host override lacks explicit credentials");
});
