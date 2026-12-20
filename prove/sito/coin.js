// Account e Coin dall'inizio alla fine: accesso con il codice, registrazione, check-in, Coin, recensione, classifica,
// esporta ed elimina; e il muro dell'accesso (config.js → ospiti): senza accesso solo i primi posti e niente mappa.
// Al posto di Supabase c'è un Postgres in memoria (PGlite) con le regole vere di supabase/schema.sql,
// e un finto servizio di accesso che accetta il codice 123456.   node coin.js [cartella foto]
const { chromium, devices } = require('playwright');
const fs = require('fs');
const REPO = require('path').resolve(__dirname, '..', '..'), BASE = 'http://localhost:8765/';
// In prova (config.js → conto: "prova") gli account si accendono solo con ?conto=prova in fondo all'indirizzo; aperti a
// tutti (conto: true) si vedono sempre. La prova segue quello che c'è scritto in config.js, e lo vuole così com'è:
const PROVA = /^\s*conto:\s*"prova"/m.test(fs.readFileSync(REPO + '/config.js', 'utf8'));
const CON = BASE + (PROVA ? '?conto=prova' : ''), SPENTO = PROVA ? 'senza ?conto=prova' : 'con conto: false in config.js';
global.SNS_CONTO_VERO = true;   // vedi prove/finto-db.js: senza questa riga la copia locale avrebbe gli account spenti
// Le versioni dei documenti che la registrazione deve salvare: quelle scritte in config.js
const VERSIONI = ['versioneTermini', 'versionePrivacy'].map((k) => (fs.readFileSync(REPO + '/config.js', 'utf8').match(new RegExp(k + ':\\s*"([^"]+)"')) || [])[1]);
const FOTO = process.argv[2] || process.env.PROVE_FOTO || require('os').tmpdir();
const PG = '@electric-sql/pglite';
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
const UID = '11111111-1111-4111-8111-111111111111', EMAIL = 'prova@example.com', CHIUSO = 'chiuso@example.com', CODICE = '123456';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

