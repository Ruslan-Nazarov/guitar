const encoder = new TextEncoder();
const decoder = new TextDecoder();
const protocol = 'papanda-pair-v1';
const roles = ['host', 'guest'];
const identityPattern = /^[0-9a-f]{32}$/;
export const shareableModules = {
  book: 'Книга', graph: 'Граф развития', practice: 'Практика',
  tuner: 'Тюнер', pulse: 'Метроном', journal: 'Дневник'
};

export function hex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function unhex(text) {
  if (typeof text !== 'string' || text.length % 2 || !/^[0-9a-f]+$/.test(text)) throw Error('Неверный формат данных.');
  return Uint8Array.from(text.match(/../g), byte => parseInt(byte, 16));
}

export function privateAddress(address) {
  const octets = address.split('.');
  if (octets.length !== 4 || octets.some(part => !/^(0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255)) return false;
  const [a, b] = octets.map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function newCode() {
  return hex(crypto.getRandomValues(new Uint8Array(32))).match(/.{8}/g).join('-');
}

export async function createPairing(code, role) {
  const text = code.toLowerCase().replace(/[\s-]/g, '');
  if (!/^[0-9a-f]{64}$/.test(text) || !roles.includes(role)) throw Error('Проверьте код связи.');
  const root = await crypto.subtle.importKey('raw', unhex(text), 'HKDF', false, ['deriveKey', 'deriveBits']);
  const hkdf = purpose => ({ name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(protocol), info: encoder.encode(purpose) });
  const derive = sender => crypto.subtle.deriveKey(hkdf(sender), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const [roomBytes, fingerprintBytes, outgoing, incoming] = await Promise.all([
    crypto.subtle.deriveBits(hkdf('room'), root, 128), crypto.subtle.deriveBits(hkdf('check'), root, 32),
    derive(role), derive(role === 'host' ? 'guest' : 'host')
  ]);
  const room = hex(new Uint8Array(roomBytes));
  const fingerprint = hex(new Uint8Array(fingerprintBytes)).toUpperCase();
  const identity = hex(crypto.getRandomValues(new Uint8Array(16)));
  let sequence = 0;
  let received = 0;
  let peerIdentity = null;
  const validState = state => state && typeof state.accepted === 'boolean'
    && (state.offer === null || (state.offer && Number.isSafeInteger(state.offer.id) && state.offer.id > 0
      && Object.hasOwn(shareableModules, state.offer.module) && /^[a-z0-9-]{1,24}$/.test(state.offer.nodeId)));
  return {
    room, fingerprint, identity,
    async seal(state) {
      if (!validState(state)) throw Error('Неверное состояние рабочего пространства.');
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const payload = encoder.encode(JSON.stringify({ ...state, identity, acknowledges: peerIdentity, sequence: ++sequence }));
      const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, outgoing, payload);
      return hex(iv) + hex(new Uint8Array(encrypted));
    },
    async open(opaque) {
      if (typeof opaque !== 'string' || opaque.length < 58 || opaque.length > 2048) return null;
      try {
        const iv = unhex(opaque.slice(0, 24));
        const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, incoming, unhex(opaque.slice(24)));
        const result = JSON.parse(decoder.decode(bytes));
        if (!validState(result) || typeof result.identity !== 'string' || !identityPattern.test(result.identity)
          || (result.acknowledges !== null && (typeof result.acknowledges !== 'string' || !identityPattern.test(result.acknowledges)))
          || (peerIdentity && peerIdentity !== result.identity)
          || !Number.isSafeInteger(result.sequence) || result.sequence <= received) return null;
        peerIdentity = result.identity;
        received = result.sequence;
        return result;
      } catch {
        return null;
      }
    }
  };
}
