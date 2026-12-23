# Sicurezza, GDPR e obblighi: cosa è fatto e cosa devi fare tu

> Questo documento e i testi di `privacy.html` e `termini.html` sono una base scritta con cura
> ma **non sono una consulenza legale**. Prima di aprire le registrazioni al pubblico falli
> rileggere da un avvocato o da un consulente privacy, soprattutto per le recensioni di
> attività commerciali (rischio diffamazione) e per gli utenti tra 14 e 17 anni.

## 1. Già fatto nel codice

**Privacy by design**
- Senza account il sito non raccoglie nulla: niente analytics, niente cookie di terze parti, niente banner.
- Ospiti sulla mappa (dal 19 dicembre 2026, privacy 1.9, `mappaOspiti: true`): anche chi non è entrato vede la mappa
  vera, con i soli primi 3 posti. Quindi **ogni visitatore**, non più solo chi ha un account, manda il proprio IP a
  OpenFreeMap aprendo il sito (alla prima visita solo dopo aver accettato i termini). Prima un ospite non contattava
  nessun servizio esterno. Scelta di Matteo; da far valutare nella revisione legale (base giuridica, informativa).
  Per tornare indietro: `mappaOspiti: false`.
- Sito che si apre sulla mappa (`diretta` in `config.js`, in prova dal 23 dicembre 2026 con `?diretta=prova`): da ospite si
  vedono tutti i puntini e si aprono le schede dei primi 3 posti toccati, per visita. Il conto sta in memoria, nel browser
  non si salva niente; la posizione si chiede solo toccando «Dove sono» o «Vicino a me». **Prima di mettere `diretta: true`**
  vanno pubblicate queste frasi (proposta, da approvare da Matteo), con versione e data nuove nei due documenti e in `config.js`:
  - `termini.html`, punto 2: «Senza account puoi usare il gettone (un posto a caso) tre volte per visita, proporre un posto a
    qualcuno, vedere sulla mappa dove sono tutti i posti, aprire le schede di tre posti per visita e leggere i primi posti di
    ogni elenco. Il gettone senza limite, tutte le schede e gli elenchi completi sono riservati a chi ha un account: è
    gratuito e basta un’email.»
  - `privacy.html`, «In breve»: «Senza account puoi usare il gettone (tre volte per visita) e gli inviti, vedere tutti i posti
    sulla mappa, aprire le schede di tre posti per visita e leggere i primi posti di ogni elenco: in quel caso non raccogliamo
    dati su di te, salvo i log tecnici dei servizi che ospitano il sito e il database e quello che riceve chi fornisce la mappa
    (vedi «Mappa, caratteri e servizi esterni»). Per il gettone senza limite, tutte le schede e gli elenchi completi serve un
    account gratuito. Per contare le schede aperte il sito non salva nulla, né nel tuo browser né altrove.»
  - `privacy.html`, «Quali dati servono davvero»: «Senza account restano il gettone (tre volte per visita), gli inviti, la mappa
    con tutti i posti, le schede di tre posti per visita e i primi posti di ogni elenco; il resto richiede l’account, e quindi l’email.»
