// Scusa, non stasera — logica di gioco (mondi, livelli, power-up, risultati, mappa).
// Espone window.SNS per js/conto.js (account, punti, recensioni).
(() => {
  "use strict";
  // Chi arriva in http passa a https. La regola vera è "Enforce HTTPS" nelle impostazioni di GitHub Pages:
  // questo è solo un paracadute, e non vale per le pagine senza script (privacy, termini).
  if (location.protocol === "http:" && !/^(localhost|127\.|\[::1\])/.test(location.hostname)) {
    location.replace("https://" + location.host + location.pathname + location.search + location.hash);
    return;
  }
  const DATA = window.RISTOMAT || [];
  const META = window.RISTOMAT_META || {};
  if (!DATA.length) {   // la lista dei posti non è arrivata (connessione che va e viene): lo si dice, e si offre di riprovare
    document.body.classList.add("senza-lista");
    const s = document.querySelector("#spiega"), b = document.createElement("button");
    b.type = "button"; b.textContent = "Riprova"; b.addEventListener("click", () => location.reload());
    if (s) { s.textContent = "Non riesco a caricare la lista dei posti: forse la connessione va e viene. "; s.after(b); }
    return;
  }

  // ---------- Icone a pixel (8x8) ----------
  const ICO = {
    casa:    ["...##...", "..####..", ".######.", "########", ".#....#.", ".#.##.#.", ".#.##.#.", ".######."],
    tavola:  ["#.#..#..", "#.#.##..", "#.#.##..", "###.##..", ".#..##..", ".#...#..", ".#...#..", ".#...#.."],
    pizza:   ["########", "########", ".##.###.", ".######.", "..#.##..", "..####..", "...##...", "...##..."],
    calice:  [".#....#.", ".######.", ".######.", "..####..", "...##...", "...##...", "...##...", "..####.."],
    boccale: [".####...", "######..", "#.##.###", "#.##.#.#", "#.##.#.#", "#.##.###", "#.##.#..", "######.."],
    tazza:   ["...#.#..", "..#.#...", "........", "######..", "#....###", "#....#.#", "#....###", ".####..."],
    mondo:   ["..####..", ".#.##.#.", "#..#...#", "######.#", "#.#..###", "#..#...#", ".#.##.#.", "..####.."],
    panino:  ["..####..", ".######.", "########", "........", "########", ".######.", "........", ".######."],
    pesce:   ["........", "....###.", "#..#####", "##.###.#", "#######.", "#..#####", "....###.", "........"],
    carne:   [".....##.", "....####", "...#####", "..####..", ".####...", "###.....", "##......", "#......."],
    borsa:   ["..####..", "..#..#..", "########", "########", "########", "########", "########", "########"],
    mistero: ["..####..", ".##..##.", ".....##.", "....##..", "...##...", "...##...", "........", "...##..."],
    filtro:  ["########", ".######.", "..####..", "...##...", "...##...", "...##...", "...##...", "........"],
    stella:  ["...##...", "...##...", "########", ".######.", "..####..", ".##..##.", ".#....#.", "........"],
    moneta:  ["..####..", ".#....#.", "#..##..#", "#..#...#", "#..#...#", "#..##..#", ".#....#.", "..####.."],
    restart: ["..###.##", ".#...###", "#....###", "#.......", "#.......", "#......#", ".#....#.", "..####.."],
    pin:     ["..####..", ".######.", ".##..##.", ".##..##.", ".######.", "..####..", "...##...", "...##..."],
    zona:    ["###..###", "###..###", "###..###", "........", "........", "###..###", "###..###", "###..###"],
  };
  function svg(nome) {
    let d = "";
    (ICO[nome] || ICO.mistero).forEach((r, y) => [...r].forEach((c, x) => { if (c === "#") d += `M${x} ${y}h1v1h-1z`; }));
    return `<svg class="pxi" viewBox="0 0 8 8" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  }

  const PW = {
    trattoria:  ["Come a casa", "casa"],
    ristorante: ["A tavola", "tavola"],
    pizza:      ["Pizza, ovvio", "pizza"],
    vino:       ["Un calice", "calice"],
    bar:        ["Due drink", "boccale"],
    dolce:      ["Dolce & caffè", "tazza"],
    mondo:      ["Giro del mondo", "mondo"],
    street:     ["Al volo", "panino"],
    pesce:      ["Sapore di mare", "pesce"],
    carne:      ["Brace & carne", "carne"],
    bottega:    ["Spesa golosa", "borsa"],
    altro:      ["Da scoprire", "mistero"],
  };
  const FASCE = [
    { max: 10, nome: "Sotto casa", diff: "EASY", sotto: "fino a 10 minuti a piedi" },
    { max: 25, nome: "Due passi", diff: "NORMAL", sotto: "10–25 minuti a piedi" },
    { max: Infinity, nome: "Vale il viaggio", diff: "HARD", sotto: "oltre 25 minuti: bici, mezzi o motorino" },
  ];
  const PAGINA = 30;

  const $ = (s) => document.querySelector(s);
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtGiorno = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric" });
  const fmtKm = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });
  const ridotto = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = () => matchMedia("(max-width: 960px)").matches;
  const scorri = (el, block = "start") => el && el.scrollIntoView({ behavior: ridotto() ? "auto" : "smooth", block });
  const memoria = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* memoria non disponibile */ } },
  };

  memoria.set("sns-posizione", null);   // una nota che il sito non usa più (ricordava la vecchia finestra d'apertura): se c'è, si cancella

  // ---------- Contatori anonimi ----------
  // Aggiungono uno al numero del giorno ("oggi 42 visite") e basta: niente cookie, niente identificativi,
  // niente nel browser, nessun legame con l'account. Sono attivi solo se in config.js c'è il database.
  // Chi ha acceso nel browser "non tracciare" (Do Not Track o Global Privacy Control) non viene contato.
  // I nomi ammessi sono elencati in supabase/statistiche.sql: gli altri vengono ignorati dal database.
  const CFG = window.SNS_CONFIG || {};
  const CONTA_URL = CFG.supabaseUrl && CFG.supabaseKey && CFG.statistiche !== false ? String(CFG.supabaseUrl).replace(/\/+$/, "") + "/rest/v1/rpc/conta" : "";
  function mandaConteggio(indirizzo, corpo) {
    if (!CONTA_URL || navigator.globalPrivacyControl || navigator.doNotTrack === "1") return;
    const testa = { "Content-Type": "application/json", apikey: CFG.supabaseKey };
    if (/^eyJ/.test(CFG.supabaseKey)) testa.Authorization = "Bearer " + CFG.supabaseKey;   // chiavi del vecchio tipo
    try { fetch(indirizzo, { method: "POST", keepalive: true, headers: testa, body: JSON.stringify(corpo) }).catch(() => {}); } catch (e) { /* contare non deve mai rompere il gioco */ }
  }
  const conta = (...eventi) => mandaConteggio(CONTA_URL, { p_eventi: eventi });
  // Una visita = un'apertura del sito. Ricaricare la pagina o tornare indietro non conta di nuovo.
  const ARRIVO = ((performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {}).type;
  const VISITA_NUOVA = ARRIVO !== "reload" && ARRIVO !== "back_forward";
  // Quale quartiere o località viene scelto: un numero per giorno e per zona, niente su chi l'ha scelto
  // Il sito è aperto dentro il browser interno di un'app (Instagram, Facebook, TikTok…)? Lì la posizione spesso
  // non arriva. Serve solo ai contatori: quante aperture, e com'è andata la posizione. Non viene salvato quale app.
  const IN_APP = (() => {
    const ua = navigator.userAgent || "";
    const daSchermo = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;   // il sito messo sulla schermata Home non è «dentro un'app»
    return !daSchermo && (/Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|LinkedInApp|Snapchat|; wv\)/.test(ua) || (/iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua)));
  })();
  const contaZona = (nome) => { if (nome) mandaConteggio(CONTA_URL + "_livello", { p_livello: nome }); };
  // Una chiamata a una funzione del database aperta a tutti (le comitive). Restituisce il risultato, oppure lancia un
  // errore con un messaggio da mostrare: quello scritto nella funzione se l'ha rifiutata lei, altrimenti uno generico.
  async function rpc(nome, args) {
    const testa = { "Content-Type": "application/json", apikey: CFG.supabaseKey };
    if (/^eyJ/.test(CFG.supabaseKey)) testa.Authorization = "Bearer " + CFG.supabaseKey;
    let r;
    try { r = await fetch(String(CFG.supabaseUrl).replace(/\/+$/, "") + "/rest/v1/rpc/" + nome, { method: "POST", headers: testa, body: JSON.stringify(args || {}) }); }
    catch (e) { throw new Error("Non riesco a collegarmi: controlla la connessione e riprova."); }
    let j = null;
    try { const t = await r.text(); j = t ? JSON.parse(t) : null; } catch (e) { /* risposta vuota o non leggibile */ }
    if (r.ok) return j;
    const voluto = j && (j.code === "P0001" || j.code === "P0002");   // "raise exception" delle nostre funzioni
    const e = new Error(voluto ? j.message : "Qualcosa non ha funzionato: riprova tra poco.");
    e.codice = j && j.code;
    throw e;
  }
  // Comitive: accese solo se c'è il database e in config.js c'è  comitive: true
  const COMITIVE = !!(CFG.supabaseUrl && CFG.supabaseKey && CFG.comitive === true);
  // Account (accesso, Coin, check-in, recensioni). In config.js:  conto: true = accesi per tutti · false = spenti ·
  // "prova" = accesi solo per chi apre il sito con ?conto=prova in fondo all'indirizzo (per provarli prima di aprirli a tutti).
  const CONTO = !!(CFG.supabaseUrl && CFG.supabaseKey) &&
    (CFG.conto === "prova" ? /[?&]conto=prova(&|$)/.test(location.search) : CFG.conto !== false);
  // Account accesi: esiste il check-in. Serve ai testi: lì la posizione parte verso il sito, altrove no.
  const CON_CHECKIN = CONTO;
  // Muro dell'accesso. Con gli account accesi e in config.js  ospiti: 3  chi non è entrato vede solo i primi 3 posti di
  // ogni elenco e non la mappa; gli inviti restano liberi. Senza quel numero il muro non c'è.
  // È un invito a registrarsi, non una cassaforte: i posti stanno comunque in locali.js, che è un file pubblico.
  const OSPITI = CONTO && Number.isInteger(CFG.ospiti) && CFG.ospiti >= 0 ? CFG.ospiti : null;
  // Gettoni degli ospiti. Dove c'è il muro, con  gettoniOspiti: 3  in config.js chi non è entrato pesca 3 volte per
  // visita; poi il gettone chiede di entrare (0 = gettone solo per chi ha un account). Senza quel numero il gettone
  // resta senza limite per tutti. Il conto sta in memoria (gt.daOspite): riparte quando la pagina viene ricaricata o
  // riaperta, e nel browser non si salva niente. Come il muro: un invito, non una cassaforte.
  const GETTONI = OSPITI !== null && Number.isInteger(CFG.gettoniOspiti) && CFG.gettoniOspiti >= 0 ? CFG.gettoniOspiti : null;
  // Chi ha già una sessione nel browser parte «dentro»: così il muro non lampeggia mentre conto.js controlla l'accesso.
  let dentro = OSPITI === null || !!memoria.get("sns-sessione");
  const ospite = () => OSPITI !== null && !dentro;
  // Mappa al centro (in prova dal 18 dicembre 2026). In config.js  mappaCentro: "prova" = solo per chi apre il sito con
  // ?mappa=prova in fondo all'indirizzo · true = per tutti · false o assente = come prima. Vale solo per chi è entrato:
  // per gli ospiti la mappa resta chiusa dal muro e il sito è quello di sempre. Con la mappa al centro, dopo «vicino a me»
  // o la zona si arriva sulla mappa, il power-up si sceglie dalla tendina FILTRI e lo sfondo di CARTO è sempre acceso
  // (prima di accenderla per tutti va aggiornata privacy.html, che oggi dice: CARTO solo se premi il pulsante).
  const MAPPA_CENTRO = CFG.mappaCentro === "prova" ? /[?&]mappa=prova(&|$)/.test(location.search) : CFG.mappaCentro === true;
  // mappaOspiti: anche chi non ha fatto l'accesso arriva sulla mappa, con i soli posti che vede nell'elenco e una riga che invita a entrare
  const CENTRO_OSPITI = CFG.mappaOspiti === true;
  const alCentro = () => MAPPA_CENTRO && (CENTRO_OSPITI || !ospite());
  // Gesti della mappa vera (in prova dal 19 dicembre 2026). Con la mappa al centro la mappa la muove MapLibre da sé, con i
  // gesti delle app di mappe (un dito, due dita, inerzia, doppio tocco); puntini, gruppi e schede sono suoi elementi.
  // In config.js  mappaGesti: "prova" = solo aprendo il sito con ?gesti=prova · true = per tutti · false o assente = no.
  const ZONA_FILTRI = CFG.zonaFiltri === "prova" ? /[?&]zona=prova(&|$)/.test(location.search) : CFG.zonaFiltri === true;
  const GESTI = CFG.mappaGesti === "prova" ? /[?&]gesti=prova(&|$)/.test(location.search) : CFG.mappaGesti === true;
  // Il sito si apre sulla mappa (in prova dal 23 dicembre 2026). In config.js  diretta: "prova" = solo aprendo il sito con
  // ?diretta=prova · true = per tutti · false o assente = come prima. Vale solo con mappa al centro, ospiti e zona nei FILTRI accesi.
  // Da ospite si vedono tutti i puntini; a contare sono le schede che si aprono (vedi «puoAprire»).
  const DIRETTA = MAPPA_CENTRO && CENTRO_OSPITI && ZONA_FILTRI && (CFG.diretta === "prova" ? /[?&]diretta=prova(&|$)/.test(location.search) : CFG.diretta === true);
  function accedi() { if (SNS.accedi) SNS.accedi(); else toast("L’accesso non si è caricato: ricarica la pagina."); }
  if (CON_CHECKIN) $("#privacy-pos").textContent = "La posizione resta sul tuo dispositivo: la inviamo solo quando fai un check-in, e non la salviamo.";
  // Da dove arriva la visita: solo una categoria tra poche, mai l'indirizzo della pagina di provenienza.
  // Con ?da=instagram (o qr, volantino, amici…) in fondo al link che condividi la decidi tu.
  function provenienza() {
    const da = (new URLSearchParams(location.search).get("da") || "").toLowerCase();
    if (["google", "instagram", "facebook", "whatsapp", "tiktok", "telegram", "qr", "volantino", "amici"].includes(da)) return da;
    const ua = navigator.userAgent || "";
    if (/Instagram/i.test(ua)) return "instagram";
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "facebook";
    if (/TikTok|musical_ly/i.test(ua)) return "tiktok";
    let h = "";
    try { h = new URL(document.referrer).hostname; } catch (e) { /* nessuna provenienza */ }
    if (!h || h === location.hostname) return "diretto";
    const noti = [["google", /(^|\.)google\./], ["instagram", /instagram\.com$/], ["facebook", /(facebook|fb)\.com$/], ["whatsapp", /whatsapp\.(com|net)$/], ["tiktok", /tiktok\.com$/], ["telegram", /(^|\.)(t\.me|telegram\.org)$/]];
    return (noti.find(([, re]) => re.test(h)) || ["altro"])[0];
  }

  // ---------- Mondi e livelli ----------
  const CITTA = ["Firenze", "Venezia", "Milano", "Bologna", "Siena", "Torino"];   // le città che sono un mondo a sé (l'elenco è anche in strumenti/livelli_sql.py). Le nuove in fondo: così i numeri dei mondi non cambiano
  // Torino comprende la provincia (nella lista c’è Rivoli).
  // «Napoli & dintorni» (21 dicembre 2026): tutta la Campania, divisa per località come Fuori porta. Anche con un posto solo una località ha il suo nome
  const mondoDi = (x) => x.c === "Roma" ? "roma" : CITTA.includes(x.c) ? x.c.toLowerCase() : x.p === "TO" ? "torino" : x.r === "Campania" ? "napoli" : "fuori";
  const perCitta = DATA.reduce((m, x) => (m[x.c] = (m[x.c] || 0) + 1, m), {});
  const perId = new Map();
  DATA.forEach((x, i) => {
    x.i = i; x.m = mondoDi(x);
    x.l = x.m === "roma" ? (x.q || "Periferia") : x.m === "fuori" || x.m === "napoli" ? (perCitta[x.c] >= (x.m === "napoli" ? 1 : 3) && x.c !== "Altre località" ? x.c : `Altro in ${x.r}`) : "";
    x.h = norm([x.n, x.a, x.nt, x.dr, x.c, x.q, PW[x.t] && PW[x.t][0]].join(" "));
    perId.set(x.id, x);
  });
  const MONDI = [{ id: "roma", nome: "Roma" }, { id: "fuori", nome: "Fuori porta" }, ...CITTA.map((c) => ({ id: c.toLowerCase(), nome: c })), { id: "napoli", nome: "Napoli & dintorni" }]   // Fuori porta subito dopo Roma
    .map((m, k) => ({ ...m, w: k + 1, n: DATA.filter((x) => x.m === m.id).length })).filter((m) => m.n);

  const LIVELLI = {};
  {
    const q = (META.quartieri || []).filter((z) => DATA.some((x) => x.l === z.n));
    const aree = (META.aree || []).map((a) => ({ nome: a, livelli: q.filter((z) => z.a === a) })).filter((a) => a.livelli.length);
    if (DATA.some((x) => x.l === "Periferia")) aree.push({ nome: "Fuori dal centro", livelli: [{ n: "Periferia" }] });
    let k = 0;
    aree.forEach((a) => a.livelli.forEach((z) => { z.cod = `1-${String(++k).padStart(2, "0")}`; z.conta = DATA.filter((x) => x.l === z.n).length; }));
    LIVELLI.roma = aree;
    const somma = (o) => Object.values(o).reduce((s, v) => s + v, 0);
    // I mondi divisi per località, regione per regione. «primo» è sempre la prima località, anche se un'altra avesse più posti
    const perLocalita = (id, primo) => {
      const reg = {};
      DATA.filter((x) => x.m === id).forEach((x) => { reg[x.r] = reg[x.r] || {}; reg[x.r][x.l] = (reg[x.r][x.l] || 0) + 1; });
      const w = MONDI.find((m) => m.id === id);
      let j = 0;
      return Object.entries(reg).sort((a, b) => (primo in b[1]) - (primo in a[1]) || somma(b[1]) - somma(a[1])).map(([r, cs]) => ({
        nome: r,
        livelli: Object.entries(cs).sort((a, b) => (b[0] === primo) - (a[0] === primo) || a[0].startsWith("Altro") - b[0].startsWith("Altro") || b[1] - a[1] || a[0].localeCompare(b[0], "it"))
          .map(([c, n]) => ({ n: c, conta: n, cod: `${w ? w.w : 6}-${String(++j).padStart(2, "0")}` })),
      }));
    };
    LIVELLI.fuori = perLocalita("fuori", "Tivoli");
    LIVELLI.napoli = perLocalita("napoli", "Napoli");
  }
  const tuttiLivelli = (m) => (LIVELLI[m] || []).flatMap((a) => a.livelli);
  // Come si chiama una zona per chi usa il sito: a Roma «quartiere» (con il numero che ha sulla mappa), fuori porta
  // «località». La parola «livello» resta solo nel programma: per un luogo fa pensare a una difficoltà, e confondeva.
  const numeroDi = (z) => String(+((z.cod || "").split("-")[1] || 0));
  const etichetta = (z, mondo) => (mondo === "roma" ? (z.n === "Periferia" ? "ZONA" : `QUARTIERE ${numeroDi(z)}`) : "LOCALITÀ");
  const areaDi = (z, mondo) => ((LIVELLI[mondo] || []).find((a) => a.livelli.includes(z)) || {}).nome || "";
  const centro = (lv) => {
    const z = (META.quartieri || []).find((q) => q.n === lv);
    if (z) return z;
    const arr = DATA.filter((x) => x.l === lv);
    return arr.length ? { la: arr.reduce((s, x) => s + x.la, 0) / arr.length, lo: arr.reduce((s, x) => s + x.lo, 0) / arr.length } : null;
  };

  // Tevere da nord a sud, dal tracciato di OpenStreetMap semplificato (© OpenStreetMap contributors, ODbL)
  const TEVERE = [
    [41.9673, 12.4957], [41.9666, 12.4983], [41.9663, 12.5028], [41.9657, 12.5042], [41.9650, 12.5049],
    [41.9638, 12.5049], [41.9616, 12.5038], [41.9603, 12.5025], [41.9596, 12.5012], [41.9591, 12.4985],
    [41.9591, 12.4955], [41.9598, 12.4924], [41.9598, 12.4901], [41.9595, 12.4896], [41.9590, 12.4892],
    [41.9578, 12.4888], [41.9566, 12.4888], [41.9551, 12.4895], [41.9537, 12.4908], [41.9496, 12.4987],
    [41.9485, 12.5005], [41.9474, 12.5018], [41.9466, 12.5025], [41.9455, 12.5025], [41.9443, 12.5020],
    [41.9435, 12.5013], [41.9428, 12.5003], [41.9425, 12.4995], [41.9421, 12.4967], [41.9421, 12.4932],
    [41.9416, 12.4884], [41.9413, 12.4873], [41.9408, 12.4865], [41.9402, 12.4861], [41.9390, 12.4858],
    [41.9355, 12.4870], [41.9347, 12.4869], [41.9340, 12.4866], [41.9334, 12.4860], [41.9329, 12.4850],
    [41.9328, 12.4839], [41.9330, 12.4832], [41.9360, 12.4791], [41.9366, 12.4773], [41.9366, 12.4750],
    [41.9361, 12.4700], [41.9355, 12.4664], [41.9343, 12.4641], [41.9330, 12.4623], [41.9315, 12.4609],
    [41.9295, 12.4598], [41.9283, 12.4595], [41.9265, 12.4597], [41.9254, 12.4602], [41.9243, 12.4613],
    [41.9231, 12.4632], [41.9218, 12.4684], [41.9213, 12.4693], [41.9203, 12.4702], [41.9187, 12.4708],
    [41.9160, 12.4706], [41.9139, 12.4709], [41.9102, 12.4722], [41.9068, 12.4743], [41.9054, 12.4744],
    [41.9045, 12.4740], [41.9034, 12.4730], [41.9029, 12.4721], [41.9023, 12.4702], [41.9018, 12.4654],
    [41.9011, 12.4642], [41.9005, 12.4637], [41.8999, 12.4635], [41.8991, 12.4636], [41.8965, 12.4656],
    [41.8916, 12.4718], [41.8898, 12.4780], [41.8886, 12.4796], [41.8871, 12.4794], [41.8859, 12.4783],
    [41.8843, 12.4766], [41.8808, 12.4715], [41.8800, 12.4708], [41.8787, 12.4700], [41.8774, 12.4699],
    [41.8759, 12.4703], [41.8716, 12.4721], [41.8687, 12.4736], [41.8672, 12.4747], [41.8654, 12.4768],
    [41.8638, 12.4773], [41.8630, 12.4770], [41.8620, 12.4760], [41.8607, 12.4731], [41.8600, 12.4696],
    [41.8599, 12.4643], [41.8593, 12.4624], [41.8586, 12.4616], [41.8554, 12.4606], [41.8538, 12.4607],
    [41.8527, 12.4616], [41.8522, 12.4625], [41.8493, 12.4702], [41.8488, 12.4709], [41.8480, 12.4714],
    [41.8470, 12.4713], [41.8467, 12.4711], [41.8461, 12.4699], [41.8443, 12.4637], [41.8412, 12.4600],
    [41.8360, 12.4553], [41.8334, 12.4524], [41.8312, 12.4494], [41.8264, 12.4404], [41.8260, 12.4379],
    [41.8262, 12.4355], [41.8274, 12.4335], [41.8319, 12.4298], [41.8332, 12.4277], [41.8332, 12.4253],
    [41.8328, 12.4242], [41.8321, 12.4231], [41.8312, 12.4221], [41.8305, 12.4216], [41.8286, 12.4210],
  ];

  const INIZIO = { mondo: "roma", livello: "", vicino: false, pos: null, posLv: "", voglia: "", q: "", mostrati: PAGINA, vista: DIRETTA ? "mappa" : "lista", pescato: null };
  const stato = { ...INIZIO };
  // C'è qualcosa da azzerare? Serve a mostrare RESTART solo quando ha senso.
  const inCorso = () => stato.vicino || !!stato.pos || !!stato.livello || stato.mondo !== INIZIO.mondo || !!stato.voglia || !!stato.q || stato.pescato !== null;

  // ---------- Distanze e link ----------
  function km(a, b) {
    const R = 6371, r = Math.PI / 180;
    const h = Math.sin((b.la - a.la) * r / 2) ** 2 + Math.cos(a.la * r) * Math.cos(b.la * r) * Math.sin((b.lo - a.lo) * r / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const minuti = (k) => Math.max(1, Math.round(k * 1000 * 1.3 / 80));
  function distanza(x) {
    if (!stato.pos) return "";
    const m = minuti(x.km);
    return m <= 45 ? `${m} min<small>a piedi</small>` : `${x.km < 100 ? fmtKm.format(x.km) : Math.round(x.km)} km<small>da qui</small>`;
  }
  const distTesto = (x) => distanza(x).replace(/<small>(.*?)<\/small>/, " $1");
  const fascia = (x) => FASCE.findIndex((f) => minuti(x.km) <= f.max);
  const sembraIndirizzo = (x) => !x.a || /^segnaposto/i.test(x.n) || /^(via|viale|piazza|piazzale|largo|vicolo)\b/i.test(x.n);
  const dest = (x) => sembraIndirizzo(x) ? `${x.la},${x.lo}` : `${x.n}, ${x.a}`;
  const STRADA = "https://www.google.com/maps/dir/", PAGINA_MAPS = "https://www.google.com/maps/search/";
  const linkMaps = (x) => PAGINA_MAPS + "?api=1&query=" + encodeURIComponent(dest(x));
  const linkVai = (x) => STRADA + "?api=1&travelmode=walking&destination=" + encodeURIComponent(dest(x));
  const luogo = (x) => x.m === "roma" ? (x.l === "Periferia" ? "Roma" : x.l) : x.c === "Altre località" ? (x.r || "") : x.c;
  const via = (x) => (x.a || "").replace(/,\s*\d{5}.*$/, "");
  const EXT = 'target="_blank" rel="noopener noreferrer"';

  // ---------- Moneta: donazione facoltativa. Compare solo se in config.js c'è un link https ----------
  const DONA = (() => { try { const u = new URL((window.SNS_CONFIG || {}).donazione || ""); return u.protocol === "https:" ? u.href : ""; } catch (e) { return ""; } })();
  const moneta = () => DONA ? `<button class="moneta" type="button" data-moneta>${svg("tazza")}Offri un caffè</button>` : "";
  // Con un link PayPal.Me l'importo si può mettere nell'indirizzo (…/2EUR): la pagina di PayPal si apre già compilata
  const linkDona = (euro) => /^https:\/\/(www\.)?paypal\.me\//i.test(DONA) && euro ? DONA.replace(/\/+$/, "") + "/" + euro + "EUR" : DONA;
  function importiMoneta() {
    const importi = /^https:\/\/(www\.)?paypal\.me\//i.test(DONA) ? [1, 2, 5] : [];
    return importi.map((n) => `<a class="moneta-importo px" href="${esc(linkDona(n))}" ${EXT} data-dona="${n}" aria-label="Offri ${n} euro con PayPal">${svg("tazza")}<b>${n} €</b></a>`).join("") +
      `<a class="moneta-importo px" href="${esc(DONA)}" ${EXT} data-dona="altro" aria-label="Offri la cifra che vuoi con PayPal">${svg("tazza")}<b>${importi.length ? "Altro" : "Offri"}</b></a>`;
  }
  function apriMoneta() {
    conta("dona_apri");
    $("#monete").innerHTML = importiMoneta();
    const d = $("#dlg-moneta"); if (!d.open) d.showModal();
  }
  // Prima di aprire Google Maps verso un posto ("Portami lì" e "Orari su Maps"): una finestra con il pulsante
  // per proseguire in cima e, sotto, la moneta. Lo stesso riquadro sta nella finestra "Proponilo".
  // In config.js, monetaPrima = "sempre" (ogni volta), "una" (una volta per visita) oppure "mai".
  const PRIMA = (window.SNS_CONFIG || {}).monetaPrima || "sempre";
  const INVITI = (window.SNS_CONFIG || {}).inviti !== false;   // "Proponilo": l'invito da mandare a qualcuno
  let giaChiesto = false;
  // Restituisce true se ha fermato il clic per mostrare la finestra.
  function primaDiAndare(e, a) {
    if (!DONA || PRIMA === "mai" || (PRIMA === "una" && giaChiesto)) return false;
    giaChiesto = true;
    e.preventDefault();
    const v = $("#vai-ora");
    v.href = a.href;
    v.textContent = a.href.startsWith(STRADA) ? "▶ PORTAMI LÌ" : "▶ ORARI SU MAPS";
    $("#monete-vai").innerHTML = importiMoneta();
    const d = $("#dlg-vai"); if (!d.open) d.showModal();
    return true;
  }
  // Moneta, importi e link a Maps. È agganciata al documento e ai fumetti della mappa: il segno sull'evento
  // evita che lo stesso clic venga gestito (e contato) due volte.
  function suClic(e) {
    if (e.snsVisto) return;
    e.snsVisto = true;
    if (DONA && e.target.closest("[data-moneta]")) return apriMoneta();
    const m = e.target.closest("[data-dona]");
    if (m) return conta("dona_" + m.dataset.dona);
    versoMaps(e);
  }
  // Lo stesso riquadro della donazione di "Prima di andare", da mettere in un'altra finestra: il testo si prende
  // da lì (index.html), così le spiegazioni e le avvertenze restano scritte in un posto solo.
  function riquadroDona() {
    const box = DONA && PRIMA !== "mai" && $("#dlg-vai .dona-box");
    if (!box) return "";
    const copia = box.cloneNode(true), monete = copia.querySelector(".monete"), note = $("#dlg-vai .dona-box + small");
    if (monete) { monete.removeAttribute("id"); monete.innerHTML = importiMoneta(); }
    return copia.outerHTML + (note ? note.outerHTML : "");
  }
  // Ogni clic verso Google Maps: "Portami lì" (indicazioni), "Orari su Maps" (la pagina del posto) e il pulsante
  // per proseguire nella finestra. "portami" = pulsante toccato; "vai" e "maps" = Maps si è aperto davvero.
  function versoMaps(e) {
    const a = e.target.closest('a[href^="https://www.google.com/maps/"]');
    if (!a) return;
    const strada = a.href.startsWith(STRADA);
    if (a.id === "vai-ora") return conta(strada ? "vai" : "maps");
    if (!strada && !a.href.startsWith(PAGINA_MAPS)) return conta("maps");   // il link alla lista su Google, in fondo alla pagina
    if (strada) conta("portami");
    if (!primaDiAndare(e, a)) conta(strada ? "vai" : "maps");
  }

  // ---------- Filtri ----------
  // I tipi di posto accesi (power-up): più d'uno insieme, per esempio «Un calice» e «Due drink». In stato.voglia
  // stanno in fila separati da virgole e sempre nello stesso ordine ("vino,bar" e "bar,vino" sono la stessa scelta),
  // così la cronologia del browser li salva e li confronta come una parola sola.
  let vogliaLetta = null, tipiAccesi = new Set();
  const accesi = () => {
    if (stato.voglia !== vogliaLetta) { vogliaLetta = stato.voglia; tipiAccesi = new Set((stato.voglia || "").split(",").filter((k) => PW[k])); }
    return tipiAccesi;
  };
  const voglie = () => Object.keys(PW).filter((k) => accesi().has(k));
  const elenco = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1]);
  const nomiVoglie = (f = (n) => n) => elenco(voglie().map((k) => f(PW[k][0])));
  // Accende il tipo spento, spegne quello acceso; "" (Tutto) li spegne tutti
  const cambiaVoglia = (v) => (!v ? "" : Object.keys(PW).filter((k) => (k === v ? !accesi().has(k) : accesi().has(k))).join(","));
  // Solo tipo di posto e parole cercate, in qualunque zona
  const passaTipo = (x) => (!stato.voglia || accesi().has(x.t)) && (!stato.q || stato.q.split(/\s+/).every((p) => x.h.includes(p)));
  function passa(x, salta) {
    if (!stato.vicino && x.m !== stato.mondo) return false;
    if (salta !== "livello" && stato.livello && x.l !== stato.livello) return false;
    if (salta !== "voglia" && stato.voglia && !accesi().has(x.t)) return false;
    if (stato.q) for (const p of stato.q.split(/\s+/)) if (p && !x.h.includes(p)) return false;
    return true;
  }
  function risultati() {
    const r = DATA.filter((x) => passa(x));
    if (stato.pos) r.sort((a, b) => a.km - b.km);
    else r.sort((a, b) => (!!b.nt - !!a.nt) || (!!b.dr - !!a.dr) || (b.d || 0) - (a.d || 0));
    return r;
  }

  // ---------- Disegno: mondi, livelli, power-up ----------
  const nomeTutto = (mondo) => mondo === "roma" ? "Tutta Roma" : mondo === "fuori" ? "Tutto fuori porta" : mondo === "napoli" ? "Tutta Napoli e dintorni" : "Tutta " + MONDI.find((m) => m.id === mondo).nome;
  // Quanti posti ha ogni livello del mondo scelto con il power-up e la ricerca di adesso. Il power-up si sceglie
  // prima del livello: così chi ha scelto «Pizza» vede in quali quartieri ce n'è, e non finisce in un livello vuoto.
  let perLivello = {}, nelMondo = 0;
  const quanti = (z) => perLivello[z.n] || 0;
  function contaLivelli() {
    perLivello = {}; nelMondo = 0;
    DATA.forEach((x) => { if (x.m === stato.mondo && passa(x, "livello")) { perLivello[x.l] = (perLivello[x.l] || 0) + 1; nelMondo++; } });
  }
  function disegnaMondi() {
    contaLivelli();
    const filtro = elenco([...voglie().map((k) => `«${PW[k][0]}»`), ...(stato.q ? ["la tua ricerca"] : [])]);
    $("#mondi").innerHTML = MONDI.map((m) => `<button type="button" class="tab px" data-mondo="${m.id}" aria-pressed="${!stato.vicino && stato.mondo === m.id}">
      <span class="w">MONDO ${m.w}</span><span class="nm">${esc(m.nome)}</span><span class="ct">× ${m.n} posti</span></button>`).join("");
    const tutti = `<div class="area"><div class="levels"><button type="button" class="level px" data-livello="" aria-pressed="${!stato.vicino && !stato.livello}">
      <span class="cod">TUTTO</span><span class="nm">${esc(nomeTutto(stato.mondo))}</span><span class="ct">× ${nelMondo}</span></button></div></div>`;
    const haLivelli = (LIVELLI[stato.mondo] || []).length > 0;
    $("#livelli").innerHTML = (filtro && haLivelli ? `<p class="conta-solo">I numeri contano solo ${esc(filtro)}: dove vedi × 0 non ce n’è.</p>` : "") +
      tutti + (LIVELLI[stato.mondo] || []).map((a) => `<div class="area"><h3>${esc(a.nome.toUpperCase())}</h3><div class="levels">${
      a.livelli.map((z) => `<button type="button" class="level px" data-livello="${esc(z.n)}" aria-pressed="${stato.livello === z.n}" ${!quanti(z) && stato.livello !== z.n ? "disabled" : ""}>
        ${stato.posLv === z.n ? `<span class="qui">SEI QUI</span>` : ""}
        <span class="cod">${etichetta(z, stato.mondo)}</span><span class="nm">${esc(z.n)}</span><span class="ct">× ${quanti(z)}</span></button>`).join("")
    }</div></div>`).join("");
    $("#t-livelli").textContent = stato.mondo === "roma" ? "SCEGLI IL QUARTIERE" : haLivelli ? "SCEGLI LA LOCALITÀ" : "SCEGLI LA ZONA";
    $("#sott-livelli").textContent = stato.mondo === "roma" ? "Roma, quartiere per quartiere."
      : stato.mondo === "fuori" ? "Gite, mare e borghi fuori Roma." : stato.mondo === "napoli" ? "La città, la costiera e il resto della Campania." : "Qui la zona è una sola: tutta la città.";
  }
  // ---------- Mappa del mondo (Roma): disegnata qui, senza servizi esterni ----------
  // Sotto le caselle, le strade principali di Roma: un file leggero (mappa/quartieri.js) che si carica dopo il resto della pagina.
  let stradeChieste = false, stradeDisegnate = null;
  function chiediStrade() {
    if (stradeChieste) return;
    stradeChieste = true;
    const carica = () => {
      const sc = document.createElement("script");
      sc.src = "mappa/quartieri.js";
      sc.onload = () => { if (stato.mondo === "roma" && !$("#ow-svg").contains(document.activeElement)) disegnaOverworld(); };   // se stai usando la mappa con la tastiera, le strade arrivano al prossimo ridisegno
      document.body.appendChild(sc);
    };
    if (window.requestIdleCallback) requestIdleCallback(carica, { timeout: 3000 }); else setTimeout(carica, 600);
  }
  function disegnaOverworld() {
    const fig = $("#overworld");
    if (stato.mondo !== "roma" || !(META.quartieri || []).length) { fig.hidden = true; return; }
    fig.hidden = false;
    const C0 = { la: 41.892, lo: 12.488 }, kx = 111.32 * Math.cos(C0.la * Math.PI / 180), ky = 110.57;
    const proietta = (la, lo) => {           // lente: allarga il centro, comprime la periferia
      const dx = (lo - C0.lo) * kx, dy = (C0.la - la) * ky, r = Math.hypot(dx, dy);
      if (!r) return [0, 0];
      const f = Math.pow(r, 0.68) / r;
      return [dx * f, dy * f];
    };
    const livelli = tuttiLivelli("roma").filter((z) => z.n !== "Periferia").map((z) => ({ ...z, ...(META.quartieri.find((q) => q.n === z.n) || {}) }));
    const pts = livelli.map((z) => proietta(z.la, z.lo));
    const fiume = TEVERE.map(([la, lo]) => proietta(la, lo));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const minX = Math.min(...xs) - .55, maxX = Math.max(...xs) + .55, minY = Math.min(...ys) - .45, maxY = Math.max(...ys) + .45;
    const W = 600, s = W / (maxX - minX), H = Math.round((maxY - minY) * s), G = 6;
    const xy = ([x, y]) => [(x - minX) * s, (y - minY) * s];
    const snap = (v) => Math.round(v / G) * G;
    // Strade: stessa proiezione delle caselle; il tracciato si calcola una volta sola
    const strade = window.SNS_MAPPA && window.SNS_MAPPA.strade;
    let vie = "";
    if (!strade) chiediStrade();
    else {
      const firma = [minX, minY, s].join();
      if (!stradeDisegnate || stradeDisegnate.firma !== firma) {
        const traccia = (linee) => linee.map((a) => {
          let la = 0, lo = 0, t = "";
          for (let i = 0; i < a.length; i += 2) { la += a[i]; lo += a[i + 1]; const [x, y] = xy(proietta(la / 1e5, lo / 1e5)); t += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1); }
          return t;
        }).join("");
        stradeDisegnate = { firma, html: `<path class="ow-via" d="${traccia(strade.medie)}"/><path class="ow-via grande" d="${traccia(strade.grandi)}"/>` };
      }
      vie = stradeDisegnate.html;
    }
    // Fiume a quadretti (Bresenham sulla griglia)
    const celle = new Set();
    const fp = fiume.map(xy).map(([x, y]) => [Math.round(x / G), Math.round(y / G)]);
    for (let i = 1; i < fp.length; i++) {
      let [x0, y0] = fp[i - 1]; const [x1, y1] = fp[i];
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
      for (;;) { celle.add(`${x0},${y0}`); celle.add(`${x0 + 1},${y0}`); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    }
    let d = "";
    celle.forEach((c) => { const [cx, cy] = c.split(",").map(Number); if (cx * G >= 0 && cx * G < W && cy * G >= 0 && cy * G < H) d += `M${cx * G} ${cy * G}h${G}v${G}h-${G}z`; });
    // Caselle dei livelli, allontanate se si sovrappongono
    const nodi = livelli.map((z, i) => ({ z, p: xy(pts[i]) }));
    for (let it = 0; it < 120; it++) for (let i = 0; i < nodi.length; i++) for (let j = i + 1; j < nodi.length; j++) {
      const a = nodi[i].p, b = nodi[j].p, dx = b[0] - a[0], dy = b[1] - a[1], dist = Math.hypot(dx, dy) || .01;
      if (dist < 38) { const k = (38 - dist) / 2 / dist; a[0] -= dx * k; a[1] -= dy * k; b[0] += dx * k; b[1] += dy * k; }
    }
    // Nomi: per ogni casella prova destra, sinistra, sotto, sopra e prende il primo lato libero
    const ostacoli = nodi.map(({ p }) => [snap(p[0]) - 13, snap(p[1]) - 13, 26, 26]);
    const urta = (r) => ostacoli.some((o) => r[0] < o[0] + o[2] && r[0] + r[2] > o[0] && r[1] < o[1] + o[3] && r[1] + r[3] > o[1]);
    nodi.forEach((n) => {
      const nome = n.z.n.split(" · ")[0], w = nome.length * 7.4 + 4, x = snap(n.p[0]) - 12, y = snap(n.p[1]) - 12;
      const lati = [
        { r: [x + 27, y + 4, w, 16], tx: x + 28, ty: y + 16, a: "start" },
        { r: [x - 3 - w, y + 4, w, 16], tx: x - 4, ty: y + 16, a: "end" },
        { r: [x + 12 - w / 2, y + 27, w, 16], tx: x + 12, ty: y + 39, a: "middle" },
        { r: [x + 12 - w / 2, y - 19, w, 16], tx: x + 12, ty: y - 6, a: "middle" },
      ].filter((l) => l.r[0] >= 0 && l.r[0] + l.r[2] <= W && l.r[1] >= 0 && l.r[1] + l.r[3] <= H);
      const scelto = lati.find((l) => !urta(l.r)) || lati[0];
      n.nome = { testo: nome, ...scelto };
      if (scelto) ostacoli.push(scelto.r);
    });
    const visti = new Set([...(SNS.visitati || [])].map((id) => perId.get(id)).filter(Boolean).map((x) => x.l));
    let io = "";
    if (stato.pos && stato.posLv && stato.mondo === "roma") {
      const [px, py] = xy(proietta(stato.pos.la, stato.pos.lo));
      if (px > 0 && px < W && py > 0 && py < H) io = `<g class="ow-io" aria-hidden="true"><rect x="${snap(px) - 7}" y="${snap(py) - 7}" width="14" height="14"/></g>`;
    }
    $("#ow-svg").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Mappa dei quartieri di Roma" shape-rendering="crispEdges">
      ${vie}<path class="ow-fiume" d="${d}"/>
      ${nodi.map((n) => { const { z, p } = n;
        const x = snap(p[0]) - 12, y = snap(p[1]) - 12;
        const vuoto = !quanti(z) && stato.livello !== z.n;
        const cls = stato.livello === z.n ? "on" : vuoto ? "vuoto" : visti.has(z.n) ? "fatto" : "";
        return `<g class="ow-nodo ${cls}" data-livello="${esc(z.n)}" tabindex="0" role="button"${vuoto ? ' aria-disabled="true"' : ""} aria-label="Quartiere ${numeroDi(z)}: ${esc(z.n)}, ${quanti(z)} posti">
          <title>${esc(z.n)} · ${quanti(z)} posti</title><rect x="${x}" y="${y}" width="24" height="24"/><text x="${x + 12}" y="${y + 17}" text-anchor="middle">${z.cod.split("-")[1]}</text>
          ${n.nome && n.nome.tx !== undefined ? `<text class="ow-nome" x="${n.nome.tx}" y="${n.nome.ty}" text-anchor="${n.nome.a}">${esc(n.nome.testo)}</text>` : ""}</g>`;
      }).join("")}
      ${io}
    </svg>`;
    // Area cliccabile invisibile che copre casella e nome
    $("#ow-svg").querySelectorAll(".ow-nodo").forEach((g) => {
      const bb = g.getBBox(), r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      r.setAttribute("class", "ow-hit"); r.setAttribute("x", bb.x - 3); r.setAttribute("y", bb.y - 3);
      r.setAttribute("width", bb.width + 6); r.setAttribute("height", bb.height + 6);
      g.insertBefore(r, g.firstChild);
    });
    const z = stato.livello && livelli.find((l) => l.n === stato.livello);
    $("#ow-info").textContent = z ? `Quartiere ${numeroDi(z)}: ${z.n} · ${quanti(z)} posti` : "Tocca un quartiere sulla mappa, oppure sceglilo dall’elenco qui sotto." + (CON_CHECKIN ? " Le caselle verdi sono quartieri dove hai già fatto check-in." : "");
  }

  function disegnaPowerup() {
    const base = DATA.filter((x) => passa(x, "voglia"));
    const c = base.reduce((m, x) => (m[x.t] = (m[x.t] || 0) + 1, m), {});
    const ordine = Object.keys(PW).filter((k) => k !== "altro").sort((a, b) => (c[b] || 0) - (c[a] || 0)).concat("altro");
    const on = accesi();
    const html = `<button type="button" class="pw px" data-voglia="" aria-pressed="${!on.size}">${svg("stella")}<span class="et">Tutto</span> <span class="n">${base.length}</span></button>` +
      ordine.map((k) => `<button type="button" class="pw px" data-voglia="${k}" aria-pressed="${on.has(k)}" ${!c[k] && !on.has(k) ? "disabled" : ""}>${svg(PW[k][1])}<span class="et">${esc(PW[k][0])}</span> <span class="n">${c[k] || 0}</span></button>`).join("");
    $("#powerups").innerHTML = html;
    $("#filtri-pw").innerHTML = html;   // gli stessi pulsanti nella finestra FILTRI, che si apre dalla barra sopra i posti
    disegnaFiltri();
  }
  // La zona dentro FILTRI: due tendine (città, quartiere) con gli stessi numeri delle tessere della pagina,
  // cioè contati con i power-up e la ricerca accesi. Si riscrivono solo le voci: la tendina resta la stessa e tiene il fuoco.
  const zonaNeiFiltri = () => ZONA_FILTRI && alCentro();
  let livelliAperti = false;
  function disegnaZonaFiltri() {
    const aree = LIVELLI[stato.mondo] || [];
    $("#fil-mondo").innerHTML = `<button type="button" class="fil-tasto" data-fil-mondo="vicino" aria-pressed="${stato.vicino}">Vicino a me</button>` +
      MONDI.map((m) => `<button type="button" class="fil-tasto" data-fil-mondo="${m.id}" aria-pressed="${!stato.vicino && stato.mondo === m.id}">${esc(m.nome)} <span class="ct">${m.n}</span></button>`).join("");
    const ha = aree.length > 0, apri = $("#fil-livello-apri");
    apri.hidden = !ha; apri.setAttribute("aria-expanded", ha && livelliAperti);
    $("#fil-livello-et").textContent = stato.mondo === "roma" ? "Quartiere" : ha ? "Località" : "Zona";
    $("#fil-livello-nome").textContent = stato.vicino ? "scegline uno" : stato.livello || nomeTutto(stato.mondo);
    const tasto = (n, quanti, cl = "") => `<button type="button" class="fil-tasto${cl}" data-fil-livello="${esc(n)}" aria-pressed="${!stato.vicino && stato.livello === n}"${!quanti && stato.livello !== n ? " disabled" : ""}>${esc(n || nomeTutto(stato.mondo))} <span class="ct">${quanti}</span></button>`;
    $("#fil-livello").hidden = !ha || !livelliAperti;
    $("#fil-livello").innerHTML = `<div class="fila">${tasto("", nelMondo, " tutto")}</div>` + aree.map((a) => `<h4>${esc(a.nome.toUpperCase())}</h4><div class="fila">${a.livelli.map((z) => tasto(z.n, quanti(z))).join("")}</div>`).join("");
  }
  function apriLivelli(si) {
    livelliAperti = si; disegnaZonaFiltri();
    if (si) $("#fil-livello").scrollIntoView({ block: "nearest", behavior: ridotto() ? "auto" : "smooth" });
  }
  async function vicinoDaiFiltri(b) {
    if (stato.vicino || cerco) return;
    cerco = true; const prima = b.textContent; b.textContent = "Ti cerco…";
    const err = await trovami();
    cerco = false; b.textContent = prima;
    if (err === "annullata") return;
    if (err) { chiudiFiltri(); return finestraPosizione(err); }
    conta("start"); percorso.segna();
    const t = document.querySelector('#fil-mondo [data-fil-mondo="vicino"]'); if (t) t.focus({ preventScroll: true });
  }
  function mondoDaiFiltri(id) {
    if (!id) return;
    annullaPosizione();
    stato.mondo = id; stato.livello = ""; stato.vicino = false; gt.ovunque = false;
    livelliAperti = (LIVELLI[id] || []).length > 0;   // cambiata città: i suoi quartieri si aprono da soli, è il passo dopo
    aggiorna(); if (!(LIVELLI[id] || []).length) contaZona(nomeTutto(id)); percorso.segna();
    const t = document.querySelector(`#fil-mondo [data-fil-mondo="${id}"]`); if (t) t.focus({ preventScroll: true });
  }
  function livelloDaiFiltri(lv) {
    annullaPosizione();
    stato.livello = lv; stato.vicino = false; livelliAperti = false;   // scelto: l'elenco si richiude e resta il nome
    aggiorna(); $("#fil-livello-apri").focus({ preventScroll: true }); conta("livello"); contaZona(lv || nomeTutto(stato.mondo)); percorso.segna(); if (stato.mondo === "roma") mappa.anticipa();
  }
  // «Scegli la zona» quando la zona sta nei FILTRI: si va alla mappa e la finestra si apre da sola
  function versoZona() {
    if (!zonaNeiFiltri()) return scorri($("#sez-mondi"));
    versoRisultati(); percorso.avanza(); apriFiltri(livelloDaScegliere());
  }
  // Che cosa è filtrato adesso: il pulsante FILTRI si accende, e in cima ai posti c'è scritto che cosa si sta vedendo
  function disegnaFiltri() {
    const tipi = voglie().length, quanti = tipi + (stato.q ? 1 : 0), b = $("#apri-filtri");
    b.classList.toggle("attivo", quanti > 0);
    b.querySelector("span").textContent = quanti ? "FILTRI · " + quanti : "FILTRI";
    b.setAttribute("aria-label", quanti ? "Filtri · " + quanti + ": " + [tipi && nomiVoglie(), stato.q && "ricerca «" + stato.q + "»"].filter(Boolean).join(", ") : "Filtri: scegli che cosa cerchi");
    const riga = $("#filtri-attivi");
    riga.hidden = !quanti;
    // il testo in un pezzo solo: la riga è flessibile, e ogni parola sciolta prenderebbe lo spazio di una colonna
    riga.innerHTML = quanti ? `<span>Vedi solo ${[tipi ? nomiVoglie((n) => `<b>${esc(n)}</b>`) : "", stato.q ? `chi ha <b>«${esc($("#q").value.trim())}»</b>` : ""].filter(Boolean).join(" · ")}</span> <button class="link" type="button" data-togli-filtri>Togli</button>` : "";
  }

  // ---------- Disegno: risultati ----------
  // La nota di chi cura la lista, se c'è; altrimenti la descrizione breve. Dal 19 dicembre 2026 tutte e due con
  // l'etichetta «IN BREVE» (la nota prima era «LA DRITTA», e fino al 21 novembre 2026 firmata MATTEO)
  // La canzone che chi cura la lista associa al posto (campo «mu»): una riga con la sua etichetta, riconoscibile come
  // IN BREVE. Se c'è il link («ml») la riga si tocca e apre il brano fuori dal sito: da qui non si carica nulla di quei servizi.
  const CANZONE_LINK = /^https:\/\/(open\.spotify\.com|music\.apple\.com|music\.youtube\.com|www\.youtube\.com|youtu\.be)\//;
  // «Titolo · Artista»: il titolo sulla prima riga, l'artista sotto, più tenue (si divide all'ultimo « · »)
  const brano = (mu) => { const i = mu.lastIndexOf(" · "), t = i < 0 ? mu : mu.slice(0, i), a = i < 0 ? "" : mu.slice(i + 3);
    return `<span class="brano"><span class="titolo">${esc(t)}</span>${a ? `<span class="sr">, </span><span class="artista">${esc(a)}</span>` : ""}</span>`; };
  const canzone = (x) => !x.mu ? "" : x.ml && CANZONE_LINK.test(x.ml)
    ? `<a class="say canzone" href="${esc(x.ml)}" ${EXT}><b>LA CANZONE</b>${brano(x.mu)}<span class="ascolta">▶ ASCOLTA<span class="sr"> (apre un altro sito)</span></span></a>`
    : `<div class="say canzone"><b>LA CANZONE</b>${brano(x.mu)}</div>`;
  const nota = (x) => (x.nt || x.dr ? `<div class="say breve"><b>IN BREVE</b>${esc(x.nt || x.dr)}</div>` : "") + canzone(x);
  // pin: la stessa scheda dentro il fumetto del puntino (mappa al centro): senza id, e il nome non rimanda alla mappa
  function scheda(x, pin) {
    pin = pin === true;   // l'elenco la chiama con .map(scheda), che passa anche la posizione: conta solo un true esplicito
    const extra = SNS.extraScheda ? SNS.extraScheda(x) : "";
    return `<article class="card${pin ? " in-pin" : " px"}"${pin ? "" : ` id="p${x.i}"`}>
      <div class="card-top">
        <h4${stato.pos ? "" : ' aria-level="3"'}>${pin ? esc(x.n) : `<button type="button" data-mappa="${x.i}" title="Mostra sulla mappa">${esc(x.n)}</button>`}</h4>
        ${stato.pos ? `<span class="dist">${distanza(x)}</span>` : ""}
      </div>
      <div class="meta"><span class="tipo">${svg(PW[x.t][1])}${esc(PW[x.t][0])}</span><span class="quart">${esc(luogo(x))}</span></div>
      ${via(x) ? `<div class="addr">${esc(via(x))}</div>` : ""}
      ${nota(x)}
      ${extra}
      <div class="acts">
        <a class="vai" href="${linkVai(x)}" ${EXT}>▶ Portami lì</a>
        <a href="${linkMaps(x)}" ${EXT}>Orari su Maps</a>
        ${INVITI ? `<button type="button" class="proponi" data-invita="${x.i}">Proponilo</button>` : ""}
        ${SNS.pulsanteComitiva ? SNS.pulsanteComitiva(x) : ""}
      </div>
    </article>`;
  }
  let ultimi = [];
  function intestazione(n, conta) {
    const m = MONDI.find((m) => m.id === stato.mondo);
    let lv, tit;
    if (stato.livello) {
      const z = tuttiLivelli(stato.mondo).find((z) => z.n === stato.livello);
      const area = z ? areaDi(z, stato.mondo) : "";
      lv = z ? `${m.nome}${area ? " · " + area : ""}`.toUpperCase() : `MONDO ${m.w}`; tit = stato.livello;
    } else if (stato.vicino) {
      lv = stato.posLv ? `SEI DALLE PARTI DI ${stato.posLv.toUpperCase()}` : "PLAYER 1"; tit = "Vicino a te";
    } else { lv = `MONDO ${m.w}`; tit = m.id === "roma" ? "Tutta Roma" : m.id === "fuori" ? "Fuori porta" : m.nome; }
    $("#lv").textContent = lv; $("#titolo-ris").textContent = tit;
    $("#conteggio").innerHTML = conta && (stato.vicino || conta[0] > 0) ? `<span class="tot">× ${n} posti · </span>${conta[0]} sotto casa` : `× ${n} ${n === 1 ? "posto" : "posti"}`;
  }
  // Il muro in fondo all'elenco degli ospiti: quanti posti restano chiusi e come si aprono
  function muro(chiusi, visti) {
    return `<div class="muro px" id="muro">
      <strong>${chiusi === 1 ? "UN ALTRO POSTO DA SBLOCCARE" : `ALTRI ${chiusi} POSTI DA SBLOCCARE`}</strong>
      <p>Entra con la tua email per vedere l’elenco completo e ${DIRETTA ? "aprire tutte le schede" : "la mappa"}. È gratis e non serve una password.</p>
      <div class="azioni"><button class="btn" type="button" data-accedi>ACCEDI O REGISTRATI</button></div>
      ${restaOspite(visti)}
    </div>`;
  }
  // Che cosa resta a chi non entra: i primi posti di ogni elenco e il gettone (tutto, qualcuno per visita, o niente)
  function restaOspite(visti) {
    const posti = visti ? `${visti === 1 ? "il primo posto" : `i primi ${visti} posti`} di ogni elenco` : "";
    const get = GETTONI === null ? "il gettone, che pesca in tutto l’elenco"
      : GETTONI ? `${GETTONI === 1 ? "un gettone per visita, che pesca" : GETTONI + " gettoni per visita, che pescano"} in tutto l’elenco` : "";
    if (!posti && !get) return "";
    const uno = posti && get ? false : posti ? visti === 1 : GETTONI === null || GETTONI === 1;
    return `<small>Senza account ${uno ? "resta" : "restano"} ${[posti, get].filter(Boolean).join(" e ")}.</small>`;
  }
  // Mappa chiusa o aperta secondo l'accesso. Restituisce true se lo stato è appena cambiato.
  // Il riquadro «MAPPA DA SBLOCCARE» nasce qui la prima volta che serve, non in index.html: così non dipende da quale
  // copia della pagina il browser ha in memoria.
  // Tre numeri al giorno, come gli altri contatori: quante volte il muro è stato VISTO (almeno un terzo dentro lo
  // schermo, senza finestre aperte sopra), quante volte dopo averlo visto si è aperta la finestra per entrare, e
  // quante volte qualcuno è poi entrato. Niente su chi. Per ogni apertura del sito contano una volta sola; nel
  // browser non si salva niente. Il secondo dice se chi non entra si ferma al muro o alla registrazione.
  let muroVisto = false, muroAccedi = false, muroEntrato = false, occhio = null;
  const guardati = new Set();
  function guardaMuro(el) {
    if (muroVisto || !el || !("IntersectionObserver" in window)) return;
    if (!occhio) occhio = new IntersectionObserver((voci) => {
      if (muroVisto || !ospite() || !voci.some((v) => v.isIntersecting && v.intersectionRatio >= 0.3)) return;
      if (document.querySelector("dialog[open]")) return;   // sotto una finestra (termini, invito…) non è «visto»: si riguarda quando si chiude
      muroVisto = true; occhio.disconnect(); guardati.clear();
      if (VISITA_NUOVA) conta("muro_visto");
    }, { threshold: 0.3 });
    for (const g of guardati) if (!g.isConnected) { occhio.unobserve(g); guardati.delete(g); }   // l'elenco viene ridisegnato: il muro di prima non c'è più
    if (!guardati.has(el)) { guardati.add(el); occhio.observe(el); }
  }
  // Si chiude una finestra: se sotto c'era il muro, adesso si vede
  document.addEventListener("close", () => { if (muroVisto || !occhio) return; for (const g of guardati) { occhio.unobserve(g); occhio.observe(g); } }, true);
  let muroSu = null, muroMappa = null, gancio = null;
  const apertiOspite = () => ultimi.slice(0, OSPITI);   // i posti che un ospite vede: i primi dell'elenco
  // Dove si sta guardando, detto come a un amico: «qui vicino», «zona Testaccio», «a Napoli». Le zone che raggruppano più località restano senza nome
  function doveGancio() {
    if (stato.vicino) return " qui vicino";
    if (stato.mondo === "roma") return !stato.livello ? " a Roma" : stato.livello === "Periferia" ? " fuori dal centro" : `, zona ${stato.livello}`;
    if (stato.livello) return ultimi.every((x) => x.c === stato.livello) ? ` a ${stato.livello}` : "";
    return stato.mondo === "fuori" ? " fuori porta" : ` a ${MONDI.find((m) => m.id === stato.mondo).nome.split(" & ")[0]}`;
  }
  // Sito che si apre sulla mappa, da ospite: tutti i puntini, ma si aprono le schede dei primi OSPITI posti toccati. Riaprirne
  // una già vista non conta. Quelle che il sito ha già mostrato per intero (gettone, invito, LISTA) sono «libere»: non consumano
  // il conto. Sta tutto in memoria, come i gettoni: riparte quando la pagina viene ricaricata, nel browser non si salva niente.
  const aperte = new Set(), libere = new Set();
  const giaVista = (x) => aperte.has(x.i) || libere.has(x.i);
  const schedeFinite = () => aperte.size >= OSPITI;
  function puoAprire(x) {
    if (!DIRETTA || !ospite() || giaVista(x)) return true;
    if (schedeFinite()) return false;
    aperte.add(x.i); scriviGancio();
    return true;
  }
  const sullaMappa = (i) => DIRETTA || apertiOspite().some((x) => x.i === i);   // da ospite: quel posto ha un puntino?
  const testoSblocca = () => (DIRETTA ? "Accedi: tutte le schede e l’elenco completo" : "Sblocca mappa ed elenco completo");
  // Ospiti sulla mappa (mappaOspiti): niente muro sopra la mappa, ma una riga in basso che invita a entrare per vedere gli altri
  function scriviGancio() {
    if (!gancio) return;
    if (DIRETTA) return scriviGancioDiretta();
    const chiusi = Math.max(0, ultimi.length - OSPITI);
    gancio.querySelector("p").innerHTML = !ultimi.length ? "Con l’account: tutti i posti, gettone senza limite e Coin."
      : chiusi ? `<b>Ne conosco ${chiusi === 1 ? "un altro" : "altri"}${esc(doveGancio())}.</b> Entra e ${chiusi === 1 ? "te lo segno" : "te li segno tutti"}, fidati.`
      : "Questi li vedi tutti. Altrove ce ne sono molti di più: entra, fidati.";
  }
  // Prima dice come funziona, senza pulsante (ACCEDI è già in alto); finite le schede libere, invita a entrare
  function scriviGancioDiretta() {
    const finite = schedeFinite() || !ultimi.length, altri = ultimi.filter((x) => !giaVista(x)).length;
    const testo = !ultimi.length ? "Con l’account: tutti i posti, gettone senza limite e Coin."
      : !finite ? `<b>Tocca un posto.</b> ${OSPITI === 1 ? "Il primo si apre" : `I primi ${OSPITI} si aprono`} subito, poi serve l’account. Fidati.`
      : altri ? `<b>Ne conosco ${altri === 1 ? "un altro" : "altri"}${esc(doveGancio())}.</b> Entra e ${altri === 1 ? "te lo apro" : "te li apro tutti"}, fidati.`
      : "Questi li vedi tutti. Altrove ce ne sono molti di più: entra, fidati.";
    const p = gancio.querySelector("p"); if (p.innerHTML !== testo) p.innerHTML = testo;
    gancio.querySelector("button").hidden = !finite;
    if (schedeFinite()) guardaMuro(gancio);   // finché le schede si aprono non è un muro: non va contato come «visto»
  }
  function versoGancio() {
    if (DIRETTA) mappa.chiudi();   // la riga dell'invito si vede solo a scheda chiusa
    if (mobile()) impostaVista("mappa");
    if (!gancio) return accedi();
    lampeggia(gancio);
    if (DIRETTA) gancio.querySelector("button").focus({ preventScroll: true });
  }
  function applicaMuro() {
    const su = ospite();
    if (su && alCentro()) scriviGancio();
    if (su === muroSu) return false;
    muroSu = su;
    document.body.classList.toggle("ospite", su);
    if (su && alCentro()) {
      if (!gancio) {
        gancio = document.createElement("div");
        gancio.className = "gancio-mappa"; gancio.id = "gancio-mappa";
        gancio.innerHTML = `<p${DIRETTA ? ' role="status"' : ""}></p><button class="btn" type="button" data-accedi>ACCEDI O REGISTRATI</button>`;
        $(".map-col").appendChild(gancio);
        if (DIRETTA && window.ResizeObserver) new ResizeObserver(() => { if (gancio.offsetHeight) $(".map-col").style.setProperty("--gancio", gancio.offsetHeight + "px"); }).observe(gancio);
      }
      gancio.hidden = false; scriviGancio(); if (!DIRETTA) guardaMuro(gancio);
      return true;
    }
    if (gancio) gancio.hidden = true;
    if (su && !muroMappa) {
      muroMappa = document.createElement("div");
      muroMappa.className = "muro-mappa"; muroMappa.id = "muro-mappa";
      muroMappa.innerHTML = `<strong>MAPPA DA SBLOCCARE</strong>
        <p>Entra con la tua email per vedere i posti sulla mappa. È gratis e non serve una password.</p>
        <div class="azioni"><button class="btn" type="button" data-accedi>ACCEDI O REGISTRATI</button></div>`;
      $(".map-col").appendChild(muroMappa);
    }
    if (muroMappa) muroMappa.hidden = !su;
    if (su) guardaMuro(muroMappa);
    $("#mappa").inert = su;   // sotto il muro la mappa non si tocca e non prende il fuoco della tastiera
    return true;
  }
  const perMappa = () => (!ospite() || DIRETTA ? ultimi : alCentro() ? apertiOspite() : []);
  function versoMuro() { const el = $("#muro"); if (el) { scorri(el, "center"); lampeggia(el); } else accedi(); }
  function disegnaLista() {
    ultimi = risultati();
    const n = ultimi.length, vis = ultimi.slice(0, ospite() ? Math.min(stato.mostrati, OSPITI) : stato.mostrati);
    let h = "", conta = null;
    if (stato.pos && n) {
      conta = [0, 0, 0]; ultimi.forEach((x) => conta[fascia(x)]++);
      let cur = -1;
      for (const x of vis) {
        const f = fascia(x);
        if (f !== cur) { cur = f; h += `<div class="band"><h3>${FASCE[f].nome}</h3><span class="diff n${f + 1}">${FASCE[f].diff}</span><span>${FASCE[f].sotto} · ${conta[f]}</span></div>`; }
        h += scheda(x);
      }
    } else h = vis.map(scheda).join("");
    const chiusi = ospite() ? n - vis.length : 0;
    if (chiusi > 0) h += muro(chiusi, vis.length);
    $("#cards").innerHTML = n ? h : `<div class="empty"><strong>Nessun posto</strong>${stato.voglia || stato.q ? "Con questi filtri qui non c’è niente." : "Cambia zona, oppure ricomincia da capo."}<div class="azioni">${stato.voglia || stato.q ? `<button class="btn" type="button" data-togli-filtri>TOGLI I FILTRI</button>` : ""}<button class="btn${stato.voglia || stato.q ? " alt" : ""}" type="button" data-restart>${svg("restart")}RESTART</button></div></div>`;
    intestazione(n, conta);
    if (chiusi > 0) guardaMuro($("#muro"));
    // Sotto il campo di ricerca della pagina: i posti trovati stanno parecchio più giù, quindi lo si dice lì e si offre di andarci
    $("#q-esito").hidden = !stato.q;
    if (stato.q) { const parole = $("#q").value.trim(); $("#q-quanti").textContent = n ? `${n === 1 ? "1 posto" : n + " posti"} con «${parole}»` : `Nessun posto con «${parole}»: prova un’altra parola.`; $("#q-vai").hidden = !n; }
    $("main.main").classList.toggle("vuota", !n);   // niente posti: il suggerimento del gettone («pesco tra questi») non ha senso
    $("#filtri-ok").textContent = n ? `MOSTRA ${n === 1 ? "IL POSTO" : "I " + n + " POSTI"}` : "NESSUN POSTO: CHIUDI";
    const resto = n - vis.length;
    $("#more").hidden = resto <= 0 || ospite();
    $("#more").textContent = `Carica altri ${Math.min(PAGINA, resto)} ▼`;
    disegnaProssimi();
  }
  function disegnaProssimi() {
    const box = $("#next-lv");
    if (stato.vicino || stato.mondo !== "roma" || !stato.livello || stato.livello === "Periferia") { box.hidden = true; return; }
    const c = centro(stato.livello);
    const vicini = tuttiLivelli("roma").filter((z) => z.n !== stato.livello && z.n !== "Periferia" && quanti(z))
      .map((z) => ({ ...z, d: km(c, centro(z.n)) })).sort((a, b) => a.d - b.d).slice(0, 3);
    if (!vicini.length) { box.hidden = true; return; }
    box.innerHTML = `<h3>Quartieri vicini ▶</h3><div class="levels">${vicini.map((z) => `<button type="button" class="level px" data-livello="${esc(z.n)}" aria-pressed="false"><span class="cod">${etichetta(z, "roma")}</span><span class="nm">${esc(z.n)}</span><span class="ct">× ${quanti(z)}</span></button>`).join("")}</div>`;
    box.hidden = false;
  }
  function aggiorna({ adatta = true } = {}) {
    stato.mostrati = PAGINA;
    disegnaMondi(); disegnaZonaFiltri(); disegnaOverworld(); disegnaPowerup(); disegnaLista();
    applicaMuro();
    mappa.aggiorna(perMappa(), adatta);
    rispondi();
    segnaInCorso();
  }
  function segnaInCorso() { const si = inCorso(); document.querySelectorAll(".restart").forEach((b) => { b.hidden = !si; }); segnaApertura(); }
  // Schermata d'apertura del sito che si apre sulla mappa: finché non si è scelto niente, in alto c'è la frase che dice che
  // cos'è il sito; poi al suo posto la riga con la zona, INDIETRO e RESTART. L'altezza resta quasi la stessa.
  function segnaApertura() { if (DIRETTA) document.body.classList.toggle("apertura", stato.vista === "mappa" && !inCorso()); }

  // ---------- Dialogo ----------
  // I momenti della giornata: la domanda di Gaia, il "no" che le risponde a tono (di sera è il nome del sito)
  // e i tipi di posto che hanno senso a quell'ora (per il gettone)
  const MOMENTI = [
    { da: 6, a: 11, k: "c", breve: "Colazione", qui: "Colazione qui?", nome: "colazione", domanda: "Colazione insieme?", no: "Scusa, non stamattina…", tipi: ["dolce", "bottega"] },
    { da: 11, a: 15, k: "p", breve: "Pranzo", qui: "Pranzo qui?", nome: "pranzo", domanda: "Pranziamo insieme?", no: "Scusa, non oggi…", tipi: ["trattoria", "ristorante", "pizza", "street", "pesce", "carne", "mondo"] },
    { da: 15, a: 18, k: "a", breve: "Aperitivo", qui: "Aperitivo qui?", nome: "merenda o aperitivo", domanda: "Aperitivo dopo?", no: "Scusa, non stasera…", tipi: ["dolce", "bottega", "street", "vino", "bar"] },
    { da: 18, a: 23, k: "s", breve: "Stasera", qui: "Stasera qui?", nome: "sera", domanda: "Usciamo stasera?", no: "Scusa, non stasera…", tipi: ["trattoria", "ristorante", "pizza", "pesce", "carne", "mondo", "vino", "bar", "street"] },
  ];
  const NOTTE = { k: "n", breve: "Ultimo bicchiere", qui: "Un ultimo bicchiere qui?", nome: "dopocena", domanda: "Un ultimo bicchiere?", no: "Scusa, non stasera…", tipi: ["bar", "vino", "street", "dolce"] };
  const momento = () => { const h = new Date().getHours(); return MOMENTI.find((m) => h >= m.da && h < m.a) || NOTTE; };
  function rispondi(x) {
    const b = $("#bolla");
    let t;
    if (!x && !stato.vicino && !stato.livello) t = "Anzi sì! Portami fuori.";
    else {
      x = x || ultimi[0];
      if (!x) t = "Anzi sì… ma qui non trovo niente. Cambiamo zona?";
      else if (stato.pos && x.km !== undefined) { const m = minuti(x.km); t = `Anzi sì: <b>${esc(x.n)}</b>, ${m <= 45 ? `a ${m} ${m === 1 ? "minuto" : "minuti"} a piedi` : `a ${fmtKm.format(x.km)} km`}. Ci vediamo lì?`; }
      else t = `Anzi sì: <b>${esc(x.n)}</b>, a ${esc(luogo(x))}. Ci vediamo lì?`;
    }
    b.innerHTML = t; b.dataset.i = x ? x.i : "";
  }

  // ---------- Mappa: i punti sempre, lo sfondo solo su richiesta ----------
  const mappa = (() => {
    const el = $("#mappa");
    if (!window.L) { el.innerHTML = `<div class="map-gate"><b>Mappa non disponibile</b>La lista funziona lo stesso.</div>`; return { aggiorna() {}, vai() {}, posizione() {}, centra() {}, mostra() {}, ridisegna() {}, anticipa() {}, chiudi() {}, modoCentro() {} }; }
    const nascostaSubito = () => el.offsetParent === null || !el.clientWidth;
    const m = L.map(el, { zoomControl: false, attributionControl: true }).setView([41.9, 12.49], 12);
    L.control.zoom({ position: "bottomleft" }).addTo(m);   // in basso: in alto si aprono i fumetti dei posti
    m.attributionControl.setPrefix(false);
    m.attributionControl.addAttribution('© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>');
    // Mappa ospitata sul sito (mappa/roma.js, dati OpenStreetMap): strade, Tevere, parchi. Sempre visibile, nessun server esterno.
    const tela = L.canvas({ padding: 0.4 });
    const dec = (a) => { const out = []; let la = 0, lo = 0; for (let i = 0; i < a.length; i += 2) { la += a[i]; lo += a[i + 1]; out.push([la / 1e5, lo / 1e5]); } return out; };
    let vie = null, disegnata = false;
    function disegnaBase() {
      const D = window.SNS_MAPPA && window.SNS_MAPPA.roma;
      if (!D || disegnata) return;
      disegnata = true;
      const op = { renderer: tela, interactive: false, smoothFactor: 1.2 };
      const stile = getComputedStyle(el), tinta = (nome, se) => stile.getPropertyValue(nome).trim() || se;   // i colori stanno nel foglio di stile
      if (D.parchi.length) L.polygon(D.parchi.map(dec), { ...op, stroke: false, fillColor: tinta("--parco", "#B7D5A8"), fillOpacity: 1 }).addTo(m);
      strati.fiume = L.polyline(D.fiumi.map(dec), { ...op, color: tinta("--fiume", "#82B1D3"), lineCap: "round" }).addTo(m);
      vie = L.polyline(D.vie.map(dec), { ...op, color: tinta("--via", "#D6C6AE") });
      strati.medie = L.polyline(D.medie.map(dec), { ...op, color: tinta("--via-media", "#C4A892") }).addTo(m);
      strati.grandi = L.polyline(D.grandi.map(dec), { ...op, color: tinta("--via-grande", "#A86F66") }).addTo(m);
      mostraVie();
      if (fiumeDisegnato) { m.removeLayer(fiumeDisegnato); fiumeDisegnato = null; }
      base.forEach((l) => l.bringToFront && l.bringToFront());
    }
    // Spessori in base allo zoom: da lontano poche linee sottili, da vicino tutte le vie
    const strati = {};
    const SPESSORI = { fiume: [2.5, 4, 6, 9, 12], grandi: [.8, 1.4, 2.4, 3.6, 4.6], medie: [0, .7, 1.5, 2.4, 3.2], vie: [0, 0, .9, 1.6, 2.2] };
    const livello = () => Math.max(0, Math.min(4, Math.round(m.getZoom()) - 11));   // con la mappa al centro lo zoom può essere 15,4
    const mostraVie = () => {
      const k = livello();
      Object.entries(strati).forEach(([n, l]) => l.setStyle({ weight: SPESSORI[n][k], opacity: SPESSORI[n][k] ? 1 : 0 }));
      if (vie) { if (SPESSORI.vie[k]) { vie.setStyle({ weight: SPESSORI.vie[k] }); vie.addTo(m); } else m.removeLayer(vie); }
      el.classList.toggle("zoom-lontano", m.getZoom() < 13);
    };
    m.on("zoomend", mostraVie);
    let caricando = false;
    // Con la mappa al centro lo sfondo è una mappa vera, con le vie, ovunque (OpenFreeMap, disegnata nel browser con
    // MapLibre e i colori del sito): il disegno di Roma (e il suo file) serve solo di riserva, se quella non arriva.
    let riserva = false;
    function caricaBase() {
      if (alCentro() && !riserva) return;
      if (window.SNS_MAPPA && window.SNS_MAPPA.roma) return disegnaBase();
      if (caricando) return;
      caricando = true;
      const sc = document.createElement("script");
      sc.src = "mappa/roma.js"; sc.onload = disegnaBase;
      document.body.appendChild(sc);
    }
    let tiles = null;
    const gate = document.createElement("div");
    gate.className = "map-gate";
    gate.innerHTML = `<button class="btn mini alt" type="button" data-sfondo title="Carica lo sfondo con i nomi delle vie da CARTO: riceverà il tuo indirizzo IP (vedi Privacy)" aria-label="Carica i nomi delle vie da CARTO, che riceverà il tuo indirizzo IP">Nomi vie · CARTO</button>`;
    function accendi(ricorda) {
      if (tiles) return;
      tiles = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {   // chiaro, come la mappa del sito
        attribution: '© <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
        subdomains: "abcd", maxZoom: 20, referrerPolicy: "no-referrer",
      }).addTo(m);
      gate.remove();
      if (ricorda) memoria.set("sns-sfondo-mappa", "si");
      $("#spegni-mappa").hidden = false;
    }
    function spegni() {
      if (tiles) { m.removeLayer(tiles); tiles = null; }
      memoria.set("sns-sfondo-mappa", null);
      el.appendChild(gate);
      $("#spegni-mappa").hidden = true;
    }
    gate.addEventListener("click", (e) => { if (e.target.closest("[data-sfondo]")) accendi(true); });
    $("#spegni-mappa").addEventListener("click", spegni);
    // Mappa al centro: la mappa vera sempre accesa, in tutta Italia, senza pulsanti. MapLibre (1,4 MB, ospitato sul
    // sito) si scarica solo qui, per chi è entrato: chi non lo è ha la mappa chiusa e non lo scarica mai.
    let vettori = null;
    function aRiserva() { if (riserva) return; riserva = true; el.classList.add("riserva"); if (!nascosta()) caricaBase(); }
    function carica(src) { return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
    async function caricaMapLibre(perLeaflet) {
      if (!document.querySelector('link[href="vendor/maplibre/maplibre-gl.css"]')) {
        const css = document.createElement("link"); css.rel = "stylesheet"; css.href = "vendor/maplibre/maplibre-gl.css"; document.head.appendChild(css);
      }
      if (!window.maplibregl) await carica("vendor/maplibre/maplibre-gl-csp.js");
      if (!window.maplibregl || !window.maplibregl.setWorkerUrl) throw new Error("MapLibre non caricato");
      window.maplibregl.setWorkerUrl("vendor/maplibre/maplibre-gl-csp-worker.js");   // il worker è un file del sito: la CSP non deve aprire blob:
      if (perLeaflet && !L.maplibreGL) await carica("vendor/maplibre/leaflet-maplibre-gl.js");
    }
    // Si torna al disegno di Roma solo se OpenFreeMap non risponde: errore sull'elenco della mappa (un errore senza
    // tassello) o 3 tasselli persi prima che ne arrivi uno. Un tassello perso per strada (capita con la rete del
    // telefono) lascia un buco che si riempie muovendo la mappa: non deve togliere la mappa vera per tutta la visita.
    function guarda(gl, seNo) {
      let pezzi = 0, errori = 0;
      gl.on("error", (e) => { console.warn("Mappa vera:", e && e.error && e.error.message); errori++; if (!pezzi && (!(e && e.tile) || errori >= 3)) seNo(); });
      gl.on("data", (e) => { if (e.dataType === "source" && (e.tile || e.isSourceLoaded)) pezzi++; });
      gl.on("webglcontextlost", seNo);
    }
    async function mappaVera() {
      if (vettori) return;
      vettori = true;
      try {
        await caricaMapLibre(true);
        vettori = L.maplibreGL({ style: "mappa/stile.json", interactive: false }).addTo(m);
        guarda(vettori.getMaplibreMap(), aRiserva);
      } catch (e) { console.warn("Mappa vera non disponibile, uso il disegno di Roma:", e && e.message); aRiserva(); }
    }
    // ---- Mappa viva (GESTI): la mappa vera fa tutto da sé; Leaflet resta sotto, pronto se la mappa vera non arriva ----
    let viva = null;   // { gl, box, segni, pop, io }
    async function mappaViva() {
      if (vettori) return;
      vettori = true;
      try {
        await caricaMapLibre(false);
        const box = document.createElement("div");
        box.className = "mappa-viva";
        el.appendChild(box);
        L.DomEvent.disableClickPropagation(box); L.DomEvent.disableScrollPropagation(box);   // Leaflet, sotto, non deve sentire i tocchi
        const c = m.getCenter();
        const gl = new maplibregl.Map({ container: box, style: "mappa/stile.json", center: [c.lng, c.lat], zoom: m.getZoom() - 1, minZoom: 3, maxZoom: 19,
          dragRotate: true, pitchWithRotate: false, touchPitch: false, maxPitch: 0, attributionControl: false, fadeDuration: 0 });
        // La mappa si gira con due dita (sul computer: tasto destro e trascina), per metterla nel verso in cui si cammina.
        // La bussola in alto a destra segna il nord e, toccata, la rimette dritta.
        gl.addControl({ onAdd() {
          const d = document.createElement("div");
          d.className = "maplibregl-ctrl leaflet-bar viva-bussola";
          d.innerHTML = `<a href="#" role="button" title="Rimetti il nord in alto" aria-label="Bussola: rimetti il nord in alto"><span class="ago" aria-hidden="true"><b>N</b></span></a>`;
          const ago = d.querySelector(".ago"), gira = () => { const g = gl.getBearing(); ago.style.transform = `rotate(${-g}deg)`; d.classList.toggle("girata", Math.abs(g) > 0.5); };
          d.addEventListener("click", (e) => { e.preventDefault(); gl.easeTo({ bearing: 0, duration: ridotto() ? 0 : 300 }); });
          gl.on("rotate", gira); gira();
          return d;
        }, onRemove() {} }, "top-right");
        gl.addControl({ onAdd() {
          const d = document.createElement("div");
          d.className = "maplibregl-ctrl leaflet-bar viva-zoom";
          d.innerHTML = `<a href="#" role="button" class="viva-piu" title="Avvicina" aria-label="Avvicina">+</a><a href="#" role="button" class="viva-meno" title="Allontana" aria-label="Allontana">−</a>`;
          d.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); if (a.classList.contains("viva-piu")) gl.zoomIn(); else gl.zoomOut(); });
          return d;
        }, onRemove() {} }, "bottom-left");
        gl.addControl(new maplibregl.AttributionControl({ compact: false, customAttribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' }), "bottom-right");
        viva = { gl, box, segni: [], perId: new Map(), pop: null, io: null, scelto: undefined };
        el.classList.add("viva");
        maniLeaflet(false);
        strato.clearLayers(); punti.clear(); m.closePopup();   // i segni di Leaflet disegnati mentre la mappa vera arrivava
        guarda(gl, lasciaViva);
        if (DIRETTA) nomiQuartieri(gl);
        gl.on("zoomend", () => { if (viva && !nascosta()) disegnaViva(ultima); });   // i gruppi dipendono dallo zoom
        if (ioDove) posizione(ioDove);
        if (!nascosta()) { gl.resize(); sporca = false; disegnaViva(ultima); if (daAdattare) { daAdattare = false; adattaA(ultima); } } else sporca = true;
      } catch (e) { console.warn("Mappa viva non disponibile, uso il disegno di Roma:", e && e.message); lasciaViva(); }
    }
    // All'apertura si leggono i quartieri di Roma, con i nomi che il sito usa nei FILTRI. Dentro Roma quelli della mappa vera
    // si spengono (sarebbero doppi), e così il grande «Roma» quando si è già in città; nelle altre città resta tutto com'è.
    function nomiQuartieri(gl) {
      (META.quartieri || []).forEach((q) => {
        const d = document.createElement("div"); d.className = "nome-quartiere"; d.setAttribute("aria-hidden", "true");
        d.innerHTML = `<span class="base-quartiere">${esc(q.n.split(" · ")[0])}</span>`;
        new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat([q.lo, q.la]).addTo(gl);
      });
      const roma = { type: "Polygon", coordinates: [[[12.42, 41.82], [12.58, 41.82], [12.58, 41.96], [12.42, 41.96], [12.42, 41.82]]] };
      gl.once("styledata", () => { try {
        gl.setFilter("nomi-quartieri", ["all", gl.getFilter("nomi-quartieri"), ["!", ["within", roma]]]);
        gl.setLayerZoomRange("nomi-citta", 0, 12);
      } catch (e) { console.warn("Nomi della mappa:", e && e.message); } });
    }
    // Leaflet, sotto la mappa viva, non si muove: niente trascinamenti o frecce su una mappa che non si vede
    function maniLeaflet(si) { ["dragging", "touchZoom", "doubleClickZoom", "scrollWheelZoom", "boxZoom", "keyboard"].forEach((h) => m[h] && m[h][si ? "enable" : "disable"]()); }
    // La mappa vera non arriva: si torna a Leaflet con il disegno di Roma, con i posti e il punto dove sei
    function lasciaViva() {
      if (viva) { const { gl, box } = viva; viva = null; try { gl.remove(); } catch (e) { /* già via */ } box.remove(); }
      el.classList.remove("viva");
      maniLeaflet(true);
      aRiserva();
      if (ioDove) posizione(ioDove);
      if (!nascosta()) { m.invalidateSize(); disegna(ultima); } else sporca = true;
    }
    let legenda = null, attesaTermini = false;
    // Sul telefono, con la mappa al centro, la mappa va da sotto la barra fino in fondo allo schermo: la barra cambia
    // altezza (nomi lunghi, caratteri che arrivano), quindi si misura e si passa al foglio di stile
    let barraMisurata = false;
    function sottoBarra() {
      if (barraMisurata) return; barraMisurata = true;
      const bar = $(".bar");
      const misura = () => {
        // se il sito si apre sulla mappa, la mappa comincia sotto la testata intera, non solo sotto la barra
        const h = DIRETTA ? Math.round($("main.main").getBoundingClientRect().top + scrollY) : Math.round(bar.getBoundingClientRect().height + (parseFloat(getComputedStyle(bar).top) || 0));
        if (document.documentElement.style.getPropertyValue("--sotto-barra") === h + "px") return;
        document.documentElement.style.setProperty("--sotto-barra", h + "px");
        if (!nascosta()) { m.invalidateSize(); if (viva) viva.gl.resize(); }
      };
      misura();
      if (window.ResizeObserver) { const o = new ResizeObserver(misura); o.observe(bar); if (DIRETTA) { o.observe($(".title")); o.observe($(".hud")); } } else addEventListener("resize", misura);
    }
    function modoCentro() {
      gate.remove(); $("#spegni-mappa").hidden = true;
      if (tiles) { m.removeLayer(tiles); tiles = null; }
      // Con due dita la mappa si ingrandisce di quanto allarghi, senza tornare indietro allo scatto intero (prima un
      // gesto piccolo non cambiava niente); i pulsanti + e − fanno sempre un passo intero
      m.options.zoomSnap = 0; m.options.zoomDelta = 1;
      sottoBarra();
      // La mappa vera chiama OpenFreeMap: alla prima visita si aspetta che i termini (con il rimando alla privacy) siano accettati
      const via = () => (GESTI ? mappaViva() : mappaVera());
      if (memoria.get("sns-termini") === ((window.SNS_CONFIG || {}).versioneTermini || "1")) via();
      else if (!vettori && !attesaTermini) { attesaTermini = true; $("#termini-ok").addEventListener("click", via, { once: true }); }
      if (legenda) return;
      // I colori dei quadratini, spiegati: chiusa è una parola sola, si apre toccandola
      legenda = L.control({ position: "topleft" });
      legenda.onAdd = () => {
        const d = L.DomUtil.create("details", "legenda px");
        d.innerHTML = `<summary>COLORI</summary><ul>
          <li><span class="pin"></span>Un posto</li><li><span class="pin visto"></span>Check-in effettuato</li>
          <li><span class="pin gruppo">3</span>Più posti vicini: tocca</li></ul>`;
        L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
        return d;
      };
      legenda.addTo(m);
    }
    if (alCentro()) { /* mappa al centro: lo sfondo lo accende modoCentro, senza pulsante */ }
    else if (memoria.get("sns-sfondo-mappa") === "si") accendi(false); else el.appendChild(gate);

    // Finché la mappa vera non è caricata: Tevere disegnato. Sempre: nomi dei quartieri.
    let fiumeDisegnato = L.polyline(TEVERE, { className: "base-fiume", interactive: false }).addTo(m);
    const base = [];
    (META.quartieri || []).forEach((q) => base.push(L.marker([q.la, q.lo], {
      icon: L.divIcon({ className: "", html: `<span class="base-quartiere">${esc(q.n.split(" · ")[0])}</span>`, iconSize: [0, 0] }),
      interactive: false, keyboard: false,
    }).addTo(m)));
    if (!nascostaSubito() && !ospite()) caricaBase();   // sotto il muro lo sfondo non serve: si scarica quando la mappa si apre
    const strato = L.layerGroup().addTo(m);
    const punti = new Map();
    let io = null, ioDove = null, ultima = [], daAdattare = false;
    // Due livelli: sopra i quadratini visibili (hanno sempre la precedenza), sotto un'area larga
    // e invisibile intorno a ciascuno, così col dito si prendono bene anche se manchi il centro.
    m.createPane("aree").style.zIndex = 590;
    const icona = (cls, s) => L.divIcon({ className: "pin-area", html: `<span class="pin ${cls}"></span>`, iconSize: [s, s], iconAnchor: [s / 2, s / 2], popupAnchor: [0, -6] });
    const I = { base: icona("", 14), breve: icona("breve", 14), visto: icona("visto", 14), io: icona("io", 18) };
    // Il fumetto del puntino: più largo quando dentro c'è la scheda intera
    const fumetto = () => (alCentro() ? { maxWidth: 320, minWidth: 260, className: "fumetto-scheda", autoPanPaddingTopLeft: [12, 56], autoPanPaddingBottomRight: [12, 16] }
      : { maxWidth: 290, minWidth: 200, autoPanPaddingTopLeft: [16, 56], autoPanPaddingBottomRight: [16, 24] });
    const AREA = L.divIcon({ className: "pin-hit", iconSize: [36, 36], iconAnchor: [18, 18] });
    function popup(x) {
      if (alCentro()) return scheda(x, true) + moneta();   // mappa al centro: si tocca il puntino e si apre la scheda lì, senza passare dall'elenco
      return `<strong>${esc(x.n)}</strong><div>${esc(PW[x.t][0])} · ${esc(luogo(x))}${stato.pos ? " · " + distTesto(x) : ""}</div>` +
        nota(x) +
        `<div class="popup-acts"><a href="${linkVai(x)}" ${EXT}>▶ Portami lì</a><a href="${linkMaps(x)}" ${EXT}>Orari su Maps</a><a href="#p${x.i}" data-scheda="${x.i}">Scheda</a></div>` + moneta();
    }
    const nascosta = () => el.offsetParent === null || !el.clientWidth;
    // I posti non devono finire sotto i pulsanti (a destra) né, da ospite, sotto la riga che invita a entrare (in basso)
    function margini() {
      const g = $("#gancio-mappa"), sotto = g && !g.hidden ? g.offsetHeight + 56 : 48;
      return { top: 44, left: 40, right: Math.min(96, el.clientWidth * .28), bottom: Math.min(sotto, el.clientHeight * .5) };
    }
    // Il centro di Roma da vicino: tutta Roma insieme è troppo lontana, i posti diventano pochi numeri
    const CENTRO_ROMA = { la: 41.8975, lo: 12.4735 };
    function vistaCentro(lista) {
      if (!DIRETTA || stato.mondo !== "roma" || stato.livello || stato.vicino) return false;
      if (lista.length && !lista.some((x) => km(CENTRO_ROMA, x) < 1.5)) return false;   // con un filtro che in centro non trova niente si va dove i posti ci sono
      const zoom = el.clientWidth > 700 ? 13.8 : 13.2;
      if (viva) viva.gl.jumpTo({ center: [CENTRO_ROMA.lo, CENTRO_ROMA.la], zoom }); else m.setView([CENTRO_ROMA.la, CENTRO_ROMA.lo], zoom + 1, { animate: false });
      return true;
    }
    function adattaA(lista) {
      if (vistaCentro(lista)) return;
      let pts = lista.map((x) => [x.la, x.lo]);
      if (stato.pos && stato.vicino) {
        const vicini = lista.filter((x) => minuti(x.km) <= 25);
        pts = (vicini.length >= 3 ? vicini : lista.slice(0, 8)).map((x) => [x.la, x.lo]).concat([[stato.pos.la, stato.pos.lo]]);
      }
      if (!pts.length) return;
      if (viva) {   // MapLibre conta lo zoom con un livello in meno di Leaflet (tasselli da 512 invece che da 256)
        const lo = pts.map((q) => q[1]), la = pts.map((q) => q[0]);
        return viva.gl.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: margini(), maxZoom: 15, duration: 0 });
      }
      m.fitBounds(L.latLngBounds(pts).pad(0.12), { maxZoom: 16, animate: false });
    }
    // I segnaposti si costruiscono solo quando la mappa si vede. Sul telefono la mappa parte nascosta dietro la
    // lista: farne quasi mille all'apertura, e rifarli a ogni filtro, rallentava tutto per niente.
    let sporca = false;
    function aggiorna(lista, adatta) {
      ultima = lista;
      if (nascosta()) { sporca = true; if (adatta) daAdattare = true; return; }
      sporca = false;
      if (viva) disegnaViva(lista); else disegna(lista);
      if (adatta) { daAdattare = false; adattaA(lista); }
    }
    function pronta() { if (sporca) { sporca = false; if (viva) disegnaViva(ultima); else disegna(ultima); } }
    // Mappa al centro: i posti troppo vicini per toccarli uno a uno diventano un riquadro con il numero. Toccandolo la
    // mappa si avvicina finché si separano; se sono nello stesso palazzo, un fumetto con i nomi. I gruppi dipendono solo
    // dallo zoom (coordinate in pixel di tutta la mappa), quindi si rifanno quando cambia lo zoom e non quando la sposti.
    const VICINI = 34;   // px: sotto questa distanza due segni si toccano (un riquadro con due cifre è largo una trentina di px)
    const peso = (x) => (x.nt ? 2 : x.dr ? 1 : 0);
    function gruppi(lista, proietta) {
      const z = m.getZoom();
      proietta = proietta || ((x) => m.project([x.la, x.lo], z));
      const pts = lista.map((x) => ({ x, p: proietta(x) })).sort((a, b) => peso(b.x) - peso(a.x));
      const preso = new Set(), out = [];
      for (const a of pts) {
        if (preso.has(a)) continue;
        const g = [a.x]; preso.add(a);
        for (const c of pts) if (!preso.has(c) && Math.abs(a.p.x - c.p.x) < VICINI && Math.abs(a.p.y - c.p.y) < VICINI) { g.push(c.x); preso.add(c); }
        out.push(g);
      }
      return out;
    }
    // Più posti nello stesso punto: una scheda alla volta, con ◀ ▶ per passare alla prossima
    const testaSfoglia = (k, n) => `<div class="sfoglia"><button type="button" data-sf="-1" aria-label="Posto precedente">◀</button><span>${k + 1} di ${n}</span><button type="button" data-sf="1" aria-label="Posto successivo">▶</button></div>`;
    function sfoglia(g, c) {
      let k = 0;
      const pop = L.popup(fumetto()).setLatLng(c);
      const vedi = () => { if (!puoAprire(g[k])) return versoGancio(); pop.setContent(testaSfoglia(k, g.length) + popup(g[k])); return true; };
      if (vedi()) pop.openOn(m); else return;
      pop.getElement().addEventListener("click", (e) => { const b = e.target.closest("[data-sf]"); if (!b) return;
        e.stopPropagation();   // il pulsante sparisce col nuovo contenuto: senza questo la mappa crederebbe a un tocco fuori e chiuderebbe il fumetto
        k = (k + +b.dataset.sf + g.length) % g.length; vedi(); });
    }
    function gruppo(g) {
      const b = L.latLngBounds(g.map((x) => [x.la, x.lo])), c = b.getCenter(), n = g.length;
      const ic = L.divIcon({ className: "pin-area", html: `<span class="pin gruppo">${n}</span>`, iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -8] });
      const mk = L.marker(c, { icon: ic, title: `${n} posti qui vicino: tocca per avvicinarti`, alt: `${n} posti qui vicino`, zIndexOffset: 300 }).addTo(strato);
      mk.on("click", () => {
        if (m.getZoom() >= 18 || b.getNorthEast().equals(b.getSouthWest())) {   // stesso palazzo: avvicinarsi non li separa
          sfoglia(g, c);
        } else m.fitBounds(b.pad(0.5), { maxZoom: Math.min(18, m.getZoom() + 3) });
      });
    }
    m.on("zoomend", () => { if (alCentro() && !viva && !nascosta() && ultima.length) disegna(ultima); });
    function disegna(lista) {
      strato.clearLayers(); punti.clear();
      const visti = SNS.visitati || new Set();
      const soli = alCentro() ? gruppi(lista).filter((g) => (g.length > 1 ? (gruppo(g), false) : true)).map((g) => g[0]) : lista;
      for (const x of soli) {
        const ic = visti.has(x.id) ? I.visto : x.nt || x.dr ? I.breve : I.base;   // nota e descrizione: un colore solo (IN BREVE)
        const mk = L.marker([x.la, x.lo], { icon: ic, title: x.n, alt: x.n, riseOnHover: true, zIndexOffset: x.nt ? 200 : x.dr ? 100 : 0 });
        let apri = () => mk.openPopup();
        if (DIRETTA) {   // da ospite la scheda può non aprirsi: si decide al tocco (o con Invio)
          apri = () => { if (puoAprire(x)) L.popup(fumetto()).setLatLng([x.la, x.lo]).setContent(popup(x)).openOn(m); else versoGancio(); };
          mk.on("click", apri).on("keypress", (e) => { if (e.originalEvent.key === "Enter") apri(); });
        } else mk.bindPopup(() => popup(x), fumetto());
        mk.addTo(strato);
        L.marker([x.la, x.lo], { icon: AREA, pane: "aree", keyboard: false, title: x.n }).on("click", () => apri()).addTo(strato);
        punti.set(x.i, mk);
      }
    }
    function mostra() { caricaBase(); m.invalidateSize(); if (viva) viva.gl.resize(); pronta(); if (daAdattare) { adattaA(ultima); daAdattare = false; } }
    function vai(i) {
      caricaBase();
      const x = DATA[i]; daAdattare = false; m.invalidateSize();
      if (DIRETTA && ospite()) libere.add(i);   // qui arrivano solo posti già mostrati per intero: gettone, invito, LISTA
      if (viva) { viva.gl.resize(); pronta(); viva.gl.jumpTo({ center: [x.lo, x.la], zoom: Math.max(viva.gl.getZoom(), 15) }); return apriViva(x); }
      pronta();
      m.setView([x.la, x.lo], Math.max(m.getZoom(), 16), { animate: false });
      const mk = punti.get(i);
      if (mk && mk.getPopup()) mk.openPopup(); else L.popup(fumetto()).setLatLng([x.la, x.lo]).setContent(popup(x)).openOn(m);
    }
    function posizione(p) {
      ioDove = p || null;
      if (io) { m.removeLayer(io); io = null; }
      if (viva) {
        if (viva.io) { viva.io.remove(); viva.io = null; }
        if (p) { const d = segnoViva("io", "", "Tu"); d.classList.add("segno-io"); viva.io = new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat([p.lo, p.la]).addTo(viva.gl); }
        return;
      }
      if (p) io = L.marker([p.la, p.lo], { icon: I.io, keyboard: false, zIndexOffset: 1000 }).bindTooltip("Tu").addTo(m);
    }
    // Il mirino: la mappa va su di te. Da vicino ci scivola, da un'altra città ci salta (sennò si attraversa mezza Italia)
    function centra(p) {
      caricaBase(); daAdattare = false;
      if (viva) {
        const gl = viva.gl, c = gl.getCenter(), zoom = Math.max(gl.getZoom(), 14.5), lontano = km(p, { la: c.lat, lo: c.lng }) > 15;
        return gl.easeTo({ center: [p.lo, p.la], zoom, duration: lontano || ridotto() ? 0 : 500 });
      }
      m.setView([p.la, p.lo], Math.max(m.getZoom(), 15), { animate: false });
    }
    // ---- I segni e le schede della mappa viva ----
    function segnoViva(cls, testo, titolo) {
      const d = document.createElement("div");
      d.className = "pin-area segno-vivo";
      d.innerHTML = `<span class="pin ${cls}">${testo}</span>`;
      d.title = titolo;
      return d;
    }
    function tocca(d, quando) {
      d.setAttribute("role", "button"); d.tabIndex = 0; d.setAttribute("aria-label", d.title);
      d.addEventListener("click", (e) => { e.stopPropagation(); quando(); });   // il tocco sul segno non è un tocco sulla mappa (che chiuderebbe la scheda)
      d.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); quando(); } });
    }
    function disegnaViva(lista) {
      viva.segni.forEach((s) => s.remove()); viva.segni = [];
      const prima = viva.perId; viva.perId = new Map();   // chi c'era già non «spunta» di nuovo a ogni zoom
      const gl = viva.gl, z = gl.getZoom(), lato = 512 * 2 ** z, visti = SNS.visitati || new Set();
      el.classList.toggle("zoom-lontano", z < 12);
      const gg = alCentro() ? gruppi(lista, (x) => { const c = maplibregl.MercatorCoordinate.fromLngLat([x.lo, x.la]); return { x: c.x * lato, y: c.y * lato }; }) : lista.map((x) => [x]);
      const metti = (d, dove, quando) => { tocca(d, quando); viva.segni.push(new maplibregl.Marker({ element: d, anchor: "center" }).setLngLat(dove).addTo(gl)); };
      // l'ultimo aggiunto sta sopra: prima i posti senza riga, poi quelli con IN BREVE, poi i gruppi
      gg.filter((g) => g.length === 1).map((g) => g[0]).sort((a, b) => peso(a) - peso(b)).forEach((x) => {
        // come in Zonzo: dentro il segno c'è il disegno del tipo di posto (lo stesso del power-up); il colore resta quello della legenda
        const d = segnoViva(visti.has(x.id) ? "visto" : x.nt || x.dr ? "breve" : "", svg(PW[x.t][1]), x.n);
        if (!prima.has(x.i)) { d.classList.add("nuovo"); d.style.setProperty("--attesa", Math.round(Math.random() * 180) + "ms"); }
        if (viva.scelto === x.i) d.classList.add("scelto");
        metti(d, [x.lo, x.la], () => (puoAprire(x) ? apriViva(x) : versoGancio()));
        viva.perId.set(x.i, viva.segni[viva.segni.length - 1]);
      });
      gg.filter((g) => g.length > 1).forEach((g) => {
        const lo = g.map((x) => x.lo), la = g.map((x) => x.la), sw = [Math.min(...lo), Math.min(...la)], ne = [Math.max(...lo), Math.max(...la)];
        const c = [(sw[0] + ne[0]) / 2, (sw[1] + ne[1]) / 2], stesso = sw[0] === ne[0] && sw[1] === ne[1];
        const d = segnoViva("gruppo", g.length, `${g.length} posti qui vicino: tocca per avvicinarti`);
        d.classList.add("segno-gruppo");
        const chi = "g" + g.map((x) => x.i).sort((a, b) => a - b).join("-");   // lo stesso gruppo di prima non spunta di nuovo
        if (!prima.has(chi)) { d.classList.add("nuovo"); d.style.setProperty("--attesa", Math.round(Math.random() * 180) + "ms"); }
        viva.perId.set(chi, null);
        metti(d, c, () => {
          if (gl.getZoom() >= 17 || stesso) sfogliaViva(g, c);   // stesso palazzo: avvicinarsi non li separa
          else gl.fitBounds([sw, ne], { padding: 80, maxZoom: Math.min(17, gl.getZoom() + 3), duration: ridotto() ? 0 : 400 });
        });
      });
    }
    function apriViva(x, html) {
      if (viva.pop) viva.pop.remove();
      const pop = viva.pop = new maplibregl.Popup({ className: "fumetto-scheda", maxWidth: "320px", offset: 14, focusAfterOpen: false })
        .setLngLat([x.lo, x.la]).setHTML(html || popup(x)).addTo(viva.gl);
      const scegli = (i) => { if (!viva) return; const v = viva.scelto === undefined ? null : viva.perId.get(viva.scelto); if (v) v.getElement().classList.remove("scelto");
        viva.scelto = i; const n = i === undefined ? null : viva.perId.get(i); if (n) n.getElement().classList.add("scelto"); };
      scegli(x.i);   // il segno del posto aperto si alza e saltella
      el.classList.add("con-scheda"); percorso.scheda(true);
      pop.on("close", () => { if (viva && viva.pop === pop) { viva.pop = null; scegli(undefined); el.classList.remove("con-scheda"); percorso.scheda(false); } });
      const e = pop.getElement();   // come i fumetti di Leaflet (popupopen): la scheda completa e i pulsanti (moneta, Maps)
      e.addEventListener("click", (ev) => { const a = ev.target.closest("[data-scheda]"); if (a) { ev.preventDefault(); mostraScheda(+a.dataset.scheda); } });
      e.addEventListener("click", suClic);
      dentroViva(pop);
      return pop;
    }
    // Come i fumetti di Leaflet: se la scheda esce dalla mappa, la mappa si sposta quanto basta
    function dentroViva(pop) {
      requestAnimationFrame(() => {
        const e = pop.getElement();
        if (!viva || !e || !e.isConnected) return;
        const r = e.getBoundingClientRect(), b = viva.box.getBoundingClientRect(), su = b.top + 56, giu = b.bottom - 28, sx = b.left + 12, dx = b.right - 12;
        const y = r.top < su ? r.top - su : r.bottom > giu ? Math.min(r.bottom - giu, r.top - su) : 0;
        const x = r.left < sx ? r.left - sx : r.right > dx ? r.right - dx : 0;
        if (x || y) viva.gl.panBy([x, y], { duration: ridotto() ? 0 : 250 });
      });
    }
    function sfogliaViva(g, c) {
      let k = 0;
      if (!puoAprire(g[k])) return versoGancio();
      const html = () => testaSfoglia(k, g.length) + popup(g[k]);
      const pop = apriViva({ lo: c[0], la: c[1] }, html());
      pop.getElement().addEventListener("click", (e) => { const b = e.target.closest("[data-sf]"); if (!b) return;
        e.stopPropagation(); k = (k + +b.dataset.sf + g.length) % g.length; if (puoAprire(g[k])) pop.setHTML(html()); else versoGancio(); });
    }
    m.on("popupopen", () => { el.classList.add("con-scheda"); percorso.scheda(true); }); m.on("popupclose", () => { el.classList.remove("con-scheda"); percorso.scheda(false); });
    m.on("popupopen", (e) => {
      const el = e.popup.getElement(), a = el.querySelector("[data-scheda]");
      if (a) a.addEventListener("click", (ev) => { ev.preventDefault(); mostraScheda(+a.dataset.scheda); });
      el.addEventListener("click", suClic);   // moneta e link a Maps: suClic li gestisce una volta sola, da qui o dal documento
    });
    addEventListener("resize", () => { m.invalidateSize(); if (!nascosta()) { if (viva) viva.gl.resize(); pronta(); if (daAdattare) { adattaA(ultima); daAdattare = false; } } });
    // Lo sfondo di Roma pesa: lo si scarica in anticipo, senza fretta, solo dopo che è stata scelta una zona
    // (così chi apre la mappa non aspetta) e mai con il risparmio dati acceso o una rete molto lenta.
    let anticipata = false;
    function anticipa() {
      const rete = navigator.connection || {};
      if (ospite() || alCentro() || anticipata || caricando || (window.SNS_MAPPA && window.SNS_MAPPA.roma) || rete.saveData || /2g/.test(rete.effectiveType || "")) return;
      anticipata = true;
      const l = document.createElement("link");
      l.rel = "prefetch"; l.href = "mappa/roma.js"; l.as = "script";
      document.head.appendChild(l);
    }
    return { aggiorna, vai, posizione, centra, mostra, anticipa, modoCentro, chiudi: () => { if (viva && viva.pop) viva.pop.remove(); m.closePopup(); }, aperta: () => el.classList.contains("con-scheda"), ridisegna: () => aggiorna(ultima, false) };
  })();

  // ---------- Avvisi ----------
  let tToast;
  function toast(testo) {
    const t = $("#toast");
    t.textContent = testo; t.hidden = false;
    clearTimeout(tToast); tToast = setTimeout(() => { t.hidden = true; }, 4500);
  }

  // ---------- Azioni ----------
  // Chiede la posizione al browser e aggiorna il gioco. Risolve con "" se va bene, altrimenti con il motivo:
  // "assente" (il browser non la offre), "bloccata" (permesso negato o posizione spenta), "errore" (non ti trova).
  const POS_ERR = { assente: "Questo browser non sa dirmi dove sei.", bloccata: "La posizione è bloccata o spenta.", errore: "Non riesco a trovarti in questo momento.", muta: "Il telefono non mi ha risposto." };
  const POS_LIMITE = 25000;   // oltre questo tempo senza nessuna risposta si smette di aspettare
  // Prima si prova la via rapida (reti e Wi-Fi: risponde in un attimo e in città basta per i minuti a piedi).
  // Il GPS vero, che può metterci parecchi secondi, si usa solo se la via rapida non risponde o è troppo vaga.
  let fermaPosizione = null;
  const annullaPosizione = () => { if (fermaPosizione) fermaPosizione(); };
  // «soloPunto» (il mirino sulla mappa): aggiorna dove sei e le distanze, ma non cambia la zona e i filtri scelti.
  function trovami({ soloPunto = false } = {}) {
    return new Promise((risolvi) => {
      if (!navigator.geolocation) return risolvi("assente");
      // Il browser può anche non rispondere affatto (richiesta chiusa senza scegliere, posizione spenta a metà): i tempi
      // massimi qui sotto contano solo dopo il permesso. Senza questo limite «Vicino a me» restava su «Ti cerco…» per sempre.
      let chiuso = false;
      const fatto = (esito) => { if (chiuso) return; chiuso = true; clearTimeout(limite); if (fermaPosizione === ferma) fermaPosizione = null; risolvi(esito); };
      // Chi nel frattempo sceglie una zona a mano ha cambiato idea: la posizione, se arriva dopo, non deve riportarlo a «vicino a te»
      const ferma = () => fatto("annullata"); fermaPosizione = ferma;
      const limite = setTimeout(() => { conta("posizione_no", "posizione_persa"); fatto("muta"); }, POS_LIMITE);
      // Perché non arriva, per i contatori: «bloccata» se il browser dice no senza nemmeno chiedere (era già negata,
      // oppure risponde in meno di un attimo: nessuno legge una richiesta così in fretta), «rifiutata» se la persona ha
      // visto la richiesta e ha detto no, «persa» se il telefono non l'ha trovata.
      const t0 = Date.now(); let permessoPrima = "";
      permessoPosizione().then((s) => { if (!permessoPrima) permessoPrima = s; });
      const SVELTA = { enableHighAccuracy: false, timeout: 5000, maximumAge: soloPunto ? 10000 : 300000 };
      const PRECISA = { enableHighAccuracy: true, timeout: 12000, maximumAge: soloPunto ? 10000 : 120000 };
      const usa = (p) => {
        if (chiuso) return;   // arrivata dopo il limite: si è già detto che non arriva, non si cambia la pagina sotto le dita
        stato.pos = { la: p.coords.latitude, lo: p.coords.longitude };
        DATA.forEach((x) => { x.km = km(stato.pos, x); });
        const vicino = DATA.reduce((a, b) => (a.km < b.km ? a : b));
        stato.posLv = vicino.km < 3 ? vicino.l : "";
        if (!soloPunto) { stato.mondo = vicino.km < 40 ? vicino.m : stato.mondo; stato.livello = ""; stato.vicino = true; }
        mappa.posizione(stato.pos);
        aggiorna({ adatta: !soloPunto });
        if (SNS.posizioneNota) SNS.posizioneNota();   // conto.js: se sei davanti a un posto, propone il check-in
        conta("posizione_si", ...(IN_APP ? ["app_posizione_si"] : []));
        mappa.anticipa();
        fatto("");
      };
      const no = (e) => {
        if (chiuso) return;
        const negata = !!e && e.code === 1;
        conta("posizione_no", !negata ? "posizione_persa" : permessoPrima === "denied" || Date.now() - t0 < 700 ? "posizione_bloccata" : "posizione_rifiutata", ...(IN_APP ? ["app_posizione_no"] : []));
        fatto(negata ? "bloccata" : "errore");
      };
      const precisa = () => navigator.geolocation.getCurrentPosition(usa, no, PRECISA);
      navigator.geolocation.getCurrentPosition(
        (p) => (p.coords.accuracy > (soloPunto ? 100 : 400) ? precisa() : usa(p)),          // troppo vaga: meglio aspettare il GPS
        (e) => (e && e.code === 1 ? no(e) : precisa()),                 // rifiutata: inutile riprovare; altrimenti GPS
        SVELTA);
    });
  }

  // "telefono" o "computer": per chiamare le cose con il loro nome nei testi sulla posizione
  const apparecchio = () => (/Android|iPhone|iPad|iPod/.test(navigator.userAgent || "") || mobile() ? "telefono" : "computer");
  // Che cosa risponderà il browser alla richiesta: "granted" (già consentita), "denied" (rifiutata) oppure
  // "prompt" (la chiederà all'utente). Dove il browser non lo dice si assume "prompt".
  async function permessoPosizione() {
    try { return (await navigator.permissions.query({ name: "geolocation" })).state; } catch (e) { return "prompt"; }
  }

  // ---------- Posizione: la finestra che la chiede e, se è bloccata, spiega come riaccenderla ----------
  // Un sito non può accendere la posizione da solo: può solo far comparire la richiesta del browser (se non è
  // già stata rifiutata) oppure spiegare dove si riattiva. I passi cambiano da telefono a telefono.
  function guidaPosizione() {
    const ua = navigator.userAgent || "";
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const passi = ios ? [
      "Apri le <b>Impostazioni</b> del telefono → <b>Privacy e sicurezza</b> → <b>Localizzazione</b>: deve essere accesa.",
      "Nella stessa pagina tocca <b>Siti web di Safari</b> (o il nome del browser che usi) e scegli <b>Mentre usi l’app</b>.",
      "Torna qui e tocca <b>Riprova</b>: quando il telefono lo chiede, scegli <b>Consenti</b>.",
    ] : /Android/.test(ua) ? [
      "Accendi la <b>Posizione</b> del telefono, dal menu rapido che scende dall’alto.",
      "Tocca l’icona a sinistra dell’indirizzo del sito (lucchetto o cursori) → <b>Autorizzazioni</b> → <b>Posizione</b> → <b>Consenti</b>.",
      "Torna qui e tocca <b>Riprova</b>.",
    ] : [
      "Clicca l’icona a sinistra dell’indirizzo del sito (lucchetto o cursori) → <b>Posizione</b> → <b>Consenti</b>.",
      "Controlla che la posizione sia accesa per il browser anche nelle impostazioni del computer.",
      "Poi clicca <b>Riprova</b>.",
    ];
    const dentroApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly/i.test(ua);
    return (dentroApp ? `<p>Stai guardando il sito dentro un’altra app: lì la posizione spesso non funziona. Dal menu (⋯) scegli <b>Apri nel browser</b>.</p>` : "") +
      `<ol class="passi">${passi.map((p) => `<li>${p}</li>`).join("")}</ol>`;
  }
  function finestraPosizione(fase) {
    const d = $("#dlg-posizione"), c = $("#pos-corpo");
    const cosa = apparecchio();
    const ancora = fase === "bloccata" && d.dataset.fase === "bloccata" && d.open;   // «Riprova» ha dato lo stesso esito: lo si dice, sennò sembra che il tasto non faccia niente
    if (fase !== "cerco") d.dataset.fase = fase;
    if (!d.open) d.addEventListener("close", () => { d.dataset.fase = ""; dalMirino = false; }, { once: true });
    // Rifiutata per sbaglio: spesso basta ricaricare la pagina perché il telefono lo richieda. Dopo una ricarica già fatta non si ripropone.
    const ricarica = fase === "bloccata" && !ricaricata ? `<button class="btn" type="button" data-pos="ricarica">Ricarica e richiedimelo</button>` : "";
    const scelte = (si, no) => `<div class="get-acts in-colonna">${ricarica}${si ? `<button class="btn${ricarica ? " alt" : ""}" type="button" data-pos="attiva">${si}</button>` : ""}<button class="btn alt" type="button" data-pos="no">${no}</button></div>`;
    // Questa finestra non si apre più da sola all'arrivo: la domanda «Da dove partiamo?» la fanno i due tasti della
    // pagina, e una finestra con le stesse due scelte copriva proprio la scena d'apertura. Resta per quando si è
    // toccato «Vicino a me»: mentre il telefono cerca, e se la posizione è bloccata o non arriva.
    $("#pos-t").textContent = fase === "cerco" ? "TI CERCO…" : "ATTIVA LA POSIZIONE";
    if (fase === "cerco") c.innerHTML = `<p class="get-dom">Ti cerco…</p><p>Se il ${cosa} te lo chiede, scegli <b>Consenti</b>.</p>`;
    else if (fase === "bloccata") c.innerHTML = `<p class="errore" role="alert">${ancora ? "<b>È ancora bloccata.</b> " : ""}La posizione è bloccata per questo sito, oppure è spenta sul ${cosa}.</p>
      ${ricarica ? `<p><b>Hai detto di no per sbaglio?</b> Ricarica la pagina: di solito il ${cosa} te lo richiede, e scegli <b>Consenti</b>.</p><p>Se non basta:</p>` : `<p>Il sito non può riaccenderla da solo. Si fa così:</p>`}${guidaPosizione()}${scelte("Riprova", "Scelgo io la zona")}`;
    else c.innerHTML = `<p class="errore" role="alert">${POS_ERR[fase] || POS_ERR.errore}</p>
      <p>${fase === "assente" ? "Puoi comunque scegliere tu il quartiere." : fase === "muta" ? `Forse la richiesta del ${cosa} si è chiusa senza una scelta. Riprova e scegli <b>Consenti</b>, oppure scegli tu la zona.` : `Controlla che la posizione del ${cosa} sia accesa, poi riprova. Oppure scegli tu la zona.`}</p>
      ${scelte(fase === "assente" ? "" : "Riprova", "Scelgo io la zona")}`;
    if (!d.open) d.showModal();
    const primo = c.querySelector("[data-pos]");   // il fuoco sul pulsante principale, non su "Chiudi"
    if (primo) primo.focus();
  }
  // Dopo «Ricarica e richiedimelo» la pagina riparte e chiede subito la posizione, una volta sola
  let ricaricata = false;
  try { ricaricata = sessionStorage.getItem("sns-pos-riprova") === "1"; sessionStorage.removeItem("sns-pos-riprova"); } catch (e) {}
  // Il mirino sulla mappa: la porta dove sei, senza toccare zona e filtri
  let dalMirino = false;   // la finestra della posizione è stata aperta dal mirino: «Riprova» torna a centrare, non cambia zona
  async function centraSuDiMe() {
    if (cerco) return;
    cerco = true;
    // Sito che si apre sulla mappa, zona non ancora scelta: «Dove sono» è «vicino a me» (anche l'elenco e l'invito parlano di
    // qui intorno, e funziona pure in un'altra città). Se una zona è scelta, il mirino sposta solo la mappa, come sempre.
    const intorno = DIRETTA && stato.mondo === INIZIO.mondo && !stato.livello && !stato.vicino;
    if (DIRETTA) toast(`Ti cerco… La posizione resta sul tuo ${apparecchio()}.`);
    const b = $("#centra-mappa"); b.setAttribute("aria-busy", "true");
    const err = await trovami({ soloPunto: !intorno });
    cerco = false; b.removeAttribute("aria-busy");
    if (DIRETTA) $("#toast").hidden = true;
    if (err === "annullata") return;
    if (err) { finestraPosizione(err); dalMirino = !intorno; return; }
    if (intorno) { conta("start"); versoPosti(); return percorso.avanza(); }
    centrata();
  }
  function centrata() {
    // Sito che si apre sulla mappa: era scelta un'altra zona e qui intorno non c'è niente da vedere. Il tasto dice «Dove sono»:
    // si passa ai posti vicini, invece di mostrare una mappa vuota.
    if (DIRETTA && !perMappa().some((x) => x.km <= 3)) {
      const qui = DATA.filter((x) => passaTipo(x)).reduce((a, b) => (a && a.km < b.km ? a : b), null);
      if (qui && qui.km <= 3) { Object.assign(stato, { mondo: qui.m, livello: "", vicino: true }); aggiorna(); versoPosti(); return percorso.avanza(); }
    }
    mappa.centra(stato.pos);
    const d = Math.min(...perMappa().map((x) => x.km));   // niente da vedere lì attorno (altra città, o un filtro): lo si dice, sennò la mappa sembra vuota
    if (d > 3) toast(d === Infinity ? "Sei qui. Con questi filtri non c’è nessun posto." : `Sei qui. Tra i posti scelti, il più vicino è a ${d < 10 ? fmtKm.format(d) : Math.round(d)} km. Per quelli intorno a te: FILTRI, «Vicino a me».`);
  }
  async function azionePosizione(cosa) {
    const d = $("#dlg-posizione");
    if (cosa === "ricarica") { try { sessionStorage.setItem("sns-pos-riprova", "1"); } catch (e) {} return location.reload(); }
    if (cosa === "no") { d.close(); if (!$("#dlg-gettone").open) versoZona(); return; }
    const mirino = dalMirino;
    finestraPosizione("cerco");
    const err = await trovami({ soloPunto: mirino });
    if (!d.open) return;
    if (err === "annullata") return d.close();
    if (err) return finestraPosizione(err);
    d.close();
    if (mirino) return centrata();
    if ($("#dlg-gettone").open) gettone(); else { versoPosti(); percorso.avanza(); }
  }
  // «Anzi sì! Portami fuori.»: la domanda «Da dove partiamo?» si fa in un posto solo, i due tasti sotto il dialogo.
  // La battuta ci porta lì e li fa notare, invece di aprire una finestra con le stesse due scelte.
  // I due tasti lampeggiano per qualche secondo quando la schermata d'apertura è libera: niente finestre sopra,
  // niente ancora scelto, i tasti sullo schermo. Una volta per arrivo (e di nuovo dopo un restart).
  // Prima c'è l'entrata in scena (personaggi dai lati, fumetti uno dopo l'altro): è tutta nel foglio di stile e
  // all'apertura parte da sola. Qui la si fa ripartire («daCapo») quando era coperta da una finestra o dopo un
  // restart, e si aspetta che finisca prima di far lampeggiare i tasti, più brevemente: così il movimento, in
  // tutto, resta sotto i cinque secondi.
  let invitato = false, tInvito, giroInvito = 0;
  function invitaPartenza(daCapo) {
    if (invitato || inCorso() || document.querySelector("dialog[open]")) return;
    const s = $(".partenza"), r = s.getBoundingClientRect();
    if (!s.offsetParent || r.bottom <= 0 || r.top >= innerHeight) return;
    invitato = true;
    const sc = $(".scena"), ultimo = $(".battuta.gioco .voce-di"), io = ++giroInvito;
    if (daCapo === true) { sc.classList.add("ferma"); void sc.offsetWidth; sc.classList.remove("ferma"); }
    // l'ultimo fumetto che si apre è quello di Ristomat: quando ha finito tocca ai tasti. Se l'entrata non c'è
    // (browser vecchio, «riduci movimento», già finita) non c'è niente da aspettare.
    const inCorsa = ultimo.getAnimations ? ultimo.getAnimations() : [];
    Promise.all(inCorsa.map((a) => a.finished)).catch(() => {}).then(() => {
      if (io !== giroInvito || inCorso() || document.querySelector("dialog[open]")) return;
      s.classList.toggle("breve", inCorsa.length > 0); s.classList.add("lampeggia");
      clearTimeout(tInvito); tInvito = setTimeout(() => s.classList.remove("lampeggia", "breve"), inCorsa.length ? 2400 : 5200);
    });
  }
  let tChiama;
  function versoPartenza() {
    const s = $(".partenza"), r = s.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) s.scrollIntoView({ block: "center", behavior: ridotto() ? "auto" : "smooth" });
    s.focus({ preventScroll: true });
    giroInvito++; clearTimeout(tInvito); s.classList.remove("chiama", "lampeggia", "breve"); void s.offsetWidth; s.classList.add("chiama");
    clearTimeout(tChiama); tChiama = setTimeout(() => s.classList.remove("chiama"), 1500);
  }
  let cerco = false;
  async function start() {
    if (cerco) return;
    cerco = true;
    conta("start");
    const voce = $("#m-start .voce"), prima = voce.textContent;
    voce.textContent = "TI CERCO…"; toast("Ti cerco…");
    const err = await trovami();
    cerco = false; voce.textContent = prima;
    $("#toast").hidden = true;
    if (err === "annullata") return;
    if (err) return finestraPosizione(err);
    versoRisultati();
    percorso.avanza();
  }
  // I tre passi, in ordine: mondo → power-up → livello → posti. A ogni scelta la pagina scende da sola al passo dopo,
  // così nessuno resta fermo a chiedersi dove toccare.
  // Il passo "livello": a Roma si arriva all'elenco (la mappa dei quartieri resta appena sopra: riempie lo schermo
  // e sembrava l'unico modo di scegliere); altrove all'inizio della sezione.
  const versoLivelli = () => scorri($("#overworld").hidden ? $("#sez-livelli") : $("#livelli"));
  // Il passo "posti": l'inizio dell'elenco, con la barra in cima allo schermo. La barra resta attaccata in alto
  // mentre si scorre l'elenco, quindi "scorrere fino alla barra" non basta: quando è attaccata risulta già al suo
  // posto e la pagina non si muove (succedeva con «Prossimo livello», in fondo all'elenco). Qui si calcola il punto vero.
  const inCima = () => DIRETTA && mobile() && stato.vista === "mappa";   // sul telefono la mappa sta tutta nella prima schermata: niente da scorrere
  function versoPosti() {
    if (inCima()) return scrollTo({ top: 0, behavior: ridotto() ? "auto" : "smooth" });
    const bar = $(".bar"), main = $("main.main");
    const sopra = parseFloat(getComputedStyle(bar).top) || 0;
    const y = main.getBoundingClientRect().top + scrollY - bar.offsetHeight - sopra;
    scrollTo({ top: Math.max(0, Math.round(y)), behavior: ridotto() ? "auto" : "smooth" });
  }
  // C'è ancora un livello da scegliere? No se il mondo ne ha uno solo, se è già scelto o se si gioca "vicino a me".
  const livelloDaScegliere = () => !stato.vicino && !stato.livello && (LIVELLI[stato.mondo] || []).length > 0;
  // Dopo la zona o «vicino a me»: con la mappa al centro i posti si guardano sulla mappa (la lista resta a un tocco)
  function versoRisultati() {
    if (alCentro()) impostaVista("mappa", false);
    versoPosti();
  }
  function scegliMondo(id) {
    annullaPosizione();
    stato.mondo = id; stato.livello = ""; stato.vicino = false; gt.ovunque = false;
    aggiorna();
    if (!(LIVELLI[id] || []).length) contaZona(nomeTutto(id));   // una città con un livello solo: la zona è già scelta
    if (!alCentro()) scorri($("#sez-pw"));
    else if (livelloDaScegliere()) versoLivelli();   // mappa al centro: il power-up si salta, si sceglie dopo da FILTRI
    else versoRisultati();
    percorso.avanza();
  }
  // Nella pagina: toccare un power-up lo accende e porta avanti (al livello se c'è da sceglierlo, altrimenti ai posti),
  // anche se un altro è già acceso: restano accesi tutti e due. Ritoccare un power-up acceso lo spegne e si resta
  // fermi. «Tutto» li spegne tutti e porta avanti.
  function scegliVoglia(v) {
    const spento = !!v && accesi().has(v);
    stato.voglia = cambiaVoglia(v);
    if (!spento && v) conta("powerup");
    aggiorna();
    if (spento) return percorso.segna();
    if (livelloDaScegliere()) versoLivelli(); else versoPosti();
    percorso.avanza();
  }
  // Nella finestra FILTRI ogni tocco accende o spegne un tipo e la finestra resta aperta, così se ne possono
  // accendere più d'uno; il pulsante in fondo dice quanti posti escono. Come per la ricerca, il passo nuovo nella
  // cronologia si scrive alla chiusura.
  function vogliaNeiFiltri(v) {
    const accende = !!v && !accesi().has(v);
    stato.voglia = cambiaVoglia(v);
    if (accende) conta("powerup");
    aggiorna(); percorso.segna();
    const b = document.querySelector(`#filtri-pw [data-voglia="${v}"]`);
    if (b) b.focus({ preventScroll: true });   // i pulsanti sono stati ridisegnati: il fuoco resta su quello toccato
  }
  function togliFiltri() {
    if (!stato.voglia && !stato.q) return;
    stato.voglia = ""; stato.q = ""; $("#q").value = ""; $("#q-f").value = "";
    aggiorna(); versoPosti(); percorso.avanza();
  }
  let qPrimaDeiFiltri = "", vogliaPrimaDeiFiltri = "", zonaPrimaDeiFiltri = "";
  const zonaOra = () => [stato.mondo, stato.livello, stato.vicino].join("|");
  function apriFiltri(conLivelli) {
    const d = $("#dlg-filtri"); if (d.open) return;
    livelliAperti = conLivelli === true; disegnaZonaFiltri();
    conta("filtri");
    $("#q-f").value = $("#q").value; qPrimaDeiFiltri = stato.q; vogliaPrimaDeiFiltri = stato.voglia; zonaPrimaDeiFiltri = zonaOra();
    const zona = zonaNeiFiltri();
    $("#fil-zona").hidden = !zona; $("#fil-t").textContent = zona ? "FILTRI" : "CHE VOGLIA HAI?";
    d.showModal();
  }
  // Quello che è scritto nel campo della finestra vale subito, senza aspettare la pausa della battitura
  function cercaDaiFiltri() { clearTimeout(tCerca); $("#q").value = $("#q-f").value; stato.q = norm($("#q-f").value.trim()); }
  // Chiude la finestra e riporta all'inizio dei posti. Se i tipi o la ricerca sono cambiati è un passo nuovo
  // (INDIETRO lo toglie); se non è cambiato niente la finestra si chiude e basta.
  function chiudiFiltri() {
    const d = $("#dlg-filtri"); if (!d.open) return;
    const mostrata = stato.q;
    cercaDaiFiltri();
    d.close();
    if (stato.q !== mostrata) aggiorna();
    if (stato.q !== qPrimaDeiFiltri || stato.voglia !== vogliaPrimaDeiFiltri || zonaOra() !== zonaPrimaDeiFiltri) percorso.avanza();
    versoPosti();
  }
  function scegliLivello(lv) {
    if (lv && lv !== stato.livello && !perLivello[lv]) return toast("Qui non ce n’è: scegli un’altra zona o cambia tipo di posto.");
    annullaPosizione();
    stato.livello = lv; stato.vicino = false; aggiorna(); versoRisultati(); conta("livello"); contaZona(lv || nomeTutto(stato.mondo)); percorso.avanza(); if (stato.mondo === "roma") mappa.anticipa();
  }
  // Su telefono lista e mappa si alternano e sono alte in modo diverso: senza questo, passando alla mappa
  // dopo aver scorso la lista, la mappa restava quasi tutta fuori schermo. Porta l'inizio subito sotto la barra.
  function allinea() {
    if (inCima()) return scrollTo(0, 0);
    const bar = $(".bar"), fermo = parseFloat(getComputedStyle(bar).top) || 0;
    scrollBy(0, Math.round($(".main").getBoundingClientRect().top - bar.getBoundingClientRect().height - fermo));
  }
  function impostaVista(v, conAllinea = true) {
    const cambia = stato.vista !== v;
    stato.vista = v; $(".main").dataset.view = v;
    document.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === v));
    segnaApertura();
    if (cambia && mobile() && conAllinea) allinea();
    if (v === "mappa" && (alCentro() || !ospite())) mappa.mostra();
  }
  function lampeggia(el) { el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  function mostraScheda(i) {
    if (alCentro()) {   // mappa al centro: la scheda si apre sul suo puntino (dal gettone, dalla bolla, dal profilo)
      if (ospite() && !sullaMappa(i)) return versoGancio();   // è tra i posti chiusi: si mostra l'invito a entrare
      if (!ultimi.some((x) => x.i === i)) { const x = DATA[i]; Object.assign(stato, { mondo: x.m, livello: "", vicino: false, voglia: "", q: "" }); $("#q").value = ""; aggiorna({ adatta: false }); }
      const prima = stato.vista; impostaVista("mappa", false);
      if (DIRETTA) { if (prima !== stato.vista) percorso.avanza(); if (mobile()) versoPosti(); return mappa.vai(i); }   // prima il passo «mappa», poi quello della scheda
      mappa.vai(i);
      if (prima !== stato.vista) percorso.avanza();
      return;
    }
    impostaVista("lista");
    if (ospite() && !ultimi.slice(0, OSPITI).some((x) => x.i === i)) return versoMuro();   // è tra i posti chiusi: si arriva al muro
    let idx = ultimi.findIndex((x) => x.i === i);
    if (idx === -1) { const x = DATA[i]; Object.assign(stato, { mondo: x.m, livello: "", vicino: false, voglia: "", q: "" }); $("#q").value = ""; aggiorna({ adatta: false }); idx = ultimi.findIndex((y) => y.i === i); }
    if (idx >= stato.mostrati) { stato.mostrati = idx + 1; disegnaLista(); }
    const el = document.getElementById("p" + i);
    if (el) { scorri(el, "center"); lampeggia(el); }
    percorso.avanza({ p: i });
  }
  function mostraSuMappa(i) {
    if (ospite() && alCentro() && !sullaMappa(i)) return versoGancio();
    if (DIRETTA) { if (mobile()) return mostraScheda(i); mappa.vai(i); const c = document.getElementById("p" + i); if (c) lampeggia(c); return; }
    if (ospite() && !alCentro()) { if (mobile()) { impostaVista("mappa"); allinea(); } else if (muroMappa) lampeggia(muroMappa); return; }   // mappa chiusa: si mostra il muro
    if (mobile()) { impostaVista("mappa"); allinea(); } mappa.vai(i); const el = document.getElementById("p" + i); if (el && !mobile()) lampeggia(el); if (mobile()) percorso.avanza({ p: i });   // sul computer la mappa è già lì: non è un passo
  }

  // Restart: torna alla schermata del titolo come appena aperto il sito. L'accesso all'account resta.
  let tCerca;
  function restart() {
    clearInterval(gt.timer); clearTimeout(tCerca); annullaPosizione();
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    Object.assign(stato, INIZIO);
    gt.usciti.clear(); gt.ovunque = false; gt.ora = true; inv.rilancio = false;
    $("#q").value = "";
    mappa.posizione(null); mappa.chiudi();
    impostaVista(INIZIO.vista);
    aggiorna();
    $("#domanda").textContent = momento().domanda; $("#risposta").textContent = momento().no;
    scrollTo({ top: 0, behavior: ridotto() ? "auto" : "smooth" });
    (DIRETTA ? $("#apri-filtri") : $("#m-start")).focus({ preventScroll: true });
    toast("Si riparte da capo.");
    percorso.avanza();   // così "Indietro" annulla anche un restart fatto per sbaglio
    invitato = false; setTimeout(() => invitaPartenza(true), 700);
  }

  // ---------- Gettone: un posto solo, pescato tra quelli che puoi raggiungere davvero ----------
  const gt = { usciti: new Set(), ovunque: false, ora: true, timer: null, x: null, daOspite: 0 };
  // Quanti gettoni restano in questa visita: senza limite per chi è entrato (e dove il limite non c'è)
  const gettoniRimasti = () => (ospite() && GETTONI !== null ? Math.max(0, GETTONI - gt.daOspite) : Infinity);

  // Chi è in gioco: prima i tipi adatti all'ora, poi i più vicini
  function inGioco() {
    const mom = momento();
    let pool = ultimi, ora = false, nessuno = false;
    if (gt.ora && !stato.voglia) {
      const adatti = pool.filter((x) => mom.tipi.includes(x.t));
      if (adatti.length) { pool = adatti; ora = true; } else nessuno = pool.length > 0;   // nessun posto adatto a quest'ora: si pesca tra tutti, e lo si dice
    }
    let dove = $("#titolo-ris").textContent;
    if (stato.pos && stato.vicino) {          // "ultimi" è già in ordine di distanza
      const passo = [12, 25, 45].find((t) => pool.filter((x) => minuti(x.km) <= t).length >= 4);
      if (passo) { pool = pool.filter((x) => minuti(x.km) <= passo); dove = `entro ${passo} minuti a piedi`; }
      else { pool = pool.slice(0, 6); dove = "i più vicini a te"; }
    }
    return { pool, dove, ora, mom, nessuno };
  }
  // Non ripete un posto finché non sono usciti tutti; chi ha un commento esce più spesso, chi hai già visitato meno
  function pesca(pool) {
    let cand = pool.filter((x) => !gt.usciti.has(x.i)), nuovoGiro = false;
    if (!cand.length) {
      pool.forEach((x) => gt.usciti.delete(x.i));
      cand = pool.filter((x) => x.i !== stato.pescato);
      if (!cand.length) cand = pool;
      nuovoGiro = pool.length > 1;
    }
    const peso = (x) => (x.nt ? 3 : x.dr ? 2 : 1) * (SNS.visitati.has(x.id) ? 0.3 : 1);
    let r = Math.random() * cand.reduce((s, x) => s + peso(x), 0);
    const x = cand.find((y) => (r -= peso(y)) <= 0) || cand[cand.length - 1];
    gt.usciti.add(x.i);
    return { x, nuovoGiro };
  }
  function gettone() {
    const d = $("#dlg-gettone");
    if (!d.open) d.showModal();
    clearInterval(gt.timer);
    if (!gettoniRimasti()) return gettoniFiniti();
    const g = inGioco();
    if (!g.pool.length) {
      $("#get-corpo").innerHTML = `<p class="get-dom">Nessun posto in gioco.</p><p>Con questi filtri non c’è niente da pescare: cambia zona o tipo di posto, oppure ricomincia.</p>
        <div class="get-acts"><button class="btn" type="button" data-restart>${svg("restart")}RESTART</button></div>`;
      return;
    }
    if (!stato.vicino && !stato.livello && !gt.ovunque && g.pool.length > 12) return chiediDove();
    estrai(g);
  }
  // L'ospite ha finito i gettoni della visita: il gettone chiede di entrare. L'ultimo posto uscito resta a portata di mano.
  function gettoniFiniti() {
    const x = gt.x;
    $("#get-corpo").innerHTML = `<span class="eti">${GETTONI ? "GETTONI DA OSPITE FINITI" : "GETTONE CON L’ACCOUNT"}</span>
      <p class="get-dom">${GETTONI ? `Hai usato ${GETTONI === 1 ? "il gettone" : "i " + GETTONI + " gettoni"} da ospite di questa visita.` : "Il gettone è per chi ha un account."}</p>
      <p>Per pescare ${GETTONI ? "ancora " : ""}entra con la tua email: è gratis e non serve una password. Con l’account il gettone non ha limite, e si aprono l’elenco completo e la mappa.</p>
      <div class="get-acts in-colonna"><button class="btn" type="button" data-get="accedi">ACCEDI O REGISTRATI</button></div>
      ${x ? `<p class="get-info">L’ultimo posto uscito: <b>${esc(x.n)}</b>${luogo(x) ? ", " + esc(luogo(x)) : ""}. <a href="${linkVai(x)}" ${EXT}>Portami lì</a></p>` : ""}`;
    $("#get-corpo [data-get=accedi]").focus();
  }
  function chiediDove(errore) {
    const m = MONDI.find((m) => m.id === stato.mondo);
    const haLivelli = (LIVELLI[stato.mondo] || []).length > 0;
    const restano = gettoniRimasti();
    $("#get-corpo").innerHTML = `<p class="get-cosa">Il gettone sceglie al posto tuo: pesca <b>un posto a caso</b> dalla lista. ${restano === Infinity ? "È gratis, puoi rimetterlo quante volte vuoi." : `È gratis: da ospite ${restano === 1 ? "te ne resta 1" : "te ne restano " + restano} in questa visita.`}</p>
      <p class="get-dom">Dove te lo pesco?</p>
      ${errore ? `<p class="errore" role="alert"><b>Non riesco a usare la posizione.</b> ${esc({ bloccata: `È bloccata per questo sito, oppure è spenta sul ${apparecchio()}.`, errore: `Il ${apparecchio()} non riesce a dirmi dove sei in questo momento.` }[errore] || POS_ERR[errore] || errore)}${errore === "assente" ? "" : ` <button class="link" type="button" data-get="guida" data-fase="${esc(errore)}">Come si attiva?</button>`} Intanto puoi scegliere tu dove pescare.</p>` : ""}
      <div class="get-scelte">
        <button type="button" class="px primo" data-get="vicino"><b>▶ Vicino a me</b><small>Ti chiedo la posizione: pesco solo tra i posti a pochi minuti a piedi</small></button>
        ${haLivelli ? `<button type="button" class="px" data-get="livello"><b>${stato.mondo === "roma" ? "Scelgo il quartiere" : "Scelgo la località"}</b><small>Poi rimetti il gettone: pesco solo lì</small></button>` : ""}
        <button type="button" class="px" data-get="ovunque"><b>Ovunque ${m.id === "fuori" ? "fuori porta" : m.id === "napoli" ? "a Napoli e dintorni" : "a " + esc(m.nome)}</b><small>Può uscire un posto lontano da te</small></button>
      </div>
      <small>La posizione la uso solo se scegli «Vicino a me», e resta sul tuo ${apparecchio()}.</small>`;
  }
  // Prima che il telefono chieda il permesso: a che cosa serve la posizione, che cosa sta per succedere, dove finisce.
  // Compare solo quando il browser sta davvero per chiederla: se è già consentita (o già rifiutata) non serve.
  function avvisoPosizione() {
    const cosa = apparecchio();
    $("#get-corpo").innerHTML = `<p class="get-dom">Posso usare la tua posizione?</p>
      <ul class="avviso">
        <li><b>A che cosa serve.</b> Solo a pescare tra i posti a pochi minuti a piedi da te.</li>
        <li><b>Che cosa succede adesso.</b> Il ${cosa} ti chiede il permesso: scegli «Consenti».</li>
        <li><b>Dove finisce.</b> Resta sul tuo ${cosa}: al sito non arriva e non viene salvata.${CON_CHECKIN ? " La inviamo solo se un giorno premi «Check-in», per verificare che sei lì." : ""}</li>
      </ul>
      <div class="get-acts in-colonna">
        <button class="btn" type="button" data-get="vicino-ok">▶ Sì, usa la posizione</button>
        <button class="btn alt" type="button" data-get="dove">No, scelgo io dove</button>
      </div>
      <small>Se dici di no non cambia nulla: il gettone pesca nella zona che scegli tu. <a href="privacy.html" target="_blank" rel="noopener">Privacy</a></small>`;
    $("#get-corpo [data-get=vicino-ok]").focus();
  }
  function estrai(g) {
    const { x, nuovoGiro } = pesca(g.pool);
    gt.x = x; stato.pescato = x.i;
    const n = g.pool.length;
    const contato = ospite() && GETTONI !== null;
    if (contato) gt.daOspite++;
    const restano = gettoniRimasti(), finiti = restano === 0;
    $("#hint-gettone").hidden = true;   // l'ha usato: il suggerimento sopra la lista non serve più
    conta("gettone");
    $("#get-corpo").innerHTML = `<span class="eti">GETTONE INSERITO · ${n === 1 ? "1 POSTO IN GIOCO" : "UNO A CASO TRA " + n + " POSTI"}</span>
      <div class="rullo gira" id="rullo" aria-hidden="true">…</div>
      <div class="get-esito" id="get-esito" aria-live="polite"></div>`;
    const rullo = $("#rullo");
    const fine = () => {
      rullo.classList.remove("gira"); rullo.removeAttribute("aria-hidden"); rullo.textContent = x.n;
      const filtro = stato.voglia ? ` · solo ${nomiVoglie((t) => `«${esc(t)}»`)}` : g.ora ? ` · adatti all’ora (${esc(g.mom.nome)})` : g.nessuno ? ` · di ogni tipo, perché qui non ne ho di adatti all’ora (${esc(g.mom.nome)})` : !gt.ora ? " · di ogni tipo" : "";
      const cambia = stato.voglia || finiti ? "" : g.ora ? `<button class="link" type="button" data-get="ora">Pesca tra tutti i tipi</button>`
        : !gt.ora ? `<button class="link" type="button" data-get="ora">Pesca solo quelli adatti all’ora</button>` : "";
      $("#get-esito").innerHTML = `<span class="sr">È uscito ${esc(x.n)}.</span>
        <div class="meta"><span class="tipo">${svg(PW[x.t][1])}${esc(PW[x.t][0])}</span><span class="quart">${esc(luogo(x))}</span>${stato.pos ? `<span class="quanto">${distTesto(x)}</span>` : ""}</div>
        ${nota(x)}
        ${via(x) ? `<div class="addr">${esc(via(x))}</div>` : ""}
        <div class="get-acts"><a class="btn" href="${linkVai(x)}" ${EXT}>▶ Portami lì</a>${finiti ? `<button class="btn alt" type="button" data-get="accedi">Altri gettoni: accedi</button>` : `<button class="btn alt" type="button" data-get="ancora" ${n < 2 ? "disabled" : ""}>Altro gettone</button>`}</div>
        ${contato ? `<p class="get-ospite">${finiti ? (GETTONI === 1 ? "Era il tuo gettone da ospite per questa visita." : `Era l’ultimo dei ${GETTONI} gettoni da ospite di questa visita.`) : `Da ospite ${restano === 1 ? "ti resta <b>1 gettone</b>" : `ti restano <b>${restano} gettoni</b>`} in questa visita.`} Con l’account non hanno limite.</p>` : ""}
        ${INVITI ? `<div class="get-acts"><button class="btn alt" type="button" data-get="invita">Proponilo: ${esc(inv.rilancio ? "Meglio qui?" : g.mom.qui)}</button></div>` : ""}
        <div class="get-link">${ospite() ? `<button class="link" type="button" data-get="accedi">${testoSblocca()}</button>` : `<button class="link" type="button" data-get="mappa">Vedi sulla mappa</button><button class="link" type="button" data-get="scheda">Apri la scheda</button>`}${SNS.pulsanteComitiva ? SNS.pulsanteComitiva(x, "link") : ""}</div>
        ${DONA ? `<p class="moneta-riga">${moneta()}<small>Donazione facoltativa a Matteo, che cura il sito.</small></p>` : ""}
        <p class="get-info">${nuovoGiro ? "Li hai visti tutti: il giro ricomincia. " : ""}${n < 2 ? (g.ora ? `Qui è l’unico posto adatto all’ora (${esc(g.mom.nome)}).` : "È l’unico posto in gioco: cambia zona o tipo di posto per pescarne altri.") : `Pescato tra ${n} posti · ${esc(g.dove)}${filtro}.`} ${cambia}</p>
        <small>Gli orari non li conosciamo: prima di partire controlla su Maps che sia aperto.</small>`;
      rispondi(x);
      segnaInCorso();
      // Mappa al centro: la mappa, dietro la finestra, va sul posto pescato con la sua scheda aperta. Chiusa la
      // finestra, è lì. Sul telefono solo se stai guardando la mappa: se hai scelto la lista, resti sulla lista.
      if (alCentro() && (!mobile() || stato.vista === "mappa") && (!ospite() || sullaMappa(x.i))) mappa.vai(x.i);   // da ospite solo se è tra i posti che vede
    };
    if (ridotto() || n < 2) return fine();
    let k = 0;
    gt.timer = setInterval(() => {
      rullo.textContent = g.pool[Math.floor(Math.random() * n)].n;
      if (++k >= 8) { clearInterval(gt.timer); fine(); }
    }, 55);
  }
  async function azioneGettone(cosa, b) {
    const d = $("#dlg-gettone");
    if (cosa === "guida") return finestraPosizione(b.dataset.fase);
    if (cosa === "ancora") return gettone();
    if (cosa === "invita") return proponi(gt.x);
    if (cosa === "ovunque") { gt.ovunque = true; return gettone(); }
    if (cosa === "ora") { gt.ora = !gt.ora; return gettone(); }
    if (cosa === "livello" && zonaNeiFiltri()) { d.close(); return apriFiltri(true); }
    if (cosa === "livello") { d.close(); versoLivelli(); return toast(stato.mondo === "roma" ? "Tocca un quartiere, poi rimetti il gettone." : "Scegli una località, poi rimetti il gettone."); }
    if (cosa === "accedi") { d.close(); return accedi(); }
    if (cosa === "mappa") { d.close(); mostraSuMappa(gt.x.i); if (!mobile()) scorri($(".bar")); return; }
    if (cosa === "scheda") { d.close(); return mostraScheda(gt.x.i); }
    if (cosa === "dove") return chiediDove();
    if (cosa === "vicino" || cosa === "vicino-ok") {
      // Il primo tocco su "Vicino a me": se il browser sta per chiedere il permesso, prima l'avviso
      if (cosa === "vicino" && navigator.geolocation && !stato.pos) {
        const permesso = await permessoPosizione();
        if (!d.open) return;
        if (permesso === "prompt") return avvisoPosizione();
      }
      $("#get-corpo").innerHTML = `<p class="get-dom">Ti cerco…</p><p>Se il ${apparecchio()} ti chiede il permesso, scegli <b>Consenti</b>.</p>
        <small>La posizione resta sul tuo ${apparecchio()}: serve solo a calcolare quanto dista ogni posto.</small>`;
      const err = await trovami();
      if (!d.open || err === "annullata") return;
      if (err) chiediDove(err); else gettone();
    }
  }

  // ---------- Inviti: "Stasera qui?" ----------
  // Proponi un posto a qualcuno: parte un messaggio con un link; chi lo apre vede quel posto e risponde "Ci sto!"
  // oppure ne propone un altro. Tutto passa dall'app di messaggi di chi scrive: il sito non riceve né salva
  // messaggi, destinatari o risposte. Nel link ci sono solo il numero del posto e il momento della giornata.
  const QUANDO = [...MOMENTI, NOTTE];
  const quandoDi = (k) => QUANDO.find((m) => m.k === k);
  const inv = { x: null, k: "", contro: false, testo: "", fase: "", da: null, rilancio: false };   // posto e momento scelti; l'invito ricevuto (da); se stai rilanciando con un altro posto
  function linkInvito(x, k, contro) {
    const u = new URL(location.href);
    u.search = ""; u.hash = "";
    u.searchParams.set("posto", x.id); u.searchParams.set("m", k);
    if (contro) u.searchParams.set("r", "1");
    u.searchParams.set("da", "amici");
    return u.href;
  }
  const doveSta = (x) => (luogo(x) ? ", " + luogo(x) : "");
  // Il messaggio pronto e i modi per mandarlo: la condivisione del telefono (se c'è), WhatsApp, copia e incolla
  function invio(testo) {
    inv.testo = testo;
    return `<p class="messaggio" id="inv-testo">${esc(testo)}</p>
      <div class="get-acts">
        ${navigator.share ? `<button class="btn" type="button" data-inv="condividi" autofocus>▶ Invia</button>` : ""}
        <a class="btn${navigator.share ? " alt" : ""}" href="https://wa.me/?text=${encodeURIComponent(testo)}" ${EXT} data-inv="whatsapp"${navigator.share ? "" : " autofocus"}>WhatsApp</a>
        <button class="btn alt" type="button" data-inv="copia">Copia il messaggio</button>
      </div>
      <p class="errore" id="inv-avviso" role="status" hidden></p>`;
  }
  // Chi propone
  function proponi(x) {
    if (!INVITI || !x) return;
    Object.assign(inv, { x, contro: inv.rilancio, k: inv.rilancio && inv.da ? inv.da.k : momento().k });
    conta("invito_apri");
    schermoManda();
    const d = $("#dlg-invito"); if (!d.open) d.showModal();
  }
  function schermoManda() {
    const { x, k, contro } = inv;
    inv.fase = "manda";
    $("#inv-t").textContent = "PROPONILO";
    $("#inv-corpo").innerHTML = `<span class="eti">${contro ? "LA TUA CONTROPROPOSTA" : "MANDALO A CHI VUOI"}</span>
      <div class="rullo">${esc(x.n)}</div>
      ${contro ? "" : `<div class="quando" role="group" aria-label="Per quando?">${QUANDO.map((m) => `<button type="button" data-inv="quando" data-k="${m.k}" aria-pressed="${m.k === k}">${m.breve}</button>`).join("")}</div>`}
      ${invio(`${contro ? "Meglio qui?" : quandoDi(k).qui} ${x.n}${doveSta(x)}. Ci stai?\n${linkInvito(x, k, contro)}`)}
      ${riquadroDona()}
      <p class="get-info">Chi lo riceve apre il sito su questo posto e ti risponde «Ci sto!», oppure te ne propone un altro. Il sito non salva il messaggio né a chi lo mandi.</p>`;
  }
  // La stessa finestra per mandare un altro messaggio (per esempio il link di una comitiva)
  function condividi({ titolo, eti, nome, testo, nota, evento }) {
    Object.assign(inv, { fase: "altro", evento: evento || "" });
    $("#inv-t").textContent = titolo;
    $("#inv-corpo").innerHTML = `<span class="eti">${esc(eti)}</span>${nome ? `<div class="rullo">${esc(nome)}</div>` : ""}${invio(testo)}${nota ? `<p class="get-info">${esc(nota)}</p>` : ""}`;
    const d = $("#dlg-invito"); if (!d.open) d.showModal();
  }
  // Chi riceve
  function schermoInvito() {
    const { x, k, contro } = inv.da;
    $("#inv-t").textContent = (contro ? "Meglio qui?" : quandoDi(k).qui).toUpperCase();
    $("#inv-corpo").innerHTML = `<span class="eti">${contro ? "TI RISPONDONO CON UN ALTRO POSTO" : "TI HANNO PROPOSTO UN POSTO"}</span>
      <div class="rullo">${esc(x.n)}</div>
      <div class="meta"><span class="tipo">${svg(PW[x.t][1])}${esc(PW[x.t][0])}</span><span class="quart">${esc(luogo(x))}</span></div>
      ${nota(x)}
      ${via(x) ? `<div class="addr">${esc(via(x))}</div>` : ""}
      <div class="get-acts"><button class="btn" type="button" data-inv="si" autofocus>Ci sto!</button><button class="btn alt" type="button" data-inv="no">${esc(quandoDi(k).no)}</button></div>
      <div class="get-link">${ospite() ? `${DIRETTA ? `<button class="link" type="button" data-inv="mappa">Vedi sulla mappa</button>` : ""}<button class="link" type="button" data-inv="accedi">${testoSblocca()}</button>` : `<button class="link" type="button" data-inv="mappa">Vedi sulla mappa</button><button class="link" type="button" data-inv="scheda">Apri la scheda</button>`}</div>
      <p class="get-info">Il sito non sa chi ti ha scritto né che cosa rispondi: la risposta parte dal tuo telefono.</p>`;
  }
  function schermoNo() {
    const { x, k } = inv.da, zona = luogo(x);
    $("#inv-t").textContent = "ANZI SÌ?";
    $("#inv-corpo").innerHTML = `<p class="get-dom">${esc(quandoDi(k).no)}</p>
      <div class="get-scelte">
        <button type="button" class="px primo" data-inv="altro"><b>▶ Anzi sì: ne propongo un altro</b><small>Pesco un posto ${zona ? (x.m === "roma" && x.l !== "Periferia" ? "in zona " : "a ") + esc(zona) : "lì vicino"} e glielo mando</small></button>
        <button type="button" class="px" data-inv="passo"><b>No, stavolta passo</b><small>Rispondo che facciamo un’altra volta</small></button>
      </div>
      <p class="get-info"><button class="link" type="button" data-inv="invito">◀ Torna all’invito</button></p>`;
  }
  function schermoRisposta(si) {
    const { x, k } = inv.da;
    inv.fase = "risposta";
    $("#inv-t").textContent = si ? "CI STO!" : "UN’ALTRA VOLTA";
    $("#inv-corpo").innerHTML = `<span class="eti">LA TUA RISPOSTA</span>
      ${invio(si ? `Ci sto! ${x.n}${doveSta(x)}: ci vediamo lì.` : `${quandoDi(k).no} Facciamo un’altra volta?`)}
      ${si ? `<div class="get-acts"><a class="btn alt" href="${linkVai(x)}" ${EXT}>▶ Portami lì</a></div>` : ""}
      <p class="get-info"><button class="link" type="button" data-inv="invito">◀ Torna all’invito</button></p>`;
  }
  // Porta il sito nella zona di quel posto (serve per mappa, scheda e controproposta)
  function portaA(x) {
    Object.assign(stato, { mondo: x.m, livello: x.l === "Periferia" ? "" : (x.l || ""), vicino: false, voglia: "", q: "" });
    $("#q").value = "";
    aggiorna();
  }
  async function copia(testo) {
    try { await navigator.clipboard.writeText(testo); return true; } catch (e) { /* si prova alla vecchia maniera */ }
    try {
      const a = document.createElement("textarea");
      a.value = testo; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0";
      $("#dlg-invito").appendChild(a); a.select();
      const fatto = document.execCommand("copy");
      a.remove();
      return fatto;
    } catch (e) { return false; }
  }
  async function azioneInvito(cosa, b) {
    const d = $("#dlg-invito"), avviso = (t) => { const a = $("#inv-avviso"); if (a) { a.textContent = t; a.hidden = !t; } };
    const manda = () => { const ev = inv.fase === "risposta" ? "invito_risposta" : inv.fase === "altro" ? inv.evento : "invito_manda"; if (ev) conta(ev); };
    if (cosa === "quando") { inv.k = b.dataset.k; return schermoManda(); }
    if (cosa === "whatsapp") return manda();   // è un link: si apre da solo
    if (cosa === "condividi") {
      manda();
      try { await navigator.share({ text: inv.testo }); } catch (e) { if (!e || e.name !== "AbortError") avviso("Qui la condivisione non parte: usa WhatsApp o copia il messaggio."); }
      return;
    }
    if (cosa === "copia") {
      manda();
      if (!(await copia(inv.testo))) return avviso("Non riesco a copiarlo: tieni premuto sul messaggio qui sopra e copialo a mano.");
      const prima = b.textContent; b.textContent = "Copiato ✓"; setTimeout(() => { if (b.isConnected) b.textContent = prima; }, 2000);
      return;
    }
    if (!inv.da) return;
    const x = inv.da.x;
    if (cosa === "invito") return schermoInvito();
    if (cosa === "si") { conta("invito_si"); return schermoRisposta(true); }
    if (cosa === "no") return schermoNo();
    if (cosa === "passo") { conta("invito_no"); return schermoRisposta(false); }
    if (cosa === "accedi") { d.close(); portaA(x); return accedi(); }
    if (cosa === "mappa") { d.close(); portaA(x); mostraSuMappa(x.i); if (!mobile()) scorri($(".bar")); return; }
    if (cosa === "scheda") { d.close(); portaA(x); return mostraScheda(x.i); }
    if (cosa === "altro") {   // controproposta: un gettone nella stessa zona, senza ripescare il posto proposto
      conta("invito_altro");
      d.close(); portaA(x);
      gt.usciti.add(x.i); inv.rilancio = true;
      versoPosti();
      return gettone();
    }
  }
  // Un invito in arrivo: ?posto=<numero del posto>&m=<momento>[&r=1 se è una controproposta]
  const arrivato = (() => {
    if (!INVITI) return null;
    let p;
    try { p = new URLSearchParams(location.search); } catch (e) { return null; }
    const id = p.get("posto");
    return id ? { x: perId.get(id) || null, k: (quandoDi(p.get("m")) || momento()).k, contro: p.get("r") === "1", visto: false } : null;
  })();
  // Un link a una comitiva: ?comitiva=<chiave>. Se ne occupa js/comitiva.js, che può arrivare un attimo dopo.
  let comitivaInArrivo = null;
  if (COMITIVE) { try { comitivaInArrivo = new URLSearchParams(location.search).get("comitiva"); } catch (e) { /* indirizzo non leggibile */ } }
  // Dalle pagine per zona (roma/trastevere.html): ?quartiere=Trastevere apre il gioco già su quel quartiere
  let quartiereInArrivo = null;
  try { quartiereInArrivo = new URLSearchParams(location.search).get("quartiere"); } catch (e) { /* indirizzo non leggibile */ }
  // Che cosa mostrare per primo: l'invito, se sei arrivato da un invito; altrimenti la domanda sulla posizione
  function accogli() {
    if ($("#dlg-termini").open) return;            // prima i termini: poi si riparte da qui
    if (comitivaInArrivo) {
      const k = comitivaInArrivo; comitivaInArrivo = null;
      try { const u = new URL(location.href); u.searchParams.delete("comitiva"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch (e) { /* non indispensabile */ }
      if (SNS.arrivoComitiva) SNS.arrivoComitiva(k); else SNS.comitivaInAttesa = k;
      return;
    }
    if (quartiereInArrivo) {
      const x = DATA.find((y) => y.q === quartiereInArrivo && y.l === quartiereInArrivo); quartiereInArrivo = null;
      try { const u = new URL(location.href); u.searchParams.delete("quartiere"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch (e) { /* non indispensabile */ }
      if (x) { stato.mondo = x.m; aggiorna(); return scegliLivello(x.l); }
    }
    if (!arrivato || arrivato.visto) return;   // niente finestre: la scena d'apertura e i due tasti fanno da sé
    arrivato.visto = true;
    // L'indirizzo torna pulito: ricaricando la pagina o tornando indietro l'invito non si riapre da solo
    try { const u = new URL(location.href); ["posto", "m", "r"].forEach((k) => u.searchParams.delete(k)); history.replaceState(history.state, "", u.pathname + u.search + u.hash); } catch (e) { /* non indispensabile */ }
    if (!arrivato.x) return toast("Questo invito non vale più: quel posto non è nella lista.");
    inv.da = arrivato;
    conta("invito_arriva");
    schermoInvito();
    $("#dlg-invito").showModal();
  }

  // ---------- Interfaccia per js/conto.js ----------
  const SNS = window.SNS = {
    DATA, perId, PW, esc, svg, luogo, toast, memoria, rpc, conta, nota, condividi, proponi,
    conto: CONTO,
    zona: () => ({ mondo: stato.mondo, livello: stato.livello }),
    pulsanteComitiva: null, comitivaAggiungi: null, arrivoComitiva: null, comitivaInAttesa: null,
    visitati: new Set(),
    extraScheda: null,
    posizioneNota: null,   // la mette conto.js
    accedi: null,   // la mette conto.js: apre la finestra dell'accesso
    // conto.js dice se chi guarda è entrato (accesso fatto e registrazione finita): da lì dipende il muro.
    // «vero» = è entrato davvero, con il suo profilo (non: account spenti o profilo che non si legge)
    accesso(si, vero) {
      dentro = OSPITI === null || !!si;
      segnaCentro();
      if (vero && muroVisto && !muroEntrato) { muroEntrato = true; conta("muro_entrato"); }
    },
    // conto.js avvisa quando si apre la finestra per entrare, da qualunque tasto ACCEDI: conta se prima si era visto il muro
    accessoAperto() { if (muroVisto && !muroAccedi && ospite()) { muroAccedi = true; if (VISITA_NUOVA) conta("muro_accedi"); } },
    ridisegna() {
      const m = stato.mostrati; disegnaLista(); if (m > PAGINA) { stato.mostrati = m; disegnaLista(); } disegnaOverworld();
      if (applicaMuro()) { mappa.aggiorna(perMappa(), true); if ((alCentro() || !ospite()) && (!mobile() || stato.vista === "mappa")) mappa.mostra(); } else mappa.ridisegna();
    },
    start: () => start(),
    mostraScheda: (id) => { const x = perId.get(id); if (x) mostraScheda(x.i); },
  };

  // ---------- Percorso: "Indietro" fa un passo indietro nel sito, e ricaricando si ritrova il punto ----------
  // Ogni passo (posti vicini, zona scelta, mappa, scheda aperta, finestra aperta, restart) è una voce nella
  // cronologia della scheda del browser. Dentro c'è solo dove sei nel sito (zona, filtri, altezza della pagina):
  // mai le coordinate. Il tasto Indietro del telefono e il pulsante ◀ della barra tornano al passo prima;
  // se la pagina viene ricaricata (capita tornando da Maps) si riparte da lì e non dall'inizio.
  const percorso = (() => {
    const ok = !!(window.history && history.pushState);
    let n = 0, muto = false, soloChiusura = false, tSegna, giro = 0;
    const BASE = { sns: 1, n: 0, mondo: INIZIO.mondo, livello: "", vicino: false, voglia: "", q: "", vista: INIZIO.vista, mostrati: PAGINA, y: 0 };
    const foto = (extra) => ({ sns: 1, n, mondo: stato.mondo, livello: stato.livello, vicino: stato.vicino, voglia: stato.voglia, q: $("#q").value,
      vista: stato.vista, centro: alCentro(), mostrati: stato.mostrati, y: Math.round(scrollY), ...extra });
    const bottone = () => { $("#indietro").hidden = !(n > 0); };
    const scrivi = (come, s) => { try { history[come](s, ""); } catch (e) { /* cronologia non disponibile: il sito funziona lo stesso */ } bottone(); };
    const finestraDi = (s) => (s && s.dlg ? document.getElementById(s.dlg) : null);
    const corrente = () => { try { return history.state; } catch (e) { return null; } };
    // Aggiorna la voce corrente (filtri, altezza a cui sei arrivato) senza aggiungerne una
    function segna() {
      if (!ok || muto) return;
      const s = corrente(), d = finestraDi(s);
      scrivi("replaceState", foto(d && d.open ? { dlg: s.dlg } : s && s.scheda && conPasso ? { scheda: true } : {}));
    }
    // Solo l'altezza della pagina, nella voce corrente. Serve PRIMA che un tocco cambi qualcosa: quando arriva
    // "avanza" lo stato è già quello nuovo, e la voce vecchia deve restare com'era.
    function segnaAltezza(e) {
      if (e && e.type !== "scroll" && e.type !== "pagehide") giro++;   // hai toccato qualcosa: basta riposizionare la pagina
      if (!ok || muto) return;
      const s = corrente();
      if (s && s.sns) scrivi("replaceState", { ...s, y: Math.round(scrollY), mostrati: stato.mostrati });
    }
    // Un passo nuovo
    function avanza(extra = {}) {
      if (!ok || muto) return;
      const d = finestraDi(corrente());
      if (d && !d.open) return scrivi("replaceState", foto(extra));   // la finestra di prima è già chiusa: il passo nuovo prende il suo posto
      n++; scrivi("pushState", foto(extra));
    }
    // Sito che si apre sulla mappa: la scheda aperta è un passo. Senza, il tasto Indietro del telefono con una scheda aperta
    // uscirebbe dal sito, perché prima della mappa non c'è più nessuna schermata. Passando da una scheda all'altra il passo è
    // uno solo; se la scheda si apre dietro una finestra (gettone), il passo nasce quando la finestra si chiude.
    let conPasso = false;
    function scheda(si) {
      if (!DIRETTA || !ok) return;
      if (si) { if (!conPasso && !muto && !document.querySelector("dialog[open]")) { conPasso = true; avanza({ scheda: true }); } return; }
      setTimeout(() => {   // un attimo dopo: se intanto se n'è aperta un'altra, il passo resta
        if (mappa.aperta() || !conPasso) return;
        conPasso = false;
        const s = corrente(); if (s && s.scheda) { soloChiusura = true; history.back(); }
      }, 0);
    }
    // Riporta il sito a come era in quel passo
    async function applica(s, soloFinestra) {
      const diverso = stato.mondo !== s.mondo || stato.livello !== s.livello || stato.vicino !== s.vicino || stato.voglia !== s.voglia || $("#q").value !== (s.q || "");
      if (diverso) {
        if (s.vicino && !stato.pos) {   // i posti vicini dopo una ricarica: la posizione va richiesta di nuovo, non è scritta da nessuna parte
          toast("Ti cerco…");
          const err = await trovami();
          $("#toast").hidden = true;
          if (err && err !== "annullata") finestraPosizione(err);
        }
        Object.assign(stato, { mondo: s.mondo, livello: s.livello, vicino: !!s.vicino && !!stato.pos, voglia: s.voglia, q: norm((s.q || "").trim()) });
        $("#q").value = s.q || "";
        aggiorna();
      }
      if (s.mostrati > stato.mostrati) { stato.mostrati = s.mostrati; disegnaLista(); }
      // Un passo segnato quando la mappa al centro era spenta (da ospite, o prima del 18 dicembre): si riparte dalla mappa
      const vista = alCentro() && !s.centro ? "mappa" : s.vista;
      const stessaVista = stato.vista === vista;
      if (!stessaVista) impostaVista(vista);
      if (soloFinestra && !diverso && stessaVista) return;   // si è solo chiusa una finestra: la pagina non si muove
      // L'altezza di prima. Appena ricaricata la pagina i caratteri non sono ancora arrivati e tutto è un po'
      // più corto: per un paio di secondi, ogni volta che la pagina cambia altezza, si riprova. Se intanto
      // tocchi qualcosa, si smette.
      const io = ++giro, vai = () => { if (io === giro) scrollTo(0, s.y || 0); };
      requestAnimationFrame(vai);
      if (window.ResizeObserver) {
        const oss = new ResizeObserver(() => (io === giro ? vai() : oss.disconnect()));
        oss.observe(document.body);
        setTimeout(() => oss.disconnect(), 2500);
      } else if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => requestAnimationFrame(vai));
    }
    async function torna(s) {
      s = s && s.sns ? s : BASE;   // la prima voce può non avere stato: è la pagina iniziale
      n = s.n || 0;
      bottone();
      if (DIRETTA && !s.scheda && !s.dlg && mappa.aperta() && !soloChiusura) { conPasso = false; mappa.chiudi(); }
      if (soloChiusura) { soloChiusura = false; return; }   // era solo una finestra che si chiudeva: la pagina è già a posto
      muto = true;
      let chiuse = 0;
      document.querySelectorAll("dialog[open]").forEach((d) => { if (d.id !== "dlg-termini" && d.id !== s.dlg) { d.close(); chiuse++; } });
      const d = finestraDi(s);
      if (d && !d.open) { muto = false; history.back(); return; }   // una finestra che non c'è più: si salta
      await applica(s, chiuse > 0);
      muto = false;
    }
    function avvio() {
      if (!ok) return false;
      try { history.scrollRestoration = "manual"; } catch (e) { /* non indispensabile */ }
      addEventListener("popstate", (e) => torna(e.state));
      addEventListener("scroll", () => { clearTimeout(tSegna); tSegna = setTimeout(segnaAltezza, 300); }, { passive: true });
      addEventListener("pointerdown", segnaAltezza, true);   // prima di ogni tocco
      addEventListener("wheel", () => { giro++; }, { passive: true });
      addEventListener("keydown", (e) => { giro++; if (e.key === "Enter" || e.key === " ") segnaAltezza(); }, true);
      addEventListener("pagehide", segnaAltezza);
      $("#indietro").addEventListener("click", () => history.back());
      // Ogni finestra aperta è un passo: Indietro la chiude. I termini no: vanno accettati, non saltati.
      document.querySelectorAll("dialog").forEach((d) => {
        if (d.id === "dlg-termini") return;
        const apri = d.showModal.bind(d);
        d.showModal = () => { apri(); avanza({ dlg: d.id }); };
        d.addEventListener("close", () => { const s = corrente(); if (ok && !muto && s && s.dlg === d.id) {
          if (DIRETTA && !conPasso && mappa.aperta()) { conPasso = true; return scrivi("replaceState", foto({ scheda: true })); }
          soloChiusura = true; history.back(); } });
      });
      const s = corrente();
      const daRiprendere = s && s.sns && (s.n > 0 || s.livello || s.vicino || s.mondo !== INIZIO.mondo || s.voglia || s.q || s.y > 0);
      if (!daRiprendere) { scrivi("replaceState", foto()); return false; }
      n = s.n || 0; muto = true;
      applica(s).then(() => { muto = false; if (s.dlg) scrivi("replaceState", foto()); bottone(); });
      return true;
    }
    return { avanza, segna, scheda, avvio };
  })();

  // ---------- Il sito che si apre sulla mappa: testata compatta, menu, «Altre città» ----------
  // Si monta qui e non in index.html, così a interruttore spento la pagina resta com'è. I pulsanti sono quelli di sempre, spostati.
  if (DIRETTA) {
    const crea = (html) => { const t = document.createElement("template"); t.innerHTML = html; return t.content.firstElementChild; };
    document.body.classList.add("diretta");
    $("#motto").innerHTML = "<b>Mangiare senza velleità.</b><span> Trattorie, forni, enoteche e pizzerie, a Roma e in giro per l’Italia.</span>";   // sul telefono in testata resta la prima frase (la mappa ha bisogno di spazio), il resto è in «Visitali tutti»
    const azioni = crea(`<div class="marchio-azioni"></div>`), tre = crea(`<button class="btn alt apri-menu" type="button" id="apri-menu" aria-haspopup="dialog" aria-label="Menu: regole, classifica, player" title="Menu"><i aria-hidden="true"></i></button>`);
    azioni.append($("#apri-player"), tre); $(".marchio").append(azioni);
    const chi = $("#nick").parentElement; chi.classList.add("chi"); $(".marchio h1").after(chi);   // nome e livello di chi è entrato: accanto al marchio, senza una riga a parte
    // La riga che invita a giocare: «Visitali tutti e registrati». Dentro ci sono come si gioca, le regole dei Coin, la classifica
    // e il pulsante per entrare. Dopo la scelta della zona al suo posto c'è il menu in alto. Le parole cambiano con l'accesso (css).
    const regole = crea(`<button class="apri-regole solo-conto" type="button" id="apri-regole" aria-haspopup="dialog"><span aria-hidden="true">★</span><b>VISITALI TUTTI<span class="da-ospite"> E REGISTRATI</span><small id="regole-sotto">Coin, livelli e classifica</small></b><span aria-hidden="true">▶</span></button>`);
    $("#motto").after(regole);
    const quanti = () => { $("#regole-sotto").textContent = (document.body.classList.contains("ospite") ? "Coin" : Number($("#punti").textContent) + " Coin") + ", livelli e classifica"; };
    new MutationObserver(quanti).observe($("#punti"), { childList: true, characterData: true, subtree: true }); new MutationObserver(quanti).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    const d = crea(`<dialog class="finestra" id="dlg-menu" aria-labelledby="menu-t"><div class="testa"><h2 id="menu-t">${CONTO ? "VISITALI TUTTI" : "MENU"}</h2><button class="btn alt mini" type="button" data-chiudi>CHIUDI</button></div><div class="corpo">
      <p class="solo-tel">Trattorie, forni, enoteche e pizzerie, a Roma e in giro per l’Italia.</p>
      <div class="come-si-gioca solo-conto"><ol><li>Tocca un posto sulla mappa e vacci.</li><li>Quando sei lì fai <b>Check-in</b>: guadagni Coin.</li><li>Con i Coin sali di livello e, se vuoi, entri in classifica.</li></ol>
      <button class="btn da-ospite" type="button" id="menu-accedi">ACCEDI O REGISTRATI</button>
      <details id="menu-regole"><summary>TUTTE LE REGOLE DEI COIN</summary><div class="coin-regole"></div></details></div></div></dialog>`);
    const voci = $("nav.menu"), info = crea(`<button type="button" id="m-info"><span><span class="voce">INFORMAZIONI</span><small>Posti per zona, privacy e termini</small></span></button>`);
    $("#m-gettone").hidden = true;   // il gettone è già sulla mappa
    voci.prepend($("#m-classifica")); voci.append($("#m-dona"), info);   // prima quello che serve per giocare, poi il caffè
    d.querySelector(".corpo").append(voci, $("#privacy-pos"));
    document.body.append(d);
    const apriMenu = () => { if (SNS.regoleCoin) d.querySelector(".coin-regole").innerHTML = SNS.regoleCoin(); d.showModal(); d.scrollTop = 0; };
    tre.addEventListener("click", apriMenu); regole.addEventListener("click", apriMenu);
    // La voce scelta chiude il menu prima di fare la sua cosa. CLASSIFICA no: è un'altra pagina, e chiudere farebbe un passo indietro proprio mentre si parte.
    voci.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.id !== "m-classifica") d.close(); }, true);
    d.querySelector("#menu-accedi").addEventListener("click", () => { d.close(); accedi(); });
    addEventListener("pageshow", (e) => { if (e.persisted && d.open) d.close(); });
    info.addEventListener("click", () => scorri($("footer")));
    const mon = $("#moneta-mappa"); mon.prepend(crea("<small>POSTO A CASO</small>"), " "); mon.setAttribute("aria-label", "Posto a caso gettone: ne pesco io uno tra questi");   // che cosa fa, scritto sopra la moneta
    const mirino = $("#centra-mappa"); mirino.append(crea("<span>DOVE SONO</span>")); mirino.title = "Dove sono: chiede la posizione e mostra i posti qui intorno"; mirino.setAttribute("aria-label", mirino.title);
    const citta = crea(`<button class="btn alt altre-citta" type="button" id="altre-citta" aria-haspopup="dialog"><span>ALTRE CITTÀ</span></button>`);
    $(".bar-actions .seg").before(citta);
    citta.addEventListener("click", () => { apriFiltri(); const t = document.querySelector('#fil-mondo [aria-pressed="true"]'); if (t) t.focus({ preventScroll: true }); });
  }

  document.documentElement.classList.remove("apre");   // la pagina è montata: si può mostrare (vedi .apre in stile.css)

  // ---------- Eventi ----------
  $("#m-start").addEventListener("click", start);
  if (ricaricata) setTimeout(() => { if (!document.querySelector("dialog[open]")) start(); }, 700);
  $("#m-livelli").addEventListener("click", versoZona);
  $("#fil-mondo").addEventListener("click", (e) => { const b = e.target.closest("[data-fil-mondo]"); if (!b) return; if (b.dataset.filMondo === "vicino") vicinoDaiFiltri(b); else if (stato.vicino || stato.mondo !== b.dataset.filMondo) mondoDaiFiltri(b.dataset.filMondo); });
  $("#fil-livello-apri").addEventListener("click", () => apriLivelli(!livelliAperti));
  $("#fil-livello").addEventListener("click", (e) => { const b = e.target.closest("[data-fil-livello]"); if (b && !b.disabled) livelloDaiFiltri(b.dataset.filLivello); });
  $("#m-gettone").addEventListener("click", gettone);
  $("#gettone").addEventListener("click", gettone);
  // La moneta sulla mappa (zona dentro FILTRI): pesca subito tra i posti che si stanno guardando, senza chiedere dove
  $("#centra-mappa").addEventListener("click", centraSuDiMe);
  $("#moneta-mappa").addEventListener("click", () => { gt.ovunque = true; gettone(); });
  $("#hint-tasto").addEventListener("click", () => { gt.ovunque = true; gettone(); });
  $("#mondi").addEventListener("click", (e) => { const b = e.target.closest("[data-mondo]"); if (b) scegliMondo(b.dataset.mondo); });
  $("#ow-svg").addEventListener("keydown", (e) => { const n = e.target.closest("[data-livello]"); if (n && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); scegliLivello(n.dataset.livello); } });
  $("#get-corpo").addEventListener("click", (e) => { const b = e.target.closest("[data-get]"); if (b) azioneGettone(b.dataset.get, b); });
  $("#pos-corpo").addEventListener("click", (e) => { const b = e.target.closest("[data-pos]"); if (b) azionePosizione(b.dataset.pos); });
  $("#inv-corpo").addEventListener("click", (e) => { const b = e.target.closest("[data-inv]"); if (b) azioneInvito(b.dataset.inv, b); });
  // Chiusa senza posizione (non ora, Chiudi, Esc): si ricorda, così alla prossima visita non viene riproposta
  $("#dlg-gettone").addEventListener("close", () => clearInterval(gt.timer));
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-restart]")) return restart();
    if (e.target.closest("[data-accedi]")) return accedi();   // ACCEDI del muro, in fondo all'elenco e sopra la mappa
    const lv = e.target.closest("[data-livello]");
    if (lv) return scegliLivello(lv.dataset.livello);
    const pr = e.target.closest("[data-invita]");
    if (pr) return proponi(DATA[+pr.dataset.invita]);
    const co = e.target.closest("[data-comitiva]");
    if (co) return SNS.comitivaAggiungi && SNS.comitivaAggiungi(DATA[+co.dataset.comitiva], co);
    const b = e.target.closest("[data-mappa]");
    if (b) mostraSuMappa(+b.dataset.mappa);
  });
  $("#powerups").addEventListener("click", (e) => { const b = e.target.closest("[data-voglia]"); if (b) scegliVoglia(b.dataset.voglia); });
  // FILTRI: la finestra che si apre dalla barra sopra i posti. I tipi si accendono e spengono restando nella finestra;
  // chiudendola la lista riparte dall'inizio.
  $("#apri-filtri").addEventListener("click", apriFiltri);
  $("#filtri-pw").addEventListener("click", (e) => { const b = e.target.closest("[data-voglia]"); if (b) vogliaNeiFiltri(b.dataset.voglia); });
  $("#filtri-ok").addEventListener("click", () => chiudiFiltri());
  $("#filtri-chiudi").addEventListener("click", () => chiudiFiltri());
  $("#dlg-filtri").addEventListener("cancel", (e) => { e.preventDefault(); chiudiFiltri(); });   // tasto Esc
  // Con la mappa al centro FILTRI è una tendina sopra la mappa: toccando fuori (la mappa, la barra) si chiude
  $("#dlg-filtri").addEventListener("click", (e) => {
    if (!alCentro() || e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) chiudiFiltri();
  });
  $("#q-f").addEventListener("input", (e) => { $("#q").value = e.target.value; clearTimeout(tCerca); tCerca = setTimeout(() => { if (!$("#dlg-filtri").open) return; stato.q = norm(e.target.value.trim()); aggiorna(); percorso.segna(); }, 160); });
  $("#q-f").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("#filtri-ok").click(); } });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-togli-filtri]")) togliFiltri(); });
  // Invio nel campo (o «VEDI I POSTI»): la ricerca vale subito e si va ai posti trovati, senza doverli cercare scorrendo
  const cercaOra = () => {
    clearTimeout(tCerca);
    const q = norm($("#q").value.trim());
    if (q !== stato.q) { stato.q = q; aggiorna(); }
    if (!stato.q) return;
    $("#q").blur();   // sul telefono chiude la tastiera
    if (!ultimi.length) return toast("Nessun posto con queste parole.");
    versoPosti(); percorso.avanza();
  };
  $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); cercaOra(); } });
  $("#q-vai").addEventListener("click", cercaOra);
  $("#q").addEventListener("input", (e) => { clearTimeout(tCerca); tCerca = setTimeout(() => { stato.q = norm(e.target.value.trim()); aggiorna(); percorso.segna(); }, 160); });
  $("#more").addEventListener("click", () => { stato.mostrati += PAGINA; disegnaLista(); percorso.segna(); });
  $("#bolla").addEventListener("click", (e) => { const i = e.currentTarget.dataset.i; if (i) mostraScheda(+i); else versoPartenza(); });   // "Portami fuori" → da dove partiamo? I due tasti sono lì sotto
  document.querySelectorAll(".seg button").forEach((b) => b.addEventListener("click", () => { const prima = stato.vista; impostaVista(b.dataset.view); if (prima !== stato.vista) percorso.avanza();
    if (zonaNeiFiltri()) { const altro = document.querySelector('.seg button[aria-pressed="false"]'); if (altro) altro.focus({ preventScroll: true }); } }));   // il pulsante toccato sparisce: il fuoco passa a quello rimasto
  document.querySelectorAll("dialog [data-chiudi]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

  // Moneta: nel fondo pagina sempre; dopo "Portami lì", al ritorno sulla pagina, un avviso che non blocca nulla.
  // Al massimo una volta per visita, e senza salvare niente nel browser.
  if (DONA) {
    $("#moneta-fondo").innerHTML = moneta();
    $("#dona-fondo").hidden = false;
    $("#m-dona").hidden = false;
    // La finestra si chiude un attimo dopo, non subito: nei browser dentro le app Maps si apre nella stessa pagina,
    // e chiudere la finestra (che fa un passo indietro nella cronologia) nello stesso istante potrebbe fermarlo.
    $("#vai-ora").addEventListener("click", () => setTimeout(() => $("#dlg-vai").close(), 400));
  }
  document.addEventListener("click", suClic);

  // Termini: alla prima visita, e ogni volta che cambiano, vanno accettati prima di giocare.
  // Si ricorda solo la versione accettata, nel browser. Privacy e termini restano leggibili senza accettare.
  const VER_TERMINI = (window.SNS_CONFIG || {}).versioneTermini || "1";
  if (memoria.get("sns-termini") !== VER_TERMINI) {
    const d = $("#dlg-termini");
    d.addEventListener("cancel", (e) => e.preventDefault());   // Esc non basta: serve una scelta esplicita
    if (arrivato && arrivato.x) $("#ter-invito").hidden = false;
    if (comitivaInArrivo) { $("#ter-invito").innerHTML = "<b>Ti hanno invitato in una comitiva.</b> La vedi appena accetti."; $("#ter-invito").hidden = false; }
    $("#termini-ok").addEventListener("click", () => { memoria.set("sns-termini", VER_TERMINI); d.close(); conta("termini_ok"); accogli(); });
    d.showModal();
  }

  // ---------- Avvio ----------
  $("#hi").textContent = String(DATA.length).padStart(6, "0");
  $("#domanda").textContent = momento().domanda; $("#risposta").textContent = momento().no;
  $("#fonte").href = META.fonte || "https://www.google.com/maps";
  $("#agg").textContent = META.aggiornato ? fmtGiorno.format(new Date(META.aggiornato + "T12:00:00")) : "";
  document.querySelectorAll("svg[data-ico]").forEach((s) => { s.outerHTML = svg(s.dataset.ico); });
  // Mappa al centro: segue l'accesso (all'apertura e ogni volta che conto.js dice se chi guarda è entrato)
  // Appena la mappa al centro si accende (all'apertura per chi è già entrato, o subito dopo l'accesso) i posti si
  // guardano sulla mappa: la lista resta a un tocco. Solo al passaggio: chi poi sceglie LISTA ci resta.
  let centroAcceso = false;
  function segnaCentro() {
    const ora = alCentro();
    document.body.classList.toggle("centro", ora);
    document.body.classList.toggle("zona-filtri", ora && ZONA_FILTRI);
    if (ora) mappa.modoCentro();
    if (ora && !centroAcceso && $(".main").dataset.view !== "mappa") impostaVista("mappa", false);
    centroAcceso = ora;
  }
  segnaCentro();
  aggiorna();
  if (COMITIVE) { const sc = document.createElement("script"); sc.src = "js/comitiva.js"; document.body.appendChild(sc); }
  if (!percorso.avvio()) accogli();   // se si riprende da dove si era, niente finestra in mezzo
  // I due tasti d'apertura si fanno notare appena non c'è niente sopra: subito, o quando si chiude l'ultima finestra
  document.querySelectorAll("dialog").forEach((d) => d.addEventListener("close", () => setTimeout(() => invitaPartenza(true), 350)));
  setTimeout(invitaPartenza, 400);
  if (VISITA_NUOVA) conta("visita", "da_" + provenienza(), ...(IN_APP ? ["app_visita"] : []));
})();
