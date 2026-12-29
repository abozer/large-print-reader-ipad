// On the iPad, this takes the place of app/preload.js: books and settings are kept in the browser's own storage on the device.
(() => {
  let base = null; const covers = new Map(), memory = { kv: new Map(), books: new Map(), covers: new Map() }; // memory: used if storage is switched off
  const connect = () => new Promise(done => {
    try {
      const q = indexedDB.open('large-print-reader', 1);
      q.onupgradeneeded = () => { for (const s of ['kv', 'books', 'covers']) q.result.createObjectStore(s); };
      q.onsuccess = () => { base = q.result; base.onversionchange = () => base.close(); done(true); }; q.onerror = q.onblocked = () => done(false);
    } catch { done(false); }
  });
  let db = connect();
  const once = (store, mode, fn) => new Promise((ok, no) => { const x = base.transaction(store, mode), q = fn(x.objectStore(store)); x.oncomplete = () => ok(q.result); x.onerror = x.onabort = () => no(x.error || new Error('storage')); });
  async function act(store, mode, fn, plain) {
    if (!await db) return plain(memory[store]);
    try { return await once(store, mode, fn); }
    catch (e) { // Safari can drop the connection while the app is in the background: connect again and retry once
      if (e?.name === 'QuotaExceededError') throw e;
      try { base.close(); } catch { /* already gone */ }
      const again = connect(); if (!await again) throw e; db = again; return once(store, mode, fn);
    }
  }
  const get = (s, k) => act(s, 'readonly', o => o.get(k), m => m.get(k)), put = (s, k, v) => act(s, 'readwrite', o => o.put(v, k), m => m.set(k, v)), drop = (s, k) => act(s, 'readwrite', o => o.delete(k), m => m.delete(k));
  const show = (id, jpg) => { if (jpg) covers.set(id, URL.createObjectURL(new Blob([jpg], { type: 'image/jpeg' }))); };
  window.files = {
    web: true, stored: () => db, cover: id => covers.get(id) || '',
    async state() {
      let state = null; try { state = JSON.parse(await get('kv', 'state') || 'null'); } catch { /* start fresh */ }
      for (const b of state?.books || []) if (b.cover) show(b.id, await get('covers', b.id).catch(() => null));
      return { state, locale: navigator.language };
    },
    save: text => put('kv', 'state', text), waiting: async () => [],
    pick: () => new Promise(done => {
      const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.epub,application/epub+zip'; i.id = 'pickfile'; i.hidden = true; document.body.append(i);
      i.onchange = async () => { const list = []; for (const f of i.files) list.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); i.remove(); done(list); };
      i.oncancel = () => { i.remove(); done([]); }; i.click();
    }),
    async add(bytes, cover) {
      const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
      await put('books', id, bytes); if (cover) { await put('covers', id, cover); show(id, cover); }
      navigator.storage?.persist?.().catch(() => { }); // ask the browser not to clear the books when space runs low
      return id;
    },
    async read(id) { const b = await get('books', id); if (!b) throw new Error('ENOENT'); return b; },
    async remove(id) { await drop('books', id); await drop('covers', id); URL.revokeObjectURL(covers.get(id)); covers.delete(id); },
    fullscreen: async () => { }, onScreen() { }, onOpened() { }
  };
  if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