- Caratteri e librerie ospitati sul sito: nessuna chiamata a Google Fonts o CDN all’apertura.
- Mappa (dal 18 dicembre 2026, privacy 1.8): per chi è entrato, con la mappa al centro (`mappaCentro` in `config.js`),
  i pezzi di mappa arrivano da OpenFreeMap (IP e zona guardata vanno a loro; nessuna chiave, nessun cookie secondo il
  loro README; servizio gratuito «così com'è», senza garanzie). MapLibre è ospitato in `vendor/maplibre` e si scarica
  solo allora. Fino al 18 dicembre chi non era entrato aveva la mappa chiusa e non contattava OpenFreeMap (dal 19 vedi sopra). CARTO non si usa più: dal 25 settembre
  2026 senza chiave mostra solo «API KEY REQUIRED». Se `mappaCentro` torna false, il vecchio pulsante «Nomi vie · CARTO»
  ricompare ma non funziona senza chiave: va tolto o va messa una chiave, e la privacy va riscritta.
- Posizione GPS: usata nel browser; inviata al server solo al check-in, confrontata e scartata.
  Nel database restano solo posto + giorno (`visite.giorno`, nessuna ora, nessuna coordinata).
- Registrazione minima: email (solo login), nickname, conferma 14+ anni, versioni dei documenti accettati.
- Classifica pubblica solo con consenso esplicito (casella non pre-spuntata, revocabile).
- Diritti self-service: **Esporta i miei dati** (JSON) ed **Elimina account** (cancellazione a cascata).
- Pulizia automatica (da attivare, vedi sotto): account inattivi 24 mesi, iscrizioni incomplete 30 giorni, segnalazioni chiuse 12 mesi.

**Sicurezza**
- Content Security Policy: il browser esegue solo i file del sito; niente script o stili inline.
- `referrer` disattivato; link esterni con `noopener noreferrer`; tutto il testo degli utenti è “escaped”.
- Database con Row Level Security su ogni tabella, permessi revocati e riaperti uno per uno:
  ognuno legge solo i propri dati; punti e visite si scrivono **solo** tramite funzioni del server,
  che verificano distanza (≤ 100 m), limiti (15 check-in e 10 recensioni al giorno, 10 minuti di pausa tra due
  check-in in posti diversi, nessuno spostamento sopra i 200 km/h, in linea d'aria, tra un posto e il successivo) e regole.
- Recensioni possibili solo dopo un check-in nel posto; lunghezza massima 600 caratteri.
- Nickname validati (3–20 caratteri sicuri); niente password (accesso con codice monouso).
- La chiave nel browser è quella pubblica (`anon`): senza le regole del database non apre nulla.
- Tutte queste regole sono verificate da test automatici (33 controlli) su un vero Postgres.

**Altri obblighi coperti**
- DSA (Reg. UE 2022/2065): punto di contatto, regole chiare, pulsante “Segnala”, procedura con
  motivazione delle decisioni e possibilità di contestarle (`termini.html#segnalazioni`).
- Recensioni (Direttiva Omnibus, D.lgs. 26/2023): spiegato come vengono verificate (check-in GPS).
- Concorsi a premi (DPR 430/2001): **non applicabile** finché i Coin (i punti del gioco, chiamati così dal
  6 dicembre 2026) non danno premi. Se un giorno vuoi dare sconti, omaggi o buoni, o rendere i Coin spendibili
  o convertibili, serve **prima** una verifica con un consulente: è il punto in cui un gioco diventa un’operazione a premi.
- Licenze: dati © OpenStreetMap (ODbL) citati; licenze dei componenti in `vendor/LICENZE.md`.
- Trasparenza sui contenuti: dal 19 dicembre 2026, per scelta di Matteo, le note personali (prima con l’etichetta
  LA DRITTA, e fino al 21 novembre 2026 firmate MATTEO) e le descrizioni scritte con l’aiuto dell’intelligenza artificiale
  hanno la stessa etichetta “IN BREVE”. Il sito lo dichiara in fondo alla pagina («poche sono consigli di chi cura la lista,
  la maggior parte è scritta con l’aiuto dell’intelligenza artificiale»), ma su una singola riga non si capisce più quale
  delle due è: chi legge non distingue un giudizio di Matteo da un testo generato. Da far valutare nella revisione legale
  (trasparenza verso chi legge, obblighi di trasparenza dell’AI Act sui testi generati). Restano distinte dalle
  recensioni degli utenti. Togliere la firma non cambia chi risponde di ciò che c’è scritto: chi pubblica il sito.
  Rileggile in `in_breve.json`: di un’informazione sbagliata su un locale risponde chi pubblica il sito.

## 2. Da fare prima di andare online (obbligatorio)

1. **Dati del titolare**: nome, email e data sono già in `privacy.html` e `termini.html`
   (Matteo Monaco, Matteo-m96@hotmail.it). Prima di attivare gli account scrivi in `privacy.html`
   il nome del fornitore delle email. Valuta un’email dedicata al progetto: questa è pubblica.
2. **Crea il progetto Supabase** (supabase.com) scegliendo la regione **Central EU (Frankfurt)**.
3. **Firma il DPA** di Supabase (Data Processing Addendum): lo trovi nella dashboard tra i documenti legali dell’organizzazione o partendo da supabase.com/legal/dpa.
4. **Database**: SQL Editor → incolla `supabase/schema.sql` → Run; poi `supabase/luoghi.sql` → Run.
5. **Auth** (Authentication → Providers / URL Configuration / Email Templates):
   - lascia attivo solo il provider **Email**; disattiva gli altri;
   - Site URL e Redirect URLs = l’indirizzo del sito (`https://ristomat.click/`);
   - template “Magic Link” in italiano con il codice `{{ .Token }}` (il sito chiede il codice);
   - scadenza OTP 10 minuti.
6. **Email**: il servizio email incluso in Supabase è solo per prove (pochissimi invii l’ora).
   Configura un SMTP con server in UE (es. Brevo o Mailjet) in Authentication → SMTP,
   firma anche il suo DPA e scrivi il nome del fornitore in `privacy.html`.
7. **Pulizia automatica**: Database → Extensions → attiva `pg_cron`, poi esegui il blocco
   commentato in fondo a `schema.sql` (togliendo i `--`).
8. **Collega il sito**: in `config.js` metti *Project URL* e chiave **anon public**.
   **Mai** la chiave `service_role` nel sito.
9. **GitHub Pages**: repository pubblico, Settings → Pages → Source: GitHub Actions,
   spunta **Enforce HTTPS**. Facoltativo: Settings → Secrets → `SUPABASE_URL` e
   `SUPABASE_SERVICE_KEY` per aggiornare ogni lunedì anche i posti nel database.
10. **Prova tutto** con un tuo account: accesso, nickname, check-in vicino e lontano,
    recensione, segnalazione, classifica, esporta dati, elimina account.

### Dominio personalizzato (se lo compri)

Il sito resta su GitHub Pages: cambia solo l’indirizzo. L’ordine conta, per non lasciare aperta
la possibilità che qualcun altro agganci un proprio sito al tuo dominio.

1. **Venditore**: account con password unica e verifica in due passaggi, rinnovo automatico attivo,
   blocco del trasferimento attivo. Per un `.it` intestato a persona fisica **non dare il consenso**
   alla pubblicazione dei dati nel WHOIS (è facoltativo).
2. **Verifica il dominio su GitHub** (impostazioni dell’account → Pages → *Add a domain*): GitHub dà
   una riga TXT da aggiungere nel DNS del venditore. Fallo per primo.
3. **Repository → Settings → Pages → Custom domain**: scrivi il dominio e salva.
4. **Solo ora il DNS**: quattro righe `A` per il dominio (185.199.108.153, 185.199.109.153,
   185.199.110.153, 185.199.111.153) e una riga `CNAME` per `www` verso `<utente>.github.io`.
   Togli le righe di “parcheggio” messe dal venditore. Niente righe jolly (`*`).
5. Quando GitHub ha emesso il certificato, spunta **Enforce HTTPS**.
6. **Email**: il dominio non spedisce posta, quindi dichiaralo, così nessuno può spedire a suo nome:
   TXT su `@` = `v=spf1 -all` e TXT su `_dmarc` = `v=DMARC1; p=reject;`. Quando configurerai
   l’SMTP per i codici di accesso, queste due righe andranno sostituite con quelle del fornitore.
7. **Nel sito**: aggiorna `og:url` e `og:image` in `index.html` e, in Supabase, Site URL e Redirect URLs.
8. **Se un giorno lasci scadere il dominio**: prima togli il dominio da GitHub Pages e le righe DNS.

### Donazioni: la moneta “Dona una moneta” (attiva dall’11 novembre 2026)

Il link in `config.js` (`donazione`) porta a PayPal.Me. Il sito non tratta pagamenti né dati di pagamento:
la moneta apre una finestra con gli importi (1, 2, 5 € o libero) e poi la pagina di PayPal in una nuova scheda.

**Già fatto nel sito**
- Finestra con le informazioni prima di uscire verso PayPal: a chi va la somma, che è un regalo facoltativo, che
  non siamo un ente benefico, che serve la maggiore età. Che non si riceve nulla in cambio (né punti né altri
  vantaggi) non è più ripetuto nella finestra: resta scritto nei termini, punto 8, a cui la finestra rimanda.
  Se un giorno si accendono account e punti, conviene rimetterlo in una riga, perché lì il dubbio può nascere.
- `termini.html` (punto 8, versione 1.1) e `privacy.html` (ora versione 1.4) aggiornati; i dati che arrivano da PayPal
  (nome, email, importo, messaggio) sono nel registro dei trattamenti dell’informativa.
- Nessun vantaggio nel gioco per chi dona.
- **Prima di andare** (dall’11 novembre 2026; dal 13 novembre anche su “Apri su Maps”): toccando “Portami lì” o
  “Apri su Maps” si apre una finestra che ricorda la moneta. Il primo pulsante è quello per proseguire (“Vai al posto”
  oppure “Apri su Maps”), quindi nessuno resta bloccato e si prosegue senza donare; Esc e “Chiudi” funzionano.
  Dal 13 novembre lo stesso riquadro sta anche nella finestra “Proponilo”, **sotto** i pulsanti per mandare il
  messaggio: lì non aggiunge passaggi. Il punto 8 dei termini è stato ritoccato di conseguenza senza cambiare versione,
  perché non cambiano diritti né obblighi (la data del ritocco è scritta in cima ai termini). Resta però un passaggio in più a ogni posto: se dà fastidio, in `config.js` metti
  `monetaPrima: "una"` (una volta per visita) oppure `"mai"`. Non renderlo mai obbligatorio e non nascondere
  “Vai al posto”: un invito a donare che ostacola il servizio diventa una pratica scorretta verso chi usa il sito.
- **Nomi nuovi dal 2 dicembre 2026**: il pulsante si chiama “Offri un caffè” (con la tazzina al posto della moneta,
  per non confonderlo con il gettone, che è gratis), “Apri su Maps” è diventato “Orari su Maps” e nella finestra
  Prima di andare il pulsante per proseguire dice “Portami lì”, come quello appena toccato. Le finestre spiegano
  ancora che è una donazione in denaro, facoltativa. Privacy e termini ritoccati solo nei nomi, senza cambiare versione.

### Comitive: pronte ma spente (`comitive: false`)

Il codice c’è ed è provato, ma **non accenderle prima di aver fatto queste cose**:

1. **Privacy** (`privacy.html`, nuova versione): aggiungere le comitive. Che cosa si salva: nome della comitiva,
   nome e faccia di chi si siede, posti in lista, voti, giorno in cui un posto è “fatto”; niente email, IP,
   posizione. Chi lo vede: chi è seduto a quella tavola; chi ha solo il link vede il nome e quanti sono; chi
   gestisce il sito vede i nomi (per poterli moderare). Quanto dura: finché la comitiva è usata, poi si cancella
   dopo 180 giorni ferma, o subito quando si alza l’ultimo. Nel browser: la chiave `sns-comitiva`.
2. **Termini** (`termini.html`, nuova versione, quindi tutti li riaccettano una volta): regole sui nomi (niente
   insulti, dati personali, link), diritto di cancellare una comitiva, come segnalare un nome.
3. **Moderazione**: i nomi sono testo libero scritto dagli utenti, quindi il sito ospita contenuti di terzi.
   Il database rifiuta link, email, numeri lunghi e simboli come `<` `>`, ma **non riconosce insulti o nomi di
   persone**: quelli vanno guardati a mano nella pagina di monitoraggio (riquadro “Comitive”, tasto “Cancella”)
   e rimossi quando arriva una segnalazione. Se questo impegno è troppo, si torna ai nomi pescati da un elenco.
4. **Limiti voluti**: 8 posti per tavola, 60 posti in lista, 300 comitive nuove al giorno in tutto.
5. Chi ha il link può sedersi finché c’è posto: se il link gira troppo, chi ha creato la comitiva lo cambia
   (“Cambia il link di invito”) e libera i posti di chi non c’entra.

### Inviti: “Proponilo” (dal 12 novembre 2026)

- Su ogni scheda e dopo il gettone c’è “Proponilo”: prepara un messaggio (“Stasera qui?”, il nome del posto, un link)
  che l’utente manda da sé con la condivisione del telefono, WhatsApp o copia e incolla. Chi apre il link vede il
  posto e può rispondere “Ci sto!”, rifiutare o proporne un altro.
- **Il sito non riceve nulla**: né il messaggio, né il destinatario, né la risposta. Nel link ci sono solo il numero
  del posto e il momento della giornata. Per questo non servono account, moderazione o nuovi trattamenti di dati:
  è spiegato in `privacy.html` (versione 1.5, sezione “Proporre un posto a qualcuno”).
- Nel link **non si può scrivere testo libero** (nomi, messaggi): è voluto, così nessuno può far comparire sul sito
  frasi scritte da lui. Se in futuro si vuole aggiungere “da parte di…”, va ripensato questo punto.
- Per spegnerlo: `inviti: false` in `config.js`. I pulsanti spariscono e i vecchi link aprono il sito normale.


**Da fare tu (non si risolve dal codice)**
1. **Fisco**: ricevere denaro dal pubblico può essere reddito da dichiarare. Conta la sostanza: una somma data
   senza nulla in cambio è una cosa, un compenso “per il servizio” un’altra; se diventa abituale può servire la
   partita IVA. **Parlane con un commercialista** e tieni traccia di quanto ricevi.
2. **Regole di PayPal**: PayPal distingue le donazioni dai trasferimenti tra amici e familiari e applica una
   commissione (3,40% più una quota fissa). Leggi le “Regole sull’utilizzo consentito” di PayPal e verifica che il
   tuo tipo di conto vada bene per ricevere donazioni dal pubblico; in dubbio, chiedilo a PayPal.
3. **Indirizzo del gestore**: se il sito viene considerato un’attività economica, la legge sul commercio
   elettronico (D.Lgs. 70/2003, art. 7) chiede di indicare anche un indirizzo fisico, non solo nome ed email.
   Con le donazioni questo argomento si rafforza. Non è stato inserito: decidi con un professionista.
4. **Rimborsi**: nei termini c’è l’impegno a restituire entro 14 giorni le donazioni fatte per errore.

### Contatori anonimi e pagina di monitoraggio

Per sapere quante visite riceve il sito non si usano servizi esterni né cookie: il sito aggiunge uno a un
contatore del giorno nel database (visite, clic principali, provenienza per categoria). Non si salvano
indirizzi IP, identificativi o legami con gli account, e chi ha acceso “non tracciare” non viene contato.
Per questo **non serve un banner dei cookie**; l'informativa (versione 1.3) lo spiega nella sezione
“Contatori anonimi”.

**Accesi il 17 novembre 2026.** Progetto Supabase `scusa-non-stasera` (ref `swjaorxphkfigqwgonqq`, regione
Francoforte, piano gratuito), creato con il connettore Supabase di Claude. Nel database c'è **solo**
`supabase/statistiche.sql`: niente tabelle degli account né delle comitive. In `config.js`: `conto: false`,
`comitive: false`. Da fare ancora a mano, da parte di Matteo: firmare il DPA di Supabase (punto 3 qui sopra) e
creare il proprio accesso alla pagina di monitoraggio (email e password, vedi `supabase/COLLEGARE.md`).
Nel database c'è quindi un solo dato personale: l'email e la password (cifrata) di chi gestisce il sito.
(Vero fino al 6 dicembre 2026: da quel giorno ci sono anche le tabelle degli account, vedi qui sotto.)

### Account e Coin in prova (dal 6 dicembre 2026)

Matteo ha chiesto di creare l'accesso e i punti del gioco, chiamati **Coin**. Per non aprire a tutti una
funzione che ha ancora passi da fare, è accesa **solo in prova**:

- `config.js`: `conto: "prova"`. Account, check-in, recensioni e Coin compaiono solo a chi apre
  `https://ristomat.click/?conto=prova`. Senza quel pezzo di indirizzo il sito è identico a prima e la libreria
  degli account non viene nemmeno scaricata. Non è una protezione (l'indirizzo si può indovinare): la protezione è la riga sotto.
- **Può registrarsi solo chi gestisce il sito.** La regola `solo_amministratori` (`supabase/accesso_monitoraggio.sql`)
  resta attiva: il database rifiuta ogni utente nuovo che non sia in `amministratori`. A chi ci prova il sito
  risponde «Le iscrizioni non sono ancora aperte a tutti». In più il servizio email incluso in Supabase scrive
  solo ai membri dell'organizzazione. (Così fino all'8 dicembre 2026: quel giorno la regola è stata spenta, vedi
  `supabase/COLLEGARE.md`. Resta come freno d'emergenza: se la si riaccende il sito risponde «Le iscrizioni sono
  chiuse per il momento: riprova tra qualche giorno».)
- Nel database sono stati eseguiti `supabase/schema.sql` (tabelle `luoghi`, `profili`, `visite`, `recensioni`,
  `segnalazioni`, le due viste pubbliche e le funzioni) e i 727 posti di `supabase/luoghi.sql`, con il connettore
  Supabase di Claude. È stato verificato che funzioni, permessi e regole di accesso nel database siano identici al
  file, e che il giro completo (check-in lontano rifiutato, check-in sul posto, recensione, esportazione,
  eliminazione) funzioni con il ruolo di un utente vero. La prova non ha lasciato dati.
- `elimina_account`: a chi gestisce il sito cancella profilo, visite e recensioni ma **non** l'accesso, che è lo
  stesso della pagina di monitoraggio. A tutti gli altri cancella tutto, email compresa.
- I Coin non valgono niente, ed è scritto: termini punto 4 e privacy (ritocchi del 6 dicembre 2026, senza cambio
  di versione perché gli account non erano mai stati aperti al pubblico), profilo («Come si guadagnano i Coin») e fondo pagina.
- Avvisi di sicurezza di Supabase dopo la modifica: due viste segnalate come «security definer»
  (`recensioni_pubbliche`, `valutazioni`). È voluto: mostrano solo recensioni pubblicate, nickname e medie, mentre
  le tabelle sotto restano chiuse. Gli altri avvisi riguardano funzioni che devono essere chiamabili dal sito.

**Prima di aprire a tutti (`conto: true`), in quest'ordine:**

1. DPA di Supabase firmato (punto 3 della sezione 2). **8 dicembre 2026: Matteo riferisce che Supabase gli ha
   confermato che il contratto vale.** Il testo della risposta l'assistente non l'ha visto: Matteo la conservi,
   insieme a una copia del PDF del DPA.
2. Un servizio email con server in UE (SMTP) configurato in Supabase, con il suo DPA, e il suo nome scritto in
   `privacy.html` (punti 1 e 6 della sezione 2). Senza, i codici di accesso non arrivano a nessuno tranne Matteo.
   **Dal 7 dicembre 2026 il servizio c'è ed è Brevo**: dominio autenticato, invio configurato in Supabase, codice
   ricevuto e accettato con l'account di Matteo (dettagli in `supabase/COLLEGARE.md`). Restano: il nome di Brevo
   in `privacy.html` (si pubblica con la versione 1.6, il giorno dell'apertura) e la lettura del suo accordo sul
   trattamento dei dati, compreso dove tiene i server: finora si è letto solo per estratti.
   **8 dicembre 2026, da una ricerca in rete (ancora per estratti, non la lettura dei documenti):** la pagina di
   assistenza di Brevo «Data storage location» dice che i server su cui conserva i dati sono tutti nell'Unione
   europea (OVH in Francia e Germania, Google Cloud in Belgio); l'informativa di Brevo dice che per i dati dei
   contatti dei clienti agisce come responsabile, con un accordo sul trattamento che è l'Appendice 3 delle
   condizioni d'uso (versione del 1° ottobre 2025), quindi accettato insieme a quelle. Nella privacy 1.6 è scritto
   solo questo, attribuito a Brevo («Brevo dichiara…»). **Non verificato:** l'elenco dei suoi sub-fornitori e gli
   eventuali trasferimenti fuori dall'UE (una scheda di terzi parla di sub-fornitori statunitensi): se ce ne sono,
   la privacy dovrebbe dirlo (art. 13.1.f GDPR). È un punto per il legale, o da chiudere leggendo l'Appendice 3.
3. In Supabase → Authentication: modelli «Magic Link» e «Confirm signup» con il codice `{{ .Token }}`,
   Site URL `https://ristomat.click/`, scadenza del codice 10 minuti (punto 5 della sezione 2).
   I modelli sono stati salvati il 7 dicembre 2026 e «Magic Link» è provato; «Confirm signup» si prova con la
   prima iscrizione vera. Il Site URL non risulta ancora sistemato (non blocca l'accesso con il codice). La
   scadenza del codice Matteo ha deciso di lasciarla com'è (7 dicembre 2026): vale al massimo un'ora, vedi
   `supabase/COLLEGARE.md`.
4. Togliere il limite alle iscrizioni: `drop trigger solo_amministratori on auth.users;`
   **Fatto l'8 dicembre 2026** (migrazione `apri_iscrizioni`); la funzione resta come freno d'emergenza, vedi
   `supabase/COLLEGARE.md`.
5. Pulizia automatica degli account inattivi (punto 7 della sezione 2). **Accesa l'8 dicembre 2026** (ogni lunedì
   alle 04:17 UTC; dettagli in `supabase/COLLEGARE.md`). Prima di quel giorno: **nel database non era accesa**
   (`pg_cron` è disponibile ma spento, controllato il 7 dicembre 2026), mentre `privacy.html` la promette: va
   accesa il giorno dell'apertura. Il blocco in fondo a `schema.sql` è provato così com'è da
   `strumenti/test_moderazione.mjs`; contiene cancellazioni, quindi Supabase chiederà una conferma a Matteo.
6. Rimettere nella finestra delle donazioni la riga «non ricevi nulla in cambio, nemmeno Coin» (vedi «Donazioni», qui sopra).
   **Pronta dall'8 dicembre 2026** (la mette `strumenti/apertura_account.py`, in tutte e due le finestre e quindi
   anche in «Proponilo»): «Non ricevi nulla in cambio, nemmeno Coin.»; con gli account spenti «nemmeno Coin» non compare.
7. Una lettura di privacy e termini da parte di un legale: da quel momento si trattano dati di persone vere
   (email, posti visitati, recensioni). **Il 7 dicembre 2026 Matteo ha scelto di procedere senza aspettarla**,
   dopo la rilettura fatta con l'assistente («Revisione dei testi», qui sotto). Quella rilettura confronta i
   testi con quello che il sito fa e con le norme note: non è un parere legale e non lo sostituisce. I punti
   che solo un legale o un commercialista può chiudere sono elencati lì.
8. Solo allora `conto: true`, e una nuova versione di privacy (1.6) e termini (1.2) con la data di apertura:
   i testi sono già scritti in «Testi pronti per l'apertura», qui sotto. Cambiare versione vuol dire anche
   `versioneTermini` e `versionePrivacy` in `config.js` e `'sns-termini', '1.1'` nelle prove (`prove/sito/*.js`).
   **Pronto dall'8 dicembre 2026, non ancora lanciato:** `python3 strumenti/apertura_account.py . "<giorno>"` fa
   tutto insieme (le istruzioni sono in testa al file). Provato in locale quel giorno, senza pubblicare: 32 prove
   su 32 con il sito già «aperto». Aspetta solo la prova del punto 10.
   **Lanciato e pubblicato il 9 dicembre 2026**: `conto: true`, termini 1.2 e privacy 1.6 in vigore da quel giorno.
   Matteo ha deciso di aprire senza che la prova del punto 10 fosse passata: vedi lì.
9. Se resta acceso il muro dell'accesso (`ospiti` in `config.js`, vedi qui sotto): va scritto in termini e privacy
   (sono i testi del punto 8), e senza i punti 2, 3 e 4 nessuno potrebbe registrarsi: il muro lascerebbe
   tutti davanti a tre posti e a una mappa chiusa.
10. Dalla revisione di sicurezza del 6 dicembre 2026 (più sotto): provare l'iscrizione vera di un giocatore (un'email che non è di Matteo): deve arrivare il codice, deve
    entrare, e con una password inventata non deve entrare.
    **8 dicembre 2026, primo tentativo: non passata.** Al nuovo iscritto è arrivata un'email con un link invece
    del codice (modello *Confirm signup* da correggere in Supabase). Si rifà dopo la correzione; fino ad allora
    `conto` resta `"prova"`.
    **9 dicembre 2026 (controllo delle 13:00 sui registri di Supabase): il codice arriva già nella prima email.**
    Un indirizzo mai usato prima sul sito si è iscritto alle 01:24 (ora di Roma), con gli account già aperti:
    richiesta del codice, 30 secondi dopo il codice inserito e accettato (`POST /auth/v1/verify` con esito 200),
    profilo creato. In 12 ore nessun link aperto (`GET /auth/v1/verify?…type=signup`). Di chi sia l'indirizzo i
    registri non lo dicono: con ogni probabilità è di Matteo (alle 01:27 ha mandato la schermata di un profilo
    appena creato), quindi la prova vale per l'email e per il codice, non per «un giocatore che non è Matteo». La
    parte sulla password inventata questa prova non la tocca.
    **8 dicembre, secondo tentativo (15:38): di nuovo un link alla prima email**; i due indirizzi di prova sono
    poi entrati con la seconda email (modello *Magic Link*), quindi è provato il resto: registrazione fino in
    fondo, nessuna password nel database, posta che arriva a indirizzi diversi da quello di Matteo.
    **9 dicembre 2026: aperto lo stesso, per decisione di Matteo** («Contiene codice confermo», poi «Vai
    avanti»), dopo che l'assistente gli ha detto che nel database non risultava nessuna iscrizione nuova e che
    cosa si rischia. Resta **non provato** che la prima email a un indirizzo nuovo contenga il codice: lo dirà la
    prima iscrizione vera (come leggerla nei registri: `supabase/COLLEGARE.md`, 9 dicembre).

#### Revisione dei testi (7 dicembre 2026)

Rilettura di `termini.html` e `privacy.html` chiesta da Matteo prima dell'apertura, fatta dall'assistente
confrontando riga per riga i testi con il codice e con il database vero. **Non è un parere legale.** Le norme
sono citate per quello che si è potuto verificare in rete quel giorno o a memoria.

Corretto subito (ritocchi, senza cambio di versione: per chi usa il sito oggi non cambia nulla):
- **GitHub non è un «responsabile» con contratto.** La privacy lo metteva tra i fornitori «per nostro conto
  (art. 28), con contratti». Per un account gratuito GitHub tratta i log dei visitatori come titolare, secondo la
  propria informativa, e quei log Matteo non li vede. Ora è scritto così. (Supabase resta responsabile: vedi il DPA.)
- **Memoria del browser.** Durante l'accesso la libreria degli account scrive, accanto a `sns-sessione`, tre
  note tecniche (`sns-sessione-code-verifier` e simili) che l'informativa non elencava. Ora sono dichiarate.
  Con «Esci» spariscono tutte (provato).
- **Dati necessari e facoltativi** (art. 13.2.e GDPR): mancava la frase che dice quali dati servono per
  l'account e quali no.
- **Recensioni**: i termini ora dicono che la posizione la comunica il telefono e che il check-in è un controllo
  ragionevole, non una garanzia (art. 22 c. 5-bis e art. 23 lett. bb-ter del Codice del consumo: non si può far
  credere che le recensioni siano «verificate» più di quanto lo sono). La privacy dice che agli altri si mostra
  il giorno, non l'ora.
- **Segnalazioni** (art. 16 DSA): tra le cose da scrivere in una segnalazione via email c'è ora la dichiarazione
  di buona fede. **Moderazione** (art. 14 DSA): scritti i soli limiti automatici che esistono (una recensione per
  posto, 10 al giorno, lunghezza massima).
- **Modifiche ai termini**: indicate le ragioni per cui possono cambiare (art. 33 c. 2 lett. m del Codice del consumo).
- **Pulizia automatica**: corretta perché a chi gestisce il sito tolga, se inattivo, solo il profilo di gioco e
  non l'accesso alla pagina di monitoraggio. Resta da accendere (punto 5 qui sopra).

Controllato, coincide con quello che il sito fa: consensi separati alla registrazione (età e termini obbligatori,
classifica e novità facoltativi e non spuntati); posizione del check-in non salvata; «Elimina account» cancella
davvero tutto (e nel database vero chi esegue ha il permesso di farlo); esportazione dei dati; nessun filtro
automatico sui contenuti; nessuna etichetta «verificata» sulle recensioni; database a Francoforte; contatori
senza nulla nel browser e rispettosi di «non tracciare»; conservazione delle segnalazioni a 12 mesi.

Restano aperti, in ordine di peso:
1. **Fornitore email scelto il 7 dicembre 2026: Brevo** (nella sua informativa: Sendinblue SAS, 17 rue Salneuve,
   75017 Parigi). Va nominato nella privacy prima dell'apertura (punto 2 qui sopra). Brevo aggiunge da sola alle
   email il tasto «Annulla iscrizione»: chi lo tocca potrebbe non ricevere più i codici (non confermato).
2. **DPA di Supabase**: le fonti trovate non concordano su come si conclude (accettando i termini, oppure
   chiedendolo dalla dashboard). Matteo deve guardare nella dashboard, tra i documenti legali dell'organizzazione.
   Aggiornamento dell'8 dicembre 2026: dalla pagina pubblica `supabase.com/legal/dpa` Matteo non ha trovato come
   chiederlo. La pagina giusta risulta essere quella dei documenti dell'organizzazione, nella dashboard
   (`supabase.com/dashboard/org/<organizzazione>/documents`, sezione «Data Processing Addendum (DPA)»): lì si
   chiede la copia da firmare, che arriva per email tramite PandaDoc. Ricavato dalla ricerca in rete e dal codice
   della dashboard, non visto sullo schermo di Matteo: da confermare quando la apre.
   Lo stesso giorno Matteo l'ha aperta: non gli lascia inserire nulla. Dalla ricerca in rete (solo estratti: da
   qui `supabase.com` non si apre) risulta che: il DPA in vigore è la versione del 1° giugno 2026 e dice di far
   parte dei termini di servizio «dalla data in cui il cliente lo firma o lo accetta in altro modo»; i termini
   di servizio, rivisti nel luglio 2026, lo richiamano; due analisi non ufficiali del 2026 dicono che non c'è
   più nulla da chiedere né da firmare, perché vale accettando i termini (il progetto è nato il 17 novembre
   2026, quindi con i termini nuovi). **Deduzione, non certezza:** il contratto è già in vigore. Per averlo
   scritto: Matteo conserva una copia del PDF con la data e chiede conferma all'assistenza di Supabase dalla
   dashboard. L'esito va segnato qui.
