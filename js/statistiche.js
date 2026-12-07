// Scusa, non stasera — pagina di monitoraggio (statistiche.html).
// Legge i contatori anonimi dal database (supabase/statistiche.sql) e li mostra. I numeri li può leggere
// solo chi è nella tabella "amministratori", dopo l'accesso: questa pagina da sola non contiene nessun dato.
// Solo in prova sul proprio computer (localhost), con ?esempio mostra numeri inventati: sul sito vero no.
(() => {
  "use strict";
  const C = window.SNS_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const SVG = "http://www.w3.org/2000/svg";
  const el = (tag, cls, testo) => { const n = document.createElement(tag); if (cls) n.className = cls; if (testo !== undefined) n.textContent = testo; return n; };
  const svg = (tag, attr = {}, testo) => { const n = document.createElementNS(SVG, tag); for (const k in attr) n.setAttribute(k, attr[k]); if (testo !== undefined) n.textContent = testo; return n; };
  const fmtN = new Intl.NumberFormat("it-IT");
  const fmtEuro = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
  const fmtCorto = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short" });
  const fmtLungo = new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const fmtMese = new Intl.DateTimeFormat("it-IT", { month: "short", year: "numeric" });
  const data = (iso) => new Date(iso + "T12:00:00");
  const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const piu = (g, n) => { const d = data(g); d.setDate(d.getDate() + n); return iso(d); };

  const AZIONI = [
    ["visita", "Aperture del sito"], ["termini_ok", "Termini accettati"], ["start", "“Vicino a me” toccato"],
    ["livello", "Quartiere scelto"],
    ["powerup", "Tipo di posto scelto"], ["filtri", "“Filtri” aperto"], ["gettone", "Gettoni inseriti"], ["portami", "“Portami lì” toccato"], ["vai", "Indicazioni aperte"], ["maps", "“Orari su Maps”"],
  ];
  // La posizione, per chi ha scelto “Vicino a me”: com'è andata e, dal 19 novembre 2026, perché non è arrivata.
  // «Bloccata» = il browser ha detto no senza far comparire la richiesta; «rifiutata» = la persona l'ha vista e ha detto no.
  const POSIZIONE = [["posizione_si", "Trovata"], ["posizione_no", "Non arrivata"], ["posizione_rifiutata", "· rifiutata alla richiesta"],
    ["posizione_bloccata", "· bloccata, senza richiesta"], ["posizione_persa", "· non trovata dal telefono"]];
  // Aperture dal browser interno di un'app (Instagram, Facebook, TikTok…), dove la posizione spesso non funziona
  const IN_APP = [["app_visita", "Aperture"], ["app_posizione_si", "Posizione trovata"], ["app_posizione_no", "Posizione non arrivata"]];
  // “Proponilo”: chi propone un posto e che cosa fa chi riceve il link
  const INVITI = [
    ["invito_apri", "“Proponilo” aperto"], ["invito_manda", "Invio toccato"], ["invito_arriva", "Inviti aperti da chi li riceve"],
    ["invito_si", "“Ci sto!”"], ["invito_altro", "Controproposta"], ["invito_no", "“Un’altra volta”"], ["invito_risposta", "Risposta: invio toccato"],
  ];
  const FONTI = {
    da_diretto: "Link diretto", da_google: "Google", da_instagram: "Instagram", da_facebook: "Facebook", da_whatsapp: "WhatsApp",
    da_tiktok: "TikTok", da_telegram: "Telegram", da_qr: "Codice QR", da_volantino: "Volantino", da_amici: "Amici", da_altro: "Altri siti",
  };
  // Comitive: i tavoli di amici (solo se in config.js c'è  comitive: true)
  const COMITIVE_EV = [["comitiva_crea", "Comitive create"], ["comitiva_entra", "Persone che si sono sedute"], ["comitiva_invita", "Invito: invio toccato"],
    ["comitiva_aggiungi", "Posti messi in lista"], ["comitiva_voto", "Voti"], ["comitiva_fatto", "“Fatto!”"]];
  // Il muro dell'accesso (solo con gli account accesi e  ospiti  in config.js): visto, e accesso fatto dopo averlo visto
  const MURO = [["muro_visto", "Muro visto"], ["muro_accedi", "Finestra per entrare aperta"], ["muro_entrato", "Entrati"]];
  const MONETE = [["dona_apri", "“Offri un caffè” aperto"], ["dona_1", "1 €"], ["dona_2", "2 €"], ["dona_5", "5 €"], ["dona_altro", "Altro"]];

  let sb = null, esempio = false, giorni = 30;
  let dati = { oggi: iso(new Date()), giorno: new Map(), primo: null, donazioni: [], livelli: [] };

  // ---------- Dati ----------
  function prepara(j) {
    const giorno = new Map();
    let primo = null;
    for (const r of (j && j.contatori) || []) {
      if (!giorno.has(r.g)) giorno.set(r.g, {});
      giorno.get(r.g)[r.e] = Number(r.n) || 0;
      if (!primo || r.g < primo) primo = r.g;
    }
    dati = { oggi: (j && j.oggi) || iso(new Date()), giorno, primo, donazioni: ((j && j.donazioni) || []).map((d) => ({ id: d.id, g: d.g, euro: Number(d.euro) || 0 })),
      livelli: ((j && j.livelli) || []).map((r) => ({ g: String(r.g), l: String(r.l), n: Number(r.n) || 0 })) };
  }
  const conta = (g, eventi) => { const r = dati.giorno.get(g); return r ? eventi.reduce((s, e) => s + (r[e] || 0), 0) : 0; };
  function somma(eventi, dal, al) { let s = 0; for (let g = dal; g <= al; g = piu(g, 1)) s += conta(g, eventi); return s; }
  const euro = (dal, al) => dati.donazioni.filter((d) => d.g >= dal && d.g <= al).reduce((s, d) => s + d.euro, 0);

  // Numeri inventati ma stabili, per l'esempio
  function finti() {
    let seme = 20261111;
    const caso = () => { seme = (seme + 0x6D2B79F5) | 0; let t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const oggi = iso(new Date()), contatori = [];
    for (let i = 179; i >= 0; i--) {
      const g = piu(oggi, -i), d = data(g).getDay();
      const visite = Math.round((14 + (179 - i) * 0.22) * (d === 5 || d === 6 ? 1.7 : d === 0 ? 1.3 : 1) * (0.7 + caso() * 0.6));
      const parte = (q) => Math.round(visite * q * (0.6 + caso() * 0.8));
      const r = { visita: visite, termini_ok: parte(0.55), start: parte(0.4), posizione_si: parte(0.27), livello: parte(0.5), powerup: parte(0.3), filtri: parte(0.12),
        gettone: parte(0.45), portami: parte(0.3), vai: parte(0.27), maps: parte(0.12),
        invito_apri: parte(0.08), invito_manda: parte(0.05), invito_arriva: parte(0.04), invito_si: parte(0.02), invito_altro: parte(0.008), invito_no: parte(0.004), invito_risposta: parte(0.022),
        comitiva_crea: parte(0.006), comitiva_entra: parte(0.012), comitiva_invita: parte(0.01), comitiva_aggiungi: parte(0.03), comitiva_voto: parte(0.025), comitiva_fatto: parte(0.008), dona_apri: parte(0.02), dona_1: parte(0.012), dona_2: parte(0.008), dona_5: parte(0.004), dona_altro: parte(0.003) };
      r.muro_visto = parte(0.35); r.muro_accedi = Math.min(r.muro_visto, parte(0.12)); r.muro_entrato = Math.min(r.muro_accedi, parte(0.05));
      r.posizione_rifiutata = parte(0.04); r.posizione_bloccata = parte(0.05); r.posizione_persa = parte(0.01);
      r.posizione_no = r.posizione_rifiutata + r.posizione_bloccata + r.posizione_persa;
      r.app_visita = parte(0.3); r.app_posizione_si = Math.min(r.posizione_si, parte(0.04)); r.app_posizione_no = Math.min(r.posizione_no, parte(0.06));
      let resto = visite;
      for (const [f, q] of [["da_instagram", 0.34], ["da_qr", 0.12], ["da_google", 0.08], ["da_whatsapp", 0.07], ["da_altro", 0.03]]) { const n = Math.min(resto, parte(q)); r[f] = n; resto -= n; }
      r.da_diretto = resto;
      for (const e in r) if (r[e] > 0) contatori.push({ g, e, n: r[e] });
    }
    const donazioni = [[3, 5], [9, 2], [16, 1], [41, 2], [58, 5], [77, 1], [102, 2], [140, 10]].map(([fa, e], k) => ({ id: 100 - k, g: piu(oggi, -fa), euro: e }));
    const livelli = [];
    [["Trastevere", 9], ["Testaccio", 7], ["Pigneto", 6], ["Monti", 5], ["Tutta Roma", 5], ["Garbatella", 4], ["Tivoli", 3], ["Prati", 3], ["Tutta Firenze", 2], ["San Lorenzo", 2], ["Fregene", 1], ["Altri", 1]]
      .forEach(([l, peso]) => { for (let i = 179; i >= 0; i--) { const n = Math.round(peso * (0.2 + caso() * 0.5)); if (n) livelli.push({ g: piu(oggi, -i), l, n }); } });
    return { oggi, contatori, donazioni, livelli };
  }

  // ---------- Etichetta che segue dito, mouse o tastiera ----------
  const tip = $("#tip");
  function mostraTip(valore, sotto, x, y) {
    tip.textContent = "";
    tip.append(el("b", "", valore), el("span", "", sotto));
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(x + 14, innerWidth - r.width - 8)) + "px";
    tip.style.top = Math.max(8, y - r.height - 14) + "px";
  }
  const nascondiTip = () => { tip.hidden = true; };

  // ---------- Numeri in evidenza ----------
  function confronto(ora, prima, c) {
    if (!c.conPrecedente) return "Nessun confronto: il contatore è partito da poco";
    const d = ora - prima, coda = ` dei ${giorni} giorni prima`;
    if (Math.abs(d) < 0.005) return "= come i " + giorni + " giorni prima";
    return (d > 0 ? "▲ " : "▼ ") + c.fmt(Math.abs(d)) + (d > 0 ? " in più" : " in meno") + coda;
  }
  function disegnaNumeri(p) {
    const c = { conPrecedente: !!dati.primo && dati.primo < p.dal, fmt: (n) => fmtN.format(n) };
    const voci = [
      ["Visite", ["visita"]], ["Nuovi visitatori", ["termini_ok"]], ["Gettoni inseriti", ["gettone"]], ["Indicazioni aperte", ["vai"]],
    ].map(([nome, ev]) => [nome, fmtN.format(somma(ev, p.dal, p.al)), confronto(somma(ev, p.dal, p.al), somma(ev, p.dalPrima, p.alPrima), c)]);
    const box = $("#numeri");
    box.textContent = "";
    for (const [nome, valore, delta] of voci) {
      const t = el("div", "mon-numero");
      t.append(el("span", "eti", nome), el("span", "val", valore), el("span", "delta", delta));
      box.append(t);
    }
  }

  // ---------- Grafico a linea: visite al giorno ----------
  function tetto(max) {   // il numero tondo subito sopra il massimo, per un asse leggibile
    if (max <= 4) return 4;
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((k) => k * p).find((v) => v >= max && Number.isInteger(v / 2));   // anche la metà dev'essere un numero intero
  }
  function disegnaLinea(p) {
    const box = $("#g-visite"), punti = [];
    for (let g = p.dal; g <= p.al; g = piu(g, 1)) punti.push({ g, n: conta(g, ["visita"]) });
    const W = Math.max(280, Math.round(box.clientWidth || 600)), H = 230, m = { l: 36, r: 46, t: 16, b: 26 };
    const N = punti.length, max = Math.max(0, ...punti.map((q) => q.n)), yMax = tetto(max);
    const x = (i) => m.l + (N > 1 ? i * (W - m.l - m.r) / (N - 1) : (W - m.l - m.r) / 2);
    const y = (v) => m.t + (1 - v / yMax) * (H - m.t - m.b);
    const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, "aria-hidden": "true" });
    for (const v of [0, yMax / 2, yMax]) {
      s.append(svg("line", { class: "griglia", x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }));
      s.append(svg("text", { class: "asse", x: m.l - 7, y: y(v) + 4, "text-anchor": "end" }, fmtN.format(v)));
    }
    const etichette = N > 2 ? [[0, "start"], [Math.floor((N - 1) / 2), "middle"], [N - 1, "end"]] : [[0, "start"], [N - 1, "end"]];
    for (const [i, ancora] of etichette) s.append(svg("text", { class: "asse", x: x(i), y: H - 7, "text-anchor": ancora }, fmtCorto.format(data(punti[i].g))));
    box.textContent = "";
    box.append(s);
    $("#tab-visite tbody").replaceChildren(...punti.slice().reverse().map((q) => { const tr = el("tr"); tr.append(el("td", "", fmtLungo.format(data(q.g))), el("td", "", fmtN.format(q.n))); return tr; }));
    if (!max) { s.append(svg("text", { class: "vuoto", x: W / 2, y: H / 2, "text-anchor": "middle" }, "Ancora nessuna visita in questo periodo")); box.onpointermove = box.onkeydown = null; return; }
    const d = punti.map((q, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(q.n).toFixed(1)).join(" ");
    s.append(svg("path", { class: "area", d: `${d} L${x(N - 1).toFixed(1)} ${y(0)} L${x(0).toFixed(1)} ${y(0)} Z` }));
    s.append(svg("path", { class: "linea", d }));
    s.append(svg("circle", { class: "punto", cx: x(N - 1), cy: y(punti[N - 1].n), r: 4 }));
    s.append(svg("text", { class: "fine", x: x(N - 1) + 9, y: y(punti[N - 1].n) + 4 }, fmtN.format(punti[N - 1].n)));
    const mirino = svg("line", { class: "mirino", y1: m.t, y2: H - m.b, visibility: "hidden" }), fuoco = svg("circle", { class: "punto", r: 5, visibility: "hidden" });
    s.append(mirino, fuoco);
    let scelto = -1;
    const punta = (i, cx, cy) => {
      scelto = Math.max(0, Math.min(N - 1, i));
      const q = punti[scelto], r = s.getBoundingClientRect(), k = r.width / W;
      mirino.setAttribute("x1", x(scelto)); mirino.setAttribute("x2", x(scelto)); mirino.setAttribute("visibility", "visible");
      fuoco.setAttribute("cx", x(scelto)); fuoco.setAttribute("cy", y(q.n)); fuoco.setAttribute("visibility", "visible");
      mostraTip(fmtN.format(q.n), (q.n === 1 ? "visita · " : "visite · ") + fmtLungo.format(data(q.g)), cx ?? r.left + x(scelto) * k, cy ?? r.top + y(q.n) * k);
    };
    const via = () => { scelto = -1; mirino.setAttribute("visibility", "hidden"); fuoco.setAttribute("visibility", "hidden"); nascondiTip(); };
    box.onpointermove = (e) => { const r = s.getBoundingClientRect(); punta(Math.round(((e.clientX - r.left) / r.width * W - m.l) / ((W - m.l - m.r) / Math.max(1, N - 1))), e.clientX, e.clientY); };
    box.onpointerleave = via; box.onblur = via;
    box.onkeydown = (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); punta(scelto < 0 ? N - 1 : scelto + (e.key === "ArrowRight" ? 1 : -1)); }
      else if (e.key === "Escape") via();
    };
  }

  // ---------- Barre orizzontali ----------
  function disegnaBarre(box, righe, cosa, totale) {
    box.textContent = "";
    const max = Math.max(0, ...righe.map((r) => r.n));
    if (!max) { box.append(el("p", "niente", "Ancora niente in questo periodo.")); return; }
    for (const r of righe) {
      const riga = el("div", "mon-barra"), pista = el("span", "pista"), pieno = el("span", "pieno"), val = el("span", "val", cosa.fmt(r.n));
      const quota = totale ? Math.round(r.n / totale * 100) : null;
      if (quota !== null && cosa.quotaInRiga) val.append(" ", el("small", "", quota + "%"));
      pieno.style.width = (r.n / max * 100).toFixed(1) + "%";
      if (!r.n) pieno.hidden = true;
      pista.append(pieno);
      riga.append(el("span", "nome", r.nome), pista, val);
      riga.tabIndex = 0;
      const sotto = r.nome + (quota !== null ? ` · ${quota}% ${cosa.di}` : "");
      riga.addEventListener("pointermove", (e) => mostraTip(cosa.fmt(r.n), sotto, e.clientX, e.clientY));
      riga.addEventListener("pointerleave", nascondiTip);
      riga.addEventListener("focus", () => { const q = riga.getBoundingClientRect(); mostraTip(cosa.fmt(r.n), sotto, q.left + q.width / 2, q.top); });
      riga.addEventListener("blur", nascondiTip);
      box.append(riga);
    }
  }

  // ---------- Donazioni segnate a mano ----------
  function disegnaDonazioni(p) {
    const anno = dati.oggi.slice(0, 4), tot = $("#totali");
    const nelPeriodo = dati.donazioni.filter((d) => d.g >= p.dal && d.g <= p.al).length;
    $("#e-eti").textContent = `Ricevuto negli ultimi ${giorni} giorni`;
    $("#e-val").textContent = fmtEuro.format(euro(p.dal, p.al));
    $("#e-delta").textContent = confronto(euro(p.dal, p.al), euro(p.dalPrima, p.alPrima), { conPrecedente: dati.donazioni.some((d) => d.g < p.dal), fmt: (n) => fmtEuro.format(n) });
    tot.textContent = "";
    for (const [nome, v] of [["Nel " + anno, fmtEuro.format(euro(anno + "-01-01", anno + "-12-31"))], ["In tutto", fmtEuro.format(euro("0000-00-00", "9999-99-99"))],
      [`Donazioni in ${giorni} giorni`, fmtN.format(nelPeriodo)], [`Tocchi sulle monete in ${giorni} giorni`, fmtN.format(somma(["dona_1", "dona_2", "dona_5", "dona_altro"], p.dal, p.al))]]) {
      const d = el("div"); d.append(el("dt", "", nome), el("dd", "", v)); tot.append(d);
    }
    const mesi = [];
    for (let k = 5; k >= 0; k--) { const d = data(dati.oggi); d.setDate(1); d.setMonth(d.getMonth() - k); const chiave = iso(d).slice(0, 7); mesi.push({ nome: fmtMese.format(d), n: euro(chiave + "-01", chiave + "-31") }); }
    disegnaBarre($("#b-mesi"), mesi, { fmt: (n) => fmtEuro.format(n), di: "" }, 0);
    if (!dati.donazioni.length) $("#b-mesi").firstChild.textContent = "Ancora nessuna donazione segnata.";
    const elenco = $("#elenco");
    elenco.textContent = "";
    if (!dati.donazioni.length) elenco.append(el("li", "niente", "Quando ne ricevi una, segnala qui accanto."));
    for (const d of dati.donazioni.slice(0, 8)) {
      const li = el("li"), togli = el("button", "link", "Togli");
      togli.type = "button";
      togli.setAttribute("aria-label", `Togli la donazione di ${fmtEuro.format(d.euro)} del ${fmtLungo.format(data(d.g))}`);
      togli.addEventListener("click", () => togliDonazione(d));
      li.append(el("span", "", fmtLungo.format(data(d.g))), el("b", "", fmtEuro.format(d.euro)), togli);
      elenco.append(li);
    }
  }
  // Il muro dell'accesso fa entrare o fa scappare? Due numeri e la loro proporzione, con l'avviso quando i casi sono pochi
  function disegnaMuro(dal, al) {
    const acceso = !!C.conto && Number.isInteger(C.ospiti);
    $("#s-muro").hidden = !acceso;
    if (!acceso) return;
    const visti = somma(["muro_visto"], dal, al), aperti = somma(["muro_accedi"], dal, al), entrati = somma(["muro_entrato"], dal, al);
    disegnaBarre($("#b-muro"), MURO.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "" }, 0);
    $("#muro-quota").textContent = !visti ? ""
      : `Ogni 100 volte che il muro è stato visto, ${fmtN.format(Math.round(aperti / visti * 100))} hanno aperto la finestra per entrare e ${fmtN.format(Math.round(entrati / visti * 100))} sono finite con un accesso.`
        + (visti < 30 ? " I casi sono ancora pochi: questa proporzione dice poco." : "");
  }
  // Comitive: i numeri che dicono se servono, e l'elenco dei nomi (testo libero) con il tasto per cancellarne una
  let comitive = null;
  function disegnaComitive(dal, al) {
    $("#s-comitive").hidden = !comitive;
    if (!comitive) return;
    const tot = $("#c-totali"), elenco = $("#c-elenco");
    tot.textContent = ""; elenco.textContent = "";
    for (const [nome, v] of [["Comitive", comitive.totale], ["Con almeno 3 a tavola", comitive.da_tre], ["Con almeno un voto", comitive.con_voti], ["Con almeno un posto fatto", comitive.con_fatti]]) {
      const d = el("div"); d.append(el("dt", "", nome), el("dd", "", fmtN.format(v))); tot.append(d);
    }
    disegnaBarre($("#b-comitive"), COMITIVE_EV.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "" }, 0);
    if (!comitive.elenco.length) elenco.append(el("li", "niente", "Ancora nessuna comitiva."));
    for (const k of comitive.elenco) {
      const li = el("li"), testo = el("span"), togli = el("button", "link", "Cancella");
      testo.append(el("b", "", k.nome), el("small", "", `${k.posti.join(", ")} · ${k.luoghi} ${k.luoghi === 1 ? "posto" : "posti"} in lista · usata il ${fmtCorto.format(data(k.usata))}`));
      togli.type = "button";
      togli.setAttribute("aria-label", `Cancella la comitiva ${k.nome}`);
      togli.addEventListener("click", () => cancellaComitiva(k));
      li.append(testo, togli);
      elenco.append(li);
    }
  }
  async function caricaComitive() {
    if (C.comitive !== true) { comitive = null; return; }
    const { data: j, error } = await sb.rpc("comitive_elenco");
    comitive = error ? null : j;      // se le comitive non sono installate nel database, il riquadro non compare
  }
  async function cancellaComitiva(k) {
    if (!confirm(`Cancello la comitiva «${k.nome}»? Chi è seduto la perde, con la lista e i voti.`)) return;
    if (esempio) { comitive.elenco = comitive.elenco.filter((x) => x !== k); comitive.totale--; }
    else { const { error } = await sb.rpc("comitiva_cancella", { p_id: k.id }); if (error) return alert("Non sono riuscito a cancellarla: riprova."); await caricaComitive(); }
    disegna();
  }
  // ---------- Moderazione: segnalazioni, recensioni nascoste, account sospesi ----------
  // Compare solo se gli account del sito sono accesi (config.js: conto) e il database ha supabase/moderazione.sql.
  // Ogni decisione la prende il database (controlla lì che chi chiama sia un amministratore): qui si mostra soltanto.
  let mod = null;
  const SEGNALATA = { falsa: "falsa o non basata su una visita", offensiva: "offensiva o discriminatoria", dati_personali: "contiene dati personali", spam: "spam o pubblicità", illegale: "contenuto illegale", altro: "altro" };
  // Motivi pronti: la frase la legge la persona interessata, nel suo profilo
  const PERCHE_RECENSIONE = ["Contiene insulti o linguaggio offensivo", "Contiene dati personali di altre persone", "Non racconta una visita vera", "È pubblicità o spam", "Parla del proprio locale o di un concorrente", "Contenuto illecito"];
  const PERCHE_ACCOUNT = ["Recensioni contro le regole, ripetute dopo un avviso", "Posizione falsificata o più account per fare Coin", "Segnalazioni infondate ripetute", "Pubblicità o spam ripetuti"];
  const fmtQuando = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" });
  const quando = (t) => (t ? fmtQuando.format(new Date(t)) : "");
  const stelle = (n) => "★".repeat(n || 0) + "☆".repeat(5 - (n || 0));
  const REGOLE = () => new URL("termini.html#recensioni", location.href).href;
  // Il messaggio da mandare all'interessato, già scritto: per legge ogni decisione va comunicata con il motivo
  function scrivi(email, oggetto, righe, testo) {
    if (!email) return null;
    const a = el("a", "link", testo);
    a.href = `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent(oggetto)}&body=${encodeURIComponent(righe.join("\n"))}`;
    return a;
  }
  const CONTESTA = "Se non sei d’accordo rispondi a questa email entro 6 mesi spiegando perché: rivaluteremo la decisione. Resta possibile rivolgersi a un giudice o a un organismo di risoluzione extragiudiziale certificato.";
  const lettere = {
    nascosta: (x, motivo) => scrivi(x.autore_email, "Ristomat: la tua recensione è stata nascosta", [`Ciao ${x.autore_nick || ""},`, "", `abbiamo nascosto la tua recensione su ${x.posto}: gli altri non la vedono più.`, "", `Motivo: ${motivo}`, `Regole: ${REGOLE()}`, "",
      "Puoi correggerla dal tuo profilo: la ricontrolliamo e, se va bene, torna visibile.", CONTESTA, "", "Ristomat"], "Scrivi all’autore"),
    ripristinata: (x) => scrivi(x.autore_email, "Ristomat: la tua recensione è di nuovo visibile", [`Ciao ${x.autore_nick || ""},`, "", `abbiamo ricontrollato la tua recensione su ${x.posto}: è di nuovo visibile a tutti.`, "", "Ristomat"], "Scrivi all’autore"),
    esito: (x, nascosta, motivo) => scrivi(x.da_email, "Ristomat: esito della tua segnalazione", [`Ciao ${x.da || ""},`, "", `grazie della segnalazione sulla recensione di ${x.autore_nick || "un utente"} su ${x.posto}. L’abbiamo esaminata.`, "",
      nascosta ? "Decisione: la recensione è stata nascosta." : `Decisione: la recensione resta visibile${motivo ? ` (${motivo})` : ": non abbiamo trovato violazioni delle regole del sito"}.`, "", CONTESTA, "", "Ristomat"], "Scrivi a chi ha segnalato"),
    sospeso: (x, motivo) => scrivi(x.email, "Ristomat: il tuo account è sospeso", [`Ciao ${x.nickname || ""},`, "", "abbiamo sospeso il tuo account su Ristomat: non puoi scrivere recensioni, quelle che hai scritto non si vedono e non compari in classifica. Puoi sempre entrare, scaricare i tuoi dati ed eliminare l’account.", "",
      `Motivo: ${motivo}`, `Regole: ${REGOLE()}`, "", CONTESTA, "", "Ristomat"], "Scrivi alla persona"),
    riattivato: (x) => scrivi(x.email, "Ristomat: il tuo account è di nuovo attivo", [`Ciao ${x.nickname || ""},`, "", "il tuo account su Ristomat è di nuovo attivo: le tue recensioni sono tornate visibili.", "", "Ristomat"], "Scrivi alla persona"),
  };
  const modErrore = (t) => { const e = $("#mod-err"); e.textContent = t || ""; e.hidden = !t; };
  function modFatto(testo, link = []) {
    const b = $("#mod-fatto"); b.textContent = "";
    if (!testo) { b.hidden = true; return; }
    b.append(el("p", "", testo));
    const vivi = link.filter(Boolean);
    if (vivi.length) { const a = el("div", "acts"); a.append(el("span", "", "Adesso comunicalo:"), ...vivi); b.append(a); }
    else b.append(el("p", "perche", "Non c’è un’email a cui scriverlo."));
    b.hidden = false;
  }
  // La recensione, com'è scritta
  function testoRecensione(x) {
    const t = el("div", "testo");
    if (x.cancellata) { t.append(el("p", "", "L’autore ha cancellato la recensione dopo la segnalazione.")); return t; }
    t.append(el("p", "", stelle(x.voto)));
    if (x.carattere) t.append(el("p", "", x.carattere));
    if (x.dritta) t.append(el("p", "", "La dritta: " + x.dritta));
    if (x.etichette && x.etichette.length) t.append(el("p", "perche", x.etichette.join(" · ")));
    if (!x.carattere && !x.dritta) t.append(el("p", "perche", "Solo il voto, senza testo."));
    return t;
  }
  // Il modulo del motivo: una frase pronta, più una riga libera. «Altro» chiede la riga libera.
  function moduloMotivo(pronti, conferma, fai) {
    const f = el("form"), scelta = el("select"), riga = el("input"), err = el("p", "errore"), acts = el("div", "acts");
    const ok = el("button", "btn mini", conferma), no = el("button", "link", "Annulla");
    f.hidden = true; f.noValidate = true;
    scelta.setAttribute("aria-label", "Motivo");
    for (const m of [...pronti, "Altro (scrivilo qui sotto)"]) { const o = el("option", "", m); o.value = m.startsWith("Altro") ? "" : m; scelta.append(o); }
    riga.type = "text"; riga.maxLength = 200; riga.autocomplete = "off"; riga.placeholder = "Una frase in più (facoltativa)"; riga.setAttribute("aria-label", "Una frase in più");
    err.hidden = true; err.setAttribute("role", "alert");
    ok.type = "submit"; no.type = "button";
    no.addEventListener("click", () => { f.hidden = true; });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const motivo = [scelta.value, riga.value.trim()].filter(Boolean).join(" — ").slice(0, 300);
      if (motivo.length < 3) { err.textContent = "Scrivi il motivo: la persona lo leggerà."; err.hidden = false; return; }
      err.hidden = true; ok.disabled = true;
      await fai(motivo);
      ok.disabled = false;
    });
    acts.append(ok, no);
    f.append(el("p", "perche", "Il motivo lo legge la persona interessata, nel suo profilo."), scelta, riga, err, acts);
    return f;
  }
  const bottone = (cls, testo, fai) => { const b = el("button", cls, testo); b.type = "button"; b.addEventListener("click", fai); return b; };
  // Una chiamata al database e poi l'elenco aggiornato; in esempio si cambia l'elenco finto
  async function decidi(nome, parametri, finto) {
    modErrore(""); modFatto("");
    if (esempio) finto();
    else {
      const { error } = await sb.rpc(nome, parametri);
      if (error) { modErrore(error.code === "P0001" && error.message ? error.message : "Non sono riuscito a salvare la decisione: riprova."); return false; }
      await caricaModerazione();
    }
    disegnaModerazione();
    return true;
  }
  const nascondi = (x, motivo, segnalazioni) => decidi("modera_recensione", { p_id: x.recensione, p_nascondi: true, p_motivo: motivo }, () => {
    mod.segnalazioni = mod.segnalazioni.filter((s) => s.recensione !== x.recensione);
    mod.recenti = mod.recenti.filter((r) => r.recensione !== x.recensione);
    mod.nascoste.unshift({ ...x, motivo, nascosta_il: new Date().toISOString(), cambiata: false });
  }).then((ok) => { if (ok) modFatto(`Fatto: la recensione di ${x.autore_nick} su ${x.posto} è nascosta.`, [lettere.nascosta(x, motivo), ...segnalazioni.map((s) => lettere.esito(s, true))]); });
  const ripristina = (x) => confirm(`Rimetto visibile a tutti la recensione di ${x.autore_nick} su ${x.posto}?`) && decidi("modera_recensione", { p_id: x.recensione, p_nascondi: false }, () => {
    mod.nascoste = mod.nascoste.filter((r) => r !== x);
    mod.recenti.unshift({ ...x, quando: new Date().toISOString() });
  }).then((ok) => { if (ok) modFatto(`Fatto: la recensione di ${x.autore_nick} su ${x.posto} è di nuovo visibile.`, [lettere.ripristinata(x)]); });
  const lascia = (x) => confirm(x.cancellata ? "Chiudo la segnalazione? La recensione non c’è più." : `Lascio visibile la recensione di ${x.autore_nick} su ${x.posto} e chiudo la segnalazione?`)
    && decidi("decidi_segnalazione", { p_id: x.id, p_motivazione: null }, () => {
      mod.segnalazioni = mod.segnalazioni.filter((s) => !(s.autore === x.autore && s.posto === x.posto));
    }).then((ok) => { if (ok) modFatto(x.cancellata ? "Fatto: segnalazione chiusa." : `Fatto: la recensione di ${x.autore_nick} su ${x.posto} resta visibile.`, [lettere.esito(x, false)]); });
  const sospendi = (u, motivo) => decidi("sospendi_utente", { p_utente: u.utente, p_sospendi: true, p_motivo: motivo }, () => {
    mod.sospesi.unshift({ ...u, dal: new Date().toISOString(), motivo, recensioni: mod.recenti.filter((r) => r.autore === u.utente).length });
    mod.recenti = mod.recenti.filter((r) => r.autore !== u.utente);
    for (const s of [...mod.segnalazioni, ...mod.nascoste]) if (s.autore === u.utente) s.autore_sospeso = true;
    for (const a of mod.anomalie) if (a.utente === u.utente) a.sospeso = true;
  }).then((ok) => { if (ok) modFatto(`Fatto: l’account di ${u.nickname} è sospeso.`, [lettere.sospeso(u, motivo)]); });
  const riattiva = (u) => confirm(`Riattivo l’account di ${u.nickname}? Le sue recensioni tornano visibili.`) && decidi("sospendi_utente", { p_utente: u.utente, p_sospendi: false }, () => {
    mod.sospesi = mod.sospesi.filter((s) => s !== u);
    for (const s of [...mod.segnalazioni, ...mod.nascoste]) if (s.autore === u.utente) s.autore_sospeso = false;
    for (const a of mod.anomalie) if (a.utente === u.utente) a.sospeso = false;
  }).then((ok) => { if (ok) modFatto(`Fatto: l’account di ${u.nickname} è di nuovo attivo.`, [lettere.riattivato(u)]); });

  // Una riga dell'elenco: di chi è, che cosa dice, e i pulsanti per decidere
  function rigaRecensione(x, tipo) {
    const li = el("li"), capo = el("div", "capo"), acts = el("div", "acts");
    const autore = { utente: x.autore, nickname: x.autore_nick, email: x.autore_email };
    capo.append(el("b", "", x.posto || "Posto non più in lista"), el("span", "", `di ${x.autore_nick || "account eliminato"}`));
    if (tipo === "recente") capo.append(el("span", "", quando(x.quando)));
    li.append(capo);
    if (x.autore_sospeso) li.append(el("span", "segno", "Autore sospeso"));
    if (tipo === "segnalazione") {
      li.append(el("p", "perche", `Segnalata il ${quando(x.creata)} come «${SEGNALATA[x.motivo] || x.motivo}»${x.da ? ` da ${x.da}` : ""}${x.dettagli ? `: ${x.dettagli}` : ""}`));
      if (x.riscritta) li.append(el("span", "segno", "Cancellata e riscritta dopo la segnalazione"));
    }
    if (tipo === "nascosta") {
      li.append(el("p", "perche", `Nascosta il ${quando(x.nascosta_il)}. Motivo: «${x.motivo}»`));
      if (x.cambiata) li.append(el("span", "segno", "L’autore l’ha cambiata dopo: da ricontrollare"));
    }
    li.append(testoRecensione(x));
    const fNascondi = moduloMotivo(PERCHE_RECENSIONE, "Nascondi la recensione", (m) => nascondi(x, m, mod.segnalazioni.filter((s) => s.recensione === x.recensione)));
    const fSospendi = moduloMotivo(PERCHE_ACCOUNT, "Sospendi l’account", (m) => sospendi(autore, m));
    const apri = (f) => () => { for (const g of [fNascondi, fSospendi]) g.hidden = g !== f || !g.hidden; if (!f.hidden) f.querySelector("select").focus(); };
    if (tipo === "nascosta") { acts.append(bottone("btn mini", "Ripristina", () => ripristina(x))); const l = lettere.nascosta(x, x.motivo); if (l) acts.append(l); }
    else if (x.recensione) acts.append(bottone("btn mini", "Nascondi", apri(fNascondi)));
    if (tipo === "segnalazione") acts.append(bottone("btn alt mini", x.cancellata ? "Chiudi la segnalazione" : "Lascia com’è", () => lascia(x)));
    if (x.autore && !x.autore_sospeso) acts.append(bottone("link", "Sospendi l’autore", apri(fSospendi)));
    li.append(acts, fNascondi, fSospendi);
    return li;
  }
  function rigaSospeso(u) {
    const li = el("li"), capo = el("div", "capo"), acts = el("div", "acts");
    capo.append(el("b", "", u.nickname), el("span", "", u.recensioni === 1 ? "1 recensione, ora non visibile" : `${u.recensioni} recensioni, ora non visibili`));
    acts.append(bottone("btn mini", "Riattiva", () => riattiva(u)));
    const scrivigli = lettere.sospeso(u, u.motivo);   // resta qui: se la decisione non è stata ancora comunicata, si può fare anche dopo
    if (scrivigli) acts.append(scrivigli);
    li.append(capo, el("p", "perche", `Sospeso il ${quando(u.dal)}. Motivo: «${u.motivo}»`), acts);
    return li;
  }
  // Un giorno di check-in insoliti: chi, quando, quanti. Non è una prova: da qui si può solo sospendere, con il motivo
  function rigaAnomalia(a) {
    const li = el("li"), capo = el("div", "capo"), acts = el("div", "acts");
    capo.append(el("b", "", a.nickname), el("span", "", fmtCorto.format(data(a.giorno))));
    li.append(capo, el("p", "perche", `${a.checkin} check-in in ${a.zone === 1 ? "un quartiere" : `${a.zone} quartieri o località`} nello stesso giorno`));
    if (a.sospeso) { li.append(el("span", "segno", "Account sospeso")); return li; }
    const f = moduloMotivo(PERCHE_ACCOUNT, "Sospendi l’account", (m) => sospendi({ utente: a.utente, nickname: a.nickname, email: a.email }, m));
    f.querySelector("select").value = PERCHE_ACCOUNT[1];
    acts.append(bottone("link", "Sospendi l’account", () => { f.hidden = !f.hidden; if (!f.hidden) f.querySelector("select").focus(); }));
    li.append(acts, f);
    return li;
  }
  function disegnaModerazione() {
    $("#s-moderazione").hidden = !mod;
    const n = mod ? mod.segnalazioni.length : 0;
    $("#mod-avviso").hidden = !n;
    $("#mod-avviso-link").textContent = n === 1 ? "C’è una segnalazione da decidere ▼" : `Ci sono ${n} segnalazioni da decidere ▼`;
    if (!mod) return;
    const riempi = (sel, righe, vuoto) => { const ul = $(sel); ul.textContent = ""; if (!righe.length) ul.append(el("li", "niente", vuoto)); else ul.append(...righe); };
    riempi("#mod-segnalazioni", mod.segnalazioni.map((x) => rigaRecensione(x, "segnalazione")), "Niente da decidere.");
    riempi("#mod-recenti", mod.recenti.map((x) => rigaRecensione(x, "recente")), "Ancora nessuna recensione.");
    riempi("#mod-nascoste", mod.nascoste.map((x) => rigaRecensione(x, "nascosta")), "Nessuna recensione nascosta.");
    riempi("#mod-sospesi", mod.sospesi.map(rigaSospeso), "Nessun account sospeso.");
    riempi("#mod-anomalie", mod.anomalie.map(rigaAnomalia), "Niente di insolito negli ultimi 30 giorni.");
    $("#mod-t-segnalazioni").textContent = `Segnalazioni da decidere${mod.segnalazioni.length ? ` (${mod.segnalazioni.length})` : ""}`;
    for (const [sel, nome, n] of [["#mod-d-recenti", "Ultime recensioni pubblicate", mod.recenti.length], ["#mod-d-nascoste", "Recensioni nascoste", mod.nascoste.length], ["#mod-d-sospesi", "Account sospesi", mod.sospesi.length], ["#mod-d-anomalie", "Check-in insoliti", mod.anomalie.length]])
      $(sel + " summary").textContent = `${nome} (${n})`;
  }
  async function caricaModerazione() {
    if (!C.conto) { mod = null; return; }
    const { data: j, error } = await sb.rpc("moderazione");
    // se la moderazione non è installata nel database, il riquadro non compare
    mod = error || !j ? null : { segnalazioni: j.segnalazioni || [], recenti: j.recenti || [], nascoste: j.nascoste || [], sospesi: j.sospesi || [], anomalie: j.anomalie || [] };
  }

  async function togliDonazione(d) {
    if (!confirm(`Tolgo la donazione di ${fmtEuro.format(d.euro)} del ${fmtCorto.format(data(d.g))}?`)) return;
    if (esempio) dati.donazioni = dati.donazioni.filter((x) => x !== d);
    else { const { error } = await sb.rpc("elimina_donazione", { p_id: d.id }); if (error) return avvisoForm("Non sono riuscito a toglierla: riprova."); await carica(); }
    disegna();
  }
  const avvisoForm = (t) => { const e = $("#d-err"); e.textContent = t; e.hidden = !t; };
  async function segnaDonazione(ev) {
    ev.preventDefault();
    avvisoForm("");
    const g = $("#d-giorno").value, v = Number($("#d-euro").value.trim().replace(/\s|€/g, "").replace(",", "."));
    if (!/^\d{4}-\d\d-\d\d$/.test(g) || g > piu(dati.oggi, 1) || g < "2026-01-01") return avvisoForm("Controlla il giorno: non può essere nel futuro.");
    if (!Number.isFinite(v) || v <= 0 || v > 10000) return avvisoForm("Scrivi l’importo in euro, per esempio 2 oppure 2,50.");
    if (esempio) dati.donazioni = [{ id: Date.now(), g, euro: Math.round(v * 100) / 100 }, ...dati.donazioni].sort((a, b) => (a.g < b.g ? 1 : a.g > b.g ? -1 : b.id - a.id));
    else { const { error } = await sb.rpc("registra_donazione", { p_giorno: g, p_euro: v }); if (error) return avvisoForm("Non sono riuscito a salvarla: riprova."); await carica(); }
    $("#d-euro").value = "";
    disegna();
  }

  // ---------- Tutto insieme ----------
  function disegna() {
    const al = dati.oggi, dal = piu(al, -(giorni - 1));
    const p = { dal, al, dalPrima: piu(dal, -giorni), alPrima: piu(dal, -1) };
    $("#periodo").textContent = `Dal ${fmtCorto.format(data(dal))} al ${fmtCorto.format(data(al))}`;
    document.querySelectorAll(".mon-filtri [data-giorni]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.giorni === giorni)));
    disegnaNumeri(p);
    disegnaLinea(p);
    const visite = somma(["visita"], dal, al);
    disegnaBarre($("#b-azioni"), AZIONI.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "delle aperture" }, visite);
    const tentativi = somma(["posizione_si", "posizione_no"], dal, al);
    disegnaBarre($("#b-posizione"), POSIZIONE.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "dei tentativi", quotaInRiga: true }, tentativi);
    disegnaBarre($("#b-app"), IN_APP.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "delle aperture", quotaInRiga: true }, visite);
    const fonti = Object.keys(FONTI).map((e) => ({ nome: FONTI[e], n: somma([e], dal, al) })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n);
    disegnaBarre($("#b-fonti"), fonti, { fmt: (n) => fmtN.format(n), di: "delle visite", quotaInRiga: true }, fonti.reduce((s, r) => s + r.n, 0));
    // Quartieri e località: i più scelti del periodo, in ordine
    const perZona = new Map();
    for (const r of dati.livelli) if (r.g >= dal && r.g <= al) perZona.set(r.l, (perZona.get(r.l) || 0) + r.n);
    const zone = [...perZona].map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, "it"));
    disegnaBarre($("#b-zone"), zone.slice(0, 25), { fmt: (n) => fmtN.format(n), di: "delle scelte", quotaInRiga: true }, zone.reduce((s, r) => s + r.n, 0));
    disegnaBarre($("#b-inviti"), INVITI.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "" }, 0);
    disegnaMuro(dal, al);
    disegnaComitive(dal, al);
    disegnaBarre($("#b-monete"), MONETE.map(([e, nome]) => ({ nome, n: somma([e], dal, al) })), { fmt: (n) => fmtN.format(n), di: "" }, 0);
    disegnaDonazioni(p);
  }
  function mostraCruscotto() {
    $("#stato").textContent = "";
    $("#cruscotto").hidden = false;
    $("#esempio").hidden = !esempio;
    $("#esci").hidden = esempio;
    $("#d-giorno").value = dati.oggi; $("#d-giorno").max = piu(dati.oggi, 1); $("#d-giorno").min = "2026-01-01";
    disegna();
    disegnaModerazione();   // fuori da disegna(): quella riparte a ogni ridimensionamento (anche quando si apre la tastiera) e chiuderebbe il modulo aperto
  }
  async function carica() {
    const { data: j, error } = await sb.rpc("statistiche", { p_giorni: 190 });
    if (error) throw error;
    prepara(j);
    await caricaComitive();
  }

  // ---------- Stati della pagina ----------
  function stato(html) { $("#cruscotto").hidden = true; const s = $("#stato"); s.innerHTML = html; return s; }
  function spento() {
    stato(`<h2>Non ancora attiva</h2><p>Questa pagina si accende insieme al database del sito. Per ora non c’è niente da vedere.</p>`);
  }
  // ---------- Accesso: email e password ----------
  // Niente codici via email: il servizio di posta incluso nel database scrive solo a chi gestisce il progetto, e
  // poche volte l'ora. L'email serve una volta sola, per confermare l'indirizzo quando si crea l'accesso.
  const PASSWORD_MIN = 10;
  const dove = () => location.href.split("#")[0].split("?")[0];
  // Che cosa dire quando il database rifiuta: mai il messaggio tecnico
  function spiega(e, cosa) {
    const c = (e && (e.code || "")) + " " + (e && (e.message || ""));
    if (e && e.status === 429 || /rate_limit|rate limit/i.test(c)) return "Troppi tentativi in poco tempo: riprova tra qualche minuto.";
    if (/email_not_confirmed|not confirmed/i.test(c)) return "L’email non è ancora confermata: apri il messaggio che ti abbiamo mandato e tocca il link.";
    if (/invalid_credentials|Invalid login/i.test(c)) return "Email o password non corrette.";
    if (/email_address_not_authorized|not authorized/i.test(c)) return "A questa email non possiamo scrivere: usa quella del tuo account Supabase.";
    if (/weak_password|Password should/i.test(c)) return `La password è troppo debole: almeno ${PASSWORD_MIN} caratteri.`;
    if (/user_already_exists|already registered/i.test(c)) return "Questo accesso esiste già: entra con la password.";
    if (/Database error|unexpected_failure|riservata/i.test(c)) return "Con questa email non si può creare un accesso: la pagina è riservata a chi gestisce il sito.";
    return cosa === "crea" ? "Non sono riuscito a creare l’accesso: riprova tra poco." : "Non sono riuscito a farti entrare: riprova tra poco.";
  }
  const errore = (sel, testo) => { const p = $(sel); p.textContent = testo; p.hidden = !testo; };
  function accesso(email = "") {
    const s = stato(`<h2>Entra</h2>
      <form class="form" id="f-entra"><label class="riga">Email<input type="email" id="a-email" required autocomplete="username"></label>
      <label class="riga">Password<input type="password" id="a-password" required autocomplete="current-password"></label>
      <p class="errore" id="a-err" role="alert" hidden></p>
      <div class="acts"><button class="btn" type="submit">ENTRA</button><button class="btn alt" type="button" id="a-crea">È LA PRIMA VOLTA</button></div></form>`);
    s.querySelector("#a-email").value = email;
    s.querySelector("#a-crea").addEventListener("click", () => crea($("#a-email").value.trim()));
    s.querySelector("#f-entra").addEventListener("submit", async (e) => {
      e.preventDefault();
      errore("#a-err", "");
      const { error } = await sb.auth.signInWithPassword({ email: $("#a-email").value.trim(), password: $("#a-password").value });
      if (error) errore("#a-err", spiega(error, "entra"));   // se va bene ci pensa onAuthStateChange
    });
  }
  // La prima volta: si sceglie la password e si conferma l'email dal link che arriva per posta
  function crea(email = "") {
    const s = stato(`<h2>Crea l’accesso</h2><p>Usa l’email del tuo account Supabase.</p>
      <form class="form" id="f-crea"><label class="riga">Email<input type="email" id="n-email" required autocomplete="username"></label>
      <label class="riga">Password (almeno ${PASSWORD_MIN} caratteri)<input type="password" id="n-password" required minlength="${PASSWORD_MIN}" autocomplete="new-password"></label>
      <label class="riga">Ripeti la password<input type="password" id="n-ripeti" required minlength="${PASSWORD_MIN}" autocomplete="new-password"></label>
      <small>Segnatela: non si può recuperare.</small>
      <p class="errore" id="n-err" role="alert" hidden></p>
      <div class="acts"><button class="btn" type="submit">CREA L’ACCESSO</button><button class="btn alt" type="button" id="n-indietro">HO GIÀ L’ACCESSO</button></div></form>`);
    s.querySelector("#n-email").value = email;
    s.querySelector("#n-indietro").addEventListener("click", () => accesso($("#n-email").value.trim()));
    s.querySelector("#f-crea").addEventListener("submit", async (e) => {
      e.preventDefault();
      errore("#n-err", "");
      const em = $("#n-email").value.trim(), pw = $("#n-password").value;
      if (pw.length < PASSWORD_MIN) return errore("#n-err", `La password deve avere almeno ${PASSWORD_MIN} caratteri.`);
      if (pw !== $("#n-ripeti").value) return errore("#n-err", "Le due password non sono uguali.");
      const { data, error } = await sb.auth.signUp({ email: em, password: pw, options: { emailRedirectTo: dove() } });
      if (error) return errore("#n-err", spiega(error, "crea"));
      // Con un'email già registrata e confermata il database risponde "bene" ma senza identità: l'accesso c'è già
      if (data && data.user && Array.isArray(data.user.identities) && !data.user.identities.length) return errore("#n-err", "Questo accesso esiste già: entra con la password.");
      if (data && data.session) return;   // conferma non richiesta: sei già dentro
      conferma(em);
    });
  }
  function conferma(email) {
    const s = stato(`<h2>Controlla la posta</h2><p id="c-testo"></p>
      <p>Se la pagina che si apre non si carica è normale: torna qui ed entra.</p>
      <p class="errore" id="c-err" role="status" hidden></p>
      <div class="acts"><button class="btn" type="button" id="c-entra">HO CONFERMATO: ENTRA</button><button class="btn alt" type="button" id="c-rimanda">RIMANDA L’EMAIL</button></div>`);
    s.querySelector("#c-testo").textContent = `Tocca il link nell’email che ti abbiamo mandato a ${email}.`;
    s.querySelector("#c-entra").addEventListener("click", () => accesso(email));
    s.querySelector("#c-rimanda").addEventListener("click", async () => {
      const { error } = await sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: dove() } });
      errore("#c-err", error ? spiega(error, "crea") : "Fatto: controlla di nuovo la posta, anche nello spam.");
    });
  }
  function riservata() {
    const s = stato(`<h2>Pagina riservata</h2><p>Con questa email non c’è niente da vedere qui.</p>
      <div class="acts"><button class="btn alt" type="button" id="r-esci">ESCI</button></div>`);
    s.querySelector("#r-esci").addEventListener("click", () => sb.auth.signOut());
  }
  let ultimo;
  async function entra(sessione) {
    const chi = sessione ? sessione.user.id : "";
    if (chi === ultimo) return;
    ultimo = chi;
    if (!sessione) return accesso();
    stato("<p>Carico i numeri…</p>");
    try {
      const { data: capo, error } = await sb.rpc("sono_admin");
      if (error) throw error;
      if (!capo) return riservata();
      await carica();
      await caricaModerazione();
      mostraCruscotto();
    } catch (e) {
      stato(`<h2>Non riesco a caricare</h2><p>Il database non risponde. Riprova tra poco.</p>
        <div class="acts"><button class="btn" type="button" id="e-riprova">RIPROVA</button></div>`).querySelector("#e-riprova").addEventListener("click", () => { ultimo = undefined; entra(sessione); });
    }
  }

  // ---------- Avvio ----------
  document.querySelectorAll(".mon-filtri [data-giorni]").forEach((b) => b.addEventListener("click", () => { giorni = +b.dataset.giorni; disegna(); }));
  $("#f-dona").addEventListener("submit", segnaDonazione);
  $("#esci").addEventListener("click", () => sb && sb.auth.signOut());
  let tRidim;
  addEventListener("resize", () => { clearTimeout(tRidim); tRidim = setTimeout(() => { if (!$("#cruscotto").hidden) disegna(); }, 150); });

  const inProva = ["localhost", "127.0.0.1"].includes(location.hostname);   // l'esempio non esiste sul sito pubblicato
  if (inProva && new URLSearchParams(location.search).has("esempio")) {
    esempio = true; prepara(finti());
    comitive = { totale: 7, da_tre: 3, con_voti: 4, con_fatti: 2, elenco: [
      { id: 3, nome: "I Supplì Volanti", posti: ["Matteo", "Gaia", "Sor Supplì", "Miss Maritozzo"], luoghi: 9, usata: dati.oggi },
      { id: 2, nome: "Carbonara Club", posti: ["Ale", "Fra"], luoghi: 3, usata: piu(dati.oggi, -2) },
      { id: 1, nome: "Quelli del giovedì", posti: ["Tizio"], luoghi: 0, usata: piu(dati.oggi, -9) }] };
    const fa = (g) => new Date(Date.now() - g * 864e5).toISOString();
    const r1 = { recensione: 11, posto: "Da Enzo al 29", autore: "u-1", autore_nick: "SorPolpetta", autore_email: "polpetta@example.com", voto: 1, carattere: "Un posto di ladri", dritta: "Il cameriere Mario è un truffatore, girate alla larga", etichette: ["caro"] };
    const r2 = { recensione: 12, posto: "Il Goccetto", autore: "u-2", autore_nick: "MissMaritozzo", autore_email: "maritozzo@example.com", voto: 5, carattere: "Un po’ radical, ma ci torni", dritta: "Prendi una bottiglia e lasciala lì", etichette: ["aperitivo", "in piedi"] };
    mod = {
      segnalazioni: [
        { id: 1, creata: fa(1), motivo: "offensiva", dettagli: "Accusa una persona per nome", da: "Gaia", da_email: "gaia@example.com", ...r1, cancellata: false, riscritta: false, autore_sospeso: false },
        { id: 2, creata: fa(3), motivo: "falsa", dettagli: null, da: "Ale", da_email: "ale@example.com", ...r2, cancellata: false, riscritta: true, autore_sospeso: false }],
      recenti: [{ ...r2, quando: fa(0) }, { ...r1, quando: fa(2) },
        { recensione: 13, posto: "Trapizzino", autore: "u-3", autore_nick: "Tizio", voto: 4, carattere: "Veloce e buono", dritta: "", etichette: [], quando: fa(4) }],
      nascoste: [{ recensione: 14, posto: "Roscioli", autore: "u-4", autore_nick: "Fra", autore_email: "fra@example.com", autore_sospeso: false, voto: 2, carattere: "Chiamate lo 06 000000 e chiedete di Luca", dritta: "", etichette: [],
        nascosta_il: fa(6), motivo: "Contiene dati personali di altre persone", cambiata: true }],
      sospesi: [{ utente: "u-5", nickname: "SpamBot99", email: "spam@example.com", dal: fa(10), motivo: "Pubblicità o spam ripetuti", recensioni: 7 }],
      anomalie: [{ utente: "u-6", nickname: "GiroVeloce", email: "giro@example.com", sospeso: false, giorno: fa(1).slice(0, 10), checkin: 11, zone: 6 },
        { utente: "u-5", nickname: "SpamBot99", email: "spam@example.com", sospeso: true, giorno: fa(12).slice(0, 10), checkin: 9, zone: 2 }],
    };
    mostraCruscotto();
  }
  else if (!C.supabaseUrl || !C.supabaseKey || !window.supabase) spento();
  else {
    sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "sns-sessione" },
    });
    // setTimeout: dentro questa funzione non si possono fare altre chiamate al database
    sb.auth.onAuthStateChange((evento, sessione) => { if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(evento)) setTimeout(() => entra(sessione), 0); });
  }
})();
