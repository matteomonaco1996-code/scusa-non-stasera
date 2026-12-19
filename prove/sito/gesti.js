// Mappa con i gesti suoi (dal 19 dicembre 2026 in prova: config.js → mappaGesti: "prova", solo con ?gesti=prova) e
// gettone sulla mappa. Con la mappa al centro a muoversi e ingrandirsi è la mappa vera (MapLibre) e non più Leaflet:
// trascinare, due dita, + e −, segni e schede sono suoi. Se la mappa vera non arriva si torna a Leaflet con il disegno
// di Roma. Il gettone, con la mappa al centro, porta la mappa sul posto pescato con la scheda aperta.
// La prova non esce mai verso OpenFreeMap: «finto» = risponde con tasselli vuoti (sfondo senza vie), «giu» = non risponde.
//   node gesti.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const TRASTEVERE = { latitude: 41.8893, longitude: 12.4707 };
const STRATI = ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'];
(async () => {
  const b = await chromium.launch();
  const apri = async ({ url = BASE + '?mappa=prova&gesti=prova', dispositivo = devices['iPhone 13'], ofm = 'finto', vero = false } = {}) => {
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = vero;   // vero: config.js così com'è
    const ctx = await b.newContext({ ...dispositivo, reducedMotion: 'reduce', geolocation: TRASTEVERE, permissions: ['geolocation'] });
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = false;
    await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {} });
    const chieste = { ofm: 0, roma: 0, maplibre: 0, carto: 0 };
    await ctx.route(/basemaps\.cartocdn\.com/, (r) => { chieste.carto++; return r.abort(); });
    await ctx.route(/tiles\.openfreemap\.org/, (r) => {
      chieste.ofm++; const u = r.request().url();
      if (ofm === 'giu') return r.abort();
      if (/\/planet$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: STRATI.map((id) => ({ id, fields: {} })) }) });
      return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });   // tasselli e caratteri vuoti
    });
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 160)); });
    p.on('request', (r) => { if (/mappa\/roma\.js/.test(r.url())) chieste.roma++; if (/maplibre-gl-csp\.js/.test(r.url())) chieste.maplibre++; });
    await p.goto(url); await p.waitForTimeout(900);
    return { ctx, p, err, chieste };
  };
  const zona = async (p, mondo, livello) => {
    await p.click('#m-livelli'); await p.waitForTimeout(400);
    await p.click(`#mondi [data-mondo="${mondo}"]`); await p.waitForTimeout(600);
    if (livello) { await p.locator(`#livelli [data-livello="${livello}"]`).first().click(); await p.waitForTimeout(1500); }
  };
  // I segni della mappa viva: posizione sullo schermo e nome; quelli dentro la mappa, lontani dai bordi (legenda, + e −)
  const segni = (p) => p.evaluate(() => {
    const m = document.querySelector('#mappa').getBoundingClientRect();
    const tutti = [...document.querySelectorAll('.mappa-viva .segno-vivo')].filter((d) => !d.classList.contains('segno-io')).map((d) => {
      const q = d.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, nome: d.title, gruppo: d.classList.contains('segno-gruppo'), n: d.classList.contains('segno-gruppo') ? Number(d.textContent) : 1 };
    });
    const dentro = tutti.filter((s) => s.x > m.left + 70 && s.x < m.right - 70 && s.y > m.top + 70 && s.y < m.bottom - 90);
    let sovrapposti = 0; for (let i = 0; i < dentro.length; i++) for (let j = i + 1; j < dentro.length; j++) if (Math.abs(dentro[i].x - dentro[j].x) < 14 && Math.abs(dentro[i].y - dentro[j].y) < 14) sovrapposti++;
    const visibili = tutti.filter((s) => s.x > m.left && s.x < m.right && s.y > m.top && s.y < m.bottom);
    return { tutti, dentro, visibili, sovrapposti, posti: tutti.reduce((t, s) => t + s.n, 0), gruppi: tutti.filter((s) => s.gruppo).length, mappa: { su: m.top, giu: m.bottom, sx: m.left, dx: m.right, cx: m.left + m.width / 2, cy: m.top + m.height / 2 } };
  });
  // Di quanto si sono allontanati tra loro i posti singoli rimasti sullo schermo (mediana dei rapporti tra le distanze)
  const allarga = (a, c) => {
    const dopo = new Map(c.tutti.filter((s) => !s.gruppo).map((s) => [s.nome, s])), r = [];
    const pr = a.visibili.filter((s) => !s.gruppo && dopo.has(s.nome));
    for (let i = 0; i < pr.length; i++) for (let j = i + 1; j < pr.length; j++) {
      const d0 = Math.hypot(pr[i].x - pr[j].x, pr[i].y - pr[j].y), A = dopo.get(pr[i].nome), B = dopo.get(pr[j].nome), d1 = Math.hypot(A.x - B.x, A.y - B.y);
      if (d0 > 20) r.push(d1 / d0);
    }
    r.sort((x, y) => x - y); return r.length ? Math.round(r[Math.floor(r.length / 2)] * 100) / 100 : 0;
  };
  const scheda = (p, dove = '.maplibregl-popup') => p.evaluate((dove) => {
    const f = document.querySelector(dove); if (!f) return null;
    const r = f.querySelector('.maplibregl-popup-content, .leaflet-popup-content-wrapper').getBoundingClientRect(), m = document.querySelector('#mappa').getBoundingClientRect(), h = f.querySelector('.card h4');
    return { nome: h ? h.textContent.trim() : '', sfoglia: (f.querySelector('.sfoglia span') || {}).textContent || '', dentro: r.top >= m.top - 1 && r.bottom <= m.bottom + 1 && r.left >= m.left - 1 && r.right <= m.right + 1, r: [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right)], m: [Math.round(m.top), Math.round(m.bottom)] };
  }, dove);
  const tocca = async (p, s) => { await p.touchscreen.tap(s.x, s.y); await p.waitForTimeout(500); };

  // 1) Telefono, ?gesti=prova: la mappa vera fa tutto da sé
  let { ctx, p, err, chieste } = await apri();
  await zona(p, 'roma', 'Trastevere');
  let st = await p.evaluate(() => ({ viva: document.querySelector('#mappa').classList.contains('viva'), tela: !!document.querySelector('#mappa .mappa-viva canvas.maplibregl-canvas'), riserva: document.querySelector('#mappa').classList.contains('riserva'),
    leaflet: document.querySelectorAll('#mappa .leaflet-marker-pane .pin').length, vista: document.querySelector('.main').dataset.view }));
  let a = await segni(p);
  dico('si arriva sulla mappa vera che si muove da sé (MapLibre), con i posti come segni suoi (' + a.posti + ' posti, ' + a.gruppi + ' gruppi); Leaflet non disegna niente, disegno di Roma mai chiesto',
    st.viva && st.tela && !st.riserva && st.vista === 'mappa' && st.leaflet === 0 && a.posti > 10 && a.gruppi > 0 && chieste.maplibre === 1 && chieste.roma === 0 && chieste.carto === 0, { st, posti: a.posti, gruppi: a.gruppi, chieste });
  dico('nessun quadratino ne copre un altro (' + a.dentro.length + ' segni sullo schermo)', a.dentro.length > 3 && a.sovrapposti === 0, a.sovrapposti);
  const ctrl = await p.evaluate(() => {
    const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: r.left + r.width / 2, y: r.top + r.height / 2, si: e.offsetParent !== null }; };
    const leg = q('#mappa .legenda summary'), sopra = leg && document.elementFromPoint(leg.x, leg.y);
    return { piu: q('.mappa-viva .viva-piu'), meno: q('.mappa-viva .viva-meno'), legenda: leg && leg.si && !!sopra.closest('.legenda'), zoomLeaflet: q('#mappa .leaflet-control-zoom-in').si, attrib: (document.querySelector('.mappa-viva .maplibregl-ctrl-attrib') || {}).textContent || '' };
  });
  dico('+ e − della mappa vera grandi (' + (ctrl.piu && ctrl.piu.w) + ' px), legenda COLORI sopra la mappa, quelli di Leaflet nascosti, crediti OpenStreetMap', ctrl.piu && ctrl.piu.w >= 44 && ctrl.piu.h >= 44 && ctrl.meno.h >= 44 && ctrl.legenda && !ctrl.zoomLeaflet && /OpenStreetMap/.test(ctrl.attrib), ctrl);
  // Due dita: la mappa si allarga di quanto allarghi le dita, senza scatti
  const cdp = await ctx.newCDPSession(p);
  a = await segni(p);
  await cdp.send('Input.synthesizePinchGesture', { x: a.mappa.cx, y: a.mappa.cy, scaleFactor: 1.3, relativeSpeed: 300, gestureSourceType: 'touch' }); await p.waitForTimeout(1200);
  let c = await segni(p);
  const k = allarga(a, c);
  dico('due dita (×1,3, poi la spinta del gesto): i posti si allontanano tra loro di ×' + k + ', non di un passo intero (×2)', k > 1.15 && k < 1.85, { k });
  // Un dito: la mappa segue il dito
  a = await segni(p);
  const s0 = a.dentro.find((s) => !s.gruppo) || a.dentro[0];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.mappa.cx, y: a.mappa.cy }] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.mappa.cx + 8 * i, y: a.mappa.cy + 5 * i }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(800);
  c = await segni(p);
  const s1 = c.tutti.find((s) => s.nome === s0.nome);
  dico('un dito: la mappa segue il dito (spostati ' + (s1 ? Math.round(s1.x - s0.x) + '×' + Math.round(s1.y - s0.y) : '?') + ' px per 80×50)', s1 && Math.abs(s1.x - s0.x - 80) < 25 && Math.abs(s1.y - s0.y - 50) < 25, { s0, s1 });
  // + e −: un passo intero
  a = await segni(p);
  await p.tap('.mappa-viva .viva-piu'); await p.waitForTimeout(900);
  c = await segni(p);
  const kp = allarga(a, c);
  dico('il pulsante + fa un passo intero (×' + kp + ')', kp > 1.8 && kp < 2.2, { kp, prima: a.visibili.length, dopo: c.visibili.length });
  // Tocco su un posto: la sua scheda, dentro la mappa
  c = await segni(p);
  const uno = c.dentro.find((s) => !s.gruppo);
  if (uno) await tocca(p, uno);
  let f = await scheda(p);
  dico('toccando un posto si apre la sua scheda (' + (f && f.nome) + '), tutta dentro la mappa', uno && f && f.nome.includes(uno.nome) && f.dentro, { uno, f });
  if (out) await p.screenshot({ path: out + '/gesti-1-scheda.png' });
  // Tocco sulla mappa fuori dalla scheda (in un punto dove c'è solo la mappa, senza segni): si chiude
  const vuoto = await p.evaluate(() => { const m = document.querySelector('#mappa').getBoundingClientRect();
    for (let y = m.bottom - 100; y > m.top + 60; y -= 23) for (let x = m.right - 30; x > m.left + 60; x -= 23) { const e = document.elementFromPoint(x, y); if (e && e.classList.contains('maplibregl-canvas')) return { x, y }; }
    return null; });
  if (vuoto) { await p.touchscreen.tap(vuoto.x, vuoto.y); await p.waitForTimeout(500); }
  dico('un tocco sulla mappa fuori dalla scheda la chiude', !(await scheda(p)));
  // Tocco su un gruppo: ci si avvicina (o, se sono nello stesso punto, una scheda alla volta)
  await p.tap('.mappa-viva .viva-meno'); await p.waitForTimeout(700); await p.tap('.mappa-viva .viva-meno'); await p.waitForTimeout(700);
  a = await segni(p);
  const gr = a.dentro.filter((s) => s.gruppo).sort((x, y) => y.n - x.n)[0];
  if (gr) await tocca(p, gr);
  await p.waitForTimeout(600);
  c = await segni(p); f = await scheda(p);
  dico('toccando un gruppo (' + (gr && gr.n) + ' posti) la mappa si avvicina e i posti si separano', gr && (c.gruppi < a.gruppi || c.tutti.length > a.tutti.length || (f && /di/.test(f.sfoglia))), { gr, prima: [a.gruppi, a.tutti.length], dopo: [c.gruppi, c.tutti.length], f });
  dico('mappa viva sul telefono: nessun errore', err.length === 0, err);
  await ctx.close();

  // 2) Gettone con la mappa viva: chiusa la finestra, la mappa è sul posto pescato con la scheda aperta
  ({ ctx, p, err, chieste } = await apri());
  await zona(p, 'roma', 'Trastevere');
  await p.click('#gettone'); await p.waitForTimeout(800);
  let nome = await p.evaluate(() => document.querySelector('#rullo').textContent.trim());
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(600);
  f = await scheda(p);
  dico('gettone (mappa viva): chiusa la finestra si vede la scheda di «' + nome + '» sulla mappa, tutta dentro', !!nome && f && f.nome.includes(nome) && f.dentro, { nome, f });
  if (out) await p.screenshot({ path: out + '/gesti-2-gettone.png' });
  // Altro gettone: la mappa va sul nuovo posto
  await p.click('#gettone'); await p.waitForTimeout(500);
  if (await p.locator('#get-corpo [data-get="ancora"]:not([disabled])').count()) { await p.click('#get-corpo [data-get="ancora"]'); await p.waitForTimeout(500); }
  const nome2 = await p.evaluate(() => document.querySelector('#rullo').textContent.trim());
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(600);
  f = await scheda(p);
  dico('anche il gettone successivo («' + nome2 + '») si vede sulla mappa', f && f.nome.includes(nome2), { nome2, f });
  // «Vicino a me»: c'è il segno di dove sei
  await p.click('#m-start').catch(() => {}); await p.waitForTimeout(1500);
  const io = await p.evaluate(() => !!document.querySelector('.mappa-viva .segno-io .pin.io'));
  dico('«vicino a me» con la mappa viva: c’è il segno di dove sei', io);
  dico('gettone e posizione con la mappa viva: nessun errore', err.length === 0, err);
  await ctx.close();

  // 3) Gettone con la mappa di prima (senza ?gesti=prova): lo stesso, nella scheda di Leaflet
  ({ ctx, p, err, chieste } = await apri({ url: BASE + '?mappa=prova', ofm: 'giu' }));
  await zona(p, 'roma', 'Trastevere');
  await p.click('#gettone'); await p.waitForTimeout(800);
  nome = await p.evaluate(() => document.querySelector('#rullo').textContent.trim());
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(600);
  f = await scheda(p, '.leaflet-popup');
  st = await p.evaluate(() => !!document.querySelector('.mappa-viva'));
  dico('gettone (mappa di prima, senza ?gesti=prova): chiusa la finestra si vede la scheda di «' + nome + '» sulla mappa', !!nome && f && f.nome.includes(nome) && !st, { nome, f, st });
  // Sul telefono, chi ha scelto LISTA resta sulla lista
  await p.click('.seg button[data-view="lista"]'); await p.waitForTimeout(400);
  await p.click('#gettone'); await p.waitForTimeout(800);
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(500);
  dico('sul telefono, con LISTA scelta, il gettone non cambia vista', await p.evaluate(() => document.querySelector('.main').dataset.view) === 'lista');
  dico('gettone con la mappa di prima: nessun errore', err.length === 0, err);
  await ctx.close();

  // 4) OpenFreeMap giù con ?gesti=prova: si torna a Leaflet con il disegno di Roma, con i posti e le schede
  ({ ctx, p, err, chieste } = await apri({ ofm: 'giu' }));
  await zona(p, 'roma', 'Trastevere'); await p.waitForTimeout(800);
  st = await p.evaluate(() => ({ viva: !!document.querySelector('.mappa-viva'), cls: document.querySelector('#mappa').className, pins: document.querySelectorAll('#mappa .leaflet-marker-pane .pin').length, zoom: !!document.querySelector('#mappa .leaflet-control-zoom-in').offsetParent }));
  dico('OpenFreeMap giù: niente mappa viva, si torna a Leaflet con il disegno di Roma, i posti (' + st.pins + ') e + e −', !st.viva && !/\bviva\b/.test(st.cls) && /riserva/.test(st.cls) && st.pins > 10 && st.zoom && chieste.roma === 1, { st, chieste });
  const pin = await p.evaluate(() => { const m = document.querySelector('#mappa').getBoundingClientRect(); const e = [...document.querySelectorAll('#mappa .leaflet-marker-pane .pin-area')].map((d) => d.getBoundingClientRect()).find((q) => q.top > m.top + 70 && q.bottom < m.bottom - 90 && q.left > m.left + 70 && q.right < m.right - 70 && q.width < 20); return e && { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
  if (pin) await tocca(p, pin);
  f = await scheda(p, '.leaflet-popup');
  dico('…e toccando un posto si apre la sua scheda', !!(f && f.nome), f);
  await ctx.close();

  // 5) Computer: mappa viva, i posti, la scheda con un clic
  ({ ctx, p, err, chieste } = await apri({ dispositivo: { viewport: { width: 1366, height: 820 } } }));
  await zona(p, 'roma', 'Monti');
  a = await segni(p);
  const u2 = a.dentro.find((s) => !s.gruppo);
  if (u2) { await p.mouse.click(u2.x, u2.y); await p.waitForTimeout(500); }
  f = await scheda(p);
  dico('computer: mappa viva con i posti (' + a.posti + '), un clic apre la scheda', a.posti > 3 && u2 && f && f.nome.includes(u2.nome), { posti: a.posti, u2, f });
  if (out) await p.screenshot({ path: out + '/gesti-5-computer.png' });
  dico('computer: nessun errore', err.length === 0, err);
  await ctx.close();

  // 6) La configurazione vera, indirizzo normale, senza accesso: mappa viva anche per l'ospite, con i suoi 3 posti e la riga che invita a entrare
  ({ ctx, p, err, chieste } = await apri({ url: BASE, vero: true }));
  await zona(p, 'roma', 'Trastevere');
  a = await segni(p);
  const g6 = await p.evaluate(() => { const g = document.querySelector('#gancio-mappa'); return { viva: document.querySelector('#mappa').classList.contains('viva'), gancio: !!g && g.offsetParent !== null, testo: g ? g.querySelector('p').textContent : '' }; });
  const u6 = a.tutti[0]; if (u6) await tocca(p, u6);
  f = await scheda(p);
  const g6b = await p.evaluate(() => document.querySelector('#gancio-mappa').offsetParent !== null);
  dico('config.js vera, ospite: mappa viva con i 3 posti dell’elenco, la riga «' + g6.testo + '», e toccando un posto la scheda (la riga si toglie)', g6.viva && a.posti === 3 && g6.gancio && /^3 posti su \d+: è solo l’antipasto/.test(g6.testo) && f && f.nome.includes(u6.nome) && !g6b, { g6, posti: a.posti, f, g6b });
  dico('ospite con la mappa viva: nessun errore', err.length === 0, err);
  await ctx.close();

  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