3. **Chi è il gestore** (d.lgs. 70/2003 art. 7): i termini danno nome ed email, non un indirizzo. Per un sito
   personale senza attività economica può bastare; con le donazioni è una zona grigia. Lo decide un legale.
4. **Donazioni e fisco**: se diventano frequenti o di importo non modesto, serve un commercialista.
5. **Età**: 14 anni dichiarati con una casella, senza verifica. È la prassi per un servizio così, non una garanzia.
6. **«È gratis»**: regge finché i dati non vengono sfruttati commercialmente (niente pubblicità, niente
   profilazione, niente cessione). Se un giorno cambia, cambia anche questa frase.
7. Facoltativo, da decidere: un impegno di preavviso se il sito o gli account chiudono (per esempio 30 giorni,
   per scaricare i propri dati). Oggi i termini non lo promettono.

#### Testi pronti per l'apertura (da pubblicare lo stesso giorno di `conto: true`)

**Termini, versione 1.2** («in vigore dal» = giorno dell'apertura; in testa: «Che cosa cambia: l'elenco completo
e la mappa richiedono un account gratuito, punto 2»). Al punto 2, un capoverso in più:

> **Che cosa vedi senza account.** Senza account puoi usare il gettone (un posto a caso), proporre un posto a
> qualcuno e vedere i primi posti di ogni elenco. L'elenco completo e la mappa sono riservati a chi ha un
> account: è gratuito e basta un'email.

