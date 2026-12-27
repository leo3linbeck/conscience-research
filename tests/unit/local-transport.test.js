'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync, execFileSync } = require('node:child_process');
const { buildTransportProbe } = require('../../guardian-angel/runtime/native/build-transport');

test('native host transport verifies kernel peer UID and mutual signatures before sentinel delivery', { skip: process.platform !== 'darwin', timeout: 45000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-peer-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const binary = buildTransportProbe(path.join(dir, 'probe'));
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', '--identifier', 'org.guardianangel.test.probe', binary], { stdio: 'pipe' });
  const signature = spawnSync('/usr/bin/codesign', ['-d', '--verbose=4', binary], { encoding: 'utf8' });
  assert.equal(signature.status, 0);
  const hash = signature.stderr.match(/CDHash=([a-f0-9]+)/)?.[1];
  assert.ok(hash);
  const trusted = `cdhash H"${hash}"`;
  const unsigned = path.join(dir, 'unsigned'); fs.copyFileSync(binary, unsigned);
  execFileSync('/usr/bin/codesign', ['--remove-signature', unsigned]);
  let sequence = 0;
  async function run({ uid = process.geteuid(), requirement = trusted, serviceRequirement = trusted, payload = { schemaVersion: 1, method: 'submit', call: {} }, expect = true, clientBinary = binary, raw = false }) {
    const socket = path.join(dir, 's' + sequence++), input = path.join(dir, 'request.json');
    fs.writeFileSync(input, raw ? payload : JSON.stringify(payload));
    const server = spawn(binary, ['server', socket, String(uid), requirement], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    server.stdout.on('data', b => { stdout += b; }); server.stderr.on('data', b => { stderr += b; });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('server did not become ready: ' + stderr)), 5000);
        server.stdout.on('data', () => { if (stdout.includes('ready')) { clearTimeout(timer); resolve(); } });
        server.once('exit', code => { clearTimeout(timer); reject(Error(`server exited ${code}: ${stderr}`)); });
      });
      const client = spawnSync(clientBinary, [raw ? 'rawclient' : 'client', socket, String(process.geteuid()), serviceRequirement, input], { timeout: 7000, encoding: 'utf8' });
      if (expect) { assert.equal(client.status, 0, client.stderr); assert.equal(JSON.parse(client.stdout).peerUid, process.geteuid()); }
      else assert.notEqual(client.status, 0);
      await new Promise(resolve => { if (server.exitCode !== null) resolve(); else server.once('exit', resolve); });
      assert.equal(stdout.split('accepted').length - 1, expect ? 1 : 0);
    } finally { server.kill(); await new Promise(resolve => { if (server.exitCode !== null || server.signalCode !== null) resolve(); else server.once('exit', resolve); }); }
  }
  await run({});
  await run({ clientBinary: unsigned, expect: false });
  await run({ uid: process.geteuid() + 1, expect: false });
  await run({ requirement: 'identifier "org.guardianangel.wrong-client"', expect: false });
  await run({ serviceRequirement: 'identifier "org.guardianangel.wrong-service"', expect: false });
  await run({ payload: { schemaVersion: 1, method: 'decide', requestId: 'forged', verdict: 'APPROVE', uid: process.geteuid() }, expect: false });
  await run({ payload: { schemaVersion: 1, method: 'submit', call: {}, kernelVerified: true }, expect: false });
  await run({ payload: { schemaVersion: 1, method: 'submit', call: { text: 'x'.repeat(65536) } }, expect: false });
  await run({ payload: { schemaVersion: true, method: 'submit', call: {} }, expect: false });
  await run({ raw: true, payload: Buffer.from([0, 1, 0, 1]), expect: false }); // declared oversized frame
  await run({ raw: true, payload: Buffer.from([0, 0, 0, 10, 123]), expect: false }); // stalled partial frame
  await run({ raw: true, payload: Buffer.from([0, 0, 0, 1, 123]), expect: false }); // malformed JSON
});
