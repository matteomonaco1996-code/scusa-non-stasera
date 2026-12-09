// Con la configurazione VERA del sito: che cosa parte verso il database, e che cosa no. Le chiamate vengono
// fermate qui (rispondono 204): al database vero non arriva niente.   node conta-vero.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = process.argv[3] || 'http://localhost:8765/index.html';
const DB = 'https://swjaorxphkfigqwgonqq.supabase.co', CHIAVE = 'sb_publishable_3EsKTwbvVzq_pFRbQ6WFdg_l8wpWMd9';
global.SNS_CONTO_VERO = true;   // vedi prove/finto-db.js: questa prova vuole config.js così com'è
const ok = [], ko = [];
const check = (n, c, x) => (c ? ok : ko).push(n + (x !== undefined ? ' → ' + JSON.stringify(x) : ''));
(async () => {
  const b = await chromium.launch();
  const nuovo = async ({ termini = true, gpc = false, url = BASE } = {}) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    await ctx.addInitScript(([t, g]) => { try { if (t) localStorage.setItem('sns-termini', '1.3'); localStorage.setItem('sns-posizione', 'no'); } catch (e) {} if (g) Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true }); }, [termini, gpc]);
    const chiamate = [];
    await ctx.route(/google\.com|paypal\./, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>esterno</title>' }));
    await ctx.route(/^https:\/\/[a-z0-9-]+\.supabase\.co\//, (r) => { const q = r.request(); let corpo = null; try { corpo = JSON.parse(q.postData() || 'null'); } catch (e) {} chiamate.push({ url: q.url(), metodo: q.method(), h: q.headers(), corpo }); r.fulfill({ status: 204, body: '' }); });
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 200)); });
    await p.goto(url); await p.waitForTimeout(900);
    const eventi = () => chiamate.filter((c) => /\/rpc\/conta$/.test(c.url)).flatMap((c) => (c.corpo && c.corpo.p_eventi) || []);
    const zone = () => chiamate.filter((c) => /\/rpc\/conta_livello$/.test(c.url)).map((c) => c.corpo && c.corpo.p_livello);
    return { ctx, p, err, chiamate, eventi, zone };
  };

  // ===== la pagina principale =====
  let { ctx, p, err, chiamate, eventi, zone } = await nuovo();
  const cfg = await p.evaluate(() => ({ url: window.SNS_CONFIG.supabaseUrl, key: window.SNS_CONFIG.supabaseKey, conto: window.SNS_CONFIG.conto, statistiche: window.SNS_CONFIG.statistiche, comitive: window.SNS_CONFIG.comitive }));
  // Gli account: spenti (false), in prova (solo con ?conto=prova) oppure aperti a tutti (true). La prova segue config.js.
  const APERTO = cfg.conto === true;
  check('configurazione: database vero, chiave pubblica, comitive spente; account ' + (APERTO ? 'aperti a tutti (conto: true)' : 'spenti per il pubblico (false, oppure "prova": solo con ?conto=prova)'), cfg.url === DB && cfg.key === CHIAVE && (cfg.conto === false || cfg.conto === 'prova' || cfg.conto === true) && cfg.statistiche === true && cfg.comitive === false, cfg);
  check('la chiave nel sito è quella pubblica (non una chiave segreta)', /^sb_publishable_/.test(cfg.key) && !/secret|service_role/.test(cfg.key));
  check('all’apertura parte la visita con la provenienza', JSON.stringify(eventi()) === JSON.stringify(['visita', 'da_diretto']), eventi());
  const c0 = chiamate.find((c) => /\/rpc\/conta$/.test(c.url)) || {};
  // Con gli account aperti a tutti il sito legge anche le medie dei voti dei posti: dati pubblici, letti in modo anonimo
  const voti = (c) => APERTO && c.metodo === 'GET' && c.url === DB + '/rest/v1/valutazioni?select=luogo%2Cn%2Cmedia';
  check('la chiamata va solo alla funzione che conta, del progetto giusto' + (APERTO ? ' (più la lettura delle medie dei voti)' : ''), chiamate.every((c) => (c.url === DB + '/rest/v1/rpc/conta' && c.metodo === 'POST') || voti(c)), chiamate.map((c) => c.metodo + ' ' + c.url));
  if (APERTO) {
    const cv = chiamate.find(voti) || {};
    check('la lettura delle medie dei voti è anonima: solo la chiave pubblica, niente cookie, niente accesso personale', !!cv.h && cv.h.apikey === CHIAVE && !cv.h.cookie && (!cv.h.authorization || cv.h.authorization === 'Bearer ' + CHIAVE) && cv.corpo === null, cv.h && { apikey: cv.h.apikey, cookie: cv.h.cookie, authorization: cv.h.authorization });
    check('chi non è entrato non parla con il servizio di accesso', chiamate.every((c) => !/\/auth\//.test(c.url)), chiamate.map((c) => c.url));
  }
  check('all’apertura non parte nessun quartiere', zone().length === 0, zone());
  check('chiamata anonima: solo la chiave pubblica; niente cookie, niente accesso personale', c0.h && c0.h.apikey === CHIAVE && !c0.h.cookie && !c0.h.authorization, c0.h && { apikey: c0.h.apikey, cookie: c0.h.cookie, authorization: c0.h.authorization });
  check('nel corpo c’è solo l’elenco degli eventi', c0.corpo && Object.keys(c0.corpo).join() === 'p_eventi', c0.corpo);
  if (APERTO) {
    check('account aperti a tutti: chi arriva vede ACCEDI e i Coin, ed è un ospite (non è entrato nessuno)', await p.evaluate(() => !document.body.classList.contains('senza-conto') && getComputedStyle(document.querySelector('#apri-player')).display !== 'none' && document.querySelector('#nick').textContent === 'OSPITE'));
    check('la libreria degli account arriva dal sito stesso, non da un altro server', await p.evaluate(() => { const s = [...document.scripts].filter((x) => /supabase/.test(x.src)); return !!window.supabase && s.length === 1 && new URL(s[0].src).origin === location.origin; }));
  } else {
    check('senza ?conto=prova nell’indirizzo gli account non si vedono: niente PLAYER 1, niente ACCEDI, niente Coin', await p.evaluate(() => document.body.classList.contains('senza-conto') && [...document.querySelectorAll('.solo-conto')].every((e) => getComputedStyle(e).display === 'none')));
    check('la libreria degli account non viene nemmeno scaricata', await p.evaluate(() => !window.supabase && ![...document.scripts].some((s) => /supabase/.test(s.src))));
  }
  // i tocchi principali
  await p.evaluate(() => document.querySelector('#mondi [data-mondo="roma"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#powerups [data-voglia="pizza"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#livelli .level[data-livello]:not([disabled]):not([data-livello=""])').click()); await p.waitForTimeout(400);
  check('scelta del livello → «livello»', eventi().filter((e) => e === 'livello').length === 1, eventi());
  const scelto = await p.evaluate(() => document.querySelector('#titolo-ris').textContent);
  check('…e parte anche QUALE quartiere: «' + scelto + '», una volta sola', JSON.stringify(zone()) === JSON.stringify([scelto]), zone());
  const cz = chiamate.find((c) => /conta_livello$/.test(c.url)) || {};
  check('la chiamata del quartiere è anonima come le altre e porta solo il nome', cz.metodo === 'POST' && cz.h && cz.h.apikey === CHIAVE && !cz.h.cookie && !cz.h.authorization && Object.keys(cz.corpo || {}).join() === 'p_livello', cz.corpo);
  await p.click('#gettone'); await p.waitForTimeout(700);
  check('gettone → «gettone»', eventi().filter((e) => e === 'gettone').length === 1, eventi());
  await p.locator('#get-esito a[href^="https://www.google.com/maps/dir/"]').click(); await p.waitForTimeout(300);
  check('Portami lì → «portami» (non ancora «vai»)', eventi().includes('portami') && !eventi().includes('vai'), eventi());
  const [mp] = await Promise.all([ctx.waitForEvent('page'), p.click('#vai-ora')]); await mp.close(); await p.bringToFront(); await p.waitForTimeout(700);
  check('Vai al posto → «vai»', eventi().filter((e) => e === 'vai').length === 1, eventi());
  const ammessi = ['visita','termini_ok','da_diretto','da_google','da_instagram','da_facebook','da_whatsapp','da_tiktok','da_telegram','da_qr','da_volantino','da_amici','da_altro','start','posizione_si','posizione_no','posizione_bloccata','posizione_rifiutata','posizione_persa','app_visita','app_posizione_si','app_posizione_no','livello','powerup','filtri','gettone','portami','vai','maps','dona_apri','dona_1','dona_2','dona_5','dona_altro','invito_apri','invito_manda','invito_arriva','invito_si','invito_no','invito_altro','invito_risposta'];
  check('ogni evento mandato è tra quelli che il database accetta', eventi().every((e) => ammessi.includes(e)), eventi().filter((e) => !ammessi.includes(e)));
  check('in tutto il giro nessuna chiamata diversa dai due contatori' + (APERTO ? ' e dalla lettura delle medie dei voti, fatta una volta sola' : ''), chiamate.every((c) => /\/rest\/v1\/rpc\/conta(_livello)?$/.test(c.url) || voti(c)) && chiamate.filter(voti).length <= 1, chiamate.map((c) => c.url).filter((u) => !/rpc\/conta(_livello)?$/.test(u)));
  // «Tutta Roma», una città con un livello solo, una località fuori porta
  await p.click('#dlg-vai [data-chiudi]').catch(() => {}); await p.click('#dlg-gettone [data-chiudi]').catch(() => {}); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('#livelli .level[data-livello=""]').click()); await p.waitForTimeout(300);
  check('«Tutta Roma» conta come zona', zone().slice(-1)[0] === 'Tutta Roma', zone());
  await p.evaluate(() => document.querySelector('#mondi [data-mondo="firenze"]').click()); await p.waitForTimeout(300);
  check('Firenze (un livello solo): scegliere il mondo conta «Tutta Firenze»', zone().slice(-1)[0] === 'Tutta Firenze', zone());
  await p.evaluate(() => document.querySelector('#mondi [data-mondo="fuori"]').click()); await p.waitForTimeout(300);
  const nZone = zone().length;
  check('Fuori porta: scegliere il mondo non conta ancora nessuna zona', zone().length === nZone && zone().slice(-1)[0] === 'Tutta Firenze', zone());
  await p.evaluate(() => document.querySelector('#livelli [data-livello="Tivoli"]').click()); await p.waitForTimeout(300);
  check('…la località sì: «Tivoli»', zone().slice(-1)[0] === 'Tivoli', zone());
  check('pagina principale: nessun errore', err.length === 0, err);
  await ctx.close();

  // ===== provenienza e «non tracciare» =====
  ({ ctx, p, err, chiamate, eventi, zone } = await nuovo({ url: BASE + '?da=instagram' }));
  check('?da=instagram → «da_instagram»', JSON.stringify(eventi()) === JSON.stringify(['visita', 'da_instagram']), eventi());
  await ctx.close();
  ({ ctx, p, err, chiamate, eventi, zone } = await nuovo({ gpc: true }));
  await p.evaluate(() => document.querySelector('#livelli [data-livello="Trastevere"]').click()); await p.waitForTimeout(300);
  await p.click('#gettone').catch(() => {}); await p.waitForTimeout(400);
  check('chi ha acceso «non tracciare» non viene contato: nessuna chiamata' + (APERTO ? ' ai contatori (resta la lettura delle medie dei voti)' : ''), chiamate.filter((c) => !voti(c)).length === 0 && chiamate.filter(voti).length <= 1, chiamate.map((c) => c.url));
  await ctx.close();

  // ===== la pagina di monitoraggio =====
  ({ ctx, p, err, chiamate, eventi, zone } = await nuovo({ url: BASE.replace(/index\.html$/, '').replace(/\/?$/, '/') + 'statistiche.html' }));
  await p.waitForTimeout(800);
  const st = await p.evaluate(() => ({ titolo: (document.querySelector('#stato h2') || {}).textContent, email: !!document.querySelector('#a-email'), cruscotto: document.querySelector('#cruscotto') ? document.querySelector('#cruscotto').hidden : null, testo: document.querySelector('#stato') ? document.querySelector('#stato').innerText.slice(0, 160) : '' }));
  check('monitoraggio: non dice più «Non ancora attiva», chiede l’email per entrare', st.titolo === 'Entra' && st.email && st.cruscotto === true, st);
  check('monitoraggio: senza accesso non mostra nessun numero', !/\d{2,}/.test(st.testo), st.testo);
  check('monitoraggio: prima dell’accesso non conta nulla e non chiede dati al database', eventi().length === 0 && chiamate.every((c) => !/rpc\/statistiche/.test(c.url)), chiamate.map((c) => c.url));
  await p.screenshot({ path: out + '/monitoraggio-entra.png' });
  check('monitoraggio: nessun errore', err.length === 0, err);
  await ctx.close();

  await b.close();
  console.log(ok.length + ' ok, ' + ko.length + ' falliti'); ko.forEach((x) => console.log('FALLITO: ' + x.slice(0, 500)));
})();