**Privacy, versione 1.6** (stessa data).

- «In breve», prima riga, al posto di «Puoi usare il sito senza account…»:

> Senza account puoi usare il gettone, gli inviti e vedere i primi posti di ogni elenco: in quel caso non
> raccogliamo dati su di te, salvo i log tecnici del servizio che ospita il sito. Per l'elenco completo e la
> mappa serve un account gratuito.

- «Quali dati servono davvero», in coda:

> Senza account restano il gettone, gli inviti e i primi posti di ogni elenco; l'elenco completo e la mappa
> richiedono l'account, e quindi l'email.

Questi sono i testi delle versioni 1.2 e 1.6, pubblicate il 9 dicembre 2026. Lo stesso giorno sono diventate 1.3 e
1.7 per il limite al gettone degli ospiti: vedi più sotto «I gettoni degli ospiti».

- «A chi affidiamo i dati», al posto della riga «Fornitore di posta elettronica … non sono ancora attivi»:
  nome, sede e ruolo del fornitore scelto (responsabile del trattamento, con il suo accordo), e dove sono i server.

Lo stesso giorno: punti 3, 4, 5 e 6 dell'elenco qui sopra, poi la prova del punto 10, e solo alla fine `conto: true`.

**8 dicembre 2026: i testi definitivi stanno in `strumenti/apertura_account.py`**, che li mette nelle pagine.
Rispetto a quelli qui sopra cambiano tre cose, tutte emerse provando il sito con gli account accesi:
- «In breve»: «…salvo i log tecnici dei servizi che ospitano il sito **e il database**». Con gli account aperti
  il sito, a ogni apertura, legge dal database le medie dei voti dei posti anche per chi non è entrato: una
  lettura anonima (solo la chiave pubblica, niente cookie), ma Supabase riceve l'indirizzo IP, come per i contatori.
