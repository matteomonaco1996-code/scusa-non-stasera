-- =====================================================================
-- Scusa, non stasera — database su Supabase (regione UE)
-- Come usarlo: Supabase → SQL Editor → incolla tutto → Run.
-- Poi esegui supabase/luoghi.sql (i posti della lista).
--
-- Principi:
--  * dati minimi: email (gestita da Supabase Auth), nickname, visite (posto + giorno),
--    recensioni, segnalazioni. Nessuna coordinata GPS viene salvata.
--  * il browser NON scrive mai punti o visite: passa solo dalle funzioni qui sotto,
--    che controllano posizione, limiti e regole.
--  * Row Level Security su tutte le tabelle: ognuno vede solo i propri dati;
--    in pubblico escono solo recensioni pubblicate, medie dei voti e la classifica
--    di chi ha scelto di comparire.
-- =====================================================================

-- ---------- Tabelle ----------

create table if not exists public.luoghi (
  id          text primary key,              -- identificativo stabile (CID di Google Maps)
  nome        text not null,
  lat         double precision not null,
  lon         double precision not null,
  quartiere   text,                          -- solo per Roma
  citta       text,
  tipo        text,                          -- trattoria, pizza, vino… (per la missione "Giro completo")
  aggiornato  timestamptz not null default now()
);

create table if not exists public.profili (
  id               uuid primary key references auth.users (id) on delete cascade,
  nickname         text not null unique check (nickname ~ '^[A-Za-z0-9_.-]{3,20}$'),
  in_classifica    boolean not null default false,   -- consenso alla classifica pubblica
  eta_confermata   boolean not null check (eta_confermata),  -- almeno 14 anni
  termini_versione text not null,
  privacy_versione text not null,
  creato           timestamptz not null default now(),
  ultimo_accesso   date not null default current_date
);
-- Novità per email (newsletter): consenso facoltativo, separato dall'iscrizione. Si tengono il sì o il no, quando è
-- stato dato, quando è stato ritirato e la frase che la persona aveva davanti: serve a poterlo dimostrare.
-- Le due date le scrive il database (vedi segna_newsletter più sotto), non il browser.
alter table public.profili add column if not exists newsletter          boolean not null default false;
alter table public.profili add column if not exists newsletter_dal      timestamptz;
alter table public.profili add column if not exists newsletter_revocata timestamptz;
alter table public.profili add column if not exists newsletter_testo    text;
alter table public.profili drop constraint if exists profili_newsletter_testo;
alter table public.profili add constraint profili_newsletter_testo
  check ((newsletter_testo is null or char_length(newsletter_testo) between 1 and 300) and (not newsletter or newsletter_testo is not null));

-- Moderazione: chi gestisce il sito può sospendere un account (niente recensioni nuove, quelle scritte non si
-- vedono, niente classifica) e deve dire perché: la persona lo legge nel suo profilo. Questi due campi li scrive
-- solo sospendi_utente (supabase/moderazione.sql): il browser non può, né alla registrazione né dopo.
alter table public.profili add column if not exists sospeso_dal    timestamptz;
alter table public.profili add column if not exists sospeso_motivo text check (sospeso_motivo is null or char_length(sospeso_motivo) between 1 and 300);

create table if not exists public.visite (
  id      bigint generated always as identity primary key,
  utente  uuid not null references public.profili (id) on delete cascade,
  luogo   text not null references public.luoghi (id) on delete cascade,
  giorno  date not null default current_date,      -- solo il giorno, niente ora né posizione
  unique (utente, luogo, giorno)
);

-- Pausa tra i check-in. Del check-in più recente si ricordano l'ora e il posto (il posto, non la posizione della
-- persona): serve a rifiutare i check-in a raffica e gli spostamenti impossibili. Si sovrascrive a ogni check-in
-- nuovo; le visite continuano a conservare solo posto e giorno. Li scrive solo fai_checkin: il browser non può.
alter table public.profili add column if not exists ultimo_checkin       timestamptz;
alter table public.profili add column if not exists ultimo_checkin_luogo text references public.luoghi (id) on delete set null;
create index if not exists visite_utente on public.visite (utente);

