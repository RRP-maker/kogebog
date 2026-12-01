-- Profiler og husstande, fase 11: børn (valg 16-18 og 33, A1).
-- Migration profiler_11_boern. Bygger på funktionerne fra fase 3 (barn_godkend, samtykke_traek, samtykke_igen, barn_tilladelse,
-- barn_husstand_godkend, foraelder_tilfoej) og tilføjer: forældresiden (mine_boern), nej til en husstand, husstand ved godkendelsen,
-- 15-årsdagen (femten_accepter og boern_daglig), sletning efter pause og efter 30 dage uden ja, og mailen 7 dage før sletning.
-- Børnekontiene åbnes først med flaget: insert into adgang.flag values ('boern').

alter table public.konti add column if not exists pause_advaret timestamptz;
comment on column public.konti.pause_advaret is 'Hvornår mailen før sletning af en børnekonto på pause er sendt (A1).';

-- Kolonnen kan kun ændres af appens funktioner
create or replace function adgang.konto_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.voksen_fra, new.status, new.pause_fra, new.vilkaar_version, new.vilkaar_accepteret, new.sidst_set, new.advaret,
      new.deling_stop_til, new.anmeld_stop_til, new.pause_advaret)
     is distinct from (old.id, old.voksen_fra, old.status, old.pause_fra, old.vilkaar_version, old.vilkaar_accepteret, old.sidst_set, old.advaret,
      old.deling_stop_til, old.anmeld_stop_til, old.pause_advaret) then
    raise exception 'Det kan kun ændres gennem appens funktioner.' using errcode = '42501';
  end if;
  if new.kan_findes and not old.kan_findes and not adgang.maa(new.id, 'findes') then
    raise exception 'Et barn skal have lov af en voksen for at kunne findes.' using errcode = '42501';
  end if;
  return new;
end $$;

-- Samtykkelinket kan kun laves af et barn, der venter på det første ja. I en pause giver en forælder lov igen (samtykke_igen),
-- så en ny voksen ikke kan gå uden om den forælder, der trak sit ja tilbage.
create or replace function public.link_opret(art text, husstand uuid default null, opskrift uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare m uuid; t text := adgang.ny_token();
begin
  if art = 'samtykke' then
    m := auth.uid();
    if not exists (select 1 from public.konti k where k.id = m and k.status = 'laast' and not adgang.er_voksen(m)) then
      raise exception 'Kun et barn, der venter på en forælder, kan sende et samtykkelink.' using errcode = '42501';
    end if;
  else
    m := adgang.kraev_mig();
    if art = 'husstand' then
      if not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i husstanden.' using errcode = '42501'; end if;
      if not adgang.er_voksen(m) and exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.godkendt and adgang.er_voksen(x.profil_id)) then
        raise exception 'Kun de voksne i husstanden kan invitere.' using errcode = '42501';
      end if;
    elsif art = 'ven' then
      if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
    elsif art = 'opskrift' then
      if not exists (select 1 from public.opskrifter o where o.id = opskrift and o.ejer = m) then
        raise exception 'Kun ejeren kan dele opskriften.' using errcode = '42501';
      end if;
      if not adgang.maa(m, 'dele_ude') then raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501'; end if;
    else
      raise exception 'Ukendt slags link.';
    end if;
  end if;
  insert into public.links (slags, token_hash, fra, husstand_id, opskrift_id, engangs)
    values (art, adgang.hash(t), m, case when art = 'husstand' then husstand end, case when art = 'opskrift' then opskrift end,
      art in ('opskrift', 'samtykke'));
  return t;
end $$;

