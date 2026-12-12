import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPapandaServer, relayPort } from '../platform/windows/server.mjs';
import { privateAddress } from '../app/core/pairing.mjs';

const override = process.env.PAPANDA_PLAYWRIGHT;
const { chromium } = await import(override ? pathToFileURL(resolve(override)).href : 'playwright');
const folder = await mkdtemp(join(tmpdir(), 'papanda-browser-'));
const recording = join(folder, 'tone.wav');
const screenshots = process.env.PAPANDA_SCREENSHOTS;
const remoteUrl = process.env.PAPANDA_APP_URL;
const app = remoteUrl ? null : createPapandaServer({ port: 0 });

async function verifyPairing(browser, url) {
  const interfaces = Object.values(networkInterfaces()).flat();
  if (!interfaces.some(item => item.family === 'IPv4' && !item.internal && privateAddress(item.address))) {
    console.log('SKIP: pairing UI requires a private IPv4 interface.');
    return;
  }
  const host = await browser.newPage();
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 810 } });
  let connected = true;
  await guestContext.exposeFunction('testRelay', async (address, packet) => {
    if (!connected) return JSON.stringify({ error: 'Нет ответа от ноутбука.' });
    const response = await fetch(`http://${address}:${relayPort}/pair/v1/exchange`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: packet
    });
    return response.text();
  });
  await guestContext.addInitScript(() => {
    window.PapandaNative = {
      exchange(id, address, payload) {
        window.testRelay(address, payload).then(reply => window.papandaRelayReply(id, reply));
      }
    };
  });
  const guest = await guestContext.newPage();
  try {
    await Promise.all([host.goto(url), guest.goto(url)]);
    await Promise.all([host, guest].map(page => page.getByRole('button', { name: 'Устройства', exact: true }).click()));
    const address = await host.getByLabel('IPv4-адрес ноутбука').inputValue();
    await host.getByRole('button', { name: 'Создать одноразовый код' }).click();
    const code = await host.locator('#pair-controls code').textContent();
    await guest.getByLabel('Адрес ноутбука').fill(address);
    await guest.getByLabel('Одноразовый код').fill(code);
    await guest.getByRole('button', { name: 'Показать контрольный код' }).click();
    const fingerprint = 'Контрольный код: ';
    const hostCheck = await host.getByText(fingerprint, { exact: false }).textContent();
    assert.equal(await guest.getByText(fingerprint, { exact: false }).textContent(), hostCheck);
    assert(await host.getByRole('button', { name: 'Коды совпадают · подтвердить' }).isDisabled());
    await guest.getByRole('button', { name: 'Коды совпадают · подтвердить' }).click();
    assert(await guest.getByLabel('Модуль для второго устройства').isHidden());
    await host.getByRole('button', { name: 'Коды совпадают · подтвердить' }).click();
    await Promise.all([host, guest].map(page => page.getByText('Устройства связаны.', { exact: true }).waitFor()));
    await host.getByLabel('Модуль для второго устройства').selectOption('pulse');
    await host.getByRole('button', { name: 'Отправить', exact: true }).click();
    await guest.getByRole('button', { name: 'Открыть · Метроном' }).click();
    await guest.getByRole('heading', { name: 'Метроном' }).waitFor();
    await guest.getByRole('button', { name: 'Запустить метроном' }).click();
    connected = false;
    await host.getByText('Связь потеряна. Устройство работает автономно.').waitFor({ timeout: 13000 });
    await guest.locator('.beat-now').waitFor();
    connected = true;
    await host.getByText('Устройства связаны.', { exact: true }).waitFor();
    await guest.getByRole('button', { name: 'Устройства', exact: true }).click();
    await guest.getByLabel('Модуль для второго устройства').selectOption('practice');
    await guest.getByRole('button', { name: 'Отправить', exact: true }).click();
    await host.getByRole('button', { name: 'Открыть · Практика' }).click();
    await host.getByRole('img', { name: 'Струна 5. Открытая' }).waitFor();
    await guest.getByRole('button', { name: 'Завершить связь' }).click();
    console.log('PASS: mutual pairing, bidirectional module proposals, local pulse during disconnect and recovery (simulated Android bridge).');
  } finally {
    await guestContext.close();
    await host.close();
  }
}

