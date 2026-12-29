// "Find my size" and "Compare colours": short tests a reader does on their own screen.
// The size test follows the idea behind clinical reading charts: timed sentences at shrinking
// sizes. Speed stays level until print gets too small, so the best size sits just above the drop.
const ReaderCheck = (() => {
  const LADDER = [1200, 1000, 800, 640, 500, 400, 320, 250, 200, 160, 125, 100, 80, 60];
  const LONG = ['My sister left her blue coat on the chair near the back door', 'We walked to the lake and sat on the old bench in the sun', 'The baker sold all of his warm bread before nine that day',
    'Two small dogs ran across the road to meet the boy at home', 'She put the letter in a box and hid it under the bed', 'Our train was late so we drank tea and talked for an hour',
    'The girl next door plays the piano each night after dinner', 'He found an old map inside a book he bought at the market', 'They planted red and white roses all along the garden wall',
    'I can hear the rain on the roof when the house is quiet', 'The farmer gave us six fresh eggs and a jar of dark honey', 'Dad fixed the kitchen clock but it still runs a bit slow',
    'We saw a gray bird build its nest in the tall apple tree', 'Please bring the big green bowl from the shelf by the sink', 'The children made a boat from paper and set it on the pond'];
  const SHORT = ['The cat sat in the sun', 'We had soup for lunch', 'He lost his red hat', 'She fed the old horse', 'I like tea with milk', 'The bus was late'];

  /* results: [{size, wpm}] for sentences that were read, any order */
  function analyse(results, failed = null) {
    const r = [...results].sort((a, b) => a.size - b.size);
    if (!r.length) return { size: null };
    const top = r.map(x => x.wpm).sort((a, b) => b - a).slice(0, 3), full = top[Math.floor((top.length - 1) / 2)];
    const mean = a => a.reduce((s, x) => s + x.wpm, 0) / a.length;
    const at = r.findIndex((x, i) => x.wpm >= full * .8 && mean(r.slice(i)) >= full * .8), critical = r[Math.max(0, at)].size;
    const smallest = r[0].size, largest = r[r.length - 1].size;
    // Large enough for full speed, and at least twice the smallest size that could be read.
    return { size: Math.max(critical, failed ? smallest * 2 : critical), critical, smallest, largest, full: Math.round(full), short: r.length > 1 && (critical === largest || r[r.length - 1].wpm > full * 1.2) }; // still speeding up at the top
  }

  const box = document.getElementById('check'), make = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text ?? '' }, props);
  let done = null, wake = null, t = (s, ...a) => s.replace(/\{(\d)\}/g, (_, n) => a[n]), keepWindow = false; // t: translator
  const full = on => { if (keepWindow) return; if (on) document.documentElement.requestFullscreen?.().catch(() => { }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); };
  function open(look) {
    if (look.t) t = look.t; keepWindow = !!look.keepWindow;
    box.style.setProperty('--tbg', look.theme.bg); box.style.setProperty('--tink', look.theme.ink);
    if (!box.open) box.showModal();
    full(true); // more room for large sizes
  }
  function close() { wake = null; if (box.open) box.close(); full(false); }
  box.addEventListener('close', () => { wake = null; full(false); done?.(); });
  box.addEventListener('keydown', e => { if (e.key === ' ' && wake && !e.repeat) { e.preventDefault(); wake(); } });
  function screen(body, buttons) {
    const bar = make('div', '', { className: 'keys' });
    for (const [text, fn, main] of buttons) bar.append(make('button', text, { type: 'button', onclick: fn, className: main ? 'main' : '' }));
    box.replaceChildren(body, bar); (bar.querySelector('.main') || bar.firstChild).focus();
  }

  /* look: {theme, font, leading, bold, spacing, wordgap}; use(size) applies the answer */
  function findSize(look, { sizes, use, colours }) {
    open(look); done = null;
    const intro = make('div', '', { className: 'say' });
    intro.append(make('h2', t('Find my size')), make('p', t('Sit where you normally read. Wear your reading glasses if you use them.')), make('p', t('Read each sentence aloud at your normal pace, then press Done or the space bar.')), make('p', t('The words get smaller until they are too hard to read. It takes about two minutes. This is not an eye exam.')));
    screen(intro, [[t('Start'), start, true], [t('Close'), close]]);

    function start() {
      const long = [...(look.sentences?.long || LONG)].sort(() => Math.random() - .5), short = [...(look.sentences?.short || SHORT)].sort(() => Math.random() - .5), results = [];
      let n = 0, practice = true;
      const line = make('p', '', { className: 'line' }), pane = make('div', '', { className: 'pane' }); pane.append(line);
      Object.assign(line.style, { fontFamily: look.font, lineHeight: look.leading, fontWeight: look.bold ? 700 : 400, letterSpacing: look.spacing + 'em', wordSpacing: look.wordgap + 'em' });
      const fits = (text, size) => { line.style.fontSize = size * .16 + 'px'; line.textContent = text; return pane.scrollHeight <= pane.clientHeight + 1 && pane.scrollWidth <= pane.clientWidth + 1; };
      function next() {
        screen(pane, [[t('Done'), finish, true], [t('I can’t read this'), () => result(true)]]);
        let text = null;
        while (n < LADDER.length && !text) {
          if (long.length && fits(long[long.length - 1], LADDER[n])) text = long.pop();
          else if (short.length && fits(short[short.length - 1], LADDER[n])) text = short.pop();
          else n++;
        }
        if (!text) return result(false);
        const size = LADDER[n], from = performance.now(); wake = finish; next.now = { text, size, from };
      }
      function finish() {
        const { text, size, from } = next.now, secs = Math.max(.3, (performance.now() - from) / 1000); wake = null;
        const answer = missed => () => { // standard words of six characters, less any missed
          if (practice) practice = false; else { results.push({ size, wpm: Math.max(1, (text.length + 1) / 6 - missed) / secs * 60 }); n++; }
          next();
        };
        screen(make('p', t('Did you read it all?'), { className: 'say ask' }), [[t('Yes'), answer(0), true], [t('Missed 1 or 2 words'), answer(2)], [t('Missed more'), () => result(true)]]);
      }
      function result(failed) {
        wake = null;
        const a = analyse(results, failed), body = make('div', '', { className: 'say' });
        if (!a.size) {
          body.append(make('h2', t('Larger text may not be enough')), make('p', t('Try sitting closer to the screen and test again. Read aloud can also help, and a low vision specialist can suggest stronger aids.')));
          return screen(body, [[t('Test again'), start, true], [t('Close'), close]]);
        }
        const pick = sizes.find(s => s >= a.size * .98) || sizes[sizes.length - 1];
        body.append(make('h2', t('Suggested size: {0}%', pick)));
        body.append(make('p', a.short ? t('Reading was fastest at the largest size this screen could show. A larger size, a larger screen or sitting closer may be better still.') : t('Reading stayed near full speed down to {0}%, on this screen at this distance.', a.critical)));
        const chart = make('div', '', { className: 'speeds' }), max = Math.max(...results.map(r => r.wpm));
        for (const r of results) { const row = make('div'), bar = make('i'); bar.style.width = Math.max(2, r.wpm / max * 100) + '%'; const hold = make('span'); hold.append(bar); row.append(make('b', r.size + '%'), hold, make('b', t('{0} words a minute', Math.round(r.wpm)))); chart.append(row); }
        body.append(chart, make('p', t('If reading has become harder recently, see an eye doctor. Sudden changes need care right away.')));
        screen(body, [[t('Use {0}%', pick), () => { use(pick); close(); }, true], [t('Use it and compare colours'), () => { use(pick); colours(); }], [t('Test again'), start], [t('Close'), close]]);
      }
      next();
    }
  }

  function compareColours(look, themes, size, use) { // four large samples at a time, then the winners against each other
    open(look); wake = null; done = null;
    const all = Object.entries(themes), rounds = [], won = []; for (let i = 0; i < all.length; i += 4) rounds.push(all.slice(i, i + 4));
    const finish = e => { if (e[1] !== look.theme) use(e[0]); close(); };
    function show(list, title, pick, none) {
      const wrap = make('div', '', { className: 'pick' }), grid = make('div', '', { className: 'four' });
      for (const e of list) {
        const th = e[1], b = make('button', '', { type: 'button', onclick: () => pick(e) }), s = make('span', look.sentences?.sample || 'She put the letter in a box'), l = make('small', t(th.name));
        b.style.background = th.bg; b.style.color = th.ink;
        Object.assign(s.style, { fontFamily: look.font, fontSize: `min(${size * .16}px, 5.5vw, 11vh)`, fontWeight: look.bold ? 700 : 400, letterSpacing: look.spacing + 'em' });
        b.append(s, l); grid.append(b);
      }
      wrap.append(make('h2', title), grid); screen(wrap, [...none ? [[t('None of these'), none]] : [], [t('Keep the current colours'), close]]);
    }
    function round(n) {
      if (n < rounds.length) return show(rounds[n], `${t('Which is easiest to read?')} ${t('Colours {0} of {1}', n + 1, rounds.length)}`, e => { won.push(e); round(n + 1); }, () => round(n + 1));
      const now = all.find(e => e[1] === look.theme); if (now && won.length && !won.includes(now)) won.unshift(now); // the present colours always get a say
      if (!won.length) return close();
      won.length === 1 ? finish(won[0]) : show(won, t('Your favourites. Which is easiest to read?'), finish);
    }
    round(0);
  }
  return { findSize, compareColours, analyse, LADDER };
})();
