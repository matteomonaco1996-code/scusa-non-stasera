-- =====================================================================
-- Scusa, non stasera — chi può crearsi un accesso alla pagina di monitoraggio
-- Come usarlo: dopo statistiche.sql. Si può rieseguire.
--
-- La pagina di monitoraggio si apre con email e password. Amministratore è chi ha la propria email nella
-- tabella "amministratori". Ci si scrive a mano, dal SQL Editor di Supabase, PRIMA di creare l'accesso dalla
-- pagina («È la prima volta»):
--     insert into public.amministratori (email) values ('la-tua-email@esempio.it');
-- Nessuno diventa amministratore da solo. Fino al 6 dicembre 2026 questo file conteneva una regola
-- (primo_amministratore: a elenco vuoto, il primo che confermava la propria email diventava amministratore).
-- Dal 7 dicembre 2026 non fa più parte del progetto, perché a iscrizioni aperte sarebbe stata una porta:
-- le due righe qui sotto la cancellano da un database che ce l'ha ancora.
--
-- Le due regole che restano:
--  * solo_amministratori vale FINCHÉ GLI ACCOUNT DEL SITO NON SONO APERTI A TUTTI (config.js: conto: false,
--    oppure conto: "prova" — in prova si registra solo chi gestisce il sito, ed è voluto): può registrarsi
--    soltanto chi è in elenco, per chiunque altro la registrazione fallisce. Con l'elenco vuoto non ferma
--    nessuno: per questo l'email va messa in elenco per prima cosa.
--    IMPORTANTE: il giorno in cui gli account del sito si aprono a tutti (conto: true) va tolta, altrimenti
--    nessun utente potrà iscriversi:
--        drop trigger solo_amministratori on auth.users;
--  * password_solo_admin resta per sempre: la password è solo per chi gestisce il sito.
-- =====================================================================

drop trigger if exists primo_amministratore on auth.users;
drop function if exists public.primo_amministratore();

create or replace function public.solo_amministratori() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.amministratori)
     and not exists (select 1 from public.amministratori a where a.email = lower(coalesce(new.email, ''))) then
    raise exception 'registrazione riservata a chi gestisce il sito' using errcode = '42501';
  end if;
  return new;
end $$;

-- La password è solo per chi gestisce il sito. I giocatori entrano con un codice ricevuto per email: il sito non
-- chiede mai una password, ma il servizio di accesso la accetterebbe da chi lo chiama a mano, anche con l'email
-- di un'altra persona non ancora iscritta (che poi, entrando con il codice, si ritroverebbe un account di cui
-- un estraneo conosce la password). Qui la password di chi non è in elenco viene tolta ogni volta: con una
-- password entra soltanto un amministratore. Il servizio di accesso ne mette una a caso anche a chi si iscrive
-- con il codice: non serve a niente e viene tolta anche quella.
-- Finché l'elenco è vuoto la password resta a tutti: in quel momento nessuno è amministratore, e la prima cosa
-- da fare è mettere in elenco la propria email.
create or replace function public.password_solo_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.encrypted_password, '') <> ''
     and exists (select 1 from public.amministratori)
     and not exists (select 1 from public.amministratori a where a.email = lower(coalesce(new.email, ''))) then
    new.encrypted_password := '';
  end if;
  return new;
end $$;

-- Sono funzioni interne: nessuno le chiama dal browser.
revoke execute on function public.solo_amministratori(), public.password_solo_admin()
  from public, anon, authenticated;

create or replace trigger solo_amministratori before insert on auth.users
  for each row execute function public.solo_amministratori();
create or replace trigger password_solo_admin before insert or update on auth.users
  for each row execute function public.password_solo_admin();
