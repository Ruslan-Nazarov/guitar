import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { privateAddress } from '../../app/core/pairing.mjs';

const contentRoot = new URL('../../app/', import.meta.url);
const localAddress = '127.0.0.1';
export const appPort = 48765;
export const relayPort = 48766;
const appId = 'Papanda Guitar 0.2';
const policies = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src 'self' blob:; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'no-store'
};
const mimeTypes = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8'
};
const roomPattern = /^[0-9a-f]{32}$/;
const opaquePattern = /^[0-9a-f]{58,2048}$/;
const roomIdleMs = 15 * 60 * 1000;

function problem(message, status) {
  return Object.assign(Error(message), { status });
}

function json(response, status, body) {
  response.writeHead(status, { ...policies, 'Content-Type': mimeTypes.json });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) throw problem('Ожидается JSON.', 415);
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    request.on('data', chunk => {
      size += chunk.length;
      if (size > 4096) return reject(problem('Запрос слишком большой.', 413));
      body += chunk;
    });
    request.on('error', reject);
    request.on('end', () => {
      try {
        const value = JSON.parse(body);
        if (!value || Array.isArray(value) || typeof value !== 'object') throw Error();
        resolve(value);
      } catch { reject(problem('Неверный JSON.', 400)); }
    });
  });
}

function availableAddresses() {
  return [...new Set(Object.values(networkInterfaces()).flat().filter(
    item => !item.internal && item.family === 'IPv4' && privateAddress(item.address)
  ).map(item => item.address))];
}

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

export function createPapandaServer({ port = appPort, lanPort = relayPort, addresses = availableAddresses } = {}) {
  let room = null;

  function stopRoom() {
    const closing = room;
    room = null;
    if (!closing) return;
    clearTimeout(closing.expiry);
    if (closing.server.listening) {
      closing.server.close();
      closing.server.closeAllConnections();
    }
  }

  function exchange(body, sender) {
    if (!room || body.room !== room.id) throw problem('Код связи истёк или указан неверно.', 404);
    if (body.role !== sender || typeof body.value !== 'string' || !opaquePattern.test(body.value)
      || body.value.length % 2 !== 0) throw problem('Неверное сообщение связи.', 400);
    if (sender === 'host') room.expiry.refresh();
    room.messages[sender] = body.value;
    return { peer: room.messages[sender === 'host' ? 'guest' : 'host'] ?? null };
  }

  async function startRoom(body) {
    if (room) throw problem('Связь уже открыта в другом окне. Закройте её там или перезапустите приложение.', 409);
    if (typeof body.room !== 'string' || !roomPattern.test(body.room) || !addresses().includes(body.address)) {
      throw problem('Выберите доступный IPv4-адрес ноутбука.', 400);
    }
    const server = createServer({ requestTimeout: 8000, headersTimeout: 4000 }, async (request, response) => {
      try {
        if (request.method !== 'POST' || request.url !== '/pair/v1/exchange') throw problem('Маршрут недоступен.', 404);
        const source = request.socket.remoteAddress || '';
        if (request.headers.origin || !privateAddress(source)) throw problem('Разрешён клиент приложения в локальной сети.', 403);
        json(response, 200, exchange(await readJson(request), 'guest'));
      } catch (error) {
        json(response, error.status || 500, { error: error.status ? error.message : 'Ошибка соединения.' });
      }
    });
    const pending = { id: body.room, server, messages: Object.create(null), expiry: setTimeout(stopRoom, roomIdleMs) };
    room = pending;
    try {
      const boundPort = await listen(server, lanPort, body.address);
      if (room !== pending) {
        server.close();
        throw Error();
      }
      return { port: boundPort };
    }
    catch {
      if (room === pending) stopRoom();
      throw problem(`Не удалось открыть порт связи ${lanPort} на выбранном интерфейсе.`, 409);
    }
  }

  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000 }, async (request, response) => {
    try {
      const origin = `http://${localAddress}:${server.address().port}`;
      if (request.headers.host !== origin.slice(7)) throw problem('Неверный локальный адрес.', 403);
      const url = request.url;
      if (request.method === 'GET' && url === '/local/health') return json(response, 200, { app: appId });
      if (request.method === 'POST' && url.startsWith('/local/')) {
        if (request.headers.origin !== origin) throw problem('Требуется запрос приложения.', 403);
        const body = await readJson(request);
        if (url === '/local/addresses') return json(response, 200, { values: addresses() });
        if (url === '/local/start') return json(response, 200, await startRoom(body));
        if (url === '/local/exchange') return json(response, 200, exchange(body, 'host'));
        if (url === '/local/stop') {
          if (room && body.room !== room.id) throw problem('Уже открыт другой код.', 409);
          stopRoom();
          return json(response, 200, {});
        }
      }
      if (request.method !== 'GET') throw problem('Маршрут недоступен.', 404);
      const pathname = url === '/' ? '/index.html' : url;
      if (!/^\/(?:index\.html|style\.css|(?:core|ui)\/[a-z-]+\.mjs|content\/[a-z-]+\.json)$/.test(pathname)) {
        throw problem('Ресурс не найден.', 404);
      }
      const data = await readFile(new URL(pathname.slice(1), contentRoot));
      const ext = pathname.split('.').pop();
      response.writeHead(200, { ...policies, 'Content-Type': mimeTypes[ext] });
      response.end(data);
    } catch (error) {
      json(response, error.status || (error.code === 'ENOENT' ? 404 : 500),
        { error: error.status ? error.message : 'Ресурс недоступен.' });
    }
  });
  return {
    async start() { return `http://${localAddress}:${await listen(server, port, localAddress)}`; },
    async close() {
      stopRoom();
      if (!server.listening) return;
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    }
  };
}

async function main() {
  const app = createPapandaServer();
  const url = await app.start();
  console.log(`${appId}\nOpen ${url} in your browser. Keep this window open.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
