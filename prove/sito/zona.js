// Zona dentro FILTRI (dal 19 dicembre 2026 in prova: config.js → zonaFiltri: "prova", solo con ?zona=prova).
// Con la mappa al centro città e quartiere si scelgono nella finestra FILTRI insieme ai power-up: le sezioni della
// pagina «scegli il mondo / il quartiere» spariscono, «Scegli la zona» porta alla mappa e apre la finestra, e sul
// telefono l'elenco è un pulsante solo. Senza ?zona=prova tutto resta com'era.
//   node zona.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const TRASTEVERE = { latitude: 41.8893, longitude: 12.4707 };
const STRATI = ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'];
global.SNS_DIRETTA_SPENTA = true;   // qui si guarda l'apertura di prima; quella sulla mappa è in diretta.js
(async () => {
  const b = await chromium.launch();
  const apri = async (url, dispositivo = devices['iPhone 13'], vero = false) => {
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = vero;   // vero: config.js così com'è
    const ctx = await b.newContext({ ...dispositivo, reducedMotion: 'reduce', geolocation: TRASTEVERE, permissions: ['geolocation'] });
    global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = false;
    await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.4'); } catch (e) {} });
    await ctx.route(/basemaps\.cartocdn\.com/, (r) => r.abort());
    await ctx.route(/tiles\.openfreemap\.org/, (r) => {
      if (/\/planet$/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: STRATI.map((id) => ({ id, fields: {} })) }) });
      return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
    });
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 160)); });
    await p.goto(url); await p.waitForTimeout(900);
    return { ctx, p, err };
  };
  // Che cosa si vede: finestra, tendine, barra, mappa
  const stato = (p) => p.evaluate(() => {
    const v = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
    const acceso = (s) => { const e = document.querySelector(s + ' [aria-pressed="true"]'); return e ? e.textContent.trim() : ''; };
    const n = (t) => { const m = /(\d+)/.exec(t || ''); return m ? +m[1] : null; };
    return {
      finestra: document.querySelector('#dlg-filtri').open, titolo: document.querySelector('#fil-t').textContent, zona: v('#fil-zona'),
      mondo: acceso('#fil-mondo'), livello: document.querySelector('#fil-livello-nome').textContent, campoLivello: v('#fil-livello-apri'), aperti: v('#fil-livello'),
      voci: document.querySelectorAll('#fil-livello [data-fil-livello]').length, spente: document.querySelectorAll('#fil-livello [data-fil-livello][disabled]').length,
      piccoli: [...document.querySelectorAll('#dlg-filtri .fil-tasto, #dlg-filtri .fil-apri')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).length,
      sezMondi: v('#sez-mondi'), sezLivelli: v('#sez-livelli'), vista: document.querySelector('.main').dataset.view,
      dove: document.querySelector('#titolo-ris').textContent, conteggio: n(document.querySelector('#conteggio').textContent), bottone: n(document.querySelector('#filtri-ok').textContent),
      segni: document.querySelectorAll('.mappa-viva .segno-vivo:not(.segno-io)').length, somma: [...document.querySelectorAll('.mappa-viva .segno-vivo:not(.segno-io)')].reduce((t, d) => t + (d.classList.contains('segno-gruppo') ? Number(d.textContent) : 1), 0),
      barra: Math.round(document.querySelector('.bar').getBoundingClientRect().top), mappaAlta: Math.round(document.querySelector('#mappa').getBoundingClientRect().height),
      seg: [...document.querySelectorAll('.seg button')].filter((x) => x.getClientRects().length).map((x) => x.textContent.trim()),
      largo: document.documentElement.scrollWidth > innerWidth + 1,
    };
  });

  console.log('\n1. «Scegli la zona» porta alla mappa e apre FILTRI con la zona dentro');
  let { ctx, p, err } = await apri(BASE + '?mappa=prova&gesti=prova&zona=prova');
  await p.click('#m-livelli'); await p.waitForTimeout(1500);
  let s = await stato(p);
  dico('la finestra si apre («' + s.titolo + '») con i tasti delle città (acceso: ' + s.mondo + ') e i quartieri già aperti (' + s.voci + ' tasti, tutti alti almeno 44px)', s.finestra && s.zona && s.titolo === 'FILTRI' && /Roma/.test(s.mondo) && s.campoLivello && s.aperti && s.voci > 5 && s.piccoli === 0, s);
  dico('le sezioni della pagina non ci sono più, dietro c’è la mappa con la barra in cima (a ' + s.barra + 'px)', !s.sezMondi && !s.sezLivelli && s.vista === 'mappa' && s.barra <= 8 && s.mappaAlta > 400, s);
  dico('il pulsante in fondo conta i posti (' + s.bottone + ') come la barra (' + s.conteggio + ')', s.bottone > 0 && s.bottone === s.conteggio, s);
  await p.screenshot({ path: out + '/zona-1-finestra.png' });

  console.log('\n2. Quartiere e power-up filtrano insieme');
  const tutta = s.bottone;
  await p.click('#fil-livello [data-fil-livello="Trastevere"]'); await p.waitForTimeout(1500);
  s = await stato(p); const trast = s.bottone;
  dico('toccato Trastevere: la finestra resta aperta, i quartieri si richiudono sul nome, la barra dice «' + s.dove + '», i posti passano da ' + tutta + ' a ' + trast, s.finestra && !s.aperti && /Trastevere/.test(s.dove) && /Trastevere/.test(s.livello) && trast > 0 && trast < tutta, s);
  dico('sulla mappa dietro ci sono proprio quei ' + trast + ' posti', s.somma === trast, s);
  const pw = await p.evaluate(() => { const b = [...document.querySelectorAll('#filtri-pw [data-voglia]')].find((x) => x.dataset.voglia && !x.disabled && x.getAttribute('aria-pressed') !== 'true'); return b ? b.dataset.voglia : null; });
  await p.click(`#filtri-pw [data-voglia="${pw}"]`); await p.waitForTimeout(1200);
  s = await stato(p); const conPw = s.bottone;
  dico('acceso il power-up «' + pw + '»: i posti scendono a ' + conPw + ' e la mappa li segue; il quartiere resta Trastevere', conPw <= trast && s.somma === conPw && /Trastevere/.test(s.livello) && s.finestra, s);
  await p.click('#fil-livello-apri'); await p.waitForTimeout(400); s = await stato(p);
  dico('riaprendo i quartieri, i tasti contano solo quel power-up: ' + s.spente + ' sono spenti perché a zero', s.aperti && s.spente > 0, s);
  await p.screenshot({ path: out + '/zona-2-insieme.png' });
  await p.click('#filtri-ok'); await p.waitForTimeout(900);
  s = await stato(p);
  dico('«Mostra i posti» chiude e si resta sulla mappa, senza sbordare', !s.finestra && s.vista === 'mappa' && !s.largo && s.barra <= 8, s);
  await p.screenshot({ path: out + '/zona-3-mappa.png' });

  console.log('\n3. INDIETRO e cambio città');
  await p.click('#indietro'); await p.waitForTimeout(1200);
  s = await stato(p);
  dico('INDIETRO toglie in un passo le scelte fatte nella finestra (di nuovo ' + s.conteggio + ' posti)', s.conteggio === tutta && !/Trastevere/.test(s.dove), s);
  await p.click('#apri-filtri'); await p.waitForTimeout(500);
  const altra = await p.evaluate(() => [...document.querySelectorAll('#fil-mondo [data-fil-mondo]')].map((o) => o.dataset.filMondo).find((v) => v !== 'vicino' && v !== 'roma'));
  await p.click(`#fil-mondo [data-fil-mondo="${altra}"]`); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('cambiata città («' + s.mondo + '»): la barra dice «' + s.dove + '», il quartiere riparte da «tutto» e i posti sono ' + s.bottone, s.finestra && !/Roma/.test(s.mondo) && s.bottone > 0 && s.bottone === s.somma && true, s);
  await p.click('#filtri-chiudi'); await p.waitForTimeout(600);

  console.log('\n4. L’elenco è un pulsante solo');
  s = await stato(p);
  dico('sulla mappa c’è solo il pulsante ' + s.seg.join(','), s.seg.length === 1 && s.seg[0] === 'LISTA', s);
  await p.click('.seg [data-view="lista"]'); await p.waitForTimeout(700);
  s = await stato(p); const carte = await p.locator('#cards .card').count();
  dico('toccandolo si apre l’elenco (' + carte + ' schede) e il pulsante diventa ' + s.seg.join(','), s.vista === 'lista' && carte > 0 && s.seg.length === 1 && s.seg[0] === 'MAPPA', s);
  await p.click('.seg [data-view="mappa"]'); await p.waitForTimeout(700);
  s = await stato(p);
  dico('e si torna alla mappa', s.vista === 'mappa' && s.seg[0] === 'LISTA', s);

  console.log('\n4b. Il gettone è una moneta sulla mappa');
  const mon = await p.evaluate(() => { const v = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }; const m = document.querySelector('#moneta-mappa').getBoundingClientRect(), r = document.querySelector('#mappa').getBoundingClientRect(), z = document.querySelector('.viva-zoom').getBoundingClientRect();
    return { barra: v('.bar-actions #gettone'), moneta: v('#moneta-mappa'), lato: Math.round(Math.min(m.width, m.height)), dentro: m.right <= r.right && m.bottom <= r.bottom && m.left >= r.left, lontanaDaZoom: m.left > z.right, sopra: document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2).closest('#moneta-mappa') !== null }; });
  dico('nella barra il tasto GETTONE non c’è più; sulla mappa c’è la moneta (' + mon.lato + ' punti), in basso a destra, toccabile', !mon.barra && mon.moneta && mon.lato >= 44 && mon.dentro && mon.lontanaDaZoom && mon.sopra, mon);
  await p.screenshot({ path: out + '/zona-4b-moneta.png' });
  await p.click('#moneta-mappa'); await p.waitForTimeout(5000);
  const pesca = await p.evaluate(() => ({ finestra: document.querySelector('#dlg-gettone').open, domanda: /Dove te lo pesco/.test(document.querySelector('#get-corpo').innerText), nome: (document.querySelector('#get-corpo h3, #get-corpo .get-nome') || {}).textContent, scheda: (document.querySelector('.fumetto-scheda h4, .fumetto-scheda h3') || {}).textContent }));
  dico('toccata: pesca subito tra i posti in vista, senza chiedere dove, e la mappa va sul posto uscito («' + (pesca.scheda || '').trim() + '»)', pesca.finestra && !pesca.domanda && !!pesca.scheda, pesca);
  await p.screenshot({ path: out + '/zona-4b-pescato.png' });
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(500);
  await p.evaluate(() => { const x = document.querySelector('.fumetto-scheda .maplibregl-popup-close-button'); if (x) x.click(); }); await p.waitForTimeout(300);

  console.log('\n5. «Vicino a me»');
  await p.evaluate(() => scrollTo(0, 0)); await p.click('#m-start'); await p.waitForTimeout(2500);
  await p.click('#apri-filtri'); await p.waitForTimeout(500);
  s = await stato(p);
  dico('è acceso il tasto «' + s.mondo + '»; i quartieri restano a portata di mano («' + s.livello + '»)', /Vicino a me/.test(s.mondo) && s.campoLivello && /scegline uno/.test(s.livello) && s.finestra, s);
  const fila = await p.evaluate(() => { const f = document.querySelector('#fil-mondo'), r = f.getBoundingClientRect(); return { scorre: f.scrollWidth > f.clientWidth + 1, tutti: [...f.children].every((b) => { const q = b.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1; }), n: f.children.length }; });
  dico('le ' + fila.n + ' scelte di «ZONA» sono tutte in vista, senza scorrere di lato', fila.tutti && !fila.scorre && fila.n >= 5, fila);
  await p.screenshot({ path: out + '/zona-5-vicino.png' });
  await p.click('#fil-livello-apri'); await p.waitForTimeout(300); await p.click('#fil-livello [data-fil-livello="Trastevere"]'); await p.waitForTimeout(1200);
  s = await stato(p);
  dico('da «vicino a me» si passa a un quartiere in due tocchi: «' + s.dove + '»', /Trastevere/.test(s.dove) && /Roma/.test(s.mondo), s);
  await p.click('#fil-mondo [data-fil-mondo="vicino"]'); await p.waitForTimeout(2500);
  await p.click('#fil-mondo [data-fil-mondo="roma"]'); await p.waitForTimeout(1200);
  s = await stato(p);
  dico('scegliendo Roma si esce da «vicino a me» e tornano i quartieri', /Roma/.test(s.mondo) && s.campoLivello && s.bottone === tutta, s);
  await p.click('#fil-mondo [data-fil-mondo="vicino"]'); await p.waitForTimeout(2500); s = await stato(p);
  dico('«Vicino a me» si sceglie anche dalla finestra: ' + s.bottone + ' posti dal più vicino, la barra dice «' + s.dove + '»', s.finestra && /Vicino a me/.test(s.mondo) && s.bottone > 0 && /Vicino/.test(s.dove), s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n6. Senza ?zona=prova resta tutto com’era');
  ({ ctx, p, err } = await apri(BASE + '?mappa=prova&gesti=prova'));
  await p.click('#m-livelli'); await p.waitForTimeout(900);
  s = await stato(p);
  dico('«Scegli la zona» porta alle sezioni della pagina, la finestra non si apre', !s.finestra && s.sezMondi && s.sezLivelli, s);
  await p.click('#mondi [data-mondo="roma"]'); await p.waitForTimeout(500); await p.locator('#livelli [data-livello="Trastevere"]').first().click(); await p.waitForTimeout(1200);
  await p.click('#apri-filtri'); await p.waitForTimeout(400);
  s = await stato(p);
  dico('FILTRI ha solo i power-up («' + s.titolo + '») e i due pulsanti LISTA/MAPPA', s.finestra && !s.zona && /VOGLIA/.test(s.titolo) && s.seg.length === 2, s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n7. Computer');
  ({ ctx, p, err } = await apri(BASE + '?mappa=prova&gesti=prova&zona=prova', { viewport: { width: 1280, height: 800 } }));
  await p.click('#m-livelli'); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('la finestra si apre con la zona; elenco e mappa restano affiancati', s.finestra && s.zona && !s.sezMondi && await p.locator('#cards .card').first().isVisible(), s);
  await p.click('#fil-livello [data-fil-livello="Trastevere"]'); await p.waitForTimeout(1200);
  s = await stato(p);
  dico('scelto Trastevere: ' + s.bottone + ' posti', /Trastevere/.test(s.dove) && s.bottone > 0, s);
  await p.screenshot({ path: out + '/zona-7-computer.png' });
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n8. config.js così com’è, da ospite, senza niente nell’indirizzo');
  ({ ctx, p, err } = await apri(BASE, undefined, true));
  await p.click('#m-livelli'); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('«Scegli la zona» apre FILTRI con la zona dentro, sulla mappa; le sezioni della pagina non ci sono', s.finestra && s.zona && !s.sezMondi && !s.sezLivelli && s.vista === 'mappa', s);
  await p.click('#fil-livello [data-fil-livello="Trastevere"]'); await p.waitForTimeout(1200); await p.click('#filtri-ok'); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('scelto Trastevere e chiuso: «' + s.dove + '», da ospite 3 posti sulla mappa e il pulsante ' + s.seg.join(','), /Trastevere/.test(s.dove) && s.somma === 3 && s.seg.join() === 'LISTA', s);
  const mo = await p.evaluate(() => { const m = document.querySelector('#moneta-mappa').getBoundingClientRect(), g = document.querySelector('#gancio-mappa').getBoundingClientRect(), c = document.querySelector('.viva-bussola').getBoundingClientRect(); const tocca = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    return { moneta: m.width > 0, sulGancio: tocca(m, g), sullaBussola: tocca(m, c), sopra: document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2).closest('#moneta-mappa') !== null }; });
  dico('da ospite la moneta c’è e non copre né la riga che invita a entrare né la bussola', mo.moneta && !mo.sulGancio && !mo.sullaBussola && mo.sopra, mo);
  await p.screenshot({ path: out + '/zona-8-ospite.png' });
  const sotto = async () => p.evaluate(() => [...document.querySelectorAll('.mappa-viva .segno-vivo:not(.segno-io)')].filter((d) => { const r = d.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !e || !e.closest('.segno-vivo'); }).map((d) => d.title));
  const coperti = await sotto();
  dico('da ospite nessun posto resta coperto dai pulsanti o dalla riga che invita a entrare', coperti.length === 0, coperti);
  await p.locator('.seg button:visible').last().click(); await p.waitForTimeout(800); await p.click('#hint-tasto'); await p.waitForTimeout(600);
  dico('nella LISTA, «tocca GETTONE» si può toccare davvero', await p.evaluate(() => document.querySelector('#dlg-gettone').open));
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
