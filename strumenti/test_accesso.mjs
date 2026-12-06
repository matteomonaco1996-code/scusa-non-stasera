// Chi può crearsi un accesso alla pagina di monitoraggio (supabase/accesso_monitoraggio.sql), su un database di prova.
//   node test_accesso.mjs <statistiche.sql> <accesso_monitoraggio.sql>
import { PGlite } from "./_pglite.mjs";
import fs from "node:fs";
const db = new PGlite();
let falliti = 0;
const ok = (m) => console.log("  ✓", m), ko = (m) => { console.log("  ✗", m); falliti++; };
const check = (c, m, x) => (c ? ok(m) : ko(m + " → " + JSON.stringify(x)));
const q = async (s) => (await db.query(s)).rows;
async function deveFallire(sql, m) { try { await db.exec(sql); ko(m + " (doveva fallire)"); } catch (e) { ok(m + " → " + e.message.split("\n")[0].slice(0, 80)); } }
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role supabase_auth_admin nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text unique, email_confirmed_at timestamptz, encrypted_password text, created_at timestamptz default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, supabase_auth_admin;
  grant all on auth.users to supabase_auth_admin;
  grant execute on function auth.uid() to anon, authenticated;
`);
await db.exec(fs.readFileSync(process.argv[2], "utf8")); ok("statistiche.sql eseguito");
// Un database che ha ancora la vecchia regola del «primo amministratore» (tolta il 7 dicembre 2026): il file la deve togliere
await db.exec(`
  create function public.primo_amministratore() returns trigger language plpgsql security definer set search_path = public as $$
  begin
    if new.email_confirmed_at is not null and not exists (select 1 from public.amministratori) then
      insert into public.amministratori (email) values (lower(new.email)) on conflict do nothing;
    end if;
    return new;
  end $$;
  create trigger primo_amministratore after insert or update of email_confirmed_at on auth.users
    for each row execute function public.primo_amministratore();
`);
const sql = fs.readFileSync(process.argv[3], "utf8");
await db.exec(sql); ok("accesso_monitoraggio.sql eseguito");
await db.exec(sql); ok("accesso_monitoraggio.sql rieseguibile");
const regole = (await q(`select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal order by 1`)).map((r) => r.tgname);
check(JSON.stringify(regole) === JSON.stringify(["password_solo_admin", "solo_amministratori"]), "la vecchia regola del «primo amministratore» è stata tolta: su auth.users restano le altre due", regole);
check((await q(`select count(*)::int as n from pg_proc where pronamespace = 'public'::regnamespace and proname = 'primo_amministratore'`))[0].n === 0, "…e non c'è più nemmeno la sua funzione");
const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222", C = "33333333-3333-3333-3333-333333333333", D = "44444444-4444-4444-4444-444444444444";
const come = async (uid, ruolo) => db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role ${ruolo};`);
const admin = async () => { await come("", "postgres"); return (await q(`select email from public.amministratori order by 1`)).map((r) => r.email); };

