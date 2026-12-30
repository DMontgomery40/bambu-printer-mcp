import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tls from "node:tls";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  BambuImplementation,
  TolerantBambuClient,
  resolveMqttBrokerConfig,
} from "../dist/printers/bambu.js";
import { SAFE_SETTINGS } from "../dist/counterpart/diagnostics.js";

const DIST_INDEX = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const HAS_OPENSSL = spawnSync("openssl", ["version"], { stdio: "ignore" }).status === 0;

async function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bambu-mqtt-ca-test-"));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function generateTestPki(dir) {
  const openssl = (args) => execFileSync("openssl", args, { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });

  const makeCa = (prefix, cn) => {
    const key = path.join(dir, `${prefix}.key`);
    const cert = path.join(dir, `${prefix}.crt`);
    openssl([
      "req", "-x509", "-newkey", "rsa:2048", "-nodes",
      "-keyout", key, "-out", cert, "-days", "2",
      "-subj", `/CN=${cn}`,
      "-addext", "basicConstraints=critical,CA:TRUE",
      "-addext", "keyUsage=critical,keyCertSign,cRLSign",
    ]);
    return { key, cert };
  };

  const makeServerCert = (prefix, cn, san, ca) => {
    const key = path.join(dir, `${prefix}.key`);
    const csr = path.join(dir, `${prefix}.csr`);
    const ext = path.join(dir, `${prefix}.ext`);
    const cert = path.join(dir, `${prefix}.crt`);
    fs.writeFileSync(ext, [
      "basicConstraints=critical,CA:FALSE",
      "keyUsage=critical,digitalSignature,keyEncipherment",
      "extendedKeyUsage=serverAuth",
      `subjectAltName=${san}`,
    ].join("\n") + "\n");
    openssl([
      "req", "-newkey", "rsa:2048", "-nodes",
      "-keyout", key, "-out", csr,
      "-subj", `/CN=${cn}`,
    ]);
    openssl([
      "x509", "-req", "-in", csr,
      "-CA", ca.cert, "-CAkey", ca.key, "-CAcreateserial",
      "-out", cert, "-days", "2",
      "-extfile", ext,
    ]);
    return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  };

  const trustedCa = makeCa("ca-trusted", "Trusted Broker CA");
  const untrustedCa = makeCa("ca-untrusted", "Untrusted Spoof CA");
  const validLocalhost = makeServerCert("srv-valid", "127.0.0.1", "IP:127.0.0.1,DNS:localhost", trustedCa);
  const spoofedLocalhost = makeServerCert("srv-spoof", "127.0.0.1", "IP:127.0.0.1,DNS:localhost", untrustedCa);
  const wrongHostCert = makeServerCert("srv-wrong-host", "127.0.0.2", "IP:127.0.0.2", trustedCa);
  const ipv6Localhost = makeServerCert("srv-ipv6", "::1", "IP:::1", trustedCa);

  return {
    trustedCaPath: trustedCa.cert,
    untrustedCaPath: untrustedCa.cert,
    trustedCaPem: fs.readFileSync(trustedCa.cert),
    untrustedCaPem: fs.readFileSync(untrustedCa.cert),
    validLocalhost,
    spoofedLocalhost,
    wrongHostCert,
    ipv6Localhost,
  };
}

/**
 * Minimal TLS MQTT 3.1.1 stub: answers CONNECT with CONNACK and SUBSCRIBE with SUBACK
 * while recording every decrypted application byte received from the client.
 */
