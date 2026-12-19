// Scusa, non stasera — la pagina della classifica (classifica.html).
// È pubblica: la vede anche chi non ha un account. Ci compare solo chi l'ha scelto (profili.in_classifica), come promettono
// la casella al momento della registrazione («nickname e Coin sono visibili a tutti») e privacy.html («classifica pubblica»).
// I dati arrivano dalla funzione public.classifica() del database: nickname, Coin e livello dei primi 50, nient'altro.
// La pagina legge e basta: non scrive nel database e non conta niente.
// Chi ha fatto l'accesso nel gioco, su questo browser, ha la stessa sessione qui ("sns-sessione"): la sua riga si accende.
(function () {
  "use strict";
  const C = window.SNS_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Gli stessi titoli di js/conto.js (la prova dei Coin controlla che restino uguali)
  const TITOLI = ["Turista per caso", "Passante", "Buongustaio", "Habitué", "Oste ad honorem", "Guida del quartiere", "Leggenda di Roma"];
  const titolo = (liv) => TITOLI[Math.min(Math.max(1, Number(liv) || 1), TITOLI.length) - 1];
  const POCHI = 10;   // sotto questo numero di giocatori la classifica si presenta come «appena aperta»
  const stato = $("#cl-stato"), tu = $("#cl-tu"), lista = $("#cl-lista"), invito = $("#cl-invito");
  // Gli account accesi, con la stessa regola di js/app.js: conto: true per tutti, "prova" solo con ?conto=prova nell'indirizzo
  const PROVA = C.conto === "prova";
  const ACCESI = !!(C.supabaseUrl && C.supabaseKey) && (PROVA ? /[?&]conto=prova(&|$)/.test(location.search) : C.conto !== false);
  const GIOCO = "index.html" + (PROVA ? "?conto=prova" : "");
  document.querySelectorAll('a[href="index.html"]').forEach((a) => { a.href = GIOCO; });

  if (!ACCESI || !window.supabase) {
    stato.textContent = "La classifica non è attiva in questo momento.";
    return;
  }
  const sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "pkce", storageKey: "sns-sessione" },
  });

  // I Coin come nel gioco: sei cifre, con gli zeri davanti spenti. Chi legge con lo screen reader sente solo il numero.
  const coin = (n) => {
    const c = String(n).padStart(6, "0"), z = c.length - String(n).length;
    return `<span aria-hidden="true">${z ? `<i>${c.slice(0, z)}</i>` : ""}${c.slice(z)}</span><span class="sr">${n} Coin</span>`;
  };

  // Chi sei, se hai fatto l'accesso: nickname e scelta sulla classifica. Senza accesso, o se qualcosa va storto: nessuno.
  async function chiSei() {
    try {
      const { data } = await sb.auth.getSession();
      const u = data && data.session && data.session.user;
      if (!u) return null;
      const { data: p, error } = await sb.from("profili").select("nickname,in_classifica,sospeso_dal").eq("id", u.id).maybeSingle();
      return error || !p ? null : { nickname: p.nickname, dentro: p.in_classifica, sospeso: !!p.sospeso_dal };
    } catch (e) { return null; }
  }
  // I tuoi Coin, solo se non sei in elenco (altrimenti sono già nella tua riga)
  async function mieiCoin() {
    try { const { data, error } = await sb.rpc("mio_punteggio"); return error || !data ? null : data.punti; } catch (e) { return null; }
  }

  function guasto() {
    lista.hidden = true; tu.hidden = true; invito.hidden = true;
    stato.hidden = false;
    stato.innerHTML = `La classifica non si carica in questo momento. <button class="btn mini" type="button" id="cl-riprova">RIPROVA</button>`;
    $("#cl-riprova").addEventListener("click", carica);
  }

  async function carica() {
    stato.hidden = false; stato.textContent = "Carico la classifica…";
    let righe, io;
    try {
      const [cl, chi] = await Promise.all([sb.rpc("classifica"), chiSei()]);
      if (cl.error || !Array.isArray(cl.data)) return guasto();
      righe = cl.data; io = chi;
    } catch (e) { return guasto(); }

    const mia = io ? righe.findIndex((r) => r.nickname === io.nickname) : -1;
    lista.innerHTML = righe.map((r, i) => `<li${i === mia ? ' class="mia"' : ""}>
      <span class="pos">${i + 1}</span>
      <span class="chi"><span class="nome"><b>${esc(r.nickname)}</b>${i === mia ? '<span class="tu-tag">TU</span>' : ""}</span>
        <small>LIV ${Number(r.livello) || 1} · ${esc(titolo(r.livello))}</small></span>
      <span class="punti num">${coin(Number(r.punti) || 0)}</span></li>`).join("");
    lista.hidden = !righe.length;
    stato.hidden = !!righe.length;
    if (!righe.length) stato.textContent = "Ancora nessuno in classifica: il primo posto è libero.";

    // La tua situazione, se hai fatto l'accesso
    tu.hidden = true;
    if (io && !io.sospeso) {
      // «1°» qualche lettore di schermo lo legge «1 grado»: per loro la stessa frase, scritta per esteso
      if (mia >= 0) tu.innerHTML = `<b><span aria-hidden="true">Sei ${mia + 1}° su ${righe.length}</span><span class="sr">Sei in posizione ${mia + 1} su ${righe.length}.</span></b> Ogni posto nuovo in cui fai check-in vale almeno 10 Coin.`;
      else {
        const p = await mieiCoin(), quanti = p === null ? "" : ` Hai ${p} Coin.`;
        tu.innerHTML = io.dentro
          ? `<b>Non sei tra i primi ${righe.length}<span class="sr">.</span></b>${quanti} Ogni posto nuovo in cui fai check-in vale almeno 10 Coin.`
          : `<b>Non compari in classifica<span class="sr">.</span></b>${quanti} Se vuoi comparire, nel gioco apri PLAYER e poi «Impostazioni e dati».`;
      }
      tu.hidden = false;
    }

    // L'invito: a chi non ha un account sempre; a chi ce l'ha solo finché i giocatori sono pochi
    const pochi = righe.length < POCHI;
    invito.hidden = true;
    if (!io) {
      invito.innerHTML = `<b>${pochi ? "Classifica appena aperta: bastano pochi check-in per salire sul podio." : "Vuoi comparire anche tu?"}</b>
        <a class="btn" href="${GIOCO}">ENTRA E GIOCA</a>
        <small>Nel gioco tocca PLAYER: si entra con un codice che arriva per email. Comparire in classifica è una scelta.</small>`;
      invito.hidden = false;
    } else if (pochi) {
      invito.innerHTML = `<b>Classifica appena aperta: bastano pochi check-in per salire sul podio.</b>
        <a class="btn" href="${GIOCO}">TORNA AL GIOCO</a>`;
      invito.hidden = false;
    }
  }

  carica();
})();
