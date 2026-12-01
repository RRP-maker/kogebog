-- Profiler og husstande, fase 8: eksport, sletning og overdragelse (migration profiler_fase8_sletning, 30. nov. 2026).
-- Slet konto gør alt i én funktion (også brugeren i auth.users). Filer i lageret kan kun slettes gennem lagerets API,
-- så de lægges i en kø (adgang.slet_filer), som Edge-funktionen «rydning» tømmer straks efter og hver nat.
-- Et dagligt job (pg_cron) rydder udløbne links og tilbud og sletter konti uden login i 24 måneder, 30 dage efter en mail (valg 35).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ---------- Kontoen: sidst set og advarslen ----------
alter table public.konti add column if not exists advaret timestamptz;
comment on column public.konti.advaret is 'Hvornår mailen om sletning efter 24 måneder uden login blev sendt. Nulstilles ved login.';

-- sidst_set og advaret ændres kun af funktionerne (vagten gælder kun kald med et brugertoken)
create or replace function adgang.konto_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.voksen_fra, new.status, new.pause_fra, new.vilkaar_version, new.vilkaar_accepteret, new.sidst_set, new.advaret)
     is distinct from (old.id, old.voksen_fra, old.status, old.pause_fra, old.vilkaar_version, old.vilkaar_accepteret, old.sidst_set, old.advaret) then
    raise exception 'Det kan kun ændres gennem appens funktioner.' using errcode = '42501';
  end if;
  if new.kan_findes and not old.kan_findes and not adgang.maa(new.id, 'findes') then
    raise exception 'Et barn skal have lov af en voksen for at kunne findes.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Appen kalder den ved start. Skriver højst én gang i timen. Svarer true (api() i appen forventer JSON).
-- (migration profiler_fase8_konto_set_svar: først returns void)
create or replace function public.konto_set() returns boolean language sql security definer set search_path = '' as $$
  update public.konti set sidst_set = now(), advaret = null
    where id = auth.uid() and (sidst_set < now() - interval '1 hour' or advaret is not null);
  select true;
$$;

-- ---------- Kø til filer, der skal slettes fra lageret ----------
create table if not exists adgang.slet_filer (
  navn text primary key,
  oprettet timestamptz not null default now()
);
comment on table adgang.slet_filer is 'Filer i opskrift-billeder, hvis række er slettet. Tømmes af Edge-funktionen rydning.';
alter table adgang.slet_filer enable row level security;
revoke all on adgang.slet_filer from public, anon, authenticated;

create or replace function adgang.billede_slettet() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into adgang.slet_filer (navn) values (old.sti || '.jpg'), (old.sti || '-s.jpg') on conflict do nothing;
  return old;
end $$;
drop trigger if exists billede_slettet on public.opskrift_billeder;
create trigger billede_slettet after delete on public.opskrift_billeder for each row execute function adgang.billede_slettet();

-- ---------- Vagten på opskrifter: mærket kan kun ændres til «en tidligere bruger» ved sletning ----------
create or replace function adgang.opskrift_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.ophav is not null and new.ophav is distinct from old.ophav
     and not (current_setting('kogebog.anonymiser', true) = 'ja' and new.ophav = '00000000-0000-0000-0000-000000000000') then
    raise exception 'Mærket på en opskrift kan ikke ændres.' using errcode = '42501';
  end if;
  -- resten som i 1-skema.sql
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    new.ejer := auth.uid();
    new.ophav := case when new.kilde = 'importeret' then 'importeret' else auth.uid()::text end;
    if new.deles_med_venner and not adgang.maa(auth.uid(), 'dele_ude') then
      raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.ejer is distinct from old.ejer then
    raise exception 'Ejeren skiftes kun ved en overdragelse.' using errcode = '42501';
  end if;
  new.kilde := old.kilde;
  if (new.husstand_id, new.deles_med_venner, new.maa_kopieres) is distinct from (old.husstand_id, old.deles_med_venner, old.maa_kopieres) then
    if old.ejer is distinct from auth.uid() then
      raise exception 'Kun ejeren kan ændre, hvem der kan se opskriften.' using errcode = '42501';
    end if;
    if new.husstand_id is not null and not adgang.er_medlem(new.husstand_id) then
      raise exception 'Du er ikke med i den husstand.' using errcode = '42501';
    end if;
    if (new.deles_med_venner and not old.deles_med_venner) and not adgang.maa(auth.uid(), 'dele_ude') then
      raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------- Sletning af alt med personens id (punkt 4, valg 28, A3, A6) ----------
