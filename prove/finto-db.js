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
    return c;
  };
  return b;
};
