#!/usr/bin/env python3
# USATO il 9 dicembre 2026: l'apertura è fatta. Resta come traccia di che cosa è cambiato quel giorno; rilanciarlo
# non fa nulla (si ferma al primo controllo, perché i testi da sostituire non ci sono più).
#
# Apertura degli account a tutti: le modifiche al sito da pubblicare INSIEME, lo stesso giorno, e solo dopo che la
# prova di iscrizione vera è passata (LEGALE_E_SICUREZZA.md, «Account e Coin in prova», punto 10).
#
#   python3 strumenti/apertura_account.py . "8 dicembre 2026"      (dalla cartella del sito; il giorno è quello vero)
#   cd prove && node tutte.js                                       (devono passare tutte)
#   git add -A && git commit && git push                            (la pubblicazione parte da sola)
#
# Che cosa cambia: config.js (conto: true, versioni 1.2 e 1.6), termini.html (1.2), privacy.html (1.6, con Brevo),
# la riga «Non ricevi nulla in cambio, nemmeno Coin» nelle finestre delle donazioni, le versioni scritte nelle prove.
# Si lancia una volta sola: se un testo di partenza non è quello atteso si ferma senza toccare altro in quel file.
# Non tocca le note (LEGALE_E_SICUREZZA.md, COLLEGARE.md, README.md): quelle si scrivono a mano con i fatti del giorno.
# Dopo l'apertura questo file non serve più e si può togliere.
import sys, re, glob, os

radice, giorno = sys.argv[1], sys.argv[2]
dal = ("dall’" if re.match(r"(8|11)\b", giorno) else "dal ") + giorno      # «dall’8 dicembre», «dal 9 dicembre»
breve = " ".join(giorno.split()[:2])                                        # «8 dicembre»
dal_breve = ("dall'" if re.match(r"(8|11)\b", giorno) else "dal ") + giorno

def cambia(file, coppie):
    p = os.path.join(radice, file)
    t = open(p, encoding="utf-8").read()
    for a, b, *n in coppie:
        n = n[0] if n else 1
        assert t.count(a) == n, (file, t.count(a), a[:90])
        t = t.replace(a, b)
    open(p, "w", encoding="utf-8").write(t)

# ---------- config.js ----------
cambia("config.js", [
    ('  conto: "prova",   // in prova dal 6 dicembre 2026: per tutti gli altri il sito resta com\'era, senza account',
     f'  conto: true,   // aperti a tutti {dal_breve} (prima, dal 6 dicembre, in prova: si vedevano solo con ?conto=prova)'),
    ("  // Muro dell'accesso: vale solo dove gli account sono accesi (oggi, quindi, solo con ?conto=prova).",
     f"  // Muro dell'accesso: vale solo dove gli account sono accesi ({dal_breve}: per tutti)."),
    ('versioneTermini: "1.1",', 'versioneTermini: "1.2",'),
    ('versionePrivacy: "1.5",', 'versionePrivacy: "1.6",'),
])

# ---------- termini.html: versione 1.2 ----------
cambia("termini.html", [
    ("<p>Versione 1.1 · in vigore dal 11 novembre 2026. Ultimo ritocco al testo: 7 dicembre 2026 (",
     f"<p>Versione 1.2 · in vigore {dal}. Che cosa cambia rispetto alla versione 1.1: gli account sono aperti a tutti, e l’elenco completo dei posti e la mappa richiedono un account gratuito (punto 2). Ritocchi precedenti, fatti alla versione 1.1: 7 dicembre 2026 ("),
    ("Non siamo affiliati ai locali e non riceviamo compensi da loro.</p>\n",
     "Non siamo affiliati ai locali e non riceviamo compensi da loro.</p>\n"
     "  <p><b>Che cosa vedi senza account.</b> Senza account puoi usare il gettone (un posto a caso), proporre un posto a qualcuno e vedere i primi posti di ogni elenco. L’elenco completo e la mappa sono riservati a chi ha un account: è gratuito e basta un’email.</p>\n"),
])

