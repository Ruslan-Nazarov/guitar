import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { centsBetween, measureSound, referenceHz, tuning } from '../app/core/music.mjs';
import { formatDuration, readLegacyJournal } from '../app/core/journal.mjs';
import { createPairing, newCode, privateAddress } from '../app/core/pairing.mjs';

const course = JSON.parse(await readFile(new URL('../app/content/osen.json', import.meta.url), 'utf8'));

test('course connects sourced narrative, causal practice and return to the song', () => {
  assert.equal(course.schema, 1);
  const seen = new Set();
  const visualTypes = new Set();
  for (const node of course.nodes) {
    assert(!seen.has(node.id));
    assert(node.requires.every(id => seen.has(id)));
    assert(node.history.every(id => new URL(course.sources[id].url).protocol === 'https:'));
    assert(node.paragraphs.length >= 4 && node.concepts.length >= 2 && node.whole);
    assert(tuning.some(item => item.string === node.practice.visual.string));
    assert(node.practice.visual.frets.every(fret => Number.isInteger(fret) && fret >= 0));
    assert(node.practice.help.every(help => help.observation && help.hypothesis && help.check && help.action));
    visualTypes.add(node.practice.kind);
    seen.add(node.id);
  }
  assert.deepEqual([...visualTypes], ['pluck', 'fret', 'pulse']);
  assert(course.graph.every(edge => (edge.kind === 'history' ? course.sources[edge.from] : seen.has(edge.from))
    && (seen.has(edge.to) || edge.to === 'v0') && edge.reason));
});

function wave(hz, rate, amplitude = 0.2, harmonic = 0) {
  return Float32Array.from({ length: 4096 }, (_, i) => {
    const phase = 2 * Math.PI * i * hz / rate;
    return amplitude * (Math.sin(phase) + harmonic * Math.sin(2 * phase));
  });
}

test('pitch distinguishes open/lowered guitar references and the XII fret at common sample rates', () => {
  for (const rate of [44100, 48000, 96000]) {
    for (const hz of [73.42, ...tuning.map(item => item.hz), 220, 390]) {
      const result = measureSound(wave(hz, rate, 0.15, 0.65), rate);
      assert(result.hz !== null, `${rate} Hz sample rate, ${hz} Hz test tone`);
      assert(Math.abs(centsBetween(result.hz, hz)) < 4, `${result.hz} estimate for ${hz}`);
    }
  }
  assert.equal(referenceHz(5, 12), 220);
  assert.equal(centsBetween(110, 220), -1200);
});

test('silence and noise produce no pitch and level responds to amplitude', () => {
  const rate = 48000;
  const silence = new Float32Array(4096);
  let seed = 7;
  const noise = Float32Array.from(silence, () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 0.12 + 0.13;
  });
  assert.deepEqual(measureSound(silence, rate), { hz: null, level: null });
  assert.equal(measureSound(noise, rate).hz, null);
  assert.equal(measureSound(wave(110, rate, 0.0005), rate).hz, null);
  assert(Math.abs(measureSound(wave(110, rate, 0.2), rate).level -
    measureSound(wave(110, rate, 0.1), rate).level - 6.0206) < 0.001);
});

test('legacy journal maps steps to stable course IDs and validates the export', () => {
  const source = { version: 1, entries: [{ id: 'm1', date: '2026-11-30T15:30:00.000Z', seconds: 62, step: 1, note: 'До обновления' }] };
  const [entry] = readLegacyJournal(source, course);
  assert.equal(entry.id, 'v1:m1');
  assert.equal(entry.nodeId, 'p1');
  assert.equal(entry.reflection.note, 'До обновления');
  assert.equal(formatDuration(entry.seconds), '1:02');
  assert.throws(() => readLegacyJournal({ ...source, entries: [{ ...source.entries[0], step: 4 }] }, course));
});

test('pairing derives matching checks, rejects replay, tampering and wrong keys', async () => {
  const code = newCode();
  const host = await createPairing(code, 'host');
  const guest = await createPairing(code.toUpperCase().replaceAll('-', ' '), 'guest');
  const stranger = await createPairing(newCode(), 'guest');
  assert.equal(host.room, guest.room);
  assert.equal(host.fingerprint, guest.fingerprint);
  const advert = { accepted: true, offer: { id: 1, nodeId: 'p1', module: 'practice' } };
  const message = await host.seal(advert);
  assert.equal(await stranger.open(message), null);
  assert.equal(await host.open(message), null);
  const corrupt = message.slice(0, -2) + (message.endsWith('00') ? '01' : '00');
  assert.equal(await guest.open(corrupt), null);
  assert.deepEqual(await guest.open(message), { ...advert, identity: host.identity, acknowledges: null, sequence: 1 });
  assert.equal(await guest.open(message), null);
  const reply = await guest.seal({ accepted: true, offer: null });
  assert.deepEqual(await host.open(reply),
    { accepted: true, offer: null, identity: guest.identity, acknowledges: host.identity, sequence: 1 });
  const replacement = await createPairing(code, 'guest');
  assert.notEqual((await replacement.open(await host.seal(advert))).acknowledges, replacement.identity);
  assert.equal(await host.open(await replacement.seal({ accepted: true, offer: null })), null);
  await assert.rejects(host.seal({ ...advert, offer: { ...advert.offer, module: '__proto__' } }));
  await assert.rejects(createPairing('123456', 'guest'));
});

test('only canonical private IPv4 endpoints are accepted', () => {
  for (const address of ['10.0.0.1', '172.16.0.1', '172.31.12.34', '192.168.0.1']) assert(privateAddress(address));
  for (const address of ['localhost', '127.0.0.1', '172.32.0.1', '10.0.0.300', '192.168.00.1', '192.168.1.1/a']) {
    assert(!privateAddress(address));
  }
});
