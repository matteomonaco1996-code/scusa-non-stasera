// L'ordine dei mondi: Roma, poi Fuori porta, poi le altre città.   node mondi.js [indirizzo]
const { chromium, devices } = require('playwright');
const FOTO = process.env.PROVE_FOTO || require('os').tmpdir();   // dove finiscono le schermate
const U = process.argv[2] || 'http://localhost:8765/index.html';
(async () => {
  const b = await chromium.launch(); let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x).slice(0, 500))); };
  const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
  await ctx.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.4'); localStorage.setItem('sns-posizione', 'no'); } catch (e) {} });
  const p = await ctx.newPage(); const err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text()); });
  await p.goto(U); await p.waitForTimeout(800);
  const t = await p.evaluate(() => [...document.querySelectorAll('#mondi .tab')].map((x) => x.querySelector('.w').textContent + ' ' + x.querySelector('.nm').textContent + ' ' + x.querySelector('.ct').textContent.trim()));
  dico('ordine dei mondi: ' + t.map((x) => x.replace(/ × .*/, '')).join(' · '), t.length === 9 && /^MONDO 1 Roma/.test(t[0]) && /^MONDO 2 Fuori porta/.test(t[1]) && /^MONDO 3 Firenze/.test(t[2]) && /^MONDO 4 Venezia/.test(t[3]) && /^MONDO 5 Milano/.test(t[4]) && /^MONDO 6 Bologna/.test(t[5]) && /^MONDO 7 Siena/.test(t[6]) && /^MONDO 8 Torino/.test(t[7]) && /^MONDO 9 Napoli & dintorni/.test(t[8]), t);
  await p.evaluate(() => document.querySelector('#sez-mondi').scrollIntoView()); await p.waitForTimeout(200);
  const vis = await p.evaluate(() => { const r = document.querySelector('[data-mondo="fuori"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; });
  dico('sul telefono «Fuori porta» si vede subito accanto a Roma, senza scorrere', vis);
  await p.locator('#sez-mondi').screenshot({ path: FOTO + '/mondi.png' });
  // Un quartiere è un luogo, non una difficoltà: la parola «livello» non si mostra più a chi sceglie dove andare
  await p.evaluate(() => document.querySelector('#livelli [data-livello="Monti"]').click()); await p.waitForTimeout(600);
  const q = await p.evaluate(() => { const vis = (e) => e && e.offsetParent !== null; const testo = [...document.querySelectorAll('#sez-livelli, .bar, main.main')].filter(vis).map((e) => e.innerText).join(' ');
    return { livello: (testo.match(/livell\w*/gi) || []).slice(0, 5), titolo: document.querySelector('#t-livelli').textContent, lv: document.querySelector('#lv').textContent, cod: document.querySelector('#livelli [data-livello="Monti"] .cod').textContent,
      vicini: (document.querySelector('#next-lv h3') || {}).textContent, codVicini: [...document.querySelectorAll('#next-lv .cod')].map((x) => x.textContent), nodo: document.querySelector('.ow-nodo[data-livello="Monti"]').getAttribute('aria-label'), info: document.querySelector('#ow-info').textContent }; });
  dico('Roma, scelto Monti: «' + q.lv + '», tessera «' + q.cod + '», in fondo «' + q.vicini + '»: la parola «livello» non compare', q.livello.length === 0 && q.titolo === 'SCEGLI IL QUARTIERE' && /^ROMA · /.test(q.lv) && /^QUARTIERE \d+$/.test(q.cod) && /^Quartieri vicini/.test(q.vicini) && q.codVicini.length === 3 && q.codVicini.every((c) => /^QUARTIERE \d+$/.test(c)) && /^Quartiere \d+: Monti, \d+ posti$/.test(q.nodo) && /^Quartiere \d+: Monti · \d+ posti/.test(q.info), q);
  dico('il numero sulla tessera è quello che si legge sulla mappa', await p.evaluate(() => document.querySelector('#livelli [data-livello="Monti"] .cod').textContent.replace('QUARTIERE ', '') === String(+document.querySelector('.ow-nodo[data-livello="Monti"] text').textContent)));
  await p.evaluate(() => { document.querySelector('[data-restart]').click(); }); await p.waitForTimeout(700);
  await p.click('[data-mondo="fuori"]'); await p.waitForTimeout(600);
  const f = await p.evaluate(() => ({ sotto: document.querySelector('#sott-livelli').textContent, sopra: document.querySelector('#t-livelli').textContent, premuto: document.querySelector('[data-mondo="fuori"]').getAttribute('aria-pressed'), codici: [...document.querySelectorAll('#livelli .level .cod')].slice(0, 4).map((x) => x.textContent), livelli: document.querySelectorAll('#livelli .level').length, lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, schede: document.querySelectorAll('.card').length, mappaRoma: !document.querySelector('#overworld').hidden }));
  dico('«Fuori porta» si apre: ' + f.livelli + ' località, codici ' + f.codici.slice(1, 3).join(', ') + ', «' + f.lv + ' · ' + f.titolo + '»', f.premuto === 'true' && f.sopra === 'SCEGLI LA LOCALITÀ' && /Gite, mare e borghi/.test(f.sotto) && !/livell/i.test(f.sopra + f.sotto) && f.livelli > 5 && f.codici.slice(1).every((c) => c === 'LOCALITÀ') && f.lv === 'MONDO 2' && f.titolo === 'Fuori porta' && f.schede > 5 && !f.mappaRoma, f);
  await p.locator('#livelli .level').nth(1).click(); await p.waitForTimeout(500);
  const l = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, schede: document.querySelectorAll('.card').length }));
  dico('scegliendo una località: «' + l.lv + ' · ' + l.titolo + '», ' + l.schede + ' schede', l.lv === 'FUORI PORTA · LAZIO' && l.schede > 0, l);   // sopra il nome della località c'è dove si trova, non più «LIVELLO 2-01»
  await p.click('#gettone'); await p.waitForTimeout(700);
  dico('il gettone pesca lì: ' + await p.evaluate(() => document.querySelector('#rullo').textContent + ' (' + (document.querySelector('#get-esito .quart') || {}).textContent + ')'), await p.evaluate(() => !!document.querySelector('#get-esito .quart')));
  await p.evaluate(() => document.querySelector('#dlg-gettone').close()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('[data-mondo="firenze"]').click()); await p.waitForTimeout(500);
  const fi = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, schede: document.querySelectorAll('.card').length }));
  dico('Firenze ora è «' + fi.lv + '» e funziona (' + fi.schede + ' schede)', fi.lv === 'MONDO 3' && fi.titolo === 'Firenze' && fi.schede > 5, fi);
  // Siena: mondo nuovo (20 novembre 2026). Solo i posti del comune; quelli della provincia restano in Fuori porta
  await p.evaluate(() => document.querySelector('[data-mondo="siena"]').click()); await p.waitForTimeout(600);
  const si = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, sopra: document.querySelector('#t-livelli').textContent, tutto: document.querySelector('#livelli [data-livello=""] .nm').textContent,
    schede: document.querySelectorAll('.card').length, quart: [...new Set([...document.querySelectorAll('.card .quart')].map((x) => x.textContent))], attesi: window.RISTOMAT.filter((x) => x.c === 'Siena').length,
    provincia: window.RISTOMAT.filter((x) => x.p === 'SI' && x.c !== 'Siena').map((x) => x.c) }));
  dico('Siena è «' + si.lv + '»: ' + si.schede + ' posti, tutti del comune', si.lv === 'MONDO 7' && si.titolo === 'Siena' && si.sopra === 'SCEGLI LA ZONA' && si.tutto === 'Tutta Siena' && si.schede === si.attesi && si.schede >= 5 && si.quart.join() === 'Siena', si);
  await p.evaluate(() => document.querySelector('[data-mondo="fuori"]').click()); await p.waitForTimeout(600);
  const fp = await p.evaluate(() => ({ siena: !!document.querySelector('#livelli [data-livello="Siena"]'), nomi: [...document.querySelectorAll('#livelli .level .nm')].map((x) => x.textContent) }));
  dico('…e Siena non è più tra le località di Fuori porta (la provincia sì: ' + si.provincia.join(', ') + ')', !fp.siena && si.provincia.length > 0, fp.nomi.slice(0, 12));
  // Napoli & dintorni (21 dicembre 2026): tutta la Campania, divisa per località; in Fuori porta non ne resta traccia
  await p.evaluate(() => document.querySelector('[data-mondo="napoli"]').click()); await p.waitForTimeout(600);
  const na = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, sopra: document.querySelector('#t-livelli').textContent, sotto: document.querySelector('#sott-livelli').textContent,
    nomi: [...document.querySelectorAll('#livelli .level .nm')].map((x) => x.textContent), conta: document.querySelector('#conteggio').textContent, attesi: window.RISTOMAT.filter((x) => x.r === 'Campania').length }));
  dico('«Napoli & dintorni»: ' + na.conta + ', ' + na.nomi.join(', '), na.lv === 'MONDO 9' && na.titolo === 'Napoli & dintorni' && na.sopra === 'SCEGLI LA LOCALITÀ' && /costiera/.test(na.sotto) && na.nomi[0] === 'Tutta Napoli e dintorni' && na.nomi[1] === 'Napoli' && na.nomi.includes('Positano') && na.conta.includes('× ' + na.attesi + ' posti'), na);
  dico('…e la Campania non è più in Fuori porta', !fp.nomi.some((n) => /Campania|Napoli|Positano/.test(n)), fp.nomi);
  await p.evaluate(() => document.querySelector('#livelli [data-livello="Positano"]').click()); await p.waitForTimeout(600);
  const po = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, schede: document.querySelectorAll('.card').length, attesi: window.RISTOMAT.filter((x) => x.c === 'Positano').length }));
  dico('scelta Positano: «' + po.lv + ' · ' + po.titolo + '», ' + po.schede + ' schede', po.titolo === 'Positano' && po.lv === 'NAPOLI & DINTORNI · CAMPANIA' && po.schede === po.attesi, po);
  await p.evaluate(() => document.querySelector('[data-mondo="torino"]').click()); await p.waitForTimeout(600);
  const to = await p.evaluate(() => ({ lv: document.querySelector('#lv').textContent, titolo: document.querySelector('#titolo-ris').textContent, conta: document.querySelector('#conteggio').textContent, attesi: window.RISTOMAT.filter((x) => x.p === 'TO').length, musei: window.RISTOMAT.filter((x) => x.p === 'TO' && /museo|pinacoteca|fondazione|^GAM|^CAMERA/i.test(x.n)).map((x) => x.n) }));
  dico('Torino: ' + to.conta + ', senza musei', to.lv === 'MONDO 8' && to.titolo === 'Torino' && to.attesi >= 20 && to.conta.includes('× ' + to.attesi + ' posti') && to.musei.length === 0, to);
  dico('nessun errore', err.length === 0, err);
  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
