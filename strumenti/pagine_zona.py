#!/usr/bin/env python3
"""Scrive le pagine per zona (per esempio roma/trastevere.html) da pagine_zona.json e locali.js.

    python3 strumenti/pagine_zona.py

Nomi, indirizzi e testi vengono sempre dalla lista: la nota di Matteo se c'è, altrimenti la riga IN BREVE.
Un posto uscito dalla lista (chiuso o tolto) sparisce dalla pagina e viene detto qui.
"""
import json
import re
import sys
from html import escape
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
SITO = "https://ristomat.click/"
TIPI = {"trattoria": "Trattoria", "ristorante": "Ristorante", "pizza": "Pizza", "vino": "Vino", "bar": "Bar", "dolce": "Dolce e caffè",
        "mondo": "Cucina dal mondo", "street": "Al volo", "pesce": "Pesce", "carne": "Carne", "bottega": "Bottega", "altro": "Altro"}

PAGINA = """<!DOCTYPE html>
<html lang="it">
<head>
<!-- Generata da strumenti/pagine_zona.py: non modificare a mano, si cambia pagine_zona.json -->
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{titolo} · Ristomat</title>
<link rel="canonical" href="{url}">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<meta name="description" content="{descrizione}">
<meta name="theme-color" content="#691421">
<link rel="icon" type="image/svg+xml" href="/img/gettone.svg">
<link rel="icon" type="image/png" sizes="32x32" href="/img/icona-32.png">
<link rel="apple-touch-icon" href="/img/icona-180.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="it_IT">
<meta property="og:site_name" content="Ristomat">
<meta property="og:title" content="{titolo}">
<meta property="og:description" content="{descrizione}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{sito}img/anteprima.png">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">
{dati}
</script>
<link rel="preload" href="/fonts/jersey-10-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/figtree-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/stile.css">
</head>
<body>
<main class="cl zp">
  <p class="cl-torna"><a href="/">◀ Ristomat</a></p>
  <h1>{titolo}</h1>
  <p class="cl-sotto">{intro}</p>
{gruppi}
  <section class="cl-invito" aria-labelledby="zp-gioca">
    <h2 id="zp-gioca">Non sai scegliere?</h2>
    <p>Gli altri posti di {quartiere} sono nel gioco, sulla mappa: per vederli tutti serve un account, gratis. Se non ti decidi, tira il gettone e sceglie lui.</p>
    <a class="btn" href="/?quartiere={q}">GIOCA A {maiuscolo}</a>
  </section>
  <p class="cl-nota">Orari e chiusure cambiano: controlla su Maps prima di andare. <a href="/privacy.html">Privacy</a> · <a href="/termini.html">Termini</a></p>
</main>
</body>
</html>
"""


def leggi_locali():
    testo = (ROOT / "locali.js").read_text("utf-8")
    inizio = testo.index("[", testo.index("window.RISTOMAT ="))
    return {x["id"]: x for x in json.loads(testo[inizio:testo.index("];", inizio) + 1])}


def via(x):
    return re.sub(r",\s*\d{5}.*$", "", x["a"])


def scheda(x):
    maps = "https://www.google.com/maps/search/?api=1&query=" + quote(f"{x['n']}, {x['a']}", safe="")
    return (f'    <li>\n      <h3>{escape(x["n"])}</h3>\n      <p class="zp-dove">{TIPI[x["t"]]} · {escape(via(x))}</p>\n'
            f'      <p>{escape(x.get("nt") or x.get("dr"))}</p>\n'
            f'      <a href="{escape(maps)}" target="_blank" rel="noopener noreferrer" aria-label="Apri su Maps: {escape(x["n"])}">Apri su Maps</a>\n    </li>')


def main():
    locali = leggi_locali()
    for percorso, z in json.loads((ROOT / "pagine_zona.json").read_text("utf-8")).items():
        if percorso.startswith("_"):
            continue
        url, gruppi, tutti = SITO + percorso, [], []
        for g in z["gruppi"]:
            buoni = []
            for i in g["posti"]:
                x = locali.get(i)
                if not x or x["q"] != z["quartiere"] or not (x.get("nt") or x.get("dr")):
                    print(f"ATTENZIONE {percorso}: il posto {i} non è più in lista, non è in zona o non ha un testo: saltato", file=sys.stderr)
                    continue
                buoni.append(x)
            if buoni:
                gruppi.append(f'  <h2>{escape(g["nome"])}</h2>\n  <ul class="zp-lista">\n' + "\n".join(map(scheda, buoni)) + "\n  </ul>")
                tutti += buoni
        dati = {"@context": "https://schema.org", "@type": "ItemList", "name": z["titolo"], "url": url, "numberOfItems": len(tutti),
                "itemListElement": [{"@type": "ListItem", "position": n, "item": {"@type": "FoodEstablishment", "name": x["n"], "address": x["a"]}}
                                    for n, x in enumerate(tutti, 1)]}
        testo = PAGINA.format(titolo=escape(z["titolo"]), descrizione=escape(z["descrizione"]), intro=escape(z["intro"]), url=url, sito=SITO,
                              dati=json.dumps(dati, ensure_ascii=False, indent=1).replace("<", "\\u003c"), gruppi="\n".join(gruppi),
                              quartiere=escape(z["quartiere"]), q=quote(z["quartiere"]), maiuscolo=escape(z["quartiere"].upper()))
        file = ROOT / (percorso + ".html")
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(testo, "utf-8")
        print(f"{percorso}.html: {len(tutti)} posti")


if __name__ == "__main__":
    main()
