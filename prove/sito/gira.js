// La mappa si gira con due dita, per metterla nel verso in cui si cammina; la bussola in alto a destra segna il nord
// e, toccata, la rimette dritta. I segni restano dritti e si toccano come prima.
//   node gira.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const STRATI = ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {} });
  await ctx.route(/basemaps\.cartocdn\.com/, (r) => r.abort());
  await ctx.route(/tiles\.openfreemap\.org/, (r) => {
    if (/\/planet$/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: STRATI.map((id) => ({ id, fields: {} })) }) });
    return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
  });
  const p = await ctx.newPage(); const err = [];
  p.on('pageerror', (e) => err.push(String(e).slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 160)); });
  await p.goto(BASE + '?mappa=prova&gesti=prova'); await p.waitForTimeout(900);
  await p.click('#m-livelli'); await p.waitForTimeout(400); await p.click('#mondi [data-mondo="roma"]'); await p.waitForTimeout(600);
  await p.locator('#livelli [data-livello="Trastevere"]').first().click(); await p.waitForTimeout(1800);
  const cdp = await ctx.newCDPSession(p);
  // gradi dell'ago (0 = nord in alto) e dove stanno i segni
  const leggi = () => p.evaluate(() => {
    const ago = document.querySelector('.viva-bussola .ago'), m = /rotate\((-?[\d.]+)deg\)/.exec(ago ? ago.style.transform : '');
    const r = document.querySelector('#mappa').getBoundingClientRect(), q = document.querySelector('.viva-bussola') && document.querySelector('.viva-bussola a').getBoundingClientRect();
    return { c: !!ago, gradi: m ? +m[1] : null, girata: !!document.querySelector('.viva-bussola.girata'), lato: q ? Math.round(Math.min(q.width, q.height)) : 0, cx: r.left + r.width / 2, cy: r.top + r.height / 2,
      segni: [...document.querySelectorAll('.mappa-viva .segno-vivo')].map((d) => { const s = d.getBoundingClientRect(); return { x: Math.round(s.left + s.width / 2), y: Math.round(s.top + s.height / 2), nome: d.title, gruppo: d.classList.contains('segno-gruppo'), dritto: !/rotate\((?!0)/.test(d.style.transform || '') }; }) };
  });
  // due dita che ruotano attorno al centro della mappa
  const gira = async (cx, cy, gradi, raggio = 90) => {
    const punti = (a) => [0, Math.PI].map((f, id) => ({ x: Math.round(cx + raggio * Math.cos(a + f)), y: Math.round(cy + raggio * Math.sin(a + f)), id }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: punti(0) });
    const passi = 24; for (let i = 1; i <= passi; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: punti((gradi * Math.PI / 180) * i / passi) }); await p.waitForTimeout(25); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(900);
  };
  let s = await leggi();
  dico('c’è la bussola (' + s.lato + ' punti di lato), con il nord in alto', s.c && s.gradi === 0 && !s.girata && s.lato >= 44, s);
  const prima = s.segni;
  await gira(s.cx, s.cy, 60);
  s = await leggi();
  dico('due dita che ruotano: la mappa gira (ago a ' + Math.round(s.gradi) + '°) e la bussola si accende', s.gradi !== null && Math.abs(s.gradi) > 25 && s.girata, { gradi: s.gradi, girata: s.girata });
  const mossi = s.segni.filter((a) => { const z = prima.find((q) => q.nome === a.nome && !a.gruppo); return z && (Math.abs(z.x - a.x) > 12 || Math.abs(z.y - a.y) > 12); }).length;
  dico('i segni si spostano con la mappa (' + mossi + ') e restano dritti', mossi > 0 && s.segni.every((x) => x.dritto), { mossi });
  await p.screenshot({ path: out + '/gira-1-girata.png' });
  const m = await p.evaluate(() => document.querySelector('#mappa').getBoundingClientRect().toJSON());
  const uno = s.segni.find((x) => !x.gruppo && x.x > m.left + 60 && x.x < m.right - 70 && x.y > m.top + 90 && x.y < m.bottom - 120);
  if (uno) { await p.touchscreen.tap(uno.x, uno.y); await p.waitForTimeout(900); }
  const scheda = await p.evaluate(() => { const f = document.querySelector('.fumetto-scheda h4, .fumetto-scheda h3'); return f ? f.textContent.trim() : ''; });
  dico('con la mappa girata un posto si tocca e si apre la sua scheda: «' + scheda + '»', !!uno && scheda === uno.nome, { uno, scheda });
  await p.evaluate(() => { const x = document.querySelector('.fumetto-scheda .maplibregl-popup-close-button'); if (x) x.click(); }); await p.waitForTimeout(300);
  await p.click('.viva-bussola a'); await p.waitForTimeout(900);
  s = await leggi();
  dico('toccando la bussola il nord torna in alto', s.gradi === 0 && !s.girata, { gradi: s.gradi });
  await gira(s.cx, s.cy, -170, 100);
  s = await leggi();
  dico('si gira anche dall’altra parte e quasi a testa in giù (' + Math.round(s.gradi) + '°): in tutti i sensi', Math.abs(s.gradi) > 110, { gradi: s.gradi });
  dico('nessun errore', err.length === 0, err);
  await ctx.close(); await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