function toneWav() {
  const rate = 48000;
  const length = rate * 4;
  const data = Buffer.alloc(44 + length * 2);
  const ascii = (text, at) => data.write(text, at, 'ascii');
  ascii('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); ascii('WAVE', 8);
  ascii('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34); ascii('data', 36); data.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * i * 110 / rate) * 10000), 44 + i * 2);
  return data;
}

let browser;
try {
  await writeFile(recording, toneWav());
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const url = remoteUrl || await app.start();
  browser = await chromium.launch({
    ...(process.env.PAPANDA_EDGE ? { executablePath: process.env.PAPANDA_EDGE } : {}),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${recording}`]
  });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, permissions: ['microphone'] });
  const errors = [];
  const external = [];
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    if (!route.request().url().startsWith(url + '/')) {
      external.push(route.request().url());
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(url);
  await page.getByRole('heading', { name: 'От одной струны до осени' }).waitFor();
  if (screenshots) await page.screenshot({ path: join(screenshots, 'windows-book.png') });
  await page.getByRole('button', { name: 'Перейти к практике' }).click();
  await page.getByRole('img', { name: 'Струна 5. Открытая' }).waitFor();
  assert(await page.locator('#site-header').isHidden());
  await page.getByRole('button', { name: 'На весь экран' }).click();
  await page.getByRole('button', { name: 'Уменьшить экран' }).waitFor();
  await page.getByRole('button', { name: 'Уменьшить экран' }).click();
  await page.getByRole('button', { name: 'Включить микрофон', exact: true }).click();
  await page.waitForFunction(() => /10[89]\.\d Гц|11[01]\.\d Гц/.test(document.getElementById('measurement-value').textContent));
  await page.getByRole('button', { name: 'Сохранить измерение' }).click();
  await page.getByRole('button', { name: 'Начать запись' }).click();
  await page.getByText('Идёт запись микрофона.').waitFor();
  if (screenshots) await page.screenshot({ path: join(screenshots, 'windows-practice.png') });
  await page.getByText('Если не получается', { exact: true }).click();
  await page.getByRole('button', { name: 'Отметить затруднение' }).first().click();
  await page.getByRole('button', { name: 'Завершить занятие' }).click();
  await page.getByRole('heading', { name: 'О занятии' }).waitFor();
  assert.match(await page.locator('#reflection-summary').textContent(), /измерений 1 · аудиозаписей 1/);
  await page.getByLabel('Что заметили?').fill('Тест записи и последующего воспроизведения.');
  await page.getByLabel('Как проверили причину и что попробовали?').fill('Сравнил два щипка.');
  await page.getByLabel('Что изменилось при повторе?').fill('Один щипок тише.');
  await page.getByRole('button', { name: 'Сохранить в дневник' }).click();
  await page.getByText('Тест записи и последующего воспроизведения.').waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Дневник', exact: true }).click();
  await page.getByText('Тест записи и последующего воспроизведения.').waitFor();
  await page.getByText('Измерения (1)', { exact: true }).click();
  await page.getByText(/струна 5, открытая · 11[01]\.\d Гц|струна 5, открытая · 10[89]\.\d Гц/).waitFor();
  await page.getByRole('button', { name: 'Открыть запись 1' }).click();
  await page.waitForFunction(() => document.querySelector('#entries audio')?.readyState >= 2);
  await page.locator('#entries audio').evaluate(async media => {
    await media.play();
    if (media.paused) throw Error('Playback remains paused');
  });
  await page.getByText('Перенести дневник из 0.1').click();
  const imported = {
    name: 'legacy.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, entries: [
      { id: 'smoke-legacy', date: '2026-11-29T12:00:00.000Z', step: 0, note: 'Из контрольной точки.', seconds: 19 }
    ] }))
  };
  await page.locator('#import-legacy').setInputFiles(imported);
  await page.getByText('Из контрольной точки.').waitFor();
  await page.locator('#import-legacy').setInputFiles(imported);
  await page.getByText('Добавлено занятий: 0. Повторных записей: 1.').waitFor();
  await page.getByRole('button', { name: 'Инструменты', exact: true }).click();
  await page.getByRole('button', { name: 'Запустить метроном' }).click();
  await page.locator('.beat-now').waitFor();
  await page.getByRole('button', { name: 'Остановить метроном' }).click();
  assert.equal(await page.locator('.beat-now').count(), 0);
  await page.getByRole('button', { name: 'Включить микрофон' }).click();
  await page.getByText(/Гц · \d+ центов/).waitFor();

  await page.setViewportSize({ width: 360, height: 740 });
  await page.locator('nav').getByRole('button', { name: 'Книга' }).click();
  if (screenshots) await page.screenshot({ path: join(screenshots, 'mobile-book.png') });
  await page.getByLabel('Выбрать фрагмент книги').selectOption('1');
  await page.getByRole('button', { name: 'Перейти к практике' }).click();
  await page.getByRole('button', { name: 'Лад 12 · палец 1' }).click();
  await page.getByRole('img', { name: 'Струна 5. Лад 12, палец 1' }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (screenshots) await page.screenshot({ path: join(screenshots, 'mobile-fret.png') });
  await page.getByRole('button', { name: 'Завершить занятие' }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Выйти без сохранения' }).click();
  await page.getByLabel('Выбрать фрагмент книги').selectOption('2');
  await page.getByRole('button', { name: 'Перейти к практике' }).click();
  await page.getByRole('button', { name: 'Запустить метроном' }).click();
  await page.locator('.beat-now').waitFor();
  await page.getByRole('button', { name: 'Первая и паузы' }).click();
  assert.equal(await page.locator('#practice-pulse .beats small').filter({ hasText: 'Пауза' }).count(), 3);
  await page.getByText('Вернуться к песне', { exact: true }).click();
  await page.locator('#reference-file').setInputFiles(recording);
  await page.waitForFunction(() => document.getElementById('reference-track').readyState >= 1);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('PASS: book, fullscreen, synthetic microphone and recording, IndexedDB reload and playback, import, tuner, metronome, 360px guitar view and local reference.');
  await verifyPairing(browser, url);
} finally {
  if (browser) await browser.close();
  if (app) await app.close();
  await rm(folder, { recursive: true, force: true });
}
