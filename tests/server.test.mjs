import assert from 'node:assert/strict';
import { networkInterfaces } from 'node:os';
import { test } from 'node:test';
import { createPapandaServer } from '../platform/windows/server.mjs';
import { createPairing, newCode, privateAddress } from '../app/core/pairing.mjs';

test('Windows local server serves the packaged app and prevents cross-origin writes', async t => {
  const app = createPapandaServer({ port: 0 });
  t.after(() => app.close());
  const url = await app.start();
  const index = await fetch(url);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.match(await index.text(), /practice-diagram/);
  const content = await fetch(`${url}/content/osen.json`);
  assert.equal((await content.json()).id, 'osen');
  const module = await fetch(`${url}/core/music.mjs`);
  assert.match(module.headers.get('content-type'), /^text\/javascript/);
  assert.equal((await fetch(`${url}/.git/config`)).status, 404);
  const blocked = await fetch(`${url}/local/start`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://different.invalid' }, body: '{}'
  });
  assert.equal(blocked.status, 403);
});

test('LAN relay exchanges authenticated module proposals and closes the room', async t => {
  const ip = Object.values(networkInterfaces()).flat().find(item => item.family === 'IPv4'
    && !item.internal && privateAddress(item.address))?.address;
  if (!ip) { t.skip('No local RFC1918 interface'); return; }
  const app = createPapandaServer({ port: 0, lanPort: 0 });
  t.after(() => app.close());
  const url = await app.start();
  const post = (endpoint, body, origin) => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify(body)
  });
  const local = (route, body) => post(`${url}/local/${route}`, body, url);
  const code = newCode();
  const host = await createPairing(code, 'host');
  const guest = await createPairing(code, 'guest');
  const { room } = host;
  const opened = await local('start', { address: ip, room });
  assert.equal(opened.status, 200);
  const { port } = await opened.json();
  const relay = `http://${ip}:${port}/pair/v1/exchange`;
  const proposal = { accepted: true, offer: { id: 1, nodeId: 't1', module: 'pulse' } };
  const hostPacket = { room, role: 'host', value: await host.seal(proposal) };
  const guestPacket = { room, role: 'guest', value: await guest.seal({ accepted: true, offer: null }) };
  assert.equal((await post(relay, guestPacket, 'http://untrusted.invalid')).status, 403);
  assert.equal((await post(relay, hostPacket)).status, 400);
  assert.equal((await post(relay, { ...guestPacket, room: '0'.repeat(32) })).status, 404);
  assert.deepEqual(await (await local('exchange', hostPacket)).json(), { peer: null });
  const reply = await (await post(relay, guestPacket)).json();
  assert.deepEqual(await guest.open(reply.peer),
    { ...proposal, identity: host.identity, acknowledges: null, sequence: 1 });
  assert.equal((await host.open((await (await local('exchange', hostPacket)).json()).peer)).accepted, true);
  assert.equal((await local('stop', { room })).status, 200);
  assert.equal((await local('exchange', hostPacket)).status, 404);
});