- Un capoverso nuovo, «Le medie dei voti», dopo l'elenco dei contatori, che dice proprio questo; e la riga su
  «non tracciare» ora dice «ai contatori non manda nulla», perché con quell'opzione accesa la lettura delle medie
  resta (lo controlla `prove/sito/conta-vero.js`: chi non è entrato manda solo i due contatori e quella lettura,
  e niente al servizio di accesso).
- «A chi affidiamo i dati»: Brevo con nome, sede, ruolo e la frase sui server nell'UE (vedi il punto 2 qui sopra).

#### Il muro dell'accesso su elenco e mappa (in prova dal 6 dicembre 2026, per tutti dal 9)

Matteo ha chiesto che per la mappa e per l'elenco completo si passi dall'accesso.

- `config.js`: `ospiti: 3`. Dove gli account sono accesi, chi non ha fatto l'accesso (o non ha finito la
  registrazione) vede i primi 3 posti di ogni elenco, poi «ALTRI … POSTI DA SBLOCCARE» con il pulsante ACCEDI O REGISTRATI; al posto della
  mappa trova «MAPPA DA SBLOCCARE». Gli inviti («Proponilo») restano liberi; il gettone, dal 9 dicembre 2026, per
  chi non è entrato ha un limite (vedi «I gettoni degli ospiti», qui sotto). Togliendo la riga `ospiti`
  il muro sparisce. Fino all'8 dicembre valeva solo con `?conto=prova`; dal 9, con gli account aperti, vale per tutti.
- **Non è una protezione.** I posti stanno in `locali.js`, un file pubblico che chiunque può aprire, e nella
  lista Google Maps. Il muro è un invito a registrarsi, non un modo per tenere segreto l'elenco.
- Se la libreria degli account non si scarica, o il profilo di chi è entrato non si legge, il muro non compare:
  meglio un elenco aperto che un sito inutilizzabile.
- **Termini e privacy, prima di accenderlo per tutti**: oggi la privacy dice «Puoi usare il sito senza account»
  e i termini non dicono che cosa è riservato a chi si registra. Con il muro va scritto che senza account si
  usano il gettone e l'anteprima, e che elenco completo e mappa richiedono un account gratuito (i testi sono
  pronti qui sopra, in «Testi pronti per l'apertura»). L'email diventa
  necessaria per la funzione principale del sito: è un punto da far leggere al legale (punto 7).