async function withFakeMqttBroker({ key, cert, listenHost = "127.0.0.1" }, fn) {
  const receivedChunks = [];
  const sockets = new Set();
  const server = tls.createServer({ key, cert }, (socket) => {
    sockets.add(socket);
    socket.on("error", () => {});
    socket.on("close", () => sockets.delete(socket));
    let buf = Buffer.alloc(0);
    socket.on("data", (chunk) => {
      receivedChunks.push(chunk);
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const packetType = buf[0] >> 4;
        // Single-byte remaining length is sufficient for CONNECT and SUBSCRIBE in tests.
        let multiplier = 1;
        let remaining = 0;
        let offset = 1;
        let byte;
        do {
          if (offset >= buf.length) return;
          byte = buf[offset++];
          remaining += (byte & 0x7f) * multiplier;
          multiplier *= 128;
        } while ((byte & 0x80) !== 0);
        if (buf.length < offset + remaining) return;
        const packet = buf.subarray(offset, offset + remaining);
        buf = buf.subarray(offset + remaining);
        if (packetType === 1) {
          // CONNECT -> CONNACK (accepted)
          socket.write(Buffer.from([0x20, 0x02, 0x00, 0x00]));
        } else if (packetType === 8 && packet.length >= 2) {
          // SUBSCRIBE -> SUBACK (QoS 0 granted)
          socket.write(Buffer.from([0x90, 0x03, packet[0], packet[1], 0x00]));
        }
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, listenHost, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  try {
    return await fn({
      port,
      receivedPayload: () => Buffer.concat(receivedChunks),
    });
  } finally {
    for (const s of sockets) s.destroy();
    await new Promise((resolve) => server.close(() => resolve()));
  }
}

test("#270: resolveMqttBrokerConfig loads and validates BAMBU_MQTT_CA_FILE and fails closed on invalid files", { skip: !HAS_OPENSSL && "openssl unavailable" }, async () => {
  await withTempDir(async (dir) => {
    const pki = generateTestPki(dir);

    // Valid single-cert PEM file
    const single = resolveMqttBrokerConfig({
      BAMBU_MQTT_HOST: "127.0.0.1",
      BAMBU_MQTT_PORT: "8884",
      BAMBU_MQTT_CA_FILE: pki.trustedCaPath,
    });
    assert.equal(single.host, "127.0.0.1");
    assert.equal(single.port, 8884);
    assert.ok(Buffer.isBuffer(single.ca));
    assert.equal(single.ca.toString("utf8").trim(), pki.trustedCaPem.toString("utf8").trim());

    // Symlink to a valid PEM file is accepted
    const symlinkPath = path.join(dir, "ca-link.pem");
    fs.symlinkSync(pki.trustedCaPath, symlinkPath);
    const viaSymlink = resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: symlinkPath });
    assert.ok(Buffer.isBuffer(viaSymlink.ca));
    assert.equal(viaSymlink.ca.toString("utf8").trim(), pki.trustedCaPem.toString("utf8").trim());

    // Valid multi-cert PEM bundle
    const bundlePath = path.join(dir, "bundle.pem");
    fs.writeFileSync(bundlePath, Buffer.concat([pki.trustedCaPem, Buffer.from("\n"), pki.untrustedCaPem]));
    const multi = resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: bundlePath });
    assert.ok(Buffer.isBuffer(multi.ca));
    assert.equal(multi.host, undefined);
    assert.equal(multi.port, undefined);

    // Whitespace-only BAMBU_MQTT_CA_FILE is treated as unset
    assert.deepEqual(resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: "   " }), {});

    // Missing file fails closed
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: path.join(dir, "missing.pem") }),
      /Invalid BAMBU_MQTT_CA_FILE.*cannot read file/
    );

    // Directory path fails closed
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: dir }),
      /Invalid BAMBU_MQTT_CA_FILE.*regular file/
    );

    // Empty file fails closed
    const emptyPath = path.join(dir, "empty.pem");
    fs.writeFileSync(emptyPath, "");
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: emptyPath }),
      /Invalid BAMBU_MQTT_CA_FILE.*empty/
    );

    // Non-PEM garbage fails closed
    const garbagePath = path.join(dir, "garbage.pem");
    fs.writeFileSync(garbagePath, "not a certificate at all\n");
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: garbagePath }),
      /Invalid BAMBU_MQTT_CA_FILE.*PEM certificate/
    );

    // Truncated PEM block fails closed
    const truncatedPath = path.join(dir, "truncated.pem");
    fs.writeFileSync(truncatedPath, `${pki.trustedCaPem.toString("utf8")}\n-----BEGIN CERTIFICATE-----\nAAAA\n`);
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: truncatedPath }),
      /Invalid BAMBU_MQTT_CA_FILE.*PEM certificate/
    );

    // Corrupted PEM body fails closed
    const corruptPath = path.join(dir, "corrupt.pem");
    fs.writeFileSync(corruptPath, "-----BEGIN CERTIFICATE-----\nnot-valid-base64-x509\n-----END CERTIFICATE-----\n");
    assert.throws(
      () => resolveMqttBrokerConfig({ BAMBU_MQTT_CA_FILE: corruptPath }),
      /Invalid BAMBU_MQTT_CA_FILE.*malformed X\.509/
    );
  });
});

test("#270: TolerantBambuClient rejects malformed programmatic CA and BambuClientStore scopes CA to default host", { skip: !HAS_OPENSSL && "openssl unavailable" }, async () => {
  await withTempDir(async (dir) => {
    const pki = generateTestPki(dir);

    assert.throws(
      () => new TolerantBambuClient({ host: "127.0.0.1", serialNumber: "20PTEST00000001", accessToken: "DUMMY123" }, { ca: "" }),
      /Invalid MQTT CA certificate.*empty/
    );
    assert.throws(
      () => new TolerantBambuClient({ host: "127.0.0.1", serialNumber: "20PTEST00000001", accessToken: "DUMMY123" }, { ca: "bad" }),
      /Invalid MQTT CA certificate.*PEM certificate/
    );

    const seen = [];
    const bambu = new BambuImplementation(undefined, {
      mqttTarget: (host) => (host === "192.168.1.50" ? { host: "127.0.0.1", port: 8884, ca: pki.trustedCaPem } : undefined),
    });
    bambu.printerStore.connectOnce = async (_key, create) => {
      const client = create();
      seen.push({ host: client.config.host, port: client.config.port, hasCa: client.mqttCa !== undefined });
      return client;
    };
    await bambu.printerStore.getPrinter("192.168.1.50", "20PTEST00000001", "DUMMY123");
    await bambu.printerStore.getPrinter("192.168.1.99", "20PTEST00000002", "DUMMY456");
    assert.deepEqual(seen, [
      { host: "127.0.0.1", port: 8884, hasCa: true },
      { host: "192.168.1.99", port: 8883, hasCa: false },
    ]);
  });
});