-- Bruges af konto_slet og af det daglige job. Brugeren i auth.users slettes bagefter af den, der kalder.
create or replace function adgang.slet_data(p uuid) returns void language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  -- Opskrifter, der ikke er tilbudt nogen, slettes. Tips, der peger på dem, bliver stående uden link (appens og andres, punkt 67).
  update public.tips set opskrift_id = null where ejer is distinct from p
    and opskrift_id in (select o.id from public.opskrifter o where o.ejer = p
      and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p));
  delete from public.opskrifter o where o.ejer = p
    and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p);
  -- Tilbudte opskrifter venter højst til tilbuddet udløber (A3). Ingen kan se dem imens, kun modtageren.
  update public.opskrifter set ejer = null, husstand_id = null, deles_med_venner = false, maa_kopieres = false where ejer = p;
  -- Mærket «[navn]s opskrift» bliver «En tidligere brugers opskrift» uden personens id (valg 21, succeskriterie 6).
  -- Vagten tillader kun denne ene ændring af mærket, og kun når kogebog.anonymiser er sat (migration profiler_fase8_maerke_uden_id).
  perform set_config('kogebog.anonymiser', 'ja', true);
  update public.opskrifter set ophav = '00000000-0000-0000-0000-000000000000' where ophav = p::text;
  perform set_config('kogebog.anonymiser', '', true);
  delete from public.opskrift_modtagere where opskrift_id in (select opskrift_id from public.overdragelser where fra = p);
  delete from public.tips where ejer = p;
  delete from public.favoritter where profil_id = p or bruger_id = p::text;
  update public.stjerner set profil_id = null, bruger_id = null where profil_id = p or bruger_id = p::text;  -- svaret bliver i husstanden uden navn (A6)
  for h in select husstand_id from public.medlemmer where profil_id = p loop
    delete from public.medlemmer where husstand_id = h and profil_id = p;
    if not exists (select 1 from public.medlemmer where husstand_id = h) then delete from public.husstande where id = h; end if;
  end loop;
  delete from public.venskaber where fra = p or til = p;
  delete from public.links where fra = p;
  delete from public.opskrift_modtagere where profil_id = p;
  delete from public.overdragelser where til = p;
  delete from public.foraeldre where voksen_id = p;
  delete from public.roller where profil_id = p;
  update public.konti set status = 'slettes', indstillinger = '{}', kan_findes = false where id = p;
end $$;
revoke all on function adgang.slet_data(uuid) from public, anon, authenticated;