- **Rischio da misurare**: elenco e mappa sono il cuore del sito. Dal 17 novembre al 6 dicembre i contatori
  segnano 617 aperture e 261 accettazioni dei termini: un altro passaggio obbligato (email, codice, nickname)
  farà perdere altre persone, quante non si sa. Dal 7 dicembre 2026 ci sono tre contatori per misurarlo, nel
  riquadro «Muro dell'accesso» della pagina di monitoraggio: `muro_visto` (il riquadro del muro è arrivato
  davvero sullo schermo: conta una volta per apertura del sito, e non quando la pagina viene ricaricata),
  `muro_accedi` (dopo averlo visto si è aperta la finestra per entrare, da qualunque tasto ACCEDI) e
  `muro_entrato` (dopo averlo visto, in quella stessa apertura, l'accesso è andato a buon fine). Come leggerli:
  se pochi aprono la finestra, è il muro che respinge; se molti la aprono e pochi entrano, è la registrazione
  (email, codice, nickname) a essere faticosa. Limiti da tenere a mente prima di decidere sui numeri:
  - contano aperture, non persone: chi vede il muro, chiude e torna un altro giorno a registrarsi fa due
    «visto» e un «entrato»;
  - chi va a prendere il codice nella posta e al ritorno trova la pagina ricaricata viene contato una volta
    sola come «visto» e come «finestra aperta», ma l'accesso riuscito si conta lo stesso;
  - finché gli account sono in prova (`?conto=prova`) i numeri sono quasi solo le prove di Matteo: diventano
    utili da quando il muro lo vedono persone vere;
  - sotto i 30 «visto» la pagina stessa avverte che la proporzione dice poco.
  `ospiti` si può anche alzare.

#### I gettoni degli ospiti: 3 per visita, poi ACCEDI (dal 9 dicembre 2026)

Poche ore dopo l'apertura Matteo ha notato che il gettone restava attivo anche senza accesso. Era voluto e scritto
(termini 1.2, privacy 1.6), ma di fatto girava attorno al muro: il gettone pesca in tutto l'elenco, e con «Altro
gettone» senza limite un ospite poteva vedere tutti i posti, uno alla volta. Tra «lasciarlo com'è», «3 gettoni,
poi ACCEDI» e «gettone solo con l'account», Matteo ha scelto la seconda.

- `config.js`: `gettoniOspiti: 3` (vale solo insieme a `ospiti`). Chi non è entrato pesca 3 volte; ogni pescata
  conta, da qualunque tasto (GETTONE nella barra, «INSERISCI GETTONE» nel menu, «Altro gettone», «Pesca tra tutti
  i tipi», la controproposta di un invito). Sotto il posto uscito c'è scritto quanti ne restano («Da ospite ti
  restano 2 gettoni in questa visita. Con l'account non hanno limite.»). Dopo il terzo, al posto di «Altro gettone»
  c'è «Altri gettoni: accedi», e un nuovo tocco su GETTONE apre «GETTONI DA OSPITE FINITI» con ACCEDI O
  REGISTRATI e, sotto, l'ultimo posto uscito con «Portami lì». Chi è entrato non ha limite. `0` = gettone solo
  con l'account; senza la riga il gettone resta libero per tutti. Codice: `js/app.js`, cerca `GETTONI`.
- **«Per visita» vuol dire: finché la pagina non viene ricaricata o riaperta.** Il conto sta nella memoria della
  pagina; nel browser non si salva niente (né note, né cookie, né nella cronologia della scheda) e niente parte
  verso il database. RESTART non ridà i gettoni; ricaricare la pagina sì. È una scelta: per reggere alla ricarica
  bisognerebbe salvare un numero nel browser, cioè una nota in più da dichiarare nell'informativa e da far
  rientrare tra quelle «tecnicamente necessarie» (per il Garante italiano non è scontato che un contatore che
  limita l'uso gratuito lo sia: è un punto da legale). Se Matteo lo vuole si fa, con quella riga nell'informativa.
- **Non è una protezione**, come il muro: i posti restano in `locali.js`, pubblico.
- **Testi cambiati lo stesso giorno**: termini 1.3 (punto 2: «il gettone … tre volte per visita»; «Il gettone
  senza limite, l'elenco completo e la mappa sono riservati a chi ha un account») e privacy 1.7 («In breve» e
  «Quali dati servono davvero»: il gettone senza limite richiede l'account, e quindi l'email; in testa: per
  contare i gettoni non si salva nulla). Chi aveva accettato i termini 1.2 li rivede una volta. **Il numero «tre»
  è scritto nei due testi**: se si cambia `gettoniOspiti` vanno cambiati anche loro (la prova `coin` lo controlla).
- **Che cosa non si misura.** Non c'è un contatore di quante volte compare «GETTONI DA OSPITE FINITI» né di
  quanti da lì aprono l'accesso: `muro_accedi` conta solo chi ha visto il muro dell'elenco o della mappa. Il
  contatore `gettone` (pescate al giorno) c'è già e dovrebbe scendere. Per sapere se il limite porta iscrizioni o
  fa solo andare via le persone servirebbe un contatore nuovo, cioè una modifica al database: da fare solo con
  il sì di Matteo.

#### La pagina della classifica: `classifica.html` (dal 10 dicembre 2026)

Prima la classifica si vedeva solo dentro il profilo PLAYER, in una sezione chiusa in fondo, e solo a chi aveva
fatto l'accesso. Matteo ha chiesto una pagina apposta e ha scelto che **la veda chiunque**, anche senza account, e
che per ora ci si arrivi **solo dal profilo** («Apri la pagina della classifica ›», nella sezione «Classifica»):
nel menu iniziale entra quando ci saranno giocatori veri (il 10 dicembre: 5 account, 4 in classifica; i primi 4
iscritti erano suoi o di prova).

- **Termini e privacy non cambiano.** Chi compare l'ha scelto con la casella «Voglio comparire nella classifica
  pubblica con nickname e Coin» (non spuntata in partenza; nel profilo: «nickname e Coin sono visibili a tutti»),
  la privacy parla di «classifica pubblica» con consenso revocabile e il registro dei trattamenti (punto 4) la
  dà già come «pubblico». La funzione `public.classifica()` era già leggibile anche da chi non ha fatto
  l'accesso (`grant … to anon`): la pagina non apre niente di nuovo nel database.
- **Che cosa mostra**: i primi 50 per Coin (posizione, nickname, Coin, livello con titolo), solo chi ha la
  spunta e non è sospeso. Chi ha fatto l'accesso su quel browser (stessa sessione del gioco) vede la sua riga
  accesa con «TU» e la sua posizione; se non ha la spunta vede i suoi Coin e dove si attiva. Con meno di 10
  giocatori la pagina dice «Classifica appena aperta: bastano pochi check-in per salire sul podio»; a chi non è
  entrato propone ENTRA E GIOCA.
- **Fuori dai motori di ricerca**: `noindex` e niente sitemap. Il consenso è a comparire sul sito, non nei
  risultati di Google.
- **Legge e basta**: nessuna scrittura nel database e nessun contatore (le visite alla pagina non si contano:
  per contarle servirebbe un evento nuovo nel database, da fare solo con il sì di Matteo). Unica eccezione,
  come nel gioco: per chi è entrato e non è in elenco chiama `mio_punteggio`, che aggiorna la data dell'ultimo
  accesso usata dalla pulizia degli account inattivi.
- Prove: `coin` (classifica vista da registrato e da ospite, chi non ha la spunta, database che non risponde,
  account spenti, 320 px, accessibilità e contrasti), più la pagina aggiunta a `rete`, `accesso`, `misure`,
  `vecchi`, `fuoco` e `vivo-file`.
- **Rischio da tenere d'occhio**: il gettone è il modo più rapido di provare il sito. Tre pescate sono poche se
  nessuna convince. Se le pescate al giorno crollano e le iscrizioni non salgono, il numero si alza da `config.js`
  (e dai due testi).

#### Novità per email (newsletter): la casella c'è, gli invii no (dal 6 dicembre 2026)

Matteo ha chiesto se può raccogliere le email per una futura newsletter. Si può, a queste condizioni, ed è così
che è stata costruita (in prova insieme agli account):

- **Una casella a parte, facoltativa e non spuntata**, alla registrazione e nel profilo («Novità per email»).
  L'email data per accedere non si può usare per altro: a chi non spunta la casella si scrive solo il codice di
  accesso e ciò che riguarda il suo account (GDPR art. 5.1.b e 6.1.a; Codice privacy art. 130).
- La casella non è legata all'iscrizione: chi non la spunta si registra lo stesso (GDPR art. 7.4).
- **Prova del consenso**: nel profilo restano il sì o il no, la data in cui è stato dato, la data in cui è stato
  ritirato e la frase esatta che la persona aveva davanti (`profili.newsletter`, `newsletter_dal`,
  `newsletter_revocata`, `newsletter_testo`). Le date le scrive il database, non il browser.
- **La frase promette «al massimo una email al mese»** e dice che cosa arriva (posti nuovi e funzioni nuove).
  Se cambi idea su contenuto o frequenza, cambia la frase in `js/conto.js` (`NOVITA`) e la riga in `privacy.html`
  prima di aprire: chi ha già detto sì ha detto sì a quella frase, non a un'altra.
- Chi ha detto sì: nel database, SQL Editor →
  `select u.email, p.newsletter_dal from public.profili p join auth.users u on u.id = p.id where p.newsletter;`
  Non esiste, apposta, una funzione che dia questo elenco al sito.

**Prima del primo invio** (oggi non parte niente):

1. Scegliere un servizio per mandare le email, con server in UE e contratto sul trattamento dei dati (DPA), e
   scriverne il nome in `privacy.html` («A chi affidiamo i dati»). Non usare la posta personale in copia nascosta.
2. In fondo a ogni email: chi scrive, perché la si riceve, e un link per disiscriversi che funzioni con un tocco.
   Chi si disiscrive dal servizio va tolto anche qui (`newsletter = false`), e viceversa.
3. Niente misurazione di aperture e clic, oppure dirlo nell'informativa: è un trattamento in più.
4. Scrivere solo a chi ha `newsletter = true` in quel momento: l'elenco va riletto prima di ogni invio.
5. Farlo rientrare nella lettura del legale (punto 7 qui sopra).

Da tenere d'occhio: in alto il sito mostra «COIN» accanto al pulsante «GETTONE» (la pesca a caso, gratuita).
Se chi prova pensa che il gettone costi Coin, va cambiata una delle due parole.

Quando la lista dei posti cambia, i posti nuovi vanno aggiunti anche al database, altrimenti lì il check-in
risponde «Posto sconosciuto»: `python3 strumenti/luoghi_db.py` stampa l'SQL (non cancella mai un posto: porterebbe
via visite e recensioni). Dal 7 dicembre 2026 lo fa il giro del lunedì (l'attività programmata delle
descrizioni), come ultimo passo, attraverso il collegamento a Supabase: se quel collegamento non risponde il
passo viene saltato e lo scrive nel resoconto, e si recupera il lunedì dopo o a mano.

Da ricordare:
- i contatori contano le aperture, non le persone; chiunque potrebbe farli salire a mano: sono indicativi;
- `statistiche.html` è leggibile solo dalle email nella tabella `amministratori`: non aggiungerne altre senza motivo;
- le donazioni si segnano con giorno e importo soltanto: i nomi di chi dona restano in PayPal;
- se un giorno vuoi sapere *quante persone* (non quante aperture) servono identificativi nel browser: a quel punto
  cambia il quadro legale (consenso e banner) e va rifatta la valutazione.

#### Revisione di sicurezza del 6 dicembre 2026 (codice, accesso, database)

Fatta leggendo il codice del sito, `schema.sql` e lo stato del database vero (regole, permessi, avvisi di Supabase).
Nessuno dei difetti trovati era sfruttabile da estranei: le iscrizioni sono chiuse (`solo_amministratori`).

**Sistemato lo stesso giorno, con il sì di Matteo** (nel database vero e in `schema.sql`, `moderazione.sql`,
`accesso_monitoraggio.sql`):

1. **Una recensione nascosta non torna più pubblica.** Prima l'autore poteva cancellarla e riscriverla: tornava
   visibile e sparivano segnalazioni e decisione. Ora le recensioni non si cancellano più scrivendo nella tabella
   ma con `elimina_recensione()`: se era nascosta si cancella il testo e resta il segno della decisione, e la
   riscrittura resta nascosta finché chi gestisce il sito non la ripristina. Le segnalazioni ricordano autore e
   posto e restano anche se la recensione viene cancellata (spariscono con l'account dell'autore).
2. **La password è solo per chi gestisce il sito** (regola `password_solo_admin` su `auth.users`). A chi non è in
   `amministratori` la password viene tolta a ogni scrittura: chi chiama a mano il servizio di accesso per
   registrare l'email di un altro con una propria password resta con niente in mano. Che quell'attacco riuscisse
   era un'ipotesi non provata; ora non conta più. **Provato dal vivo** (7 dicembre 2026): l'accesso di Matteo
   con email e password, con la regola attiva. **Non provato dal vivo:** l'iscrizione vera di un giocatore con
   la regola attiva (oggi le iscrizioni sono chiuse). Va provata prima di aprire: vedi il punto 10 della lista.
3. **Chi gestisce il sito ora può decidere** (pagina di monitoraggio, riquadro «Moderazione»): vede le
   segnalazioni e le ultime recensioni, nasconde o ripristina una recensione, lascia com'è una recensione
   segnalata, sospende o riattiva un account. Ogni decisione chiede un motivo, che la persona legge nel suo
   profilo; la pagina prepara anche l'email per l'autore e per chi ha segnalato. I controlli sono nel database
   (`sono_admin()`), non nella pagina.
4. Alla registrazione il browser scrive solo nickname, consensi e versioni dei documenti: date e sospensione no.

**La regola `primo_amministratore`** (a elenco vuoto, la prima email confermata diventava amministratore): dal
7 dicembre 2026, con il sì di Matteo, non fa più parte del progetto. Amministratore è solo chi viene scritto a
mano in `amministratori`, e `accesso_monitoraggio.sql` cancella la regola se la trova. È stata cancellata anche
dal database vero lo stesso giorno. Da sapere: se l'elenco restasse vuoto nessuno sarebbe amministratore, e la
pagina di monitoraggio non si aprirebbe a nessuno finché un'email non viene rimessa in elenco dal SQL Editor di
Supabase. La nota di `COLLEGARE.md` sulla password dimenticata non dice più di svuotare quell'elenco.

**Limiti della moderazione, da sapere:**

- Una sospensione vale per l'account: chi elimina l'account e si riscrive con la stessa email riparte da capo.
  Perde però Coin, visite e recensioni, e per recensire deve tornare sul posto a fare check-in.
- Chi segnala riceve l'esito solo se Matteo gli scrive (il link è già pronto dopo ogni decisione): sul sito non
  c'è un elenco «le mie segnalazioni».
- Le email di autore e segnalante compaiono solo nei link «Scrivi…» del pannello, mai in pagina.
- Le segnalazioni decise da più di 12 mesi si cancellano ogni volta che si apre il pannello.

**Come si verifica un check-in, e fin dove (regole strette il 7 dicembre 2026, su richiesta di Matteo):**

- Il telefono dice dove si trova; la distanza dal posto la calcola il database, non il sito: vale entro **100 m**
  (prima 150). La posizione non viene salvata. Restano i limiti di prima: 15 check-in al giorno, una visita per
  posto al giorno.
- **Pausa tra due posti diversi: 10 minuti.** In più deve essere passato il tempo che serve a coprire la distanza
  tra i due posti a non più di **200 km/h in linea d'aria**. La soglia è alta apposta: nella lista ci sono città
  collegate dall'alta velocità (Roma, Firenze, Bologna, Milano, Napoli), e a 90 km/h, la prima idea, sarebbe stato
  respinto chi viaggia davvero in treno. Quindi la regola della velocità ferma solo i salti da una città
  all'altra; dentro una città il freno è la pausa.
- Per far rispettare la pausa `profili` tiene ora e posto dell'**ultimo** check-in (`ultimo_checkin`,
  `ultimo_checkin_luogo`): li scrive solo `fai_checkin`, e ogni check-in sostituisce il precedente. È scritto
  nella privacy (tabella dei dati).