test("#270: MQTT TLS verifies broker against CA, blocks spoofed/wrong-host brokers before sending access code, and keeps direct mode working", { skip: !HAS_OPENSSL && "openssl unavailable" }, async () => {
  await withTempDir(async (dir) => {
    const pki = generateTestPki(dir);
    const secretToken = "SECRET_LAN_CODE_9988";

    // 1. Trusted CA + matching 127.0.0.1 IP SAN and localhost DNS/SNI SAN succeed
    await withFakeMqttBroker(pki.validLocalhost, async ({ port, receivedPayload }) => {
      for (const host of ["127.0.0.1", "localhost"]) {
        const client = new TolerantBambuClient({
          host,
          port,
          serialNumber: "20PTEST00000001",
          accessToken: secretToken,
          reconnectInterval: 0,
          connectTimeout: 4000,
        }, { ca: pki.trustedCaPem });
        await client.connect();
        try {
          assert.ok(receivedPayload().toString("utf8").includes(secretToken));
        } finally {
          await client.disconnect(true);
        }
      }
    });

    // 2. Spoofed broker (different CA) is rejected BEFORE any MQTT packet / access code is sent
    await withFakeMqttBroker(pki.spoofedLocalhost, async ({ port, receivedPayload }) => {
      const client = new TolerantBambuClient({
        host: "127.0.0.1",
        port,
        serialNumber: "20PTEST00000001",
        accessToken: secretToken,
        reconnectInterval: 0,
        connectTimeout: 4000,
      }, { ca: pki.trustedCaPem });
      client.on("client:error", () => {});
      try {
        await assert.rejects(
          () => client.connect(),
          (err) => err instanceof Error && /unable to verify|self-signed|certificate/i.test(err.message)
        );
      } finally {
        await client.disconnect(true);
      }
      assert.equal(receivedPayload().length, 0, "spoofed broker must receive zero MQTT bytes (no access code leak)");
    });

    // 3. Valid CA but wrong SAN host (127.0.0.2 while connecting to 127.0.0.1) is rejected before sending access code
    await withFakeMqttBroker(pki.wrongHostCert, async ({ port, receivedPayload }) => {
      const client = new TolerantBambuClient({
        host: "127.0.0.1",
        port,
        serialNumber: "20PTEST00000001",
        accessToken: secretToken,
        reconnectInterval: 0,
        connectTimeout: 4000,
      }, { ca: pki.trustedCaPem });
      client.on("client:error", () => {});
      try {
        await assert.rejects(
          () => client.connect(),
          (err) => err instanceof Error && /altname|IP:|certificate/i.test(err.message)
        );
      } finally {
        await client.disconnect(true);
      }
      assert.equal(receivedPayload().length, 0, "wrong-host broker must receive zero MQTT bytes");
    });

    // 4. Direct-to-printer mode (no CA configured) still connects to self-signed cert
    await withFakeMqttBroker(pki.spoofedLocalhost, async ({ port, receivedPayload }) => {
      const client = new TolerantBambuClient({
        host: "127.0.0.1",
        port,
        serialNumber: "20PTEST00000001",
        accessToken: secretToken,
        reconnectInterval: 0,
        connectTimeout: 4000,
      });
      await client.connect();
      try {
        assert.ok(receivedPayload().toString("utf8").includes(secretToken));
      } finally {
        await client.disconnect(true);
      }
    });

    // 5. Bracketed IPv6 literal ([::1]) with matching IP:::1 SAN verifies cleanly when IPv6 loopback is available
    let ipv6Checked = false;
    try {
      await withFakeMqttBroker({ ...pki.ipv6Localhost, listenHost: "::1" }, async ({ port, receivedPayload }) => {
        ipv6Checked = true;
        const client = new TolerantBambuClient({
          host: "[::1]",
          port,
          serialNumber: "20PTEST00000001",
          accessToken: secretToken,
          reconnectInterval: 0,
          connectTimeout: 4000,
        }, { ca: pki.trustedCaPem });
        await client.connect();
        try {
          assert.ok(receivedPayload().toString("utf8").includes(secretToken));
        } finally {
          await client.disconnect(true);
        }
      });
    } catch (error) {
      if (ipv6Checked || !["EADDRNOTAVAIL", "EAFNOSUPPORT", "EPERM"].includes(error?.code)) {
        throw error;
      }
    }
  });
});

test("#270: BAMBU_MQTT_CA_FILE is listed as a non-secret path in diagnostics and unreadable paths fail server startup", async () => {
  assert.equal(SAFE_SETTINGS.has("BAMBU_MQTT_CA_FILE"), true);
  await withTempDir(async (dir) => {
    const missing = path.join(dir, "nonexistent-ca.pem");
    const result = spawnSync(process.execPath, [DIST_INDEX], {
      env: { ...process.env, BAMBU_MQTT_CA_FILE: missing },
      encoding: "utf8",
      timeout: 10_000,
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Invalid BAMBU_MQTT_CA_FILE/);
  });
});
