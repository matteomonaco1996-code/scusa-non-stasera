// Moderazione (supabase/moderazione.sql e le regole di schema.sql che la riguardano), su un database di prova:
// recensioni nascoste che non tornano pubbliche, segnalazioni che restano, account sospesi, poteri di chi gestisce il sito.
//   node strumenti/test_moderazione.mjs supabase/schema.sql supabase/luoghi.sql supabase/statistiche.sql supabase/moderazione.sql
import { PGlite } from "./_pglite.mjs";
import fs from "node:fs";
const db = new PGlite();
let falliti = 0;
const ok = (m) => console.log("  ✓", m), ko = (m) => { console.log("  ✗", m); falliti++; };
const check = (c, m, x) => (c ? ok(m) : ko(m + " → " + JSON.stringify(x)));
const q = async (s) => (await db.query(s)).rows;
async function deveFallire(sql, m, attesa) {
  try { await db.exec(sql); ko(m + " (doveva fallire)"); }
  catch (e) { const t = e.message.split("\n")[0]; attesa && !attesa.test(t) ? ko(m + " → rifiutato, ma con un altro messaggio: " + t) : ok(m + " → " + t.slice(0, 80)); }
}
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, created_at timestamptz default now(), last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
const [schema, luoghi, statistiche, moderazione] = process.argv.slice(2, 6).map((f) => fs.readFileSync(f, "utf8"));
await db.exec(schema); await db.exec(luoghi); await db.exec(statistiche);
await db.exec(moderazione); await db.exec(moderazione); ok("schema, luoghi, statistiche e moderazione eseguiti (moderazione.sql due volte)");

const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222", CAPO = "99999999-9999-9999-9999-999999999999";
const X = "1630696637701112352", Y = "17842119051975066523";   // due posti della lista, in due quartieri
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values
  ('${A}', 'autore@example.org', now()), ('${B}', 'lettrice@example.org', now()), ('${CAPO}', 'capo@example.org', now());
  insert into public.amministratori (email) values ('capo@example.org');`);
const come = async (uid, ruolo = "authenticated") => db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role ${ruolo};`);
const capo = () => come(CAPO), radice = () => come("", "postgres");
const pannello = async () => { await capo(); return (await q(`select public.moderazione() j`))[0].j; };
const pubbliche = async () => { await come("", "anon"); return q(`select luogo, carattere, nickname from public.recensioni_pubbliche order by luogo`); };
const profilo = (id, nick) => `insert into public.profili (id, nickname, eta_confermata, termini_versione, privacy_versione) values ('${id}', '${nick}', true, '1.5', '1.5')`;

console.log("Si parte: un autore con due recensioni, una lettrice");
await come(A); await db.exec(profilo(A, "autore"));
await db.exec(`update public.profili set in_classifica = true where id = '${A}'`);
await db.exec(`select public.fai_checkin('${X}', 41.91110, 12.45670)`);
await radice(); await db.exec(`update public.profili set ultimo_checkin = now() - interval '1 hour' where id = '${A}'`); await come(A);   // tra due posti diversi c'è una pausa
await db.exec(`select public.fai_checkin('${Y}', 41.86491, 12.47174)`);
await db.exec(`select public.scrivi_recensione('${X}', 1, 'Un posto di ladri', 'Il cameriere Mario è un truffatore', '{}')`);
await db.exec(`select public.scrivi_recensione('${Y}', 5, 'Ottimo', 'Prendi il supplì', '{}')`);
const puntiPrima = (await q(`select public.mio_punteggio() j`))[0].j.punti;
await come(B); await db.exec(profilo(B, "lettrice"));
check((await pubbliche()).length === 2, "le due recensioni sono pubbliche");
await come(A);
await deveFallire(`delete from public.recensioni where luogo = '${X}'`, "una recensione non si cancella più scrivendo direttamente nella tabella", /permission denied/);
await deveFallire(`update public.recensioni set stato = 'pubblicata' where luogo = '${X}'`, "…né si modifica direttamente", /permission denied/);
await deveFallire(`insert into public.profili (id, nickname, eta_confermata, termini_versione, privacy_versione, creato) values ('${A}', 'x', true, '1', '1', '2000-01-01')`, "alla registrazione non si scrive la data di creazione", /permission denied/);