-- Landingssiden før login: for et samtykkelink kun barnets navn (den voksne ser ikonet efter login, link_vis)
create or replace function public.link_kort(token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l public.links;
begin
  select * into l from public.links x where x.token_hash = adgang.hash(token) and x.udloeber > now() and x.brugt is null
    and x.slags in ('husstand', 'ven', 'opskrift', 'samtykke');
  if not found then return null; end if;
  return jsonb_build_object('slags', l.slags,
    'fra', (select p.navn from public.profiler p where p.id = l.fra),
    'husstand', (select h.navn from public.husstande h where h.id = l.husstand_id),
    'opskrift', (select o.titel from public.opskrifter o where o.id = l.opskrift_id));
end $$;

-- Godkendelsen (valg 16). Ny: barnet kan komme med i en af den voksnes husstande med det samme.
drop function if exists public.barn_godkend(text, boolean, int, int, text);
create function public.barn_godkend(token text, foraeldremyndighed boolean, maaned int, aar int, tekstversion text, husstand uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); l public.links := adgang.link(token); vf date;
begin
  if not adgang.er_voksen(m) then raise exception 'Kun en voksen kan godkende et barns konto.' using errcode = '42501'; end if;
  if l.slags <> 'samtykke' or l.fra = m then raise exception 'Linket er ikke et samtykkelink.'; end if;
  if not exists (select 1 from public.konti k where k.id = l.fra and k.status = 'laast') then
    raise exception 'Barnets konto venter ikke på et ja.';
  end if;
  if foraeldremyndighed is not true then raise exception 'Bekræft, at du har forældremyndigheden.'; end if;
  if maaned is null or maaned not between 1 and 12 or aar is null or aar > extract(year from current_date) then
    raise exception 'Vælg barnets fødselsmåned og -år.';
  end if;
  vf := (make_date(aar + 15, maaned, 1) + interval '1 month')::date; -- første dag efter fødselsmåneden: aldrig for tidligt
  if vf <= current_date then raise exception 'Barnet er 15 år eller ældre og kan selv sige ja.'; end if;
  if coalesce(btrim(tekstversion), '') = '' then raise exception 'Tekstversionen mangler.'; end if;
  if husstand is not null and not adgang.er_voksen_i(husstand) then
    raise exception 'Du er ikke voksen i den husstand.' using errcode = '42501';
  end if;
  insert into public.foraeldre (barn_id, voksen_id, godkendt_af) values (l.fra, m, m) on conflict do nothing;
  insert into public.samtykker (barn_id, voksen_id, tekst_version) values (l.fra, m, tekstversion);
  update public.konti set status = 'aktiv', voksen_fra = vf, pause_fra = null, pause_advaret = null where id = l.fra;
  if husstand is not null then
    insert into public.medlemmer (husstand_id, profil_id, godkendt) values (husstand, l.fra, true)
      on conflict (husstand_id, profil_id) do update set godkendt = true;
  end if;
  update public.links set brugt = now() where id = l.id;
  return l.fra;
end $$;

-- Samtykket igen i pausen: mailen før sletning nulstilles også
create or replace function public.samtykke_igen(barn uuid, tekstversion text) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan give samtykket igen.' using errcode = '42501'; end if;
  if coalesce(btrim(tekstversion), '') = '' then raise exception 'Tekstversionen mangler.'; end if;
  update public.konti set status = 'aktiv', pause_fra = null, pause_advaret = null where id = barn and status = 'pause';
  if not found then raise exception 'Kontoen er ikke på pause.'; end if;
  insert into public.samtykker (barn_id, voksen_id, tekst_version) values (barn, m, tekstversion);
end $$;

-- Tilbagetrækning (art. 7(3)): kun en aktiv konto kan sættes på pause, så datoen for sletning ikke flytter sig
create or replace function public.samtykke_traek(barn uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_mig();
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan trække samtykket tilbage.' using errcode = '42501'; end if;
  update public.konti set status = 'pause', pause_fra = now(), pause_advaret = null where id = barn and status = 'aktiv';
  if not found then raise exception 'Kontoen er ikke aktiv.'; end if;
  update public.samtykker set trukket_tilbage = now() where barn_id = barn and trukket_tilbage is null;
end $$;

-- Nej til en ny husstand (svar 3): lige så let som ja
create or replace function public.barn_husstand_afvis(barn uuid, husstand uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_mig();
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan sige nej.' using errcode = '42501'; end if;
  delete from public.medlemmer where husstand_id = husstand and profil_id = barn and not godkendt;
  if not found then raise exception 'Barnet venter ikke på den husstand.'; end if;
end $$;

-- Forældresiden: de børn, man er forælder til eller voksen i husstand med (punkt 16). Forælderen ser mere.
create or replace function public.mine_boern() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'navn', p.navn, 'ikon', p.ikon, 'foraelder', x.f,
      'tilladelser', (select jsonb_build_object('dele_ude', t.dele_ude, 'venner', t.venner, 'modtage_ude', t.modtage_ude, 'findes', t.findes)
        from public.barn_tilladelser t where t.barn_id = p.id))
    || case when x.f then jsonb_build_object(
      'status', k.status,
      'femten', case when k.voksen_fra <> 'infinity' then k.voksen_fra end,
      'slettes', case when k.status = 'pause' then (k.pause_fra + interval '30 days') end,
      'husstande', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'navn', h.navn) order by h.navn), '[]'::jsonb)
        from public.medlemmer m join public.husstande h on h.id = m.husstand_id where m.profil_id = p.id and m.godkendt),
      'venter', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'navn', h.navn,
          'voksne', (select coalesce(jsonb_agg(q.navn order by q.navn), '[]'::jsonb) from public.medlemmer mq join public.profiler q on q.id = mq.profil_id
            where mq.husstand_id = h.id and mq.godkendt and adgang.er_voksen(q.id))) order by m.oprettet), '[]'::jsonb)
        from public.medlemmer m join public.husstande h on h.id = m.husstand_id where m.profil_id = p.id and not m.godkendt),
      'foraeldre', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'navn', q.navn, 'ikon', q.ikon) order by q.navn), '[]'::jsonb)
        from public.foraeldre f join public.profiler q on q.id = f.voksen_id where f.barn_id = p.id),
      'kan_blive_foraelder', (select coalesce(jsonb_agg(distinct jsonb_build_object('id', q.id, 'navn', q.navn, 'ikon', q.ikon)), '[]'::jsonb)
        from public.medlemmer a join public.medlemmer b on b.husstand_id = a.husstand_id join public.profiler q on q.id = b.profil_id
        where a.profil_id = p.id and a.godkendt and b.godkendt and b.profil_id <> p.id and adgang.er_voksen(q.id)
          and not exists (select 1 from public.foraeldre f where f.barn_id = p.id and f.voksen_id = q.id)),
      'opskrifter', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'titel', o.titel, 'privat', o.husstand_id is null) order by o.titel), '[]'::jsonb)
        from public.opskrifter o where o.ejer = p.id))
    else '{}'::jsonb end
    order by p.navn), '[]'::jsonb)
  from public.profiler p join public.konti k on k.id = p.id
  cross join lateral (select adgang.er_foraelder(p.id) as f) x
  where adgang.mig() is not null and k.voksen_fra > current_date and (x.f or adgang.styrer_barn(p.id))
