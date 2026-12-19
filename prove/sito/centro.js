// Mappa al centro (dal 18 dicembre 2026, config.js → mappaCentro: true; qui le prove di base la vedono come "prova",
// cioè solo con ?mappa=prova, e le ultime due parti la provano con la configurazione vera).
// Per chi è entrato: dopo «vicino a me» o la zona si arriva sulla mappa, il power-up si sceglie dalla tendina FILTRI,
// lo sfondo è una mappa vera (OpenFreeMap con MapLibre; qui finta giù, quindi si vede il disegno di Roma di riserva),
// senza «Nomi vie» né CARTO. Per gli ospiti tutto come prima, con la mappa chiusa e senza MapLibre.
//   node centro.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const TRASTEVERE = { latitude: 41.8893, longitude: 12.4707 };
// Un quadratino PNG trasparente al posto delle immagini di CARTO: la prova non esce mai verso CARTO
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const b = await chromium.launch();
  const apri = async ({ url = BASE + '?mappa=prova', dispositivo = devices['iPhone 13'], carto = 'finto', vero = false, centroVero = false, cartoRicordato = false, ofm = 'giu' } = {}) => {
    global.SNS_CONTO_VERO = vero;   // vero: la configurazione così com'è (account accesi, muro per chi non è entrato)
    global.SNS_CENTRO_VERO = centroVero;   // mappaCentro così com'è in config.js (true), non "prova"
    const ctx = await b.newContext({ ...dispositivo, reducedMotion: 'reduce', geolocation: TRASTEVERE, permissions: ['geolocation'] });
    global.SNS_CONTO_VERO = false; global.SNS_CENTRO_VERO = false;
    await ctx.addInitScript((ricordato) => { try { localStorage.setItem('sns-termini', '1.3'); if (ricordato) localStorage.setItem('sns-sfondo-mappa', 'si'); } catch (e) {} }, cartoRicordato);
    const chieste = { carto: 0, roma: 0, ofm: 0, maplibre: 0, persi: 0, arrivati: 0 };
    await ctx.route(/basemaps\.cartocdn\.com/, (r) => { chieste.carto++; return carto === 'finto' ? r.fulfill({ status: 200, contentType: 'image/png', body: PNG }) : r.abort(); });
    // la prova non esce mai verso OpenFreeMap: «giu» = non risponde; «un-buco» = risponde con tasselli vuoti, ma il primo si perde
    await ctx.route(/tiles\.openfreemap\.org/, (r) => {
      chieste.ofm++; const u = r.request().url();
      if (ofm !== 'un-buco') return r.abort();
      if (/\/planet$/.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'].map((id) => ({ id, fields: {} })) }) });
      if (/\.pbf$/.test(u) && /planet\//.test(u)) { if (!chieste.persi) { chieste.persi++; return r.fulfill({ status: 503, body: '' }); } chieste.arrivati++; return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) }); }
      return r.fulfill({ status: 404, body: '' });
    });
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 160))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 160)); });
    p.on('request', (r) => { if (/mappa\/roma\.js/.test(r.url())) chieste.roma++; if (/maplibre-gl-csp\.js/.test(r.url())) chieste.maplibre++; });
    await p.goto(url); await p.waitForTimeout(900);
    return { ctx, p, err, chieste };
  };
  const stato = (p) => p.evaluate(() => {
    const m = document.querySelector('#mappa'), r = m.getBoundingClientRect(), d = document.querySelector('#dlg-filtri'), dr = d.getBoundingClientRect();
    const freccia = getComputedStyle(document.querySelector('#apri-filtri span'), '::after').content;
    const pins = [...document.querySelectorAll('#mappa .leaflet-marker-pane .pin:not(.io)')], gr = pins.filter((e) => e.classList.contains('gruppo'));
    const c = pins.map((e) => { const q = e.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }).filter(([x, y]) => x > r.left && x < r.right && y > r.top && y < r.bottom);
    let sovrapposti = 0; for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) if (Math.abs(c[i][0] - c[j][0]) < 14 && Math.abs(c[i][1] - c[j][1]) < 14) sovrapposti++;
    return { centro: document.body.classList.contains('centro'), vista: document.querySelector('.main').dataset.view, pw: !!document.querySelector('#sez-pw').offsetParent,
      puntini: pins.length - gr.length + gr.reduce((t, e) => t + Number(e.textContent), 0), gruppi: gr.length, segni: pins.length, sovrapposti, legenda: !!document.querySelector('#mappa .legenda'), mappaSu: Math.round(r.top), mappaAlta: Math.round(r.height), alto: innerHeight, largo: innerWidth,
      bottoneCarto: !!document.querySelector('#mappa [data-sfondo]'), filtri: d.open, tendina: [Math.round(dr.top), Math.round(dr.bottom)], freccia,
      lista: Math.round(document.querySelector('.list-col').getBoundingClientRect().width), colonnaMappa: Math.round(document.querySelector('.map-col').getBoundingClientRect().width) };
  });
  const zona = async (p, mondo, livello) => {
    await p.click('#m-livelli'); await p.waitForTimeout(400);
    await p.click(`#mondi [data-mondo="${mondo}"]`); await p.waitForTimeout(600);
    if (livello) { await p.locator(`#livelli [data-livello="${livello}"]`).first().click(); await p.waitForTimeout(900); }
  };

  // 1) Telefono, con ?mappa=prova: scelgo la zona e arrivo sulla mappa
  let { ctx, p, err, chieste } = await apri();
  let s = await stato(p);
  dico('all’apertura: mappa al centro accesa, passo del power-up nascosto, FILTRI con la freccia, niente «Nomi vie», e sotto la mappa (non l’elenco)', s.centro && !s.pw && /▼/.test(s.freccia) && !s.bottoneCarto && s.vista === 'mappa', s);
  await p.click('#m-livelli'); await p.waitForTimeout(400);
  await p.click('#mondi [data-mondo="roma"]'); await p.waitForTimeout(600);
  const dopoMondo = await p.evaluate(() => { const r = document.querySelector('#livelli').getBoundingClientRect(); return { quartieriSu: Math.round(r.top), alto: innerHeight }; });
  dico('dopo il mondo si va all’elenco dei quartieri (il power-up si salta)', dopoMondo.quartieriSu < dopoMondo.alto && dopoMondo.quartieriSu > -200, dopoMondo);
  await p.locator('#livelli [data-livello="Trastevere"]').first().click(); await p.waitForTimeout(900);
  s = await stato(p);
  dico('dopo il quartiere si arriva sulla mappa, a tutto schermo, con i posti (' + s.puntini + ')', s.vista === 'mappa' && s.puntini > 10 && s.mappaSu >= 0 && s.mappaSu < 200 && s.mappaAlta > s.alto * 0.6, s);
  const riserva = await p.evaluate(() => document.querySelector('#mappa').classList.contains('riserva'));
  dico('la mappa vera si chiede a OpenFreeMap (con MapLibre del sito); se non arriva c’è il disegno di Roma; CARTO mai', chieste.maplibre === 1 && chieste.ofm > 0 && riserva && chieste.roma === 1 && chieste.carto === 0 && await p.evaluate(() => document.querySelectorAll('#mappa canvas').length > 0), { chieste, riserva });
  dico('i posti vicini sono raggruppati (' + s.gruppi + ' gruppi, ' + s.segni + ' segni per ' + s.puntini + ' posti) e nessun quadratino ne copre un altro', s.gruppi > 0 && s.segni < s.puntini && s.sovrapposti === 0, s);
  dico('c’è la legenda dei colori, chiusa', s.legenda && await p.evaluate(() => !document.querySelector('#mappa .legenda').open), s.legenda);
  // Sul telefono la mappa è da bordo a bordo e arriva in fondo allo schermo; + e − grandi; la legenda ha una riga per colore
  const geo = await p.evaluate(() => { const r = document.querySelector('#mappa').getBoundingClientRect(), z = document.querySelector('#mappa .leaflet-control-zoom-in').getBoundingClientRect(), b = document.querySelector('.bar').getBoundingClientRect();
    return { sx: Math.round(r.left), dx: Math.round(innerWidth - r.right), sotto: Math.round(r.top - b.bottom), giu: Math.round(innerHeight - r.bottom), piu: Math.round(Math.min(z.width, z.height)), legenda: [...document.querySelectorAll('#mappa .legenda li')].map((l) => l.textContent.trim()) }; });
  dico('telefono: la mappa va da bordo a bordo, da sotto la barra, e in basso lascia vedere l’inizio di quello che c’è sotto (' + geo.giu + ' px), con + e − da ' + geo.piu + ' punti', geo.sx === 0 && geo.dx === 0 && Math.abs(geo.sotto) <= 1 && geo.giu >= 60 && geo.giu <= 140 && geo.piu >= 44, geo);
  dico('legenda: «Con IN BREVE», «Gli altri posti», «Check-in effettuato», gruppi', geo.legenda.join('|') === 'Con IN BREVE|Gli altri posti|Check-in effettuato|3Più posti vicini: tocca', geo.legenda);
  // Con due dita la mappa si ingrandisce di quanto allarghi (prima tornava allo scatto intero: un gesto piccolo non bastava)
  const zoomOra = () => p.evaluate(() => { const t = document.querySelector('#mappa .leaflet-proxy').style.transform; return Math.log2(+(/scale\(([\d.e+]+)\)/.exec(t) || [])[1]); });
  const z0 = await zoomOra(), cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.synthesizePinchGesture', { x: 195, y: 450, scaleFactor: 1.2, relativeSpeed: 300, gestureSourceType: 'touch' }); await p.waitForTimeout(1200);
  const z1 = await zoomOra(), passo = z1 - z0;
  dico('con due dita la mappa si ingrandisce di quanto allarghi, senza scatti a livelli interi (' + z0.toFixed(2) + ' → ' + z1.toFixed(2) + ')', passo > 0.1 && Math.abs(passo - Math.round(passo)) > 0.1, { z0, z1 });
  const zPrima = await p.evaluate(() => document.querySelector('#mappa .leaflet-tile-pane') && true);
  const segniPrima = s.segni;
  await p.locator('#mappa .leaflet-marker-pane .pin.gruppo').first().click(); await p.waitForTimeout(900);
  const dopoGruppo = await stato(p);
  dico('toccando un gruppo la mappa si avvicina e i posti si separano', dopoGruppo.sovrapposti === 0 && (dopoGruppo.segni !== segniPrima || dopoGruppo.puntini < s.puntini), { prima: segniPrima, dopo: dopoGruppo.segni, posti: dopoGruppo.puntini, zPrima });
  await p.locator('#mappa .leaflet-control-zoom-out').click(); await p.waitForTimeout(600);
  await p.locator('#mappa .leaflet-control-zoom-out').click(); await p.waitForTimeout(600);
  if (out) await p.screenshot({ path: out + '/centro-1-mappa.png' });
  // La tendina FILTRI
  await p.click('#apri-filtri'); await p.waitForTimeout(400);
  s = await stato(p);
  dico('FILTRI apre la tendina in alto, e sotto si vede ancora la mappa', s.filtri && s.tendina[0] <= 16 && s.tendina[1] < s.alto - 40, s.tendina.concat(s.alto));
  const prima = s.puntini;
  await p.click('#filtri-pw [data-voglia="vino"]'); await p.waitForTimeout(400);
  s = await stato(p);
  dico('accendendo «Un calice» i puntini cambiano subito e la tendina resta aperta', s.filtri && s.puntini > 0 && s.puntini < prima, { prima, dopo: s.puntini, aperta: s.filtri });
  if (out) await p.screenshot({ path: out + '/centro-2-tendina.png' });
  const fuori = Math.round((s.tendina[1] + s.alto) / 2);
  await p.mouse.click(Math.round(s.largo / 2), fuori); await p.waitForTimeout(400);
  const chiusa = await stato(p);
  dico('toccando la mappa sotto la tendina si chiude, e il filtro resta', !chiusa.filtri && chiusa.vista === 'mappa' && chiusa.puntini === s.puntini, chiusa);
  // Una pagina sola: sotto la mappa la scelta della zona, poi l'elenco; LISTA/MAPPA non c'è più
  const ordine = await p.evaluate(() => { const y = (q) => Math.round(document.querySelector(q).getBoundingClientRect().top + scrollY), v = (q) => document.querySelector(q).offsetParent !== null;
    return { barra: y('.bar'), mappa: y('#mappa'), mondi: y('#sez-mondi'), quartieri: y('#sez-livelli'), elenco: y('#cards'), fondo: y('footer'), seg: v('.seg'), schede: document.querySelectorAll('#cards .card').length, mappaSi: v('#mappa'), elencoSi: v('#cards') }; });
  dico('telefono, una pagina sola: mappa, sotto la scelta di mondo e quartiere, poi l’elenco (' + ordine.schede + ' schede); niente pulsanti LISTA/MAPPA', ordine.mappa < ordine.mondi && ordine.mondi < ordine.quartieri && ordine.quartieri < ordine.elenco && ordine.elenco < ordine.fondo && !ordine.seg && ordine.mappaSi && ordine.elencoSi && ordine.schede >= 1, ordine);
  // «Scegli la zona» porta alla scelta del mondo, sotto la mappa, con il titolo fuori da sotto la barra
  await p.evaluate(() => document.querySelector('#sez-mondi').scrollIntoView()); await p.waitForTimeout(300);
  const sotto = await p.evaluate(() => ({ titolo: Math.round(document.querySelector('#t-mondi').getBoundingClientRect().top), barra: Math.round(document.querySelector('.bar').getBoundingClientRect().bottom) }));
  dico('scorrendo alla scelta del mondo il titolo resta sotto la barra, non nascosto', sotto.titolo >= sotto.barra, sotto);
  // da una scheda dell'elenco, «Vedi sulla mappa» riporta su alla mappa con la scheda aperta
  await p.evaluate(() => document.querySelector('#cards').scrollIntoView()); await p.waitForTimeout(300);
  const dalNome = await p.evaluate(() => document.querySelector('#cards .card [data-mappa]').textContent.trim());
  await p.click('#cards .card [data-mappa]'); await p.waitForTimeout(900);
  const su = await p.evaluate(() => { const m = document.querySelector('#mappa').getBoundingClientRect(), h = document.querySelector('.leaflet-popup .card h4, .maplibregl-popup .card h4'); return { mappa: Math.round(m.top), barra: Math.round(document.querySelector('.bar').getBoundingClientRect().bottom), nome: h ? h.textContent.trim() : '' }; });
  dico('dall’elenco, toccando il nome di un posto si torna su alla mappa con la sua scheda aperta («' + su.nome + '»)', Math.abs(su.mappa - su.barra) <= 2 && su.nome.includes(dalNome), { su, dalNome });
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  // 1b) Si tocca un puntino: la scheda si apre lì, sulla mappa, e non si passa dall'elenco
  ({ ctx, p, err } = await apri());
  await zona(p, 'roma', 'Pantheon'); await p.waitForTimeout(1200);
  const fumetto = () => p.evaluate(() => {
    const f = document.querySelector('#mappa .leaflet-popup'), r = f && f.getBoundingClientRect(), mr = document.querySelector('#mappa').getBoundingClientRect();
    return { aperto: !!f, scheda: !!(f && f.querySelector('.card.in-pin')), nome: f && f.querySelector('.card h4') ? f.querySelector('.card h4').textContent.trim() : '',
      vai: !!(f && f.querySelector('.acts a.vai')), sfoglia: f && f.querySelector('.sfoglia span') ? f.querySelector('.sfoglia span').textContent : '',
      dentro: !!r && r.top >= mr.top - 1 && r.bottom <= mr.bottom + 1 && r.left >= mr.left - 1 && r.right <= mr.right + 1,
      vista: document.querySelector('.main').dataset.view, doppi: document.querySelectorAll('.leaflet-popup [id^="p"]').length };
  });
  const solo = p.locator('#mappa .leaflet-marker-pane .pin-area:has(.pin:not(.gruppo):not(.io))');
  const n1 = await solo.count();
  if (n1) await solo.nth(Math.floor(n1 / 2)).click();
  await p.waitForTimeout(700);
  let f = await fumetto();
  dico('toccando un puntino si apre la sua scheda lì sopra (' + f.nome + '), intera dentro la mappa, e si resta sulla mappa', n1 > 0 && f.scheda && f.nome && f.vai && f.dentro && f.vista === 'mappa' && f.doppi === 0, f);
  if (out) await p.screenshot({ path: out + '/centro-1b-scheda.png' });
  // Dal gettone, dalla bolla o dal profilo: la scheda si apre sul puntino, non nell'elenco
  const due = await p.evaluate(() => window.RISTOMAT.filter((x) => /^RETRO/.test(x.n)).map((x) => [x.id, x.n]));
  await p.evaluate((id) => window.SNS.mostraScheda(id), due[0] && due[0][0]); await p.waitForTimeout(700);
  f = await fumetto();
  dico('«apri la scheda» da fuori la mappa la apre sul puntino', due.length === 2 && f.scheda && f.nome === due[0][1] && f.vista === 'mappa', { due, f });
  // Due posti nello stesso punto: si sfogliano con ◀ ▶
  await p.locator('#mappa .leaflet-popup-close-button').click(); await p.waitForTimeout(300);
  for (let k = 0; k < 3 && !(await fumetto()).sfoglia; k++) {
    const c = await p.evaluate(() => { const mr = document.querySelector('#mappa').getBoundingClientRect(), cx = mr.left + mr.width / 2, cy = mr.top + mr.height / 2;
      let best = null, d = 1e9; document.querySelectorAll('#mappa .leaflet-marker-pane .pin.gruppo').forEach((e) => { const q = e.getBoundingClientRect(), dd = Math.hypot(q.left + q.width / 2 - cx, q.top + q.height / 2 - cy); if (dd < d) { d = dd; best = [q.left + q.width / 2, q.top + q.height / 2]; } });
      return best; });
    if (!c) break;
    await p.mouse.click(c[0], c[1]); await p.waitForTimeout(900);
  }
  f = await fumetto();
  const primo = f.nome;
  await p.click('.leaflet-popup [data-sf="1"]').catch(() => {}); await p.waitForTimeout(300);
  const f2 = await fumetto();
  dico('due posti nello stesso punto: si vede una scheda alla volta e ▶ passa all’altra', f.sfoglia === '1 di 2' && f2.sfoglia === '2 di 2' && primo !== f2.nome && due.some((x) => x[1] === primo) && due.some((x) => x[1] === f2.nome), { f, f2 });
  if (out) await p.screenshot({ path: out + '/centro-1c-sfoglia.png' });
  dico('schede sulla mappa: nessun errore', err.length === 0, err);
  await ctx.close();

  // 1d) Con la rete del telefono un tassello può perdersi: la mappa vera resta (prima si tornava al disegno di Roma per tutta la visita)
  ({ ctx, p, err, chieste } = await apri({ ofm: 'un-buco' }));
  await zona(p, 'roma', 'Trastevere'); await p.waitForTimeout(2500);
  const buco = await p.evaluate(() => document.querySelector('#mappa').classList.contains('riserva'));
  dico('un tassello perso per strada non toglie la mappa vera (' + chieste.persi + ' perso, ' + chieste.arrivati + ' arrivati)', chieste.persi === 1 && chieste.arrivati > 0 && !buco && chieste.roma === 0, { chieste, buco });
  await ctx.close();

  // 2) Chi aveva acceso «Nomi vie» in passato: con la mappa al centro CARTO non arriva lo stesso, e non c'è nulla da spegnere
  ({ ctx, p, err, chieste } = await apri({ cartoRicordato: true }));
  await zona(p, 'roma', 'Trastevere'); await p.waitForTimeout(1200);
  s = await stato(p);
  const spegni = await p.evaluate(() => !document.querySelector('#spegni-mappa').hidden);
  dico('chi aveva acceso «Nomi vie»: niente CARTO, niente pulsanti', chieste.carto === 0 && !s.bottoneCarto && !spegni, { chieste, bottone: s.bottoneCarto, spegni });
  dico('«Nomi vie» ricordato: nessun errore', err.length === 0, err);
  await ctx.close();

  // 3) Vicino a me, e una città con una zona sola
  ({ ctx, p, err } = await apri());
  await p.click('#m-start'); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('«Vicino a me» porta sulla mappa', s.vista === 'mappa' && s.puntini > 10 && s.mappaSu < 200, s);
  await ctx.close();
  ({ ctx, p, err } = await apri());
  await zona(p, 'firenze');
  s = await stato(p);
  dico('Firenze (una zona sola): dal mondo dritti sulla mappa', s.vista === 'mappa' && s.puntini > 10 && s.mappaSu < 200, s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  // 4) Computer: la mappa è la parte grande dello schermo
  ({ ctx, p, err } = await apri({ dispositivo: { viewport: { width: 1366, height: 820 } } }));
  await zona(p, 'roma', 'Monti');
  s = await stato(p);
  dico('computer: la mappa è larga più del doppio della lista', s.colonnaMappa > 2 * s.lista && s.puntini > 3, { mappa: s.colonnaMappa, lista: s.lista });
  if (out) await p.screenshot({ path: out + '/centro-4-computer.png' });
  await ctx.close();

  // 5) Mappa al centro spenta (qui: mappaCentro "prova" e niente ?mappa=prova): il sito di sempre
  ({ ctx, p, err, chieste } = await apri({ url: BASE }));
  s = await stato(p);
  await p.click('#m-livelli'); await p.waitForTimeout(400);
  await p.click('#mondi [data-mondo="roma"]'); await p.waitForTimeout(600);
  const pw = await p.evaluate(() => { const r = document.querySelector('#sez-pw').getBoundingClientRect(); return { su: Math.round(r.top), alto: innerHeight }; });
  dico('mappa al centro spenta: il sito di sempre, pulsante «Nomi vie», dopo il mondo il power-up, nessuna richiesta a CARTO', !s.centro && s.bottoneCarto && !/▼/.test(s.freccia) && pw.su < pw.alto && pw.su > -200 && chieste.carto === 0, { s, pw, chieste });
  await ctx.close();

  // 6) La configurazione vera (mappaCentro: true), senza nulla nell'indirizzo: per chi è entrato, la mappa al centro
  ({ ctx, p, err, chieste } = await apri({ url: BASE, centroVero: true }));
  await p.click('#m-start'); await p.waitForTimeout(1500);
  s = await stato(p);
  dico('config.js vera, indirizzo normale: «Vicino a me» porta sulla mappa, senza «Nomi vie»', s.centro && s.vista === 'mappa' && s.puntini > 10 && !s.bottoneCarto && chieste.carto === 0 && chieste.maplibre === 1, { s, chieste });
  dico('config.js vera: nessun errore', err.length === 0, err);
  await ctx.close();

  // 7) Configurazione vera e senza accesso (config.js → mappaOspiti: true): anche l'ospite arriva sulla mappa, con i
  //    soli 3 posti che vede nell'elenco e una riga che invita a entrare; niente muro sopra la mappa
  ({ ctx, p, err, chieste } = await apri({ url: BASE, vero: true, centroVero: true }));
  await p.waitForTimeout(800);
  s = await stato(p);
  // Prima visita (termini non ancora accettati): finché non li accetti la mappa vera non si chiede a nessuno
  let versoOfm = 0, lib = 0;
  global.SNS_CONTO_VERO = true; global.SNS_CENTRO_VERO = true; const nuovo2 = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' }); global.SNS_CONTO_VERO = false; global.SNS_CENTRO_VERO = false;
  await nuovo2.route(/tiles\.openfreemap\.org/, (r) => { versoOfm++; return r.abort(); });
  const pn = await nuovo2.newPage(); pn.on('request', (r) => { if (/maplibre-gl-csp\.js/.test(r.url())) lib++; });
  await pn.goto(BASE); await pn.waitForTimeout(1500);
  const primaDi = { versoOfm, lib, termini: await pn.evaluate(() => document.querySelector('#dlg-termini').open) };
  await pn.click('#termini-ok'); await pn.waitForTimeout(1500);
  dico('prima visita da ospite: finché non accetti i termini niente MapLibre e nessuna richiesta a OpenFreeMap; accettati, la mappa si chiede', primaDi.termini && primaDi.versoOfm === 0 && primaDi.lib === 0 && lib === 1 && versoOfm > 0, { primaDi, versoOfm, lib });
  await nuovo2.close();
  dico('ospite: mappa al centro anche per lui, si parte dalla mappa, nessuna richiesta a CARTO', s.centro && !s.pw && s.vista === 'mappa' && chieste.carto === 0, { s, chieste });
  await zona(p, 'roma', 'Trastevere'); await p.waitForTimeout(600);
  s = await stato(p);
  const og = await p.evaluate(() => { const g = document.querySelector('#gancio-mappa'), m = document.querySelector('#mappa'), r = g && g.getBoundingClientRect(), mr = m.getBoundingClientRect();
    return { c: !!g && g.offsetParent !== null, testo: g ? g.querySelector('p').textContent : '', pulsante: g ? g.querySelector('[data-accedi]').textContent : '', dentro: !!r && r.top > mr.top && r.bottom <= mr.bottom && r.left >= mr.left && r.right <= mr.right,
      muro: !!document.querySelector('#muro-mappa'), inerte: m.inert, schede: document.querySelectorAll('#cards .card').length, muroLista: !!document.querySelector('#muro') }; });
  dico('ospite, scelta la zona: sulla mappa i 3 posti che vede nell’elenco (non gli altri), la mappa si tocca, niente muro sopra', s.vista === 'mappa' && s.puntini === 3 && !og.muro && !og.inerte && og.schede === 3 && og.muroLista && chieste.maplibre === 1, { s, og, chieste });
  dico('…e in basso la riga che invita a entrare: «' + og.testo + '»', og.c && og.dentro && /^3 posti su \d+: è solo l’antipasto\. Entra e ti apro tutta la mappa, è gratis\.$/.test(og.testo) && /ACCEDI O REGISTRATI/.test(og.pulsante), og);
  if (out) await p.screenshot({ path: out + '/centro-7-ospite.png' });
  // tocco un posto: la scheda si apre e la riga le lascia il posto; chiusa la scheda, torna
  const po = await p.evaluate(() => { const e = [...document.querySelectorAll('#mappa .leaflet-marker-pane .pin-area')].map((d) => d.getBoundingClientRect()).find((q) => q.width < 40); return e && { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
  if (po) { await p.touchscreen.tap(po.x, po.y); await p.waitForTimeout(600); }
  const conScheda = await p.evaluate(() => ({ scheda: !!document.querySelector('.leaflet-popup .card.in-pin'), gancio: document.querySelector('#gancio-mappa').offsetParent !== null }));
  await p.evaluate(() => document.querySelector('.leaflet-popup-close-button').click()); await p.waitForTimeout(400);
  dico('ospite: toccando un posto si apre la sua scheda, e la riga si toglie finché è aperta', conScheda.scheda && !conScheda.gancio && await p.evaluate(() => document.querySelector('#gancio-mappa').offsetParent !== null), conScheda);
  // il pulsante della riga apre l'accesso
  await p.click('#gancio-mappa [data-accedi]'); await p.waitForTimeout(500);
  const dlg = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.id : ''; });
  dico('il pulsante della riga apre la finestra per entrare (' + dlg + ')', !!dlg, dlg);
  await p.evaluate(() => document.querySelector('dialog[open]').close()); await p.waitForTimeout(300);
  dico('ospite sulla mappa: nessun errore', err.length === 0, err);
  const daOspite = (await stato(p)).puntini;
  await p.evaluate(() => { window.SNS.accesso(true, true); window.SNS.ridisegna(); }); await p.waitForTimeout(1200);   // come fa conto.js dopo l'accesso
  s = await stato(p);
  dico('appena fatto l’accesso: sulla mappa ci sono tutti i posti (' + s.puntini + ') e la riga non c’è più', daOspite === 3 && s.centro && s.vista === 'mappa' && s.puntini > 10 && chieste.maplibre === 1 && await p.evaluate(() => document.querySelector('#gancio-mappa').hidden), { daOspite, s, chieste });
  await ctx.close();

  // 8) Riaprendo il sito si riparte dal punto di prima: un passo segnato con la mappa al centro spenta (da ospite, o
  //    prima del 18 dicembre) riparte dalla mappa; LISTA scelta con la mappa al centro accesa resta LISTA
  ({ ctx, p, err } = await apri());
  await zona(p, 'roma', 'Trastevere');
  await p.evaluate(() => history.replaceState({ ...history.state, vista: 'lista', centro: undefined }, ''));
  await p.reload(); await p.waitForTimeout(1500);
  const vecchio = (await stato(p)).vista;
  dico('riaprendo: un elenco lasciato con la mappa al centro spenta riparte dalla mappa', vecchio === 'mappa', { vecchio });
  dico('riaprendo: nessun errore', err.length === 0, err);
  await ctx.close();

  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
