-- =====================================================================
-- Scusa, non stasera — chi può crearsi un accesso alla pagina di monitoraggio
-- Come usarlo: dopo statistiche.sql. Vale FINCHÉ GLI ACCOUNT DEL SITO NON SONO APERTI A TUTTI
-- (config.js: conto: false, oppure conto: "prova" — in prova si registra solo chi gestisce il sito, ed è voluto).
--
-- La pagina di monitoraggio si apre con email e password. Qui si decide chi può registrarsi:
--  * finché l'elenco "amministratori" è vuoto, la prima persona che conferma la propria email diventa
--    l'amministratore (succede una volta sola, quando chi gestisce il sito crea il suo accesso);
--  * da quel momento può registrarsi soltanto chi è già in elenco: per chiunque altro la registrazione fallisce.
-- Per aggiungere un secondo amministratore:  insert into public.amministratori (email) values ('altra@email.it');
--
-- IMPORTANTE: il giorno in cui gli account del sito si aprono a tutti (conto: true) la prima regola va
-- tolta, altrimenti nessun utente potrà iscriversi:
--     drop trigger solo_amministratori on auth.users;
-- Quel giorno va tolta anche la regola del primo amministratore, che a iscrizioni aperte sarebbe una porta
-- (se l'elenco restasse vuoto, il primo che conferma un'email diventerebbe amministratore):
--     drop trigger primo_amministratore on auth.users;
--
-- La terza regola (password_solo_admin) invece resta per sempre: la password è solo per chi gestisce il sito.
-- =====================================================================

create or replace function public.solo_amministratori() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.amministratori)
     and not exists (select 1 from public.amministratori a where a.email = lower(coalesce(new.email, ''))) then
    raise exception 'registrazione riservata a chi gestisce il sito' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.primo_amministratore() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email is not null and new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    perform pg_advisory_xact_lock(hashtext('primo_amministratore'));   -- due conferme insieme: ne passa una sola
    if not exists (select 1 from public.amministratori) then
      insert into public.amministratori (email) values (lower(new.email)) on conflict do nothing;
    end if;
  end if;
  return new;
end $$;

-- La password è solo per chi gestisce il sito. I giocatori entrano con un codice ricevuto per email: il sito non
-- chiede mai una password, ma il servizio di accesso la accetterebbe da chi lo chiama a mano, anche con l'email
-- di un'altra persona non ancora iscritta (che poi, entrando con il codice, si ritroverebbe un account di cui
-- un estraneo conosce la password). Qui la password di chi non è in elenco viene tolta ogni volta: con una
-- password entra soltanto un amministratore. Il servizio di accesso ne mette una a caso anche a chi si iscrive
-- con il codice: non serve a niente e viene tolta anche quella.
-- Finché l'elenco è vuoto la password resta: è il momento in cui chi gestisce il sito crea il suo accesso.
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
revoke execute on function public.solo_amministratori(), public.primo_amministratore(), public.password_solo_admin()
  from public, anon, authenticated;

create or replace trigger solo_amministratori before insert on auth.users
  for each row execute function public.solo_amministratori();
create or replace trigger primo_amministratore after insert or update of email_confirmed_at on auth.users
  for each row execute function public.primo_amministratore();
create or replace trigger password_solo_admin before insert or update on auth.users
  for each row execute function public.password_solo_admin();
