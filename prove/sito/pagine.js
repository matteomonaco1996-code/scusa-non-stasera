// Le pagine per zona (roma/trastevere.html…) e il link «Gioca», che apre il gioco già sul quartiere.  node pagine.js <cartella schermate>
global.SNS_CONTO_VERO = global.SNS_CENTRO_VERO = global.SNS_GESTI_VERO = global.SNS_ZONA_VERO = true;   // come la vede il pubblico
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const out = process.argv[2], BASE = 'http://localhost:8765/', R = path.resolve(__dirname, '..', '..') + '/';
let ok = 0, ko = 0; const dico = (m, c, x) => { c ? ok++ : ko++; console.log((c ? '  ✓ ' : '  ✗ ') + m + (c ? '' : ' → ' + JSON.stringify(x))); };
global.window = {}; require(R + 'locali.js'); const L = new Map(window.RISTOMAT.map((x) => [x.id, x]));
require('child_process').execFileSync('python3', [R + 'strumenti/pagine_zona.py']);   // le pagine si scrivono dalla lista di adesso
(async () => {
  const b = await chromium.launch(), err = [];
  const apri = async (opz, termini) => {
    const c = await b.newContext({ ...opz, reducedMotion: 'reduce' });
    if (termini) await c.addInitScript(() => { try { localStorage.setItem('sns-termini', '1.3'); } catch (e) {} });
    const p = await c.newPage(); p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) err.push(m.text()); }); return p;
  };
  for (const [perc, z] of Object.entries(JSON.parse(fs.readFileSync(R + 'pagine_zona.json', 'utf8'))).filter(([k]) => !k.startsWith('_'))) {
    console.log(perc);
    dico('è nella sitemap e in fondo alla pagina principale', fs.readFileSync(R + 'sitemap.xml', 'utf8').includes('https://ristomat.click/' + perc + '<') && fs.readFileSync(R + 'index.html', 'utf8').includes('href="/' + perc + '"'));
    dico('sul sito viene pubblicata la sua cartella', new RegExp('cp -r .* ' + perc.split('/')[0] + ' ').test(fs.readFileSync(R + '.github/workflows/pubblica.yml', 'utf8')));
    const attesi = z.gruppi.flatMap((g) => g.posti).filter((i) => L.has(i)).map((i) => L.get(i));
    for (const [nome, opz] of [['telefono', devices['iPhone 13']], ['stretto', { viewport: { width: 320, height: 640 } }], ['computer', { viewport: { width: 1280, height: 900 } }]]) {
      const p = await apri(opz); await p.goto(BASE + perc + '.html'); await p.evaluate(() => document.fonts.ready);
      const v = await p.evaluate(() => ({ nomi: [...document.querySelectorAll('.zp-lista h3')].map((e) => e.textContent), testo: document.body.textContent, largo: document.documentElement.scrollWidth - innerWidth,
        maps: [...document.querySelectorAll('.zp-lista a')].every((a) => /^https:\/\/www\.google\.com\/maps\/search\//.test(a.href) && /noopener noreferrer/.test(a.rel)), h1: document.querySelectorAll('h1').length,
        ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).itemListElement.length, bassi: [...document.querySelectorAll('.zp-lista a, .zp .btn')].filter((a) => a.getBoundingClientRect().height < 36).length }));
      dico(nome + ': i posti sono quelli della lista, con il testo di oggi', JSON.stringify(v.nomi) === JSON.stringify(attesi.map((x) => x.n)) && attesi.every((x) => v.testo.includes(x.nt || x.dr)), v.nomi);
      dico(nome + ': niente fuori schermo, un titolo solo, link a Maps corretti e toccabili, dati per i motori completi', v.largo <= 0 && v.h1 === 1 && v.maps && !v.bassi && v.ld === attesi.length, { ...v, testo: 0 });
      await p.evaluate(fs.readFileSync(require.resolve('axe-core'), 'utf8'));
      const a = await p.evaluate(async () => (await axe.run()).violations.filter((x) => ['serious', 'critical'].includes(x.impact)).map((x) => x.id));
      dico(nome + ': accessibilità senza problemi gravi', !a.length, a);
      await p.screenshot({ path: path.join(out, 'zona-' + nome + '.png'), fullPage: true });
      await p.context().close();
    }
    for (const termini of [true, false]) {
      const p = await apri(devices['iPhone 13'], termini); await p.goto(BASE + perc + '.html'); await p.click('.zp .btn');
      if (!termini) { await p.waitForSelector('#dlg-termini[open]'); await p.click('#termini-ok'); }
      await p.waitForFunction((q) => window.SNS && SNS.zona().livello === q, z.quartiere, { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(900);
      const s = await p.evaluate(() => ({ zona: SNS.zona(), url: location.search, vista: document.querySelector('.main').dataset.view }));
      dico('«Gioca» ' + (termini ? '' : '(termini da accettare) ') + 'apre il gioco su ' + z.quartiere, s.zona.livello === z.quartiere && s.url === '', s);
      await p.screenshot({ path: path.join(out, 'zona-gioca-' + (termini ? 'si' : 'primo') + '.png') });
      await p.context().close();
    }
  }
  const p = await apri(devices['iPhone 13'], true); await p.goto(BASE + '?quartiere=%3Cb%3Enonesiste'); await p.waitForTimeout(700);
  const s = await p.evaluate(() => ({ z: SNS.zona().livello, url: location.search }));
  dico('un quartiere che non esiste: il gioco parte normale', s.z === '' && s.url === '', s);
  dico('nessun errore', !err.length, err);
  await b.close(); console.log(`${ok} ok · ${ko} KO`); process.exit(ko ? 1 : 0);
})();
