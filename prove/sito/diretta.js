// Il sito che si apre sulla mappa (config.js → diretta: true, per tutti dal 23 dicembre 2026).
// Da ospite e da iscritto (con un finto Supabase), su telefono piccolo, telefono normale e computer: apertura, tre schede
// libere, invito alla quarta, gettone, «Dove sono», «Altre città», regole e classifica, link con ?posto= e ?quartiere=,
// Indietro del telefono, RESTART, mappa di riserva; e che a interruttore spento non cambi niente.
//   node diretta.js <cartella foto> [solo: ospite|flusso|iscritto|riserva|misure]     SNS_MAPPA_VERA=1 = tessere vere (per le schermate)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const out = process.argv[2] || process.env.PROVE_FOTO || require('os').tmpdir(), solo = process.argv[3], VERA = process.env.SNS_MAPPA_VERA === '1';
const BASE = 'http://localhost:8765/', URL_D = BASE + '?diretta=prova'   /* vale sia con true sia con "prova" */;
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = true;   // config.js così com'è
const cfg = fs.readFileSync(path.resolve(__dirname, '../../config.js'), 'utf8');
const OSPITI = +/^\s*ospiti:\s*(\d+)/m.exec(cfg)[1], TERMINI = /versioneTermini:\s*"([^"]+)"/.exec(cfg)[1];
const PICCOLO = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, NORMALE = { viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true }, COMPUTER = { viewport: { width: 1280, height: 800 } };
const STRATI = ['landcover', 'park', 'landuse', 'water', 'waterway', 'building', 'transportation', 'boundary', 'water_name', 'transportation_name', 'place'];
const PROFILO = { nickname: 'Prova', in_classifica: false, newsletter: false, creato: '2026-12-01T10:00:00Z', sospeso_dal: null, sospeso_motivo: null };
const PUNTI = { punti: 120, livello: 2, visite: [], recensioni: [], missioni: [], stat: {} };
(async () => {
  const b = await chromium.launch();
  const apri = async ({ url = URL_D, schermo = NORMALE, iscritto = false, termini = true, mappa = 'finta', dove = { latitude: 41.8893, longitude: 12.4707 }, permesso = true } = {}) => {
    const ctx = await b.newContext({ ...schermo, reducedMotion: 'reduce', deviceScaleFactor: VERA ? 2 : 1, geolocation: dove, permissions: permesso ? ['geolocation'] : [] });
    const chieste = { ofm: 0, posizione: 0 };
    await ctx.addInitScript(([t, i]) => { try {
      if (t) localStorage.setItem('sns-termini', t);
      if (i) { const f = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'), ora = Math.floor(Date.now() / 1000), u = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'prova@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T10:00:00Z' };
        localStorage.setItem('sns-sessione', JSON.stringify({ access_token: `${f({ alg: 'HS256', typ: 'JWT' })}.${f({ sub: u.id, exp: ora + 3600 })}.firma`, token_type: 'bearer', expires_in: 3600, expires_at: ora + 3600, refresh_token: 'r', user: u })); }
      window.__posizione = 0; const g = navigator.geolocation, vera = g.getCurrentPosition.bind(g); g.getCurrentPosition = (...a) => { window.__posizione++; return vera(...a); };
    } catch (e) {} }, [termini ? TERMINI : '', iscritto]);
    if (iscritto) {
      const json = (r, o) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
      await ctx.route(/supabase\.co\//, (r) => { const u = r.request().url(); return r.request().method() === 'OPTIONS' ? json(r, {}) : /\/profili/.test(u) ? json(r, [PROFILO]) : /mio_punteggio/.test(u) ? json(r, PUNTI) : /auth\/v1\/user/.test(u) ? json(r, { id: '11111111-1111-4111-8111-111111111111' }) : /\/rpc\/conta/.test(u) ? r.fulfill({ status: 204, body: '' }) : json(r, []); });
    }
    if (!VERA) await ctx.route(/tiles\.openfreemap\.org/, (r) => { chieste.ofm++;
      if (mappa === 'giu') return r.abort();
      if (/\/planet$/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/prova/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14, vector_layers: STRATI.map((id) => ({ id, fields: {} })) }) });
      return r.fulfill({ status: 200, contentType: 'application/x-protobuf', body: Buffer.alloc(0) }); });
    const p = await ctx.newPage(), err = []; p.setDefaultTimeout(6000); p.setDefaultNavigationTimeout(30000);
    p.on('pageerror', (e) => err.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|status of 204/.test(m.text())) err.push(m.text().slice(0, 200)); });
    await p.goto(url); await p.waitForTimeout(VERA ? 5000 : 1200);
    return { ctx, p, err, chieste };
  };
  // Accessibilità (axe) sulla schermata o sulla finestra aperta: niente di grave
  const axe = async (p) => { await p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'));
    return p.evaluate(async () => (await axe.run(document.querySelector('dialog[open]') || document)).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 160))); };
  const foto = (p, n) => p.screenshot({ path: `${out}/diretta-${n}.png` });
  const st = (p) => p.evaluate(() => {
    const vis = (s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden'; }, q = (s) => { const e = document.querySelector(s); if (!e || e.offsetParent === null) return null; const r = e.getBoundingClientRect(); return { su: r.top, giu: r.bottom, sx: r.left, dx: r.right }; };
    const segni = [...document.querySelectorAll('.mappa-viva .segno-vivo:not(.segno-io)')], posti = segni.reduce((t, d) => t + (d.classList.contains('segno-gruppo') ? +d.textContent : 1), 0);
    const m = q('#mappa'), nomi = m ? [...document.querySelectorAll('.nome-quartiere')].filter((d) => { const r = d.getBoundingClientRect(); return r.left > m.sx && r.right < m.dx && r.top > m.su && r.bottom < m.giu; }).map((d) => d.textContent) : [];
    const h = document.querySelector('.fumetto-scheda h4'), g = document.querySelector('#gancio-mappa');
    return { vista: document.querySelector('.main').dataset.view, apertura: document.body.classList.contains('apertura'), scena: vis('.scena') || vis('.partenza'), dialogo: (document.querySelector('dialog[open]') || {}).id || '', posti, segni: segni.length, nomi, m, scheda: h ? h.textContent.trim() : '',
      gancio: vis('#gancio-mappa') ? g.querySelector('p').textContent : '', accedi: vis('#gancio-mappa .btn'), zona: SNS.zona(), n: (history.state || {}).n, y: Math.round(scrollY), largo: document.documentElement.scrollWidth - innerWidth, titolo: document.querySelector('#titolo-ris').textContent,
      r: { gancio: q('#gancio-mappa'), moneta: q('#moneta-mappa'), mirino: q('#centra-mappa'), accesso: q('#apri-player'), regole: q('#apri-regole'), citta: q('#altre-citta'), lista: q('.seg'), filtri: q('#apri-filtri'), bussola: q('.viva-bussola') }, posizione: window.__posizione, alto: innerHeight, largh: innerWidth };
  });
  // Tocca un posto singolo mai toccato, scoperto e lontano dai comandi. Restituisce il suo nome
  const tocca = async (p, primo = '') => {
    const s = await p.evaluate((primo) => { const d = [...document.querySelectorAll('.mappa-viva .segno-vivo:not(.segno-gruppo):not(.segno-io)')].find((d) => { if (primo ? d.title !== primo : d.dataset.gia) return false; const r = d.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x > 0 && y > 0 && x < innerWidth && y < innerHeight && d.contains(document.elementFromPoint(x, y)); });
      if (!d) return null; d.dataset.gia = 1; const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, nome: d.title }; }, primo);
    if (!s) return null;
    await p.mouse.click(s.x, s.y); await p.waitForTimeout(350); return s.nome;
  };
  const chiudi = async (p) => { await p.click('.maplibregl-popup-close-button'); await p.waitForTimeout(250); };
  const incrocia = (a, c) => a && c && a.sx < c.dx && c.sx < a.dx && a.su < c.giu && c.su < a.giu;

  const ospite = async (nome, schermo) => {
    const { ctx, p, err } = await apri({ schermo }), t = (m) => `${nome}: ${m}`, tel = schermo !== COMPUTER;
    let s = await st(p); await foto(p, `${nome}-1-apertura`);
    dico(t(`si apre sulla mappa, senza dialogo né finestre, con tutti i posti di Roma (${s.posti} in ${s.segni} segni)`), s.vista === 'mappa' && !s.scena && !s.dialogo && s.posti > 500 && s.zona.mondo === 'roma', s);
    dico(t(`si leggono i quartieri del centro (${s.nomi.length}: ${s.nomi.slice(0, 5).join(', ')}…)`), s.nomi.length >= 5 && s.nomi.includes('Navona'), s.nomi);
    dico(t('la mappa finisce dove finisce lo schermo e ne occupa più di metà; niente scorrimento di lato'), Math.abs(s.m.giu - s.alto) < (tel ? 2 : 30) && s.m.giu - s.m.su > s.alto * 0.58 && s.largo <= 0, { m: s.m, alto: s.alto, largo: s.largo });
    dico(t('ACCEDI, «Visitali tutti e registrati», FILTRI e «Altre città» interi nello schermo, alti almeno 36'), ['accesso', 'regole', 'filtri', 'citta'].every((k) => s.r[k] && s.r[k].sx >= 0 && s.r[k].dx <= s.largh && s.r[k].giu - s.r[k].su >= 35.5), s.r);
    dico(t('gettone e «Dove sono» non finiscono sotto il riquadro né uno sull’altro'), s.r.moneta && s.r.mirino && !incrocia(s.r.gancio, s.r.moneta) && !incrocia(s.r.gancio, s.r.mirino) && !incrocia(s.r.moneta, s.r.mirino) && !incrocia(s.r.mirino, s.r.bussola), s.r);
    dico(t('il riquadro spiega: «' + s.gancio + '», senza pulsante'), s.gancio === `Tocca un posto. I primi ${OSPITI} si aprono subito, poi serve l’account. Fidati.` && !s.accedi, s.gancio);
    dico(t('la posizione non è stata chiesta'), s.posizione === 0, s.posizione);
    if (!VERA) { const a = await axe(p); dico(t('accessibilità dell’apertura: niente di grave'), !a.length, a); }
    if (tel) { // iPhone: la barra di Safari galleggia sopra la pagina. La mappa ci passa dietro, i comandi restano sopra (qui la barra è finta: 90 punti)
      const f = await p.evaluate(async () => { const c = document.querySelector('.map-col'), m = document.querySelector('#mappa'), prima = m.offsetHeight; c.style.setProperty('--fondo', '90px'); m.style.height = prima + 90 + 'px'; await new Promise((r) => setTimeout(r, 400));
        const g = (x) => Math.round(document.querySelector(x).getBoundingClientRect().bottom), o = { alto: innerHeight, mappa: g('#mappa'), comandi: ['#gancio-mappa', '#moneta-mappa', '#centra-mappa', '.viva-zoom', '#mappa .maplibregl-ctrl-attrib'].map(g) }; c.style.removeProperty('--fondo'); m.style.height = ''; await new Promise((r) => setTimeout(r, 400)); return o; });
      dico(t('con la barra di Safari sopra la pagina la mappa arriva in fondo e i comandi restano liberi'), f.mappa >= f.alto + 88 && f.comandi.every((y) => y <= f.alto + 1), f); }
    const visti = [];
    for (let i = 0; i < OSPITI; i++) { const n = await tocca(p); s = await st(p); visti.push([n, s.scheda]); if (!i) { await foto(p, `${nome}-2-scheda`);
      const f = await p.evaluate(() => { const r = document.querySelector('.maplibregl-popup-content').getBoundingClientRect(), m = document.querySelector('#mappa').getBoundingClientRect(); return [r.top - m.top, m.bottom - r.bottom, r.left, innerWidth - r.right].map(Math.round); });
      dico(t('la scheda sta tutta dentro la mappa'), f.every((v) => v >= 0), f); } await chiudi(p); }
    dico(t(`le schede dei primi ${OSPITI} posti si aprono`), visti.every(([a, c]) => a && a === c), visti);
    await tocca(p); s = await st(p);
    dico(t('dal posto dopo, l’invito: «' + s.gancio + '» con il pulsante, e nessuna scheda'), !s.scheda && s.gancio === 'Ne conosco altri a Roma. Entra e te li apro tutti, fidati.' && s.accedi && s.n === 0, s);
    dico(t('…e gettone e «Dove sono» restano scoperti anche col riquadro più alto'), !incrocia(s.r.gancio, s.r.moneta) && !incrocia(s.r.gancio, s.r.mirino) && !incrocia(s.r.mirino, s.r.bussola), s.r);
    await p.waitForTimeout(VERA ? 1600 : 0); await foto(p, `${nome}-3-invito`);
    // riaprire un posto già visto non conta: si torna alla zona di partenza così il segno è di nuovo sullo schermo
    const rivisto = await p.evaluate((n) => { const d = [...document.querySelectorAll('.mappa-viva .segno-vivo')].find((x) => x.title === n); if (d) d.click(); return !!d; }, visti[0][0]); await p.waitForTimeout(350); s = await st(p);
    dico(t('un posto già visto si riapre'), rivisto && s.scheda === visti[0][0], { rivisto, s: s.scheda, v: visti[0] }); await chiudi(p);
    await p.click('#apri-regole'); await p.waitForTimeout(300); s = await st(p);
    const menu = await p.evaluate(() => { const d = document.querySelector('#dlg-menu'); return { riga: document.querySelector('#apri-regole b').innerText.trim(), entra: !!d.querySelector('#menu-accedi').offsetParent, sopra: document.querySelector('#moneta-mappa small').textContent, voci: [...d.querySelectorAll('.menu button')].filter((e) => e.offsetParent).map((e) => e.querySelector('.voce').textContent.trim()), regole: d.querySelectorAll('.coin-regole li').length, passi: d.querySelectorAll('ol li').length, posizione: /posizione/i.test(d.querySelector('.privacy').textContent) }; });
    dico(t(`«${menu.riga}»: come si gioca, il pulsante per entrare, tutte le regole, e ${menu.voci.join(', ')}`), s.dialogo === 'dlg-menu' && menu.regole >= 6 && menu.entra && /^VISITALI TUTTI E REGISTRATI/.test(menu.riga) && menu.sopra === 'POSTO A CASO' && menu.passi === 3 && menu.posizione && ['CLASSIFICA', 'PLAYER 1', 'OFFRI UN CAFFÈ'].every((v) => menu.voci.includes(v)) && !menu.voci.includes('INSERISCI GETTONE'), menu);
    await foto(p, `${nome}-4-regole`);
    if (!VERA) { const a = await axe(p); dico(t('accessibilità del menu: niente di grave'), !a.length, a); }
    await p.click('#m-player'); await p.waitForTimeout(400); s = await st(p); dico(t('PLAYER dal menu apre l’accesso, e chiuso quello si è di nuovo sulla mappa'), s.dialogo === 'player', s.dialogo);
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    await p.click('#altre-citta'); await p.waitForTimeout(350); s = await st(p); await foto(p, `${nome}-5-citta`);
    dico(t('«Altre città» apre i FILTRI sulla zona'), s.dialogo === 'dlg-filtri' && await p.evaluate(() => { const r = document.querySelector('#fil-mondo').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight / 2; }), s.dialogo);
    await p.click('[data-fil-mondo="napoli"]'); await p.click('#filtri-ok'); await p.waitForTimeout(VERA ? 2500 : 400); s = await st(p); await foto(p, `${nome}-6-napoli`);
    dico(t('scelta Napoli: la mappa ci va, in alto c’è la zona, l’invito dice «a Napoli»'), s.zona.mondo === 'napoli' && /Napoli/.test(s.titolo) && /^Ne conosco altri a Napoli\./.test(s.gancio) && !s.apertura && (!tel || s.y === 0) && s.largo <= 0 && s.vista === 'mappa', s);
    if (tel) dico(t('fuori dall’apertura le regole restano a un tocco, nel menu in alto'), await p.evaluate(() => { const e = document.querySelector('#apri-menu'), r = e.getBoundingClientRect(); return !!e.offsetParent && r.right <= innerWidth && r.width >= 44; }));
    dico(t('nessun errore'), err.length === 0, err); await ctx.close();
  };

  const flusso = async () => {
    let { ctx, p, err } = await apri(), s;
    // Indietro del telefono
    await tocca(p); await p.goBack(); await p.waitForTimeout(350); s = await st(p);
    dico('INDIETRO con una scheda aperta la chiude, e si resta sul sito', !s.scheda && s.n === 0 && s.vista === 'mappa', s);
    await p.click('.seg button[data-view="lista"]'); await p.waitForTimeout(300); s = await st(p);
    const l = await p.evaluate(() => ({ schede: document.querySelectorAll('#cards .card').length, muro: (document.querySelector('#muro') || {}).textContent || '' }));
    dico(`LISTA: i primi ${OSPITI} posti e poi il muro`, s.vista === 'lista' && l.schede === OSPITI && /POSTI DA SBLOCCARE/.test(l.muro), l);
    await p.goBack(); await p.waitForTimeout(350); s = await st(p); dico('INDIETRO dalla lista torna alla mappa d’apertura', s.vista === 'mappa' && s.apertura && s.y === 0, s);
    // dalla lista alla mappa: il posto è già stato letto per intero, non consuma le schede
    await p.click('.seg button[data-view="lista"]'); await p.waitForTimeout(250); await p.click('#cards [data-mappa]'); await p.waitForTimeout(400); s = await st(p);
    dico('dal nome nella LISTA alla sua scheda sulla mappa', s.vista === 'mappa' && !!s.scheda, s); await p.goBack(); await p.waitForTimeout(300); s = await st(p); dico('…INDIETRO chiude la scheda e resta la mappa', !s.scheda && s.vista === 'mappa', s);
    // il gettone ha il suo limite e non consuma le schede
    await p.click('#moneta-mappa'); await p.waitForTimeout(500); s = await st(p); const uscito = await p.evaluate(() => document.querySelector('#rullo').textContent); dico('gettone: pesca subito', s.dialogo === 'dlg-gettone' && !!uscito, s.dialogo);
    await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(350); s = await st(p); dico('chiuso il gettone, la mappa è sul posto pescato con la sua scheda', s.scheda === uscito, { s: s.scheda, uscito });
    await p.goBack(); await p.waitForTimeout(350); s = await st(p); dico('…e INDIETRO la chiude senza uscire dal sito', !s.scheda && s.vista === 'mappa', s);
    // RESTART
    await p.click('#apri-filtri'); await p.waitForTimeout(250); await p.click('[data-fil-mondo="torino"]'); await p.click('#filtri-ok'); await p.waitForTimeout(400);
    await p.click('.bar [data-restart]'); await p.waitForTimeout(400); s = await st(p);
    dico('RESTART torna alla mappa d’apertura sul centro di Roma, non alla vecchia schermata', s.apertura && s.vista === 'mappa' && !s.scena && s.zona.mondo === 'roma' && s.nomi.includes('Navona') && s.y === 0, s);
    // tre schede con la zona scelta: l'invito nomina il quartiere
    await p.click('#apri-filtri'); await p.waitForTimeout(250); await p.click('#fil-livello-apri'); await p.click('[data-fil-livello="Testaccio"]'); await p.click('#filtri-ok'); await p.waitForTimeout(500);
    for (let i = 0; i <= OSPITI; i++) { const n = await tocca(p); if ((await st(p)).scheda) await chiudi(p); else if (n) break; }
    s = await st(p); dico('finite le schede in un quartiere: «' + s.gancio + '»', s.gancio === 'Ne conosco altri, zona Testaccio. Entra e te li apro tutti, fidati.', s.gancio);
    dico('il conto non si salva nel browser', await p.evaluate(() => Object.keys(localStorage).every((k) => /^sns-(termini|sessione)/.test(k))), 0);
    dico('giro completo: nessun errore', err.length === 0, err); await ctx.close();
    // Dove sono
    ({ ctx, p, err } = await apri()); await p.click('#centra-mappa'); await p.waitForTimeout(900); s = await st(p); await foto(p, 'dove-sono');
    dico('«Dove sono»: solo adesso chiede la posizione, e mostra i posti qui intorno («' + s.titolo + '»)', s.posizione > 0 && s.titolo === 'Vicino a te' && s.vista === 'mappa' && await p.evaluate(() => !!document.querySelector('.segno-io')), s); await ctx.close();
    ({ ctx, p, err } = await apri({ dove: { latitude: 40.8518, longitude: 14.2681 } })); await p.click('#centra-mappa'); await p.waitForTimeout(900); s = await st(p);
    dico('«Dove sono» da Napoli porta a Napoli', s.zona.mondo === 'napoli' && s.titolo === 'Vicino a te', s); await ctx.close();
    ({ ctx, p, err } = await apri({ permesso: false })); await p.click('#centra-mappa'); await p.waitForTimeout(900); s = await st(p);
    dico('posizione negata: spiega come riaccenderla, e «Scelgo io la zona» porta ai FILTRI', s.dialogo === 'dlg-posizione', s); await p.click('#pos-corpo [data-pos="no"]'); await p.waitForTimeout(400); s = await st(p); dico('…FILTRI aperti sulla mappa', s.dialogo === 'dlg-filtri' && s.vista === 'mappa', s); await ctx.close();
    ({ ctx, p, err } = await apri()); await p.click('#altre-citta'); await p.click('[data-fil-mondo="milano"]'); await p.click('#filtri-ok'); await p.waitForTimeout(300); await p.click('#centra-mappa'); await p.waitForTimeout(900); s = await st(p);
    dico('«Dove sono» da Roma con scelta Milano: niente mappa vuota, si passa ai posti intorno', s.zona.mondo === 'roma' && s.titolo === 'Vicino a te' && s.posti > 100, s); await ctx.close();
    // Link in arrivo
    const id = await (async () => { const { ctx, p } = await apri(); const x = await p.evaluate(() => { const y = SNS.DATA.find((d) => d.m === 'napoli'); return { id: y.id, n: y.n }; }); await ctx.close(); return x; })();
    ({ ctx, p, err } = await apri({ url: URL_D + '&posto=' + encodeURIComponent(id.id) })); s = await st(p); const inv = await p.evaluate(() => (document.querySelector('#inv-corpo .rullo') || {}).textContent);
    dico('un link con ?posto= apre prima l’invito', s.dialogo === 'dlg-invito' && inv === id.n, { d: s.dialogo, inv, id });
    await p.click('[data-inv="mappa"]'); await p.waitForTimeout(500); s = await st(p); dico('…e «Vedi sulla mappa» mostra quel posto anche da ospite, senza consumare le schede', s.scheda === id.n, s); await chiudi(p); s = await st(p); dico('…il riquadro dice ancora «Tocca un posto»', /^Tocca un posto\./.test(s.gancio), s.gancio); await ctx.close();
    ({ ctx, p, err } = await apri({ url: URL_D + '&quartiere=Trastevere' })); s = await st(p); dico('un link con ?quartiere= apre su quel quartiere', s.zona.livello === 'Trastevere' && s.titolo === 'Trastevere' && s.vista === 'mappa', s); await ctx.close();
    // Termini
    let c; ({ ctx, p, err, chieste: c } = await apri({ termini: false })); s = await st(p); const prima = c.ofm; await foto(p, 'termini');
    dico('prima visita: i termini vanno accettati, e fino ad allora OpenFreeMap non viene chiamata', s.dialogo === 'dlg-termini' && (VERA || prima === 0), { d: s.dialogo, prima }); await p.click('#termini-ok'); await p.waitForTimeout(1200); s = await st(p); dico('…accettati, la mappa arriva', !s.dialogo && s.posti > 500 && (VERA || c.ofm > 0), s); await ctx.close();
    // Interruttore spento
    if (/^\s*diretta:\s*true/m.test(cfg)) { ({ ctx, p, err } = await apri({ url: BASE })); s = await st(p); dico('per tutti: anche senza niente nell’indirizzo si apre sulla mappa, e la pagina è mostrata', s.apertura && !s.scena && s.posti > 500 && !await p.evaluate(() => document.documentElement.classList.contains('apre')), s); await ctx.close(); }
    global.SNS_DIRETTA_SPENTA = true; ({ ctx, p, err } = await apri({ url: BASE })); global.SNS_DIRETTA_SPENTA = false; s = await st(p);
    dico('a interruttore spento: la schermata di sempre, e niente dei pulsanti nuovi', s.scena && await p.evaluate(() => !document.body.classList.contains('diretta') && !document.querySelector('#dlg-menu, #apri-menu, #altre-citta, #apri-regole') && document.querySelector('.hud #apri-player') && document.querySelector('#centra-mappa').textContent.trim() === '') === true, s); await ctx.close();
  };

  const iscritto = async (nome, schermo) => {
    const { ctx, p, err } = await apri({ schermo, iscritto: true }), t = (m) => `iscritto, ${nome}: ${m}`; let s = await st(p); await foto(p, `iscritto-${nome}`);
    const q = await p.evaluate(() => { const v = (x) => { const e = document.querySelector(x); return !!e && !!e.offsetParent && e.getClientRects().length > 0; }; return { nick: document.querySelector('#nick').textContent, nome: v('#nick'), frase: v('#motto') && document.querySelector('#motto').innerText, coin: v('#apri-coin') && document.querySelector('#apri-coin').innerText.replace(/\s+/g, ' ').trim(), registrati: v('#apri-regole .da-ospite'), tasto: document.querySelector('#apri-player').textContent }; });
    dico(t(`tutti i posti, nessun riquadro; «${q.frase}», «${q.nick}», «${q.coin}» e ${q.tasto}`), s.posti > 500 && !s.gancio && /^PROVA/.test(q.nick) && q.nome && /campare/.test(q.frase) && q.coin === 'COIN 000120' && !q.registrati && q.tasto === 'PLAYER' && s.largo <= 0 && !s.dialogo, { s, q });
    let n = 0; for (let i = 0; i < OSPITI + 2; i++) { const x = await tocca(p); if (x && (await st(p)).scheda === x) n++; await chiudi(p); }
    dico(t(`le schede si aprono senza limite (${n})`), n === OSPITI + 2, n); dico(t('nessun errore'), err.length === 0, err); await ctx.close();
  };

  const riserva = async () => {   // OpenFreeMap non risponde: disegno di Roma, stesse regole
    const { ctx, p, err } = await apri({ mappa: 'giu' }); await p.waitForTimeout(800);
    const giro = []; for (let i = 0; i <= OSPITI; i++) {
      const s = await p.evaluate(() => { const d = [...document.querySelectorAll('#mappa .leaflet-marker-pane .pin:not(.gruppo):not(.io)')].map((e) => e.closest('.leaflet-marker-icon')).find((d) => { if (d.dataset.gia) return false; const r = d.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return d.contains(document.elementFromPoint(x, y)); }); if (!d) return null; d.dataset.gia = 1; const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, n: d.title }; });
      if (!s) { giro.push(null); break; } await p.mouse.click(s.x, s.y); await p.waitForTimeout(400);
      giro.push(await p.evaluate(() => (document.querySelector('.leaflet-popup h4') || {}).textContent || document.querySelector('#gancio-mappa p').textContent)); const x = await p.$('.leaflet-popup-close-button'); if (x) await x.click(); await p.waitForTimeout(250); }
    await foto(p, 'riserva'); dico(`mappa di riserva: ${OSPITI} schede e poi l’invito`, giro.length === OSPITI + 1 && giro.slice(0, OSPITI).every((g) => g && !/^Ne conosco/.test(g)) && /^Ne conosco altri/.test(giro[OSPITI]), giro);
    dico('mappa di riserva: nessun errore', err.length === 0, err); await ctx.close();
  };
  // La mappa si vede bene a ogni misura: abbastanza grande, con i comandi interi e staccati; con le tessere vere anche il
  // disegno sotto (fiume e strade), non un fondo vuoto
  const misura = async (w, h) => {
    const { ctx, p, err } = await apri({ schermo: { viewport: { width: w, height: h }, hasTouch: w < 961, isMobile: w < 961 } }); const s = await st(p), r = s.r, dentro = (q) => q && q.sx >= 0 && q.dx <= s.largh + 1 && q.giu <= h + 1;
    await foto(p, `misura-${w}x${h}`); const visibile = Math.min(h, s.m.giu) - s.m.su;
    dico(`${w}×${h}: mappa visibile per ${Math.round(visibile / h * 100)}% dell’altezza, comandi interi e staccati`, visibile >= h * 0.5 && s.largo <= 0 && [r.moneta, r.mirino, r.gancio, r.filtri, r.citta].every(dentro) && r.mirino.su >= s.m.su && ![[r.gancio, r.moneta], [r.gancio, r.mirino], [r.moneta, r.mirino], [r.mirino, r.bussola]].some(([a, c]) => incrocia(a, c)) && !err.length, { visibile, r, m: s.m, largo: s.largo, err });
    const f = await p.evaluate(() => { const m = document.querySelector('#motto'), r = document.createRange(); r.selectNodeContents(m); const t = r.getBoundingClientRect(), a = document.querySelector('#apri-player').getBoundingClientRect(); return { visto: !!m.offsetParent, righe: r.getClientRects().length && Math.round(t.height), testo: Math.round(t.right), accedi: Math.round(a.left), su: a.top < t.bottom && a.bottom > t.top }; });
    if (h > 500) dico(`${w}×${h}: la frase sotto RISTOMAT sta su una riga e non tocca ACCEDI`, f.visto && f.righe < 34 && (!f.su || f.testo <= f.accedi - 4), f);
    if (VERA) { const png = (await p.locator('.mappa-viva').screenshot({ scale: 'css' })).toString('base64');
      const q = await p.evaluate(async (d) => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const a = x.getImageData(0, 0, c.width, c.height).data; let blu = 0, vie = 0; for (let k = 0; k < a.length; k += 4) { const [R, G, B] = [a[k], a[k + 1], a[k + 2]]; if (Math.abs(R - 130) < 12 && Math.abs(G - 177) < 12 && Math.abs(B - 211) < 12) blu++; else if (R > 180 && R < 232 && R - B > 20 && R > G) vie++; } return { fiume: +(blu * 400 / a.length).toFixed(1), vie: +(vie * 400 / a.length).toFixed(1) }; }, png);
      dico(`${w}×${h}: mappa vera disegnata (fiume ${q.fiume}%, strade ${q.vie}%)`, q.fiume > 0.5 && q.vie > 3, q); }
    await ctx.close();
  };
  const MISURE = [[320, 568], [360, 640], [375, 667], [412, 915], [430, 932], [740, 360], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]];
  const giri = { ospite: () => [ospite('piccolo', PICCOLO), ospite('normale', NORMALE), ospite('computer', COMPUTER)], flusso: () => [flusso()], iscritto: () => [iscritto('piccolo', PICCOLO), iscritto('normale', NORMALE), iscritto('computer', COMPUTER)], riserva: () => [riserva()], misure: () => [(async () => { for (const [w, h] of MISURE.slice(0, 5)) await misura(w, h); })(), (async () => { for (const [w, h] of MISURE.slice(5)) await misura(w, h); })()] };
  const esiti = [];
  for (const [n, g] of Object.entries(giri)) if (!solo || solo === n) esiti.push(...await Promise.allSettled(g()));
  esiti.filter((e) => e.status === 'rejected').forEach((e) => dico('la prova arriva in fondo', false, String(e.reason).slice(0, 400)));
  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exit(ko ? 1 : 0);
})();
