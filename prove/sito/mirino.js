// Il mirino sulla mappa: toccato, la mappa va dove sei. La zona e i filtri scelti restano; se lì attorno non c'è niente
// lo dice; se la posizione è bloccata si apre la finestra che spiega, e «Riprova» torna a centrare.
//   node mirino.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const TRASTEVERE = { latitude: 41.8893, longitude: 12.4707 };
const STRATI = ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'];
global.SNS_DIRETTA_SPENTA = true;   // qui si guarda l'apertura di prima; quella sulla mappa è in diretta.js
(async () => {
  const b = await chromium.launch();
  const apri = async (url, dispositivo = devices['iPhone 13'], vero = false, prima = null) => {
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = vero;   // vero: config.js così com'è
    const ctx = await b.newContext({ ...dispositivo, reducedMotion: 'reduce', geolocation: TRASTEVERE, permissions: ['geolocation'] });
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = false;
    await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.4'); } catch (e) {} });
    await ctx.route(/basemaps\.cartocdn\.com/, (r) => r.abort());
    await ctx.route(/tiles\.openfreemap\.org/, (r) => {
      if (/\/planet$/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: STRATI.map((id) => ({ id, fields: {} })) }) });
      return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
    });
    if (prima) await ctx.addInitScript(prima);
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 160)); });
    await p.goto(url); await p.waitForTimeout(900);
    return { ctx, p, err };
  };
  // dov'è il puntino «Tu» rispetto al centro della mappa, e che cosa copre il pulsante
  const leggi = (p) => p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; };
    const m = r('#mappa'), io = r('.segno-io'), c = r('#centra-mappa');
    const tocca = (a, b) => !!a && !!b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    return { io: !!io, scarto: io ? Math.round(Math.hypot(io.left + io.width / 2 - m.left - m.width / 2, io.top + io.height / 2 - m.top - m.height / 2)) : null,
      c: !!c, lato: c ? Math.round(Math.min(c.width, c.height)) : 0, dentro: !!c && c.right <= innerWidth && c.bottom <= innerHeight && c.top >= m.top,
      copre: ['#moneta-mappa', '.viva-bussola', '.viva-zoom', '#gancio-mappa', '.maplibregl-ctrl-attrib'].filter((s) => tocca(c, r(s))),
      libero: !!c && !!document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2).closest('#centra-mappa'),
      dove: document.querySelector('#titolo-ris').textContent, avviso: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent,
      finestra: document.querySelector('#dlg-posizione').open, occupato: document.querySelector('#centra-mappa').getAttribute('aria-busy') };
  });
  const scegli = async (p, mondo, livello) => {
    await p.click('#m-livelli'); await p.waitForTimeout(1000);
    if (mondo) { await p.click(`#fil-mondo [data-fil-mondo="${mondo}"]`); await p.waitForTimeout(500); }
    if (livello) { await p.click(`#fil-livello [data-fil-livello="${livello}"]`); await p.waitForTimeout(500); }
    await p.click('#filtri-ok'); await p.waitForTimeout(1200);
  };
  const URL_CONTO = BASE + '?mappa=prova&gesti=prova&zona=prova';

  const conto = async ({ ctx, p, err }) => {
    await scegli(p, 'roma', 'Testaccio');
    let s = await leggi(p); const dove = s.dove;
    dico('il mirino c’è (' + s.lato + ' punti), si tocca e non copre niente', s.c && s.lato >= 44 && s.dentro && s.libero && !s.copre.length, s);
    dico('prima del tocco non si sa dove sei', !s.io, s);
    await p.click('#centra-mappa'); await p.waitForTimeout(1500);
    s = await leggi(p);
    dico('toccato: la mappa è centrata su di te (scarto ' + s.scarto + ')', s.io && s.scarto <= 3 && !s.occupato, s);
    dico('la zona scelta resta «' + s.dove + '»', s.dove === dove && /Testaccio/.test(s.dove), { prima: dove, dopo: s.dove });
    await p.screenshot({ path: out + '/mirino-1-conto.png' });
    const r = await p.evaluate(() => { const q = document.querySelector('#mappa').getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
    await p.mouse.move(r.x - 90, r.y + 60); await p.mouse.down(); await p.mouse.move(r.x + 40, r.y - 60, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(700);
    const via = await leggi(p);
    await p.click('#centra-mappa'); await p.waitForTimeout(1300); s = await leggi(p);
    dico('spostata la mappa (scarto ' + via.scarto + '), un altro tocco la riporta su di te (' + s.scarto + ')', via.scarto > 30 && s.scarto <= 3, { via: via.scarto, dopo: s.scarto });
    await ctx.setGeolocation({ latitude: 45.07, longitude: 7.686 }); await p.waitForTimeout(10500);
    await p.click('#centra-mappa'); await p.waitForTimeout(1500); s = await leggi(p);
    dico('da Torino con Testaccio scelto: va su di te e dice «' + s.avviso + '»', s.scarto <= 3 && /più vicino è a \d+/.test(s.avviso) && /Testaccio/.test(s.dove), s);
    dico('nessun errore', err.length === 0, err);
    await ctx.close();
  };
  const ospite = async ({ ctx, p, err }) => {
    await scegli(p, null, 'Trastevere');
    let s = await leggi(p);
    dico('da ospite il mirino c’è e non copre niente', s.c && s.dentro && s.libero && !s.copre.length, s);
    await p.click('#centra-mappa'); await p.waitForTimeout(1500); s = await leggi(p);
    dico('da ospite centra su di te (scarto ' + s.scarto + ')', s.io && s.scarto <= 3, s);
    await p.screenshot({ path: out + '/mirino-2-ospite.png' });
    dico('da ospite nessun errore', err.length === 0, err);
    await ctx.close();
  };
  const bloccata = async ({ ctx, p, err }) => {
    await scegli(p, 'roma', 'Testaccio');
    await p.click('#centra-mappa'); await p.waitForTimeout(900);
    let s = await leggi(p);
    dico('posizione bloccata: si apre la finestra che spiega e il mirino si riposa', s.finestra && !s.occupato && !s.io, s);
    await p.evaluate(() => { window.__si = true; }); await p.click('#pos-corpo [data-pos="attiva"]'); await p.waitForTimeout(1300);
    s = await leggi(p);
    dico('riaccesa, «Riprova» centra su di te e la zona resta', !s.finestra && s.scarto !== null && s.scarto <= 3 && /Testaccio/.test(s.dove), s);
    dico('con la posizione bloccata nessun errore', err.length === 0, err);
    await ctx.close();
  };
  // si aprono una alla volta (le impostazioni di finto-db.js sono in comune), poi si provano insieme
  const nega = () => {
    window.__si = false;
    navigator.geolocation.getCurrentPosition = (si, no) => setTimeout(() => (window.__si ? si({ coords: { latitude: 41.8893, longitude: 12.4707, accuracy: 30 } }) : no({ code: 1, message: 'denied' })), 200);
  };
  const a = await apri(URL_CONTO), o = await apri(BASE, undefined, true), n = await apri(URL_CONTO, undefined, false, nega);
  await Promise.all([conto(a), ospite(o), bloccata(n)]);
  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
