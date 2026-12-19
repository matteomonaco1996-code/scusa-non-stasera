// Posizione rifiutata o che non risponde: la pagina non deve mai restare ferma.
//  · «muta»: il telefono non risponde affatto (richiesta chiusa senza scegliere). Prima «Vicino a me» restava su
//    «TI CERCO…» per sempre; ora dopo 25 secondi si smette di aspettare e si offre di riprovare o scegliere la zona.
//  · «negata»: detto di no. La finestra propone di ricaricare (il telefono di solito lo richiede) e, se si riprova e
//    resta bloccata, lo dice invece di sembrare ferma.
//   node blocco.js <cartella foto> [indirizzo]
const { chromium, devices } = require('playwright');
const out = process.argv[2], BASE = (process.argv[3] || 'http://localhost:8765/').replace(/index\.html$/, '');
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
(async () => {
  const b = await chromium.launch();
  // modo: 'muta' non risponde mai · 'nega' dice no dopo 1,5 s · 'nega-poi-si' dice no finché la pagina non è ricaricata
  const apri = async (modo, url = BASE + '?mappa=prova&gesti=prova', orologio = false) => {
    const ctx = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    await ctx.addInitScript((modo) => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {}
      const ricaricata = sessionStorage.getItem('prova-caricata') === '1'; sessionStorage.setItem('prova-caricata', '1');
      window.__chieste = 0;
      navigator.geolocation.getCurrentPosition = (si, no) => { window.__chieste++;
        if (modo === 'muta') return;
        if (modo === 'nega' || (modo === 'nega-poi-si' && !ricaricata)) return setTimeout(() => no && no({ code: 1, message: 'denied' }), 1500);
        setTimeout(() => si({ coords: { latitude: 41.8893, longitude: 12.4707, accuracy: 30 } }), 300);
      };
    }, modo);
    const p = await ctx.newPage(); const err = [];
    p.on('pageerror', (e) => err.push(String(e).slice(0, 160)));
    if (orologio) await p.clock.install();
    await p.goto(url); if (orologio) await p.clock.runFor(1200); else await p.waitForTimeout(1200);
    return { ctx, p, err };
  };
  const stato = (p) => p.evaluate(() => ({ finestre: [...document.querySelectorAll('dialog[open]')].map((d) => d.id), tasto: document.querySelector('#m-start .voce').textContent.trim(), titolo: document.querySelector('#pos-t').textContent,
    testo: document.querySelector('#pos-corpo').innerText.replace(/\s+/g, ' ').trim(), tasti: [...document.querySelectorAll('#pos-corpo [data-pos]')].map((x) => x.dataset.pos), dove: document.querySelector('#titolo-ris').textContent, vista: document.querySelector('.main').dataset.view, chieste: window.__chieste }));

  console.log('\n1. Il telefono non risponde alla richiesta');
  let { ctx, p, err } = await apri('muta', undefined, true);
  await p.click('#m-start'); await p.clock.runFor(3000);
  let s = await stato(p);
  dico('subito: il tasto dice «' + s.tasto + '»', /TI CERCO/.test(s.tasto) && s.finestre.length === 0, s);
  await p.clock.runFor(23000);
  s = await stato(p);
  dico('dopo 25 secondi si smette di aspettare: finestra «' + s.titolo + '», il tasto torna «' + s.tasto + '»', s.finestre.includes('dlg-posizione') && /VICINO A ME/i.test(s.tasto) && /non mi ha risposto/.test(s.testo), s);
  dico('la finestra offre «Riprova» e «Scelgo io la zona»', s.tasti.join() === 'attiva,no', s);
  await p.screenshot({ path: out + '/blocco-1-muta.png' });
  await p.click('[data-pos="no"]'); await p.clock.runFor(1500);
  s = await stato(p);
  dico('«Scelgo io la zona» chiude e si va avanti', !s.finestre.includes('dlg-posizione'), s);
  await p.evaluate(() => scrollTo(0, 0)); const prima = s.chieste;
  await p.click('#m-start'); await p.clock.runFor(1000);
  s = await stato(p);
  dico('«Vicino a me» si può ritoccare: parte una richiesta nuova', s.chieste > prima && /TI CERCO/.test(s.tasto), s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n2. Detto di no');
  ({ ctx, p, err } = await apri('nega'));
  await p.click('#m-start'); await p.waitForTimeout(2500);
  s = await stato(p);
  dico('finestra «' + s.titolo + '»: prima cosa, «Hai detto di no per sbaglio? Ricarica la pagina»', s.finestre.includes('dlg-posizione') && /Hai detto di no per sbaglio\?/.test(s.testo) && s.tasti.join() === 'ricarica,attiva,no' && /VICINO A ME/i.test(s.tasto), s);
  await p.screenshot({ path: out + '/blocco-2-negata.png' });
  await p.click('[data-pos="attiva"]'); await p.waitForTimeout(600);
  s = await stato(p);
  dico('«Riprova»: intanto dice «' + s.titolo + '»', /TI CERCO/.test(s.titolo), s);
  await p.waitForTimeout(2200); s = await stato(p);
  dico('e se resta bloccata lo dice: «È ancora bloccata.»', /È ancora bloccata\./.test(s.testo) && s.tasti.includes('no'), s);
  await p.click('#dlg-posizione [data-chiudi]'); await p.waitForTimeout(500);
  s = await stato(p);
  dico('CHIUDI chiude e la pagina resta usabile («' + s.tasto + '»)', s.finestre.length === 0 && /VICINO A ME/i.test(s.tasto), s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n3. Ricarica e richiedimelo');
  ({ ctx, p, err } = await apri('nega-poi-si'));
  await p.click('#m-start'); await p.waitForTimeout(2500);
  await Promise.all([p.waitForNavigation(), p.click('[data-pos="ricarica"]')]); await p.waitForTimeout(3500);
  s = await stato(p);
  dico('la pagina si ricarica e chiede da sola la posizione: stavolta arriva, «' + s.dove + '» sulla mappa', s.chieste >= 1 && /Vicino/.test(s.dove) && s.vista === 'mappa' && s.finestre.length === 0, s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();
  ({ ctx, p, err } = await apri('nega'));
  await p.click('#m-start'); await p.waitForTimeout(2500);
  await Promise.all([p.waitForNavigation(), p.click('[data-pos="ricarica"]')]); await p.waitForTimeout(4000);
  s = await stato(p);
  dico('se anche dopo la ricarica è bloccata, la finestra non ripropone di ricaricare (niente giro a vuoto): restano la guida, «Riprova» e «Scelgo io la zona»', s.finestre.includes('dlg-posizione') && s.tasti.join() === 'attiva,no' && /Impostazioni/.test(s.testo), s);
  await ctx.close();

  console.log('\n4. Dalla finestra FILTRI (?zona=prova)');
  ({ ctx, p, err } = await apri('muta', BASE + '?mappa=prova&gesti=prova&zona=prova', true));
  await p.click('#m-livelli'); await p.clock.runFor(1500);
  await p.click('#fil-mondo [data-fil-mondo="vicino"]'); await p.clock.runFor(26000);
  s = await stato(p);
  dico('«Vicino a me» nei filtri, telefono muto: dopo 25 secondi la finestra della posizione, non un tasto fermo', s.finestre.join() === 'dlg-posizione' && /non mi ha risposto/.test(s.testo), s);
  dico('nessun errore', err.length === 0, err);
  await ctx.close();

  console.log('\n5. La posizione arriva tardi, dopo che si è scelta una città a mano');
  for (const da of ['pagina', 'filtri']) {
    const ctx5 = await b.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
    await ctx5.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {}
      navigator.geolocation.getCurrentPosition = (si) => setTimeout(() => si({ coords: { latitude: 43.7696, longitude: 11.2558, accuracy: 30 } }), 5000); });   // Firenze, dopo 5 secondi
    const q = await ctx5.newPage(); const e5 = []; q.on('pageerror', (e) => e5.push(String(e).slice(0, 160)));
    await q.goto(BASE + '?mappa=prova&gesti=prova&zona=prova'); await q.waitForTimeout(1200);
    if (da === 'pagina') { await q.click('#m-start'); await q.waitForTimeout(800); await q.click('#apri-filtri'); await q.waitForTimeout(500); }
    else { await q.click('#m-livelli'); await q.waitForTimeout(1200); await q.click('#fil-mondo [data-fil-mondo="vicino"]'); await q.waitForTimeout(800); }
    await q.click('#fil-mondo [data-fil-mondo="siena"]'); await q.waitForTimeout(800);
    await q.waitForTimeout(6500);
    const r = await q.evaluate(() => ({ dove: document.querySelector('.dove-sei').innerText.replace(/\s+/g, ' ').trim(), acceso: [...document.querySelectorAll('#fil-mondo [aria-pressed=true]')].map((x) => x.textContent.trim()).join(), tasto: document.querySelector('#m-start .voce').textContent.trim(), finestre: [...document.querySelectorAll('dialog[open]')].map((d) => d.id).join() }));
    await q.click('#filtri-ok'); await q.waitForTimeout(600); await q.click('.seg [data-view="lista"]'); await q.waitForTimeout(600);
    const citta = await q.evaluate(() => [...new Set([...document.querySelectorAll('#cards .card .quart')].map((x) => x.textContent.trim()))]);
    dico('«Vicino a me» dalla ' + da + ', poi Siena mentre il telefono cerca: quando la posizione arriva (Firenze) resta Siena («' + r.dove + '»), con soli posti di Siena', /Siena/.test(r.dove) && /^Siena/.test(r.acceso) && citta.join() === 'Siena' && /VICINO A ME/i.test(r.tasto) && r.finestre === 'dlg-filtri', { r, citta });
    dico('nessun errore', e5.length === 0, e5);
    await ctx5.close();
  }

  await b.close(); console.log(`\n${ok} ok · ${ko} KO`); process.exitCode = ko ? 1 : 0;
})();