$$;

-- 15-årsdagen (valg 33): den unge siger selv ja til vilkårene
create or replace function public.femten_accepter(version text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if version is null or version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Ukendt version.'; end if;
  update public.konti set status = 'aktiv', vilkaar_version = version, vilkaar_accepteret = now()
    where id = auth.uid() and status = 'accept' and voksen_fra is null;
  if not found then raise exception 'Kontoen venter ikke på dit ja.'; end if;
  return true;
end $$;

-- Det daglige for børn. Kaldes af adgang.daglig(). Rækkefølgen betyder noget: 15-årsdagen først, så en pause ikke sletter en, der er fyldt 15.
create or replace function adgang.boern_daglig() returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; n15 int := 0; n_pause int := 0; n_laast int := 0;
begin
  for x in select k.id from public.konti k where k.voksen_fra <= current_date loop
    update public.konti set voksen_fra = null, pause_fra = null, pause_advaret = null,
      status = case when status in ('aktiv', 'pause') then 'accept' else status end where id = x.id;
    update public.medlemmer set godkendt = true where profil_id = x.id and not godkendt; -- nu bestemmer den unge selv
    delete from public.barn_tilladelser where barn_id = x.id;
    delete from public.foraeldre where barn_id = x.id;  -- samtykket (hvem og hvornår) bliver i samtykker, så længe kontoen findes
    n15 := n15 + 1;
  end loop;
  for x in select k.id from public.konti k where k.status = 'pause' and k.voksen_fra is not null and k.pause_fra < now() - interval '30 days' loop
    perform adgang.slet_data(x.id);
    delete from auth.users where id = x.id;
    n_pause := n_pause + 1;
  end loop;
  for x in select k.id from public.konti k join public.profiler p on p.id = k.id where k.status = 'laast' and p.oprettet < now() - interval '30 days' loop
    perform adgang.slet_data(x.id);
    delete from auth.users where id = x.id;
    n_laast := n_laast + 1;
  end loop;
  return jsonb_build_object('femten', n15, 'pause', n_pause, 'laast', n_laast);
end $$;

create or replace function adgang.daglig() returns jsonb language plpgsql security definer set search_path = '' as $$
declare x record; n_links int; n_inv int; n_tilbud int := 0; n_forladt int; n_konti int := 0; b jsonb;
begin
  delete from public.links where udloeber < now() or brugt is not null;
  get diagnostics n_links = row_count;
  delete from adgang.invitationer_mail where udloeber < now();
  delete from public.tip_svar where oprettet < now() - interval '90 days';
  get diagnostics n_inv = row_count;
  for x in select opskrift_id from public.overdragelser where udloeber < now() loop
    delete from public.overdragelser where opskrift_id = x.opskrift_id;
    n_tilbud := n_tilbud + 1;
  end loop;
  update public.tips set opskrift_id = null where opskrift_id in (select o.id from public.opskrifter o where o.ejer is null
    and not exists (select 1 from public.overdragelser y where y.opskrift_id = o.id));
  delete from public.opskrifter o where o.ejer is null and not exists (select 1 from public.overdragelser y where y.opskrift_id = o.id);
  get diagnostics n_forladt = row_count;
  b := adgang.boern_daglig();
  for x in select k.id from public.konti k where (k.advaret < now() - interval '30 days' and k.sidst_set < k.advaret
      and not exists (select 1 from public.roller r where r.profil_id = k.id and r.rolle = 'udvikler')) or k.status = 'slettes' loop
    perform adgang.slet_data(x.id);
    delete from auth.users where id = x.id;
    n_konti := n_konti + 1;
  end loop;
  perform net.http_post(url := 'https://sufyfmpsiiaajmbxpbkp.supabase.co/functions/v1/rydning',
    body := '{"fra":"job"}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb);
  return jsonb_build_object('links', n_links, 'invitationer', n_inv, 'tilbud', n_tilbud, 'opskrifter', n_forladt, 'konti', n_konti, 'boern', b);
end $$;

-- Mailen 7 dage før sletning af en børnekonto på pause (A1): til barnet og forældrene. Sendes af Edge-funktionen rydning.
create or replace function public.rydning_hent() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from adgang.slet_filer f where exists (select 1 from public.opskrift_billeder b where f.navn in (b.sti || '.jpg', b.sti || '-s.jpg'));
  return jsonb_build_object(
    'filer', (select coalesce(jsonb_agg(navn), '[]'::jsonb) from (select navn from adgang.slet_filer order by oprettet limit 1000) x),
    'mails', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'mail', u.email, 'navn', p.navn,
        'dato', to_char((now() + interval '30 days') at time zone 'Europe/Copenhagen', 'DD.MM.YYYY'))), '[]'::jsonb)
      from public.konti k join public.profiler p on p.id = k.id join auth.users u on u.id = k.id
      where k.advaret is null and k.sidst_set < now() - interval '24 months' and k.status <> 'slettes' and u.email is not null
        and not exists (select 1 from public.roller r where r.profil_id = k.id and r.rolle = 'udvikler')),
    'pause_mails', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'barn', p.navn,
        'dato', to_char((k.pause_fra + interval '30 days') at time zone 'Europe/Copenhagen', 'DD.MM.YYYY'),
        'til', (select coalesce(jsonb_agg(jsonb_build_object('mail', uf.email, 'navn', pf.navn)), '[]'::jsonb)
            from public.foraeldre f join auth.users uf on uf.id = f.voksen_id join public.profiler pf on pf.id = f.voksen_id
            where f.barn_id = k.id and uf.email is not null),
        'barn_mail', u.email)), '[]'::jsonb)
      from public.konti k join public.profiler p on p.id = k.id join auth.users u on u.id = k.id
      where k.status = 'pause' and k.voksen_fra is not null and k.pause_advaret is null and k.pause_fra < now() - interval '23 days'));
