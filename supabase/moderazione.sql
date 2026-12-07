-- =====================================================================
-- Scusa, non stasera — moderazione: che cosa può decidere chi gestisce il sito
-- Come usarlo: dopo schema.sql e statistiche.sql (usa la tabella "amministratori" e sono_admin()).
-- Si può rieseguire.
--
-- Chi è nella tabella "amministratori", dalla pagina di monitoraggio (statistiche.html), può:
--  * vedere le segnalazioni ancora da decidere, le ultime recensioni, quelle nascoste e gli account sospesi;
--  * nascondere una recensione (dicendo perché) o ripristinarla;
--  * lasciare com'è una recensione segnalata;
--  * sospendere un account (dicendo perché) o riattivarlo.
-- Ogni funzione controlla nel database che chi chiama sia un amministratore: il browser non decide niente.
-- Il motivo scritto qui lo legge la persona interessata nel suo profilo (art. 17 del Digital Services Act).
-- Qui, e solo qui, compaiono le email: servono a chi gestisce il sito per scrivere la decisione agli interessati.
-- =====================================================================

create or replace function public.moderazione() returns json
language plpgsql volatile security definer set search_path = public as $$
begin
  if not public.sono_admin() then raise exception 'riservato a chi gestisce il sito' using errcode = '42501'; end if;
  -- Le segnalazioni decise da più di 12 mesi si cancellano: è la durata scritta nell'informativa privacy
  delete from public.segnalazioni where gestita < now() - interval '12 months';
  return json_build_object(
    -- Da decidere. La recensione è quella che l'autore ha OGGI su quel posto: se l'ha cancellata e riscritta
    -- dopo la segnalazione si vede lo stesso (riscritta = true); se l'ha solo cancellata, cancellata = true.
    'segnalazioni', coalesce((select json_agg(x order by x.creata) from (
        select s.id, s.creata, s.motivo, s.dettagli,
               sp.nickname as da, su.email as da_email,
               s.autore, ap.nickname as autore_nick, au.email as autore_email, ap.sospeso_dal is not null as autore_sospeso,
               l.nome as posto, r.id as recensione, r.voto, r.carattere, r.dritta, r.etichette, r.stato,
               r.id is null as cancellata, (r.id is not null and r.id is distinct from s.recensione) as riscritta
        from public.segnalazioni s
        left join public.recensioni r on r.utente = s.autore and r.luogo = s.luogo
        left join public.profili sp on sp.id = s.segnalante
        left join auth.users su on su.id = s.segnalante
        left join public.profili ap on ap.id = s.autore
        left join auth.users au on au.id = s.autore
        left join public.luoghi l on l.id = s.luogo
        where s.gestita is null) x), '[]'::json),
    'nascoste', coalesce((select json_agg(x order by x.nascosta_il desc) from (
        select r.id as recensione, l.nome as posto, r.utente as autore, p.nickname as autore_nick, u.email as autore_email,
               p.sospeso_dal is not null as autore_sospeso, r.voto, r.carattere, r.dritta, r.etichette,
               r.nascosta_il, r.nascosta_motivo as motivo, coalesce(r.modificata > r.nascosta_il, false) as cambiata
        from public.recensioni r join public.profili p on p.id = r.utente join auth.users u on u.id = r.utente
        join public.luoghi l on l.id = r.luogo
        where r.stato = 'nascosta') x), '[]'::json),
    'sospesi', coalesce((select json_agg(x order by x.dal desc) from (
        select p.id as utente, p.nickname, u.email, p.sospeso_dal as dal, p.sospeso_motivo as motivo,
               (select count(*)::int from public.recensioni r where r.utente = p.id) as recensioni
        from public.profili p join auth.users u on u.id = p.id
        where p.sospeso_dal is not null) x), '[]'::json),
    -- Le ultime 30 pubblicate: per nascondere anche una recensione che nessuno ha segnalato
    'recenti', coalesce((select json_agg(x order by x.quando desc) from (
        select r.id as recensione, l.nome as posto, r.utente as autore, p.nickname as autore_nick,
               r.voto, r.carattere, r.dritta, r.etichette, coalesce(r.modificata, r.creata) as quando
        from public.recensioni r join public.profili p on p.id = r.utente join public.luoghi l on l.id = r.luogo
        where r.stato = 'pubblicata' and p.sospeso_dal is null
        order by coalesce(r.modificata, r.creata) desc limit 30) x), '[]'::json),
    -- Check-in insoliti negli ultimi 30 giorni: 8 o più in un giorno, oppure in 4 o più quartieri (o località)
    -- diversi lo stesso giorno. Non è una prova che qualcuno bari: è l'elenco di chi conviene guardare.
    'anomalie', coalesce((select json_agg(x order by x.giorno desc, x.checkin desc) from (
        select v.utente, p.nickname, u.email, p.sospeso_dal is not null as sospeso, v.giorno,
               count(*)::int as checkin, count(distinct coalesce(l.quartiere, l.citta))::int as zone
        from public.visite v join public.profili p on p.id = v.utente join auth.users u on u.id = v.utente
        join public.luoghi l on l.id = v.luogo
        where v.giorno >= current_date - 30
        group by v.utente, p.nickname, u.email, p.sospeso_dal, v.giorno
        having count(*) >= 8 or count(distinct coalesce(l.quartiere, l.citta)) >= 4
        order by v.giorno desc, count(*) desc limit 50) x), '[]'::json)
  );