console.log("Segnalare");
const idX = async () => { await radice(); return (await q(`select id from public.recensioni where utente = '${A}' and luogo = '${X}'`))[0].id; };
const idY = async () => { await radice(); return (await q(`select id from public.recensioni where utente = '${A}' and luogo = '${Y}'`))[0]?.id; };
const rx = await idX();
await come(B);
await db.exec(`insert into public.segnalazioni (recensione, segnalante, motivo, dettagli) values (${rx}, '${B}', 'offensiva', 'Accusa una persona per nome')`);
await radice();
let s = (await q(`select autore, luogo, gestita from public.segnalazioni`))[0];
check(s.autore === A && s.luogo === X && s.gestita === null, "la segnalazione si segna da sola di chi è la recensione e di quale posto parla", s);
await come(B);
await deveFallire(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${rx}, '${B}', 'spam')`, "la stessa persona non segnala due volte la stessa recensione", /duplicate|unique/);
await deveFallire(`insert into public.segnalazioni (recensione, segnalante, motivo) values (999999, '${B}', 'spam')`, "non si segnala una recensione che non esiste", /non c'è più/);
await deveFallire(`insert into public.segnalazioni (recensione, segnalante, motivo, esito) values (${rx}, '${B}', 'spam', 'rimossa')`, "chi segnala non scrive l'esito", /permission denied/);
await come(A);
await deveFallire(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${rx}, '${A}', 'altro')`, "non si segnala una propria recensione", /tua recensione/);

console.log("Chi non gestisce il sito non decide niente");
for (const [chi, ruolo, nome] of [[B, "authenticated", "un utente qualunque"], ["", "anon", "un visitatore"]]) {
  await come(chi, ruolo);
  await deveFallire(`select public.moderazione()`, `${nome} non legge il pannello`, /riservato|permission denied/);
  await deveFallire(`select public.modera_recensione(${rx}, true, 'perché sì')`, `${nome} non nasconde recensioni`, /riservato|permission denied/);
  await deveFallire(`select public.decidi_segnalazione(1, 'ok')`, `${nome} non chiude segnalazioni`, /riservato|permission denied/);
  await deveFallire(`select public.sospendi_utente('${A}', true, 'perché sì')`, `${nome} non sospende nessuno`, /riservato|permission denied/);
}
await come(A);
await deveFallire(`update public.profili set sospeso_dal = null where id = '${A}'`, "nessuno tocca la propria sospensione", /permission denied/);

console.log("Chi gestisce il sito: nascondere");
let p = await pannello();
check(p.segnalazioni.length === 1 && p.segnalazioni[0].carattere === "Un posto di ladri" && p.segnalazioni[0].da === "lettrice" && p.segnalazioni[0].autore_nick === "autore"
  && p.segnalazioni[0].autore_email === "autore@example.org" && p.segnalazioni[0].da_email === "lettrice@example.org" && p.segnalazioni[0].posto && p.segnalazioni[0].dettagli.startsWith("Accusa")
  && !p.segnalazioni[0].cancellata && !p.segnalazioni[0].riscritta, "il pannello mostra la segnalazione con il testo, il posto, chi l'ha scritta e chi l'ha segnalata", p.segnalazioni);
check(p.recenti.length === 2 && p.nascoste.length === 0 && p.sospesi.length === 0, "…le ultime recensioni, e nessuna nascosta né sospesi", { r: p.recenti.length, n: p.nascoste.length, s: p.sospesi.length });
await capo();
await deveFallire(`select public.modera_recensione(${rx}, true, '')`, "senza motivo non si nasconde", /motivo/);
await deveFallire(`select public.modera_recensione(999999, true, 'Motivo valido')`, "una recensione che non esiste non si nasconde", /non trovata/);
await db.exec(`select public.modera_recensione(${rx}, true, 'Accuse a una persona indicata per nome')`);
let pub = await pubbliche();
check(pub.length === 1 && pub[0].luogo === Y, "la recensione nascosta non è più pubblica", pub);
await come("", "anon");
check((await q(`select luogo from public.valutazioni`)).every((v) => v.luogo !== X), "…e non conta più nella media del posto");
await radice();
s = (await q(`select esito, motivazione_esito, gestita is not null as g from public.segnalazioni`))[0];
check(s.g && s.esito === "rimossa" && s.motivazione_esito.startsWith("Accuse"), "la segnalazione è chiusa come «rimossa», con il motivo", s);
await come(A);
let mio = (await q(`select public.mio_punteggio() j`))[0].j;
const rn = mio.recensioni.find((r) => r.luogo === X);
check(rn.nascosta === true && rn.motivo.startsWith("Accuse") && mio.punti < puntiPrima, "l'autore vede che è nascosta e perché, e non gli vale più Coin", { rn, punti: mio.punti, puntiPrima });

