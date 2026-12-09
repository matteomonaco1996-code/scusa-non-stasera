# Collegare Supabase: che cosa fare, in ordine

Scritto il 17 novembre 2026 per chi (persona o sessione di Claude) accende il database del sito
**Scusa, non stasera · Ristomat** (https://ristomat.click, repository `matteomonaco1996-code/scusa-non-stasera`,
ramo `main`: ogni push pubblica il sito).

## Stato al 17 novembre 2026

- Progetto creato: `scusa-non-stasera`, ref `swjaorxphkfigqwgonqq`, Francoforte, piano gratuito
  (`https://swjaorxphkfigqwgonqq.supabase.co`). Fatto con il connettore Supabase di Claude.
- Nel database è stato eseguito **solo `statistiche.sql`** (non `schema.sql`, `luoghi.sql`, `comitive.sql`):
  per contare non servono, e ogni tabella o funzione in più è una porta in più da sorvegliare. Vanno eseguiti
  il giorno in cui si accendono account o comitive. Vale più di quanto dice il passo 2 qui sotto.
- Manca una funzione: `elimina_donazione` (toglie dalla pagina di monitoraggio una donazione segnata per errore).
  Contiene un `delete`, e il connettore chiede a Matteo una conferma che scade in un minuto: finora non è
  arrivata in tempo. Tutto il resto funziona senza. (Aggiunta il 7 dicembre 2026: vedi più sotto.)
- `config.js` ha l'indirizzo e la chiave pubblica, con `conto: false`.
- **Accesso alla pagina di monitoraggio: email e password**, non più il codice via email (il servizio di posta
  incluso in Supabase scrive solo ai membri dell'organizzazione e poche volte l'ora, e il connettore non arriva
  alle impostazioni delle email). È stato eseguito anche `accesso_monitoraggio.sql`: può registrarsi solo chi è
  nell'elenco `amministratori`. (L'accesso di Matteo era nato con la vecchia regola del «primo amministratore»,
  che dal 7 dicembre 2026 non fa più parte del progetto: vedi più sotto.) I passi 3 e 4 qui sotto non servono più.
- Accesso di Matteo alla pagina di monitoraggio: **creato** (al 19 novembre 2026 in `amministratori` c'è una riga).
  Si era fatto così: `statistiche.html`, «È la prima volta», email del suo account Supabase, password, link
  nell'email di conferma (la pagina che si apre dopo non si carica perché il Site URL del progetto è quello
  predefinito: la conferma vale lo stesso).
- **Quartieri scelti** (dal 17 novembre 2026): nel database ci sono anche `livelli_ammessi` e `contatori_livelli`
  (in `statistiche.sql`) e l'elenco dei nomi di `livelli.sql`. Quando compare una località nuova fuori Roma:
  `python3 strumenti/livelli_sql.py`, poi eseguire `livelli.sql` sul database.
- Se dimentica la password: dalla dashboard di Supabase, Authentication → Users, si cancella l'utente e si rifà
  «È la prima volta» con la stessa email. **Non svuotare `public.amministratori`**: l'email resta in elenco, ed è
  questo che la fa accettare e le lascia la password. Con l'elenco vuoto nessuno è amministratore e la pagina di
  monitoraggio non si apre a nessuno; si rimedia dal SQL Editor di Supabase:
  `insert into public.amministratori (email) values ('la-tua-email@esempio.it');`
- La password è solo per chi è in `public.amministratori` (regola `password_solo_admin`, dal 6 dicembre 2026):
  a tutti gli altri viene tolta a ogni scrittura, quindi con una password entra soltanto chi gestisce il sito.
  Se per errore si toglie la propria email dall'elenco mentre ce ne sono altre, al primo accesso si perde la
  password: si rimette l'email in elenco e si rifà «È la prima volta» come qui sopra. (Se l'elenco resta vuoto
  la password resta, ma non si è più amministratori finché l'email non torna in elenco.)