end $$;

-- Nascondere una recensione (p_nascondi = true, con il motivo) o ripristinarla (false).
-- Nascondendola si chiudono come «rimossa» tutte le segnalazioni aperte su quella recensione.
create or replace function public.modera_recensione(p_id bigint, p_nascondi boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.recensioni%rowtype; m text := btrim(coalesce(p_motivo, ''));
begin
  if not public.sono_admin() then raise exception 'riservato a chi gestisce il sito' using errcode = '42501'; end if;
  select * into r from public.recensioni where id = p_id;
  if not found then raise exception 'Recensione non trovata'; end if;
  if coalesce(p_nascondi, true) then
    if char_length(m) not between 3 and 300 then raise exception 'Scrivi il motivo (da 3 a 300 caratteri): l''autore lo leggerà'; end if;
    update public.recensioni set stato = 'nascosta', nascosta_il = now(), nascosta_motivo = m where id = p_id;
    update public.segnalazioni set gestita = now(), esito = 'rimossa', motivazione_esito = m
      where gestita is null and autore = r.utente and luogo = r.luogo;
  else
    update public.recensioni set stato = 'pubblicata', nascosta_il = null, nascosta_motivo = null where id = p_id;
  end if;
end $$;

-- Chiudere una segnalazione senza nascondere niente («lascia com'è»). Vale per tutte le segnalazioni aperte sulla
-- stessa recensione. Se nel frattempo l'autore ha cancellato la recensione, l'esito segnato è «rimossa».
create or replace function public.decidi_segnalazione(p_id bigint, p_motivazione text default null) returns void
language plpgsql security definer set search_path = public as $$
declare s public.segnalazioni%rowtype;
begin
  if not public.sono_admin() then raise exception 'riservato a chi gestisce il sito' using errcode = '42501'; end if;
  select * into s from public.segnalazioni where id = p_id;
  if not found then raise exception 'Segnalazione non trovata'; end if;
  update public.segnalazioni x set gestita = now(),
      esito = case when exists (select 1 from public.recensioni r where r.utente = s.autore and r.luogo = s.luogo and r.stato = 'pubblicata')
                   then 'mantenuta' else 'rimossa' end,
      motivazione_esito = nullif(left(btrim(coalesce(p_motivazione, '')), 300), '')
    where x.gestita is null and (x.id = s.id or (x.autore = s.autore and x.luogo = s.luogo));
end $$;

-- Sospendere un account (p_sospendi = true, con il motivo) o riattivarlo (false). Chi è sospeso non scrive
-- recensioni, quelle che ha scritto non si vedono e non compare in classifica; può sempre entrare, vedere i suoi
-- dati, scaricarli ed eliminare l'account. Chi gestisce il sito non si può sospendere.
create or replace function public.sospendi_utente(p_utente uuid, p_sospendi boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare m text := btrim(coalesce(p_motivo, ''));
begin
  if not public.sono_admin() then raise exception 'riservato a chi gestisce il sito' using errcode = '42501'; end if;
  if coalesce(p_sospendi, true) then
    if char_length(m) not between 3 and 300 then raise exception 'Scrivi il motivo (da 3 a 300 caratteri): la persona lo leggerà'; end if;
    if exists (select 1 from auth.users u join public.amministratori a on a.email = lower(u.email) where u.id = p_utente) then
      raise exception 'Chi gestisce il sito non si può sospendere';
    end if;
    update public.profili set sospeso_dal = now(), sospeso_motivo = m where id = p_utente;
  else
    update public.profili set sospeso_dal = null, sospeso_motivo = null where id = p_utente;
  end if;
  if not found then raise exception 'Utente non trovato'; end if;
end $$;

-- Le funzioni non sono eseguibili da chiunque per default: le chiama solo chi ha fatto l'accesso, e dentro
-- ognuna c'è il controllo che sia un amministratore.
revoke execute on function public.moderazione(), public.modera_recensione(bigint, boolean, text),
  public.decidi_segnalazione(bigint, text), public.sospendi_utente(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.moderazione(), public.modera_recensione(bigint, boolean, text),
  public.decidi_segnalazione(bigint, text), public.sospendi_utente(uuid, boolean, text) to authenticated;