-- giv: { opskrift_id: profil_id } for opskrifter, der skal gives videre først (opskrift_overdrag: straks i husstanden, ellers et tilbud).
-- barn: en forælder sletter barnets konto (punkt 21). Så bruges giv ikke.
drop function if exists public.konto_slet(uuid);
create function public.konto_slet(barn uuid default null, giv jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p uuid := coalesce(barn, auth.uid()); g record; n_giv int := 0;
begin
  if p is null then raise exception 'Du skal være logget ind.' using errcode = '42501'; end if;
  if barn is not null and not adgang.er_foraelder(barn) then
    raise exception 'Kun barnets forælder kan slette barnets konto.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.konti where id = p) then raise exception 'Kontoen findes ikke.'; end if;
  if barn is null and jsonb_typeof(coalesce(giv, '{}'::jsonb)) = 'object' then
    for g in select key, value from jsonb_each_text(coalesce(giv, '{}'::jsonb)) loop
      perform public.opskrift_overdrag(g.key::uuid, g.value::uuid);
      n_giv := n_giv + 1;
    end loop;
  end if;
  perform adgang.slet_data(p);
  delete from auth.users where id = p;  -- profil, konto, medlemskaber og resten følger med
  return jsonb_build_object('id', p, 'givet', n_giv);
end $$;
revoke all on function public.konto_slet(uuid, jsonb) from public, anon;
grant execute on function public.konto_slet(uuid, jsonb) to authenticated;

-- ---------- Forlad en husstand og giv opskrifterne til et andet medlem (punkt 38) ----------
drop function if exists public.husstand_forlad(uuid, uuid, boolean);
create function public.husstand_forlad(husstand uuid, maal uuid default null, slet_husstand boolean default null, giv_til uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if exists (select 1 from public.medlemmer where husstand_id = husstand and profil_id = m and not godkendt) then
    delete from public.medlemmer where husstand_id = husstand and profil_id = m;
    return null;
  end if;
  if giv_til is not null then
    if giv_til = m or not exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.profil_id = giv_til and x.godkendt) then
      raise exception 'Vælg en, der er med i husstanden.';
    end if;
    delete from public.opskrift_modtagere where opskrift_id in (select id from public.opskrifter where ejer = m and husstand_id = husstand);
    delete from public.overdragelser where opskrift_id in (select id from public.opskrifter where ejer = m and husstand_id = husstand);
    update public.opskrifter set ejer = giv_til, deles_med_venner = false, maa_kopieres = false where ejer = m and husstand_id = husstand;
  end if;
  return adgang.forlad(m, husstand, maal, slet_husstand);
end $$;
revoke all on function public.husstand_forlad(uuid, uuid, boolean, uuid) from public, anon;
grant execute on function public.husstand_forlad(uuid, uuid, boolean, uuid) to authenticated;

-- ---------- Tilbud: modtagerens svar og liste ----------
create or replace function public.overdragelse_svar(opskrift uuid, ja boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); x public.overdragelser;
begin
  select * into x from public.overdragelser where opskrift_id = opskrift and til = m and udloeber > now();
  if not found then raise exception 'Tilbuddet findes ikke længere.'; end if;
  if ja and not adgang.maa(m, 'modtage_ude') and not adgang.deler_husstand(x.fra) then
    raise exception 'Et barn skal have lov af en voksen for at modtage opskrifter.' using errcode = '42501';
  end if;
  delete from public.overdragelser where opskrift_id = opskrift;
  if ja then
    update public.opskrifter set ejer = m, husstand_id = null, deles_med_venner = false, maa_kopieres = false where id = opskrift;
    delete from public.opskrift_modtagere where opskrift_id = opskrift;
    return jsonb_build_object('svar', 'ja');
  end if;
  if x.fra is null then  -- ejeren har slettet sin konto: opskriften slettes (A3). Filerne går i køen.
    update public.tips set opskrift_id = null where opskrift_id = opskrift;
    delete from public.opskrifter where id = opskrift and ejer is null;
  end if;
  return jsonb_build_object('svar', 'nej');
end $$;

create or replace function public.mine_tilbud() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('opskrift', o.id, 'titel', o.titel, 'udloeber', x.udloeber,
      'fra', (select jsonb_build_object('navn', p.navn, 'ikon', p.ikon) from public.profiler p where p.id = x.fra))
    order by x.oprettet), '[]'::jsonb)
  from public.overdragelser x join public.opskrifter o on o.id = x.opskrift_id
  where x.til = adgang.mig() and x.udloeber > now()
$$;

