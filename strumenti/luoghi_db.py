#!/usr/bin/env python3
"""Allinea la tabella public.luoghi del database a supabase/luoghi.sql, senza ricaricare tutto.

Serve da quando nel database ci sono gli account (6 dicembre 2026): il check-in controlla la distanza
dal posto leggendo public.luoghi, quindi un posto nuovo della lista va aggiunto anche lì.

Uso, dalla cartella del sito, dopo aver pubblicato le modifiche alla lista:
  1. nel database:   select obj_description('public.luoghi'::regclass);
     risponde «allineata a supabase/luoghi.sql del commit <codice>»
  2. python3 strumenti/luoghi_db.py <codice>
     stampa l'SQL da eseguire nel database (oppure «niente da fare»)

Aggiunge e corregge soltanto: non cancella mai un posto, perché cancellarlo porterebbe via anche le
visite e le recensioni di chi c'è stato. I posti usciti dalla lista vengono solo elencati.
"""
import re
import subprocess
import sys

FILE = "supabase/luoghi.sql"


def git(*argomenti):
    return subprocess.run(["git", *argomenti], check=True, capture_output=True, text=True).stdout


def main():
    if len(sys.argv) != 2 or not re.fullmatch(r"[0-9a-f]{7,40}", sys.argv[1]):
        sys.exit(__doc__)
    da, a = sys.argv[1], git("rev-parse", "--short", "HEAD").strip()
    if git("status", "--porcelain", "--", FILE).strip():
        sys.exit(f"{FILE} ha modifiche non ancora pubblicate: prima commit e push, poi questo comando.")
    aggiunte, tolte = {}, {}
    for riga in git("diff", "--unified=0", da, "HEAD", "--", FILE).splitlines():
        m = re.match(r"^([+-])(\('(\d+)', .*\)),?$", riga)
        if m:
            (aggiunte if m.group(1) == "+" else tolte)[m.group(3)] = m.group(2)
    uscite = [t for i, t in tolte.items() if i not in aggiunte]
    if not aggiunte:
        print(f"-- Niente da fare: tra {da} e {a} nessun posto aggiunto o cambiato.")
    else:
        print(f"-- {len(aggiunte)} posti aggiunti o cambiati tra {da} e {a}")
        print("insert into public.luoghi (id, nome, lat, lon, quartiere, citta, tipo) values")
        print(",\n".join(aggiunte.values()))
        print("on conflict (id) do update set nome = excluded.nome, lat = excluded.lat, lon = excluded.lon,")
        print("  quartiere = excluded.quartiere, citta = excluded.citta, tipo = excluded.tipo, aggiornato = now();")
    print(f"comment on table public.luoghi is 'allineata a supabase/luoghi.sql del commit {a}';")
    for t in uscite:
        print(f"-- uscito dalla lista (nel database resta, con le sue visite e recensioni): {t}")


if __name__ == "__main__":
    main()
