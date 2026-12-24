(() => {
  'use strict';

  const vault = window.DiaryVault;
  const storageKey = 'hulab.diary.v1';
  const byId = id => document.getElementById(id);
  const gate = byId('diary-cover');
  const message = byId('gate-status');
  const form = byId('unlock');
  const code = byId('unlock-code');
  const keyFile = byId('key-file');
  const book = byId('diary-book');
  const date = byId('entry-date');
  const history = byId('history');
  const entry = byId('entry');
  const status = byId('save-status');
  const backup = byId('backup-file');
  const idleLimit = 5 * 60 * 1000;
  let session = null;
  let attempt = 0;
  let idleTimer, saveTimer, lastActivity;
  let pending = Promise.resolve();
  let saving = false;
  let recovery = null;

  if (!window.isSecureContext || !crypto.subtle || !vault || window.top !== window.self) {
    message.textContent = '请在支持加密的浏览器中直接打开此页，在线访问请使用 HTTPS。';
    return;
  }
  form.hidden = false;

  function today() {
    const now = new Date();
    return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function showStatus(text, error = false) {
    status.textContent = text;
    status.toggleAttribute('data-error', error);
  }

  function refreshHistory() {
    history.replaceChildren(new Option('往日日记', ''));
    for (const day of Object.keys(session.entries).sort().reverse()) {
      history.add(new Option(day, day));
    }
    history.disabled = history.length === 1;
  }

  function showDay(day) {
    session.day = date.value = day;
    entry.value = session.entries[day] || '';
    history.value = '';
  }

  // Compare against the exact ciphertext we opened, so a stale tab cannot
  // silently overwrite a newer book. Never put a plaintext draft in storage.
  async function persist(current, revision) {
    const sealed = await vault.seal(current.key, current.entries);
    const write = () => {
      if (current.revision !== revision) return;
      recovery = { sealed, base: current.base };
      if (localStorage.getItem(storageKey) !== current.base) throw new Error('Diary changed');
      localStorage.setItem(storageKey, sealed);
      current.base = sealed;
      recovery = null;
      current.dirty = false;
      if (session === current) showStatus('已加密保存到此浏览器');
    };
    if (navigator.locks) await navigator.locks.request(storageKey, write);
    else write();
  }

  function save() {
    clearTimeout(saveTimer);
    if (!session?.dirty || session.savingRevision === session.revision) return;
    const current = session;
    const revision = current.revision;
    current.savingRevision = revision;
    saving = true;
    pending = persist(current, revision).catch(() => {
      if (session === current && current.revision === revision) {
        showStatus('未保存。存储空间不足或日记已在别处更改，请先导出加密备份。', true);
      }
    }).finally(() => {
      if (current.savingRevision === revision) {
        current.savingRevision = null;
        saving = false;
      }
    });
  }

  function changed() {
    session.dirty = true;
    session.revision++;
    showStatus('正在加密保存…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 350);
  }

  function lock() {
    attempt++;
    clearTimeout(idleTimer);
    save();
    session = null;
    book.hidden = true;
    entry.value = date.value = backup.value = '';
    history.replaceChildren();
    showStatus('');
    form.reset();
    message.textContent = '';
    gate.hidden = false;
  }

  function activity() {
    if (!session) return;
    if (Date.now() - lastActivity >= idleLimit) return lock();
    lastActivity = Date.now();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(lock, idleLimit);
  }

  async function unlock(input) {
    const id = ++attempt;
    form.reset();
    message.textContent = '';
    let key;
    try {
      key = await vault.unlock(input instanceof File ? await input.text() : input);
    } catch {
      if (attempt === id) message.textContent = '解锁码或钥匙文件不正确。';
      return;
    }
    try {
      await pending;
      const base = recovery ? recovery.base : localStorage.getItem(storageKey);
      const sealed = recovery ? recovery.sealed : base;
      const entries = sealed === null ? {} : await vault.open(key, sealed);
      if (attempt !== id) return;
      session = { key, base, entries, revision: 0, dirty: !!recovery };
      refreshHistory();
      showDay(today());
      if (recovery) showStatus('有未保存的更改，请先导出加密备份。', true);
      else showStatus('自动加密保存 · 5 分钟无操作后上锁');
      gate.hidden = true;
      book.hidden = false;
      lastActivity = Date.now();
      activity();
      entry.focus({ preventScroll: true });
    } catch {
      if (attempt === id) message.textContent = '无法读取本地日记。请检查浏览器存储权限和备份。';
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    unlock(code.value);
  });
  byId('choose-key').onclick = () => keyFile.click();
  keyFile.onchange = () => {
    const file = keyFile.files[0];
    if (file) unlock(file.size <= 256 ? file : '');
  };
  byId('lock').onclick = () => { lock(); code.focus(); };
  date.onchange = () => {
    if (session) showDay(vault.validDate(date.value) ? date.value : session.day);
  };
  history.onchange = () => { if (session && history.value) showDay(history.value); };
  entry.oninput = () => {
    if (!session) return;
    const { entries, day } = session;
    const existed = Object.hasOwn(entries, day);
    if (entry.value) entries[day] = entry.value;
    else delete entries[day];
    if (existed !== !!entry.value) refreshHistory();
    changed();
  };

  byId('export').onclick = async () => {
    const current = session;
    if (!current) return;
    try {
      const sealed = await vault.seal(current.key, current.entries);
      if (current !== session) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([sealed], { type: 'application/json' }));
      link.download = 'HULAB-diary-' + today() + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      if (current === session) showStatus('备份加密失败，请重试。', true);
    }
  };
  byId('import').onclick = () => backup.click();
  backup.onchange = async () => {
    const current = session;
    const file = backup.files[0];
    backup.value = '';
    if (!current || !file) return;
    try {
      const incoming = await vault.open(current.key, await file.text());
      if (current !== session) return;
      const days = Object.keys(incoming);
      const conflicts = days.filter(day => day in current.entries && current.entries[day] !== incoming[day]);
      if (conflicts.length && !confirm('备份将覆盖 ' + conflicts.length + ' 天的不同内容。确定导入吗？')) return;
      Object.assign(current.entries, incoming);
      refreshHistory();
      showDay(days.sort().pop() || current.day);
      changed();
      save();
    } catch {
      if (session === current) showStatus('无法验证该备份，日记未更改。', true);
    }
  };

  for (const event of ['pointerdown', 'keydown', 'input', 'scroll']) {
    document.addEventListener(event, activity, { passive: true, capture: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) save();
    else if (session && Date.now() - lastActivity >= idleLimit) lock();
  });
  window.addEventListener('beforeunload', event => {
    if (!session?.dirty && !saving && !recovery) return;
    save();
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener('pagehide', lock);
  window.addEventListener('pageshow', event => { if (event.persisted) lock(); });
})();