console.log("Il difetto: cancellare e riscrivere una recensione nascosta");
await come(A);
let r = (await q(`select public.elimina_recensione('${X}') j`))[0].j;
check(r.ok && r.nascosta === true, "l'autore può cancellarla: la funzione dice che era nascosta", r);
await radice();
let riga = (await q(`select stato, carattere, dritta, nascosta_motivo from public.recensioni where utente = '${A}' and luogo = '${X}'`))[0];
check(riga && riga.stato === "nascosta" && riga.carattere === "" && riga.dritta === "" && riga.nascosta_motivo, "il testo è cancellato, il segno della decisione resta", riga);
await come(A);
r = (await q(`select public.scrivi_recensione('${X}', 1, 'Ancora ladri', 'Mario truffatore, ripeto', '{}') j`))[0].j;
check(r.ok && r.nascosta === true, "può riscriverla, e la funzione gli dice che resta nascosta", r);
pub = await pubbliche();
check(pub.length === 1 && pub[0].luogo === Y, "riscritta, NON torna pubblica", pub);
await radice();
check((await q(`select count(*)::int n from public.segnalazioni`))[0].n === 1, "la segnalazione e la decisione ci sono ancora");
p = await pannello();
check(p.nascoste.length === 1 && p.nascoste[0].cambiata === true && p.nascoste[0].carattere === "Ancora ladri" && p.nascoste[0].motivo.startsWith("Accuse"), "il pannello la mostra tra le nascoste, segnata come cambiata dopo la decisione", p.nascoste);
check(p.segnalazioni.length === 0 && p.recenti.length === 1, "non è più tra le segnalazioni da decidere né tra le ultime pubblicate", { s: p.segnalazioni.length, r: p.recenti.length });

console.log("Ripristinare");
await come(A); await db.exec(`select public.scrivi_recensione('${X}', 3, 'Caro per quello che offre', 'Meglio a pranzo', '{}')`);
await capo(); await db.exec(`select public.modera_recensione(${rx}, false)`);
pub = await pubbliche();
check(pub.length === 2 && pub.some((x) => x.luogo === X && x.carattere === "Caro per quello che offre"), "ripristinata da chi gestisce il sito, torna pubblica con il testo corretto", pub);
await come(A);
mio = (await q(`select public.mio_punteggio() j`))[0].j;
check(mio.recensioni.find((x) => x.luogo === X).nascosta === false && mio.punti === puntiPrima, "…e torna a valere Coin", mio.punti);

