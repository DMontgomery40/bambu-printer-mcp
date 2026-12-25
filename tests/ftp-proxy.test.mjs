import assert from "node:assert/strict";
import {test} from "node:test";
import {pinProxiedFtps} from "../dist/printers/ftp-proxy.js";

test("a loopback relay can only open a data channel to its pinned printer", async t => {
  const host = "192.0.2.10";
  const previous = process.env.BAMBU_FTPS_PROXY_TARGET;
  t.after(() => {
    if (previous === undefined) delete process.env.BAMBU_FTPS_PROXY_TARGET;
    else process.env.BAMBU_FTPS_PROXY_TARGET = previous;
  });
  function setup(peer, printer = host) {
    const client = {ftp: {socket: {remoteAddress: peer}}};
    pinProxiedFtps(client, printer);
    return client.prepareTransfer;
  }
  delete process.env.BAMBU_FTPS_PROXY_TARGET;
  assert.equal(setup("127.0.0.1"), undefined);
  process.env.BAMBU_FTPS_PROXY_TARGET = host;
  assert.equal(setup(host), undefined);
  assert.equal(setup("127.0.0.1", "192.0.2.11"), undefined);
  for (const peer of ["127.0.0.1", "::ffff:127.0.0.1"]) {
    const prepare = setup(peer);
    for (const address of ["192,0,2,11,150,18", "127,0,0,1,150,18", "192,0,2,10,0,22", "0,0,0,0,0,22", "192,0,2,10,260,1", "bad"]) {
      await assert.rejects(prepare({request: async command => {
        assert.equal(command, "PASV");
        return {message: "227 Entering Passive Mode (" + address + ")"};
      }}), /Unexpected passive/);
    }
    for (const address of ["192,0,2,10,150,18", "0,0,0,0,150,18"]) {
      let connected = null;
      await prepare({
        timeout: 5000,
        ipFamily: undefined,
        socket: {},
        _newSocket: () => ({
          setTimeout() {},
          on() {},
          removeListener() {},
          connect(options, cb) { connected = options; cb(); },
        }),
        request: async command => {
          assert.equal(command, "PASV");
          return {message: "227 Entering Passive Mode (" + address + ")"};
        },
      });
      assert.deepEqual({host: connected.host, port: connected.port}, {host, port: 150 * 256 + 18});
    }
  }
});
