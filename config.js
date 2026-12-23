// Configurazione di "Scusa, non stasera".
// Account, punti e recensioni si attivano solo quando questi due valori sono compilati.
// Prendili da Supabase → Project Settings → API:
//   supabaseUrl  = "Project URL"            (es. https://abcdefghijkl.supabase.co)
//   supabaseKey  = chiave "anon" / "public" (è pensata per stare nel browser: la sicurezza
//                  la fanno le regole del database in supabase/schema.sql)
// NON inserire MAI qui la chiave "service_role": darebbe accesso a tutto il database.
window.SNS_CONFIG = {
  supabaseUrl: "https://swjaorxphkfigqwgonqq.supabase.co",
  supabaseKey: "sb_publishable_3EsKTwbvVzq_pFRbQ6WFdg_l8wpWMd9",
  // Con il database acceso si possono tenere separati i due usi:
  //   conto: false       → niente account, Coin e recensioni (restano solo i contatori)
  //   conto: "prova"     → account accesi solo per chi apre il sito con ?conto=prova in fondo all'indirizzo
  //   conto: true        → account accesi per tutti (prima leggi LEGALE_E_SICUREZZA.md: email, contratto dati, avvocato)
  //   statistiche: false → niente contatori anonimi delle visite (vedi statistiche.html)
  conto: true,   // aperti a tutti dal 9 dicembre 2026 (prima, dal 6 dicembre, in prova: si vedevano solo con ?conto=prova)
  statistiche: true,
  // Muro dell'accesso: vale solo dove gli account sono accesi (dal 9 dicembre 2026: per tutti).
  //   ospiti: 3 → chi non ha fatto l'accesso vede i primi 3 posti di ogni elenco (0 = nessun posto); sulla mappa
  //               vede gli stessi 3 se mappaOspiti è acceso, altrimenti la mappa è chiusa;
  //               gli inviti restano liberi. Togli la riga per lasciare tutto aperto anche senza accesso.
  //   gettoniOspiti: 3 → chi non ha fatto l'accesso usa il gettone 3 volte per visita, poi il gettone chiede di entrare
  //               (0 = gettone solo con l'account). «Per visita» vuol dire finché la pagina non viene ricaricata o
  //               riaperta: il conto non si salva nel browser. Togli la riga per lasciare il gettone senza limite.
  //               Vale solo insieme a «ospiti». Se cambi il numero, aggiorna termini.html (punto 2).
  ospiti: 3,
  gettoniOspiti: 3,   // dal 9 dicembre 2026
  // Donazione facoltativa ("Offri un caffè"): incolla qui il link della tua pagina per ricevere denaro
  // (per esempio PayPal.me, Ko-fi, Satispay). Deve iniziare con https://
  // Finché resta vuoto la moneta non compare da nessuna parte. Prima di attivarla leggi LEGALE_E_SICUREZZA.md.
  donazione: "https://www.paypal.me/MatteoMonaco01",
  // Quando ricordare la moneta prima di aprire Google Maps verso un posto ("Portami lì" e "Orari su Maps"):
  // "sempre" = ogni volta, "una" = una volta sola per visita, "mai" = mai (la moneta resta negli altri punti).
  // Con "sempre" e "una" il riquadro della donazione compare anche nella finestra "Proponilo", sotto i pulsanti per mandare.
  monetaPrima: "sempre",
  // "Proponilo": il pulsante per mandare un posto a qualcuno ("Stasera qui?") con un link al sito.
  // false = il pulsante non compare e i link di invito aprono il sito normale.
  inviti: true,
  // Comitive: tavoli di amici senza account (lista dei posti da provare, voti, "fatto").
  // Servono il database (supabaseUrl e supabaseKey qui sopra) e supabase/comitive.sql già eseguito.
  // Resta false finché non lo accendi tu: prima vanno aggiornati privacy e termini (vedi LEGALE_E_SICUREZZA.md).
  comitive: false,
  // Mappa al centro (dal 18 dicembre 2026): dopo «vicino a me» o la zona si arriva sulla mappa, il power-up si sceglie
  // dalla tendina FILTRI, toccando un puntino si apre la sua scheda, sfondo solo il disegno di Roma (niente «Nomi vie»).
  // Solo per chi ha fatto l'accesso: chi non è entrato vede il sito di prima, con la mappa chiusa.
  //   mappaCentro: true    → per tutti quelli entrati
  //   mappaCentro: "prova" → solo aprendo il sito con ?mappa=prova in fondo all'indirizzo
  //   mappaCentro: false   → come prima
  mappaCentro: true,
  // Mappa con i gesti suoi (in prova dal 19 dicembre 2026): con la mappa al centro, a muoversi e ingrandirsi è
  // direttamente la mappa vera (MapLibre), come nelle app di mappe; il disegno di Roma resta di riserva.
  //   mappaGesti: "prova" → solo aprendo il sito con ?gesti=prova in fondo all'indirizzo
  //   mappaGesti: true    → per tutti quelli con la mappa al centro
  //   mappaGesti: false   → come prima
  mappaGesti: true,   // per tutti dal 19 dicembre 2026 (prima, lo stesso giorno, in prova con ?gesti=prova)
  // Ospiti sulla mappa (dal 19 dicembre 2026): anche chi non ha fatto l'accesso arriva sulla mappa invece che
  // sull'elenco. Ci vede solo i posti che vede nell'elenco (i primi «ospiti», oggi 3) e una riga che invita a entrare.
  //   mappaOspiti: true  → ospiti sulla mappa (vale solo con mappaCentro acceso)
  //   mappaOspiti: false → come prima: da ospite elenco e mappa chiusa
  mappaOspiti: true,
  // Zona dentro FILTRI (dal 19 dicembre 2026): con la mappa al centro, città e quartiere si scelgono
  // nella finestra FILTRI insieme ai power-up; le sezioni «scegli il mondo / il quartiere» della pagina spariscono
  // e sul telefono l'elenco è un solo pulsante (LISTA) accanto alla mappa.
  //   zonaFiltri: "prova" → solo aprendo il sito con ?zona=prova in fondo all'indirizzo
  //   zonaFiltri: true    → per tutti quelli con la mappa al centro
  //   zonaFiltri: false   → come prima
  zonaFiltri: true,   // per tutti dal 19 dicembre 2026 (prima, lo stesso giorno, in prova con ?zona=prova)
  // Il sito si apre sulla mappa (in prova dal 23 dicembre 2026): niente dialogo iniziale, subito il centro di Roma con tutti
  // i puntini. Chi non ha l'account apre le schede dei primi «ospiti» posti che tocca (oggi 3, per visita), poi serve entrare.
  // Vale solo con mappaCentro, mappaOspiti e zonaFiltri accesi.
  //   diretta: "prova" → solo aprendo il sito con ?diretta=prova in fondo all'indirizzo
  //   diretta: true    → per tutti: PRIMA vanno aggiornati termini.html e privacy.html (frasi in LEGALE_E_SICUREZZA.md)
  //   diretta: false   → come prima
  diretta: "prova",
  // Versioni dei documenti accettati alla registrazione: aggiornale se cambi privacy.html o termini.html.
  versioneTermini: "1.3",
  versionePrivacy: "1.9",
};