console.log("Cancellare e riscrivere una recensione segnalata ma non ancora decisa");
const ry = await idY();
await come(B); await db.exec(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${ry}, '${B}', 'falsa')`);
await come(A);
r = (await q(`select public.elimina_recensione('${Y}') j`))[0].j;
check(r.ok && r.nascosta === false && (await idY()) === undefined, "una recensione pubblica si cancella davvero", r);
await radice();
s = (await q(`select recensione, autore, luogo, gestita from public.segnalazioni where luogo = '${Y}'`))[0];
check(s && s.recensione === null && s.autore === A && s.gestita === null, "ma la segnalazione resta aperta, e ricorda autore e posto", s);
p = await pannello();
check(p.segnalazioni.length === 1 && p.segnalazioni[0].cancellata === true && p.segnalazioni[0].autore_nick === "autore", "il pannello dice che l'autore l'ha cancellata", p.segnalazioni);
await come(A); await db.exec(`select public.scrivi_recensione('${Y}', 5, 'Riscritta uguale', 'Prendi il supplì', '{}')`);
p = await pannello();
check(p.segnalazioni.length === 1 && p.segnalazioni[0].riscritta === true && p.segnalazioni[0].carattere === "Riscritta uguale" && p.segnalazioni[0].recensione === (await idY()),
  "se la riscrive, il pannello mostra la recensione nuova accanto alla vecchia segnalazione", p.segnalazioni);

console.log("Lasciare com'è");
await capo(); await db.exec(`select public.decidi_segnalazione(${p.segnalazioni[0].id}, 'È un parere su una visita vera')`);
await radice();
s = (await q(`select esito, motivazione_esito from public.segnalazioni where luogo = '${Y}'`))[0];
check(s.esito === "mantenuta" && s.motivazione_esito.startsWith("È un parere"), "la segnalazione è chiusa come «mantenuta»", s);
check((await pubbliche()).length === 2, "…e la recensione resta pubblica");
check((await pannello()).segnalazioni.length === 0, "niente più da decidere");

console.log("Sospendere un account");
await capo();
await deveFallire(`select public.sospendi_utente('${A}', true, ' ')`, "senza motivo non si sospende", /motivo/);
await deveFallire(`select public.sospendi_utente('${CAPO}', true, 'Per prova')`, "chi gestisce il sito non si può sospendere", /non si può sospendere/);
await deveFallire(`select public.sospendi_utente('00000000-0000-0000-0000-000000000000', true, 'Per prova')`, "un utente che non esiste non si sospende", /non trovato/);
await db.exec(`select public.sospendi_utente('${A}', true, 'Recensioni offensive ripetute dopo un avviso')`);
check((await pubbliche()).length === 0, "le recensioni di chi è sospeso non si vedono più");
await come("", "anon");
check((await q(`select * from public.classifica()`)).length === 0 && (await q(`select * from public.valutazioni`)).length === 0, "…non compare in classifica e i suoi voti non contano nelle medie");
await come(A);
await deveFallire(`select public.scrivi_recensione('${Y}', 4, 'x', '', '{}')`, "chi è sospeso non scrive recensioni", /sospeso/);
riga = (await q(`select sospeso_dal is not null as s, sospeso_motivo from public.profili where id = '${A}'`))[0];
check(riga.s && riga.sospeso_motivo.startsWith("Recensioni offensive"), "legge nel suo profilo che è sospeso e perché", riga);
check((await q(`select public.fai_checkin('${X}', 41.91110, 12.45670) j`))[0].j.ok === true, "può ancora fare check-in");
const exp = (await q(`select public.esporta_dati() j`))[0].j;
check(exp.profilo.sospeso_motivo && exp.segnalazioni_ricevute.length === 2 && exp.segnalazioni_ricevute.every((x) => !("segnalante" in x) && !("dettagli" in x)) && exp.recensioni.every((x) => "nascosta_motivo" in x),
  "nei dati che scarica ci sono la sospensione e le segnalazioni ricevute, senza chi le ha mandate", exp.segnalazioni_ricevute);
p = await pannello();
check(p.sospesi.length === 1 && p.sospesi[0].nickname === "autore" && p.sospesi[0].email === "autore@example.org" && p.sospesi[0].recensioni === 2 && p.recenti.length === 0, "il pannello elenca l'account sospeso", p.sospesi);
await capo(); await db.exec(`select public.sospendi_utente('${A}', false)`);
check((await pubbliche()).length === 2 && (await pannello()).sospesi.length === 0, "riattivato: le recensioni tornano visibili");

console.log("Check-in insoliti");
{
  // Le visite le scrive il database: qui si mettono a mano per costruire i casi
  const C = "33333333-3333-3333-3333-333333333333", D = "44444444-4444-4444-4444-444444444444", E = "55555555-5555-5555-5555-555555555555";
  await radice();
  await db.exec(`insert into auth.users (id, email, created_at) values ('${C}', 'tanti@example.org', now()), ('${D}', 'giro@example.org', now()), ('${E}', 'normale@example.org', now())`);
  for (const [id, nick] of [[C, "tanti"], [D, "giro"], [E, "normale"]]) { await come(id); await db.exec(profilo(id, nick)); }
  await radice();
  // «tanti»: 8 posti dello stesso quartiere, ieri. «giro»: 4 posti in 4 quartieri diversi, oggi. «normale»: 7 posti in 3 quartieri, oggi.
  const zona = (await q(`select coalesce(quartiere, citta) z from public.luoghi group by 1 having count(*) >= 8 order by count(*) desc, 1 limit 1`))[0].z;
  await db.exec(`insert into public.visite (utente, luogo, giorno) select '${C}', id, current_date - 1 from public.luoghi where coalesce(quartiere, citta) = '${zona.replace(/'/g, "''")}' order by id limit 8`);
  await db.exec(`insert into public.visite (utente, luogo, giorno) select '${D}', min(id), current_date from public.luoghi group by coalesce(quartiere, citta) order by coalesce(quartiere, citta) limit 4`);
  await db.exec(`insert into public.visite (utente, luogo, giorno) select '${E}', id, current_date from (select id, row_number() over (partition by coalesce(quartiere, citta) order by id) n, dense_rank() over (order by coalesce(quartiere, citta)) z from public.luoghi) x where z <= 3 and n <= 3 order by z, n limit 7`);
  // vecchio di 31 giorni: non si guarda più
  await db.exec(`insert into public.visite (utente, luogo, giorno) select '${E}', id, current_date - 31 from public.luoghi order by id limit 12`);
  let an = (await pannello()).anomalie;
  const di = (n) => an.filter((a) => a.nickname === n);
  check(an.length === 2 && di("giro").length === 1 && di("giro")[0].checkin === 4 && di("giro")[0].zone === 4 && di("tanti").length === 1 && di("tanti")[0].checkin === 8 && di("tanti")[0].zone === 1,
    "nel pannello: chi ha fatto 8 check-in in un giorno e chi ha toccato 4 quartieri in un giorno", an);
  check(an[0].nickname === "giro" && an[0].email === "giro@example.org" && an[0].sospeso === false && /^\d{4}-\d{2}-\d{2}$/.test(an[0].giorno), "il più recente per primo, con l'email per scrivergli e il giorno", an[0]);
  check(di("normale").length === 0, "7 check-in in 3 quartieri non sono insoliti, e quelli di più di 30 giorni fa non si guardano", an);
  await capo(); await db.exec(`select public.sospendi_utente('${D}', true, 'Posizione falsificata o più account per fare Coin')`);
  an = (await pannello()).anomalie;
  check(an.find((a) => a.nickname === "giro").sospeso === true, "sospeso l'account, l'elenco lo dice", an);
  await come(E);
  await deveFallire(`select public.moderazione()`, "chi non gestisce il sito non vede l'elenco", /riservato/);
  await radice(); await db.exec(`delete from auth.users where id in ('${C}', '${D}', '${E}')`);
}