console.log("Finché l'elenco è vuoto nessuno è amministratore");
await come("", "supabase_auth_admin");   // è il servizio di accesso a scrivere in auth.users, non l'utente
await db.exec(`insert into auth.users (id, email) values ('${A}', 'Uno@Example.org')`);
await db.exec(`insert into auth.users (id, email) values ('${B}', 'due@example.org')`);
check((await admin()).length === 0, "due registrazioni non confermate: nessuno è amministratore", await admin());
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set email_confirmed_at = now() where id = '${B}'`);
await db.exec(`update auth.users set email_confirmed_at = now() where id = '${A}'`);
check((await admin()).length === 0, "confermare l'email non fa diventare amministratore nessuno, nemmeno il primo", await admin());
await come(B, "authenticated");
check((await q(`select public.sono_admin() as s`))[0].s === false, "chi ha confermato per primo non è amministratore");
await deveFallire(`select public.statistiche(30)`, "…e non legge i numeri");

console.log("L'email messa in elenco a mano");
await come("", "postgres");
await db.exec(`insert into public.amministratori (email) values ('due@example.org')`);
await come(B, "authenticated");
check((await q(`select public.sono_admin() as s`))[0].s === true, "chi è in elenco è riconosciuto come amministratore");
check(!!(await q(`select public.statistiche(30) as j`))[0].j, "…e legge i numeri");
await come(A, "authenticated");
check((await q(`select public.sono_admin() as s`))[0].s === false, "l'altro, anche se confermato, resta fuori");
await deveFallire(`select public.statistiche(30)`, "…e non legge i numeri");

console.log("Dopo: registrazioni chiuse");
await come("", "supabase_auth_admin");
await deveFallire(`insert into auth.users (id, email) values ('${C}', 'tre@example.org')`, "un'altra email non può più registrarsi");
await deveFallire(`insert into auth.users (id, email, email_confirmed_at) values ('${D}', 'quattro@example.org', now())`, "nemmeno arrivando già confermata");
check((await q(`select count(*)::int as n from auth.users`))[0].n === 2, "in auth.users restano solo i due di prima");
await come("", "postgres");
await db.exec(`insert into public.amministratori (email) values ('tre@example.org')`);
await come("", "supabase_auth_admin");
await db.exec(`insert into auth.users (id, email) values ('${C}', 'Tre@Example.org')`);
ok("un'email aggiunta a mano all'elenco può registrarsi (anche scritta con le maiuscole)");
check(JSON.stringify(await admin()) === JSON.stringify(["due@example.org", "tre@example.org"]), "l'elenco è quello atteso", await admin());

console.log("La password è solo per chi gestisce il sito");
const pw = async (id) => { await come("", "postgres"); return (await q(`select encrypted_password as p from auth.users where id = '${id}'`))[0]?.p; };
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set encrypted_password = '$2a$10$amministratore' where id = '${B}'`);
check((await pw(B)) === "$2a$10$amministratore", "l'amministratore tiene la sua password");
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set encrypted_password = '$2a$10$furbo' where id = '${A}'`);
check((await pw(A)) === "", "a chi non è amministratore la password viene tolta, anche se ha confermato l'email", await pw(A));
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set encrypted_password = '$2a$10$aggiunto' where id = '${C}'`);
check((await pw(C)) === "$2a$10$aggiunto", "un amministratore aggiunto a mano tiene la password");
// Il giorno in cui gli account si aprono a tutti: la regola sulle iscrizioni si toglie, questa resta
await come("", "postgres");
await db.exec(`drop trigger solo_amministratori on auth.users;`);
await come("", "supabase_auth_admin");
await db.exec(`insert into auth.users (id, email, encrypted_password) values ('${D}', 'vittima@example.org', '$2a$10$scelta-da-un-estraneo')`);
check((await pw(D)) === "", "a iscrizioni aperte: chi si registra con una password (anche a nome di un altro) resta senza password", await pw(D));
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set email_confirmed_at = now(), encrypted_password = '$2a$10$ci-riprovo' where id = '${D}'`);
check((await pw(D)) === "" && !(await admin()).includes("vittima@example.org"), "…nemmeno dopo la conferma, e non diventa amministratore", { p: await pw(D), a: await admin() });
await come("", "supabase_auth_admin");
await db.exec(`update auth.users set encrypted_password = null where id = '${D}'`);
check((await pw(D)) === null, "chi non ha password non viene toccato");
// Password dimenticata: si cancella l'utente (l'email resta in elenco) e si rifà «È la prima volta»
await come("", "postgres");
await db.exec(`delete from auth.users where id = '${B}'`);
await come("", "supabase_auth_admin");
await db.exec(`insert into auth.users (id, email, encrypted_password) values ('${B}', 'due@example.org', '$2a$10$nuova')`);
await db.exec(`update auth.users set email_confirmed_at = now() where id = '${B}'`);
check((await pw(B)) === "$2a$10$nuova", "password dimenticata: l'amministratore cancellato e ricreato con la stessa email ha la password nuova");
await come(B, "authenticated");
check((await q(`select public.sono_admin() as s`))[0].s === true, "…ed è ancora amministratore, senza svuotare l'elenco");

console.log("Dal browser");
await come("", "anon");
await deveFallire(`select public.solo_amministratori()`, "le funzioni interne non si chiamano dal browser");
await deveFallire(`select public.password_solo_admin()`, "…nemmeno quella della password");
await deveFallire(`select * from public.amministratori`, "l'elenco degli amministratori non si legge");
await deveFallire(`insert into public.amministratori (email) values ('io@example.org')`, "…e non ci si aggiunge da soli");
await come(A, "authenticated");
await deveFallire(`insert into public.amministratori (email) values ('uno@example.org')`, "nemmeno da utente registrato");
console.log(falliti ? `\n${falliti} controlli falliti` : "\nTutto a posto");
process.exitCode = falliti ? 1 : 0;
