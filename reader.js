// Library, reading, contents, bookmarks, search and settings.
{
  const $ = id => document.getElementById(id), t = I18N.t;
  const make = (tag, text = '', props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), { textContent: text }, props); e.append(...kids); return e; };
  const serif = 'serif', sans = 'sans-serif', mono = 'monospace';
  const FONTS = [['atkinsonhyperlegiblenext', 'Atkinson Hyperlegible Next', sans], ['courierprime', 'Courier Prime', mono], ['opensans', 'Open Sans', sans], ['literata', 'Literata', serif], ['sourceserif4', 'Source Serif 4', serif], ['ebgaramond', 'EB Garamond', serif], ['crimsonpro', 'Crimson Pro', serif], ['bitter', 'Bitter', serif], ['opendyslexic', 'OpenDyslexic', sans, 'otf']]
    .map(([id, label, generic, ext = 'ttf']) => ({ id, label, name: 'LPR ' + label, generic, ext })); // own names, so a book's font can't clash
  const SIZES = [150, 175, 200, 225, 250, 275, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1200];
  const DEFAULTS = { font: FONTS[0].id, size: 300, perPage: 2, theme: 'white', bold: false, upright: true, leading: 1.4, spacing: 0, wordgap: 0, xl: false, fullscreen: false, locked: false, lang: '' };
  let state = { settings: { ...DEFAULTS }, books: [] }, S = state.settings;
  let warned = false; const save = () => files.save(JSON.stringify(state)).then(() => { warned = false; }, () => warned || (warned = true, tell(t('Your changes couldn’t be saved. The disk may be full.')))); // said once, not on every page
  const font = () => FONTS.find(f => f.id === S.font) || FONTS[0];

  /* ---------- small dialogs ---------- */
  let asking = Promise.resolve(); const ask = (...a) => asking = asking.then(() => askNow(...a)); // one at a time, so none is lost
  function askNow(text, keys, more = []) { // resolves with the chosen key's value, or null
    return new Promise(done => {
      const d = $('ask'); $('askText').textContent = text; $('askMore').replaceChildren(...more); d.returnValue = '';
      $('askKeys').replaceChildren(...keys.map(([label, value, main]) => make('button', label, { className: main ? 'main' : '', onclick: () => d.close(value) })));
      d.onclose = () => done(d.returnValue || null); if (!d.open) d.showModal(); (more[0] || $('askKeys').querySelector('.main'))?.focus();
    });
  }
  const tell = text => ask(text, [[t('OK'), 'ok', true]]);
  function sheet(title, ...body) { $('sheetTitle').textContent = title; $('sheetBody').replaceChildren(...body); $('sheetBody').scrollTop = 0; if (!$('sheet').open) $('sheet').showModal(); }
  let onSheet = null, stored = true;
  $('sheet').addEventListener('close', () => { const f = onSheet; onSheet = null; f?.(); });
  $('sheetClose').onclick = () => $('sheet').close();

  /* ---------- library ---------- */
  const byLast = () => [...state.books].sort((a, b) => (b.opened || b.added) - (a.opened || a.added));
  function cover(b) {
    if (!b.cover) return make('span', b.title, { className: 'cover' });
    const i = make('img', '', { className: 'cover', src: files.web ? files.cover(b.id) : `covers/${b.id}.jpg`, alt: '' }); i.onerror = () => i.replaceWith(make('span', b.title, { className: 'cover' })); return i;
  }
  const progress = b => b.place ? t('{0}% read', Math.round(b.place.part * 100)) : t('Not started');
  function drawHome() {
    const books = byLast(), last = books.find(b => b.place);
    $('empty').hidden = !!books.length;
    $('again').replaceChildren(...last ? [make('button', '', { id: 'continue', onclick: () => openBook(last.id) }, cover(last), make('span', '', {}, make('strong', t('Continue reading')), make('span', last.title), document.createElement('br'), make('small', progress(last))))] : []);
    $('shelf').replaceChildren(...books.map(b => {
      const box = make('div', '', { className: 'book' }, make('button', '', { onclick: () => openBook(b.id) }, cover(b), make('span', b.title), make('small', [b.author, progress(b)].filter(Boolean).join(' · '))));
      if (!S.locked) box.append(make('button', t('Remove'), { ariaLabel: `${t('Remove')}: ${b.title}`, onclick: async () => { if (await ask([t('Remove {0} from this list? Your own file is not touched.', b.title), b.notes.length ? t('Your notes in it ({0}) will be deleted too.', b.notes.length) : ''].join(' ').trim(), [[t('Remove'), 'yes'], [t('Cancel'), '', true]]) !== 'yes') return; await files.remove(b.id); state.books = state.books.filter(x => x !== b); save(); drawHome(); } }));
      return box;
    }));
    $('memory').hidden = !(files.web && !stored); $('helper').textContent = t(S.locked ? 'Unlock settings' : 'Lock settings');
  }
  async function picture(b) { // a small JPEG of the cover
    if (!b.cover) return null;
    try {
      const img = await createImageBitmap(new Blob([b.files.get(b.cover)])), k = Math.min(1, 480 / img.width), c = make('canvas', '', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return Uint8Array.from(atob(c.toDataURL('image/jpeg', .85).split(',')[1]), x => x.charCodeAt(0)); // toBlob can wait seconds for an idle moment
    } catch { return null; }
  }
  const reason = e => { const m = String(e?.message || '').replace('it can’t be edited.', 'it can’t be opened.'); return I18N.lang === 'tr' && !I18N.has(m) ? t('The book couldn’t be opened.') : m || t('The book couldn’t be opened.'); };
  function working() { const w = $('wait'), k = setTimeout(() => { w.hidden = false; }, 350); return () => { clearTimeout(k); w.hidden = true; }; } // shown only when it takes a while
  async function addBooks(list, thenOpen) {
    let last = null;
    const done = working(); for (const { name, bytes } of list) {
      let b; try {
        b = await BookFont.open(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
        if (b.fixed) await tell(t('This book has fixed page layouts, like a comic or a textbook. It may not read well in large print.'));
        const jpg = await picture(b); let id; try { id = await files.add(bytes, jpg); } catch { throw new Error(t('The book couldn’t be saved. There may be too little free space.')); } last = id;
        if (!state.books.some(x => x.id === id)) state.books.push({ id, title: b.title === 'Untitled' ? name.replace(/\.epub$/i, '') : b.title, author: b.author, cover: !!jpg, added: Date.now(), opened: 0, place: null, marks: [], notes: [] });
      } catch (e) { await tell(`${name}: ${reason(e)}`); }
      if (b) BookFont.close(b);
    }
    done(); save(); drawHome(); if (thenOpen && last) await openBook(last);
  }
  const openFiles = list => addBooks(list, list.length === 1); // one book opens at once; several are put on the shelf
  $('add').onclick = async () => openFiles(await files.pick(t('Choose a book')));
  const opened = async () => { const w = await files.waiting(); if (w.length) { for (const d of ['sheet', 'ask', 'check']) if ($(d).open) $(d).close(); await addBooks(w, true); } };

  /* ---------- the page ---------- */
  let book = null, rec = null, chapter = 0, page = 0, pages = 1, step = 1, turn = 0, index = [], total = 0, weights = [];
  let swiped = 0; const GUTTER = 60, root = $('host').attachShadow({ mode: 'open' }), flow = make('div'), css = make('style');
  const loaded = new Map();
  function loadFont(f) {
    if (!loaded.has(f.id)) loaded.set(f.id, Promise.all([[400, ''], [400, 'i'], [700, ''], [700, 'i']].map(async ([w, i]) => { const face = new FontFace(f.name, `url("shared/fonts/${f.id}-${w}${i}.${f.ext}")`, { weight: String(w), style: i ? 'italic' : 'normal' }); document.fonts.add(await face.load()); })).catch(() => { loaded.delete(f.id); }));
    return loaded.get(f.id);
  }
  let opening = false;
  async function openBook(id) { if (opening) return; opening = true; const done = working(); try { await openNow(id, done); } finally { opening = false; done(); } }
  async function openNow(id, done) {
    const r = state.books.find(b => b.id === id); if (!r) return;
    let b; try { const bytes = await files.read(id); b = await BookFont.open(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
    catch (e) { done(); return void tell(/ENOENT/.test(e.message) ? t('The app’s copy of this book is missing. Open the book again from your own file.') : reason(e)); }
    if (book) BookFont.close(book);
    book = b; rec = r; texts = null; found = null; trail = []; drawTrail(); r.opened = Date.now(); page = 0; pages = 1;
    weights = b.spine.map(p => b.text.get(p).replace(/^[\s\S]*?<body/i, '').replace(/<[^>]*>|\s+/g, '').length + 1);
    chapter = Math.min(r.place?.chapter || 0, b.spine.length - 1);
    $('home').hidden = true; $('reader').hidden = false; $('stage').ariaLabel = b.title;
    if (S.fullscreen) await files.fullscreen(true);
    flow.lang = b.lang || ''; await draw(r.place || 'start'); $('next').focus(); KeepAwake.start(files.awake);
  }
  async function goHome() { turn++; KeepAwake.stop(); files.fullscreen(false); $('reader').hidden = true; $('home').hidden = false; if (book) BookFont.close(book); book = null; flow.replaceChildren(); drawHome(); ($('continue') || $('add')).focus(); }

  // A place in a chapter is the number of letters before it, spaces aside, so it holds at any text size.
  const solid = s => s.replace(/\s+/g, '').length;
  function buildIndex() {
    index = []; total = 0; const body = flow.querySelector('body'); if (!body) return;
    const w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const len = solid(n.data); if (len) { index.push({ n, at: total, len }); total += len; } }
  }
  const pageAt = x => Math.max(0, Math.min(pages - 1, Math.floor((x - flow.getBoundingClientRect().left) / step + .01)));
  function rangeAt(offset, length = 1) {
    if (!index.length) return null;
    const spot = (o, after) => { let i = index.findIndex(e => after ? o <= e.at + e.len : o < e.at + e.len); if (i < 0) i = index.length - 1; const e = index[i]; let k = o - e.at, p = 0; for (; p < e.n.data.length; p++) if (/\S/.test(e.n.data[p])) { if (after ? k === 1 : k === 0) break; k--; } return [e.n, Math.min(p + (after ? 1 : 0), e.n.data.length)]; };
    const r = document.createRange(); r.setStart(...spot(offset, false)); r.setEnd(...spot(offset + length, true)); return r;
  }
  function pageOf(offset) { const r = rangeAt(offset), c = r && r.getClientRects()[0]; return c ? pageAt(c.left) : 0; }
  function offsetOf(p) { // first letter showing on page p, by halving
    let lo = 0, hi = index.length - 1; if (hi < 0) return 0;
    const lastPage = e => { const r = document.createRange(); r.selectNodeContents(e.n); const c = r.getClientRects(); return c.length ? pageAt(c[c.length - 1].left) : -1; };
    while (lo < hi) { const m = (lo + hi) >> 1; let k = m, q; while ((q = lastPage(index[k])) < 0 && k < hi) k++; if (q < p) lo = m + 1; else hi = m; }
    const e = index[lo]; let a = 0, b = e.len - 1; while (a < b) { const m = (a + b) >> 1; if (pageOf(e.at + m) < p) a = m + 1; else b = m; }
    return e.at + a;
  }
  const part = () => { const all = weights.reduce((s, w) => s + w, 0), before = weights.slice(0, chapter).reduce((s, w) => s + w, 0); return Math.min(1, (before + weights[chapter] * (page + 1) / pages) / all); };
  // Where a page is: the first letter on it, and how many pages before that letter it lies (pages with only a picture).
  const spotOf = p => { const offset = p ? offsetOf(p) : 0; return { offset, back: pageOf(offset) - p }; };
  const pageFor = s => s.offset || s.back != null ? Math.max(0, pageOf(s.offset || 0) - (s.back || 0)) : 0;
  function turnTo(n, keep) { // keep: the exact place to remember, so changing sizes never drifts
    page = Math.max(0, Math.min(pages - 1, n)); flow.style.transform = `translateX(${-page * step}px)`;
    $('at').textContent = t('Page {0} of {1}', page + 1, pages); $('prev').disabled = !page && !chapter; $('next').disabled = page === pages - 1 && chapter === book.spine.length - 1;
    rec.place = { chapter, ...(keep ? { offset: keep.offset, back: keep.back } : spotOf(page)), part: part() }; save(); drawMark();
  }
  const countPages = () => { pages = Math.max(1, Math.round((flow.scrollWidth + GUTTER) / step)); };
  root.addEventListener('load', () => { if (!book || drawing) return; const old = pages; countPages(); if (pages !== old) turnTo(pageFor(rec.place), rec.place); }, true); // a picture that came late
  let drawing = 0; // while a chapter is being laid out, page turns wait, so quick presses can't skip a chapter
  async function draw(where) { drawing++; try { await layOut(where); } finally { drawing--; } }
  async function layOut(where) { // 'start', 'end', {offset, back} or {id}
    if (!book) return;
    const me = ++turn, b = book, path = b.spine[chapter], r = $('stage').getBoundingClientRect(), f = font(), th = LargePrint.THEMES[S.theme];
    const w = Math.round(r.width * .94), h = Math.max(120, Math.round(r.height) - 32);
    await loadFont(f); if (me !== turn) return;
    const o = { main: f, heading: null, scale: 1, line: '', align: '', map: {}, pages: new Map(), lv: { ...S, font: f, width: w, height: h * .98 } };
    try { o.pages.set(path, LargePrint.paginate(b.text.get(path), o.lv).html); } catch { /* an unusual chapter: show it without planned page breaks */ }
    const { html, style } = BookFont.chapter(b, path, o), doc = clean(html);
    for (const i of doc.querySelectorAll('img, image')) {
      const a = ['src', 'xlink:href', 'href'].find(n => i.hasAttribute(n)); if (!a) continue;
      const p = BookFont.resolve(path, i.getAttribute(a)); p && b.files.has(p) ? i.setAttribute(a, BookFont.blobUrl(b, p)) : i.removeAttribute(a);
      i.removeAttribute('srcset'); i.removeAttribute('loading');
    }
    css.textContent = `::highlight(found){background-color:${th.ink};color:${th.bg}}html{display:block}body{display:block}img,svg{max-width:100%;max-height:${h}px}\n` + style.replace(/([\d.]+)vh\b/g, (_, n) => n * h / 100 + 'px');
    flow.style.cssText = `width:${w}px;height:${h}px;column-width:${w}px;column-gap:${GUTTER}px;column-fill:auto;visibility:hidden`;
    flow.replaceChildren(doc); root.replaceChildren(css, flow);
    $('host').style.cssText = `width:${w}px;height:${h}px;left:${(r.width - w) / 2}px;top:${(r.height - h) / 2}px`;
    // Pictures must be in place before pages are counted, or the last page can't be reached.
    const loading = [...flow.querySelectorAll('img')].filter(i => i.getAttribute('src') && !i.complete).map(i => new Promise(r => { i.addEventListener('load', r); i.addEventListener('error', r); }));
    if (loading.length) { await Promise.race([Promise.all(loading), new Promise(r => setTimeout(r, 2500))]); if (me !== turn) return; }
    for (const e of flow.querySelectorAll('table, math')) { // too wide for the page: break long words, then shrink
      if (e.parentElement.closest('table, math')) continue; const room = w * .94, wide = () => Math.max(e.getBoundingClientRect().width, e.scrollWidth);
      if (wide() > room && e.localName === 'table') e.style.overflowWrap = 'anywhere';
      const now = wide(), tall = e.localName === 'math' ? e.getBoundingClientRect().height / (h * .95) : 0, k = Math.max(now / room, tall); if (k > 1) e.style.fontSize = Math.max(35, Math.floor(98 / k)) + '%';
    }
    step = w + GUTTER; countPages(); buildIndex(); PictureView.mark(flow, t('Enlarge picture')); flow.style.visibility = '';
    let n = 0; if (where === 'end') n = pages - 1; else if (where?.offset != null) n = pageFor(where); else if (where?.id) { const e = root.getElementById(where.id), c = e?.getClientRects()[0]; if (c) n = pageAt(c.left); }
    turnTo(n, where?.offset != null ? where : null);
    CSS.highlights?.delete('found'); if (CSS.highlights && found && found.chapter === chapter) { const q = rangeAt(found.offset, found.length); if (q) CSS.highlights.set('found', new Highlight(q)); }
  }
  const clean = html => DOMPurify.sanitize(html, { WHOLE_DOCUMENT: true, RETURN_DOM: true, FORBID_TAGS: ['style', 'link', 'script', 'form', 'input', 'button', 'textarea', 'select', 'audio', 'video', 'iframe'] });
  const redraw = () => book && draw(rec.place && rec.place.chapter === chapter ? rec.place : 'start');
  async function move(d) {
    if (!book || drawing) return; if (trail.length && ++since > 15) { trail = []; drawTrail(); } // settled in the new place
    if (page + d >= 0 && page + d < pages) turnTo(page + d);
    else if (book.spine[chapter + d]) { chapter += d; found = null; await draw(d > 0 ? 'start' : 'end'); }
  }
  let trail = [], since = 0; // where the reader was before each jump
  function drawTrail() { $('toPlace').hidden = !trail.length; }
  async function goTo(c, where) {
    if ($('sheet').open) $('sheet').close(); const was = { ...rec.place }, old = page; chapter = c; trail.push(was); since = 0; drawTrail(); // shown first, so the page is laid out only once
    await draw(where); if (book && chapter === was.chapter && page === old && trail[trail.length - 1] === was) { trail.pop(); drawTrail(); } $('stage').focus();
  }
  $('toPlace').onclick = async () => { const p = trail.pop(); if (!p) return; found = null; since = 0; chapter = p.chapter; drawTrail(); await draw(p); $('next').focus(); };
  const enlarge = e => { const p = PictureView.from(e.target); if (!p || Date.now() - swiped < 400) return false; e.preventDefault(); e.stopPropagation(); PictureView.open(p, LargePrint.THEMES[S.theme], t); return true; };
  root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') enlarge(e); });
  root.addEventListener('focusin', e => { const c = e.target.getClientRects()[0], n = c ? pageAt(c.left) : page; if (!drawing && n !== page) turnTo(n); }); // tabbing to a link or picture shows its page
  root.addEventListener('click', e => {
    if (enlarge(e)) return;
    const a = e.target.closest?.('a'); if (!a) return; e.preventDefault(); e.stopPropagation();
    const href = a.getAttribute('href') || a.getAttribute('xlink:href') || '', p = href[0] === '#' ? book.spine[chapter] : BookFont.resolve(book.spine[chapter], href), c = book.spine.indexOf(p);
    if (c >= 0) goTo(c, { id: decodeURIComponent(href.split('#')[1] || '') });
  });
  let swipe = null; // a sideways swipe turns the page; a tap on the left third goes back
  $('stage').addEventListener('touchstart', e => { swipe = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  $('stage').addEventListener('touchend', e => { if (!swipe || e.touches.length) return; const x = e.changedTouches[0].clientX - swipe.x, y = e.changedTouches[0].clientY - swipe.y; swipe = null; if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y) * 1.3) { swiped = Date.now(); move(x < 0 ? 1 : -1); } });
  $('stage').onclick = e => { if (Date.now() - swiped > 400 && (visualViewport?.scale || 1) < 1.05) move(e.clientX < innerWidth / 3 ? -1 : 1); };
  $('prev').onclick = () => move(-1); $('next').onclick = () => move(1); $('toHome').onclick = goHome;
  let isFull = false; const drawScreen = () => { $('screen').textContent = t(isFull ? 'Leave full screen' : 'Full screen'); };
  $('screen').hidden = !!files.web; $('screen').onclick = () => files.fullscreen(!isFull); files.onScreen(on => { isFull = on; drawScreen(); });
  let settle; new ResizeObserver(() => { clearTimeout(settle); settle = setTimeout(redraw, 120); }).observe($('stage'));

  /* ---------- contents and bookmarks ---------- */
  const here = m => m.chapter === chapter && pageFor(m) === page;
  function drawMark() { const noted = rec.notes.some(here); $('note').textContent = t(noted ? 'Open note' : 'Add note'); $('note').ariaPressed = noted; const on = rec.marks.some(here); $('mark').textContent = t(on ? 'Bookmarked' : 'Bookmark'); $('mark').ariaPressed = on; }
  $('mark').onclick = () => {
    if (drawing) return;
    if (rec.marks.some(here)) rec.marks = rec.marks.filter(m => !here(m));
    else rec.marks.push({ chapter, offset: rec.place.offset, back: rec.place.back, text: snippet(), when: Date.now() });
    save(); drawMark();
  };
  function snippet() { // the first words of the page
      const r = rangeAt(rec.place.offset, 60); let text = '', last = null;
      if (r) for (const e of index) if (r.intersectsNode(e.n)) { const q = blockOf(e.n); text += (q === last ? '' : ' ') + e.n.data.slice(e.n === r.startContainer ? r.startOffset : 0, e.n === r.endContainer ? r.endOffset : undefined); last = q; }
      return text.replace(/\s+/g, ' ').trim();
  }
  function showNote() { // the notes on this page, or a new one; saved while typing and again on closing
    if (drawing) return; const r = rec, mine = r.notes.filter(here), list = mine.length ? mine : [{ chapter, offset: rec.place.offset, back: rec.place.back, quote: snippet(), text: '', when: Date.now() }]; let timer;
    const keep = () => { clearTimeout(timer); r.notes = [...r.notes.filter(n => !list.includes(n)), ...list.filter(n => n.text.trim())]; save(); if (book && rec === r) drawMark(); };
    onSheet = keep;
    sheet(t('Note'), ...list.map(n => {
      const box = make('textarea', '', { className: 'note', ariaLabel: t('Write your note here'), placeholder: t('Write your note here'), spellcheck: false }); box.value = n.text; box.oninput = () => { n.text = box.value; n.when = Date.now(); clearTimeout(timer); timer = setTimeout(keep, 400); };
      const keys = make('div', '', { className: 'row' }, make('button', t('Done'), { className: 'main', onclick: () => $('sheet').close() }));
      if (mine.length) keys.append(make('button', t('Remove note'), { onclick: async () => { if (await ask(t('Remove this note?'), [[t('Remove note'), 'yes'], [t('Cancel'), '', true]]) === 'yes') { n.text = ''; $('sheet').close(); } } }));
      return make('section', '', {}, ...n.quote ? [make('p', n.quote + '…', { className: 'quote' })] : [], box, make('small', t('Your note is saved as you type.')), keys);
    })); $('sheetBody').querySelector('textarea').focus();
  }
  $('note').onclick = showNote;
  function showContents() {
    const marks = make('div', '', { className: 'list' }), draw = () => marks.replaceChildren(...rec.marks.length ? [...rec.marks].sort((a, b) => a.chapter - b.chapter || a.offset - b.offset).map(m => make('div', '', { className: 'item' }, make('button', m.text ? m.text + '…' : t('Picture'), { onclick: () => goTo(m.chapter, { offset: m.offset, back: m.back }) }), make('button', t('Remove'), { onclick: () => { rec.marks = rec.marks.filter(x => x !== m); save(); draw(); drawMark(); } }))) : [make('p', t('No bookmarks yet.'))]);
    draw(); let now = null;
    const list = make('div', '', { className: 'list' }, ...book.toc.map(e => { const c = book.spine.indexOf(e.path), b = make('button', e.title, { onclick: () => goTo(c, { id: e.id }) }); b.style.marginLeft = Math.min(e.depth, 3) * 1.2 + 'rem'; if (c <= chapter) now = b; return b; }));
    if (now) { now.classList.add('main'); now.ariaCurrent = 'true'; }
    const notes = make('div', '', { className: 'list' }, ...rec.notes.length ? [...rec.notes].sort((a, b) => a.chapter - b.chapter || a.offset - b.offset).map(n => make('button', '', { onclick: () => goTo(n.chapter, { offset: n.offset, back: n.back }) }, make('span', n.text.trim(), { className: 'words' }), make('small', n.quote ? n.quote + '…' : t('Picture')))) : [make('p', t('No notes yet.'))]);
    sheet(t('Contents'), make('section', '', {}, make('h3', t('Bookmarks')), marks), make('section', '', { id: 'notes' }, make('h3', t('Notes')), notes), make('section', '', {}, make('h3', t('Chapters')), list)); now?.focus();
  }
  $('openToc').onclick = showContents;

  /* ---------- search ---------- */
  let texts = null, found = null; const MOST = 200, blockOf = n => n.parentElement?.closest('p,h1,h2,h3,h4,h5,h6,li,td,th,dt,dd,blockquote,div,section,body'); // a space goes between blocks, never inside a word
  const fold = s => [...s].map(c => { const f = /[İIı]/.test(c) ? 'i' : c === '’' ? "'" : c.normalize('NFD')[0].toLowerCase(); return f.length === c.length ? f : c; }).join(''); // same length; accents and Turkish i forms match
  async function readAll(b, tick) {
    const out = [];
    for (const [n, p] of b.spine.entries()) {
      const body = clean(BookFont.chapter(b, p, null).html).querySelector('body'), w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT); let s = '', last = null;
      for (let k = w.nextNode(); k; k = w.nextNode()) { const q = blockOf(k); s += (q === last ? '' : ' ') + k.data; last = q; }
      out.push(s); if (n % 10 === 0) { tick(); await new Promise(r => setTimeout(r)); }
    }
    return out;
  }
  let hunt = 0;
  async function search(query, note, list) {
    const me = ++hunt, words = fold(query.trim()).split(/\s+/).filter(Boolean); list.replaceChildren(); if (!words.length) return void (note.textContent = '');
    const b = book; note.textContent = t('Searching…'); texts ??= (await readAll(b, () => { })).map(s => ({ s, f: fold(s) })); if (me !== hunt || b !== book) return;
    const re = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g'), hits = [];
    texts.forEach(({ s, f }, c) => { for (const m of f.matchAll(re)) { if (hits.length > MOST) return; hits.push({ chapter: c, offset: solid(s.slice(0, m.index)), length: solid(m[0]), a: s.slice(Math.max(0, m.index - 50), m.index), hit: s.slice(m.index, m.index + m[0].length), z: s.slice(m.index + m[0].length, m.index + m[0].length + 70) }); } });
    note.textContent = !hits.length ? t('Nothing found.') : hits.length > MOST ? t('First {0} shown', MOST) : t('{0} found', hits.length);
    list.replaceChildren(...hits.slice(0, MOST).map(h => make('button', '', { onclick: () => { found = h; goTo(h.chapter, { offset: h.offset, back: 0 }); } }, h.a.replace(/^\S*\s/, '').replace(/\s+/g, ' '), make('mark', h.hit), h.z.replace(/\s\S*$/, '').replace(/\s+/g, ' '))));
  }
  function showSearch() {
    const box = make('input', '', { id: 'query', type: 'search', ariaLabel: t('Words to find'), placeholder: t('Words to find') }), note = make('p', '', { role: 'status' }), list = make('div', '', { className: 'list' }), go = () => search(box.value, note, list);
    box.onkeydown = e => { if (e.key === 'Enter') go(); };
    sheet(t('Search'), make('div', '', { id: 'find' }, box, make('button', t('Search'), { className: 'main', id: 'go', onclick: go })), note, list); box.focus();
  }
  $('openSearch').onclick = showSearch;

  /* ---------- settings ---------- */
  function applyLook() {
    const th = LargePrint.THEMES[S.theme], r = document.documentElement; r.style.setProperty('--bg', th.bg); r.style.setProperty('--ink', th.ink); r.classList.toggle('xl', S.xl);
    I18N.set(S.lang); drawScreen(); $('smaller').ariaLabel = t('Smaller text'); $('larger').ariaLabel = t('Larger text');
    for (const id of ['openSettings', 'openSettings2', 'smaller', 'larger']) $(id).hidden = S.locked;
    $('smaller').disabled = S.size <= SIZES[0]; $('larger').disabled = S.size >= SIZES[SIZES.length - 1];
  }
  function change(k, v) { S[k] = v; save(); applyLook(); }
  function resize(d) { const n = SIZES[SIZES.indexOf(S.size) + d]; if (n && !S.locked) { change('size', n); redraw(); } }
  $('smaller').onclick = () => resize(-1); $('larger').onclick = () => resize(1);
  const look = () => ({ theme: LargePrint.THEMES[S.theme], font: `"${font().name}", ${font().generic}`, leading: S.leading, bold: S.bold, spacing: S.spacing, wordgap: S.wordgap, t, sentences: I18N.sentences, keepWindow: true });
  function showSettings(focus) {
    if (S.locked) return; onSheet = () => { redraw(); if (!book) drawHome(); };
    const again = id => showSettings(id), body = [];
    const group = (title, ...kids) => { const s = make('section', '', {}, make('h3', title), ...kids); body.push(s); return s; };
    const choices = (k, list) => make('div', '', { className: 'row', role: 'radiogroup' }, ...list.map(([v, label, dress]) => { const id = `set-${k}-${v}`, b = make('button', label, { id, role: 'radio', ariaChecked: String(S[k] === v), onclick: () => { change(k, v); again(id); } }); dress?.(b); return b; }));
    const toggle = (k, label) => make('button', (S[k] ? '✓ ' : '') + label, { id: 'set-' + k, ariaPressed: String(!!S[k]), onclick: () => { change(k, !S[k]); again('set-' + k); } });
    const sample = make('p', I18N.sentences?.long[1] || 'We walked to the lake and sat on the old bench in the sun.', { className: 'sample' }), f = font();
    loadFont(f); Object.assign(sample.style, { fontFamily: `"${f.name}", ${f.generic}`, fontSize: S.size * .16 + 'px', lineHeight: S.leading, letterSpacing: S.spacing + 'em', wordSpacing: S.wordgap + 'em', fontWeight: S.bold ? 700 : 400 });
    const step = (id, label, d) => make('button', label, { id, ariaLabel: t(d < 0 ? 'Smaller text' : 'Larger text'), disabled: !SIZES[SIZES.indexOf(S.size) + d], onclick: () => { change('size', SIZES[SIZES.indexOf(S.size) + d]); again(id); } });
    group(t('Text size'), make('div', '', { className: 'row' }, step('set-less', 'A−', -1), make('strong', S.size + '%'), step('set-more', 'A+', 1), make('button', t('Find my size'), { id: 'findsize', onclick: async () => { await loadFont(font()); ReaderCheck.findSize(look(), { sizes: SIZES, use: n => { change('size', n); again('findsize'); }, colours }); } })), sample).style.maxWidth = 'none';
    const colours = () => ReaderCheck.compareColours(look(), LargePrint.THEMES, S.size, id => { change('theme', id); again('set-theme-' + id); });
    group(t('Colours'), choices('theme', Object.entries(LargePrint.THEMES).map(([id, th]) => [id, (S.theme === id ? '✓ ' : '') + t(th.name), b => { b.style.background = th.bg; b.style.color = th.ink; }])), make('div', '', { className: 'row' }, make('button', t('Compare colours'), { onclick: colours })));
    group(t('Paragraphs on a page'), choices('perPage', [[1, '1'], [2, t('1 or 2')], [99, t('As many as fit')]]));
    group(t('Font'), choices('font', FONTS.map(x => [x.id, x.label, b => { loadFont(x); b.style.fontFamily = `"${x.name}", ${x.generic}`; }])));
    group(t('Letters'), make('div', '', { className: 'row' }, toggle('bold', t('All text bold')), toggle('upright', t('Italics as bold'))));
    group(t('Line spacing'), choices('leading', [[1.2, t('Tight')], [1.4, t('Medium')], [1.6, t('Wide')], [2, t('Double')]]));
    group(t('Word spacing'), choices('wordgap', [[0, t('Normal')], [.12, t('Wide')], [.25, t('Double')]]));
    group(t('Letter spacing'), choices('spacing', [[0, t('Normal')], [.03, t('Wide')]]));
    group(t('Program'), choices('xl', [[false, t('Large buttons')], [true, t('Extra large buttons')]]), ...files.web ? [] : [make('div', '', { className: 'row' }, toggle('fullscreen', t('Open books in full screen')))]);
    group(t('Language'), choices('lang', [['en', 'English'], ['tr', 'Türkçe']]));
    const y = $('sheetBody').scrollTop; sheet(t('Settings'), ...body); if (focus) { $('sheetBody').scrollTop = y; $(focus)?.focus({ preventScroll: true }); }
  }
  $('openSettings').onclick = $('openSettings2').onclick = () => showSettings();
  $('helper').onclick = async () => { // guards against accidents, not against people: the number is shown
    if (!S.locked) { change('locked', true); drawHome(); return void tell(t('Settings are now locked. Reading still works as before.')); }
    const code = String(1000 + Math.floor(Math.random() * 9000)), box = make('input', '', { id: 'code', inputMode: 'numeric', autocomplete: 'off', ariaLabel: t('To unlock, type {0}', code) }); box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('ask').close('yes'); } };
    if (await ask(t('To unlock, type {0}', code), [[t('Unlock settings'), 'yes', true], [t('Cancel'), '']], [box]) !== 'yes') return;
    if (box.value.trim() === code) { change('locked', false); drawHome(); } else tell(t('That number is different. Try again.'));
  };

  /* ---------- keys, dropping files, start ---------- */
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); if (!book) $('add').click(); return; }
    if (!book) return;
    if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); return showSearch(); }
    if (e.ctrlKey && /^[+=-]$/.test(e.key)) { e.preventDefault(); return resize(e.key === '-' ? -1 : 1); }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key] || (e.key === ' ' && !e.target.closest?.('button') ? 1 : 0);
    if (d) { e.preventDefault(); move(d); } else if (e.key === 'Escape') isFull ? files.fullscreen(false) : goHome(); else if (e.key === '+') resize(1); else if (e.key === '-') resize(-1);
  });
  addEventListener('dragover', e => { e.preventDefault(); $('drop').hidden = false; });
  addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').hidden = true; });
  addEventListener('drop', async e => { e.preventDefault(); $('drop').hidden = true; const list = []; for (const f of e.dataTransfer.files) list.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); if (book) await goHome(); openFiles(list); });
  (async () => {
    const saved = await files.state(), s = saved.state; if (files.stored) stored = await files.stored();
    if (s && Array.isArray(s.books)) state.books = s.books.map(b => ({ marks: [], notes: [], place: null, ...b }));
    S = state.settings = { ...DEFAULTS, lang: /^tr/i.test(saved.locale) ? 'tr' : 'en', ...s?.settings };
    if (!SIZES.includes(S.size)) S.size = 300; if (!LargePrint.THEMES[S.theme]) S.theme = 'white';
    applyLook(); drawHome(); files.onOpened(opened); await opened(); document.body.dataset.ready = '1';
  })();
}
