(() => {
  'use strict';

  // SHA-256 of 32 random bytes, never a human password. No first-visitor setup.
  const fingerprint = '673975814daeea99be9118c0b7653754a7dc7732b80b3ae4b090188759e4b2d1';
  const { subtle } = crypto;

  async function unlock(code) {
    const hex = code.trim();
    if (!/^[a-f0-9]{64}$/i.test(hex)) throw new Error('Invalid key');
    const raw = Uint8Array.from(hex.match(/../g), pair => parseInt(pair, 16));
    const hash = new Uint8Array(await subtle.digest('SHA-256', raw));
    if (Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('') !== fingerprint) {
      throw new Error('Invalid key');
    }
    return subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  }

  function encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }

  const decode = base64 => Uint8Array.from(atob(base64), char => char.charCodeAt(0));

  // Encrypt the entire book, including dates. Backups use the same envelope.
  async function seal(key, entries) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(entries));
    const encrypted = await subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
    return JSON.stringify({ version: 1, iv: encode(iv), ciphertext: encode(new Uint8Array(encrypted)) });
  }

  function validDate(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return false;
    const date = new Date(day + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
  }

  async function open(key, envelope) {
    const { version, iv, ciphertext } = JSON.parse(envelope);
    if (version !== 1 || typeof iv !== 'string' || typeof ciphertext !== 'string' || decode(iv).length !== 12) {
      throw new Error('Invalid backup');
    }
    const data = await subtle.decrypt({ name: 'AES-GCM', iv: decode(iv) }, key, decode(ciphertext));
    const entries = JSON.parse(new TextDecoder().decode(data));
    if (!entries || typeof entries !== 'object' || Array.isArray(entries) ||
        Object.entries(entries).some(([day, text]) => !validDate(day) || typeof text !== 'string')) {
      throw new Error('Invalid diary');
    }
    return entries;
  }

  window.DiaryVault = Object.freeze({ unlock, seal, open, validDate });
})();
