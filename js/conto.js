// Scusa, non stasera — account, Coin (i punti del gioco), missioni, check-in e recensioni (Supabase).
// Si attiva solo se config.js contiene URL e chiave pubblica del progetto Supabase e gli account sono accesi
// (conto: true, oppure conto: "prova" con ?conto=prova nell'indirizzo: lo decide js/app.js, in SNS.conto).
// I Coin li calcola il database (dove si chiamano ancora "punti"): qui si mostrano e si racconta il percorso.
// Sono punti di gioco: non valgono denaro, non si comprano, non si spendono, non danno premi.
// La libreria di Supabase (pesante) si scarica solo se gli account sono accesi: altrimenti non serve a nessuno.
(function avvia() {
  "use strict";
  const C = window.SNS_CONFIG || {};
  const SNS = window.SNS;
  if (!SNS) return;
  // La libreria degli account non si scarica: il sito torna com'era senza account, e senza muro (nessuno potrebbe entrare)
  function senzaConto() { document.body.classList.add("senza-conto"); if (SNS.accesso) { SNS.accesso(true); SNS.ridisegna(); } }
  if (!SNS.conto) {
    document.body.classList.add("senza-conto");
    return;
  }
  if (!window.supabase) {
    if (avvia.provato) { senzaConto(); return; }
    avvia.provato = true;
    const sc = document.createElement("script");
    sc.src = "vendor/supabase/supabase.js";
    sc.onload = avvia;
    sc.onerror = senzaConto;
    document.head.appendChild(sc);
    return;
  }
  const { esc, toast, perId, luogo, memoria } = SNS;
  const $ = (s) => document.querySelector(s);
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce", storageKey: "sns-sessione" },
  });

  // ---------- Regole del gioco (i bonus veri sono nel database) ----------
  const TITOLI = ["Turista per caso", "Passante", "Buongustaio", "Habitué", "Oste ad honorem", "Guida del quartiere", "Leggenda di Roma"];
  const titolo = (liv) => TITOLI[Math.min(liv, TITOLI.length) - 1];
  const MISSIONI = [
    { c: "primo_passo", t: "Primo passo", d: "Fai il tuo primo check-in", n: 1, v: (s) => s.posti },
    { c: "dimmi_come", t: "Dimmi com’è", d: "Scrivi la tua prima recensione", n: 1, v: (s) => s.recensioni },
    { c: "esploratore", t: "Esploratore", d: "Check-in in 3 quartieri o località diversi", n: 3, v: (s) => s.zone },
    { c: "habitue", t: "Habitué", d: "Torna nello stesso posto in 3 giorni diversi", n: 3, v: (s) => s.ritorni },
    { c: "critico", t: "Critico", d: "5 recensioni con com’è e dritta (almeno 80 caratteri)", n: 5, v: (s) => s.lunghe },
    { c: "giro_completo", t: "Giro completo", d: "Visita 5 tipi di posto diversi", n: 5, v: (s) => s.tipi },
    { c: "re_di_roma", t: "Re di Roma", d: "Check-in in 10 quartieri di Roma", n: 10, v: (s) => s.quartieriRoma },
  ];
  // Come si guadagnano i Coin: una copia sola, per il profilo e per il menu del sito che si apre sulla mappa (lì la legge anche chi non è entrato)
  const regoleCoin = (dentro) => `        <h3>Check-in <small>devi essere lì, entro 100 m</small></h3>
        <ul>
          <li><b>+10</b><span>Posto nuovo<small>il tuo primo check-in lì</small></span></li>
          <li><b>+20</b><span>Quartiere o località nuovi<small>in più, se lì è il tuo primo posto</small></span></li>
          <li><b>+2</b><span>Ritorno in un altro giorno<small>fino a 5 volte per posto</small></span></li>
        </ul>
        <h3>Recensione <small>dopo il check-in</small></h3>
        <ul>
          <li><b>+5</b><span>Una recensione</span></li>
          <li><b>+10</b><span>Se è completa<small>«com’è» e «dritta» insieme: almeno 80 caratteri</small></span></li>
        </ul>
        <h3>Missioni <small>${dentro ? "vedi «Missioni»" : "le vedi nel profilo, con l’account"}</small></h3>
        <ul>
          <li class="missione"><b aria-hidden="true">★</b><span>Da +15 a +100 per ogni missione compiuta</span></li>
        </ul>
        <p class="note">Tra due check-in in posti diversi devono passare almeno 10 minuti. Ogni 100 Coin sali di un livello.</p>
        <p class="note">I Coin sono i punti del gioco: non sono denaro, non si comprano, non si spendono e non danno premi.</p>`;
  SNS.regoleCoin = regoleCoin;
  const ETICHETTE = ["aperitivo", "in piedi", "da prenotare", "niente prenotazioni", "pausa pranzo", "dopocena",
    "compleanni", "all'aperto", "per gruppi", "economico", "caro", "smart working"];
  const OGNI_TOT = 3; // dopo il primo check-in, l'invito a recensire arriva ogni 3 posti nuovi

  const io = { utente: null, profilo: null, p: null, recensiti: new Set(), oggi: new Set(), valutazioni: new Map() };
  const oggiISO = () => new Date().toISOString().slice(0, 10);
  const pad = (n) => String(n).padStart(6, "0");
  const fmtData = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" });
  // Delle recensioni degli altri il database dà solo il giorno (la mezzanotte, ora di Roma): si legge con quell'orario
  const fmtGiorno = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Rome" });
  function errore(e) {
    const codice = (e && (e.code || e.error_code)) || "", testo = (e && (e.message || e.error_description)) || "";
    // Due casi, stessa risposta: il servizio email di prova di Supabase scrive solo a chi gestisce il sito, e quando le
    // iscrizioni sono chiuse (il freno d'emergenza di supabase/accesso_monitoraggio.sql) il database rifiuta ogni nuovo utente.
    if (codice === "email_address_not_authorized" || /not authorized|database error saving new user/i.test(testo)) return "Le iscrizioni sono chiuse per il momento: riprova tra qualche giorno.";
    if (codice === "over_email_send_rate_limit" || codice === "over_request_rate_limit" || (e && e.status === 429)) return "Troppe richieste in poco tempo: riprova tra qualche minuto.";
    if (/failed to fetch|networkerror|load failed/i.test(testo)) return "Non riesco a collegarmi: controlla la connessione e riprova.";
    if (codice === "email_address_invalid" || codice === "validation_failed") return "Questa email non sembra valida: ricontrollala.";
    if (codice === "P0001" && testo) return testo;   // le frasi scritte da noi nel database («Sei troppo lontano…», «Massimo 10 recensioni al giorno»)
    return "Qualcosa è andato storto: riprova tra poco.";   // mai il testo tecnico, che è in inglese e non aiuta
  }
  // Novità per email (newsletter): la frase del consenso. È la stessa che si salva nel database come prova di che cosa
  // la persona aveva davanti: se la cambi, cambia anche la riga «novità per email» in privacy.html.
  const NOVITA = "Voglio ricevere per email le novità di Ristomat: posti nuovi e funzioni nuove, al massimo una email al mese. Posso disiscrivermi quando voglio.";
  const PAGINA_CLASSIFICA = "classifica.html" + (C.conto === "prova" ? "?conto=prova" : "");   // la classifica ha una pagina sua
  const stelle = (n) => "★".repeat(n) + "☆".repeat(5 - n);

  // Statistiche dal punteggio, per avanzamento missioni e badge
  function statistiche(p) {
    const vis = p ? p.visite : [];
    const posti = [...new Set(vis.map((v) => v.luogo))].map((id) => perId.get(id)).filter(Boolean);
    const perPosto = vis.reduce((m, v) => (m[v.luogo] = (m[v.luogo] || 0) + 1, m), {});
    const rec = (p ? p.recensioni : []).filter((r) => !r.nascosta);   // quelle nascoste da chi gestisce il sito non contano, come nel database
    return {
      posti: posti.length,
      recensioni: rec.length,
      lunghe: rec.filter((r) => r.lunga).length,
      zone: new Set(posti.map((x) => x.q || x.c)).size,
      ritorni: Math.max(0, ...Object.values(perPosto)),
      tipi: new Set(posti.filter((x) => x.t !== "altro").map((x) => x.t)).size,
      quartieriRoma: new Set(posti.filter((x) => x.c === "Roma" && x.q && x.q !== "Periferia").map((x) => x.q)).size,
    };
  }
  const fatte = (p) => new Set(((p && p.missioni) || []).filter((m) => m.fatta).map((m) => m.codice));
  const bonus = (c) => { const m = ((io.p && io.p.missioni) || []).find((x) => x.codice === c); return m ? m.bonus : 0; };
  function prossimaMissione() {
    const f = fatte(io.p), st = statistiche(io.p);
    return MISSIONI.filter((m) => !f.has(m.c)).map((m) => ({ ...m, ora: Math.min(m.v(st), m.n) })).sort((a, b) => b.ora / b.n - a.ora / a.n)[0];
  }

  // ---------- Dati pubblici: medie dei voti ----------
  async function caricaValutazioni() {
    const { data, error } = await sb.from("valutazioni").select("luogo,n,media");
    if (error) return;
    io.valutazioni = new Map((data || []).map((v) => [v.luogo, v]));   // «|| []»: una risposta vuota non deve fermare la pagina
    SNS.ridisegna();
  }

  // ---------- Sessione ----------
  async function caricaUtente(session) {
    io.utente = session ? session.user : null;
    io.guasto = false;
    io.profilo = null; io.p = null; io.recensiti = new Set(); io.oggi = new Set(); io.volte = new Map(); SNS.visitati = new Set();
    if (io.utente) {
      const { data, error } = await sb.from("profili").select("nickname,in_classifica,newsletter,creato,sospeso_dal,sospeso_motivo").eq("id", io.utente.id).maybeSingle();
      io.profilo = data || null;
      io.guasto = !!error;   // il profilo non si legge (rete, database): non è una registrazione mancante
      if (io.profilo) await caricaPunteggio();
    }
    aggiornaHud();
    if (SNS.accesso) SNS.accesso(!!io.profilo || io.guasto, !!io.profilo);   // elenco completo e mappa: solo a registrazione finita (se il profilo non si legge non si chiude fuori chi è entrato)
    SNS.ridisegna();
    if (io.utente && !io.profilo && !io.guasto) apriPlayer();
  }
  async function caricaPunteggio() {
    const { data, error } = await sb.rpc("mio_punteggio");
    if (error || !data) return;
    io.p = data;
    SNS.visitati = new Set(data.visite.map((v) => v.luogo));
    io.oggi = new Set(data.visite.filter((v) => v.giorno === oggiISO()).map((v) => v.luogo));
    io.volte = new Map(); data.visite.forEach((v) => io.volte.set(v.luogo, (io.volte.get(v.luogo) || 0) + 1));
    io.recensiti = new Set(data.recensioni.map((r) => r.luogo));
  }
  // I Coin si vedono in due punti: in cima alla pagina e, per chi è registrato, nella barra che resta sullo schermo mentre scorri i posti
  let mostrati = null, daFesteggiare = false;
  function aggiornaHud() {
    const punti = io.p ? io.p.punti : 0, cifre = pad(punti), zeri = cifre.length - String(punti).length;
    $("#nick").textContent = io.profilo ? `${io.profilo.nickname.toUpperCase()} · LIV ${io.p ? io.p.livello : 1}` : "OSPITE";
    $("#punti").innerHTML = (zeri ? `<i>${cifre.slice(0, zeri)}</i>` : "") + cifre.slice(zeri);   // gli zeri davanti restano, ma spenti: si legge il numero
    $("#punti-bar").textContent = punti;
    $("#coin-bar").hidden = !io.profilo;
    $("#apri-player").textContent = io.profilo ? "PLAYER" : "ACCEDI";
    $("#m-player-sotto").textContent = io.profilo ? "I tuoi Coin, le missioni, i tuoi posti" : "Accedi, guadagna Coin, scala la classifica";
    quiVicino();
    // «COME FUNZIONA» c'è solo per chi è registrato: porta alle regole, che stanno nel profilo
    const come = $("#coin-come"); come.innerHTML = io.profilo ? `COME FUNZIONA <span aria-hidden="true">›</span>` : ""; come.hidden = !io.profilo;
    $("#apri-coin").classList.toggle("dentro", !!io.profilo);
    $("#apri-coin").title = io.profilo ? "I tuoi Coin: tocca per vedere come si guadagnano" : "Coin: i punti del gioco. Accedi per guadagnarli";
    if (io.profilo && mostrati !== null && punti > mostrati) {   // sono saliti: un lampo sul contatore, quando la finestra del premio si chiude
      daFesteggiare = true;
      setTimeout(() => { if (!$("#dlg-premio").open) lampo(); }, 0);
    }
    mostrati = io.profilo ? punti : null;
  }
  function lampo() {
    if (!daFesteggiare) return;
    daFesteggiare = false;
    [$("#apri-coin"), $("#coin-bar")].forEach((e) => { e.classList.remove("su"); void e.offsetWidth; e.classList.add("su"); });
  }
  $("#dlg-premio").addEventListener("close", lampo);

  // ---------- Cosa aggiunge alle schede ----------
  SNS.extraScheda = (x) => {
    const v = io.valutazioni.get(x.id);
    const voto = v ? `<button class="link stelle" type="button" data-leggi="${esc(x.id)}" aria-expanded="false">★ ${String(v.media).replace(".", ",")} <span>· ${v.n} ${v.n === 1 ? "recensione" : "recensioni"}</span></button>` : "";
    let azioni;
    if (!io.profilo) azioni = `<button class="btn mini alt" type="button" data-accedi>Accedi e guadagna Coin</button>`;
    else {
      const volte = io.volte.get(x.id) || 0, visto = volte > 0, fatto = io.oggi.has(x.id);
      // +10 la prima volta, +2 per i cinque ritorni dopo (in giorni diversi), poi il check-in non vale più Coin: il pulsante non promette quello che non arriva
      const qui = !fatto && sonoQui(x);   // la posizione chiesta per «Vicino a me» dice che sei lì davanti: il pulsante si accende
      azioni = `<button class="btn mini${qui ? " qui" : ""}" type="button" data-checkin="${esc(x.id)}" ${fatto ? "disabled" : ""}>${fatto ? "Check-in fatto oggi" : (qui ? "Sei qui: " : "") + (!visto ? "Check-in +10 Coin" : volte <= 5 ? "Check-in +2 Coin" : "Check-in")}</button>` +
        (visto ? `<button class="btn mini alt" type="button" data-scrivi="${esc(x.id)}">${io.recensiti.has(x.id) ? "Modifica recensione" : "Recensisci +5 Coin"}</button>` : qui ? "" : `<small class="quando">quando sei lì</small>`);
    }
    return `${voto}<div class="conto-acts">${azioni}</div><div class="recensioni" id="rec-${esc(x.id)}" hidden></div>`;
  };

  // ---------- «Sei qui»: il check-in proposto sulla mappa ----------
  // Vale la posizione chiesta per «Vicino a me» (app.js la tiene solo sul telefono, in x.km): se un posto è a meno di 100 m
  // e oggi non ci hai già fatto check-in, sulla mappa compare una striscia che apre la sua scheda. Il check-in vero
  // richiede poi la posizione di quel momento: questo è solo un invito.
  const QUI_KM = 0.1;
  const sonoQui = (x) => x.km !== undefined && x.km <= QUI_KM;
  function quiVicino() {
    const b = $("#qui-vicino");
    if (!b) return;
    const x = io.profilo ? SNS.DATA.filter((y) => sonoQui(y) && !io.oggi.has(y.id)).sort((a, c) => a.km - c.km)[0] : null;
    b.hidden = !x;
    if (!x) return;
    const volte = io.volte.get(x.id) || 0;
    b.dataset.id = x.id;
    b.innerHTML = `<span>Sei da <b>${esc(x.n)}</b>?</span><span class="fai">Check-in${!volte ? " +10 Coin" : volte <= 5 ? " +2 Coin" : ""} ›</span>`;
  }
  SNS.posizioneNota = quiVicino;
  $("#qui-vicino").addEventListener("click", (e) => SNS.mostraScheda(e.currentTarget.dataset.id));

  // ---------- Schermata premio (dopo check-in e recensioni) ----------
  // Con «guida» (appena registrati) le righe non sono Coin presi ma il modo di prenderli, e al posto del totale c'è quanto vale il primo check-in
  function premio({ titolo: tit, sotto, righe, totale, livelloPrima, poi, guida }) {
    const p = io.p;
    const levelUp = p && p.livello > livelloPrima;
    const prossima = prossimaMissione();
    $("#premio-corpo").innerHTML = `
      <p class="premio-titolo" id="premio-t">${esc(tit)}</p>
      ${sotto ? `<p class="premio-sotto">${esc(sotto)}</p>` : ""}
      ${guida ? `<p class="premio-guida">Come si guadagnano i Coin</p><p class="premio-come">Vai in un posto e, quando sei lì (entro 100 m), tocca <b>Check-in</b> sulla sua scheda.</p>` : ""}
      <ul class="premio-righe">${righe.map(([pt, t, cls]) => `<li class="${cls || ""}"><b>+${pt}</b><span>${esc(t)}</span></li>`).join("")}</ul>
      ${guida ? `${p ? `<p class="premio-totale"><span>Il primo check-in vale</span><b class="num">${righe.reduce((s, r) => s + r[0], 0)}</b><span>Coin</span></p>` : ""}
          <p class="premio-come">Poi: +5 per una recensione, +2 quando torni, e le missioni. Tutte le regole: tocca <b>PLAYER</b>.</p>`
        : `<p class="premio-totale"><span>Totale</span><b class="num">+${totale}</b><span class="num">ora hai ${p ? p.punti : 0} Coin</span></p>`}
      ${levelUp ? `<div class="level-up"><b>LEVEL UP!</b><span>Livello ${p.livello} · ${esc(titolo(p.livello))}</span></div>` : ""}
      ${guida ? "" : prossima ? `<p class="premio-next"><span>Prossima missione</span><b>${esc(prossima.t)}</b> ${esc(prossima.d)} <span class="num">(${prossima.ora}/${prossima.n}) · +${bonus(prossima.c)}</span></p>` : `<p class="premio-next"><b>Tutte le missioni completate.</b> Sei una leggenda.</p>`}
      <div class="conto-acts">${(poi || []).map((a, i) => `<button class="btn ${i ? "alt" : ""}" type="button" data-poi="${i}">${esc(a[0])}</button>`).join("")}</div>`;
    $("#premio-corpo").querySelectorAll("[data-poi]").forEach((b) => b.addEventListener("click", () => { $("#dlg-premio").close(); const f = poi[+b.dataset.poi][1]; if (f) f(); }));
    $("#dlg-premio").showModal();
  }
  function righeMissioni(prima) {
    const ora = fatte(io.p);
    return MISSIONI.filter((m) => ora.has(m.c) && !prima.has(m.c)).map((m) => [bonus(m.c), `Missione compiuta: ${m.t}`, "missione"]);
  }

  // ---------- Check-in ----------
  function posizioneFresca() {
    return new Promise((ok, ko) => {
      if (!navigator.geolocation) return ko(new Error("Questo browser non condivide la posizione."));
      navigator.geolocation.getCurrentPosition(ok, () => ko(new Error("Serve la posizione per il check-in: consentila nelle impostazioni del browser.")),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    });
  }
  function devoInvitare(id, nuovoPosto) {
    if (io.recensiti.has(id) || !nuovoPosto) return false;
    const n = Number(memoria.get("sns-invito-recensione") || 0) + 1;
    const primoDiSempre = io.p && new Set(io.p.visite.map((v) => v.luogo)).size === 1;
    if (primoDiSempre || n >= OGNI_TOT) { memoria.set("sns-invito-recensione", "0"); return true; }
    memoria.set("sns-invito-recensione", String(n));
    return false;
  }
  async function checkin(id, bottone) {
    bottone.disabled = true;
    try {
      const pos = await posizioneFresca();
      const prima = { punti: io.p ? io.p.punti : 0, livello: io.p ? io.p.livello : 1, missioni: fatte(io.p), visti: new Set(SNS.visitati),
        zone: new Set([...SNS.visitati].map((v) => perId.get(v)).filter(Boolean).map((x) => x.q || x.c)) };
      const { data, error } = await sb.rpc("fai_checkin", { p_luogo: id, p_lat: pos.coords.latitude, p_lon: pos.coords.longitude });
      if (error) throw error;
      if (!data.ok) { toast(`Sei a ${data.metri} m da qui: per il check-in serve essere entro 100 m.`); bottone.disabled = false; return; }
      await caricaPunteggio();
      aggiornaHud(); SNS.ridisegna();   // aggiornaHud toglie anche la striscia «Sei da…?» di questo posto
      const x = perId.get(id), totale = io.p.punti - prima.punti;
      if (!data.nuovo) { toast("Check-in già fatto oggi qui."); return; }
      if (totale <= 0) { toast("Check-in fatto. Qui hai già preso tutti i Coin dei ritorni."); return; }
      const nuovoPosto = !prima.visti.has(id), zona = x.q || x.c;
      const righe = [];
      righe.push(nuovoPosto ? [10, "Posto nuovo"] : [2, "Bentornato: visita in un altro giorno"]);
      if (!prima.zone.has(zona)) righe.push([20, `${x.q ? "Quartiere" : "Località"} nuovo: ${zona}`]);
      righe.push(...righeMissioni(prima.missioni));
      const invito = devoInvitare(id, nuovoPosto);
      premio({
        titolo: "CHECK-IN!", sotto: `${x.n} · ${luogo(x)}`, righe, totale, livelloPrima: prima.livello,
        poi: invito ? [["Racconta com’è: fino a +15 Coin", () => apriRecensione(id)], ["Dopo"]] : [["Continua"]],
      });
    } catch (e) { toast(errore(e)); bottone.disabled = false; }
  }

  // ---------- Recensioni pubbliche ----------
  function recensioneHtml(r) {
    return `<article class="rec say">
      <header><b>${esc(r.nickname)}</b><span>${stelle(r.voto)} · ${fmtGiorno.format(new Date(r.creata))}</span></header>
      ${r.carattere ? `<p>${esc(r.carattere)}</p>` : ""}
      ${r.dritta ? `<p><span class="dritta">La dritta</span> ${esc(r.dritta)}</p>` : ""}
      ${r.etichette && r.etichette.length ? `<p class="etichette">${r.etichette.map((e) => `<span>${esc(e)}</span>`).join("")}</p>` : ""}
      ${io.profilo ? `<button class="link" type="button" data-segnala="${r.id}">Segnala</button>` : `<a href="termini.html#segnalazioni">Segnala</a>`}
    </article>`;
  }
  async function leggi(id, bottone) {
    const box = (bottone.closest(".card") && bottone.closest(".card").querySelector(".recensioni")) || document.getElementById("rec-" + id);   // anche la scheda nel fumetto della mappa ha il suo riquadro
    if (!box) return;
    if (!box.hidden) { box.hidden = true; bottone.setAttribute("aria-expanded", "false"); return; }
    box.hidden = false; bottone.setAttribute("aria-expanded", "true");
    box.innerHTML = `<small>Carico…</small>`;
    const { data, error } = await sb.from("recensioni_pubbliche").select("id,voto,carattere,dritta,etichette,creata,nickname").eq("luogo", id).order("creata", { ascending: false }).order("id", { ascending: false }).limit(30);
    if (error) { box.innerHTML = `<small class="errore">${esc(errore(error))}</small>`; return; }
    box.innerHTML = `<small class="nota-verifica">Solo recensioni di chi ha fatto check-in qui.</small>` + (data || []).map(recensioneHtml).join("");
  }

  // ---------- Scrivere una recensione, "stile nota" ----------
  async function apriRecensione(id) {
    const x = perId.get(id);
    let esistente = null;
    if (io.recensiti.has(id)) {
      const { data } = await sb.from("recensioni").select("voto,carattere,dritta,etichette,stato,nascosta_motivo").eq("luogo", id).maybeSingle();
      esistente = data;
    }
    const e = esistente || { voto: 0, carattere: "", dritta: "", etichette: [] };
    const nascosta = e.stato === "nascosta";
    $("#rec-corpo").innerHTML = `<p><b>${esc(x.n)}</b> · ${esc(luogo(x))}</p>
      ${nascosta ? `<div class="avviso-mod" role="status"><b>Questa recensione è nascosta</b>
        <small>Gli altri non la vedono e non ti vale Coin. Motivo: «${esc(e.nascosta_motivo || "non indicato")}».</small>
        <small>Puoi correggerla: resta nascosta finché non la ricontrolliamo. Se pensi che sia un errore, <a href="termini.html#segnalazioni">ecco come contestare</a>.</small></div>` : ""}
      <div class="esempio"><span>Come la dritta sul Goccetto</span>«Un po’ radical (apprezzato a volte), aperitivo tipico del centro in piedi. Puoi prendere bottiglie, lasciargliele e farti refillare ogni volta.»</div>
      <form class="form" id="f-rec">
        <fieldset class="voto-stelle"><legend>Voto</legend>
          ${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" name="voto" value="${n}" ${e.voto === n ? "checked" : ""} required><span aria-hidden="true">★</span><span class="sr">${n} su 5</span></label>`).join("")}
        </fieldset>
        <label class="riga">Com’è, in poche parole<input type="text" id="r-carattere" maxlength="120" value="${esc(e.carattere)}" placeholder="es. un po’ radical, ma ci torni volentieri"></label>
        <label class="riga">La dritta<textarea id="r-dritta" maxlength="400" rows="3" placeholder="es. prendi una bottiglia, lasciala lì e la volta dopo te la riempiono">${esc(e.dritta)}</textarea></label>
        <fieldset><legend>Etichette (fino a 3)</legend><div class="chips-et">${ETICHETTE.map((t) => `<label class="et"><input type="checkbox" value="${esc(t)}" ${e.etichette.includes(t) ? "checked" : ""}><span>${esc(t)}</span></label>`).join("")}</div></fieldset>
        <small id="r-conta"></small>
        <small>È pubblica col tuo nickname. Racconta solo la tua esperienza: niente insulti, niente dati di altre persone, niente recensioni del tuo locale o di concorrenti. <a href="termini.html#recensioni">Regole</a></small>
        <p class="errore" id="r-err" hidden></p>
        <div class="conto-acts"><button class="btn" type="submit">${nascosta ? "Salva la correzione" : esistente ? "Aggiorna" : "Pubblica"}</button>${esistente ? `<button class="btn rosso" type="button" id="r-elimina">${nascosta ? "Cancella il testo" : "Elimina la mia recensione"}</button>` : ""}</div>
      </form>`;
    const car = $("#r-carattere"), dri = $("#r-dritta"), conta = $("#r-conta");
    const aggiornaConta = () => { const n = car.value.trim().length + dri.value.trim().length; conta.textContent = n >= 80 ? "Com’è + dritta: bonus +10 sbloccato ✓" : `Com’è + dritta: ${n}/80 caratteri per il bonus +10`; };
    car.addEventListener("input", aggiornaConta); dri.addEventListener("input", aggiornaConta); aggiornaConta();
    const box = $("#rec-corpo .chips-et");
    box.addEventListener("change", () => {
      const sel = box.querySelectorAll("input:checked");
      box.querySelectorAll("input:not(:checked)").forEach((i) => { i.disabled = sel.length >= 3; });
    });
    box.dispatchEvent(new Event("change"));
    $("#f-rec").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const prima = { punti: io.p.punti, livello: io.p.livello, missioni: fatte(io.p), nuova: !io.recensiti.has(id), lunga: (io.p.recensioni.find((r) => r.luogo === id) || {}).lunga };
      const voto = Number(($("#f-rec input[name=voto]:checked") || {}).value);
      const etichette = [...box.querySelectorAll("input:checked")].map((i) => i.value);
      const { data: esito, error } = await sb.rpc("scrivi_recensione", { p_luogo: id, p_voto: voto, p_carattere: car.value, p_dritta: dri.value, p_etichette: etichette });
      if (error) { const p = $("#r-err"); p.textContent = errore(error); p.hidden = false; return; }
      await caricaPunteggio(); await caricaValutazioni();
      aggiornaHud(); SNS.ridisegna();
      $("#dlg-recensione").close();
      if (esito && esito.nascosta) { toast("Salvata. Resta nascosta finché non la ricontrolliamo."); return; }
      const totale = io.p.punti - prima.punti;
      if (totale <= 0) { toast("Recensione aggiornata."); return; }
      const ora = io.p.recensioni.find((r) => r.luogo === id) || {};
      const righe = [];
      if (prima.nuova) righe.push([5, "Recensione"]);
      if (ora.lunga && !prima.lunga) righe.push([10, "Com’è + dritta"]);
      righe.push(...righeMissioni(prima.missioni));
      premio({ titolo: "RECENSIONE!", sotto: `${x.n} · grazie della dritta`, righe, totale, livelloPrima: prima.livello, poi: [["Continua"]] });
    });
    const el = $("#r-elimina");
    if (el) el.addEventListener("click", async () => {
      const { data: esito, error } = await sb.rpc("elimina_recensione", { p_luogo: id });
      if (error) return toast(errore(error));
      await caricaPunteggio(); await caricaValutazioni();
      $("#dlg-recensione").close(); aggiornaHud(); SNS.ridisegna();
      toast(esito && esito.nascosta ? "Testo cancellato. La recensione resta nascosta." : "Recensione eliminata.");
    });
    if (!$("#dlg-recensione").open) $("#dlg-recensione").showModal();
  }

  function apriSegnala(idRecensione) {
    $("#seg-corpo").innerHTML = `<form class="form" id="f-seg">
      <label class="riga">Perché la segnali?<select id="s-motivo" required><option value="">Scegli…</option>
        <option value="falsa">Falsa o non basata su una visita</option><option value="offensiva">Offensiva o discriminatoria</option>
        <option value="dati_personali">Contiene dati personali</option><option value="spam">Spam o pubblicità</option>
        <option value="illegale">Contenuto illegale</option><option value="altro">Altro</option></select></label>
      <label class="riga">Dettagli (facoltativi)<textarea id="s-dett" maxlength="500" rows="4"></textarea></label>
      <small>La esaminiamo e decidiamo se rimuoverla, secondo i <a href="termini.html#segnalazioni">termini d’uso</a>.</small>
      <p class="errore" id="s-err" hidden></p>
      <div class="conto-acts"><button class="btn" type="submit">Invia segnalazione</button></div></form>`;
    $("#f-seg").addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await sb.from("segnalazioni").insert({ recensione: idRecensione, segnalante: io.utente.id, motivo: $("#s-motivo").value, dettagli: $("#s-dett").value.trim() || null });
      if (error) { const p = $("#s-err"); p.textContent = /duplicate|unique/i.test(error.message) ? "Hai già segnalato questa recensione." : errore(error); p.hidden = false; return; }
      $("#dlg-segnala").close(); toast("Segnalazione inviata. Grazie.");
    });
    $("#dlg-segnala").showModal();
  }

  // ---------- Player: accesso, registrazione, profilo ----------
  function apriPlayer() { if (!io.utente && SNS.accessoAperto) SNS.accessoAperto(); disegnaPlayer(); const d = $("#player"); if (!d.open) d.showModal(); d.scrollTop = 0; }   // si apre dall'inizio: nome, livello e Coin
  SNS.accedi = apriPlayer;   // lo usa il muro di app.js («ACCEDI» in fondo all'elenco e sopra la mappa)
  function disegnaPlayer() {
    const corpo = $("#player-corpo");
    if (!io.utente) return disegnaAccesso(corpo);
    if (!io.profilo && io.guasto) {   // l'accesso c'è, ma il profilo non si è letto: non si propone di registrarsi da capo
      corpo.innerHTML = `<p>Non riesco a leggere il tuo profilo: forse la rete è lenta.</p><div class="conto-acts"><button class="btn" type="button" id="g-riprova">Riprova</button></div>`;
      $("#g-riprova").addEventListener("click", async () => { await caricaUtente((await sb.auth.getSession()).data.session); disegnaPlayer(); });
      return;
    }
    if (!io.profilo) return disegnaRegistrazione(corpo);
    disegnaProfilo(corpo);
  }

  function disegnaAccesso(corpo, email = "") {
    corpo.innerHTML = `<p>Entra o crea l’account con la tua email: ti mandiamo un codice, niente password.</p>
      <form class="form" id="f-email">
        <label class="riga">Email<input type="email" id="a-email" required autocomplete="email" value="${esc(email)}"></label>
        <small>L’email serve per farti entrare: gli altri giocatori non la vedono. Dettagli nell’<a href="privacy.html">informativa privacy</a>.</small>
        <p class="errore" id="a-err" hidden></p>
        <div class="conto-acts"><button class="btn" type="submit">Mandami il codice</button></div>
      </form>`;
    $("#f-email").addEventListener("submit", async (e) => {
      e.preventDefault();
      const em = $("#a-email").value.trim();
      const qui = location.href.split("#")[0].split("?")[0];   // il link nell'email riporta qui; in prova si tiene ?conto=prova, altrimenti il sito si aprirebbe senza account
      const { error } = await sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true, emailRedirectTo: C.conto === "prova" ? qui + "?conto=prova" : qui } });
      if (error) { const p = $("#a-err"); p.textContent = errore(error); p.hidden = false; return; }
      disegnaCodice(corpo, em);
    });
  }
  function disegnaCodice(corpo, email) {
    corpo.innerHTML = `<p>Ti abbiamo scritto a <b>${esc(email)}</b>. Scrivi qui il codice che trovi nell’email.</p>
      <form class="form" id="f-codice">
        <label class="riga">Codice<input type="text" id="a-codice" required inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>
        <small>Non arriva? Guarda nello spam. Se dopo un minuto non c’è, torna indietro e chiedine un altro.</small>
        <p class="errore" id="c-err" hidden></p>
        <div class="conto-acts"><button class="btn" type="submit">Entra</button><button class="btn alt" type="button" id="c-indietro">Indietro</button></div>
      </form>`;
    $("#c-indietro").addEventListener("click", () => disegnaAccesso(corpo, email));
    $("#f-codice").addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.verifyOtp({ email, token: $("#a-codice").value.trim(), type: "email" });
      if (error) { const p = $("#c-err"); p.textContent = "Codice sbagliato o scaduto: ricontrolla le cifre, oppure torna indietro e chiedine un altro."; p.hidden = false; }
    });
  }
  function disegnaRegistrazione(corpo) {
    corpo.innerHTML = `<p>Ultimo passo: scegli il tuo nickname. È il nome che gli altri vedono accanto alle tue recensioni.</p>
      <form class="form" id="f-reg">
        <label class="riga">Nickname<input type="text" id="g-nick" required minlength="3" maxlength="20" pattern="[A-Za-z0-9_.\\-]{3,20}" autocomplete="nickname"><small>Da 3 a 20 caratteri: lettere senza accenti, numeri, punto e trattino. È pubblico: non usare nome e cognome.</small></label>
        <label class="spunta"><input type="checkbox" id="g-eta" required><span>Ho almeno 14 anni.</span></label>
        <label class="spunta"><input type="checkbox" id="g-termini" required><span>Accetto i <a href="termini.html" target="_blank" rel="noopener">termini d’uso</a> e ho letto l’<a href="privacy.html" target="_blank" rel="noopener">informativa privacy</a>.</span></label>
        <small>Le prossime due sono facoltative: puoi cambiare idea quando vuoi, dal profilo.</small>
        <label class="spunta"><input type="checkbox" id="g-classifica"><span>Voglio comparire nella classifica pubblica con nickname e Coin.</span></label>
        <label class="spunta"><input type="checkbox" id="g-news"><span>${esc(NOVITA)}</span></label>
        <p class="errore" id="g-err" hidden></p>
        <div class="conto-acts"><button class="btn" type="submit">Crea l’account</button><button class="btn alt" type="button" id="g-esci">Annulla ed esci</button></div>
      </form>`;
    $("#g-esci").addEventListener("click", () => sb.auth.signOut());
    $("#f-reg").addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await sb.from("profili").insert({
        id: io.utente.id, nickname: $("#g-nick").value.trim(), eta_confermata: $("#g-eta").checked,
        in_classifica: $("#g-classifica").checked, termini_versione: C.versioneTermini || "1.0", privacy_versione: C.versionePrivacy || "1.0",
        ...($("#g-news").checked ? { newsletter: true, newsletter_testo: NOVITA } : {}),   // senza la casella non si manda niente: nel database resta «no»
      });
      if (error) { const p = $("#g-err"); p.textContent = /duplicate|unique/i.test(error.message) ? "Nickname già preso: provane un altro." : errore(error); p.hidden = false; return; }
      await caricaUtente((await sb.auth.getSession()).data.session);
      $("#player").close();
      premio({
        titolo: "PLAYER 1 PRONTO", sotto: `Benvenuto, ${io.profilo.nickname}. Livello 1 · ${titolo(1)}`, totale: 0, livelloPrima: 1, guida: true,
        righe: [[10, "Posto nuovo"], [20, "Quartiere o località nuovi"], ...(bonus("primo_passo") ? [[bonus("primo_passo"), "Missione «Primo passo»", "missione"]] : [])],
        poi: [["Vicino a me: trova un posto qui intorno", () => SNS.start()], ["Dopo"]],
      });
    });
  }

  // Quale schermata di PLAYER si vede: "casa" o una delle sezioni. Ogni volta si riparte dall'alto, e la tastiera segue
  function vistaPlayer(quale) {
    const viste = [...document.querySelectorAll("#player-corpo .pl-vista")], id = quale === "casa" ? "pl-casa" : "d-" + quale;
    if (!viste.some((v) => v.id === id)) return;
    const prima = viste.find((v) => !v.hidden);
    viste.forEach((v) => { v.hidden = v.id !== id; });
    $("#player").scrollTop = 0;
    const fuoco = quale === "casa" ? (prima && $(`#pl-casa .pl-menu [data-pl="${prima.id.slice(2)}"]`)) || $("#p-nick") : $(`#${id} .pl-titolo`);
    if (fuoco && fuoco.focus) fuoco.focus({ preventScroll: true });
  }
  // La tua posizione, con la stessa regola della pagina della classifica: conta chi ha almeno un Coin, e a pari Coin si è pari
  async function posizioneInClassifica() {
    const n = $("#p-pos"), sotto = $("#p-pos-sotto");
    if (!n) return;
    const freccia = ` <i aria-hidden="true">›</i>`, miei = io.p ? io.p.punti : 0;
    const scrivi = (num, testo) => { if ($("#p-pos") !== n) return; n.textContent = num; sotto.innerHTML = esc(testo) + freccia; };
    if (io.profilo.sospeso_dal || !io.profilo.in_classifica) return scrivi("–", "Non compari: guarda");
    if (!miei) return scrivi("–", "Entri al primo Coin");
    let righe = null;
    try { const { data, error } = await sb.rpc("classifica"); if (!error && Array.isArray(data)) righe = data.filter((r) => r.punti > 0); } catch (e) { /* resta il pulsante semplice */ }
    if (!righe) return scrivi("›", "Guarda la classifica");
    if (!righe.some((r) => r.nickname === io.profilo.nickname)) return scrivi("50+", "Guarda la classifica");
    scrivi(`${1 + righe.filter((r) => r.punti > miei).length}°`, `su ${righe.length} ${righe.length === 1 ? "giocatore" : "giocatori"}`);
  }

  async function disegnaProfilo(corpo) {
    const p = io.p || { punti: 0, livello: 1, visite: [], recensioni: [], missioni: [] };
    const nelLivello = p.punti % 100, st = statistiche(p), f = fatte(p), prossima = prossimaMissione();
    // Decisioni di chi gestisce il sito che riguardano questa persona: le legge qui, con il motivo
    const nascoste = p.recensioni.filter((r) => r.nascosta && perId.get(r.luogo));
    const moderazione = (io.profilo.sospeso_dal ? `<div class="avviso-mod" role="status" id="p-sospeso"><b>Account sospeso</b>
        <small>Non puoi scrivere recensioni, quelle che hai scritto non si vedono e non compari in classifica. Motivo: «${esc(io.profilo.sospeso_motivo || "non indicato")}».</small>
        <small>Pensi che sia un errore? <a href="termini.html#segnalazioni">Ecco come contestare</a>.</small></div>` : "")
      + (nascoste.length ? `<div class="avviso-mod" role="status" id="p-nascoste"><b>${nascoste.length === 1 ? "Una tua recensione è nascosta" : `${nascoste.length} tue recensioni sono nascoste`}</b>
        <ul>${nascoste.map((r) => `<li><button class="link" type="button" data-correggi="${esc(r.luogo)}">${esc(perId.get(r.luogo).n)}</button>: «${esc(r.motivo || "motivo non indicato")}»</li>`).join("")}</ul>
        <small>${nascoste.length === 1 ? "Gli altri non la vedono e non ti vale Coin. Tocca il nome per correggerla" : "Gli altri non le vedono e non ti valgono Coin. Tocca un nome per correggerla"}; se pensi che sia un errore, <a href="termini.html#segnalazioni">ecco come contestare</a>.</small></div>` : "");
    // PLAYER è fatto di schermate, una alla volta: la prima dice chi sei, quanti Coin hai, dove sei in classifica e che cosa fare ora;
    // missioni, regole, posti e impostazioni hanno ciascuna la sua, con «Indietro». Sono tutte nella pagina: se ne vede una sola.
    const daRaccontare = [...new Set(p.visite.map((v) => v.luogo))].find((id) => perId.get(id) && !io.recensiti.has(id));
    const scrivi = prossima && (prossima.c === "dimmi_come" || prossima.c === "critico") && daRaccontare && !io.profilo.sospeso_dal;
    const primo = !st.posti ? 30 + bonus("primo_passo") : 0;   // posto nuovo + quartiere nuovo + la prima missione
    const mossa = `<section class="mossa" id="p-mossa" aria-labelledby="p-mossa-t">
        <h3 id="p-mossa-t">Cosa fare ora</h3>
        ${prossima ? `<p class="mossa-cosa"><b>${esc(prossima.d)}</b><span class="num">+${primo || bonus(prossima.c)} Coin</span></p>
          ${primo ? `<small class="mossa-come">Quando sei nel posto, apri la sua scheda e tocca <b>Check-in</b>.</small>` : `<small class="mossa-come">Missione «${esc(prossima.t)}»${prossima.n > 1 ? ` · sei a ${prossima.ora} su ${prossima.n}` : ""}</small>`}`
          : `<p class="mossa-cosa"><b>Missioni finite: sei una leggenda.</b></p>`}
        <div class="conto-acts">${scrivi ? `<button class="btn" type="button" id="p-scrivi" data-id="${esc(daRaccontare)}">Racconta ${esc(perId.get(daRaccontare).n)}</button>` : `<button class="btn" type="button" id="p-start">Trova un posto vicino a me</button>`}</div>
      </section>`;
    const voce = (dove, nome, sotto) => `<button type="button" data-pl="${dove}"><span><b>${nome}</b><small>${sotto}</small></span><i aria-hidden="true">›</i></button>`;
    corpo.innerHTML = `<div class="pl-vista" id="pl-casa">${moderazione}
      <p class="titolo-liv pl-chi"><b id="p-nick">${esc(io.profilo.nickname)}</b><span>Livello ${p.livello} · ${esc(titolo(p.livello))}</span></p>
      <div class="pl-due">
        <button class="pl-tessera" type="button" data-pl="regole" id="p-tessera-coin"><span class="pl-et">I tuoi Coin</span><b class="num" id="p-coin">${p.punti}</b>
          <span class="barra-liv"><i id="barra"></i></span><small>${100 - nelLivello} al livello ${p.livello + 1} <i aria-hidden="true">›</i></small></button>
        <a class="pl-tessera" id="p-vai-classifica" href="${PAGINA_CLASSIFICA}"><span class="pl-et">Classifica</span><b class="num" id="p-pos">…</b>
          <small id="p-pos-sotto">Guarda la classifica <i aria-hidden="true">›</i></small></a>
      </div>
      ${mossa}
      <nav class="pl-menu" aria-label="Il tuo profilo">
        ${voce("missioni", "Missioni", `${f.size} su ${MISSIONI.length} fatte`)}
        ${voce("regole", "Come si guadagnano i Coin", "Check-in, recensioni, missioni")}
        ${voce("posti", "I miei posti", `${st.posti} ${st.posti === 1 ? "posto" : "posti"} · ${st.recensioni} ${st.recensioni === 1 ? "recensione" : "recensioni"}`)}
        ${voce("impostazioni", "Impostazioni e dati", "Classifica, email, account")}
      </nav>
      <div class="conto-acts"><button class="btn alt mini" type="button" id="p-esci">Esci</button></div></div>
      <section class="pl-vista" id="d-missioni" hidden><button class="pl-indietro" type="button" data-pl="casa"><span aria-hidden="true">◀</span> Indietro</button><h3 class="pl-titolo" tabindex="-1">Missioni · ${f.size} su ${MISSIONI.length}</h3><ul class="missioni">${MISSIONI.map((m) => {
        const ora = Math.min(m.v(st), m.n), ok = f.has(m.c);
        return `<li class="${ok ? "ok" : ""}"><div><b>${ok ? "★" : "☆"} ${esc(m.t)}</b><span class="num">${ok ? "fatta · " : ""}+${bonus(m.c)}</span></div><small>${esc(m.d)}${ok || m.n === 1 ? "" : ` · ${ora} su ${m.n}`}</small>${ok ? "" : `<div class="barra-mis"><i data-perc="${Math.round(ora / m.n * 100)}"></i></div>`}</li>`;
      }).join("")}</ul></section>
      <section class="pl-vista" id="d-regole" hidden><button class="pl-indietro" type="button" data-pl="casa"><span aria-hidden="true">◀</span> Indietro</button><h3 class="pl-titolo" tabindex="-1">Come si guadagnano i Coin</h3><div class="coin-regole">${regoleCoin(true)}</div></section>
      <section class="pl-vista" id="d-posti" hidden><button class="pl-indietro" type="button" data-pl="casa"><span aria-hidden="true">◀</span> Indietro</button><h3 class="pl-titolo" tabindex="-1">I miei posti · ${st.posti}</h3><ul class="regole">${[...new Set(p.visite.map((v) => v.luogo))].map((id) => { const x = perId.get(id); return x ? `<li><button class="link" type="button" data-vai="${esc(id)}">${esc(x.n)}</button>${io.recensiti.has(id) ? " ✓ recensito" : ""}</li>` : ""; }).join("") || "<li>Nessun check-in, per ora.</li>"}</ul></section>
      <section class="pl-vista" id="d-impostazioni" hidden><button class="pl-indietro" type="button" data-pl="casa"><span aria-hidden="true">◀</span> Indietro</button><h3 class="pl-titolo" tabindex="-1">Impostazioni e dati</h3><div class="form pl-impostazioni">
        <h3>Classifica</h3>
        <label class="spunta"><input type="checkbox" id="p-classifica" ${io.profilo.in_classifica ? "checked" : ""}><span>Mostrami in classifica (nickname e Coin sono visibili a tutti)</span></label>
        <h3>Novità per email</h3>
        <label class="spunta"><input type="checkbox" id="p-news" ${io.profilo.newsletter ? "checked" : ""}><span>${esc(NOVITA)}</span></label>
        <h3>I miei dati</h3>
        <small>Puoi scaricare tutto ciò che sappiamo di te (email, profilo, visite, recensioni, segnalazioni).</small>
        <div class="conto-acts"><button class="btn alt" type="button" id="p-esporta">Esporta i miei dati</button></div>
        <textarea class="esporta" id="p-json" readonly hidden></textarea><a id="p-scarica" hidden download="scusa-non-stasera-dati.json">Scarica il file</a>
        <div class="pericolo"><b>Elimina l’account</b><small>Cancella subito email, profilo, Coin, visite e recensioni. Non si può annullare. Scrivi ELIMINA per confermare.</small>
          <input type="text" id="p-conferma" autocomplete="off" aria-label="Scrivi ELIMINA per confermare">
          <div class="conto-acts"><button class="btn rosso" type="button" id="p-elimina" disabled>Elimina definitivamente</button></div></div>
      </div></section>`;
    corpo.querySelectorAll("[data-pl]").forEach((b) => b.addEventListener("click", () => vistaPlayer(b.dataset.pl)));
    posizioneInClassifica();
    $("#barra").style.width = `${nelLivello}%`;
    corpo.querySelectorAll(".barra-mis i").forEach((i) => { i.style.width = `${i.dataset.perc}%`; });
    const ps = $("#p-start");
    if (ps) ps.addEventListener("click", () => { $("#player").close(); SNS.start(); });
    const pr = $("#p-scrivi");
    if (pr) pr.addEventListener("click", () => { $("#player").close(); apriRecensione(pr.dataset.id); });
    $("#p-esci").addEventListener("click", async () => { await sb.auth.signOut(); $("#player").close(); toast("Sei uscito."); });
    $("#p-classifica").addEventListener("change", async (e) => {
      const { error } = await sb.from("profili").update({ in_classifica: e.target.checked }).eq("id", io.utente.id);
      if (error) { toast(errore(error)); e.target.checked = !e.target.checked; return; }
      io.profilo.in_classifica = e.target.checked;
      posizioneInClassifica();
      toast(e.target.checked ? "Sei in classifica." : "Non compari più in classifica.");
    });
    $("#p-news").addEventListener("change", async (e) => {
      const si = e.target.checked;
      const { error } = await sb.from("profili").update(si ? { newsletter: true, newsletter_testo: NOVITA } : { newsletter: false }).eq("id", io.utente.id);
      if (error) { toast(errore(error)); e.target.checked = !si; return; }
      io.profilo.newsletter = si;
      toast(si ? "Fatto: riceverai le novità per email." : "Fatto: non ti scriveremo più le novità.");
    });
    corpo.querySelectorAll("[data-vai]").forEach((b) => b.addEventListener("click", () => { $("#player").close(); SNS.mostraScheda(b.dataset.vai); }));
    corpo.querySelectorAll("[data-correggi]").forEach((b) => b.addEventListener("click", () => { $("#player").close(); apriRecensione(b.dataset.correggi); }));
    $("#p-esporta").addEventListener("click", async () => {
      const { data, error } = await sb.rpc("esporta_dati");
      if (error) return toast(errore(error));
      const testo = JSON.stringify(data, null, 2);
      const ta = $("#p-json"); ta.value = testo; ta.hidden = false;
      const a = $("#p-scarica"); a.href = URL.createObjectURL(new Blob([testo], { type: "application/json" })); a.hidden = false;
    });
    const conferma = $("#p-conferma"), elimina = $("#p-elimina");
    conferma.addEventListener("input", () => { elimina.disabled = conferma.value.trim() !== "ELIMINA"; });
    elimina.addEventListener("click", async () => {
      elimina.disabled = true;
      const { error } = await sb.rpc("elimina_account");
      if (error) { toast(errore(error)); elimina.disabled = false; return; }
      memoria.set("sns-invito-recensione", null);
      await sb.auth.signOut(); $("#player").close(); toast("Account eliminato. Ciao!");
    });
  }
  // ---------- Eventi ----------
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-accedi],[data-checkin],[data-scrivi],[data-leggi],[data-segnala]");
    if (!t) return;
    if (t.matches("[data-accedi]")) return apriPlayer();
    if (t.matches("[data-checkin]")) return checkin(t.dataset.checkin, t);
    if (t.matches("[data-scrivi]")) return apriRecensione(t.dataset.scrivi);
    if (t.matches("[data-leggi]")) return leggi(t.dataset.leggi, t);
    if (t.matches("[data-segnala]")) return apriSegnala(Number(t.dataset.segnala));
  });
  $("#apri-player").addEventListener("click", apriPlayer);
  // Toccando il contatore si arriva alla spiegazione: il profilo, aperto sulle regole (chi non è entrato trova l'accesso)
  const apriCoin = () => { apriPlayer(); if ($("#d-regole")) vistaPlayer("regole"); };
  $("#apri-coin").addEventListener("click", apriCoin);
  $("#coin-bar").addEventListener("click", apriCoin);
  $("#m-player").addEventListener("click", apriPlayer);
  $("#m-classifica").addEventListener("click", () => { location.href = PAGINA_CLASSIFICA; });

  sb.auth.onAuthStateChange((evento, session) => {
    // Non bloccare il client dentro il callback: rimanda il caricamento.
    setTimeout(() => { caricaUtente(session).then(() => { if ($("#player").open) disegnaPlayer(); }); }, 0);
  });
  caricaValutazioni();
})();
