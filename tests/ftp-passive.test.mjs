import assert from "node:assert/strict";
import net from "node:net";
import {test} from "node:test";
import {Client} from "basic-ftp";
import {acceptUnspecifiedPasvHost} from "../dist/printers/ftp-passive.js";

// A plain-text FTP server that answers PASV with `pasvHost` and EPSV only when `epsv` is set.
async function fakeFtpServer({pasvHost, epsv = false}) {
  const commands = [];
  let dataConnections = 0;
  const data = net.createServer(socket => {
    dataConnections++;
    socket.on("error", () => {});
    socket.end("-rw-r--r-- 1 user group 1024 Jan 01 00:00 plate_1.gcode.3mf\r\n");
  });
  await new Promise(resolve => data.listen(0, "127.0.0.1", resolve));
  const port = data.address().port;
  const control = net.createServer(socket => {
    socket.on("error", () => {}); // clients reset the control socket on close
    const reply = line => socket.write(line + "\r\n");
    reply("220 ready");
    let buffer = "";
    socket.on("data", chunk => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf("\r\n")) >= 0) {
        const command = buffer.slice(0, end).split(" ")[0].toUpperCase();
        buffer = buffer.slice(end + 2);
        commands.push(command);
        if (command === "USER") reply("331 password");
        else if (command === "PASS") reply("230 logged in");
        else if (command === "FEAT") reply("211 End");
        else if (command === "EPSV") reply(epsv ? `229 Entering Extended Passive Mode (|||${port}|)` : "502 EPSV not implemented");
        else if (command === "PASV") reply(`227 Entering Passive Mode (${pasvHost.replaceAll(".", ",")},${port >> 8},${port & 255})`);
        else if (command === "LIST") { reply("150 listing"); setTimeout(() => reply("226 done"), 50); }
        else reply("200 ok");
      }
    });
  });
  await new Promise(resolve => control.listen(0, "127.0.0.1", resolve));
  return {
    commands,
    dataConnections: () => dataConnections,
    async connect(client) { await client.access({host: "127.0.0.1", port: control.address().port, user: "bblp", password: "dummy"}); },
    close() { control.close(); data.close(); },
  };
}

test("PASV 0.0.0.0 transfers over the control host when EPSV is refused", async t => {
  const server = await fakeFtpServer({pasvHost: "0.0.0.0"});
  t.after(() => server.close());
  const stock = new Client(5_000);
  t.after(() => stock.close());
  await server.connect(stock);
  await assert.rejects(stock.list("/"), /another host \(0\.0\.0\.0\)/);
  const client = acceptUnspecifiedPasvHost(new Client(5_000));
  t.after(() => client.close());
  await server.connect(client);
  const files = await client.list("/");
  assert.deepEqual(files.map(f => f.name), ["plate_1.gcode.3mf"]);
  assert.equal(server.dataConnections(), 1);
  // The working strategy is kept: the second listing skips EPSV.
  const epsvBefore = server.commands.filter(c => c === "EPSV").length;
  await client.list("/");
  assert.equal(server.commands.filter(c => c === "EPSV").length, epsvBefore);
});

test("PASV naming any other host is still refused without opening a data connection", async t => {
  const server = await fakeFtpServer({pasvHost: "10.9.9.9"});
  t.after(() => server.close());
  const client = acceptUnspecifiedPasvHost(new Client(5_000));
  t.after(() => client.close());
  await server.connect(client);
  await assert.rejects(client.list("/"), /different host \(10\.9\.9\.9\) than the printer \(127\.0\.0\.1\); refusing/);
  assert.equal(server.dataConnections(), 0);
});

test("EPSV is still tried first and used when the server supports it", async t => {
  const server = await fakeFtpServer({pasvHost: "10.9.9.9", epsv: true});
  t.after(() => server.close());
  const client = acceptUnspecifiedPasvHost(new Client(5_000));
  t.after(() => client.close());
  await server.connect(client);
  assert.deepEqual((await client.list("/")).map(f => f.name), ["plate_1.gcode.3mf"]);
  assert.ok(server.commands.includes("EPSV"));
  assert.ok(!server.commands.includes("PASV"));
});