create table if not exists public.recensioni (
  id          bigint generated always as identity primary key,
  utente      uuid not null references public.profili (id) on delete cascade,
  luogo       text not null references public.luoghi (id) on delete cascade,
  voto        smallint not null check (voto between 1 and 5),
  carattere   text not null default '' check (char_length(carattere) <= 120),   -- "com'è", in poche parole
  dritta      text not null default '' check (char_length(dritta) <= 400),      -- il consiglio pratico
  etichette   text[] not null default '{}' check (cardinality(etichette) <= 3 and etichette <@ array[
                'aperitivo', 'in piedi', 'da prenotare', 'niente prenotazioni', 'pausa pranzo', 'dopocena',
                'compleanni', 'all''aperto', 'per gruppi', 'economico', 'caro', 'smart working']::text[]),
  stato       text not null default 'pubblicata' check (stato in ('pubblicata', 'nascosta')),
  creata      timestamptz not null default now(),
  modificata  timestamptz,
  unique (utente, luogo)
);
create index if not exists recensioni_luogo on public.recensioni (luogo) where stato = 'pubblicata';
-- Quando chi gestisce il sito nasconde una recensione: da quando e perché (l'autore lo legge nel suo profilo).
alter table public.recensioni add column if not exists nascosta_il     timestamptz;
alter table public.recensioni add column if not exists nascosta_motivo text check (nascosta_motivo is null or char_length(nascosta_motivo) between 1 and 300);

-- Segnalazioni di recensioni (Digital Services Act: meccanismo di notifica e azione)
create table if not exists public.segnalazioni (
  id                bigint generated always as identity primary key,
  recensione        bigint not null references public.recensioni (id) on delete cascade,
  segnalante        uuid references public.profili (id) on delete set null,
  motivo            text not null check (motivo in ('falsa', 'offensiva', 'dati_personali', 'spam', 'illegale', 'altro')),
  dettagli          text check (char_length(dettagli) <= 500),
  creata            timestamptz not null default now(),
  gestita           timestamptz,
  esito             text check (esito in ('rimossa', 'mantenuta')),
  motivazione_esito text,
  unique (recensione, segnalante)
);
-- Una segnalazione resta anche se l'autore cancella la recensione: ricorda di chi era e di quale posto parlava,
-- così chi cancella e riscrive non fa sparire le segnalazioni. Sparisce solo con l'account dell'autore.
alter table public.segnalazioni alter column recensione drop not null;
alter table public.segnalazioni drop constraint if exists segnalazioni_recensione_fkey;
alter table public.segnalazioni add constraint segnalazioni_recensione_fkey
  foreign key (recensione) references public.recensioni (id) on delete set null;
alter table public.segnalazioni add column if not exists autore uuid references public.profili (id) on delete cascade;
alter table public.segnalazioni add column if not exists luogo  text references public.luoghi (id) on delete cascade;
update public.segnalazioni s set autore = r.utente, luogo = r.luogo
  from public.recensioni r where r.id = s.recensione and s.autore is null;
create index if not exists segnalazioni_aperte on public.segnalazioni (autore, luogo) where gestita is null;

-- ---------- Accessi: si parte da zero e si apre solo il necessario ----------

alter table public.luoghi       enable row level security;
alter table public.profili      enable row level security;
alter table public.visite       enable row level security;
alter table public.recensioni   enable row level security;
alter table public.segnalazioni enable row level security;

revoke all on public.luoghi, public.profili, public.visite, public.recensioni, public.segnalazioni from anon, authenticated;

grant select on public.luoghi to anon, authenticated;
grant select on public.profili to authenticated;
-- Alla registrazione il browser scrive solo questi campi: date, sospensione e prove del consenso le mette il database
grant insert (id, nickname, in_classifica, eta_confermata, termini_versione, privacy_versione, newsletter, newsletter_testo)
  on public.profili to authenticated;
-- ultimo_accesso non è tra questi: lo aggiorna il database (mio_punteggio e fai_checkin), non il browser
grant update (nickname, in_classifica, newsletter, newsletter_testo) on public.profili to authenticated;
grant select on public.visite to authenticated;
grant select on public.recensioni to authenticated;   -- si scrive e si cancella solo dalle funzioni qui sotto
grant insert (recensione, segnalante, motivo, dettagli) on public.segnalazioni to authenticated;

drop policy if exists "luoghi pubblici" on public.luoghi;
create policy "luoghi pubblici" on public.luoghi for select using (true);

drop policy if exists "profilo: lettura propria" on public.profili;
create policy "profilo: lettura propria" on public.profili for select to authenticated using (id = auth.uid());
drop policy if exists "profilo: creazione propria" on public.profili;
create policy "profilo: creazione propria" on public.profili for insert to authenticated with check (id = auth.uid());
drop policy if exists "profilo: modifica propria" on public.profili;
create policy "profilo: modifica propria" on public.profili for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "visite: lettura propria" on public.visite;
create policy "visite: lettura propria" on public.visite for select to authenticated using (utente = auth.uid());

drop policy if exists "recensioni: lettura propria" on public.recensioni;
create policy "recensioni: lettura propria" on public.recensioni for select to authenticated using (utente = auth.uid());
-- Niente cancellazione diretta: passava di qui chi, con una recensione nascosta, la cancellava e la riscriveva
-- per farla tornare pubblica. Ora si cancella con elimina_recensione().
drop policy if exists "recensioni: eliminazione propria" on public.recensioni;

drop policy if exists "segnalazioni: invio" on public.segnalazioni;
create policy "segnalazioni: invio" on public.segnalazioni for insert to authenticated with check (segnalante = auth.uid());

-- ---------- Viste pubbliche (solo ciò che è pensato per essere pubblico) ----------

-- Della data si mostra solo il giorno (la mezzanotte di quel giorno, ora di Roma): a che ora è stata scritta una
-- recensione non serve a chi legge, e direbbe a tutti quando l'autore era in quel posto.
create or replace view public.recensioni_pubbliche as
  select r.id, r.luogo, r.voto, r.carattere, r.dritta, r.etichette, date_trunc('day', r.creata, 'Europe/Rome') as creata, p.nickname
  from public.recensioni r join public.profili p on p.id = r.utente
  where r.stato = 'pubblicata' and p.sospeso_dal is null;

create or replace view public.valutazioni as
  select r.luogo, count(*)::int as n, round(avg(r.voto)::numeric, 1) as media
  from public.recensioni r join public.profili p on p.id = r.utente
  where r.stato = 'pubblicata' and p.sospeso_dal is null group by r.luogo;

revoke all on public.recensioni_pubbliche, public.valutazioni from anon, authenticated;
grant select on public.recensioni_pubbliche, public.valutazioni to anon, authenticated;

-- ---------- Punti e missioni: calcolati solo qui ----------
-- +10 primo check-in in un posto · +2 check-in ripetuto (altro giorno, max 5 per posto)
-- +20 primo posto in un nuovo quartiere (o località) · +5 recensione · +10 se com'è + dritta fanno almeno 80 caratteri
-- + bonus delle missioni completate. Livello: uno ogni 100 punti.

create or replace function public.missioni(u uuid)
returns table (codice text, fatta boolean, bonus int) language sql stable security definer set search_path = public as $$
  with v as (select v.luogo, v.giorno, l.quartiere, l.citta, l.tipo from public.visite v join public.luoghi l on l.id = v.luogo where v.utente = u),
       r as (select * from public.recensioni where utente = u and stato = 'pubblicata')
  select * from (values
    ('primo_passo',   (select count(*) >= 1 from v), 15),
    ('dimmi_come',    (select count(*) >= 1 from r), 15),
    ('esploratore',   (select count(distinct coalesce(quartiere, citta)) >= 3 from v), 30),
    ('habitue',       (select coalesce(max(n), 0) >= 3 from (select count(*) n from v group by luogo) x), 30),
    ('critico',       (select count(*) >= 5 from r where char_length(carattere) + char_length(dritta) >= 80), 50),
    ('giro_completo', (select count(distinct tipo) >= 5 from v where tipo is not null and tipo <> 'altro'), 50),
    ('re_di_roma',    (select count(distinct quartiere) >= 10 from v where citta = 'Roma' and quartiere <> 'Periferia'), 100)
  ) as m (codice, fatta, bonus)
$$;

create or replace function public.calcola_punti(u uuid)
returns integer language sql stable security definer set search_path = public as $$
  select (
    coalesce((select sum(10 + 2 * least(n - 1, 5)) from (
      select count(*) as n from public.visite where utente = u group by luogo) v), 0)
  + coalesce((select 20 * count(distinct coalesce(l.quartiere, l.citta))
      from public.visite v join public.luoghi l on l.id = v.luogo where v.utente = u), 0)
  + coalesce((select sum(5 + case when char_length(carattere) + char_length(dritta) >= 80 then 10 else 0 end)
      from public.recensioni where utente = u and stato = 'pubblicata'), 0)
  + coalesce((select sum(bonus) from public.missioni(u) where fatta), 0)
  )::int
$$;

create or replace function public.mio_punteggio()
returns json language plpgsql volatile security definer set search_path = public as $$
declare u uuid := auth.uid(); p int;
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  -- Il sito chiama questa funzione ogni volta che si apre con l'accesso fatto: è il segno che l'account è usato,
  -- anche senza check-in (serve alla pulizia degli account inattivi, in fondo a questo file).
  update public.profili set ultimo_accesso = current_date where id = u and ultimo_accesso < current_date;
  p := public.calcola_punti(u);
  return json_build_object(
    'punti', p,
    'livello', 1 + p / 100,
    'visite', coalesce((select json_agg(json_build_object('luogo', luogo, 'giorno', giorno) order by giorno desc)
                        from public.visite where utente = u), '[]'::json),
    'recensioni', coalesce((select json_agg(json_build_object('luogo', luogo, 'lunga', char_length(carattere) + char_length(dritta) >= 80,
                                                              'nascosta', stato = 'nascosta', 'motivo', nascosta_motivo))
                            from public.recensioni where utente = u), '[]'::json),
    'missioni', (select json_agg(json_build_object('codice', codice, 'fatta', fatta, 'bonus', bonus)) from public.missioni(u))
  );
end $$;

create or replace function public.classifica()
returns table (nickname text, punti int, livello int) language sql stable security definer set search_path = public as $$
  select p.nickname, public.calcola_punti(p.id), 1 + public.calcola_punti(p.id) / 100
  from public.profili p where p.in_classifica and p.sospeso_dal is null
  order by 2 desc, p.creato asc limit 50
$$;

-- ---------- Azioni di gioco ----------

-- Check-in: il browser manda la posizione del momento; il server controlla la distanza
-- dal posto e la scarta subito. Si salvano solo posto e giorno.
-- La posizione la dichiara il telefono: è un controllo ragionevole, non una prova. Per rendere più scomodo
-- barare ci sono, uguali per tutti: raggio di 100 m, 15 check-in al giorno, 10 minuti di pausa tra due posti
-- diversi e nessuno spostamento più veloce di 200 km/h, in linea d'aria, tra un posto e il successivo. La soglia
-- è alta apposta: in lista ci sono città collegate dall'alta velocità (Roma–Napoli, Roma–Firenze, Roma–Milano),
-- e chi prende il treno davvero viaggia, da locale a locale, intorno ai 150 km/h. Ferma solo i salti da una
-- città all'altra; dentro la stessa città il freno è la pausa.
create or replace function public.fai_checkin(p_luogo text, p_lat double precision, p_lon double precision)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  u uuid := auth.uid();
  io public.profili%rowtype;
  l public.luoghi%rowtype;
  prima public.luoghi%rowtype;
  metri double precision;
  minuti double precision;
  attesa int;
  nuovo boolean;
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  select * into io from public.profili where id = u;
  if not found then raise exception 'Completa il profilo'; end if;
  if p_lat is null or p_lon is null or abs(p_lat) > 90 or abs(p_lon) > 180 then raise exception 'Posizione non valida'; end if;
  if (select count(*) from public.visite where utente = u and giorno = current_date) >= 15 then
    raise exception 'Hai già fatto 15 check-in oggi: riprova domani';
  end if;
  select * into l from public.luoghi where id = p_luogo;
  if not found then raise exception 'Posto sconosciuto'; end if;
  metri := 2 * 6371000 * asin(sqrt(
    power(sin(radians(p_lat - l.lat) / 2), 2) +
    cos(radians(l.lat)) * cos(radians(p_lat)) * power(sin(radians(p_lon - l.lon) / 2), 2)));
  if metri > 100 then
    return json_build_object('ok', false, 'metri', round(metri));
  end if;
  -- Pausa e spostamenti impossibili: valgono solo per un check-in che conterebbe (posto diverso dall'ultimo,
  -- non già fatto oggi). Si misura da locale a locale, non dalla posizione della persona.
  if io.ultimo_checkin is not null and io.ultimo_checkin_luogo is distinct from p_luogo
     and not exists (select 1 from public.visite where utente = u and luogo = p_luogo and giorno = current_date) then
    minuti := extract(epoch from (now() - io.ultimo_checkin)) / 60;
    attesa := ceil(10 - minuti);
    select * into prima from public.luoghi where id = io.ultimo_checkin_luogo;
    if found then
      attesa := greatest(attesa, ceil(2 * 6371 * asin(sqrt(
        power(sin(radians(l.lat - prima.lat) / 2), 2) +
        cos(radians(prima.lat)) * cos(radians(l.lat)) * power(sin(radians(l.lon - prima.lon) / 2), 2))) / (200.0 / 60) - minuti));
    end if;
    if attesa > 0 then
      raise exception 'Hai fatto check-in da poco in un altro posto: riprova tra %', case when attesa = 1 then 'un minuto' else attesa || ' minuti' end;
    end if;
  end if;
  insert into public.visite (utente, luogo, giorno) values (u, p_luogo, current_date)
    on conflict do nothing;
  get diagnostics nuovo = row_count;
  update public.profili set ultimo_accesso = current_date,
    ultimo_checkin = case when nuovo then now() else ultimo_checkin end,
    ultimo_checkin_luogo = case when nuovo then p_luogo else ultimo_checkin_luogo end
    where id = u;
  return json_build_object('ok', true, 'nuovo', nuovo, 'punti', public.calcola_punti(u));
end $$;

-- Recensione "stile nota": voto, com'è, la dritta, fino a 3 etichette. Solo dopo un check-in nel posto.
drop function if exists public.scrivi_recensione(text, int, text);
create or replace function public.scrivi_recensione(p_luogo text, p_voto int, p_carattere text, p_dritta text, p_etichette text[])
returns json language plpgsql volatile security definer set search_path = public as $$
declare u uuid := auth.uid(); c text := btrim(coalesce(p_carattere, '')); d text := btrim(coalesce(p_dritta, ''));
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  if exists (select 1 from public.profili where id = u and sospeso_dal is not null) then
    raise exception 'Il tuo account è sospeso: non puoi scrivere recensioni';
  end if;
  if not exists (select 1 from public.visite where utente = u and luogo = p_luogo) then
    raise exception 'Prima fai check-in in questo posto';
  end if;
  if p_voto is null or p_voto not between 1 and 5 then raise exception 'Il voto va da 1 a 5'; end if;
  if char_length(c) > 120 then raise exception 'Com''è: massimo 120 caratteri'; end if;
  if char_length(d) > 400 then raise exception 'La dritta: massimo 400 caratteri'; end if;
  if (select count(*) from public.recensioni where utente = u and creata > now() - interval '1 day') >= 10 then
    raise exception 'Massimo 10 recensioni al giorno';
  end if;
  insert into public.recensioni (utente, luogo, voto, carattere, dritta, etichette)
    values (u, p_luogo, p_voto, c, d, coalesce(p_etichette, '{}'))
  on conflict (utente, luogo) do update set voto = excluded.voto, carattere = excluded.carattere,
    dritta = excluded.dritta, etichette = excluded.etichette, modificata = now();   -- lo stato non cambia: se era nascosta, resta nascosta
  return json_build_object('ok', true, 'punti', public.calcola_punti(u),
    'nascosta', (select stato = 'nascosta' from public.recensioni where utente = u and luogo = p_luogo));
end $$;

-- Cancellare la propria recensione. Se chi gestisce il sito l'aveva nascosta si cancella il testo, ma resta il segno
-- della decisione: così non basta cancellare e riscrivere per farla tornare pubblica (la riscrittura resta nascosta
-- finché non viene ricontrollata). Le segnalazioni restano in ogni caso (vedi la tabella segnalazioni).
create or replace function public.elimina_recensione(p_luogo text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare u uuid := auth.uid(); r public.recensioni%rowtype;
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  select * into r from public.recensioni where utente = u and luogo = p_luogo;
  if found and r.stato = 'nascosta' then
    update public.recensioni set carattere = '', dritta = '', etichette = '{}', modificata = now() where id = r.id;
  elsif found then
    delete from public.recensioni where id = r.id;
  end if;
  return json_build_object('ok', true, 'punti', public.calcola_punti(u), 'nascosta', coalesce(r.stato = 'nascosta', false));
end $$;

-- Segnalazioni: prima di salvarla il database controlla che la recensione sia pubblica e non sia di chi segnala,
-- e si segna di chi è e di quale posto parla. Al massimo 20 al giorno a persona.
create or replace function public.prepara_segnalazione()
returns trigger language plpgsql security definer set search_path = public as $$
declare r public.recensioni%rowtype;
begin
  select * into r from public.recensioni where id = new.recensione;
  if not found or r.stato <> 'pubblicata' then raise exception 'Questa recensione non c''è più'; end if;
  if r.utente = new.segnalante then raise exception 'Non puoi segnalare una tua recensione'; end if;
  if (select count(*) from public.segnalazioni where segnalante = new.segnalante and creata > now() - interval '1 day') >= 20 then
    raise exception 'Massimo 20 segnalazioni al giorno';
  end if;
  new.autore := r.utente; new.luogo := r.luogo;
  new.creata := now(); new.gestita := null; new.esito := null; new.motivazione_esito := null;
  return new;
end $$;
drop trigger if exists prepara_segnalazione on public.segnalazioni;
create trigger prepara_segnalazione before insert on public.segnalazioni
  for each row execute function public.prepara_segnalazione();

-- ---------- Diritti GDPR self-service ----------

-- Portabilità/accesso (art. 15 e 20): tutti i dati dell'utente in JSON.
create or replace function public.esporta_dati()
returns json language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  return json_build_object(
    'esportato', now(),
    'account', (select json_build_object('id', id, 'email', email, 'creato', created_at, 'ultimo_login', last_sign_in_at)
                from auth.users where id = u),
    'profilo', (select row_to_json(p) from public.profili p where p.id = u),
    'visite', coalesce((select json_agg(json_build_object('luogo', v.luogo, 'nome', l.nome, 'giorno', v.giorno) order by v.giorno)
                        from public.visite v join public.luoghi l on l.id = v.luogo where v.utente = u), '[]'::json),
    'recensioni', coalesce((select json_agg(json_build_object('luogo', r.luogo, 'voto', r.voto, 'carattere', r.carattere,
                        'dritta', r.dritta, 'etichette', r.etichette,
                        'stato', r.stato, 'creata', r.creata, 'modificata', r.modificata,
                        'nascosta_il', r.nascosta_il, 'nascosta_motivo', r.nascosta_motivo))
                        from public.recensioni r where r.utente = u), '[]'::json),
    'segnalazioni_inviate', coalesce((select json_agg(json_build_object('recensione', s.recensione, 'motivo', s.motivo,
                        'creata', s.creata, 'esito', s.esito)) from public.segnalazioni s where s.segnalante = u), '[]'::json),
    -- quelle che riguardano le sue recensioni: senza chi le ha mandate né che cosa ha scritto
    'segnalazioni_ricevute', coalesce((select json_agg(json_build_object('luogo', s.luogo, 'motivo', s.motivo, 'creata', s.creata,
                        'esito', s.esito, 'motivazione', s.motivazione_esito)) from public.segnalazioni s where s.autore = u), '[]'::json),
    'punti', public.calcola_punti(u)
  );
end $$;

-- Cancellazione (art. 17): elimina l'account e, a cascata, profilo, visite e recensioni.
-- Chi gestisce il sito entra nella pagina di monitoraggio con lo stesso accesso (statistiche.sql): a lui si cancellano
-- profilo, visite e recensioni ma l'accesso resta, altrimenti provando il pulsante si chiuderebbe fuori dal monitoraggio.
create or replace function public.elimina_account()
returns void language plpgsql volatile security definer set search_path = public, auth as $$
declare u uuid := auth.uid(); gestore boolean := false;
begin
  if u is null then raise exception 'Accesso richiesto'; end if;
  if to_regclass('public.amministratori') is not null then   -- la tabella nasce con statistiche.sql: senza, nessuno è gestore
    execute 'select exists (select 1 from auth.users x join public.amministratori a on a.email = lower(x.email) where x.id = $1)'
      into gestore using u;
  end if;
  if gestore then delete from public.profili where id = u;
  else delete from auth.users where id = u; end if;
end $$;

-- Novità per email: le date del consenso le scrive il database. Al sì: data di oggi e frase accettata (obbligatoria).
-- Al no: data del ritiro; data e frase del sì restano come prova. Se il sì non cambia, date e frase non si toccano.
create or replace function public.segna_newsletter()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.newsletter_revocata := null;
    if new.newsletter then new.newsletter_dal := now();
    else new.newsletter_dal := null; new.newsletter_testo := null; end if;
  elsif new.newsletter and not old.newsletter then
    new.newsletter_dal := now(); new.newsletter_revocata := null;
  elsif old.newsletter and not new.newsletter then
    new.newsletter_dal := old.newsletter_dal; new.newsletter_testo := old.newsletter_testo; new.newsletter_revocata := now();
  else
    new.newsletter_dal := old.newsletter_dal; new.newsletter_revocata := old.newsletter_revocata; new.newsletter_testo := old.newsletter_testo;
  end if;
  return new;
end $$;
drop trigger if exists segna_newsletter on public.profili;
create trigger segna_newsletter before insert or update on public.profili
  for each row execute function public.segna_newsletter();

-- Le funzioni non sono eseguibili da chiunque per default: si apre solo il necessario.
revoke execute on function public.calcola_punti(uuid), public.missioni(uuid), public.segna_newsletter(), public.prepara_segnalazione()
  from public, anon, authenticated;
revoke execute on function public.mio_punteggio(), public.fai_checkin(text, double precision, double precision),
  public.scrivi_recensione(text, int, text, text, text[]), public.elimina_recensione(text), public.esporta_dati(), public.elimina_account(),
  public.classifica() from public, anon;
grant execute on function public.mio_punteggio(), public.fai_checkin(text, double precision, double precision),
  public.scrivi_recensione(text, int, text, text, text[]), public.elimina_recensione(text), public.esporta_dati(), public.elimina_account()
  to authenticated;
grant execute on function public.classifica() to anon, authenticated;

-- ---------- Conservazione (attiva pg_cron in Database → Extensions, poi togli i commenti) ----------
-- Account inattivi da 24 mesi e iscrizioni mai completate da 30 giorni vengono eliminati: lo promette privacy.html.
-- «Inattivo» = da 24 mesi non apre il sito con l'accesso fatto e non fa check-in (profili.ultimo_accesso).
-- Chi gestisce il sito (tabella amministratori, vedi statistiche.sql) non perde mai l'accesso alla pagina di
-- monitoraggio: se il suo profilo di gioco è inattivo se ne va solo quello, come fa elimina_account().
-- Le segnalazioni decise da più di 12 mesi si cancellano (lo fa già moderazione(), ma solo quando si apre il pannello).
-- Il blocco è provato così com'è da strumenti/test_moderazione.mjs: se lo cambi, rilancia quella prova.
-- select cron.schedule('pulizia-account', '17 4 * * 1', $$
--   delete from auth.users u where
--     not exists (select 1 from public.amministratori a where a.email = lower(u.email))
--     and (exists (select 1 from public.profili p where p.id = u.id and p.ultimo_accesso < current_date - interval '24 months')
--          or (not exists (select 1 from public.profili p where p.id = u.id) and u.created_at < now() - interval '30 days'));
--   delete from public.profili where ultimo_accesso < current_date - interval '24 months';
--   delete from public.segnalazioni where gestita < now() - interval '12 months';
-- $$);
