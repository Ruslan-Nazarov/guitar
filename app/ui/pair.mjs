import { createPairing, newCode, privateAddress, shareableModules } from '../core/pairing.mjs';
import { button, byId, element } from './dom.mjs';

const native = window.PapandaNative;
const calls = new Map();
let serial = 0;
window.papandaRelayReply = (id, response) => calls.get(id)?.(response);

async function local(path, body) {
  const response = await fetch(`/local/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Локальный сервер недоступен.');
  return result;
}

function remote(address, request) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => {
      calls.delete(id);
      reject(Error('Нет ответа от ноутбука.'));
    }, 4000);
    calls.set(id, response => {
      calls.delete(id);
      clearTimeout(timer);
      try {
        const result = JSON.parse(response);
        if (result.error) throw Error(result.error);
        resolve(result);
      } catch (error) { reject(error); }
    });
    native.exchange(id, address, JSON.stringify(request));
  });
}

export function createPairingView(currentNode, apply) {
  const controls = byId('pair-controls');
  const showStatus = text => { byId('pair-status').textContent = text; };
  const role = native ? 'guest' : 'host';
  let active = null;

  async function disconnect(session) {
    if (!session || active !== session) return;
    active = null;
    clearInterval(session.timer);
    if (role === 'host') {
      try { await local('stop', { room: session.channel.room }); }
      catch { showStatus('Сервер недоступен. Код связи истечёт без обмена.'); return; }
    }
    showStatus('Автономный режим.');
  }

  async function poll(session) {
    if (active !== session || session.busy || (role === 'guest' && !session.accepted)) return;
    session.busy = true;
    try {
      const value = await session.channel.seal({ accepted: session.accepted, offer: session.offer });
      const request = { role, room: session.channel.room, value };
      const result = await (role === 'host' ? local('exchange', request) : remote(session.address, request));
      if (active !== session) return;
      const peer = await session.channel.open(result.peer);
      if (active !== session) return;
      if (peer) {
        session.peer = peer;
        session.lastReply = Date.now();
      }
      const online = Date.now() - session.lastReply < 6500;
      const peerConfirmed = online && session.peer?.accepted && session.peer.acknowledges === session.channel.identity;
      const paired = session.accepted && peerConfirmed;
      session.assign.hidden = !paired;
      session.confirm.disabled = role === 'host' && !peerConfirmed;
      session.confirm.hidden = session.accepted;
      const offer = paired ? session.peer.offer : null;
      session.incoming.hidden = !offer || offer.id <= session.applied;
      if (offer && !session.incoming.hidden) {
        session.incoming.textContent = `Открыть · ${shareableModules[offer.module]}`;
        session.incoming.onclick = () => {
          session.applied = offer.id;
          session.incoming.hidden = true;
          apply(offer);
        };
      }
      showStatus(paired ? 'Устройства связаны.' : online ? 'Сверьте контрольный код и подтвердите связь.'
        : session.wasPaired ? 'Связь потеряна. Устройство работает автономно.' : 'Ожидаем подтверждение второго устройства.');
      session.wasPaired ||= paired;
    } catch (error) {
      if (active !== session) return;
      session.assign.hidden = session.incoming.hidden = true;
      if (role === 'host') session.confirm.disabled = true;
      showStatus(`Связь недоступна. ${error.message}`);
    } finally {
      session.busy = false;
    }
  }

  function showSession(channel, address, code) {
    const session = { channel, address, accepted: false, offer: null, applied: 0, lastReply: 0 };
    active = session;
    const information = element('div', null, 'panel');
    if (role === 'host') {
      const codeField = element('code', code);
      information.append(element('p', `Адрес для телефона: ${address}`),
        element('p', 'Введите этот одноразовый код на телефоне.'), codeField);
    }
    information.append(element('p', `Контрольный код: ${channel.fingerprint}`));
    session.confirm = button('Коды совпадают · подтвердить', () => {
      session.accepted = true;
      session.confirm.hidden = true;
      void poll(session);
    }, 'primary');
    session.confirm.disabled = role === 'host';
    information.append(session.confirm);
    session.assign = element('div', null, 'panel');
    session.assign.hidden = true;
    const list = element('select');
    list.setAttribute('aria-label', 'Модуль для второго устройства');
    for (const [id, title] of Object.entries(shareableModules)) {
      const option = element('option', title);
      option.value = id;
      list.append(option);
    }
    session.assign.append(element('p', 'Предложить экран другому устройству'), list,
      button('Отправить', () => {
        session.offer = { id: (session.offer?.id || 0) + 1, module: list.value, nodeId: currentNode().id };
        void poll(session);
      }));
    session.incoming = button('', null, 'primary');
    session.incoming.hidden = true;
    const stop = button('Завершить связь', async () => {
      stop.disabled = true;
      await disconnect(session);
      renderStart();
    }, 'link-button');
    controls.replaceChildren(information, session.assign, session.incoming, stop);
    showStatus(role === 'guest' ? 'Сравните контрольный код на обоих экранах.' : 'Ожидаем телефон.');
    session.timer = setInterval(() => void poll(session), 1700);
    void poll(session);
  }

  async function renderHost() {
    const addresses = await local('addresses', {});
    const list = element('select');
    list.setAttribute('aria-label', 'IPv4-адрес ноутбука');
    for (const address of addresses.values) {
      const option = element('option', address);
      option.value = address;
      list.append(option);
    }
    const open = button('Создать одноразовый код', async () => {
      open.disabled = true;
      try {
        const code = newCode();
        const channel = await createPairing(code, role);
        await local('start', { room: channel.room, address: list.value });
        showSession(channel, list.value, code);
      } catch (error) {
        open.disabled = false;
        showStatus(error.message);
      }
    }, 'primary');
    if (addresses.values.length) controls.replaceChildren(list, open);
    else showStatus('Подключите ноутбук к частной сети и снова откройте приложение.');
  }

  function renderGuest() {
    const address = element('input');
    address.placeholder = '192.168.1.10';
    address.autocomplete = 'off';
    const code = element('input');
    code.autocomplete = 'off';
    code.spellcheck = false;
    code.maxLength = 90;
    const addressLabel = element('label', 'Адрес ноутбука');
    const codeLabel = element('label', 'Одноразовый код');
    addressLabel.append(address);
    codeLabel.append(code);
    const next = button('Показать контрольный код', async () => {
      if (!privateAddress(address.value.trim())) return showStatus('Введите частный IPv4-адрес ноутбука.');
      next.disabled = true;
      try { showSession(await createPairing(code.value, role), address.value.trim()); }
      catch (error) { next.disabled = false; showStatus(error.message); }
    }, 'primary');
    controls.replaceChildren(addressLabel, codeLabel, next);
  }

  function renderStart() {
    controls.replaceChildren();
    if (role === 'guest') renderGuest();
    else void renderHost().catch(error => showStatus(error.message));
  }
  let initialized = false;
  return {
    show() {
      if (initialized) return;
      initialized = true;
      renderStart();
    }
  };
}
