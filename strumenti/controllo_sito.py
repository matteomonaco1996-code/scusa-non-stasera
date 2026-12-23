#!/usr/bin/env python3
"""Guarda se il sito pubblicato e il suo database rispondono. Lo lancia .github/workflows/controllo.yml.

    python3 strumenti/controllo_sito.py [file dove scrivere l'esito]

Esce con 0 se va tutto bene, con 1 se qualcosa non va anche dopo tre tentativi a distanza di un minuto.
Legge soltanto: non apre la pagina come un visitatore, quindi non tocca i contatori delle visite.
"""
import json
import os
import re
import socket
import ssl
import sys
import time
import urllib.request

SITO = os.environ.get("CONTROLLO_SITO", "https://ristomat.click/")
ATTESA = int(os.environ.get("CONTROLLO_ATTESA", "60"))
GIORNI_CERTIFICATO = 14


def leggi(url, testate=None):
    r = urllib.request.Request(url, headers={"User-Agent": "controllo-sito", **(testate or {})})
    with urllib.request.urlopen(r, timeout=20) as x:
        return x.read().decode("utf-8", "replace")


def contiene(percorso, atteso):
    if atteso not in leggi(SITO + percorso):
        raise ValueError("risponde, ma il contenuto non è quello giusto")


def database(percorso):
    conf = leggi(SITO + "config.js")
    url = re.search(r'supabaseUrl:\s*"([^"]+)"', conf).group(1)
    chiave = re.search(r'supabaseKey:\s*"([^"]+)"', conf).group(1)   # la chiave pubblica, quella del browser
    return json.loads(leggi(url + percorso, {"apikey": chiave}))


def posti():
    if len(database("/rest/v1/luoghi?select=id&limit=1")) != 1:
        raise ValueError("la tabella dei posti risulta vuota")


def certificato():
    host = re.sub(r"^https://|/.*$", "", SITO)
    with socket.create_connection((host, 443), timeout=20) as s:
        with ssl.create_default_context().wrap_socket(s, server_hostname=host) as t:
            giorni = (ssl.cert_time_to_seconds(t.getpeercert()["notAfter"]) - time.time()) / 86400
    if giorni < GIORNI_CERTIFICATO:
        raise ValueError(f"scade tra {int(giorni)} giorni e non è stato rinnovato")


CONTROLLI = [
    ("La pagina del gioco", lambda: contiene("", "js/app.js")),
    ("Il programma del gioco", lambda: contiene("js/app.js", "window.SNS")),
    ("La lista dei posti", lambda: contiene("locali.js", "window.RISTOMAT")),
    ("La pagina della classifica", lambda: contiene("classifica.html", "js/classifica.js")),
    ("Il certificato (il lucchetto)", certificato),
    ("Il database", posti),
    ("Il servizio degli accessi", lambda: database("/auth/v1/health")),
]


def main():
    rotti = {nome: "" for nome, _ in CONTROLLI}
    for giro in range(3):
        if giro:
            time.sleep(ATTESA)
        for nome, prova in CONTROLLI:
            if nome not in rotti:
                continue
            try:
                prova()
                del rotti[nome]
            except Exception as e:  # qualunque intoppo conta come «non risponde»
                rotti[nome] = f"{type(e).__name__}: {e}"[:200]
        if not rotti:
            break
    righe = [f"- {'❌' if n in rotti else '✅'} {n}" + (f": `{rotti[n]}`" if n in rotti else "") for n, _ in CONTROLLI]
    testo = ("Non risponde, dopo tre tentativi:" if rotti else "Tutto risponde:") + "\n\n" + "\n".join(righe) + "\n"
    if len(sys.argv) > 1:
        with open(sys.argv[1], "w", encoding="utf-8") as f:
            f.write(testo)
    else:
        print(testo)
    return 1 if rotti else 0


if __name__ == "__main__":
    sys.exit(main())
