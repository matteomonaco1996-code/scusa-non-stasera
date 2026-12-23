// Precaricato da tutte le prove (node -r prove/finto-db.js …; lo fa da solo prove/tutte.js): le chiamate al database VERO del sito non partono mai.
// Rispondono 204 dal browser di prova, così le prove non gonfiano i contatori veri e non lasciano errori in console.
// Le prove che vogliono guardare le chiamate aggiungono dopo la loro regola, che ha la precedenza.
const pw = require('playwright');
const lancia = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const b = await lancia(...a);
  const nuovo = b.newContext.bind(b);
  b.newContext = async (...x) => {
    const c = await nuovo(...x);
    await c.route(/^https:\/\/[a-z0-9-]+\.supabase\.co\//, (r) => r.fulfill({ status: 204, body: '' }));
    // Le pagine del sito ammettono collegamenti solo verso il database vero (regola di sicurezza, CSP). Molte prove usano
    // un database finto (finto.supabase.co): nella COPIA LOCALE del sito lo si aggiunge agli indirizzi ammessi, altrimenti
    // il browser bloccherebbe le chiamate prima ancora che le prove le intercettino. Il sito pubblicato non viene toccato.
    await c.route((u) => (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && /(\/|\.html)$/.test(u.pathname), async (r) => {
      if (r.request().resourceType() !== 'document') return r.fallback();
      let risposta;
      try { risposta = await r.fetch(); } catch (e) { return r.fallback(); }
      if (!/text\/html/.test(risposta.headers()['content-type'] || '')) return r.fulfill({ response: risposta });
      const pagina = (await risposta.text()).replace(/(connect-src 'self' https:\/\/[a-z0-9]+\.supabase\.co wss:\/\/[a-z0-9]+\.supabase\.co)/, '$1 https://finto.supabase.co wss://finto.supabase.co');
      return r.fulfill({ response: risposta, body: pagina });
    });
    // Da quando gli account sono aperti a tutti (config.js → conto: true) chi non ha fatto l'accesso vede solo i primi
    // posti di ogni elenco e non la mappa. Le prove di base guardano il gioco per intero (elenchi completi, mappa aperta)
    // e senza la parte degli account: per loro, nella pagina del gioco, gli account risultano quindi spenti, qualunque
    // cosa la prova faccia a config.js; vale anche per le prove sul sito pubblicato. Che cosa vede chi non è entrato,
    // e chi lo è, lo provano coin, conta-vero e l'ultima parte di vivo3.
    // Le prove che vogliono la configurazione così com'è scrivono, prima di aprire il contesto:
    //   global.SNS_CONTO_VERO = true;
    // Con conto: false o "prova" questa regola non cambia nulla. Le altre pagine (monitoraggio, privacy, termini) non
    // vengono toccate: lì il muro non esiste, e la pagina di monitoraggio legge «conto» per mostrare la moderazione.
    // Lo stesso per la mappa al centro (config.js → mappaCentro: true): le prove di base guardano il percorso di sempre,
    // quindi per loro vale come "prova" (solo con ?mappa=prova nell'indirizzo). centro.js la prova così com'è scrivendo
    //   global.SNS_CENTRO_VERO = true;
    const conto = !global.SNS_CONTO_VERO, centro = !global.SNS_CENTRO_VERO, gesti = !global.SNS_GESTI_VERO, zona = !global.SNS_ZONA_VERO;   // lo stesso per mappaGesti: true (dal 19 dicembre 2026): global.SNS_GESTI_VERO = true
    // Il sito si apre sulla mappa (config.js → diretta: true, dal 23 dicembre 2026). Vale solo con tutto il resto acceso, quindi tocca
    // le prove che usano la configurazione vera. Lì i due tasti d'apertura non ci sono più: si passa da quelli che ne hanno preso il posto.
    // Le prove che vogliono l'apertura di prima (il sito a interruttore spento) scrivono: global.SNS_DIRETTA_SPENTA = true
    const spenta = !!global.SNS_DIRETTA_SPENTA;
    { const altri = { '#m-livelli': '#altre-citta', '#m-start': '#centra-mappa' }, np = c.newPage.bind(c);
      c.newPage = async (...z) => { const p = await np(...z), clic = p.click.bind(p); p.click = async (s, ...z) => {
        if (!altri[s] || !await p.evaluate(() => document.body.classList.contains('diretta'))) return clic(s, ...z);
        await clic(altri[s], ...z); if (s === '#m-livelli') await clic('#fil-livello-apri');   // «Altre città» mostra le città: i quartieri si aprono con un tocco in più
      }; return p; }; }
    if (conto || centro || gesti || zona || spenta) await c.addInitScript(([conto, centro, gesti, zona, spenta]) => {
      if (!/\/(index\.html)?$/.test(location.pathname)) return;
      let cfg;
      try { Object.defineProperty(window, 'SNS_CONFIG', { configurable: true, enumerable: true, get: () => cfg, set: (x) => { cfg = x;
        if (spenta && x) x.diretta = false;
        if (conto && x && x.conto === true) x.conto = false;
        if (centro && x && x.mappaCentro === true) x.mappaCentro = 'prova';
        if (gesti && x && x.mappaGesti === true) x.mappaGesti = 'prova';
        if (zona && x && x.zonaFiltri === true) x.zonaFiltri = 'prova'; } }); } catch (e) {}   // zona dentro FILTRI (per tutti dal 19 dicembre 2026): global.SNS_ZONA_VERO = true

    }, [conto, centro, gesti, zona, spenta]);
    return c;
  };
  return b;
};