end $$;

drop function if exists public.rydning_faerdig(text[], uuid[]);
create function public.rydning_faerdig(filer text[], advarede uuid[], pause_advarede uuid[] default null) returns void
language sql security definer set search_path = '' as $$
  delete from adgang.slet_filer where navn = any (coalesce(filer, '{}'));
  update public.konti set advaret = now() where id = any (coalesce(advarede, '{}')) and advaret is null;
  update public.konti set pause_advaret = now() where id = any (coalesce(pause_advarede, '{}')) and status = 'pause' and pause_advaret is null;
$$;

-- Rettigheder
revoke all on function public.barn_godkend(text, boolean, int, int, text, uuid) from public, anon;
grant execute on function public.barn_godkend(text, boolean, int, int, text, uuid) to authenticated, service_role;
revoke all on function public.barn_husstand_afvis(uuid, uuid) from public, anon;
grant execute on function public.barn_husstand_afvis(uuid, uuid) to authenticated, service_role;
revoke all on function public.mine_boern() from public, anon;
grant execute on function public.mine_boern() to authenticated, service_role;
revoke all on function public.femten_accepter(text) from public, anon;
grant execute on function public.femten_accepter(text) to authenticated, service_role;
revoke all on function adgang.boern_daglig() from public, anon, authenticated;
revoke all on function public.rydning_faerdig(text[], uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.rydning_faerdig(text[], uuid[], uuid[]) to service_role;