- Nel riquadro «Moderazione» c'è l'elenco **«Check-in insoliti»**: chi, negli ultimi 30 giorni, ha fatto 8 o più
  check-in in un giorno, o in 4 o più quartieri o località lo stesso giorno. È un segnale da guardare, non una prova.
- **Limite da sapere:** la posizione la dichiara il telefono. Chi usa un'app che la falsifica passa il controllo
  della distanza; queste regole rendono barare in serie più lento e più visibile, non impossibile. È uno dei
  motivi per cui i Coin non valgono niente.

**Foto dei giocatori: chieste da Matteo il 7 dicembre 2026, non fatte. Progetto a parte, da fare dopo l'apertura degli account.**

- Che cosa ha chiesto: foto **del cibo o del posto**, facoltative, oppure al posto della posizione quando il
  telefono non la dà.
- Una foto non può sostituire la posizione da sola: un sito non può obbligare a scattare sul momento (si carica
  qualunque immagine, anche presa in rete), e nessun programma qui controlla che cosa c'è nella foto. Una foto
  può valere come check-in solo dopo che Matteo l'ha guardata e approvata, una per una.
- Che cosa comporta, prima di accenderle: spazio per le immagini (Supabase Storage, con i limiti del piano
  gratuito) e CSP da aprire; controllo prima che una foto diventi pubblica (volti, minori, contenuti illeciti,
  immagini altrui); togliere i dati nascosti nel file (luogo e ora dello scatto); termini (che cosa si può
  caricare, licenza al sito, rimozione) e privacy (dato nuovo, conservazione, versione nuova); cancellazione
  insieme all'account; segnalazione anche per le foto.