console.log("Limiti e pulizia");
await radice();
await db.exec(`alter table public.segnalazioni disable trigger prepara_segnalazione;
  insert into public.segnalazioni (segnalante, motivo, autore, luogo) select '${B}', 'spam', '${A}', '${X}' from generate_series(1, 20);
  alter table public.segnalazioni enable trigger prepara_segnalazione;`);
const ry2 = await idY();
await come(B);
await deveFallire(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${ry2}, '${B}', 'spam')`, "più di 20 segnalazioni al giorno non passano", /Massimo 20/);
await radice();
await db.exec(`delete from public.segnalazioni where gestita is null; update public.segnalazioni set gestita = now() - interval '13 months' where luogo = '${Y}'`);
const prima = (await q(`select count(*)::int n from public.segnalazioni`))[0].n;
await pannello(); await radice();
const dopo = (await q(`select count(*)::int n from public.segnalazioni`))[0].n;
check(prima === 2 && dopo === 1, "le segnalazioni decise da più di 12 mesi si cancellano quando si apre il pannello", { prima, dopo });

console.log("Rieseguire schema.sql con i dati dentro, e cancellare gli account");
await radice();
await db.exec(schema); await db.exec(moderazione);
check((await pubbliche()).length === 2, "schema.sql e moderazione.sql si possono rieseguire: i dati restano");
await come(A);
await deveFallire(`delete from public.recensioni where luogo = '${X}'`, "…e la cancellazione diretta resta chiusa", /permission denied/);
await come(B); await db.exec(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${ry2}, '${B}', 'altro')`);
await db.exec(`select public.elimina_account()`);
await radice();
s = await q(`select segnalante, autore from public.segnalazioni where gestita is null`);
check(s.length === 1 && s[0].segnalante === null && s[0].autore === A, "se chi ha segnalato elimina l'account, la segnalazione resta ma senza il suo nome", s);
await come(A); await db.exec(`select public.elimina_account()`);
await radice();
r = (await q(`select (select count(*) from public.segnalazioni)::int s, (select count(*) from public.recensioni)::int r, (select count(*) from public.profili)::int p`))[0];
check(r.s === 0 && r.r === 0 && r.p === 0, "se l'autore elimina l'account spariscono recensioni e segnalazioni che lo riguardano", r);

