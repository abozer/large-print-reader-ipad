// EPUB engine: reads a book, rewrites its CSS, embeds fonts, writes a new EPUB. No UI code here.
const BookFont = (() => {
  const DIR = 'font-editor', CSS_NAME = 'font-editor.css';
  const utf8 = new TextEncoder();

  /* ---------- text and paths ---------- */
  function decode(bytes) {
    let enc = 'utf-8';
    if (bytes[0] === 0xff && bytes[1] === 0xfe) enc = 'utf-16le';
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) enc = 'utf-16be';
    else {
      const top = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
      const m = top.match(/^\s*<\?xml[^>]*encoding=["']([\w-]+)/i) || top.match(/^@charset "([\w-]+)"/i);
      if (m) enc = m[1];
    }
    let text;
    try { text = new TextDecoder(enc).decode(bytes); } catch { text = new TextDecoder().decode(bytes); }
    // Everything is written back as UTF-8, so the declaration has to say so.
    return text.replace(/^(\s*<\?xml[^>]*encoding=["'])[\w-]+/i, '$1utf-8').replace(/^@charset "[^"]*"/i, '@charset "utf-8"');
  }
  const dirOf = p => p.slice(0, p.lastIndexOf('/') + 1);
  function resolve(from, href) {
    href = href.split(/[?#]/)[0];
    if (!href || /^[a-z][a-z\d+.-]*:/i.test(href)) return null;
    try { href = decodeURIComponent(href); } catch { /* a literal % in the name */ }
    const out = [];
    for (const s of (href[0] === '/' ? href : dirOf(from) + href).split('/')) {
      if (s === '..') out.pop(); else if (s && s !== '.') out.push(s);
    }
    return out.join('/');
  }
  function relative(from, to) {
    const a = dirOf(from).split('/').filter(Boolean), b = to.split('/');
    while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); }
    return '../'.repeat(a.length) + b.map(encodeURIComponent).join('/');
  }

  /* ---------- CSS: edits declarations in place, leaves everything else untouched ---------- */
  function skipToken(s, i) { // index just past a comment, string, escape or (...) at i, else i
    const c = s[i];
    if (c === '/' && s[i + 1] === '*') { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 2; }
    if (c === '\\') return i + 2;
    if (c === '"' || c === "'") {
      for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++;
      return i + 1;
    }
    if (c === '(') {
      for (i++; i < s.length && s[i] !== ')';) { const n = skipToken(s, i); i = n > i ? n : i + 1; }
      return i + 1;
    }
    return i;
  }
  const noComments = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
  function walkCss(s, { decl, face = b => b }, inline = false) {
    let out = '', start = 0, depth = inline ? 1 : 0, i = 0;
    const edit = seg => {
      const m = depth && seg.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([-\w]+)(\s*:\s*)([\s\S]*?)(\s*)$/);
      if (!m) return seg;
      const v = decl(m[2].toLowerCase(), m[4]);
      return v.raw !== undefined ? m[1] + v.raw + m[5] : m[1] + m[2] + m[3] + v + m[5]; // {raw} replaces the whole declaration
    };
    while (i < s.length) {
      const n = skipToken(s, i);
      if (n > i) { i = n; continue; }
      const c = s[i];
      if (c === '{') {
        const seg = s.slice(start, i);
        if (/^@font-face$/i.test(noComments(seg).trim())) {
          let e = i + 1;
          while (e < s.length && s[e] !== '}') { const k = skipToken(s, e); e = k > e ? k : e + 1; }
          out += face(s.slice(start, e + 1)); start = i = e + 1; continue;
        }
        out += seg + '{'; depth++; start = ++i;
      } else if (c === ';' || c === '}') {
        const seg = s.slice(start, i), done = edit(seg);
        out += done + (c === ';' && !noComments(done).trim() && noComments(seg).trim() ? '' : c); // no stray ; after a removed rule
        if (c === '}') depth = Math.max(0, depth - 1);
        start = ++i;
      } else i++;
    }
    return out + edit(s.slice(start));
  }
  function splitFamilies(v) {
    const out = []; let start = 0, i = 0;
    while (i < v.length) {
      const n = skipToken(v, i);
      if (n > i) i = n; else { if (v[i] === ',') { out.push(v.slice(start, i)); start = i + 1; } i++; }
    }
    out.push(v.slice(start));
    return out.map(f => noComments(f).trim().replace(/^(["'])(.*)\1$/, '$2').replace(/\s+/g, ' ')).filter(Boolean);
  }
  const SIZE = '(?:[\\d.]+(?:px|pt|pc|in|cm|mm|em|rem|ex|ch|vw|vh|%)|(?:xx?-)?(?:small|large)|medium|larger|smaller)';
  const SHORTHAND = new RegExp(`^((?:[\\s\\S]*?\\s)?${SIZE}(?:\\s*/\\s*[^\\s,]+)?\\s+)([\\s\\S]+)$`, 'i');
  const KEYWORD = /^(inherit|initial|unset|revert|revert-layer)$/i;
  const bang = v => { const m = v.match(/^([\s\S]*?)(\s*!\s*important\s*)?$/i); return [m[1], m[2] || '']; };
  function familyOf(prop, value) { // → {pre, list, post} when the declaration names a font
    const [v, post] = bang(value);
    if (KEYWORD.test(v.trim())) return null;
    if (prop === 'font-family') return { pre: '', list: v, post };
    if (prop === 'font') { const m = v.match(SHORTHAND); if (m) return { pre: m[1], list: m[2], post }; }
    return null;
  }
  const keyOf = names => (names[0] || '').toLowerCase();
  function kindOf(names) {
    const s = names.join(',').toLowerCase();
    if (/symbol|dingbat|icon|awesome|wingding|webding/.test(names[0].toLowerCase())) return 'symbol';
    if (/mono|courier|consolas|menlo|\bcode\b|typewriter/.test(s)) return 'mono';
    return 'text';
  }
  const KEYWORD_REM = { 'xx-small': .5625, 'x-small': .625, small: .8125, medium: 1, large: 1.125, 'x-large': 1.5, 'xx-large': 2 };
  function scaleSize(v, k) { // relative units follow the root size, so only fixed ones need changing
    return v.replace(/(^|\s)(\d*\.?\d+)(px|pt|pc|in|cm|mm)(?=$|[\s/!])/i, (_, a, n, u) => a + +(n * k).toFixed(3) + u)
      .replace(/(^|\s)(xx-small|x-small|small|medium|large|x-large|xx-large)(?=$|[\s/!])/i, (_, a, w) => a + KEYWORD_REM[w.toLowerCase()] + 'rem');
  }
  const urlsIn = css => [...noComments(css).matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/gi)].map(m => m[1] ?? m[2] ?? m[3]);
  const faceName = block => { let n = ''; walkCss(block.slice(block.indexOf('{') + 1, -1), { decl: (p, v) => { if (p === 'font-family') n = splitFamilies(v)[0] || ''; return v; } }, true); return n; };

  /* ---------- XHTML: touches only style blocks, style attributes and <font face> ---------- */
  const TAGS = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|(<style\b(?:[^"'>]|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/style\s*>)|<[a-zA-Z](?:[^"'>]|"[^"]*"|'[^']*')*>/g;
  const unesc = s => s.replace(/&(quot|apos|amp|lt|gt|#39|#34);/g, (_, e) => ({ quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', '#39': "'", '#34': '"' })[e]);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function walkHtml(html, h) {
    return html.replace(TAGS, (tag, open, css, close) => {
      if (open) return /\/>$/.test(open) ? tag : open + walkCss(css, h) + close;
      if (tag.startsWith('<!')) return tag;
      return tag.replace(/(\sstyle\s*=\s*)("[^"]*"|'[^']*')/i, (_, a, q) => {
        const before = unesc(q.slice(1, -1)), after = walkCss(before, h, true);
        return before === after ? a + q : a + '"' + esc(after) + '"';
      }).replace(/^(<font\b[\s\S]*?\sface\s*=\s*)("[^"]*"|'[^']*')/i, (_, a, q) => {
        const before = unesc(q.slice(1, -1)), after = h.decl('font-family', before);
        return before === after ? a + q : a + '"' + esc(after) + '"';
      });
    });
  }

  /* ---------- opening a book ---------- */
  const isDoc = i => /xhtml|text\/html/.test(i.type), isCss = i => i.type === 'text/css';
  const attr = (tag, n) => { const m = tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')); return m ? unesc(m[1] ?? m[2]) : null; };
  const ITEM = /<(?:[\w-]+:)?item\b(?:[^"'>]|"[^"]*"|'[^']*')*>(?:\s*<\/(?:[\w-]+:)?item\s*>)?/g;
  const ENC = /<(?:[\w-]+:)?EncryptedData\b[\s\S]*?<\/(?:[\w-]+:)?EncryptedData\s*>/g;

  async function open(buffer, onProgress = () => {}) {
    const head = new Uint8Array(buffer, 0, Math.min(80, buffer.byteLength));
    if (new TextDecoder('latin1').decode(head.subarray(60, 68)) === 'BOOKMOBI')
      throw new Error('This is a Kindle MOBI or AZW3 file. Convert it to EPUB in Calibre first, then open the EPUB here.');
    let zip;
    try { zip = await JSZip.loadAsync(buffer); } catch { throw new Error('This file isn’t a readable EPUB. It may be damaged or incomplete.'); }
    const files = new Map(), entries = Object.values(zip.files).filter(f => !f.dir);
    for (const [n, f] of entries.entries()) { files.set(f.name, await f.async('uint8array')); onProgress((n + 1) / entries.length); }
    const read = p => decode(files.get(p));
    const xml = p => new DOMParser().parseFromString(read(p).replace(/^\ufeff/, ''), 'application/xml');

    if (!files.has('META-INF/container.xml')) throw new Error('This ZIP file isn’t an EPUB: it has no META-INF/container.xml.');
    const opfPath = xml('META-INF/container.xml').getElementsByTagNameNS('*', 'rootfile')[0]?.getAttribute('full-path');
    if (!files.has(opfPath)) throw new Error('This EPUB is damaged: its package file is missing.');

    const obfuscated = new Map();
    if (files.has('META-INF/encryption.xml')) {
      for (const block of read('META-INF/encryption.xml').match(ENC) || []) {
        const alg = attr(block.match(/<(?:[\w-]+:)?EncryptionMethod\b[^>]*>/)?.[0] || '', 'Algorithm') || '';
        const uri = attr(block.match(/<(?:[\w-]+:)?CipherReference\b[^>]*>/)?.[0] || '', 'URI') || '';
        if (!/idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/.test(alg)) throw new Error('This book is protected with DRM, so it can’t be edited.');
        obfuscated.set(resolve('', uri), alg);
      }
    }
    if (files.has('META-INF/rights.xml') && !obfuscated.size && files.has('META-INF/encryption.xml')) throw new Error('This book is protected with DRM, so it can’t be edited.');

    // Take out whatever an earlier run of this tool added, so edits never stack up.
    const oldDir = dirOf(opfPath) + DIR + '/';
    if (files.has(oldDir + CSS_NAME)) {
      for (const p of [...files.keys()]) if (p.startsWith(oldDir)) files.delete(p);
      files.set(opfPath, utf8.encode(read(opfPath).replace(ITEM, t => (attr(t, 'href') || '').startsWith(DIR + '/') ? '' : t)));
      for (const p of files.keys()) if (/\.x?html?$/i.test(p)) {
        const t = read(p), u = t.replace(/<link\b[^>]*font-editor\/font-editor\.css"[^>]*>\n?/g, '');
        if (t !== u) files.set(p, utf8.encode(u));
      }
    }

    const opf = xml(opfPath);
    if (opf.getElementsByTagName('parsererror').length) throw new Error('This EPUB is damaged: its package file can’t be read.');
    const el = n => [...opf.getElementsByTagNameNS('*', n)];
    const items = el('item').map(e => ({ id: e.getAttribute('id'), type: e.getAttribute('media-type') || '', path: resolve(opfPath, e.getAttribute('href') || ''), nav: /\bnav\b/.test(e.getAttribute('properties') || '') }))
      .filter(i => files.has(i.path));
    const byId = new Map(items.map(i => [i.id, i]));
    const spine = el('itemref').map(e => byId.get(e.getAttribute('idref'))).filter(i => i && isDoc(i)).map(i => i.path);
    if (!spine.length) throw new Error('This EPUB has no readable chapters.');
    const uid = opf.documentElement.getAttribute('unique-identifier');
    const book = {
      files, opfPath, items, spine, obfuscated,
      version: parseFloat(opf.documentElement.getAttribute('version')) || 2,
      title: el('title')[0]?.textContent.trim() || 'Untitled', author: el('creator')[0]?.textContent.trim() || '',
      lang: el('language')[0]?.textContent.trim() || 'en',
      uid: (el('identifier').find(e => e.getAttribute('id') === uid) || el('identifier')[0])?.textContent || '',
      fixed: el('meta').some(e => e.getAttribute('property') === 'rendition:layout' && e.textContent.trim() === 'pre-paginated'),
      text: new Map(), families: [], faces: [], chars: new Map(), names: []
    };
    for (const i of items) if (isDoc(i) || isCss(i)) book.text.set(i.path, read(i.path));

    // Which fonts does the book ask for, and which does it carry?
    const fam = new Map();
    for (const i of items) {
      if (!book.text.has(i.path)) continue;
      const h = {
        decl(p, v) {
          const f = familyOf(p, v);
          if (f) {
            const names = splitFamilies(f.list), key = keyOf(names);
            if (key) { const r = fam.get(key) || { key, name: names[0], kind: kindOf(names), uses: 0 }; r.uses++; fam.set(key, r); }
          }
          return v;
        },
        face(b) { book.faces.push({ css: b, from: i.path, name: faceName(b), urls: urlsIn(b).map(u => resolve(i.path, u)).filter(Boolean) }); return b; }
      };
      isCss(i) ? walkCss(book.text.get(i.path), h) : walkHtml(book.text.get(i.path), h);
    }
    const carried = new Set(book.faces.filter(f => f.urls.some(u => files.has(u))).map(f => f.name.toLowerCase()));
    book.families = [...fam.values()].map(f => ({ ...f, embedded: carried.has(f.key) })).sort((a, b) => b.uses - a.uses);

    const box = document.createElement('textarea');
    for (const [n, p] of spine.entries()) {
      const t = book.text.get(p), body = t.replace(/^[\s\S]*?<body\b/i, '<body').replace(/<(style|script)\b[\s\S]*?<\/\1\s*>/gi, '');
      box.innerHTML = body.replace(/<[^>]*>/g, ' ').replace(/</g, '&lt;');
      for (const c of box.value) if (!/[\p{Z}\p{C}\p{M}]/u.test(c)) book.chars.set(c, (book.chars.get(c) || 0) + 1);
      const strip = s => { box.innerHTML = s.replace(/<[^>]*>/g, ' ').replace(/</g, '&lt;'); return box.value.replace(/\s+/g, ' ').trim(); };
      const h = body.match(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1\s*>/i), title = t.match(/<title\b[^>]*[^/]>([\s\S]*?)<\/title>|<title>([\s\S]*?)<\/title>/i);
      const label = (h && strip(h[2])) || (title && strip(title[1] ?? title[2])) || p.split('/').pop();
      book.names.push(`${n + 1}. ${label.length > 60 ? label.slice(0, 58) + '…' : label}`);
    }
    book.cover = findCover(book, el); book.toc = findToc(book, xml);
    return book;
  }

  const isPic = p => /\.(jpe?g|png|gif|webp)$/i.test(p);
  function findCover(book, el) { // path of the cover picture, or null
    const flagged = el('item').find(e => /\bcover-image\b/.test(e.getAttribute('properties') || ''))?.getAttribute('id'), named = el('meta').find(e => e.getAttribute('name') === 'cover')?.getAttribute('content');
    for (const id of [flagged, named]) { const i = book.items.find(x => x.id === id); if (i && isPic(i.path)) return i.path; }
    const first = book.spine[0], m = book.text.get(first).match(/<(?:img|image)\b[^>]*?(?:src|href)\s*=\s*["']([^"']+)/i), p = m && resolve(first, unesc(m[1]));
    return p && isPic(p) && book.files.has(p) ? p : null;
  }
  function findToc(book, xml) { // [{title, path, id, depth}] from the EPUB 3 or EPUB 2 contents
    const out = [], add = (title, href, from, depth) => { title = title.replace(/\s+/g, ' ').trim(); const path = resolve(from, href); if (title && book.spine.includes(path)) out.push({ title, path, id: decodeURIComponent(href.split('#')[1] || ''), depth }); };
    try {
      const nav = book.items.find(i => i.nav), ncx = book.items.find(i => /dtbncx/.test(i.type));
      if (nav) {
        const d = new DOMParser().parseFromString(book.text.get(nav.path).replace(/&nbsp;/g, '\u00a0'), 'text/html'), root = [...d.querySelectorAll('nav')].find(n => /\btoc\b/.test(n.getAttribute('epub:type') || '')) || d.querySelector('nav');
        for (const a of root?.querySelectorAll('a[href]') || []) { let depth = -1; for (let e = a; e && e !== root; e = e.parentElement) if (e.localName === 'ol') depth++; add(a.textContent, a.getAttribute('href'), nav.path, Math.max(0, depth)); }
      }
      if (!out.length && ncx) for (const p of xml(ncx.path).getElementsByTagNameNS('*', 'navPoint')) {
        let depth = -1; for (let e = p; e; e = e.parentElement) if (e.localName === 'navPoint') depth++;
        const kid = n => [...p.children].find(c => c.localName === n); add(kid('navLabel')?.textContent || '', kid('content')?.getAttribute('src') || '', ncx.path, depth);
      }
    } catch { /* damaged contents: fall back to the sections */ }
    return out.length ? out : book.spine.map((path, i) => ({ title: book.names[i]?.replace(/^\d+\. /, '') || String(i + 1), path, id: '', depth: 0 }));
  }

  /* ---------- applying an edit ----------
     opts: { main, heading, map:{key:'main'|'keep'|font}, scale, line, align }
     a font: { name, generic, faces:[{bytes, weight, italic, ext, file}] } */
  const stack = f => `"${f.name}", ${f.generic}`;
  function target(book, opts, key) {
    const c = opts.map[key] ?? (book.families.find(f => f.key === key)?.kind === 'text' ? 'main' : 'keep');
    return c === 'keep' ? null : c === 'main' ? opts.main : c;
  }
  function fontsUsed(book, opts) {
    const set = new Set([opts.main, opts.heading]);
    for (const f of book.families) set.add(target(book, opts, f.key));
    set.delete(null); set.delete(undefined);
    return [...set];
  }
  function handlers(book, opts, dropFace) {
    return {
      decl(p, v) {
        const f = familyOf(p, v);
        if (opts.lv) { // large print keeps only a short list of the book's own rules
          const to = f && target(book, opts, keyOf(splitFamilies(f.list)));
          const fam = !f || to === opts.main && to ? '' : `font-family: ${to ? stack(to) : f.list.trim()}`;
          if (p === 'font-family') return { raw: fam };
          const out = LargePrint.filter(p, v, opts.lv);
          return p === 'font' ? { raw: [out.raw, fam].filter(Boolean).join('; ') } : out;
        }
        if (f) {
          const to = target(book, opts, keyOf(splitFamilies(f.list)));
          return (opts.scale !== 1 ? scaleSize(f.pre, opts.scale) : f.pre) + (to ? stack(to) : f.list) + f.post;
        }
        if (p === 'font-size' && opts.scale !== 1) return scaleSize(v, opts.scale);
        if (p === 'text-align' && opts.align) return v.replace(/^(left|justify|start)\b/i, opts.align);
        return v;
      },
      face: dropFace
    };
  }
  function ownCss(opts, fonts, withFaces = true) {
    let s = '';
    if (withFaces) for (const f of fonts) for (const a of f.faces)
      s += `@font-face {\n  font-family: "${f.name}";\n  font-weight: ${a.weight};\n  font-style: ${a.italic ? 'italic' : 'normal'};\n  src: url("${a.file}");\n}\n`;
    const root = [opts.main && `font-family: ${stack(opts.main)}`, opts.scale !== 1 && `font-size: ${Math.round(opts.scale * 100)}%`, opts.align && `text-align: ${opts.align}`].filter(Boolean);
    if (root.length) s += `html { ${root.join('; ')}; }\n`;
    if (opts.line) s += `p, li, dd, dt, div, blockquote { line-height: ${opts.line} !important; }\n`;
    if (opts.lv) s += LargePrint.css(opts.lv);
    if (opts.heading) s += `h1, h2, h3, h4, h5, h6, h1 *, h2 *, h3 *, h4 *, h5 *, h6 * { font-family: ${stack(opts.heading)} !important; }\n`;
    return s;
  }
  const changes = opts => !!(opts.lv || opts.main || opts.heading || opts.scale !== 1 || opts.line || opts.align || Object.values(opts.map).some(v => typeof v === 'object'));

  function apply(book, opts) {
    const files = new Map(book.files), fonts = fontsUsed(book, opts), base = dirOf(book.opfPath);
    // A carried font goes when every rule that named it now names something else.
    const kept = new Set(), used = new Set();
    const scan = { decl(p, v) { const f = familyOf(p, v); if (f) { const n = splitFamilies(f.list), to = target(book, opts, keyOf(n)); for (const x of n) { used.add(x.toLowerCase()); if (!to) kept.add(x.toLowerCase()); } } return v; } };
    const each = h => { for (const i of book.items) if (book.text.has(i.path)) h(i, book.text.get(i.path)); };
    each((i, t) => isCss(i) ? walkCss(t, scan) : walkHtml(t, scan));
    const gone = f => used.has(f.toLowerCase()) && !kept.has(f.toLowerCase());
    const h = handlers(book, opts, b => gone(faceName(b)) ? '' : b);
    const own = `${base}${DIR}/${CSS_NAME}`;
    each((i, t) => {
      let out = isCss(i) ? walkCss(t, h) : walkHtml(opts.pages?.get(i.path) ?? t, h);
      if (isDoc(i)) {
        const link = `<link rel="stylesheet" type="text/css" href="${relative(i.path, own)}"/>\n`;
        out = /<\/head\s*>/i.test(out) ? out.replace(/<\/head\s*>/i, m => link + m) : out.replace(/<head\s*\/>/i, `<head>${link}</head>`);
      }
      if (out !== t) files.set(i.path, utf8.encode(out));
    });

    const still = new Set(book.faces.filter(f => !gone(f.name)).flatMap(f => f.urls));
    const removed = new Set(book.faces.filter(f => gone(f.name)).flatMap(f => f.urls).filter(u => files.has(u) && !still.has(u)));
    for (const p of removed) files.delete(p);
    if (removed.size && files.has('META-INF/encryption.xml')) {
      const x = decode(files.get('META-INF/encryption.xml')).replace(ENC, b => removed.has(resolve('', attr(b.match(/<(?:[\w-]+:)?CipherReference\b[^>]*>/)?.[0] || '', 'URI') || '')) ? '' : b);
      /EncryptedData/.test(x) ? files.set('META-INF/encryption.xml', utf8.encode(x)) : files.delete('META-INF/encryption.xml');
    }

    const ids = new Set(book.items.map(i => i.id)), add = [];
    const item = (name, type) => { let id = 'fe-' + name.replace(/[^\w-]/g, '-'); while (ids.has(id)) id += '-x'; ids.add(id); add.push([id, `${DIR}/${name}`, type]); };
    item(CSS_NAME, 'text/css');
    files.set(own, utf8.encode(ownCss(opts, fonts)));
    for (const f of fonts) for (const a of f.faces) {
      files.set(`${base}${DIR}/${a.file}`, a.bytes);
      item(a.file, book.version >= 3 ? `font/${a.ext}` : a.ext === 'otf' ? 'application/vnd.ms-opentype' : 'application/x-font-ttf');
    }
    const opf = decode(book.files.get(book.opfPath)).replace(ITEM, t => removed.has(resolve(book.opfPath, attr(t, 'href') || '')) ? '' : t)
      .replace(/<\/([\w-]+:)?manifest\s*>/, (m, ns = '') => add.map(([id, href, type]) => `<${ns}item id="${id}" href="${href}" media-type="${type}"/>\n`).join('') + m);
    files.set(book.opfPath, utf8.encode(opts.lv && book.version >= 3 ? landscape(opf) : opf));
    return { files, removed: [...removed] };
  }

  function landscape(opf) { // ask readers for landscape, one page at a time, and say what this edition is
    const want = [['rendition:orientation', 'landscape'], ['rendition:spread', 'none'], ['schema:accessibilityFeature', 'largePrint']];
    for (const [k, v] of want) {
      const old = new RegExp(`(<(?:[\\w-]+:)?meta\\b[^>]*property=["']${k}["'][^>]*>)([^<]*)(<)`);
      if (k[0] === 'r' && old.test(opf)) opf = opf.replace(old, `$1${v}$3`);
      else if (!opf.includes(`>${v}<`)) opf = opf.replace(/<\/([\w-]+:)?metadata\s*>/, (m, ns = '') => `<${ns}meta property="${k}">${v}</${ns}meta>\n` + m);
    }
    return opf;
  }

  async function pack(files, onProgress = () => {}) {
    const zip = new JSZip(), o = { createFolders: false };
    zip.file('mimetype', 'application/epub+zip', { ...o, compression: 'STORE' }); // must come first, uncompressed
    for (const [p, b] of files) if (p !== 'mimetype') zip.file(p, b, o);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip', compression: 'DEFLATE' }, m => onProgress(m.percent / 100));
  }

  /* ---------- preview ---------- */
  function chapter(book, path, opts) { // opts null = the book as it came
    const h = opts ? handlers(book, opts, () => '') : { decl: (p, v) => v, face: () => '' };
    const css = [], seen = new Set();
    const sheet = (text, from) => {
      text = noComments(text).replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi, (_, u) => { file(resolve(from, u)); return ''; });
      css.push(walkCss(text, h).replace(/url\(\s*(["']?)([^)"']*)\1\s*\)/gi, (_, q, u) => { const p = resolve(from, u); return p && book.files.has(p) ? `url("${blobUrl(book, p)}")` : 'none'; }));
    };
    const file = p => { if (p && book.text.has(p) && !seen.has(p)) { seen.add(p); sheet(book.text.get(p), p); } };
    const src = opts?.pages?.get(path) ?? book.text.get(path);
    for (const m of src.matchAll(/<link\b[^>]*>|<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) {
      if (m[1] !== undefined) sheet(m[1].replace(/<!\[CDATA\[|\]\]>|<!--|-->/g, ''), path);
      else if (/stylesheet/i.test(attr(m[0], 'rel') || '') && !/alternate/i.test(attr(m[0], 'rel'))) file(resolve(path, attr(m[0], 'href') || ''));
    }
    let style = css.join('\n');
    if (opts) style += '\n' + ownCss(opts, [], false);
    // rem would follow the app's own root size here, so carry the scale over by hand.
    if (opts && opts.scale !== 1) style = style.replace(/(\d*\.?\d+)rem\b/g, (_, n) => +(n * opts.scale).toFixed(4) + 'rem');
    const html = walkHtml(src, h).replace(/^\ufeff?\s*<\?xml[^>]*>/, '').replace(/<style\b[\s\S]*?<\/style\s*>/gi, '')
      .replace(/<(?!(?:br|hr|img|link|meta|input|col|area|base|wbr|source|track|embed|param)\b)([a-zA-Z][\w:-]*)((?:[^"'>/]|"[^"]*"|'[^']*'|\/(?!>))*)\/>/g, '<$1$2></$1>');
    return { html, style };
  }
  const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
  function blobUrl(book, p) {
    book.urls ??= new Map();
    if (!book.urls.has(p)) book.urls.set(p, URL.createObjectURL(new Blob([book.files.get(p)], { type: MIME[p.split('.').pop().toLowerCase()] || '' })));
    return book.urls.get(p);
  }
  function close(book) { for (const u of book.urls?.values() || []) URL.revokeObjectURL(u); }

  async function carriedFont(book, path) { // undo the standard font obfuscation, for display only
    const b = book.files.get(path).slice(), alg = book.obfuscated.get(path);
    if (!alg) return b;
    let key, len;
    if (/idpf/.test(alg)) { key = new Uint8Array(await crypto.subtle.digest('SHA-1', utf8.encode(book.uid.replace(/[\x20\x09\x0d\x0a]/g, '')))); len = 1040; }
    else { key = Uint8Array.from(book.uid.replace(/^urn:uuid:/i, '').replace(/[^\da-f]/gi, '').match(/../g) || [0], x => parseInt(x, 16)); len = 1024; }
    for (let i = 0; i < Math.min(len, b.length); i++) b[i] ^= key[i % key.length];
    return b;
  }

  /* ---------- font files ---------- */
  async function unwoff(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(12), tables = [];
    for (let i = 0; i < n; i++) {
      const o = 44 + i * 20, off = v.getUint32(o + 4), comp = v.getUint32(o + 8), orig = v.getUint32(o + 12);
      let d = b.subarray(off, off + comp);
      if (comp < orig) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
      tables.push({ tag: v.getUint32(o), sum: v.getUint32(o + 16), d });
    }
    const out = new Uint8Array(tables.reduce((s, t) => s + (t.d.length + 3 & ~3), 12 + n * 16)), w = new DataView(out.buffer);
    const e = Math.floor(Math.log2(n)), r = 16 * 2 ** e;
    w.setUint32(0, v.getUint32(4)); w.setUint16(4, n); w.setUint16(6, r); w.setUint16(8, e); w.setUint16(10, n * 16 - r);
    let pos = 12 + n * 16;
    tables.forEach((t, i) => { const o = 12 + i * 16; w.setUint32(o, t.tag); w.setUint32(o + 4, t.sum); w.setUint32(o + 8, pos); w.setUint32(o + 12, t.d.length); out.set(t.d, pos); pos += t.d.length + 3 & ~3; });
    return out;
  }
  async function readFont(buffer) {
    let b = new Uint8Array(buffer);
    const sig = String.fromCharCode(...b.subarray(0, 4));
    if (sig === 'wOF2') throw new Error('is WOFF2, which many e-readers can’t use. Choose the TTF or OTF version.');
    if (sig === 'ttcf') throw new Error('is a font collection. Choose a single TTF or OTF file.');
    if (sig === 'wOFF') b = await unwoff(b);
    else if (!['\0\x01\0\0', 'OTTO', 'true'].includes(sig)) throw new Error('isn’t a TTF, OTF or WOFF font.');
    try {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength), t = {};
      for (let i = 0; i < v.getUint16(4); i++) { const o = 12 + i * 16; t[String.fromCharCode(...b.subarray(o, o + 4))] = v.getUint32(o + 8); }
      const names = {}, no = t.name;
      for (let i = 0; i < v.getUint16(no + 2); i++) {
        const r = no + 6 + i * 12, plat = v.getUint16(r), lang = v.getUint16(r + 4), id = v.getUint16(r + 6);
        if (id !== 1 && id !== 16) continue;
        const s = no + v.getUint16(no + 4) + v.getUint16(r + 10), raw = b.subarray(s, s + v.getUint16(r + 8));
        if (plat === 3 && (lang === 0x409 || !names[id])) names[id] = new TextDecoder('utf-16be').decode(raw);
        else if (plat === 1 && !names[id]) names[id] = new TextDecoder('latin1').decode(raw);
      }
      const os2 = t['OS/2'], mac = v.getUint16(t.head + 44);
      const fsType = os2 ? v.getUint16(os2 + 8) : 0;
      return {
        bytes: b, ext: sig === 'OTTO' || String.fromCharCode(...b.subarray(0, 4)) === 'OTTO' ? 'otf' : 'ttf',
        family: (names[16] || names[1] || 'Custom font').replace(/["\\\0-\x1f<>]/g, '').trim(),
        weight: Math.min(900, Math.max(100, (os2 && v.getUint16(os2 + 4)) || (mac & 1 ? 700 : 400))),
        italic: !!(mac & 2) || !!(os2 && v.getUint16(os2 + 62) & 1),
        restricted: (fsType & 0xf) === 2, chars: readCmap(v, t.cmap)
      };
    } catch { throw new Error('is damaged and can’t be read.'); }
  }
  function readCmap(v, c) {
    const set = new Set();
    for (let i = 0; i < v.getUint16(c + 2); i++) {
      const plat = v.getUint16(c + 4 + i * 8), enc = v.getUint16(c + 6 + i * 8), o = c + v.getUint32(c + 8 + i * 8), f = v.getUint16(o);
      if (plat !== 0 && !(plat === 3 && (enc === 1 || enc === 10))) continue;
      if (f === 12) for (let g = 0; g < v.getUint32(o + 12); g++) {
        const p = o + 16 + g * 12; for (let x = v.getUint32(p); x <= v.getUint32(p + 4); x++) set.add(x);
      } else if (f === 4) {
        const n = v.getUint16(o + 6), end = o + 14, st = end + n + 2;
        for (let s = 0; s < n; s += 2) {
          const a = v.getUint16(st + s), z = v.getUint16(end + s), d = v.getUint16(st + n + s), rp = st + 2 * n + s, ro = v.getUint16(rp);
          for (let x = a; x <= z && x < 0xffff; x++) if (ro ? v.getUint16(rp + ro + (x - a) * 2) : (x + d) & 0xffff) set.add(x);
        }
      }
    }
    return set;
  }

  return { open, apply, pack, chapter, close, blobUrl, carriedFont, readFont, resolve, target, fontsUsed, changes, walkCss };
})();