- Il giorno in cui si aprono a tutti gli account del sito (`conto: true`): `drop trigger solo_amministratori on auth.users;` (Fatto l'8 dicembre 2026: vedi più sotto.)
- **6 dicembre 2026: account e Coin in prova.** Eseguiti `schema.sql` e `luoghi.sql` (727 posti); `config.js` ha
  `conto: "prova"` (account visibili solo con `?conto=prova`). La regola `solo_amministratori` resta: si registra
  solo Matteo. Che cosa manca per aprire a tutti: `LEGALE_E_SICUREZZA.md`, «Account e Coin in prova».
  Posti nuovi nel database: `python3 strumenti/luoghi_db.py <commit>` (il commit è nel commento della tabella:
  `select obj_description('public.luoghi'::regclass);`).
- **6 dicembre 2026: casella «novità per email».** Aggiunte a `profili` le colonne `newsletter`,
  `newsletter_dal`, `newsletter_revocata`, `newsletter_testo` e la regola `segna_newsletter` (le date le scrive
  il database, la frase accettata resta come prova). È già in `schema.sql`. Nessuna email è mai partita.
- **6 dicembre 2026: moderazione.** Applicate al database le parti cambiate di `schema.sql`, il nuovo
  `moderazione.sql` (va dopo `schema.sql` e `statistiche.sql`) e la regola `password_solo_admin` di
  `accesso_monitoraggio.sql` (migrazioni `moderazione_schema`, `moderazione_funzioni`, `password_solo_admin`).
  Controllato dopo: funzioni, colonne, permessi, regole e trigger del database coincidono con quelli che si
  ottengono eseguendo i file da zero; unica differenza, un commento dentro `primo_amministratore`, che non è
  stata toccata. Le recensioni non si cancellano più scrivendo
  nella tabella ma con `elimina_recensione()`; le segnalazioni ricordano autore e posto; in `profili` ci sono
  `sospeso_dal` e `sospeso_motivo`, in `recensioni` `nascosta_il` e `nascosta_motivo`. Chi gestisce il sito
  decide dalla pagina di monitoraggio, riquadro «Moderazione» (compare se in `config.js` c'è `conto`).
- **7 dicembre 2026: via la regola del «primo amministratore»**, con il sì di Matteo. Amministratore è solo chi
  viene scritto a mano in `amministratori`; `accesso_monitoraggio.sql` non crea più quella regola e la cancella
  se la trova. Cancellata anche dal database vero (migrazione `togli_primo_amministratore`; la cancellazione
  chiede a Matteo una conferma nel connettore di Supabase, che scade in fretta: al secondo tentativo è arrivata).
  Controllato dopo: su `auth.users` restano `solo_amministratori` e `password_solo_admin`, la password di Matteo
  è intatta, e funzioni, colonne, permessi, regole e trigger del database coincidono con quelli dei file, senza
  differenze.
- **7 dicembre 2026: provato dal vivo da Matteo.** È uscito ed è rientrato nella pagina di monitoraggio con
  email e password, con la regola `password_solo_admin` attiva: accesso registrato alle 00:55, password intatta,
  riquadro «Moderazione» visibile con il suo profilo vero. Resta da provare, prima di aprire, l'iscrizione di
  un giocatore con il codice per email (serve prima un servizio email: oggi i codici arrivano solo a Matteo).
- **7 dicembre 2026: aggiunta `elimina_donazione`**, la funzione che mancava dal 17 novembre (migrazione
  `elimina_donazione`, con la conferma di Matteo). È identica a quella di `statistiche.sql`; la chiama solo chi
  ha fatto l'accesso, e dentro c'è il controllo che sia un amministratore. Le donazioni già segnate non sono
  state toccate.
- **7 dicembre 2026: contatori del muro, giorno senza ora, «usato oggi», indirizzo esatto** (con il sì di Matteo).
  Migrazione `contatori_muro`: `eventi_ammessi()` accetta `muro_visto` e `muro_entrato` (poche ore dopo, con la
  migrazione `contatore_muro_accedi`, anche `muro_accedi`: la finestra per entrare aperta dopo aver visto il muro). Migrazione
  `giorno_recensioni_e_ultimo_uso`: `recensioni_pubbliche.creata` mostra solo il giorno (ora di Roma);
  `mio_punteggio()` segna `ultimo_accesso` a ogni apertura con l'accesso fatto; tolto al browser il permesso di
  scrivere `ultimo_accesso`. Dopo, il database vero coincideva con i file in tutti e dieci i gruppi di controllo.
  Nel sito la CSP lascia collegare solo `swjaorxphkfigqwgonqq.supabase.co` (prima: qualunque `*.supabase.co`).
- **7 dicembre 2026: i posti nel database li aggiorna il giro del lunedì.** L'attività programmata «Ristomat:
  descrizioni del lunedì» ha un passo in più, l'ultimo: legge il commit dal commento di `public.luoghi`, lancia
  `strumenti/luoghi_db.py` ed esegue l'SQL stampato (solo aggiunte e correzioni, mai cancellazioni). Quel giorno
  la tabella era già allineata (727 posti). Il primo giro vero, la mattina dello stesso giorno, ha aggiunto 6
  posti e ne ha corretti 11 (733 posti; tre usciti dalla lista restano nel database).
- **7 dicembre 2026: check-in più stretto** (chiesto da Matteo). In `schema.sql`: colonne `profili.ultimo_checkin`
  e `profili.ultimo_checkin_luogo`; `fai_checkin` accetta entro 100 m (prima 150), chiede 10 minuti tra due posti
  diversi e rifiuta gli spostamenti sopra i 200 km/h in linea d'aria. In `moderazione.sql`: `moderazione()`
  restituisce anche `anomalie` (chi ha fatto 8 o più check-in in un giorno, o in 4 o più zone, negli ultimi 30
  giorni). Applicate al database vero lo stesso giorno alle 13:28, ora di Roma, dopo la pubblicazione del sito:
  migrazioni `checkin_piu_stretto` (colonne e `fai_checkin`) e `moderazione_checkin_insoliti`. Controllato dopo:
  il database coincide con i file in tutti e dieci i gruppi di controllo, e c'è il legame nuovo
  `profili_ultimo_checkin_luogo_fkey` (quel gruppo di controllo non guarda `profili`: verificato a parte).
  Provato dal vivo con il profilo di Matteo, dentro un blocco che alla fine annulla tutto: a 122 m rifiutato;
  sul posto accettato; secondo posto subito dopo «riprova tra 10 minuti»; dopo 11 minuti accettato; un posto di
  Milano dopo 11 minuti «riprova tra 133 minuti». La prova non ha lasciato dati (1 visita prima e dopo).
- **8 dicembre 2026: apertura degli account, passi fatti nel database** (Matteo: «procedi»).
  - Iscrizioni libere: migrazione `apri_iscrizioni` (`drop trigger solo_amministratori on auth.users`). La
    funzione resta, spenta, come freno d'emergenza: per richiudere le iscrizioni,
    `create trigger solo_amministratori before insert on auth.users for each row execute function public.solo_amministratori();`
    (rieseguire `accesso_monitoraggio.sql` le riapre). Su `auth.users` resta solo `password_solo_admin`.
    Controllato dopo: il database coincide con i file in tutti e dieci i gruppi di controllo.
  - Pulizia automatica accesa: migrazioni `pg_cron_acceso` (estensione `pg_cron`) e `pulizia_account_programmata`
    (lavoro `pulizia-account`, ogni lunedì alle 04:17 UTC, eseguito come `postgres`). Il comando programmato è
    identico, carattere per carattere, al blocco in fondo a `schema.sql`, che nel file resta commentato perché
    il database di prova non ha `pg_cron`. Quel giorno non aveva nulla da cancellare. Per vederlo:
    `select jobname, schedule, active from cron.job;` · per spegnerlo: `select cron.unschedule('pulizia-account');`
  - **Prima iscrizione vera (01:53, seconda email di Matteo): non riuscita come doveva.** Ai nuovi iscritti parte
    il modello *Confirm signup*, e dai registri risulta che 12 secondi dopo la richiesta è stato aperto un link
    (`GET /auth/v1/verify`, 303): quindi quell'email contiene ancora un link, non il codice che il sito chiede.
    L'email risulta confermata, ma l'accesso non è avvenuto. Da fare: mettere in *Confirm signup* lo stesso
    contenuto di *Magic Link* (con `{{ .Token }}`), poi rifare la prova con un'iscrizione nuova. **Finché non
    passa, `conto` resta `"prova"`.**
    Per rifarla non serve cancellare nulla: basta un indirizzo mai usato sul sito (con Gmail e Outlook va bene
    anche la stessa casella con `+prova` prima della chiocciola). L'iscrizione rimasta a metà non dà fastidio:
    quell'indirizzo ormai esiste, quindi se richiede un codice riceve il modello *Magic Link* (quello giusto) e
    può finire la registrazione; se non lo fa, la pulizia del lunedì la toglie dopo 30 giorni.
  - **Seconda prova (15:38–15:43): ancora non passata, anche se due account sono nati.** Dai registri del
    servizio di accesso: alle 15:38:45 un indirizzo nuovo chiede di entrare e parte l'email dei nuovi iscritti
    (`user_confirmation_requested`); alle 15:38:57 viene aperto un link (`GET /verify`, 303, `user_signedup`):
    quindi a quell'ora *Confirm sign up* conteneva ancora un link. Alle 15:42:34 e alle 15:42:59 i due indirizzi
    di prova chiedono di nuovo il codice: ormai esistono e sono confermati, quindi parte *Magic Link*
    (`user_recovery_requested`), il codice arriva e tutti e due entrano (`POST /verify`, 200) e finiscono la
    registrazione. Matteo ha scritto «Funziona», ma ha funzionato il secondo giro, con l'altro modello.
    **Provato:** due persone che non gestiscono il sito si registrano fino in fondo (nickname, età, versioni
    1.1 e 1.5), nel database non resta nessuna password e la posta arriva a indirizzi diversi dal principale.
    **Non provato:** che la PRIMA email a un indirizzo nuovo contenga il codice. Finché quella ha un link (che
    porta a `localhost`, perché il Site URL è ancora quello predefinito) un giocatore nuovo resta fermo, a meno
    di aprire il link rotto e chiedere il codice una seconda volta: per questo `conto` resta `"prova"`.
    Non si sa se Matteo abbia corretto *Confirm sign up* dopo le 15:38: lo dice solo una terza iscrizione nuova.
  - **Il resto dell'apertura è pronto ma non pubblicato** (stesso giorno): `strumenti/apertura_account.py` mette
    insieme `conto: true`, termini 1.2, privacy 1.6 con Brevo e la riga sulle donazioni; in locale, con quelle
    modifiche, passano 32 prove su 32. Alle 02:51 nel database c'erano ancora solo due utenti (Matteo e
    l'iscrizione di prova, senza profilo) e nessun nuovo tentativo.
- **9 dicembre 2026: account aperti a tutti (`conto: true`), per decisione di Matteo, senza la terza prova.**
  - Che cosa ha detto Matteo: la sera dell'8 «Contiene codice confermo»; alla risposta che nei registri non c'era
    nessuna iscrizione nuova e che serviva ancora la prova con un indirizzo mai usato, «Vai avanti».
  - Che cosa diceva il database alle 00:30 del 9: gli utenti erano sempre tre (Matteo e i due indirizzi di prova
    dell'8), nessuno creato dopo le 15:38:45 dell'8 e nessuna email di accesso partita dopo le 15:42:59. Quindi
    la conferma di Matteo non può riguardare un'email nuova: con ogni probabilità riguarda il testo del modello
    *Confirm sign up*, che l'assistente non può leggere. Sulle iscrizioni restava solo `password_solo_admin`
    (iscrizioni libere) e la pulizia del lunedì era attiva.
  - **Non provato nemmeno oggi:** che la PRIMA email a un indirizzo nuovo contenga il codice. Se contiene ancora
    un link, chi si iscrive finisce su una pagina che non si apre (`localhost`, il Site URL predefinito) e deve
    chiedere il codice una seconda volta. Il rischio è stato detto a Matteo prima di aprire.
  - **Come si vede, alla prima iscrizione vera** (registri di Supabase, servizio di accesso): un `POST
    /auth/v1/otp` seguito da un `POST /auth/v1/verify` con esito 200 per un utente appena creato vuol dire che il
    codice è arrivato; un `GET /auth/v1/verify?…type=signup` con esito 303 vuol dire che l'email aveva un link.
    In quel caso: correggere *Confirm sign up* (Authentication → Emails) con `{{ .Token }}`; mettere il Site URL
    a `https://ristomat.click/` e aggiungere `https://ristomat.click/**` tra i Redirect URL rende meno grave anche
    il link. Per richiudere nel frattempo: `conto: "prova"` in `config.js` (le versioni 1.2 e 1.6 restano).
  - Pubblicato quel giorno con `strumenti/apertura_account.py`: `conto: true`, termini 1.2 e privacy 1.6 «in
    vigore dal 9 dicembre 2026» (Brevo tra i fornitori, il muro dell'accesso, le medie dei voti lette anche da
    chi non è entrato), la riga «Non ricevi nulla in cambio, nemmeno Coin» nelle finestre delle donazioni. Chi
    aveva già accettato i termini 1.1 li rivede una volta.
  - Prove prima di pubblicare, con il sito già «aperto» in locale: 32 su 32 (account e Coin: 126 controlli).
    Alle 00:49, subito prima di pubblicare, nel database c'erano ancora tre utenti e nessuna email nuova.
  - Pubblicato alle 00:50 circa. Sul sito vero: `config.js` con `conto: true`, termini 1.2 e privacy 1.6 con la
    data giusta; prove sul sito pubblicato 19 su 19 (il giro da visitatore nuovo vede «ACCEDI», i primi 3 posti
    con «ALTRI … POSTI DA SBLOCCARE», la mappa chiusa, il gettone libero). Guardato anche a occhio, da telefono,
    senza toccare i contatori: in alto «1UP OSPITE · COIN 000000 · ACCEDI».
  - Dopo l'apertura l'assistente ricontrolla i registri per vedere com'è andata la prima iscrizione vera.
- **9 dicembre 2026, poco dopo: il gettone degli ospiti ha un limite** (`gettoniOspiti: 3`). Matteo: «Occhio che
  la funzione gettone rimane attiva anche senza login»; tra le tre strade proposte ha scelto «3 gettoni, poi
  ACCEDI». Chi non è entrato pesca 3 volte per visita, poi il gettone chiede di entrare; chi è entrato non ha
  limite. Termini 1.3 e privacy 1.7, stessa data. Il conto sta in memoria: ricaricando la pagina riparte (scelta
  spiegata in `LEGALE_E_SICUREZZA.md`, «I gettoni degli ospiti»). Nel database non è cambiato niente.
  Prove prima di pubblicare: 32 su 32 (account e Coin: 148 controlli). Pubblicato alle 01:55 circa; sul sito vero
  termini 1.3, privacy 1.7 e `gettoniOspiti: 3`, prove sul sito pubblicato 19 su 19 (il giro da ospite vede «Da
  ospite ti restano 2 gettoni in questa visita»). Chi aveva accettato i termini 1.2 nella notte li rivede una volta.
- **9 dicembre 2026, controllo delle 13:00: la prima email a un indirizzo nuovo contiene il codice.** Era la prova
  che mancava all'apertura. Nel database: quattro utenti (uno nuovo, creato alle 00:24:57 UTC, cioè le 01:24 di
  Roma, con il profilo); visite 1, recensioni 0. Nei registri (dalle 23:50 UTC dell'8 alle 12:00 UTC del 9, solo
  `/auth/v1/…`): `POST /otp` alle 00:24:56, `POST /verify` con esito 200 alle 00:25:27 (codice inserito 30 secondi
  dopo l'invio), conferma e primo accesso nello stesso istante; poi un accesso con codice di un utente già
  esistente alle 00:26:13. Nessun `GET /verify?…type=signup`, nessun errore, nessun limite di invio raggiunto.
  Di chi sia l'indirizzo nuovo i registri non lo dicono: con ogni probabilità è di Matteo (alle 01:27 ha mandato
  la schermata di un profilo appena creato, a 0 Coin). Il controllo programmato non va ripetuto.
- Le prove automatiche non devono mai chiamare il database vero: gonfierebbero i contatori. Per questo le prove
  usano un indirizzo finto (`finto.supabase.co`), che la CSP del sito non lascerebbe passare: `prove/finto-db.js`
  lo aggiunge alla CSP solo nella copia locale usata dalle prove.

## Che cosa vuole Matteo, adesso

Fino al 5 dicembre 2026: solo **contare ingressi e clic** e leggerli nella pagina di monitoraggio (`statistiche.html`).
Dal 6 dicembre 2026 ha chiesto anche **accesso e Coin**, accesi in prova (vedi sopra). Le comitive **restano spente**. Matteo non è un tecnico: gli si parla in italiano
semplice, un passo alla volta.

## Regole che non si discutono

- La chiave `service_role` (o `secret`) non va **mai** nel sito, in un file del repository, in chat o in un registro.
  Nel sito va solo la chiave pubblica (`publishable` / `anon`).
- Nessuna password o token in chat: Matteo non li incolla, e non glieli si chiede.
- Regione del progetto: **Central EU (Frankfurt)**, `eu-central-1`. La privacy del sito lo dichiara: un'altra
  regione la renderebbe falsa.
- Piano gratuito. Se un'operazione ha un costo, ci si ferma e si chiede a Matteo.
- Niente pull request: si lavora su `main`. Niente force-push.

## Passi

1. **Progetto.** Se nell'organizzazione di Matteo non c'è già, crea il progetto `scusa-non-stasera` a Francoforte
   e aspetta che sia pronto. Se ce n'è già uno con quel nome, usa quello.
2. **Database.** Esegui, in quest'ordine, i file della cartella `supabase/`: `schema.sql`, `luoghi.sql`,
   `statistiche.sql`, `comitive.sql`. Si possono rieseguire senza danni. (`schema.sql` e `comitive.sql` creano
   tabelle che per ora restano inutilizzate: servono solo a non doverci tornare.)
3. **Chi può leggere i numeri.** Chiedi a Matteo con quale email vuole entrare nella pagina di monitoraggio, poi:
   `insert into public.amministratori (email) values (lower('<quella email>')) on conflict do nothing;`
4. **Accesso con il codice via email** (serve solo per la pagina di monitoraggio). In Authentication:
   - Site URL `https://ristomat.click/`; indirizzi consentiti `https://ristomat.click/` e `https://ristomat.click/**`;
   - codice (OTP) di 6 cifre, valido 600 secondi;
   - i modelli delle email *Magic Link* e *Confirm signup* devono contenere il codice `{{ .Token }}`, perché la
     pagina chiede di scrivere il codice e non usa il link. Testo proposto:
     oggetto «Il tuo codice per Scusa, non stasera», corpo
     `<h2>Scusa, non stasera</h2><p>Il tuo codice di accesso è:</p><p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p><p>Vale 10 minuti. Se non l'hai chiesto tu, ignora questa email.</p>`
   Se gli strumenti a disposizione non arrivano a queste impostazioni, guida Matteo nella dashboard di Supabase
   (Authentication → URL Configuration, e Authentication → Emails).
5. **Nel sito** (`config.js`): `supabaseUrl` = `https://<ref>.supabase.co`, `supabaseKey` = chiave pubblica,
   **`conto: false`**, `statistiche: true`, `comitive: false`. Nient'altro.
6. **Prove prima di pubblicare.**
   - `node strumenti/test_statistiche.mjs supabase/schema.sql supabase/statistiche.sql` (database di prova in locale);
   - dal sito in locale, con la configurazione nuova: aprire la pagina deve far partire una chiamata a
     `/rest/v1/rpc/conta` che risponde 204, e in `public.contatori` deve comparire la riga del giorno
     (`visita`); un tocco su GETTONE deve aggiungere `gettone`;
   - nessun errore in console; con `conto: false` non deve comparire «PLAYER 1» né nulla sugli account.
7. **Pubblica**: commit e push su `main`, poi controlla che `https://ristomat.click/config.js` abbia l'indirizzo nuovo
   e che una visita vera faccia salire il contatore.
8. **Pagina di monitoraggio**: Matteo apre `https://ristomat.click/statistiche.html`, scrive la sua email, riceve
   il codice e lo inserisce. Il servizio email incluso in Supabase manda pochissime email l'ora: per un solo
   amministratore basta, ma se il codice non arriva si aspetta qualche minuto prima di richiederlo.
9. **Dopo**: aggiorna `README.md` (sezione sul monitoraggio) e `LEGALE_E_SICUREZZA.md` con la data di accensione.
   In `LEGALE_E_SICUREZZA.md` c'è anche l'elenco di ciò che Matteo deve fare lui (per esempio firmare il DPA di
   Supabase): ricordaglielo.

## Servizio email per i codici di accesso (da fare prima di aprire gli account)

Scritto il 7 dicembre 2026, con quello che si è potuto verificare in rete quel giorno: i nomi dei menu possono
cambiare. Senza questo passo nessun giocatore può registrarsi: il servizio email incluso in Supabase manda solo
agli indirizzi del gruppo di lavoro del progetto, circa due email all'ora, e Supabase stessa dice di non usarlo
per un sito vero.

**Fatto nella notte del 7 dicembre 2026 (da Matteo, guidato passo passo; orari UTC presi dai registri di Supabase):**

- Fornitore: **Brevo**. Nell'informativa di Brevo la società è Sendinblue SAS, 17 rue Salneuve, 75017 Parigi;
  l'accordo sul trattamento dei dati è l'Appendice 3 dei suoi termini d'uso (letto solo per estratti).
- Dominio `ristomat.click` **autenticato** in Brevo. In Hostinger sono state aggiunte tre righe: TXT `@` con il
  codice Brevo, CNAME `brevo1._domainkey` e CNAME `brevo2._domainkey`. La riga `_dmarc` c'era già e non è stata
  toccata. Il «sottodominio personalizzato» proposto da Brevo non è stato configurato: è facoltativo.
- Mittente `accesso@ristomat.click` creato; Brevo non ha chiesto di confermarlo, quindi quella casella non esiste
  e non serve. Non è stata necessaria nessuna richiesta di attivazione degli invii (punto 3-bis).
- In Brevo il «blocco degli indirizzi IP non autorizzati» per le chiavi SMTP è rimasto **spento di proposito**:
  gli indirizzi dei server di Supabase non sono noti, e acceso fermerebbe i codici.
- Supabase: servizio SMTP personalizzato salvato alle 02:17 (nei registri il limite passa da 2 email l'ora a 30);
  modelli delle email salvati alle 02:36.
- Prove: alle 02:20 la prima email è arrivata in posta in arrivo (ancora con il modello standard, cioè con un
  link, che non serve al sito); alle 02:37–02:38 codice chiesto, ricevuto e accettato, con l'account di Matteo.
- **Non ancora provato**: la prima iscrizione di una persona nuova (modello *Confirm signup*). Finché c'è la
  regola `solo_amministratori` non si può: si prova il giorno dell'apertura (punto 8).
- **Ancora da sistemare in Supabase**: Site URL e Redirect URLs (alla prova delle 02:20 il Site URL era ancora
  quello di fabbrica, `http://localhost:3000`). Non blocca l'accesso con il codice, che alle 02:37 ha funzionato
  lo stesso: conta solo per le email che contengono un link. Alle 02:38 i registri mostrano un altro salvataggio
  di impostazioni, non si sa di che cosa.
- **Scadenza del codice: Matteo ha deciso di lasciarla com'è** (7 dicembre 2026). Il valore da qui non si vede.
  Tra gli avvisi di sicurezza di Supabase non c'è quello sulle scadenze oltre un'ora, quindi il codice vale al
  massimo un'ora. Se non è 600 secondi, l'email dice «10 minuti» ma il codice vale di più: è un'imprecisione
  del testo, non un rischio. Per farli coincidere si cambia il numero o la frase nell'email.
- **Limite noto**: Brevo aggiunge da sola a ogni email il tasto «Annulla iscrizione» (intestazione
  List-Unsubscribe). Un utente del forum di Brevo riferisce che chi lo tocca smette di ricevere anche le email
  di servizio; non è confermato da Brevo. Se un giocatore dice che il codice non gli arriva più, guardare per
  primo l'elenco dei contatti bloccati in Brevo.

La guida qui sotto resta per chi dovesse rifarlo.

Fornitore proposto: **Brevo** (francese; dichiara dati conservati nell'Unione europea; piano gratuito da 300
email al giorno; ha una guida ufficiale per Supabase). Il suo accordo sul trattamento dei dati va letto e
accettato da Matteo: non è stato verificato. Le chiavi non si scrivono mai in chat né nel repository: le
inserisce Matteo, a mano, nella dashboard di Supabase.

1. **Account.** Matteo crea un account su brevo.com.
2. **Dominio.** In Brevo, impostazioni dei mittenti e dei domini: aggiungere `ristomat.click`. Brevo mostra
   alcune righe DNS (un codice Brevo, la firma DKIM, la regola DMARC) da copiare nel pannello DNS di Hostinger,
   dove è registrato il dominio. Non toccare le righe che ci sono già: servono al sito. La verifica può
   richiedere da pochi minuti a 48 ore.
3. **Mittente.** Creare in Brevo un mittente sul dominio, per esempio `accesso@ristomat.click`, nome
   «Ristomat». L'indirizzo scritto in Supabase deve essere identico a questo. Non è stato possibile verificare
   se Brevo, a dominio autenticato, chieda comunque di confermare il mittente con un'email mandata a
   quell'indirizzo: se lo chiede, serve prima una casella o un inoltro su `ristomat.click` (da Hostinger).
3-bis. **Attivazione degli invii.** Brevo dice che l'invio di email «transazionali» (i codici lo sono) va
   attivato a parte: chi non ne ha mai mandate apre una richiesta all'assistenza dal proprio account. Può
   volerci qualche giorno: conviene chiederla appena il dominio è autenticato.
4. **Chiave.** In Brevo, Settings → SMTP & API → scheda SMTP → «Generate a new SMTP key». Si vede intera una
   volta sola. Serve la chiave SMTP, non la chiave API. Nella stessa scheda c'è il «Login» SMTP.
5. **Supabase.** Dashboard → Authentication → Emails → SMTP Settings: attivare il servizio personalizzato e
   scrivere: host `smtp-relay.brevo.com`, porta `587`, utente = il Login SMTP di Brevo, password = la chiave
   SMTP, mittente = quello del punto 3. In Brevo spegnere il tracciamento dei link per queste email: può
   rompere i link di conferma.
6. **Modelli.** Authentication → Emails → modelli *Magic Link* e *Confirm signup*: devono contenere il codice
   `{{ .Token }}` (testo proposto al punto 4 dei «Passi», qui sopra). Scadenza del codice: 10 minuti.
7. **Limite di invii.** Con un servizio personalizzato Supabase parte da 30 email all'ora
   (Authentication → Rate Limits): va alzato a un numero adatto al giorno dell'apertura, restando sotto le
   300 al giorno del piano gratuito di Brevo.
8. **Prova.** Con un'email che non è di Matteo e non è nel gruppo di lavoro: da `https://ristomat.click/?conto=prova`
   chiedere il codice, riceverlo, entrare. Prima va tolta la regola `solo_amministratori`, che oggi blocca ogni
   iscrizione che non sia di Matteo (Supabase chiede una conferma a Matteo). Da quel momento può iscriversi
   chiunque conosca l'indirizzo di prova: per questo si fa lo stesso giorno dell'apertura, non prima.
9. **Informativa.** Scrivere in `privacy.html` nome, sede e ruolo del fornitore (testi pronti in
   `LEGALE_E_SICUREZZA.md`, «Testi pronti per l'apertura»).

## Che cosa NON fare

- Non aprire a tutti gli account (`conto: true`) e non accendere le comitive (`comitive: true`): prima vanno fatti i
  passi di `LEGALE_E_SICUREZZA.md`. `conto: "prova"` è lo stato voluto dal 6 dicembre 2026.
- Non cambiare privacy e termini: i contatori anonimi sono già descritti nella privacy (versione 1.5).
- Non toccare `locali.js`, `in_breve.json`, `tipi.json`, `correzioni.json`, `chiusi.json`: sono i dati dei posti.

## Che cosa viene contato

Un numero per giorno e per tipo di azione, senza cookie e senza dati personali: visite e provenienza
(`?da=instagram` e simili), termini accettati, START, gettone, scelta del livello, scelta del tipo di posto e
apertura dei filtri (dal 19 novembre 2026), posizione concessa o negata (dal 19 novembre anche il perché:
`posizione_rifiutata`, `posizione_bloccata`, `posizione_persa`), aperture dal browser interno di un'app
(`app_visita`, `app_posizione_si`, `app_posizione_no`),
«Portami lì», indicazioni aperte, «Apri su Maps», monete, inviti («Proponilo» e risposte), e dal 7 dicembre 2026
il muro dell'accesso (`muro_visto`: il riquadro è arrivato sullo schermo; `muro_accedi`: dopo averlo visto si è
aperta la finestra per entrare; `muro_entrato`: dopo averlo visto, l'accesso è riuscito). L'elenco completo è in
`eventi_ammessi()` dentro `supabase/statistiche.sql`. Chi ha acceso «non tracciare» nel browser non viene contato.