- **Deciso da Matteo il 7 dicembre 2026: dopo l'apertura degli account**, non prima. Non rientrano quindi tra le
  cose da fare per aprire; quando si comincia, i punti qui sopra vanno decisi con lui uno per uno.

**Da controllare nella dashboard di Supabase** (da qui non si vede): Authentication → «Confirm email» acceso,
accessi anonimi spenti, nessun altro fornitore acceso, Site URL e indirizzi di ritorno esatti, lunghezza e
scadenza del codice, rotazione dei token.

**Mancano, da decidere:** una protezione dai robot sul modulo che chiede il codice (CAPTCHA: richiede di toccare
la CSP e la privacy); regole sui nickname (maiuscole e minuscole uguali, nomi riservati, pausa tra un cambio e
l'altro); recensioni «verificate» finte fatte in serie con posizione falsa e indirizzi email usa e getta.

**Piccolezze sistemate il 7 dicembre 2026:**
- `ultimo_accesso` si aggiorna ogni volta che il sito si apre con l'accesso fatto, non più solo al check-in: lo
  fa `mio_punteggio()` nel database; il browser non può più scriverlo. Così la pulizia a 24 mesi non cancellerà
  chi entra senza fare check-in.
- `recensioni_pubbliche.creata` mostra solo il giorno (la mezzanotte di quel giorno, ora di Roma), non l'ora.
- Nella CSP di `index.html` e `statistiche.html` il sito può collegarsi solo all'indirizzo esatto del progetto
  Supabase, lo stesso scritto in `config.js`. Se un giorno il progetto cambia vanno cambiati tutti e tre: la
  prova `rete` si accorge se non coincidono.

**Piccolezza rimasta:** la protezione dalle password già rubate è spenta (forse serve un piano a pagamento: da
verificare).

**Controllato, a posto:** regole e permessi su tutte le tabelle; Coin e recensioni non falsificabili chiamando
il database a mano; funzioni con `search_path` fisso; nessuna SQL injection; le viste pubbliche non mostrano
email né identificativi; le funzioni di amministrazione controllano `sono_admin()` nel database; testi degli
utenti sempre filtrati prima di finire in pagina; CSP con `script-src 'self'`; nessuna chiave segreta nel sito.

### Accettazione dei termini

Alla prima visita, e quando cambia `versioneTermini` in `config.js`, compare una finestra in basso: finché non
si preme “Accetto i termini” il gioco non parte. Nel browser si salva solo la versione accettata (`sns-termini`).
Non è un banner per i cookie: il sito non usa cookie di tracciamento, quindi quel consenso non serve.
Quando cambi termini o informativa in modo importante, alza i numeri di versione in `config.js` e nelle due pagine.

## 3. Da fare nel tempo

- **Segnalazioni**: almeno una volta a settimana guarda Table Editor → `segnalazioni` con
  `gestita` vuoto. Per rimuovere: in `recensioni` metti `stato = 'nascosta'`; in `segnalazioni`
  compila `esito`, `motivazione_esito`, `gestita`. Scrivi all’autore (email da Authentication → Users)
  il motivo e come contestare. Tieni la traccia: serve a dimostrare la diligenza.
- **Richieste privacy** via email: rispondi entro 30 giorni. Prima verifica che chi scrive sia
  davvero il titolare dell’account (es. rispondendo dall’email registrata).
- **Violazioni di dati** (accessi non autorizzati, chiave service_role esposta, ecc.): valuta il
  rischio e, se c’è, notifica al Garante entro 72 ore (servizio online sul sito del Garante);
  annota comunque l’accaduto in un registro interno. Ruota subito le chiavi in Supabase.
- **Aggiornamenti**: una volta ogni qualche mese aggiorna supabase-js e Leaflet (`vendor/`).
- **Backup**: controlla quali backup offre il tuo piano Supabase; se non ce ne sono,
  esporta il database periodicamente (Database → Backups o `pg_dump`).

## 4. Registro dei trattamenti (modello)

Una persona fisica senza dipendenti non è sempre obbligata (art. 30.5 GDPR), ma qui il
trattamento è continuativo: tieni questo registro aggiornato.

| Trattamento | Dati | Interessati | Base giuridica | Destinatari | Extra UE | Conservazione | Misure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Account e accesso | email, nickname, 14+, versioni documenti, date | utenti registrati | contratto | Supabase, fornitore SMTP | SCC (supporto Supabase) | fino a cancellazione o 24 mesi di inattività | RLS, OTP, HTTPS |
| Gioco (visite, punti) | posto, giorno | utenti registrati | contratto | Supabase | come sopra | come l’account | scrittura solo via funzioni server |
| Recensioni pubbliche | voto, testo, nickname | utenti registrati | contratto | pubblico | — | fino a cancellazione | moderazione, limiti |
| Classifica | nickname, punti | utenti che aderiscono | consenso | pubblico | — | fino a revoca | opt-in |
| Moderazione (DSA) | segnalazioni, decisioni | segnalanti, autori | obbligo legale | — | — | 12 mesi dopo la decisione | accesso solo admin |
| Log del sito | IP, user agent | visitatori | legittimo interesse | GitHub | DPF | secondo GitHub | — |

## 5. Valutazione d’impatto (DPIA): perché non è obbligatoria, oggi

Il check-in tratta un dato di posizione, ma in modo puntuale, su richiesta dell’utente, senza
tracciamento continuo e senza conservare coordinate o orari. Non c’è profilazione né decisioni
automatizzate, e la scala è piccola. Se in futuro aggiungessi tracciamento continuo, premi,
pubblicità o analisi dei comportamenti, rifai questa valutazione.

## 6. Limiti noti

- GitHub Pages non permette di impostare header HTTP (es. `frame-ancestors` contro il clickjacking,
  `Permissions-Policy`). La CSP è nel meta tag. Per header completi pubblica tramite
  Cloudflare Pages o Netlify, o metti Cloudflare davanti al dominio.
- La posizione GPS si può falsificare: i Coin sono un gioco, non una prova di presenza.
- Le recensioni sono verificate dal check-in, non dall’acquisto.