# ---------- privacy.html: versione 1.6 ----------
cambia("privacy.html", [
    ("<p>Versione 1.5 · in vigore dal 12 novembre 2026. Ultimo ritocco al testo: 7 dicembre 2026 (",
     f"<p>Versione 1.6 · in vigore {dal}. Che cosa cambia rispetto alla versione 1.5: gli account sono aperti a tutti; l’elenco completo dei posti e la mappa richiedono un account gratuito, e quindi un’email; le email con il codice di accesso le spedisce Brevo, ora indicata tra i fornitori; scritto che il sito legge dal database le medie dei voti dei posti. Ritocchi precedenti, fatti alla versione 1.5: 7 dicembre 2026 ("),
    ("<li>Puoi usare il sito <b>senza account</b>: in quel caso non raccogliamo dati su di te, salvo i log tecnici del servizio che ospita il sito.</li>",
     "<li><b>Senza account</b> puoi usare il gettone, gli inviti e vedere i primi posti di ogni elenco: in quel caso non raccogliamo dati su di te, salvo i log tecnici dei servizi che ospitano il sito e il database. Per l’elenco completo e la mappa serve un <b>account gratuito</b>.</li>"),
    ("Classifica e novità per email sono facoltative: se non le attivi, l’account funziona lo stesso.</p>",
     "Classifica e novità per email sono facoltative: se non le attivi, l’account funziona lo stesso. Senza account restano il gettone, gli inviti e i primi posti di ogni elenco; l’elenco completo e la mappa richiedono l’account, e quindi l’email.</p>"),
    # la lettura delle medie dei voti non è un contatore: sta in un capoverso suo, dopo l'elenco dei contatori;
    # e con «non tracciare» acceso quella lettura resta (provato in conta-vero.js): la riga lo dice
    ("(Do Not Track o Global Privacy Control): il sito la rispetta e non manda nulla.</li>\n  </ul>\n",
     "(Do Not Track o Global Privacy Control): il sito la rispetta e ai contatori non manda nulla.</li>\n  </ul>\n"
     "  <p><b>Le medie dei voti.</b> A ogni apertura il sito legge dal database le medie dei voti dei posti, che sono pubbliche. È una lettura anonima, uguale per tutti, con o senza account, e non lascia traccia nei contatori; come per ogni richiesta in rete, Supabase riceve tecnicamente il tuo indirizzo IP per poter rispondere.</p>\n"),
    ("<li><b>Fornitore di posta elettronica</b>: invio delle email con il codice di accesso. Gli account non sono ancora attivi; il fornitore, con server nell’Unione europea, sarà indicato qui prima dell’attivazione. Le novità per email non sono ancora partite: il servizio usato per inviarle sarà indicato qui prima del primo invio.</li>",
     "<li><b>Brevo</b> (Sendinblue SAS, 17 rue Salneuve, 75017 Parigi, Francia): spedisce le email con il codice di accesso. Riceve il tuo indirizzo email e il testo del messaggio, e li tratta per nostro conto, come responsabile del trattamento (art. 28 GDPR), in base all’accordo sul trattamento dei dati allegato alle sue condizioni d’uso. Brevo dichiara che i server su cui conserva i dati sono tutti nell’Unione europea (Francia, Germania, Belgio). Le novità per email non sono ancora partite: il servizio usato per inviarle sarà indicato qui prima del primo invio.</li>"),
])

# ---------- index.html: la riga sulle donazioni (c'è due volte: finestra della moneta e «Prima di andare») ----------
cambia("index.html", [
    ("Solo per maggiorenni. Non siamo un ente benefico: la somma non è detraibile.",
     "Solo per maggiorenni. Non ricevi nulla in cambio<span class=\"solo-conto\">, nemmeno Coin</span>. Non siamo un ente benefico: la somma non è detraibile.", 2),
])

# ---------- le prove: la versione dei termini già accettata, e quelle scritte nelle pagine ----------
n = 0
for f in sorted(glob.glob(os.path.join(radice, "prove", "sito", "*.js"))):
    t = open(f, encoding="utf-8").read()
    if "'sns-termini', '1.1'" in t:
        n += t.count("'sns-termini', '1.1'")
        open(f, "w", encoding="utf-8").write(t.replace("'sns-termini', '1.1'", "'sns-termini', '1.2'"))
cambia("prove/sito/vivo3.js", [
    ("['privacy.html', /Versione 1\\.5/], ['termini.html', /Versione 1\\.1/]", "['privacy.html', /Versione 1\\.6/], ['termini.html', /Versione 1\\.2/]"),
])
# ---------- coin.js: la riga sulle donazioni nomina i Coin solo dove gli account sono accesi ----------
cambia("prove/sito/coin.js", [
    ("""  dico('…e la riga sulla posizione non parla di check-in', await p.evaluate(() => !/check-in/i.test(document.querySelector('#privacy-pos').textContent)));
""",
     """  dico('…e la riga sulla posizione non parla di check-in', await p.evaluate(() => !/check-in/i.test(document.querySelector('#privacy-pos').textContent)));
  dico('…e nelle finestre delle donazioni «Non ricevi nulla in cambio» non nomina i Coin', await p.evaluate(() => { const e = [...document.querySelectorAll('#dlg-moneta small .solo-conto, #dlg-vai small .solo-conto')]; return e.length === 2 && e.every((x) => getComputedStyle(x).display === 'none' && /Non ricevi nulla in cambio/.test(x.parentElement.textContent)); }));
"""),
    ("""  dico('la riga sulla posizione dice che parte solo al check-in', await p.evaluate(() => /solo quando fai un check-in/.test(document.querySelector('#privacy-pos').textContent)));
""",
     """  dico('la riga sulla posizione dice che parte solo al check-in', await p.evaluate(() => /solo quando fai un check-in/.test(document.querySelector('#privacy-pos').textContent)));
  dico('nelle due finestre delle donazioni: «Non ricevi nulla in cambio, nemmeno Coin»', await p.evaluate(() => { const e = [...document.querySelectorAll('#dlg-moneta small .solo-conto, #dlg-vai small .solo-conto')]; return e.length === 2 && e.every((x) => getComputedStyle(x).display !== 'none' && /Non ricevi nulla in cambio, nemmeno Coin\\./.test(x.parentElement.textContent)); }));
"""),
])
print(f"fatto: config, termini 1.2, privacy 1.6, riga donazioni, {n} righe 'sns-termini' nelle prove · in vigore {dal}")
