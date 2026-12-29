// Shared by all versions: keeping the screen awake, and looking at a picture up close.
const KeepAwake = (() => {
  const LIMIT = 20 * 60 * 1000; // someone who falls asleep shouldn't find a flat battery
  let on = false, held = false, lock = null, timer = 0, own = null; // own: the Windows program's way of doing it
  async function hold() {
    if (held || document.hidden) return; held = true;
    if (own) return void own(true);
    try { const l = await navigator.wakeLock.request('screen'); if (!held) return void l.release(); lock = l; l.addEventListener('release', () => { if (lock === l) { lock = null; held = false; } }); } catch { held = false; } // not offered here, or refused to save power
  }
  function drop() { if (!held) return; held = false; if (own) return void own(false); const l = lock; lock = null; l?.release().catch(() => { }); }
  function touch() { if (!on) return; clearTimeout(timer); timer = setTimeout(drop, LIMIT); hold(); }
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, touch, true);
  document.addEventListener('visibilitychange', () => document.hidden ? drop() : touch());
  return { start(way) { own = way || null; on = true; touch(); }, stop() { on = false; clearTimeout(timer); drop(); }, get held() { return held; } };
})();

const PictureView = (() => {
  const STEPS = [1, 1.5, 2, 3, 4, 6, 8]; let box, area, img, less, more, close, zoom = 0;
  const srcOf = e => ['src', 'href', 'xlink:href'].map(a => e.getAttribute(a)).find(v => /^blob:|^data:image/.test(v || ''));
  const big = e => { const r = e.getBoundingClientRect(); return r.width >= 60 && r.height >= 60; };
  function build() {
    const css = document.createElement('style'); css.textContent = `#picture{margin:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);border:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none}
#picture[open]{display:grid;grid-template-rows:minmax(0,1fr) auto}#picture .area{overflow:auto;display:grid;cursor:grab;touch-action:pan-x pan-y pinch-zoom}#picture img{margin:auto;max-width:none;max-height:none;display:block;background:#fff;-webkit-user-drag:none}
#picture .keys{display:flex;gap:12px;justify-content:center;padding:12px;border-top:3px solid}#picture button{min-width:72px;min-height:56px;font-size:24px;font-weight:700;padding:4px 18px;border-radius:12px;border:3px solid;color:inherit;background:transparent;cursor:pointer}#picture button:disabled{opacity:.35}`;
    document.head.append(css);
    const make = (t, p = {}) => Object.assign(document.createElement(t), p), keys = make('div', { className: 'keys' });
    box = make('dialog', { id: 'picture' }); area = make('div', { className: 'area', tabIndex: 0 }); img = make('img'); less = make('button', { type: 'button', textContent: '−' }); more = make('button', { type: 'button', textContent: '+' }); close = make('button', { type: 'button' });
    area.append(img); keys.append(less, more, close); box.append(area, keys); document.body.append(box);
    less.onclick = () => set(zoom - 1); more.onclick = () => set(zoom + 1); close.onclick = () => box.close(); img.onload = () => set(zoom); addEventListener('resize', () => box.open && set(zoom));
    box.addEventListener('keydown', e => { if (/^[+=]$/.test(e.key)) set(zoom + 1); else if (e.key === '-') set(zoom - 1); else return; e.preventDefault(); });
    let from = null; // the mouse drags the picture; fingers scroll it by themselves
    area.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { from = [e.clientX + area.scrollLeft, e.clientY + area.scrollTop]; area.setPointerCapture(e.pointerId); e.preventDefault(); area.focus(); } });
    area.addEventListener('pointermove', e => { if (from) area.scrollTo(from[0] - e.clientX, from[1] - e.clientY); }); for (const e of ['pointerup', 'pointercancel']) area.addEventListener(e, () => { from = null; });
  }
  function set(n) { // keeps the middle of the view in the middle
    zoom = Math.max(0, Math.min(STEPS.length - 1, n)); const W = area.clientWidth, H = area.clientHeight, w = img.naturalWidth || W, h = img.naturalHeight || H;
    const x = (area.scrollLeft + W / 2) / Math.max(W, area.scrollWidth), y = (area.scrollTop + H / 2) / Math.max(H, area.scrollHeight), k = Math.min(W / w, H / h) * STEPS[zoom];
    img.style.width = Math.floor(w * k) + 'px'; img.style.height = Math.floor(h * k) + 'px';
    area.scrollTo(x * area.scrollWidth - W / 2, y * area.scrollHeight - H / 2); less.disabled = !zoom; more.disabled = zoom === STEPS.length - 1;
  }
  return {
    // the picture that was tapped, or null when it is only a small ornament
    from(target) { const e = target.closest?.('img, image'), src = e && srcOf(e); return src && big(e) ? { src, alt: e.getAttribute('alt') || '' } : null; },
    mark(root, label) { for (const e of root.querySelectorAll('img, image')) if (srcOf(e) && big(e)) { e.setAttribute('tabindex', '0'); e.setAttribute('role', 'button'); e.setAttribute('aria-label', [label, e.getAttribute('alt')].filter(Boolean).join(': ')); e.style.cursor = 'zoom-in'; } },
    open(p, theme, t = s => s) { if (!box) build(); zoom = 0; less.ariaLabel = t('Smaller picture'); more.ariaLabel = t('Larger picture'); close.textContent = t('Close'); box.ariaLabel = p.alt || t('Picture'); box.style.background = theme.bg; box.style.color = theme.ink; img.alt = p.alt; img.src = p.src; if (!box.open) box.showModal(); set(0); more.focus(); }
  };
})();