console.log("Pulizia automatica: il blocco in fondo a schema.sql, così com'è scritto");
{
  const m = schema.match(/-- select cron\.schedule\('pulizia-account', '[^']+', \$\$\n([\s\S]*?)\n-- \$\$\);/);
  check(!!m, "il blocco della pulizia è in fondo a schema.sql");
  const pulizia = m ? m[1].split("\n").map((riga) => riga.replace(/^-- ?/, "")).join("\n") : "select 1";
  const V = (n) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
  await radice();
  await db.exec(`insert into auth.users (id, email, email_confirmed_at, created_at) values
      ('${V(1)}', 'vecchio@example.org', now(), now() - interval '30 months'),
      ('${V(2)}', 'recente@example.org', now(), now() - interval '30 months'),
      ('${V(3)}', 'ameta@example.org', null, now() - interval '31 days'),
      ('${V(4)}', 'fresco@example.org', null, now() - interval '29 days');
    update auth.users set created_at = now() - interval '400 days' where id = '${CAPO}';
    insert into public.profili (id, nickname, eta_confermata, termini_versione, privacy_versione, ultimo_accesso) values
      ('${V(1)}', 'vecchio', true, '1.5', '1.5', (current_date - interval '25 months')::date),
      ('${V(2)}', 'recente', true, '1.5', '1.5', (current_date - interval '23 months')::date);
    insert into public.visite (utente, luogo, giorno) values ('${V(1)}', '${X}', current_date - 800), ('${V(2)}', '${X}', current_date - 700);
    insert into public.recensioni (utente, luogo, voto, carattere, dritta) values ('${V(1)}', '${X}', 2, 'Così così', 'Niente'), ('${V(2)}', '${X}', 4, 'Buono', 'Vai presto');`);
  const rec = (await q(`select id from public.recensioni where utente = '${V(2)}'`))[0].id;
  // la data della decisione si mette dopo: alla nascita di una segnalazione il database la azzera sempre
  await db.exec(`insert into public.segnalazioni (recensione, segnalante, motivo) values (${rec}, null, 'spam'), (${rec}, null, 'falsa'), (${rec}, null, 'altro');
    update public.segnalazioni set gestita = now() - interval '13 months', esito = 'mantenuta' where motivo = 'spam';
    update public.segnalazioni set gestita = now() - interval '11 months', esito = 'mantenuta' where motivo = 'falsa';`);
  const stato = async () => (await q(`select
      (select string_agg(split_part(email, '@', 1), ',' order by email) from auth.users) as utenti,
      (select string_agg(nickname, ',' order by nickname) from public.profili) as profili,
      (select count(*)::int from public.visite) as visite, (select count(*)::int from public.recensioni) as recensioni,
      (select string_agg(motivo, ',' order by motivo) from public.segnalazioni) as segnalazioni`))[0];
  await db.exec(pulizia);
  let dopo = await stato();
  check(dopo.utenti === "capo,fresco,recente", "via chi non usa l'account da 24 mesi e chi non ha finito l'iscrizione da 30 giorni; restano gli altri", dopo);
  check(dopo.profili === "recente" && dopo.visite === 1 && dopo.recensioni === 1, "con l'account inattivo se ne vanno profilo, visite e recensioni; quelli di chi è attivo restano", dopo);
  check(dopo.segnalazioni === "altro,falsa", "via le segnalazioni decise da più di 12 mesi; restano le recenti e quelle ancora da decidere", dopo);
  // chi gestisce il sito: anche con un profilo di gioco inattivo non perde l'accesso
  await db.exec(`insert into public.profili (id, nickname, eta_confermata, termini_versione, privacy_versione, ultimo_accesso)
    values ('${CAPO}', 'capo', true, '1.5', '1.5', (current_date - interval '25 months')::date)`);
  await db.exec(pulizia); await db.exec(pulizia);
  dopo = await stato();
  check(dopo.utenti === "capo,fresco,recente" && dopo.profili === "recente", "a chi gestisce il sito la pulizia toglie il profilo di gioco inattivo, non l'accesso (e rifarla non cambia nulla)", dopo);
}

console.log(falliti ? `\n${falliti} controlli falliti` : "\nTutto a posto");
process.exitCode = falliti ? 1 : 0;