-- ---------- Hent dine data (GDPR art. 15 og 20, valg 28) ----------
-- Alt med personens id. Husstandens fælles data (varer, madplan, indkøb, favoritter) for de husstande, man er med i.
create or replace function public.min_eksport() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m uuid := auth.uid();
begin
  if m is null or not exists (select 1 from public.konti where id = m) then
    raise exception 'Du skal være logget ind.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'hentet', now(),
    'konto', (select jsonb_build_object('mail', u.email, 'oprettet', u.created_at, 'sidst_logget_ind', u.last_sign_in_at,
        'login', (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = m))
      from auth.users u where u.id = m)
      || (select to_jsonb(k) - 'id' from public.konti k where k.id = m),
    'profil', (select to_jsonb(p) - 'id' from public.profiler p where p.id = m),
    'roller', (select coalesce(jsonb_agg(r.rolle), '[]'::jsonb) from public.roller r where r.profil_id = m),
    'husstande', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'navn', h.navn, 'medlem_siden', mm.oprettet, 'godkendt', mm.godkendt,
        'varer_derhjemme', (select coalesce(jsonb_agg(to_jsonb(x) - 'husstand_id'), '[]'::jsonb) from public.hjemme x where x.husstand_id = h.id),
        'indkoeb', (select coalesce(jsonb_agg(to_jsonb(x) - 'husstand_id'), '[]'::jsonb) from public.indkob x where x.husstand_id = h.id),
        'madplan', (select x.data from public.madplan x where x.husstand_id = h.id limit 1),
        'favoritter', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', f.opskrift_id, 'titel', o.titel)), '[]'::jsonb)
          from public.favoritter f join public.opskrifter o on o.id = f.opskrift_id where f.husstand_id = h.id))
      order by mm.oprettet), '[]'::jsonb)
      from public.medlemmer mm join public.husstande h on h.id = mm.husstand_id where mm.profil_id = m),
    'opskrifter', (select coalesce(jsonb_agg(to_jsonb(o) || jsonb_build_object(
        'billeder', (select coalesce(jsonb_agg(to_jsonb(b) - 'opskrift_id' order by b.raekke), '[]'::jsonb) from public.opskrift_billeder b where b.opskrift_id = o.id),
        'delt_med', (select coalesce(jsonb_agg(x.profil_id), '[]'::jsonb) from public.opskrift_modtagere x where x.opskrift_id = o.id))
      order by o.titel), '[]'::jsonb) from public.opskrifter o where o.ejer = m),
    'tips', (select coalesce(jsonb_agg(to_jsonb(t) order by t.oprettet), '[]'::jsonb) from public.tips t where t.ejer = m),
    'mine_favoritter', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', f.opskrift_id, 'titel', o.titel, 'oprettet', f.oprettet)), '[]'::jsonb)
      from public.favoritter f join public.opskrifter o on o.id = f.opskrift_id where f.profil_id = m),
    'hvordan_smagte_det', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', s.opskrift_id, 'titel', o.titel, 'husstand_id', s.husstand_id,
        'stjerner', s.antal, 'oprettet', s.oprettet)), '[]'::jsonb)
      from public.stjerner s join public.opskrifter o on o.id = s.opskrift_id where s.profil_id = m),
    'venner', (select coalesce(jsonb_agg(jsonb_build_object('navn', p.navn, 'anmodet_af_dig', v.fra = m, 'accepteret', v.accepteret, 'oprettet', v.oprettet)), '[]'::jsonb)
      from public.venskaber v join public.profiler p on p.id = case when v.fra = m then v.til else v.fra end where v.fra = m or v.til = m),
    'links', (select coalesce(jsonb_agg(to_jsonb(l) - 'token_hash' - 'fra'), '[]'::jsonb) from public.links l where l.fra = m),
    'tilbud', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', x.opskrift_id, 'titel', o.titel, 'fra_dig', x.fra = m, 'udloeber', x.udloeber)), '[]'::jsonb)
      from public.overdragelser x join public.opskrifter o on o.id = x.opskrift_id where x.fra = m or x.til = m),
    'foraeldre', (select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb) from public.foraeldre f where f.barn_id = m or f.voksen_id = m),
    'samtykker', (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from public.samtykker s where s.barn_id = m or s.voksen_id = m),
    'tilladelser', (select to_jsonb(t) - 'barn_id' from public.barn_tilladelser t where t.barn_id = m),
    'rasmus_adgang', (select coalesce(jsonb_agg(to_jsonb(r) - 'ejer'), '[]'::jsonb) from public.rasmus_adgang r where r.ejer = m)
  );
end $$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('konto_set', 'mine_tilbud', 'min_eksport', 'overdragelse_svar') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- Rydning: kun for Edge-funktionen (service_role) ----------
-- Filer i køen, som ingen række bruger mere, og konti, der skal have mailen om sletning.
create or replace function public.rydning_hent() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from adgang.slet_filer f where exists (select 1 from public.opskrift_billeder b where f.navn in (b.sti || '.jpg', b.sti || '-s.jpg'));
  return jsonb_build_object(
    'filer', (select coalesce(jsonb_agg(navn), '[]'::jsonb) from (select navn from adgang.slet_filer order by oprettet limit 1000) x),
    'mails', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'mail', u.email, 'navn', p.navn,
        'dato', to_char((now() + interval '30 days') at time zone 'Europe/Copenhagen', 'DD.MM.YYYY'))), '[]'::jsonb)
      from public.konti k join public.profiler p on p.id = k.id join auth.users u on u.id = k.id
      where k.advaret is null and k.sidst_set < now() - interval '24 months' and k.status <> 'slettes' and u.email is not null
        and not exists (select 1 from public.roller r where r.profil_id = k.id and r.rolle = 'udvikler')));
