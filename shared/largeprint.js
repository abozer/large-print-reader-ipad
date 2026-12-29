// Large print: a clean stylesheet for low vision, and page breaks placed so each landscape
// screen holds one or two paragraphs. Long paragraphs are divided at sentence ends.
// Book elements stay where they are: breaks are only class names, so links and structure survive.
const LargePrint = (() => {
  const THEMES = {
    white: { name: 'Black on white', bg: '#ffffff', ink: '#000000' },
    black: { name: 'White on black', bg: '#000000', ink: '#ffffff' },
    yellow: { name: 'Yellow on black', bg: '#000000', ink: '#ffee32' },
    cream: { name: 'Black on pale yellow', bg: '#fff6c8', ink: '#000000' },
    blue: { name: 'Yellow on dark blue', bg: '#00205b', ink: '#ffee32' },
    navy: { name: 'White on dark blue', bg: '#00205b', ink: '#ffffff' },
    green: { name: 'Green on black', bg: '#000000', ink: '#7dff7d' },
    orange: { name: 'Orange on black', bg: '#000000', ink: '#ffb84d' },
    sky: { name: 'Black on pale blue', bg: '#d3e9ff', ink: '#000000' },
    mint: { name: 'Black on pale green', bg: '#d5f2d5', ink: '#000000' },
    grey: { name: 'Black on light grey', bg: '#dcdcdc', ink: '#000000' },
    dim: { name: 'Light grey on dark grey', bg: '#1e1e1e', ink: '#e4e4e4' }
  }; // every pair has a contrast of at least 7 to 1
  const HEADS = { h1: 1.3, h2: 1.2, h3: 1.1 }; // headings stop growing once the text itself is huge
  const headScale = (o, tag) => o.size >= 500 ? 1 : HEADS[tag] || 1;
  const GAP = .7, SIDE = .03; // paragraph gap in ems, side margin as a share of the width

  function css(o) {
    const t = THEMES[o.theme], strong = o.bold ? 'font-weight: bold; text-decoration: underline;' : 'font-weight: bold;';
    return `html { font-size: ${o.size}%; background-color: ${t.bg}; color: ${t.ink}; }
body { margin: 0 ${SIDE * 100}%; padding: 0; font-size: 1em; font-weight: ${o.bold ? 'bold' : 'normal'}; line-height: ${o.leading}; letter-spacing: ${o.spacing}em; word-spacing: ${o.wordgap}em; text-align: left; background-color: ${t.bg}; color: ${t.ink}; overflow-wrap: break-word; word-wrap: break-word; -webkit-hyphens: none; hyphens: none; widows: 1; orphans: 1; }
p, div, section, article, header, footer, aside, nav, blockquote, figure, figcaption, dl, dt, dd, pre { margin: 0; padding: 0; }
p, blockquote, pre, li, dd, figcaption { margin-bottom: ${GAP}em; }
blockquote p:last-child, li p:last-child { margin-bottom: 0; }
ul, ol { margin: 0; padding: 0 0 0 1.2em; }
h1, h2, h3, h4, h5, h6 { margin: 0 0 0.4em; padding: 0; font-size: 1em; line-height: 1.2; font-weight: bold; }
h1 { font-size: ${headScale(o, 'h1')}em; } h2 { font-size: ${headScale(o, 'h2')}em; } h3 { font-size: ${headScale(o, 'h3')}em; }
b, strong { ${strong} }
${o.upright ? `em, i, cite, dfn, var, address { font-style: normal; ${strong} }\n` : ''}small, sup, sub { font-size: 0.75em; line-height: 1; }
pre { white-space: pre-wrap; }
a { color: inherit; text-decoration: underline; }
img, svg { max-width: 100%; max-height: 90vh; }
table { border-collapse: collapse; max-width: 100%; } td, th { padding: 0.1em 0.4em; vertical-align: top; text-align: left; } td a, th a { overflow-wrap: anywhere; }
.fe-break { page-break-before: always; -webkit-column-break-before: always; break-before: page; break-before: column; }
.fe-more { margin-bottom: 0; }
`;
  }

  // Which of the book's own declarations survive. Sizes, colours, spacing and columns do not.
  const KEEP = /^(font-style|font-weight|vertical-align|text-decoration|white-space|border.*|list-style.*|display)$/;
  function filter(p, v, o) {
    const strong = o.bold ? 'text-decoration: underline' : 'font-weight: bold';
    if (p === 'font') {
      const out = [];
      if (/\b(bold|[6-9]00)\b/i.test(v)) out.push('font-weight: bold');
      if (/\b(italic|oblique)\b/i.test(v)) out.push(o.upright ? strong : 'font-style: italic');
      return { raw: out.join('; ') };
    }
    if (!KEEP.test(p)) return { raw: '' };
    if (p === 'font-style' && o.upright) return { raw: /italic|oblique/i.test(v) ? strong : '' };
    if (p === 'font-weight' && !/bold|[6-9]00/i.test(v)) return { raw: '' }; // no thin strokes
    if (p === 'display' && !/^(none|block|inline|list-item|table.*)\b/i.test(v)) return { raw: '' };
    if (p === 'white-space') return v.replace(/^(nowrap|pre)\b(?!-)/i, m => m.toLowerCase() === 'pre' ? 'pre-wrap' : 'normal');
    if (/^border/.test(p)) return v.replace(/#[\da-f]{3,8}\b|rgba?\([^)]*\)/gi, 'currentColor');
    return v;
  }

  /* ---------- measuring ---------- */
  const ctx = document.createElement('canvas').getContext('2d');
  function ruler(o) { // text width in px for a word, remembered
    const px = o.size * .16, fam = o.font ? `"${o.font.name}", ${o.font.generic}` : 'serif', memo = [new Map(), new Map()];
    return (word, bold, scale) => {
      const m = memo[+bold]; let w = m.get(word);
      if (w === undefined) { ctx.font = `${bold ? 700 : 400} 100px ${fam}`; w = ctx.measureText(word).width / 100 + word.length * o.spacing + (word === ' ' ? o.wordgap : 0); m.set(word, w); }
      return w * px * scale;
    };
  }

  const NS = 'http://www.w3.org/1999/xhtml';
  const BLOCK = new Set('address article aside blockquote body center dd div dl dt fieldset figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table ul'.split(' '));
  const isBlock = e => BLOCK.has(e.localName);
  const isBold = (n, stop, o) => { if (o.bold) return true; for (let e = n.parentNode; e && e !== stop.parentNode; e = e.parentNode) if (/^(b|strong|h[1-6])$/.test(e.localName) || (o.upright && /^(em|i|cite|dfn|var|address)$/.test(e.localName))) return true; return false; };

  function leaves(body) {
    const out = [];
    (function walk(e) {
      for (const c of e.children) {
        if (c.hasAttribute('hidden')) continue;
        if (c.localName === 'table' || c.localName === 'svg' || c.localName === 'img') out.push(c);
        else if (isBlock(c) && ![...c.querySelectorAll('*')].some(isBlock)) { if (c.localName !== 'hr' && (c.textContent.trim() || c.querySelector('img, svg') || c.localName === 'p')) out.push(c); }
        else walk(c);
      }
    })(body);
    return out;
  }
  function tokens(el, o) { // words with where they end, so a paragraph can be cut there
    const out = [], w = el.ownerDocument.createTreeWalker(el, 5);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (n.nodeType === 1) { if (n.localName === 'br' && out.length) out[out.length - 1].br = true; continue; }
      const bold = isBold(n, el, o);
      for (const m of n.data.matchAll(/(\S*)(\s*)/g)) {
        if (!m[0]) continue;
        const last = out[out.length - 1];
        // a word that runs on from the previous element stays one word
        if (last && !last.space && !last.br && m[1]) { last.parts.push([m[1], bold]); last.text += m[1]; }
        else if (m[1]) out.push({ text: m[1], parts: [[m[1], bold]], br: false });
        const t = out[out.length - 1]; if (!t) continue;
        t.space = m[2].length > 0; t.node = n; t.end = m.index + m[0].length;
      }
    }
    return out;
  }
  function wrap(toks, width, measure, scale, bold, indent = 0) { // line number of each word, 1-based
    const space = measure(' ', bold, scale); let line = 1, x = indent;
    return toks.map(t => {
      // browsers may also break a line after a hyphen or a dash, so measure those pieces apart
      t.w ??= t.parts.flatMap(([p, b]) => p.split(/(?<=[^-—–][-—–]+)(?=[^-—–])/).map(q => measure(q, b, scale)));
      t.w.forEach((w, i) => {
        const gap = i || !x ? 0 : space;
        if (x && x + gap + w > width) { line++; x = 0; }
        if (w > width) { line += Math.floor(w / width); x = w % width; } else x += (x ? gap : 0) + w;
      });
      const at = line; if (t.br) { line++; x = 0; } return at;
    });
  }
  const SENTENCE = /[.!?…]["'”’»)\]]*$/, ABBR = /^(?:["'“‘(]*)(?:Mr|Mrs|Ms|Dr|St|Prof|Rev|Hon|Capt|Col|Gen|Lt|Sgt|Jr|Sr|vs|etc|No|Vol|[A-Z])\.$/, CLAUSE = /[,;:—–]["'”’»)\]]*$/;
  function cutAt(toks, lines, room) { // how many words go on this page
    let max = 0; while (max < toks.length && lines[max] <= room) max++;
    if (max >= toks.length) return toks.length;
    const pick = (re, least) => { for (let i = max - 1; i >= least; i--) if (re.test(toks[i].text) && !ABBR.test(toks[i].text) && (toks[i].space || toks[i].br)) return i + 1; return 0; };
    return pick(SENTENCE, Math.floor(max * .4)) || pick(CLAUSE, Math.floor(max * .6)) || Math.max(1, max); // a single word taller than the page still has to go somewhere
  }
  function split(el, tok) { // move everything after tok into a twin placed right behind el
    const r = el.ownerDocument.createRange(); r.setStart(tok.node, tok.end); r.setEnd(el, el.childNodes.length);
    const rest = r.extractContents(), twin = el.cloneNode(false);
    const ids = new Set([...el.querySelectorAll('[id]')].map(e => e.id));
    for (const e of rest.querySelectorAll('[id]')) if (ids.has(e.id)) e.removeAttribute('id');
    twin.removeAttribute('id'); twin.classList.add('fe-cont'); twin.classList.remove('fe-break'); twin.append(rest);
    el.classList.add('fe-more'); el.after(twin);
    return twin;
  }

  /* ---------- reading XHTML ---------- */
  const box = document.createElement('textarea');
  function parse(src) {
    const s = src.replace(/^\ufeff/, '').replace(/&([a-z][a-z\d]*);/gi, (m, n) => { if (/^(amp|lt|gt|quot|apos)$/.test(n)) return m; box.innerHTML = m; return box.value === m ? '&amp;' + n + ';' : box.value; });
    const d = new DOMParser().parseFromString(s, 'application/xhtml+xml');
    return d.getElementsByTagName('parsererror').length || d.documentElement.namespaceURI !== NS ? null : d;
  }
  function unmark(body) { // undo an earlier run
    for (const e of [...body.querySelectorAll('.fe-cont')]) {
      const p = e.previousElementSibling;
      if (p && p.localName === e.localName) { p.append(...e.childNodes); e.remove(); } else e.classList.remove('fe-cont');
    }
    for (const e of body.querySelectorAll('.fe-break, .fe-more')) { e.classList.remove('fe-break', 'fe-more'); if (!e.className) e.removeAttribute('class'); }
  }

  /* o: size, leading, spacing, wordgap, bold, upright, theme, perPage, font, width, height (the text area in px) */
  function paginate(src, o, measure = ruler(o)) {
    const doc = parse(src), body = doc?.getElementsByTagNameNS(NS, 'body')[0];
    if (!body) return { html: src, pages: 0, words: 0, ok: false };
    unmark(body);
    for (const e of [body, ...body.querySelectorAll('[bgcolor],[color],[text],[align],font[size]')]) for (const a of ['bgcolor', 'color', 'text', 'align', 'size', 'background']) if (e.localName !== 'svg' && e.namespaceURI === NS) e.removeAttribute(a);

    const px = o.size * .16, line = px * o.leading, width = o.width * (1 - 2 * SIDE) * .985, height = Math.max(line, o.height);
    let used = 0, count = 0, pages = 0, words = 0, held = null; // held: a heading waiting for its first lines
    const start = el => { el.classList.add('fe-break'); used = 0; count = 0; pages++; };
    const list = leaves(body); let alone = false, seen = false;
    const blank = e => e.localName === 'p' && !e.textContent.trim() && !e.querySelector('img, svg, math, object, video, audio');
    list.forEach((leaf, n) => {
      if (blank(leaf)) { // an empty paragraph is a pause in the story: it takes room, but never makes a page by itself
        if ((!used || alone || list.slice(n).every(blank)) && !leaf.id && !leaf.querySelector('[id]')) leaf.remove(); else if (!alone) used = Math.min(height, used + line + GAP * px);
        return;
      }
      const tag = leaf.localName, picture = tag === 'img' || tag === 'svg' || tag === 'table' || !leaf.textContent.trim();
      if (!pages) { pages = 1; }
      if (picture) { // pictures and tables get a page of their own
        if (seen && !held) start(leaf);
        seen = true;
        held = null; alone = true; words += leaf.textContent.trim().split(/\s+/).filter(Boolean).length; return;
      }
      seen = true; if (alone) { start(leaf); alone = false; }
      const head = /^h[1-6]$/.test(tag);
      if (head) {
        const k = headScale(o, tag), t = tokens(leaf, o); words += t.length;
        const h = wrap(t, width, measure, k, true).pop() * px * k * 1.2 + .4 * px * k;
        // a run of headings stays together; otherwise a heading opens a page
        if (used && !held) start(leaf);
        else if (held && used + h > height) start(leaf);
        used += h; held = leaf; return;
      }
      let el = leaf, depth = 0; for (let e = leaf.parentNode; e && e !== body; e = e.parentNode) if (/^(ul|ol)$/.test(e.localName)) depth++;
      const w = width - depth * 1.2 * px, whole = /^(li|pre|dt|dd|td)$/.test(tag);
      let toks = tokens(el, o); words += toks.length;
      while (toks.length) {
        const lines = wrap(toks, w, measure, 1, o.bold), total = lines[lines.length - 1];
        const weight = total === 1 ? 1 / 3 : 1; // single lines of dialogue or verse are grouped
        const room = Math.floor((height - used + .01) / line);
        if (used && (count + weight > o.perPage + .01 || (total > room && !(held && room >= 2)))) {
          start(el); held = null; continue;
        }
        if (total <= room || whole) { used += total * line + GAP * px; count += weight; if (total > 1) held = null; break; } // a one-line subtitle still leaves the page open
        const n = cutAt(toks, lines, Math.max(1, room));
        if (n >= toks.length) { used = height; break; }
        el = split(el, toks[n - 1]); held = null; start(el); toks = tokens(el, o);
      }
    });
    const decl = src.match(/^\ufeff?\s*(<\?xml[^>]*\?>)/);
    const html = (decl ? decl[1] + '\n' : '') + new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '');
    return { html, pages, words, ok: true };
  }
  return { THEMES, css, filter, paginate, ruler };
})();
