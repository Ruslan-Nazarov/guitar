import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderMathTex } from '../engine/math.js';
import { parseMarkdown } from '../engine/markdown.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('renderMathTex renders fractions, roots, greek symbols, and powers', () => {
  const html = renderMathTex('\\frac{n}{2L}\\sqrt{\\frac{T}{\\mu}} + \\alpha^2');
  assert.match(html, /class="math-frac"/);
  assert.match(html, /class="math-sqrt"/);
  assert.match(html, /μ/);
  assert.match(html, /α/);
  assert.match(html, /<sup class="math-sup">/);
});

test('parseMarkdown extracts headings, SVG, math, and merges JSON presets', () => {
  const md = [
    '# Главный заголовок',
    '',
    'Формула $f_0 = 440$ и выносная:',
    '',
    '$$f = \\frac{1}{T}$$',
    '',
    '## Подраздел',
    '',
    '```svg',
    '<svg viewBox="0 0 10 10"></svg>',
    '```',
    '',
    '```model:fretboard',
    '{"preset": "test-fb"}',
    '```'
  ].join('\n');

  const res = parseMarkdown(md, {
    presets: {
      'test-fb': { frets: 7, title: 'Тестовый гриф' }
    }
  });

  assert.equal(res.headings.length, 1);
  assert.equal(res.headings[0].title, 'Подраздел');
  assert.equal(res.models.length, 1);
  assert.equal(res.models[0].type, 'fretboard');
  assert.equal(res.models[0].config.frets, 7);
  assert.equal(res.models[0].config.title, 'Тестовый гриф');
  assert.match(res.html, /class="svg-figure"/);
  assert.match(res.html, /class="math-inline"/);
  assert.match(res.html, /class="math-display"/);
});

test('content manifest references valid files and guide covers all 9 models', () => {
  const manifestPath = path.join(ROOT, 'content', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(Array.isArray(manifest.sections) && manifest.sections.length >= 4);

  for (const sec of manifest.sections) {
    assert.ok(fs.existsSync(path.join(ROOT, sec.md)), `Missing ${sec.md}`);
    if (sec.json) {
      const jsonPath = path.join(ROOT, sec.json);
      assert.ok(fs.existsSync(jsonPath), `Missing ${sec.json}`);
      JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    }
  }

  const guideMd = fs.readFileSync(path.join(ROOT, 'content', '00-engine-guide.md'), 'utf8');
  const guideJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', '00-engine-guide.json'), 'utf8'));
  const parsed = parseMarkdown(guideMd, guideJson);
  const types = new Set(parsed.models.map((m) => m.type));

  const expected = [
    'fretboard',
    'string-vibration',
    'sound-waves',
    'harmonics',
    'spectrum',
    'intervals',
    'chords',
    'rhythm',
    'metronome'
  ];
  for (const name of expected) {
    assert.ok(types.has(name), `Expected model ${name} in 00-engine-guide.md`);
  }
});

test('published textbook files contain no forbidden brand or external CDN references', () => {
  const filesToCheck = [
    'index.html',
    'manifest.webmanifest',
    'sw.js',
    'styles/main.css',
    'engine/app.js',
    'engine/audio.js',
    'engine/markdown.js',
    'engine/math.js',
    'engine/models.js',
    'engine/storage.js',
    'content/manifest.json',
    'content/00-engine-guide.md'
  ];

  for (const rel of filesToCheck) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const sanitized = content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '');
    assert.doesNotMatch(sanitized, /papanda/i, `Found Papanda in ${rel}`);
    assert.doesNotMatch(sanitized, /https?:\/\//i, `Found external URL in ${rel}`);
  }
});