end $$;

create or replace function public.rydning_faerdig(filer text[], advarede uuid[]) returns void
language sql security definer set search_path = '' as $$
  delete from adgang.slet_filer where navn = any (coalesce(filer, '{}'));
  update public.konti set advaret = now() where id = any (coalesce(advarede, '{}')) and advaret is null;
$$;
revoke all on function public.rydning_hent(), public.rydning_faerdig(text[], uuid[]) from public, anon, authenticated;
grant execute on function public.rydning_hent(), public.rydning_faerdig(text[], uuid[]) to service_role;

-- ---------- Det daglige job ----------
create or replace function adgang.daglig() returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; n_links int; n_inv int; n_tilbud int := 0; n_forladt int; n_konti int := 0;
begin
  -- Links og invitationer virker i 14 dage (valg 19). Brugte og udløbne slettes.
  delete from public.links where udloeber < now() or brugt is not null;
  get diagnostics n_links = row_count;
  delete from adgang.invitationer_mail where udloeber < now();
  get diagnostics n_inv = row_count;
  -- Udløbne tilbud: ejeren beholder opskriften. Er ejerens konto slettet, slettes opskriften (A3).
  for x in select opskrift_id from public.overdragelser where udloeber < now() loop
    delete from public.overdragelser where opskrift_id = x.opskrift_id;
    n_tilbud := n_tilbud + 1;
  end loop;
  update public.tips set opskrift_id = null where opskrift_id in (select o.id from public.opskrifter o where o.ejer is null
    and not exists (select 1 from public.overdragelser y where y.opskrift_id = o.id));
  delete from public.opskrifter o where o.ejer is null and not exists (select 1 from public.overdragelser y where y.opskrift_id = o.id);
  get diagnostics n_forladt = row_count;
  -- Konti uden login i 24 måneder slettes 30 dage efter mailen (valg 35). Rasmus' konto (udvikler) slettes ikke automatisk.
  for x in select k.id from public.konti k where (k.advaret < now() - interval '30 days' and k.sidst_set < k.advaret
      and not exists (select 1 from public.roller r where r.profil_id = k.id and r.rolle = 'udvikler')) or k.status = 'slettes' loop
    perform adgang.slet_data(x.id);
    delete from auth.users where id = x.id;
    n_konti := n_konti + 1;
  end loop;
  -- Filerne og mailene: Edge-funktionen
  perform net.http_post(url := 'https://sufyfmpsiiaajmbxpbkp.supabase.co/functions/v1/rydning',
    body := '{"fra":"job"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  return jsonb_build_object('links', n_links, 'invitationer', n_inv, 'tilbud', n_tilbud, 'opskrifter', n_forladt, 'konti', n_konti);
end $$;
revoke all on function adgang.daglig() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'kogebog-daglig';
select cron.schedule('kogebog-daglig', '17 2 * * *', 'select adgang.daglig()');  -- 03.17 dansk vintertid

-- ---------- Rettelse af fase 7 (migration profiler_fase8_opret_opskrift) ----------
-- En ny opskrift med «return=representation» (som api() i appen bruger) gav 403: adgang_til slår rækken op i tabellen,
-- og den nye række er ikke synlig i samme kald. Politikken tjekker nu først rækkens egne kolonner. Samme betydning som før.
drop policy if exists ny_laes on public.opskrifter;
create policy ny_laes on public.opskrifter for select to authenticated
  using (ejer = adgang.mig() or adgang.er_medlem(husstand_id) or adgang.adgang_til(id) = 'hel');

-- ---------- Migration pg_net_i_extensions (1. dec. 2026) ----------
-- pg_net flyttet fra public til extensions (advisor «Extension in Public»). Funktionerne ligger stadig i skemaet net.
-- drop extension if exists pg_net; create extension pg_net schema extensions;