(async () => {
  // ---------- Il database, con le regole vere ----------
  const { PGlite } = await import(PG);
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  for (const f of ['schema.sql', 'luoghi.sql']) await db.exec(fs.readFileSync(`${REPO}/supabase/${f}`, 'utf8'));
  let coda = Promise.resolve();
  // Una richiesta alla volta, nel ruolo giusto: chi ha fatto l'accesso è "authenticated", gli altri "anon"
  const come = (uid, testo, valori = []) => (coda = coda.then(async () => {
    await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`); await db.query(`select set_config('test.uid', $1, false)`, [uid || '']);
    try { return { ok: true, righe: (await db.query(testo, valori)).rows }; }
    catch (e) { return { ok: false, code: e.code, message: e.message }; }
    finally { await db.exec('reset role'); }
  }));
  const sql = (s, v) => (coda = coda.then(() => db.query(s, v))).then((r) => r.rows);

  // ---------- Il finto Supabase ----------
  const adesso = () => Math.floor(Date.now() / 1000);
  const gettone = () => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, iat: adesso(), exp: adesso() + 3600 })}.firma`;
  const utente = () => ({ id: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, email_confirmed_at: new Date().toISOString(), app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  const sessione = () => ({ access_token: gettone(), token_type: 'bearer', expires_in: 3600, expires_at: adesso() + 3600, refresh_token: 'rinnovo', user: utente() });
  const eventi = [], chiamate = [], posta = [], rotto = { profili: false };
  const quante = (e) => eventi.filter((x) => x === e).length;   // quante volte è stato contato un evento
  const finto = async (route) => {
    const q = route.request(), u = new URL(q.url()), via = u.pathname.replace(/\/+/g, '/'), m = q.method();
    let corpo = {}; try { corpo = JSON.parse(q.postData() || '{}'); } catch (e) { /* senza corpo */ }
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    const vuoto = (status = 204) => route.fulfill({ status, body: '' });
    const errore = (r) => json({ code: r.code, message: r.message, details: null, hint: null }, r.code === '42501' ? 403 : r.code === '23505' ? 409 : 400);
    const uid = /^Bearer ey/.test(q.headers().authorization || '') ? UID : '';   // il gettone dell'accesso comincia con "ey", la chiave pubblica no
    const eq = (nome) => (u.searchParams.get(nome) || '').replace(/^eq\./, '');
    // --- accesso ---
    if (via === '/auth/v1/otp') {
      // se le iscrizioni vengono richiuse (regola solo_amministratori, il freno d'emergenza di supabase/accesso_monitoraggio.sql)
      // il database vero rifiuta così ogni nuovo utente: qui lo si imita con un indirizzo apposta
      if (corpo.email === CHIUSO) return json({ code: 500, error_code: 'unexpected_failure', msg: 'Database error saving new user' }, 500);
      posta.push({ email: corpo.email, crea: corpo.create_user, torna: u.searchParams.get('redirect_to') }); return json({});
    }
    if (via === '/auth/v1/verify') {
      if (corpo.token !== CODICE) return json({ code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403);
      await sql(`insert into auth.users (id, email, email_confirmed_at, last_sign_in_at) values ($1, $2, now(), now()) on conflict (id) do update set last_sign_in_at = now()`, [UID, EMAIL]);
      return json(sessione());
    }
    if (via === '/auth/v1/token') return json(sessione());
    if (via === '/auth/v1/user') return json(utente());
    if (via === '/auth/v1/logout') return vuoto();
    // --- funzioni ---
    if (via.startsWith('/rest/v1/rpc/')) {
      const fn = via.split('/rpc/')[1].replace(/[^a-z_]/g, '');
      if (fn === 'conta' || fn === 'conta_livello') { eventi.push(...(corpo.p_eventi || [])); return vuoto(); }
      chiamate.push(fn);
      const k = Object.keys(corpo), arg = k.map((n, i) => `${n.replace(/[^a-z_]/g, '')} => $${i + 1}`).join(', '), val = k.map((n) => corpo[n]);
      const r = fn === 'classifica' ? await come(uid, `select * from public.classifica()`) : await come(uid, `select public.${fn}(${arg}) as r`, val);
      if (!r.ok) return errore(r);
      if (fn === 'classifica') return json(r.righe);
      return r.righe[0].r === null || r.righe[0].r === '' ? vuoto() : json(r.righe[0].r);
    }
    // --- tabelle e viste ---
    const tab = via.replace('/rest/v1/', '');
    let r;
    if (tab === 'valutazioni') r = await come(uid, `select luogo, n, media::float8 as media from public.valutazioni`);
    else if (tab === 'recensioni_pubbliche') r = await come(uid, `select id, voto, carattere, dritta, etichette, creata, nickname from public.recensioni_pubbliche where luogo = $1 order by creata desc limit 30`, [eq('luogo')]);
    else if (tab === 'profili' && m === 'GET' && rotto.profili) return json({ code: 'XX000', message: 'guasto finto' }, 500);
    else if (tab === 'profili' && m === 'GET') r = await come(uid, `select nickname, in_classifica, newsletter, creato, sospeso_dal, sospeso_motivo from public.profili where id = $1`, [eq('id')]);
    else if (tab === 'profili' && m === 'POST') r = await come(uid, `insert into public.profili (id, nickname, eta_confermata, in_classifica, termini_versione, privacy_versione, newsletter, newsletter_testo) values ($1, $2, $3, $4, $5, $6, $7, $8)`, [corpo.id, corpo.nickname, corpo.eta_confermata, corpo.in_classifica, corpo.termini_versione, corpo.privacy_versione, corpo.newsletter === true, corpo.newsletter_testo || null]);
    else if (tab === 'profili' && m === 'PATCH' && 'newsletter' in corpo) r = await come(uid, `update public.profili set newsletter = $2, newsletter_testo = coalesce($3, newsletter_testo) where id = $1`, [eq('id'), corpo.newsletter, corpo.newsletter_testo || null]);
    else if (tab === 'profili' && m === 'PATCH') r = await come(uid, `update public.profili set in_classifica = $2 where id = $1`, [eq('id'), corpo.in_classifica]);
    else if (tab === 'recensioni' && m === 'GET') r = await come(uid, `select voto, carattere, dritta, etichette, stato, nascosta_motivo from public.recensioni where luogo = $1`, [eq('luogo')]);
    else if (tab === 'segnalazioni' && m === 'POST') r = await come(uid, `insert into public.segnalazioni (recensione, segnalante, motivo, dettagli) values ($1, $2, $3, $4)`, [corpo.recensione, corpo.segnalante, corpo.motivo, corpo.dettagli]);
    else return json({ code: 'PGRST', message: 'non previsto dalla prova: ' + m + ' ' + via }, 404);
    if (!r.ok) return errore(r);
    return m === 'GET' ? json(r.righe) : vuoto(m === 'POST' ? 201 : 204);
  };

  // config.js con il finto Supabase al posto di quello vero (e, se richiesto, con gli account spenti)
  const finto_config = (pg) => pg.route('**/config.js', async (route) => { const r = await route.fetch(); let t = (await r.text()).replace(/supabaseUrl: "[^"]*"/, 'supabaseUrl: "https://finto.supabase.co/"').replace(/supabaseKey: "[^"]*"/, 'supabaseKey: "sb_publishable_finta"'); if (spenti) t = t.replace(/^(\s*)conto:\s*true,/m, '$1conto: false,'); await route.fulfill({ response: r, body: t }); });
  const b = await chromium.launch();
  const telefono = async (opz = devices['iPhone 13']) => {
    const ctx = await b.newContext({ ...opz, reducedMotion: 'reduce', permissions: ['geolocation'], geolocation: { latitude: 41.9, longitude: 12.5 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {} });
    await ctx.route('https://finto.supabase.co/**', finto);
    await ctx.route(/google\.com|paypal\./, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'x' }));
    const p = await ctx.newPage(); const err = [], file = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 200)); });
    p.on('request', (r) => { if (/\/(js|vendor|mappa)\//.test(r.url())) file.push(r.url().split('/').pop()); });
    await finto_config(p);
    return { ctx, p, err, file };
  };
  const vai = async (p, url) => { await p.goto(url); await p.waitForTimeout(1100); };
  // Il sito con gli account spenti: in prova basta l'indirizzo senza ?conto=prova; aperti a tutti, si spegne config.js
  let spenti = false;
  const vaiSpento = async (p) => { spenti = !PROVA; try { await vai(p, BASE); } finally { spenti = false; } };
  // Accessibilità (axe-core, le stesse regole di accesso.js) sui soli pezzi indicati: quella prova gira con gli account spenti e questi non li vede
  const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const axe = async (p, dove) => { await p.evaluate(AXE); return p.evaluate(async (dove) => (await window.axe.run({ include: dove }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })).violations.map((v) => v.id + ' → ' + v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').replace(/\s+/g, ' ').slice(0, 160)).join(' | ')), dove); };
  // axe qui non misura i contrasti (il fondo della pagina è a righe, e si astiene): si misurano a mano, testo contro il primo fondo pieno che ha dietro
  const contrasti = (p, quali) => p.evaluate((quali) => {
    const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
    const lum = (c) => { const v = c.slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    return quali.map(([s, minimo]) => {
      const e = document.querySelector(s); if (!e || !e.getClientRects().length) return { s, manca: true };
      let f = e, fondo = null; while (f && !fondo) { const c = rgb(getComputedStyle(f).backgroundColor); if (c.length === 3 || c[3] > 0.99) fondo = c; f = f.parentElement; }
      if (!fondo) return { s, senzaFondo: true };
      let c = rgb(getComputedStyle(e).color); const op = parseFloat(getComputedStyle(e).opacity);
      if (op < 1) c = c.slice(0, 3).map((x, i) => x * op + fondo[i] * (1 - op));
      const a = lum(c), b = lum(fondo), r = Math.round((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) * 10) / 10;
      return { s, r, minimo, ok: r >= minimo };
    });
  }, quali);
  const leggibili = (x) => x.every((e) => e.ok), detti = (x) => x.map((e) => e.s + ' ' + (e.r || '—')).join(', ');
  const hud = (p) => p.evaluate(() => ({ senza: document.body.classList.contains('senza-conto'), visibili: [...document.querySelectorAll('.hud .solo-conto, #m-player')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent.replace(/\s+/g, ' ').trim()), nick: document.querySelector('#nick').textContent, coin: document.querySelector('#punti').textContent }));
  const finestra = (p, id) => p.evaluate((id) => { const d = document.querySelector(id); return { aperta: d.open, testo: d.innerText.replace(/\s+/g, ' ').trim() }; }, id);
  const quartiere = async (p, nome) => { await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close())); await p.click('#m-livelli'); await p.waitForTimeout(500); await p.evaluate((n) => document.querySelector(`button[data-livello="${n}"]`).click(), nome); await p.waitForTimeout(700); };
  // Quanto si vede dell'elenco e della mappa (i segnaposti dei posti hanno il nome nel title; le scritte dei quartieri no)
  const vista = (p) => p.evaluate(() => {
    const m = document.querySelector('#muro'), mm = document.querySelector('#muro-mappa'), mappa = document.querySelector('#mappa');
    const vede = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
    const uguali = (a, b) => ['left', 'top', 'width', 'height'].every((k) => Math.abs(a[k] - b[k]) < 2);
    return {
      ospite: document.body.classList.contains('ospite'),
      schede: document.querySelectorAll('#cards .card').length,
      tot: +(document.querySelector('#conteggio').textContent.match(/×\s*(\d+)/) || [0, 0])[1],
      muro: m ? m.innerText.replace(/\s+/g, ' ').trim() : '',
      altri: vede(document.querySelector('#more')),
      vistaMappa: document.querySelector('.main').dataset.view === 'mappa',
      muroMappa: vede(mm), copre: vede(mm) && vede(mappa) ? uguali(mm.getBoundingClientRect(), mappa.getBoundingClientRect()) : null,
      ferma: mappa.inert === true,
      segnaposti: mappa.querySelectorAll('.leaflet-marker-icon[title]').length,
      largo: document.documentElement.scrollWidth <= innerWidth + 1,
    };
  });
  const scheda = (p, nome) => p.locator('.card', { has: p.locator('h4', { hasText: new RegExp('^' + nome + '$') }) }).first();

  // ---------- 1) Chi non ha l'indirizzo di prova non vede niente ----------
  console.log(PROVA ? 'In prova: per gli altri il sito resta com’era' : 'Account spenti (conto: false): il sito torna com’era');
  let T = await telefono(), p = T.p;
  await vaiSpento(p);
  let h = await hud(p);
  dico(SPENTO + ': niente ACCEDI, niente COIN, niente PLAYER 1, e la libreria degli account non viene nemmeno scaricata', h.senza && h.visibili.length === 0 && !T.file.includes('supabase.js'), { h, file: T.file });
  dico('…e la riga sulla posizione non parla di check-in', await p.evaluate(() => !/check-in/i.test(document.querySelector('#privacy-pos').textContent)));
  dico('…e nelle finestre delle donazioni «Non ricevi nulla in cambio» non nomina i Coin', await p.evaluate(() => { const e = [...document.querySelectorAll('#dlg-moneta small .solo-conto, #dlg-vai small .solo-conto')]; return e.length === 2 && e.every((x) => getComputedStyle(x).display === 'none' && /Non ricevi nulla in cambio/.test(x.parentElement.textContent)); }));
  await quartiere(p, 'Pantheon');
  let v = await vista(p);
  dico(`…e niente muro: l’elenco è intero (${Math.min(v.tot, 30)} posti su ${v.tot} alla prima pagina)`, !v.ospite && v.tot > 3 && v.schede === Math.min(v.tot, 30) && !v.muro && v.altri === (v.tot > 30), v);
  await p.click('.seg [data-view="mappa"]'); await p.waitForTimeout(700);
  v = await vista(p);
  dico('…e la mappa è aperta, con i segnaposti', v.vistaMappa && !v.muroMappa && !v.ferma && v.segnaposti >= v.tot, v);
  dico('nessun errore (' + SPENTO + ')', T.err.length === 0, T.err);
  dico('…e il muro, che lì non esiste, non viene contato', !eventi.some((e) => /^muro_/.test(e)), eventi);
  await T.ctx.close();

  // ---------- 2) Con l'indirizzo di prova: accesso con il codice ----------
  console.log((PROVA ? 'Con ?conto=prova' : 'Account aperti a tutti') + ': accesso e registrazione');
  T = await telefono(); p = T.p;
  await vai(p, CON);
  h = await hud(p);
  dico('in alto compaiono COIN 000000 e ACCEDI; nel menu PLAYER 1 «Accedi, guadagna Coin…»', !h.senza && h.visibili.some((t) => /^COIN 000000$/.test(t)) && h.visibili.includes('ACCEDI') && h.visibili.some((t) => /PLAYER 1.*guadagna Coin/.test(t)) && h.nick === 'OSPITE', h);
  dico('la riga sulla posizione dice che parte solo al check-in', await p.evaluate(() => /solo quando fai un check-in/.test(document.querySelector('#privacy-pos').textContent)));
  dico('nelle due finestre delle donazioni: «Non ricevi nulla in cambio, nemmeno Coin»', await p.evaluate(() => { const e = [...document.querySelectorAll('#dlg-moneta small .solo-conto, #dlg-vai small .solo-conto')]; return e.length === 2 && e.every((x) => getComputedStyle(x).display !== 'none' && /Non ricevi nulla in cambio, nemmeno Coin\./.test(x.parentElement.textContent)); }));
  await p.click('#apri-player'); await p.waitForTimeout(300);
  let f = await finestra(p, '#player');
  dico('ACCEDI apre la finestra: «Entra con la tua email: ti mandiamo un codice, niente password»', f.aperta && /ti mandiamo un codice, niente password/.test(f.testo), f);
  await p.fill('#a-email', CHIUSO); await p.click('#f-email [type=submit]'); await p.waitForTimeout(500);
  dico('se il database rifiuta i nuovi iscritti (iscrizioni richiuse): «Le iscrizioni sono chiuse per il momento…», e non parte nessuna email', await p.evaluate(() => { const e = document.querySelector('#a-err'); return !!e && !e.hidden && /^Le iscrizioni sono chiuse per il momento: riprova tra qualche giorno\.$/.test(e.textContent); }) && posta.length === 0, posta);
  { const i = T.err.findIndex((e) => /status of 500/.test(e)); if (i >= 0) T.err.splice(i, 1); }   // il «500» in console è quel rifiuto: atteso
  await p.fill('#a-email', EMAIL); await p.click('#f-email [type=submit]'); await p.waitForTimeout(500);
  f = await finestra(p, '#player');
  dico('chiesto il codice: parte una sola email, e il link al suo interno riporta ' + (PROVA ? 'alla pagina di prova' : 'al sito'), posta.length === 1 && posta[0].email === EMAIL && posta[0].torna === CON && /Scrivi qui il codice che trovi nell’email/.test(f.testo) && /Non arriva\? Guarda nello spam/.test(f.testo), { posta, f });
  await p.fill('#a-codice', '000000'); await p.click('#f-codice [type=submit]'); await p.waitForTimeout(500);
  dico('un codice sbagliato: «Codice sbagliato o scaduto: ricontrolla le cifre…», e si resta lì', await p.evaluate(() => { const e = document.querySelector('#c-err'); return !!e && !e.hidden && /^Codice sbagliato o scaduto: ricontrolla le cifre, oppure torna indietro e chiedine un altro\.$/.test(e.textContent); }));
  // il «403» che il browser scrive in console per il codice sbagliato è atteso: è la risposta giusta del servizio di accesso
  { const i = T.err.findIndex((e) => /status of 403/.test(e)); dico('il codice sbagliato è stato rifiutato dal servizio (403), una volta sola', i >= 0 && T.err.filter((e) => /status of 403/.test(e)).length === 1, T.err); if (i >= 0) T.err.splice(i, 1); }
  await p.fill('#a-codice', CODICE); await p.click('#f-codice [type=submit]'); await p.waitForTimeout(900);
  f = await finestra(p, '#player');
  dico('codice giusto: si passa alla scelta del nickname', f.aperta && /scegli il tuo nickname/.test(f.testo) && /Ho almeno 14 anni/.test(f.testo) && /Crea l’account/.test(f.testo), f);
  const caselle = await p.evaluate(() => ({ classifica: document.querySelector('#g-classifica').checked, novita: document.querySelector('#g-news').checked, obbligo: [...document.querySelectorAll('#f-reg input[type=checkbox]')].filter((c) => c.required).map((c) => c.id), frase: document.querySelector('#g-news').closest('label').innerText.trim() }));
  dico('le due caselle facoltative (classifica, novità per email) partono vuote e non sono obbligatorie; la frase delle novità dice che cosa arriva e ogni quanto', !caselle.classifica && !caselle.novita && caselle.obbligo.join() === 'g-eta,g-termini' && /Le prossime due sono facoltative/.test(f.testo) && /^Voglio ricevere per email le novità di Ristomat: posti nuovi e funzioni nuove, al massimo una email al mese\. Posso disiscrivermi quando voglio\.$/.test(caselle.frase), caselle);
  await p.screenshot({ path: FOTO + '/coin-1-registrazione.png' });
  // senza le due caselle non si entra
  await p.fill('#g-nick', 'matteo_prova'); await p.click('#f-reg [type=submit]'); await p.waitForTimeout(400);
  dico('senza «Ho almeno 14 anni» e i termini non si va avanti', (await sql(`select count(*)::int n from public.profili`))[0].n === 0);
  await p.check('#g-eta'); await p.check('#g-termini'); await p.click('#f-reg [type=submit]'); await p.waitForTimeout(900);
  f = await finestra(p, '#dlg-premio');
  const profilo = (await sql(`select nickname, in_classifica, eta_confermata, termini_versione, privacy_versione, newsletter, newsletter_dal, newsletter_testo from public.profili`))[0];
  dico('senza spuntare la casella, nel database le novità per email restano «no», senza data e senza frase', profilo && profilo.newsletter === false && profilo.newsletter_dal === null && profilo.newsletter_testo === null, profilo);
  dico('registrato: «PLAYER 1 PRONTO», e nel database ci sono solo nickname, età confermata e versioni dei documenti', f.aperta && /PLAYER 1 PRONTO/.test(f.testo) && profilo && profilo.nickname === 'matteo_prova' && profilo.in_classifica === false && profilo.eta_confermata === true && profilo.termini_versione === VERSIONI[0] && profilo.privacy_versione === VERSIONI[1], { f, profilo, VERSIONI });
  dico('…e la finestra spiega come si guadagnano i Coin: check-in sul posto entro 100 m, +10, +20, +15 della prima missione, «Il primo check-in vale 45 Coin» (niente «Totale +0»)',
    /Come si guadagnano i Coin/.test(f.testo) && /quando sei lì \(entro 100 m\), tocca Check-in sulla sua scheda/.test(f.testo) && /\+10 ?Posto nuovo/.test(f.testo) && /\+20 ?Quartiere o località nuovi/.test(f.testo)
    && /\+15 ?Missione «Primo passo»/.test(f.testo) && /Il primo check-in vale ?45 ?Coin/.test(f.testo) && /\+5 per una recensione, \+2 quando torni/.test(f.testo) && !/Totale/.test(f.testo), f);
  const pronto = await p.evaluate(() => { const d = document.querySelector('#dlg-premio').getBoundingClientRect(), u = [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().getBoundingClientRect(); return { su: Math.round(d.top), giu: Math.round(u.bottom), schermo: innerHeight }; });
  dico('…e sul telefono sta tutta nello schermo, pulsanti compresi', pronto.su >= 0 && pronto.giu <= pronto.schermo, pronto);
  await p.screenshot({ path: FOTO + '/coin-1b-pronto.png' });
  let difetti = await axe(p, ['#dlg-premio']);
  dico('accessibilità della finestra di benvenuto (axe: nomi, ruoli, struttura): nessun difetto', difetti.length === 0, difetti);
  let cr = await contrasti(p, [['#dlg-premio .premio-guida', 4.5], ['#dlg-premio .premio-come', 4.5], ['#dlg-premio .premio-come b', 4.5], ['#dlg-premio .premio-righe span', 4.5], ['#dlg-premio .premio-righe b', 4.5], ['#dlg-premio .premio-totale span', 4.5], ['#dlg-premio .premio-totale b', 4.5]]);
  dico('…e i suoi testi si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
  await p.evaluate(() => [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().click()); await p.waitForTimeout(300);
  h = await hud(p);
  dico('in alto ora c’è il nickname con il livello, e il pulsante dice PLAYER', /^MATTEO_PROVA · LIV 1$/.test(h.nick) && h.visibili.includes('PLAYER') && h.coin === '000000', h);
  // Il conteggio dei Coin: si vede (riquadro suo, numero in oro, più grande del resto della riga) e porta alla spiegazione
  const conta = await p.evaluate(() => {
    const c = document.querySelector('#apri-coin'), n = document.querySelector('#punti'), r = c.getBoundingClientRect(), nick = document.querySelector('#nick');
    return { testo: c.innerText.replace(/\s+/g, ' ').trim(), pulsante: c.tagName === 'BUTTON', px: parseFloat(getComputedStyle(n).fontSize), pxNick: parseFloat(getComputedStyle(nick).fontSize),
      colore: getComputedStyle(n).color, coloreNick: getComputedStyle(nick).color, dentro: r.left >= 0 && r.right <= innerWidth + 1, alto: Math.round(r.height), largo: Math.round(r.width), schermo: innerWidth };
  });
  dico('i Coin in alto: un pulsante con «COIN 000000» e «COME FUNZIONA», numero più grande e di un altro colore rispetto al nome, su una riga sua nel telefono',
    conta.pulsante && /^COIN 000000 ?COME FUNZIONA ›$/.test(conta.testo) && conta.px >= conta.pxNick + 6 && conta.colore !== conta.coloreNick && conta.dentro && conta.alto >= 30 && conta.largo >= conta.schermo - 40, conta);
  await p.screenshot({ path: FOTO + '/coin-1c-cima.png' });
  difetti = await axe(p, ['.hud']);
  dico('accessibilità della riga in alto, con i Coin (axe): nessun difetto', difetti.length === 0, difetti);
  cr = await contrasti(p, [['#apri-coin', 4.5], ['#punti', 4.5], ['#punti i', 3], ['#coin-come', 4.5]]);   // gli zeri davanti sono spenti apposta: grandi, 3 basta
  dico('…e i Coin in alto si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
  await p.click('#apri-coin'); await p.waitForTimeout(600);
  const regole = await p.evaluate(() => {
    const d = document.querySelector('#d-regole'), w = document.querySelector('#player'); if (!d) return null;
    const r = d.getBoundingClientRect(), t = w.querySelector('.testa').getBoundingClientRect();
    return { finestra: w.open, aperte: !d.hidden, casa: !document.querySelector('#pl-casa').hidden, su: Math.round(r.top), testata: Math.round(t.bottom), schermo: innerHeight, testo: d.innerText.replace(/\s+/g, ' ').trim() };
  });
  dico('toccando i Coin si apre il profilo sulla schermata delle regole, da sola e sotto gli occhi', regole && regole.finestra && regole.aperte && !regole.casa && regole.su >= regole.testata - 2 && regole.su < regole.schermo / 2, regole);
  dico('le regole dicono i numeri veri: +10 sul posto entro 100 m, +20 quartiere nuovo, +2 ai ritorni (fino a 5), +5 e altri +10 per la recensione, missioni da +15 a +100',
    regole && /CHECK-IN devi essere lì, entro 100 m \+10 Posto nuovo il tuo primo check-in lì \+20 Quartiere o località nuovi in più, se lì è il tuo primo posto \+2 Ritorno in un altro giorno fino a 5 volte per posto/i.test(regole.testo)
    && /RECENSIONE dopo il check-in \+5 Una recensione \+10 Se è completa «com’è» e «dritta» insieme: almeno 80 caratteri/i.test(regole.testo) && /MISSIONI vedi «Missioni» ★ Da \+15 a \+100 per ogni missione compiuta/i.test(regole.testo)
    && /Tra due check-in in posti diversi devono passare almeno 10 minuti\. Ogni 100 Coin sali di un livello\. I Coin sono i punti del gioco: non sono denaro, non si comprano, non si spendono e non danno premi\.$/.test(regole.testo), regole);
  // Come si leggono: un tabellone, non un blocco di testo
  const tab = await p.evaluate(() => { const d = document.querySelector('#d-regole'), px = (e) => parseFloat(getComputedStyle(e).fontSize), q = (s) => [...d.querySelectorAll(s === 'h3' ? '.coin-regole h3' : s)];
    const righe = q('li').map((li) => { const n = li.querySelector('b').getBoundingClientRect(), t = li.querySelector('span').getBoundingClientRect(), r = li.getBoundingClientRect(); return { numero: li.querySelector('b').textContent, sinistra: n.right <= t.left, dentro: n.left >= r.left && t.right <= r.right + 1, alta: Math.round(r.height) }; });
    return { gruppi: q('h3').map((h) => h.firstChild.textContent.trim()), righe, numeri: Math.min(...q('li b').map(px)), nomi: Math.min(...q('li span').map(px)), piccolo: Math.min(...q('small, .note').map(px)),
      largo: d.scrollWidth <= d.clientWidth + 1 && document.querySelector('#player').scrollWidth <= document.querySelector('#player').clientWidth + 1, alto: Math.round(d.getBoundingClientRect().height), schermo: innerHeight }; });
  dico('le regole sono un tabellone: tre gruppi (Check-in, Recensione, Missioni) e sei righe, ognuna con il numero a sinistra e che cosa lo fa guadagnare', tab.gruppi.join() === 'Check-in,Recensione,Missioni' && tab.righe.map((r) => r.numero).join() === '+10,+20,+2,+5,+10,★' && tab.righe.every((r) => r.sinistra && r.dentro), tab);
  dico(`…i numeri sono grandi (${tab.numeri} px), i nomi delle righe ${tab.nomi} px, il testo più piccolo ${tab.piccolo} px; niente esce di lato`, tab.numeri >= 28 && tab.nomi >= 17 && tab.piccolo >= 14 && tab.largo, tab);
  dico(`…e stanno in una schermata del telefono (alte ${tab.alto} px su ${tab.schermo})`, tab.alto <= tab.schermo, tab);
  { const vp = p.viewportSize(); await p.setViewportSize({ width: vp.width, height: 1500 }); await p.waitForTimeout(200); await p.screenshot({ path: FOTO + '/coin-1e-regole-intere.png' }); await p.setViewportSize(vp); await p.waitForTimeout(200); }
  const veri = (await sql(`select bonus from public.missioni('00000000-0000-0000-0000-000000000000') order by bonus`)).map((r) => r.bonus);
  dico('…e quei numeri sono quelli del database: missioni da ' + veri[0] + ' a ' + veri[veri.length - 1], veri[0] === 15 && veri[veri.length - 1] === 100, veri);
  await p.screenshot({ path: FOTO + '/coin-1d-regole.png' });
  difetti = await axe(p, ['#d-regole']);
  dico('accessibilità delle regole nel profilo (axe): nessun difetto', difetti.length === 0, difetti);
  cr = await contrasti(p, [['#d-regole .pl-titolo', 3], ['#d-regole .pl-indietro', 4.5], ['#d-regole h3', 4.5], ['#d-regole h3 small', 4.5], ['#d-regole li b', 4.5], ['#d-regole li.missione b', 4.5], ['#d-regole li span', 4.5], ['#d-regole li small', 4.5], ['#d-regole .note', 4.5]]);
  dico('…e le regole si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
  await p.evaluate(() => document.querySelector('#player').close());

  // ---------- 3) Check-in e Coin ----------
  console.log('Check-in e Coin');
  await quartiere(p, 'Pantheon');
  const corsi = await p.evaluate(() => { const x = window.RISTOMAT.find((x) => x.n === 'Enoteca Corsi'); return { id: x.id, la: x.la, lo: x.lo }; });
  let k = scheda(p, 'Enoteca Corsi');
  dico('sulle schede il pulsante dice che cosa si guadagna e quando: «Check-in +10 Coin», «quando sei lì»', /Check-in \+10 Coin\s+quando sei lì/.test(await k.innerText()), await k.innerText());
  let nellaBarra = await p.evaluate(() => { const b = document.querySelector('#coin-bar'), r = b.getBoundingClientRect(), f = document.querySelector('.bar').getBoundingClientRect(); return { testo: b.innerText.replace(/\s+/g, ' ').trim(), dentro: r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1, inBarra: r.top >= f.top && r.bottom <= f.bottom, fissa: getComputedStyle(document.querySelector('.bar')).position }; });
  dico('scorrendo i posti i Coin restano sullo schermo: stanno anche nella barra fissa («COIN 0»)', nellaBarra.testo === 'COIN 0' && nellaBarra.dentro && nellaBarra.inBarra && nellaBarra.fissa === 'sticky', nellaBarra);
  await k.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 120)); await p.waitForTimeout(300);
  await p.screenshot({ path: FOTO + '/coin-1e-scheda.png' });
  difetti = await axe(p, ['.bar', '.conto-acts']);
  dico('accessibilità della barra con i Coin e dei pulsanti del check-in sulle schede (axe): nessun difetto', difetti.length === 0, difetti);
  cr = await contrasti(p, [['#coin-bar span', 4.5], ['#coin-bar b', 4.5], ['.card [data-checkin]', 4.5], ['.card .quando', 4.5]]);
  dico('…e si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
  // lontano: niente Coin
  await T.ctx.setGeolocation({ latitude: corsi.la + 0.01, longitude: corsi.lo });
  await k.locator('[data-checkin]').click(); await p.waitForTimeout(900);
  let toast = await p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  dico('da lontano il check-in non vale: «' + toast + '»', /Sei a \d+ m da qui: per il check-in serve essere entro 100 m/.test(toast) && (await sql(`select count(*)::int n from public.visite`))[0].n === 0, toast);
  // sul posto
  await T.ctx.setGeolocation({ latitude: corsi.la, longitude: corsi.lo });
  await k.locator('[data-checkin]').click(); await p.waitForTimeout(1100);
  f = await finestra(p, '#dlg-premio');
  dico('sul posto: «CHECK-IN!» con +10 posto nuovo, +20 quartiere nuovo, +15 prima missione, «Totale +45 · ora hai 45 Coin»', f.aperta && /CHECK-IN!/.test(f.testo) && /\+10 ?Posto nuovo/.test(f.testo) && /\+20 ?Quartiere nuovo: Pantheon/.test(f.testo) && /\+15 ?Missione compiuta: Primo passo/.test(f.testo) && /Totale ?\+45 ?ora hai 45 Coin/.test(f.testo) && /Racconta com’è: fino a \+15 Coin/.test(f.testo), f);
  await p.screenshot({ path: FOTO + '/coin-2-checkin.png' });
  const visite = await sql(`select luogo, giorno::text from public.visite`);
  dico('nel database resta solo quale posto e che giorno: nessuna coordinata, nessuna ora', visite.length === 1 && visite[0].luogo === corsi.id && /^\d{4}-\d\d-\d\d$/.test(visite[0].giorno) && Object.keys(visite[0]).length === 2, visite);
  h = await hud(p);
  dico('in alto: COIN 000045', h.coin === '000045', h);
  nellaBarra = await p.evaluate(() => ({ testo: document.querySelector('#coin-bar').innerText.replace(/\s+/g, ' ').trim(), lampo: [...document.querySelectorAll('#apri-coin, #coin-bar')].map((e) => e.classList.contains('su')) }));
  dico('…e nella barra: COIN 45 (il lampo sul contatore aspetta che la finestra si chiuda)', nellaBarra.testo === 'COIN 45' && nellaBarra.lampo.every((x) => !x), nellaBarra);

  // ---------- 4) Recensione ----------
  console.log('Recensione');
  await p.evaluate(() => document.querySelector('#dlg-premio [data-poi="0"]').click()); await p.waitForTimeout(600);
  f = await finestra(p, '#dlg-recensione');
  dico('dopo il primo check-in propone di raccontare com’è', f.aperta && /Enoteca Corsi/.test(f.testo) && /Come la dritta sul Goccetto/.test(f.testo), f);
  dico('chiusa la finestra del premio, il contatore dei Coin lampeggia (in alto e nella barra)', await p.evaluate(() => [...document.querySelectorAll('#apri-coin, #coin-bar')].every((e) => e.classList.contains('su'))));
  await p.evaluate(() => { document.querySelector('#f-rec input[name=voto][value="5"]').click(); });
  await p.fill('#r-carattere', 'Osteria di una volta, rumorosa il giusto');
  await p.fill('#r-dritta', 'A pranzo si mangia tra le bottiglie: arriva presto, i tavoli finiscono.');
  await p.click('#f-rec [type=submit]'); await p.waitForTimeout(1100);
  f = await finestra(p, '#dlg-premio');
  dico('pubblicata: «RECENSIONE!» con +5, +10 per com’è e dritta, +15 missione, e «75 Coin»', f.aperta && /RECENSIONE!/.test(f.testo) && /\+5 ?Recensione/.test(f.testo) && /\+10 ?Com’è \+ dritta/.test(f.testo) && /Missione compiuta: Dimmi com’è/.test(f.testo) && /75 Coin/.test(f.testo), f);
  await p.evaluate(() => document.querySelector('#dlg-premio [data-poi="0"]').click()); await p.waitForTimeout(400);
  k = scheda(p, 'Enoteca Corsi');
  const dopo = await k.innerText();
  dico('sulla scheda: voto, «Check-in fatto oggi» e «Modifica recensione»', /★ 5/.test(dopo) && /1 recensione/.test(dopo) && /Check-in fatto oggi/.test(dopo) && /Modifica recensione/.test(dopo), dopo);
  await k.locator('[data-leggi]').click(); await p.waitForTimeout(600);
  const letta = await k.locator('.recensioni').innerText();
  dico('la recensione si legge con il nickname, mai con l’email', /matteo_prova/.test(letta) && /rumorosa il giusto/.test(letta) && !letta.includes(EMAIL) && /Solo recensioni di chi ha fatto check-in qui/.test(letta), letta);

  // ---------- 4-bis) La pausa tra due posti diversi ----------
  const altro = await p.evaluate(() => { const x = window.RISTOMAT.find((x) => x.q === 'Pantheon' && x.n !== 'Enoteca Corsi'); return { n: x.n, la: x.la, lo: x.lo }; });
  await T.ctx.setGeolocation({ latitude: altro.la, longitude: altro.lo });
  await scheda(p, altro.n).locator('[data-checkin]').click(); await p.waitForTimeout(1100);
  toast = await p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  dico('un altro posto subito dopo, anche se ci sei davvero: «' + toast + '»', /^Hai fatto check-in da poco in un altro posto: riprova tra (\d+ minuti|un minuto)$/.test(toast) && (await sql(`select count(*)::int n from public.visite`))[0].n === 1, { altro, toast });
  const ultimo = (await sql(`select ultimo_checkin_luogo as dove, ultimo_checkin is not null as quando from public.profili`))[0];
  dico('del check-in più recente il database ricorda il posto e l’ora, non dove eri tu', ultimo.dove === corsi.id && ultimo.quando, ultimo);
  await T.ctx.setGeolocation({ latitude: corsi.la, longitude: corsi.lo });

  // ---------- 5) Il profilo ----------
  console.log('Il profilo');
  await p.click('#apri-player'); await p.waitForTimeout(500);
  f = await finestra(p, '#player');
  const nickP = await p.evaluate(() => { const e = document.querySelector('#p-nick'); return e ? { testo: e.textContent, px: parseFloat(getComputedStyle(e).fontSize), primo: e.closest('.pl-chi') === document.querySelector('#pl-casa').firstElementChild && !document.querySelector('#pl-casa').hidden } : null; });
  dico('PLAYER: il nickname è la prima cosa che si legge, in grande', nickP && nickP.testo === 'matteo_prova' && nickP.px >= 30 && nickP.primo, nickP);
  dico('PLAYER: livello, «75 Coin», missioni 2 su 7, «Come si guadagnano i Coin»', f.aperta && /Livello 1 · /.test(f.testo) && /COIN 75 25 al livello 2/i.test(f.testo) && /Missioni 2 su 7 fatte/.test(f.testo) && /Come si guadagnano i Coin/.test(f.testo), f);
  dico('è scritto chiaro che i Coin non valgono denaro', /non sono denaro, non si comprano, non si spendono e non danno premi/.test(await p.evaluate(() => document.querySelector('#player-corpo').textContent)));
  const parole = await p.evaluate(() => [...document.querySelectorAll('.hud, nav.menu, #player-corpo, footer')].map((e) => e.textContent).join(' ').match(/[^.]{0,30}\bpunti\b[^.]{0,20}/gi) || []);
  dico('la parola «punti» resta solo dove spiega che cosa sono i Coin', parole.every((t) => /i punti del gioco/i.test(t)), parole);
  // PLAYER a schermate: la prima dice chi sei, i Coin, la classifica e una sola cosa da fare; le altre si aprono una alla volta, con «Indietro»
  const viste = () => p.evaluate(() => [...document.querySelectorAll('#player-corpo .pl-vista')].filter((v) => !v.hidden).map((v) => v.id));
  const vaiA = async (dove) => { await p.evaluate((dove) => { const c = document.querySelector('#pl-casa'); if (c.hidden) document.querySelector('.pl-vista:not([hidden]) .pl-indietro').click(); if (dove !== 'casa') document.querySelector(`#pl-casa .pl-menu [data-pl="${dove}"]`).click(); }, dove); await p.waitForTimeout(200); };
  await p.waitForTimeout(500);
  const pl = await p.evaluate(() => {
    const d = document.querySelector('#player'), casa = document.querySelector('#pl-casa'), c = [...casa.children], i = (s) => c.indexOf(casa.querySelector(s));
    const m = document.querySelector('#p-mossa'), a = document.querySelector('#p-vai-classifica'), t = document.querySelector('#p-tessera-coin'), menu = casa.querySelector('.pl-menu'), ult = menu.getBoundingClientRect();
    return { cima: d.scrollTop, viste: [...document.querySelectorAll('#player-corpo .pl-vista')].filter((v) => !v.hidden).map((v) => v.id), ordine: [i('.pl-chi'), i('.pl-due'), i('#p-mossa'), i('.pl-menu')],
      mossa: m.innerText.replace(/\s+/g, ' ').trim(), pulsanti: [...m.querySelectorAll('button')].map((b) => b.innerText.trim()),
      coin: t.innerText.replace(/\s+/g, ' ').trim(), classifica: a.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), alte: [t, a].map((e) => Math.round(e.getBoundingClientRect().height)),
      voci: [...menu.querySelectorAll('button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()), lunga: Math.round(d.scrollHeight / d.clientHeight * 10) / 10, mossaInVista: m.getBoundingClientRect().bottom <= innerHeight,
      elenco: !!document.querySelector('#player-corpo ol, #classifica, #d-classifica'), tendine: document.querySelectorAll('#player-corpo details').length };
  });
  dico('PLAYER si apre sulla prima schermata, dall’inizio: chi sei, le due tessere (Coin e classifica), cosa fare ora, il menu; niente tendine', pl.cima === 0 && pl.viste.join() === 'pl-casa' && pl.ordine.every((n, k) => n >= 0 && (k === 0 || n > pl.ordine[k - 1])) && pl.tendine === 0, pl);
  dico('la tessera dei Coin dice quanti ne hai e quanti ne mancano al livello dopo: «' + pl.coin + '»', /^I TUOI COIN 75 25 al livello 2/i.test(pl.coin) && pl.alte[0] >= 44, pl);
  dico('«cosa fare ora» è una cosa sola, con quanto vale e un pulsante, e si vede senza scorrere: «' + pl.mossa + '»', /^COSA FARE ORA .+ \+\d+ Coin /i.test(pl.mossa) && pl.pulsanti.length === 1 && pl.mossaInVista, pl);
  dico('il menu ha quattro voci, ognuna con che cosa c’è dentro: ' + pl.voci.join(' | '), pl.voci.length === 4 && /^Missioni 2 su 7 fatte/.test(pl.voci[0]) && /^Come si guadagnano i Coin/.test(pl.voci[1]) && /^I miei posti 1 posto · 1 recensione/.test(pl.voci[2]) && /^Impostazioni e dati/.test(pl.voci[3]) && pl.lunga <= 1.6, pl);
  dico('la classifica non è un elenco dentro il profilo: è una tessera che porta alla sua pagina', !pl.elenco && /^CLASSIFICA /i.test(pl.classifica) && /^classifica\.html/.test(pl.href) && pl.alte[1] >= 44, pl);
  difetti = await axe(p, ['#player']);
  dico('accessibilità della prima schermata (axe): nessun difetto', difetti.length === 0, difetti);
  cr = await contrasti(p, [['#p-nick', 3], ['.titolo-liv span', 4.5], ['.pl-tessera .pl-et', 4.5], ['.pl-tessera b', 3], ['.pl-tessera small', 4.5], ['.mossa h3', 4.5], ['.mossa-cosa b', 4.5], ['.mossa-cosa .num', 4.5], ['.mossa-come', 4.5], ['.mossa .btn', 4.5], ['.pl-menu b', 4.5], ['.pl-menu small', 4.5]]);
  dico('…e i suoi testi si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
  await p.screenshot({ path: FOTO + '/coin-3-profilo.png' });
  // ogni voce apre la sua schermata, da sola; «Indietro» riporta alla prima, e la tastiera torna sulla voce da cui si era partiti
  let giro = [];
  for (const dove of ['missioni', 'regole', 'posti', 'impostazioni']) {
    await vaiA(dove);
    const v = await viste(), su = await p.evaluate(() => ({ cima: document.querySelector('#player').scrollTop, fuoco: document.activeElement.className }));
    if (dove === 'missioni') { await p.screenshot({ path: FOTO + '/coin-3d-missioni.png' }); difetti = await axe(p, ['#player']); }
    await p.evaluate(() => document.querySelector('.pl-vista:not([hidden]) .pl-indietro').click()); await p.waitForTimeout(150);
    giro.push({ dove, v: v.join(), su, casa: (await viste()).join(), torna: await p.evaluate(() => document.activeElement.dataset.pl || '') });
  }
  dico('missioni, regole, posti e impostazioni: una schermata per volta, dall’alto, con «Indietro» che riporta alla prima', giro.every((g) => g.v === 'd-' + g.dove && g.su.cima === 0 && /pl-titolo/.test(g.su.fuoco) && g.casa === 'pl-casa' && g.torna === g.dove), giro);
  dico('accessibilità della schermata delle missioni (axe): nessun difetto', difetti.length === 0, difetti);
  // classifica: solo chi lo chiede. La casella sta in «Impostazioni e dati»; la tessera dice la posizione
  dico('in classifica non si compare se non lo si chiede: «' + pl.classifica + '»', /Non compari/.test(pl.classifica) && (await sql(`select count(*)::int n from public.classifica()`))[0].n === 0, pl.classifica);
  await vaiA('impostazioni');
  await p.check('#p-classifica'); await p.waitForTimeout(900);
  let cl = await p.evaluate(() => document.querySelector('#p-vai-classifica').innerText.replace(/\s+/g, ' ').trim());
  const inCl = await sql(`select nickname, punti from public.classifica()`);
  dico('spuntata la casella si compare con nickname e Coin, e la tessera dice la posizione: «' + cl + '»', /^CLASSIFICA ?1° ?su 1 giocatore/i.test(cl) && inCl.length === 1 && inCl[0].nickname === 'matteo_prova' && inCl[0].punti === 75, { cl, inCl });
  // novità per email: si accende e si spegne dal profilo
  const frase = await p.evaluate(() => document.querySelector('#p-news').closest('label').innerText.trim());
  await p.check('#p-news'); await p.waitForTimeout(700);
  let nov = (await sql(`select newsletter, newsletter_testo, newsletter_revocata, now() - newsletter_dal < interval '1 minute' as ora from public.profili`))[0];
  let detto = await p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  dico('«Novità per email» dal profilo: spuntata, nel database c’è il sì con la data di adesso e la frase che avevi davanti', nov.newsletter === true && nov.ora === true && nov.newsletter_revocata === null && nov.newsletter_testo === frase && /^Voglio ricevere per email/.test(frase) && /riceverai le novità per email/.test(detto), { nov, frase, detto });
  // esporta
  await p.click('#p-esporta'); await p.waitForTimeout(600);
  const esp = JSON.parse(await p.inputValue('#p-json'));
  dico('«Esporta i miei dati» dà tutto: email, profilo, visite, recensioni, Coin, e il consenso alle novità', esp.account.email === EMAIL && esp.profilo.nickname === 'matteo_prova' && esp.visite.length === 1 && esp.recensioni.length === 1 && esp.punti === 75 && esp.profilo.newsletter === true && !!esp.profilo.newsletter_dal, esp);
  await p.uncheck('#p-news'); await p.waitForTimeout(700);
  nov = (await sql(`select newsletter, newsletter_dal is not null as dal, newsletter_revocata is not null as rev, newsletter_testo from public.profili`))[0];
  detto = await p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  dico('tolta la spunta: nel database c’è il no con la data del ritiro (e restano data e frase del sì, come prova)', nov.newsletter === false && nov.dal && nov.rev && nov.newsletter_testo === frase && /non ti scriveremo più le novità/.test(detto), { nov, detto });

  // ---------- I ritorni: +2 per cinque volte, poi il pulsante non promette Coin che non arrivano ----------
  console.log('I ritorni nello stesso posto');
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await sql(`update public.visite set giorno = current_date - 1`);   // il check-in di oggi diventa quello di ieri
  await p.reload(); await p.waitForTimeout(1300); await quartiere(p, 'Pantheon');
  k = scheda(p, 'Enoteca Corsi');
  dico('il giorno dopo, nello stesso posto: «Check-in +2 Coin» e, accanto, la recensione', /Check-in \+2 Coin/.test(await k.innerText()) && /Modifica recensione/.test(await k.innerText()) && !/quando sei lì/.test(await k.innerText()), await k.innerText());
  // Il profilo, con dei Coin: le regole sono chiuse, subito sotto il punteggio; toccando i Coin nella barra si aprono
  await p.click('#apri-player'); await p.waitForTimeout(500);
  let reg = await p.evaluate(() => ({ nascoste: document.querySelector('#d-regole').hidden, casa: !document.querySelector('#pl-casa').hidden }));
  dico('aprendo PLAYER le regole non sono in mezzo: stanno nella loro schermata', reg.nascoste && reg.casa, reg);
  await p.evaluate(() => document.querySelector('#player').close());
  await k.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 300)); await p.waitForTimeout(300);   // per toccare PLAYER la pagina era risalita in cima
  const fissa = await p.evaluate(() => { const b = document.querySelector('#coin-bar').getBoundingClientRect(), c = document.querySelector('#apri-coin').getBoundingClientRect(); return { barra: Math.round(b.top), cima: Math.round(c.bottom), testo: document.querySelector('#coin-bar').innerText.replace(/\s+/g, ' ').trim() }; });
  dico('scorrendo l’elenco la riga in alto esce dallo schermo, ma i Coin restano visibili nella barra: «' + fissa.testo + '»', fissa.cima < 0 && fissa.barra >= 0 && fissa.barra < 80 && fissa.testo === 'COIN 75', fissa);
  await p.screenshot({ path: FOTO + '/coin-3b-barra.png' });
  await p.click('#coin-bar'); await p.waitForTimeout(600);
  reg = await p.evaluate(() => { const d = document.querySelector('#d-regole'), w = document.querySelector('#player'); const r = d.getBoundingClientRect(), s = w.querySelector('.testa').getBoundingClientRect(); return { finestra: w.open, aperte: !d.hidden, su: Math.round(r.top), testata: Math.round(s.bottom), schermo: innerHeight }; });
  dico('toccando i Coin nella barra si apre il profilo sulle regole, aperte', reg.finestra && reg.aperte && reg.su >= reg.testata - 2 && reg.su < reg.schermo / 2, reg);
  await p.evaluate(() => document.querySelector('#player').close());
  // sul telefono stretto, da registrati: la riga in alto e la barra stanno nello schermo
  await p.setViewportSize({ width: 320, height: 640 }); await p.waitForTimeout(300);
  await k.scrollIntoViewIfNeeded(); await p.evaluate(() => window.scrollBy(0, 300)); await p.waitForTimeout(300);
  await p.screenshot({ path: FOTO + '/coin-3c-stretto.png' });
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
  let stretta = await p.evaluate(() => ({ largo: document.documentElement.scrollWidth <= innerWidth + 1,
    hud: [...document.querySelectorAll('.hud .wrap > *')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); }),
    barra: [...document.querySelectorAll('.bar .wrap > *, .bar-actions > *')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); }),
    coin: document.querySelector('#coin-bar').getBoundingClientRect().width > 0, righe: Math.round(document.querySelector('.bar').getBoundingClientRect().height) }));
  dico('a 320 px, da registrati: riga in alto e barra (con i Coin) stanno nello schermo; la barra cresce al massimo di una riga di testo', stretta.largo && stretta.hud && stretta.barra && stretta.coin && stretta.righe <= 140, stretta);
  await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(300);
  // sei visite in sei giorni diversi: i Coin dei ritorni sono finiti
  await sql(`insert into public.visite (utente, luogo, giorno) select utente, luogo, current_date - g from public.visite, generate_series(2, 6) g`);
  await p.reload(); await p.waitForTimeout(1300); await quartiere(p, 'Pantheon');
  k = scheda(p, 'Enoteca Corsi');
  const primaRitorni = (await hud(p)).coin;
  dico('dopo sei visite il pulsante dice solo «Check-in»: non promette Coin che non arrivano', await k.locator('[data-checkin]').innerText() === 'Check-in' && primaRitorni === '000115', { pulsante: await k.locator('[data-checkin]').innerText(), coin: primaRitorni });
  await T.ctx.setGeolocation({ latitude: corsi.la, longitude: corsi.lo });
  await k.locator('[data-checkin]').click(); await p.waitForTimeout(1100);
  toast = await p.evaluate(() => { const x = document.querySelector('#toast'); return x.hidden ? '' : x.textContent; });
  dico('…e facendolo lo dice chiaro: «' + toast + '», i Coin restano uguali e la visita è segnata', /Check-in fatto\. Qui hai già preso tutti i Coin dei ritorni\./.test(toast) && (await hud(p)).coin === primaRitorni && (await sql(`select count(*)::int n from public.visite`))[0].n === 7 && !(await p.evaluate(() => document.querySelector('#dlg-premio').open)), { toast, coin: (await hud(p)).coin });
  await sql(`delete from public.visite where giorno <> current_date`);   // si torna a una sola visita, quella di oggi: di nuovo 75 Coin

  // ---------- 5-bis) La pagina della classifica (classifica.html): pubblica, ci si arriva dal profilo ----------
  console.log('La pagina della classifica');
  {
    const PAG = BASE + 'classifica.html' + (PROVA ? '?conto=prova' : '');
    await p.reload(); await p.waitForTimeout(1300);
    await p.click('#apri-player'); await p.waitForTimeout(500);
    const vaiCl = await p.evaluate(() => { const a = document.querySelector('#p-vai-classifica'), m = document.querySelector('#m-classifica'); return a ? { testo: a.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), menu: m ? m.innerText.replace(/\s+/g, ' ').trim() : '' } : null; });
    dico('alla pagina si arriva con un tocco dal profilo («' + (vaiCl && vaiCl.testo) + '») e dal menu della prima schermata («' + (vaiCl && vaiCl.menu) + '»)', !!vaiCl && /^CLASSIFICA/i.test(vaiCl.testo) && /^classifica\.html/.test(vaiCl.href) && /^CLASSIFICA Chi ha raccolto più Coin/.test(vaiCl.menu), vaiCl);
    // Altri due giocatori: uno ha scelto di comparire in classifica, l'altro no (e non deve vedersi da nessuna parte)
    const ALTRI = ['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333'], ZERO = '44444444-4444-4444-8444-444444444444';
    await sql(`insert into auth.users (id, email) values ($1, 'gaia@example.com'), ($2, 'ale@example.com')`, ALTRI);
    await sql(`insert into public.profili (id, nickname, eta_confermata, in_classifica, termini_versione, privacy_versione) values ($1, 'gaia_roma', true, true, '1.3', '1.7'), ($2, 'ale_nascosto', true, false, '1.3', '1.7')`, ALTRI);
    // gaia ha fatto un check-in; un terzo ha scelto di comparire ma non ha ancora un Coin: in classifica si entra con il primo
    await sql(`insert into public.visite (utente, luogo, giorno) select $1, id, current_date - 3 from public.luoghi order by id limit 1`, [ALTRI[0]]);
    await sql(`insert into auth.users (id, email) values ('44444444-4444-4444-8444-444444444444', 'zero@example.com')`);
    await sql(`insert into public.profili (id, nickname, eta_confermata, in_classifica, termini_versione, privacy_versione) values ('44444444-4444-4444-8444-444444444444', 'zero_coin', true, true, '1.3', '1.7')`);
    // La pagina deve solo leggere: niente scritture nel database, niente contatori
    // (solo le chiamate di questa scheda: la scheda del gioco, rimasta aperta, può ricaricare i tuoi Coin per conto suo)
    const scritte = [], funzioni = [], spia = (r) => { const u = r.url(); if (!/finto\.supabase\.co/.test(u)) return; const f = (u.match(/\/rpc\/([a-z_]+)/) || [])[1]; if (f) funzioni.push(f);
      if (r.method() !== 'GET' && !/^(classifica|mio_punteggio)$/.test(f || '') && !/\/auth\/v1\/token/.test(u)) scritte.push(r.method() + ' ' + u.replace(/^https:\/\/[^/]+/, '')); };
    // La pagina si apre in un'altra scheda dello stesso telefono (stessa sessione): la cronologia del gioco resta com'è
    const q = await T.ctx.newPage(), qErr = [];
    q.on('pageerror', (e) => qErr.push(String(e).slice(0, 200))); q.on('console', (m) => { if (m.type() === 'error') qErr.push(m.text().slice(0, 200)); });
    await finto_config(q);
    await p.evaluate(() => document.querySelector('#player').close()); await p.waitForTimeout(300);
    q.on('request', spia); const eventiPrima = eventi.length;
    await vai(q, new URL(vaiCl.href, BASE).href);
    const leggi = (q) => q.evaluate(() => {
      const v = (s) => { const e = document.querySelector(s); return e && !e.hidden ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
      return { pagina: location.pathname, righe: [...document.querySelectorAll('#cl-lista li')].map((li) => ({ t: li.innerText.replace(/\s+/g, ' ').trim(), mia: li.classList.contains('mia') })),
        stato: v('#cl-stato'), tu: v('#cl-tu'), invito: v('#cl-invito'), entra: (document.querySelector('#cl-invito a.btn') || {}).href || '',
        nascosto: document.body.innerText.includes('ale_nascosto'), largo: document.documentElement.scrollWidth <= innerWidth + 1,
        dentro: [...document.querySelectorAll('.cl-lista li, .cl-lista li > *, .cl-invito, .cl-tu')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); }) };
    });
    let cl = await leggi(q);
    dico('dal profilo si arriva alla pagina: prima matteo_prova con 75 Coin, poi gaia_roma; chi non ha scelto di comparire non c’è', /\/classifica\.html$/.test(cl.pagina) && cl.righe.length === 2 && /^1 matteo_prova/.test(cl.righe[0].t) && /\b75 Coin$/.test(cl.righe[0].t) && !/0000/.test(cl.righe[0].t) && /^2 gaia_roma/.test(cl.righe[1].t) && !cl.nascosto && !/zero_coin/.test(JSON.stringify(cl.righe)), cl);
    dico('ogni riga ha livello e titolo, come nel profilo: «' + (cl.righe[0] || {}).t + '»', /LIV 1 · Turista per caso/.test((cl.righe[0] || {}).t), cl.righe);
    dico('la tua riga si accende, con TU, e sopra c’è la tua posizione: «' + cl.tu + '»', cl.righe[0].mia && /TU/.test(cl.righe[0].t) && !cl.righe[1].mia && /Sei 1° su 2/.test(cl.tu) && /Sei in testa/.test(cl.tu), cl);
    dico('con pochi giocatori la pagina invita: «' + cl.invito + '»', /appena aperta/.test(cl.invito) && /TORNA AL GIOCO/.test(cl.invito), cl.invito);
    dico('la pagina legge soltanto: nessuna scrittura nel database, nessun contatore', scritte.length === 0 && eventi.length === eventiPrima && funzioni.length > 0 && funzioni.every((c) => c === 'classifica'), { scritte, eventi: eventi.slice(eventiPrima), funzioni });
    const titoli = ['js/conto.js', 'js/classifica.js'].map((f) => (fs.readFileSync(`${REPO}/${f}`, 'utf8').match(/const TITOLI = (\[[^\]]+\])/) || [])[1]);
    dico('i titoli dei livelli sono gli stessi del gioco (js/conto.js e js/classifica.js)', !!titoli[0] && titoli[0] === titoli[1], titoli);
    let difetti = await axe(q, ['main']);
    dico('accessibilità della pagina (axe: nomi, ruoli, struttura): nessun difetto', difetti.length === 0, difetti);
    let cr = await contrasti(q, [['.cl-sotto', 4.5], ['.cl-torna a', 4.5], ['.cl-tu', 4.5], ['.cl-lista .nome b', 3], ['.cl-lista .chi small', 4.5], ['.cl-lista li:nth-child(2) .pos', 3], ['.cl-lista .pos', 3], ['.cl-lista .punti', 3], ['.cl-lista .tu-tag', 4.5], ['.cl-invito b', 3], ['.cl-nota', 4.5], ['.cl-nota a', 4.5]]);
    dico('…e i suoi testi si leggono (contrasti: ' + detti(cr) + ')', leggibili(cr), cr);
    await q.screenshot({ path: FOTO + '/classifica-1-tu.png', fullPage: true });
    // Chi ha tolto la spunta non compare, ma vede i suoi Coin e dove si rimette
    await sql(`update public.profili set in_classifica = false where id = $1`, [UID]);
    await q.reload(); await q.waitForTimeout(1300);
    cl = await leggi(q);
    dico('chi non ha scelto di comparire non è in elenco, e la pagina gli dice come fare: «' + cl.tu + '»', cl.righe.length === 1 && /gaia_roma/.test(cl.righe[0].t) && !cl.righe.some((r) => r.mia) && /Non compari in classifica/.test(cl.tu) && /Hai 75 Coin/.test(cl.tu) && /PLAYER/.test(cl.tu), cl);
    await sql(`update public.profili set in_classifica = true where id = $1`, [UID]);
    // Se il database non risponde: lo dice, e si può riprovare
    await q.route('**/rest/v1/rpc/classifica', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"XX000","message":"guasto finto"}' }));
    await q.reload(); await q.waitForTimeout(1300);
    cl = await leggi(q);
    dico('se il database non risponde: «' + cl.stato + '», e niente elenco a metà', /non si carica/.test(cl.stato) && /RIPROVA/.test(cl.stato) && cl.righe.length === 0 && !cl.tu && !cl.invito, cl);
    await q.unroute('**/rest/v1/rpc/classifica');
    await q.click('#cl-riprova'); await q.waitForTimeout(1200);
    cl = await leggi(q);
    dico('…e «RIPROVA» la ricarica', cl.righe.length === 2 && !cl.stato, cl);
    { const i = qErr.findIndex((e) => /status of 500/.test(e)); if (i >= 0) qErr.splice(i, 1); }   // il «500» in console è il guasto finto: atteso
    dico('nessun errore sulla pagina della classifica, con l’accesso', qErr.length === 0, qErr);
    await q.close();

    // Chi non ha un account: vede la stessa classifica, nessuna riga accesa, e l'invito a entrare
    await sql(`update public.profili set nickname = 'gaia.roma_trastevere' where id = $1`, [ALTRI[0]]);   // 20 caratteri: il nickname più lungo possibile
    const O = await telefono();
    await vai(O.p, PAG);
    cl = await leggi(O.p);
    dico('senza account la classifica si vede uguale, senza righe accese né riquadro personale', cl.righe.length === 2 && !cl.righe.some((r) => r.mia) && !cl.tu && /gaia\.roma_trastevere/.test(cl.righe[1].t), cl);
    dico('…e invita a entrare: «' + cl.invito + '»', /appena aperta/.test(cl.invito) && /ENTRA E GIOCA/.test(cl.invito) && /\/(index\.html)?(\?conto=prova)?$/.test(cl.entra) && /codice che arriva per email/.test(cl.invito), cl);
    await O.p.screenshot({ path: FOTO + '/classifica-2-ospite.png', fullPage: true });
    difetti = await axe(O.p, ['main']);
    dico('accessibilità senza account (axe): nessun difetto', difetti.length === 0, difetti);
    await O.p.setViewportSize({ width: 320, height: 640 }); await O.p.waitForTimeout(300);
    cl = await leggi(O.p);
    dico('a 320 px niente esce dallo schermo, nemmeno un nickname di 20 caratteri', cl.largo && cl.dentro, cl);
    await O.p.screenshot({ path: FOTO + '/classifica-3-stretto.png', fullPage: true });
    // Con gli account spenti la pagina lo dice e non chiama il database
    const verso = []; O.p.on('request', (r) => { if (/supabase\.co/.test(r.url())) verso.push(r.method() + ' ' + r.url()); });
    spenti = true;
    try { await vai(O.p, BASE + 'classifica.html'); } finally { spenti = false; }
    cl = await leggi(O.p);
    dico('con gli account spenti: «' + cl.stato + '», e nessuna chiamata al database', /non è attiva/.test(cl.stato) && cl.righe.length === 0 && verso.length === 0, { cl, verso });
    dico('nessun errore sulla pagina della classifica, senza account', O.err.length === 0, O.err);
    await O.ctx.close();

    await sql(`delete from public.profili where id = any($1::uuid[])`, [[...ALTRI, ZERO]]); await sql(`delete from auth.users where id = any($1::uuid[])`, [[...ALTRI, ZERO]]);
  }

  // ---------- 6) Ricaricando si resta dentro; uscendo dall'indirizzo di prova gli account spariscono ----------
  console.log('Ricarica, e con gli account spenti');
  await p.reload(); await p.waitForTimeout(1300);
  h = await hud(p);
  dico('ricaricando la pagina si è ancora dentro, con i Coin', /^MATTEO_PROVA/.test(h.nick) && h.coin === '000075', h);
  const chiavi = await p.evaluate(() => Object.keys(localStorage).sort());
  dico('sul telefono in più c’è solo la sessione dell’accesso', chiavi.every((c) => /^sns-(termini|sessione|invito-recensione)/.test(c)) && chiavi.some((c) => /^sns-sessione/.test(c)), chiavi);
  await vaiSpento(p);
  h = await hud(p);
  dico('aprendo il sito ' + SPENTO + ' gli account non si vedono, anche se l’accesso è stato fatto', h.senza && h.visibili.length === 0, h);

  // ---------- 6b) Moderazione, dal lato di chi gioca: recensione nascosta e account sospeso ----------
  console.log('Moderazione: che cosa vede chi gioca');
  const leggiToast = () => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const recDb = async () => (await sql(`select stato, carattere, dritta from public.recensioni`))[0];
  await sql(`update public.recensioni set stato = 'nascosta', nascosta_il = now(), nascosta_motivo = 'Contiene insulti o linguaggio offensivo'`);   // lo fa chi gestisce il sito, dal pannello
  await vai(p, CON);
  h = await hud(p);
  dico('una recensione nascosta non vale più Coin: da 75 a 45', h.coin === '000045', h);
  k = scheda(p, 'Enoteca Corsi');
  dico('…e sulla scheda del posto non si legge più', !/1 recensione/.test(await k.innerText()), await k.innerText());
  await p.click('#apri-player'); await p.waitForTimeout(500);
  f = await finestra(p, '#player');
  dico('nel profilo, in cima: «Una tua recensione è nascosta», con il posto, il motivo e come contestare', /Una tua recensione è nascosta/.test(f.testo) && /Enoteca Corsi: «Contiene insulti o linguaggio offensivo»/.test(f.testo) && /come contestare/.test(f.testo)
    && await p.evaluate(() => document.querySelector('#pl-casa').firstElementChild.id === 'p-nascoste' && document.querySelector('#p-nascoste a').getAttribute('href') === 'termini.html#segnalazioni'), f);
  await p.screenshot({ path: `${FOTO}/coin-5-nascosta.png` });
  await p.click('#p-nascoste [data-correggi]'); await p.waitForTimeout(700);
  f = await finestra(p, '#dlg-recensione');
  dico('toccando il posto si apre la recensione con l’avviso e il motivo; i pulsanti dicono «Salva la correzione» e «Cancella il testo»', f.aperta && /Questa recensione è nascosta/.test(f.testo) && /Motivo: «Contiene insulti/.test(f.testo) && /Salva la correzione/.test(f.testo) && /Cancella il testo/.test(f.testo) && !/Pubblica|Elimina la mia recensione/.test(f.testo), f);
  await p.fill('#r-carattere', 'Osteria di una volta');
  await p.click('#f-rec [type=submit]'); await p.waitForTimeout(1100);
  let rdb = await recDb();
  dico('corretta: «Salvata. Resta nascosta finché non la ricontrolliamo», e nel database è ancora nascosta', /Resta nascosta finché non la ricontrolliamo/.test(await leggiToast()) && rdb.stato === 'nascosta' && rdb.carattere === 'Osteria di una volta' && !(await finestra(p, '#dlg-premio')).aperta, [await leggiToast(), rdb]);
  await scheda(p, 'Enoteca Corsi').locator('[data-scrivi]').click(); await p.waitForTimeout(700);
  await p.click('#r-elimina'); await p.waitForTimeout(1100);
  rdb = await recDb();
  dico('«Cancella il testo»: il testo sparisce, ma la recensione resta nascosta (cancellarla e riscriverla non la fa tornare pubblica)', /Testo cancellato\. La recensione resta nascosta/.test(await leggiToast()) && !!rdb && rdb.stato === 'nascosta' && rdb.carattere === '' && rdb.dritta === '' && chiamate.includes('elimina_recensione'), [await leggiToast(), rdb]);
  // ripristinata da chi gestisce il sito; poi l'account viene sospeso
  await sql(`update public.recensioni set stato = 'pubblicata', nascosta_il = null, nascosta_motivo = null, carattere = 'Osteria di una volta, rumorosa il giusto', dritta = 'A pranzo si mangia tra le bottiglie: arriva presto, i tavoli finiscono.'`);
  await sql(`update public.profili set sospeso_dal = now(), sospeso_motivo = 'Recensioni contro le regole, ripetute dopo un avviso'`);
  await vai(p, CON);
  dico('account sospeso: la sua recensione non si legge più sulla scheda', !/1 recensione/.test(await scheda(p, 'Enoteca Corsi').innerText()));
  await p.click('#apri-player'); await p.waitForTimeout(500);
  f = await finestra(p, '#player');
  dico('nel profilo, in cima: «Account sospeso», che cosa comporta, il motivo e come contestare', /Account sospeso/.test(f.testo) && /Non puoi scrivere recensioni, quelle che hai scritto non si vedono e non compari in classifica/.test(f.testo) && /Motivo: «Recensioni contro le regole/.test(f.testo) && /come contestare/.test(f.testo)
    && await p.evaluate(() => document.querySelector('#pl-casa').firstElementChild.id === 'p-sospeso'), f);
  await p.screenshot({ path: `${FOTO}/coin-6-sospeso.png` });
  await p.evaluate(() => document.querySelector('#player').close());
  await scheda(p, 'Enoteca Corsi').locator('[data-scrivi]').click(); await p.waitForTimeout(700);
  await p.click('#f-rec [type=submit]'); await p.waitForTimeout(900);
  const sosp = await p.evaluate(() => { const e = document.querySelector('#r-err'); return e.hidden ? '' : e.textContent; });
  dico('da sospeso non si scrive: «' + sosp + '»', /Il tuo account è sospeso: non puoi scrivere recensioni/.test(sosp) && (await finestra(p, '#dlg-recensione')).aperta, sosp);
  { const n = T.err.length; for (let i = n - 1; i >= 0; i--) if (/status of 400/.test(T.err[i])) T.err.splice(i, 1); dico('i rifiuti del database (400) sono i due attesi: la pausa tra due check-in e la recensione da sospeso', n - T.err.length === 2, T.err); }
  await p.evaluate(() => document.querySelector('#dlg-recensione').close());
  await sql(`update public.profili set sospeso_dal = null, sospeso_motivo = null`);
  await vai(p, CON);
  h = await hud(p);
  dico('riattivato: tornano i 75 Coin e la recensione sulla scheda', h.coin === '000075' && /1 recensione/.test(await scheda(p, 'Enoteca Corsi').innerText()), h);
  await vai(p, BASE);

  // ---------- 7) Elimina l'account ----------
  console.log('Elimina l’account');
  await vai(p, CON);
  await p.click('#apri-player'); await p.waitForTimeout(500);
  await vaiA('impostazioni');
  dico('«Elimina definitivamente» è spento finché non scrivi ELIMINA', await p.evaluate(() => document.querySelector('#p-elimina').disabled));
  await p.fill('#p-conferma', 'ELIMINA'); await p.click('#p-elimina'); await p.waitForTimeout(1100);
  const resto = (await sql(`select (select count(*) from auth.users)::int u, (select count(*) from public.profili)::int p, (select count(*) from public.visite)::int v, (select count(*) from public.recensioni)::int r`))[0];
  h = await hud(p);
  dico('account eliminato: nel database non resta niente (utente, profilo, visite, recensioni), e in alto torna OSPITE', resto.u === 0 && resto.p === 0 && resto.v === 0 && resto.r === 0 && h.nick === 'OSPITE' && h.coin === '000000', { resto, h });

  dico('le funzioni chiamate sono quelle previste', chiamate.every((c) => ['mio_punteggio', 'fai_checkin', 'scrivi_recensione', 'elimina_recensione', 'classifica', 'esporta_dati', 'elimina_account'].includes(c)) && chiamate.includes('fai_checkin') && chiamate.includes('elimina_account'), [...new Set(chiamate)]);
  dico('nessun errore', T.err.length === 0, T.err);
  await T.ctx.close();

  // ---------- 8) Il muro: elenco completo e mappa solo con l'accesso ----------
  console.log('Il muro: elenco completo e mappa solo con l’accesso');
  T = await telefono(); p = T.p; eventi.length = 0;
  await vai(p, CON);
  await p.evaluate(() => document.querySelector('#apri-player').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#player').close()); await p.waitForTimeout(150);
  dico('aprire la finestra per entrare prima di aver visto il muro non conta per il muro', quante('muro_visto') === 0 && quante('muro_accedi') === 0, eventi);
  await quartiere(p, 'Pantheon');
  v = await vista(p);
  dico(`senza accesso: 3 posti su ${v.tot}, poi «ALTRI ${v.tot - 3} POSTI DA SBLOCCARE … ACCEDI O REGISTRATI», e niente «Carica altri»`, v.ospite && v.schede === 3 && v.tot > 3 && new RegExp(`^ALTRI ${v.tot - 3} POSTI DA SBLOCCARE Entra con la tua email per vedere l’elenco completo e la mappa\\. È gratis e non serve una password\\. ACCEDI O REGISTRATI Senza account restano i primi 3 posti di ogni elenco e 3 gettoni per visita, che pescano in tutto l’elenco\\.$`).test(v.muro) && !v.altri, v);
  await p.locator('#muro').scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  dico('il muro, quando arriva sullo schermo, viene contato come «visto»: una volta', quante('muro_visto') === 1 && quante('muro_entrato') === 0, eventi);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.locator('#muro').scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  dico('…e rivederlo nella stessa visita non lo conta di nuovo', quante('muro_visto') === 1, eventi);
  await p.screenshot({ path: FOTO + '/muro-1-elenco.png' });
  await p.click('#muro [data-accedi]'); await p.waitForTimeout(300);
  f = await finestra(p, '#player');
  dico('«ACCEDI O REGISTRATI» in fondo all’elenco apre la finestra: «Entra o crea l’account con la tua email…»', f.aperta && /Entra o crea l’account con la tua email: ti mandiamo un codice, niente password/.test(f.testo) && /gli altri giocatori non la vedono/.test(f.testo), f);
  dico('…e, visto il muro, aprire la finestra per entrare viene contato: una volta', quante('muro_accedi') === 1, eventi);
  await p.evaluate(() => document.querySelector('#player').close());
  await p.click('#muro [data-accedi]'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#player').close()); await p.waitForTimeout(150);
  dico('…e riaprirla nella stessa visita non la conta di nuovo', quante('muro_accedi') === 1, eventi);
  await p.click('.seg [data-view="mappa"]'); await p.waitForTimeout(500);
  v = await vista(p);
  const sopra = await p.evaluate(() => document.querySelector('#muro-mappa').innerText.replace(/\s+/g, ' ').trim());
  dico('MAPPA: al posto della mappa c’è «MAPPA DA SBLOCCARE … ACCEDI O REGISTRATI», senza segnaposti, e la mappa sotto non si tocca', v.vistaMappa && v.muroMappa && v.copre === true && v.ferma && v.segnaposti === 0 && /^MAPPA DA SBLOCCARE Entra con la tua email per vedere i posti sulla mappa\. È gratis e non serve una password\. ACCEDI O REGISTRATI$/.test(sopra), { v, sopra });
  await p.screenshot({ path: FOTO + '/muro-2-mappa.png' });
  await p.click('#muro-mappa [data-accedi]'); await p.waitForTimeout(300);
  f = await finestra(p, '#player');
  dico('ACCEDI sopra la mappa apre la finestra dell’accesso', f.aperta && /ti mandiamo un codice, niente password/.test(f.testo), f);
  await p.evaluate(() => document.querySelector('#player').close());
  await p.click('.seg [data-view="lista"]'); await p.waitForTimeout(300);
  await p.click('#cards .card h4 button'); await p.waitForTimeout(400);
  v = await vista(p);
  dico('toccando il nome di un posto si arriva alla mappa chiusa, non a un segnaposto', v.vistaMappa && v.muroMappa && v.segnaposti === 0 && (await p.locator('.leaflet-popup').count()) === 0, v);
  await p.click('.seg [data-view="lista"]'); await p.waitForTimeout(300);
  // il gettone degli ospiti: 3 per visita, poi chiede di entrare
  const GETTONI = +((fs.readFileSync(REPO + '/config.js', 'utf8').match(/^\s*gettoniOspiti:\s*(\d+)/m) || [])[1] || NaN);
  dico('in config.js gli ospiti hanno 3 gettoni per visita (i testi di termini e privacy dicono «tre»)', GETTONI === 3
    && /usare il gettone \(un posto a caso\) tre volte per visita/.test(fs.readFileSync(REPO + '/termini.html', 'utf8')) && /il gettone \(tre volte per visita\)/.test(fs.readFileSync(REPO + '/privacy.html', 'utf8')), GETTONI);
  // Quello che c'è nella finestra del gettone, a pescata finita
  const pescata = async () => {
    await p.waitForSelector('#get-esito a.btn', { timeout: 5000 }); await p.waitForTimeout(250);
    return p.evaluate(() => { const c = document.querySelector('#get-corpo'), t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : '');
      return { aperta: document.querySelector('#dlg-gettone').open, testo: t(c), nome: t(c.querySelector('#rullo')), ospite: t(c.querySelector('.get-ospite')), ancora: !!c.querySelector('[data-get="ancora"]'), ora: !!c.querySelector('[data-get="ora"]'), pulsanti: [...c.querySelectorAll('.get-acts .btn')].map(t) }; });
  };
  // Un'altra pescata: con «Altro gettone» se c'è più di un posto in gioco, altrimenti richiudendo e ritoccando GETTONE
  const altroGettone = async () => {
    if (await p.locator('#get-corpo [data-get="ancora"]:not([disabled])').count()) await p.click('#get-corpo [data-get="ancora"]');
    else { await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(150); await p.click('#gettone'); }
    return pescata();
  };
  await p.click('#gettone');
  let g = await pescata();
  dico('senza accesso il gettone pesca: esce un posto con «Portami lì» e «Altro gettone»; al posto di mappa e scheda c’è «Sblocca mappa ed elenco completo»', g.aperta && !!g.nome && /Portami lì/.test(g.testo) && g.ancora && /Sblocca mappa ed elenco completo/.test(g.testo) && !/Vedi sulla mappa|Apri la scheda/.test(g.testo), g);
  dico('…e dice quanti ne restano: «Da ospite ti restano 2 gettoni in questa visita. Con l’account non hanno limite.»', g.ospite === 'Da ospite ti restano 2 gettoni in questa visita. Con l’account non hanno limite.', g.ospite);
  await p.click('#get-corpo .get-link [data-get="accedi"]'); await p.waitForTimeout(300);
  f = await finestra(p, '#player');
  dico('…e «Sblocca mappa ed elenco completo» chiude il gettone e apre l’accesso', f.aperta && !(await finestra(p, '#dlg-gettone')).aperta, f);
  await p.evaluate(() => document.querySelector('#player').close()); await p.waitForTimeout(150);
  await p.click('#gettone');
  g = await pescata();
  dico('secondo gettone (dal pulsante GETTONE): «Da ospite ti resta 1 gettone in questa visita.»', /^Da ospite ti resta 1 gettone in questa visita\./.test(g.ospite) && g.ancora, g.ospite);
  g = await altroGettone();
  dico('terzo gettone: il posto esce, con «Portami lì»; sotto «Era l’ultimo dei 3 gettoni da ospite di questa visita.»', !!g.nome && /Portami lì/.test(g.pulsanti.join()) && /^Era l’ultimo dei 3 gettoni da ospite di questa visita\. Con l’account non hanno limite\.$/.test(g.ospite), g);
  dico('…al posto di «Altro gettone» c’è «Altri gettoni: accedi», e non c’è più il link per ripescare tra altri tipi', !g.ancora && !g.ora && g.pulsanti.includes('Altri gettoni: accedi'), g);
  dico('…e i gettoni contati sono tre', quante('gettone') === 3, eventi);
  await p.screenshot({ path: FOTO + '/gettoni-1-ultimo.png' });
  const ultimoUscito = g.nome;
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(150);
  await p.click('#gettone'); await p.waitForTimeout(400);
  f = await finestra(p, '#dlg-gettone');
  const fin = await p.evaluate(() => { const d = document.querySelector('#dlg-gettone').getBoundingClientRect(), a = document.querySelector('#get-corpo [data-get="accedi"]'), v = document.querySelector('#get-corpo .get-info a');
    return { fuoco: document.activeElement === a, dentro: d.top >= 0 && d.bottom <= innerHeight + 1 && a.getBoundingClientRect().bottom <= innerHeight, alto: a.getBoundingClientRect().height, vai: v ? v.href : '', esito: !!document.querySelector('#get-esito') }; });
  dico('quarto tocco su GETTONE: niente pescata, «GETTONI DA OSPITE FINITI · Hai usato i 3 gettoni da ospite di questa visita.» con ACCEDI O REGISTRATI', f.aperta && !fin.esito && /^GETTONE CHIUDI GETTONI DA OSPITE FINITI Hai usato i 3 gettoni da ospite di questa visita\. Per pescare ancora entra con la tua email: è gratis e non serve una password\. Con l’account il gettone non ha limite, e si aprono l’elenco completo e la mappa\. ACCEDI O REGISTRATI/.test(f.testo) && quante('gettone') === 3, { f, n: quante('gettone') });
  dico('…l’ultimo posto uscito resta a portata di mano, con «Portami lì»', f.testo.includes(`L’ultimo posto uscito: ${ultimoUscito}`) && /Portami lì$/.test(f.testo) && /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1/.test(fin.vai), { f, ultimoUscito, fin });
  dico('…la finestra sta tutta nello schermo del telefono, il fuoco è su ACCEDI O REGISTRATI (alto almeno 44 px)', fin.dentro && fin.fuoco && fin.alto >= 44, fin);
  dico('…accessibilità della finestra «gettoni finiti»: axe non trova difetti', (await axe(p, '#dlg-gettone')).length === 0, await axe(p, '#dlg-gettone'));
  { const c = await contrasti(p, [['#get-corpo .eti', 4.5], ['#get-corpo .get-dom', 3], ['#get-corpo p:not([class])', 4.5], ['#get-corpo .get-info', 4.5], ['#get-corpo .get-info a', 4.5]]);
    dico('…e i suoi testi si leggono: contrasto misurato, ' + detti(c), leggibili(c), c); }
  await p.screenshot({ path: FOTO + '/gettoni-2-finiti.png' });
  // RESTART non ridà i gettoni
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(150);
  await p.evaluate(() => [...document.querySelectorAll('[data-restart]')].find((x) => !x.hidden).click()); await p.waitForTimeout(1100);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await p.evaluate(() => document.querySelector('#m-gettone').click()); await p.waitForTimeout(400);
  f = await finestra(p, '#dlg-gettone');
  dico('RESTART non ridà i gettoni: «INSERISCI GETTONE» dal menu dice ancora che sono finiti, senza chiedere dove pescare', f.aperta && /GETTONI DA OSPITE FINITI/.test(f.testo) && !/Dove te lo pesco/.test(f.testo) && quante('gettone') === 3, f);
  await p.click('#get-corpo [data-get="accedi"]'); await p.waitForTimeout(300);
  f = await finestra(p, '#player');
  dico('…e ACCEDI O REGISTRATI chiude il gettone e apre l’accesso', f.aperta && /ti mandiamo un codice, niente password/.test(f.testo) && !(await finestra(p, '#dlg-gettone')).aperta, f);
  await p.evaluate(() => document.querySelector('#player').close()); await p.waitForTimeout(150);
  await quartiere(p, 'Pantheon');
  await p.click('#apri-player'); await p.waitForTimeout(300);
  // accesso: il muro cade solo a registrazione finita
  await p.fill('#a-email', EMAIL); await p.click('#f-email [type=submit]'); await p.waitForTimeout(500);
  await p.fill('#a-codice', CODICE); await p.click('#f-codice [type=submit]'); await p.waitForTimeout(900);
  v = await vista(p); f = await finestra(p, '#player');
  dico('codice giusto ma registrazione non finita: il muro resta', f.aperta && /Ho almeno 14 anni/.test(f.testo) && v.ospite && v.schede === 3 && !!v.muro, { v, f });
  dico('…e finché la registrazione non è finita non conta come «entrato»', quante('muro_entrato') === 0, eventi);
  await p.fill('#g-nick', 'ospite_prova'); await p.check('#g-eta'); await p.check('#g-termini'); await p.check('#g-news'); await p.click('#f-reg [type=submit]'); await p.waitForTimeout(900);
  { const n = (await sql(`select newsletter, newsletter_testo, now() - newsletter_dal < interval '1 minute' as ora from public.profili where nickname = 'ospite_prova'`))[0];
    dico('registrandosi con la casella delle novità spuntata, il sì è nel database con data e frase', !!n && n.newsletter === true && n.ora === true && /^Voglio ricevere per email le novità di Ristomat/.test(n.newsletter_testo), n); }
  await p.evaluate(() => [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().click()); await p.waitForTimeout(300);
  v = await vista(p);
  const attese = Math.min(v.tot, 30);
  dico(`registrato: il muro sparisce e l’elenco si apre (${attese} posti su ${v.tot})`, !v.ospite && v.schede === attese && !v.muro && v.altri === (v.tot > 30), v);
  dico('registrato dopo aver visto il muro: contato come «entrato», una volta', quante('muro_visto') === 1 && quante('muro_entrato') === 1, eventi);
  await p.click('.seg [data-view="mappa"]'); await p.waitForTimeout(700);
  v = await vista(p);
  dico('…e la mappa si apre, con i segnaposti', v.vistaMappa && !v.muroMappa && !v.ferma && v.segnaposti >= v.tot, v);
  await p.screenshot({ path: FOTO + '/muro-3-aperta.png' });
  await p.click('.seg [data-view="lista"]'); await p.waitForTimeout(300);
  await p.click('#gettone'); await p.waitForTimeout(900);
  f = await finestra(p, '#dlg-gettone');
  dico('da registrato il gettone ridà «Vedi sulla mappa» e «Apri la scheda»', f.aperta && /Vedi sulla mappa/.test(f.testo) && /Apri la scheda/.test(f.testo) && !/Sblocca mappa/.test(f.testo), f);
  { const prima = quante('gettone'); let limite = false;
    for (let i = 0; i < 4; i++) { g = await altroGettone(); if (g.ospite || /ospite/i.test(g.testo) || !g.nome) limite = true; }
    dico('…e non ha limite: cinque gettoni di fila, tutti pescati, senza una parola sugli ospiti', !limite && quante('gettone') === prima + 4, { g, n: quante('gettone'), prima }); }
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(150);
  // ricaricando si resta dentro, senza muro
  await p.reload(); await p.waitForTimeout(1300);
  await quartiere(p, 'Pantheon');
  v = await vista(p);
  dico('ricaricando si resta dentro: niente muro', !v.ospite && v.schede === attese && !v.muro, v);
  dico('nessun errore fin qui (muro)', T.err.length === 0, T.err);
  // il profilo non si legge (rete, database): chi è entrato non resta chiuso fuori
  rotto.profili = true;
  await p.reload(); await p.waitForTimeout(1300);
  await quartiere(p, 'Pantheon');
  v = await vista(p); h = await hud(p);
  dico('se il profilo non si legge, chi è entrato non resta chiuso fuori e non gli si chiede di registrarsi da capo', !v.ospite && v.schede === attese && !v.muro && !(await finestra(p, '#player')).aperta, { v, h });
  await p.click('#apri-player'); await p.waitForTimeout(300);
  f = await finestra(p, '#player');
  dico('…e la finestra dice «Non riesco a leggere il tuo profilo» con «Riprova», non il modulo di registrazione', f.aperta && /Non riesco a leggere il tuo profilo/.test(f.testo) && /Riprova/.test(f.testo) && !/Ho almeno 14 anni/.test(f.testo), f);
  rotto.profili = false;
  await p.click('#g-riprova'); await p.waitForTimeout(900);
  f = await finestra(p, '#player');
  dico('«Riprova», tornata la rete, mostra il profilo', f.aperta && /Livello 1/.test(f.testo), f);
  { const n = T.err.length; for (let i = n - 1; i >= 0; i--) if (/status of 500/.test(T.err[i])) T.err.splice(i, 1); dico('quel guasto ha lasciato in console solo i suoi «500»', n > T.err.length && T.err.length === 0, T.err); }
  // uscendo il muro torna
  await p.evaluate(() => document.querySelector('#p-esci').click()); await p.waitForTimeout(700);
  v = await vista(p);
  dico('uscendo il muro torna: di nuovo 3 posti e «ALTRI … POSTI DA SBLOCCARE»', v.ospite && v.schede === 3 && /^ALTRI \d+ POSTI DA SBLOCCARE/.test(v.muro), v);
  const daOspite = await p.evaluate(() => ({ barra: document.querySelector('#coin-bar').getBoundingClientRect().width, cima: document.querySelector('#apri-coin').innerText.replace(/\s+/g, ' ').trim() }));
  dico('da ospite nella barra non c’è il contatore dei Coin, e in alto resta «COIN 000000» senza «COME FUNZIONA»', daOspite.barra === 0 && daOspite.cima === 'COIN 000000', daOspite);
  await p.click('.seg [data-view="mappa"]'); await p.waitForTimeout(500);
  v = await vista(p);
  dico('…e la mappa si richiude, senza segnaposti', v.muroMappa && v.ferma && v.segnaposti === 0, v);
  await p.waitForTimeout(400);
  dico('ricaricare, rientrare e uscire non gonfia i tre contatori del muro: restano a uno', quante('muro_visto') === 1 && quante('muro_accedi') === 1 && quante('muro_entrato') === 1, eventi);
  await p.click('.seg [data-view="lista"]'); await p.waitForTimeout(300);
  await p.click('#gettone');
  g = await pescata();
  dico('uscito dall’account: il gettone torna a contare («Da ospite ti restano 2 gettoni…»)', g.ospite === 'Da ospite ti restano 2 gettoni in questa visita. Con l’account non hanno limite.', g.ospite);
  const note = await p.evaluate(() => ({ locale: Object.keys(localStorage).sort().join(), scheda: sessionStorage.length, cookie: document.cookie, storia: JSON.stringify(history.state || {}) }));
  dico('per contare i gettoni nel browser non si salva niente: né note, né cookie, né nella cronologia della scheda', note.locale === 'sns-termini' && note.scheda === 0 && note.cookie === '' && !/gettoni|daOspite/i.test(note.storia), note);
  await p.reload(); await p.waitForTimeout(1300);
  await quartiere(p, 'Pantheon');
  await p.click('#gettone');
  g = await pescata();
  dico('…quindi ricaricando la pagina il conto riparte: è «per visita» (di nuovo «ti restano 2 gettoni»)', g.ospite === 'Da ospite ti restano 2 gettoni in questa visita. Con l’account non hanno limite.', g.ospite);
  await p.click('#dlg-gettone [data-chiudi]'); await p.waitForTimeout(150);
  dico('nessun errore (muro)', T.err.length === 0, T.err);
  await T.ctx.close();
  await sql(`delete from public.profili`); await sql(`delete from auth.users`);

  // sul computer la mappa sta accanto all'elenco
  T = await telefono({ viewport: { width: 1280, height: 800 } }); p = T.p; eventi.length = 0;
  await vai(p, CON);
  await quartiere(p, 'Pantheon');
  v = await vista(p);
  await p.waitForTimeout(400);
  dico('sul computer il muro della mappa è subito sullo schermo: contato come «visto», una volta', quante('muro_visto') === 1 && quante('muro_entrato') === 0, eventi);
  dico('sul computer: 3 posti e il muro nell’elenco, «MAPPA CHIUSA» sopra la mappa lì accanto', v.ospite && v.schede === 3 && !!v.muro && v.muroMappa && v.copre === true && v.ferma && v.segnaposti === 0 && v.largo, v);
  dico('…e lo sfondo della mappa (600 KB) non viene scaricato per niente', !T.file.includes('roma.js'), T.file);
  await p.click('#cards .card h4 button'); await p.waitForTimeout(150);
  dico('toccando il nome di un posto lampeggia il muro della mappa', await p.evaluate(() => document.querySelector('#muro-mappa').classList.contains('flash')));
  await p.locator('#muro').scrollIntoViewIfNeeded(); await p.waitForTimeout(700);
  await p.screenshot({ path: FOTO + '/muro-4-computer.png' });
  await p.click('#muro [data-accedi]'); await p.waitForTimeout(300);
  await p.fill('#a-email', EMAIL); await p.click('#f-email [type=submit]'); await p.waitForTimeout(500);
  await p.fill('#a-codice', CODICE); await p.click('#f-codice [type=submit]'); await p.waitForTimeout(900);
  await p.fill('#g-nick', 'computer_prova'); await p.check('#g-eta'); await p.check('#g-termini'); await p.click('#f-reg [type=submit]'); await p.waitForTimeout(900);
  await p.evaluate(() => [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().click()); await p.waitForTimeout(900);
  v = await vista(p);
  dico('entrando dal computer il muro cade e la mappa accanto si riempie da sola: segnaposti e sfondo', !v.ospite && !v.muro && v.schede === Math.min(v.tot, 30) && !v.muroMappa && !v.ferma && v.segnaposti >= v.tot && T.file.includes('roma.js'), { v, file: T.file });
  await p.screenshot({ path: FOTO + '/muro-6-computer-aperta.png' });
  dico('…e l’accesso dal computer è contato: muro visto, finestra aperta, entrato, una volta ciascuno', quante('muro_visto') === 1 && quante('muro_accedi') === 1 && quante('muro_entrato') === 1, eventi);
  dico('nessun errore (computer)', T.err.length === 0, T.err);
  await T.ctx.close();
  await sql(`delete from public.profili`); await sql(`delete from auth.users`);

  // la libreria degli account non si scarica: nessuno potrebbe entrare, quindi niente muro
  T = await telefono(); p = T.p; eventi.length = 0;
  await p.route('**/vendor/supabase/supabase.js', (r) => r.abort());
  await vai(p, CON);
  await quartiere(p, 'Pantheon');
  v = await vista(p); h = await hud(p);
  dico('se la libreria degli account non si scarica il sito torna com’era: niente ACCEDI e niente muro', h.senza && h.visibili.length === 0 && !v.ospite && v.schede === Math.min(v.tot, 30) && !v.muro, { v, h });
  { const i = T.err.findIndex((e) => /Failed to load resource/.test(e)); if (i >= 0) T.err.splice(i, 1); }   // è la libreria bloccata apposta
  dico('nessun errore (senza libreria)', T.err.length === 0, T.err);
  dico('…e il muro che sparisce per un guasto non viene contato come «entrato»', quante('muro_entrato') === 0, eventi);
  await T.ctx.close();

  // ---------- 9) Telefono stretto: niente esce dallo schermo ----------
  T = await telefono({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); p = T.p;
  await vai(p, CON);
  const stretto = await p.evaluate(() => ({ largo: document.documentElement.scrollWidth <= innerWidth + 1, hud: [...document.querySelectorAll('.hud .wrap > *')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); }) }));
  dico('a 320 px la riga in alto (nome, COIN, ACCEDI) sta nello schermo', stretto.largo && stretto.hud, stretto);
  await p.screenshot({ path: FOTO + '/coin-4-stretto.png' });
  await quartiere(p, 'Pantheon');
  await p.locator('#muro').scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  v = await vista(p);
  const muroStretto = await p.evaluate(() => [...document.querySelectorAll('#muro, #muro *')].every((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -1 && r.right <= innerWidth + 1); }));
  dico('a 320 px anche il muro in fondo all’elenco sta nello schermo', v.ospite && v.largo && muroStretto, v);
  await p.screenshot({ path: FOTO + '/muro-5-stretto.png' });
  // a 320 px: il terzo gettone (il pulsante più lungo) e la finestra «gettoni finiti»
  { const misura = () => p.evaluate(() => { const d = document.querySelector('#dlg-gettone'), r = d.getBoundingClientRect(), c = document.querySelector('#get-corpo');
      return { largo: document.documentElement.scrollWidth <= innerWidth + 1 && d.scrollWidth <= d.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth, dentro: r.top >= 0 && r.bottom <= innerHeight + 1, pulsanti: [...c.querySelectorAll('.btn')].map((x) => { const q = x.getBoundingClientRect(); return [x.innerText.replace(/\s+/g, ' ').trim(), Math.round(q.width), Math.round(q.height), q.right <= r.right && q.left >= r.left]; }), testo: c.innerText.replace(/\s+/g, ' ').trim() }; });
    for (let i = 0; i < 3; i++) { await p.evaluate(() => { const d = document.querySelector('#dlg-gettone'); if (d.open) d.close(); }); await p.click('#gettone'); await p.waitForSelector('#get-esito a.btn', { timeout: 5000 }); await p.waitForTimeout(200); }
    let m = await misura();
    dico('a 320 px il terzo gettone sta nello schermo di lato, con «Altri gettoni: accedi» alto almeno 44 px e dentro la finestra', m.largo && m.pulsanti.some((x) => x[0] === 'Altri gettoni: accedi' && x[2] >= 44 && x[3]) && m.pulsanti.every((x) => x[3]), m);
    await p.screenshot({ path: FOTO + '/gettoni-3-stretto.png' });
    await p.evaluate(() => document.querySelector('#dlg-gettone').close()); await p.click('#gettone'); await p.waitForTimeout(400);
    m = await misura();
    dico('a 320 px «GETTONI DA OSPITE FINITI» sta tutta nello schermo', m.largo && m.dentro && /^GETTONI DA OSPITE FINITI/.test(m.testo) && m.pulsanti.every((x) => x[3] && x[2] >= 44), m);
    await p.screenshot({ path: FOTO + '/gettoni-4-stretto-finiti.png' });
    await p.evaluate(() => document.querySelector('#dlg-gettone').close()); }
  dico('nessun errore (telefono stretto)', T.err.length === 0, T.err);
  await T.ctx.close();
  // dal menu, senza aver scelto una zona: il gettone chiede dove pescare e dice quanti ne restano
  T = await telefono(); p = T.p;
  await vai(p, CON);
  await p.evaluate(() => document.querySelector('#m-gettone').click()); await p.waitForTimeout(400);
  f = await finestra(p, '#dlg-gettone');
  dico('dal menu, prima di scegliere dove: «È gratis: da ospite te ne restano 3 in questa visita.» (e chiedere dove non consuma gettoni)', f.aperta && /Dove te lo pesco\?/.test(f.testo) && /pesca un posto a caso dalla lista\. È gratis: da ospite te ne restano 3 in questa visita\./.test(f.testo), f);
  await p.click('#get-corpo [data-get="ovunque"]'); await p.waitForSelector('#get-esito a.btn', { timeout: 5000 }); await p.waitForTimeout(250);
  f = await finestra(p, '#dlg-gettone');
  dico('…scelto «Ovunque», esce un posto e ne restano 2', /Da ospite ti restano 2 gettoni in questa visita\./.test(f.testo), f);
  dico('nessun errore (dal menu)', T.err.length === 0, T.err);
  await T.ctx.close();


  // ---------- 10) Con la mappa al centro (la disposizione vera): il check-in proposto quando sei davanti a un posto ----------
  console.log('Il check-in sulla mappa: «Sei da…?»');
  await sql(`delete from public.visite`); await sql(`delete from public.profili`); await sql(`delete from auth.users`);
  global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = true;
  T = await telefono(); p = T.p;
  global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = undefined;
  await vai(p, CON);
  const qui = await p.evaluate(() => { const x = window.RISTOMAT.find((y) => y.c === 'Roma' && y.q === 'Trastevere'); return { id: x.id, n: x.n, la: x.la, lo: x.lo }; });
  await T.ctx.setGeolocation({ latitude: qui.la + 0.0002, longitude: qui.lo });   // una ventina di metri dal posto
  const striscia = () => p.evaluate(() => { const b = document.querySelector('#qui-vicino'), r = b.getBoundingClientRect(); return { vista: !b.hidden && r.width > 0, testo: b.innerText.replace(/\s+/g, ' ').trim(), id: b.dataset.id || '', alto: Math.round(r.height), dentro: r.left >= 0 && r.right <= innerWidth + 1 }; });
  await p.click('#m-start'); await p.waitForTimeout(4500);
  let st = await striscia();
  dico('da ospite, anche davanti a un posto, la striscia del check-in non c’è', !st.vista, st);
  await p.evaluate(() => document.querySelector('#apri-player').click()); await p.waitForTimeout(400);
  await p.fill('#a-email', EMAIL); await p.click('#f-email [type=submit]'); await p.waitForTimeout(500);
  await p.fill('#a-codice', CODICE); await p.click('#f-codice [type=submit]'); await p.waitForTimeout(900);
  await p.fill('#g-nick', 'matteo_prova'); await p.check('#g-eta'); await p.check('#g-termini'); await p.click('#f-reg [type=submit]'); await p.waitForTimeout(900);
  await p.evaluate(() => [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().click()); await p.waitForTimeout(700);
  st = await striscia();
  dico('entrati, sulla mappa compare «' + st.testo + '»: dice il posto e quanto vale, si tocca bene e sta nello schermo', st.vista && /^Sei da .+\? Check-in \+10 Coin ›$/i.test(st.testo) && st.alto >= 44 && st.dentro, st);
  await p.screenshot({ path: FOTO + '/coin-7-sei-qui.png' });
  difetti = await axe(p, ['#qui-vicino']);
  dico('accessibilità della striscia (axe): nessun difetto', difetti.length === 0, difetti);
  await p.click('#qui-vicino'); await p.waitForTimeout(1500);
  let fum = await p.evaluate(() => { const c = document.querySelector('.maplibregl-popup .card'), b = c && c.querySelector('[data-checkin]'), s = document.querySelector('#qui-vicino'); if (!b) return null;
    const d = c.querySelector('.dist'), x = document.querySelector('.maplibregl-popup-close-button'), rd = d && d.getBoundingClientRect(), rx = x.getBoundingClientRect();
    return { nome: c.querySelector('h4').innerText.trim(), pulsante: b.innerText.trim(), largo: Math.round(b.getBoundingClientRect().width), scheda: Math.round(c.getBoundingClientRect().width), quando: /quando sei lì/.test(c.innerText),
      striscia: s.getClientRects().length > 0, sopra: !!rd && rd.right - parseFloat(getComputedStyle(d).paddingRight) > rx.left + 1 && rd.bottom > rx.top && rd.top < rx.bottom }; });
  dico('toccandola si apre la scheda di quel posto, con il pulsante acceso e largo quanto la scheda: «' + (fum && fum.pulsante) + '»', fum && fum.pulsante === 'Sei qui: Check-in +10 Coin' && fum.largo >= fum.scheda - 4 && !fum.quando && !fum.striscia, fum);
  dico('nella scheda la distanza non finisce sotto la × che chiude', fum && !fum.sopra, fum);
  await p.screenshot({ path: FOTO + '/coin-7b-scheda-qui.png' });
  await p.evaluate(() => document.querySelector('.maplibregl-popup [data-checkin]').click()); await p.waitForTimeout(1500);
  f = await finestra(p, '#dlg-premio');
  dico('il check-in riesce: «CHECK-IN!» con i Coin del posto nuovo', f.aperta && /CHECK-IN!/.test(f.testo) && /\+10 ?Posto nuovo/.test(f.testo), f);
  await p.evaluate(() => [...document.querySelectorAll('#dlg-premio [data-poi]')].pop().click()); await p.waitForTimeout(600);
  await p.evaluate(() => { const x = document.querySelector('.maplibregl-popup-close-button'); if (x) x.click(); }); await p.waitForTimeout(500);
  st = await striscia();
  dico('fatto il check-in, la striscia non ripropone lo stesso posto', !st.vista || !st.testo.includes(fum.nome), st);
  dico('nessun errore (check-in sulla mappa)', T.err.length === 0, T.err);
  await T.ctx.close();

  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
