-- Profiler og husstande, fase 3 (del 2): låste funktioner (alt eller intet), overgangen (køres i fase 5) og låsen (køres i fase 7).
-- Alle offentlige funktioner kører som ejeren og tjekker selv, hvem der kalder. Kun authenticated kan kalde dem.

-- ---------- Interne hjælpere ----------
create function adgang.ny_token() returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;
create function adgang.hash(t text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(t, 'UTF8')), 'hex')
$$;
create function adgang.kraev_mig() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare m uuid := adgang.mig();
begin
  if m is null then raise exception 'Du skal være logget ind med en aktiv konto.' using errcode = '42501'; end if;
  return m;
end $$;
create function adgang.link(token text) returns public.links language plpgsql stable security definer set search_path = '' as $$
declare l public.links;
begin
  select * into l from public.links where token_hash = adgang.hash(token) and udloeber > now() and brugt is null;
  if not found then raise exception 'Linket er udløbet eller allerede brugt.' using errcode = 'P0002'; end if;
  return l;
end $$;

-- Forlad en husstand (punkt 30-32, valg 26, A4, A5). Bruges af husstand_forlad og medlem_fjern.
create function adgang.forlad(p uuid, h uuid, maal uuid, slet boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare voksne int; boern int; ny uuid := maal; n text;
begin
  if not exists (select 1 from public.medlemmer where husstand_id = h and profil_id = p) then
    raise exception 'Personen er ikke med i husstanden.';
  end if;
  select count(*) filter (where adgang.er_voksen(m.profil_id)), count(*) filter (where not adgang.er_voksen(m.profil_id))
    into voksne, boern from public.medlemmer m where m.husstand_id = h and m.profil_id <> p;
  if adgang.er_voksen(p) and voksne = 0 and boern > 0 and slet is null then
    raise exception 'Vælg, om husstanden skal slettes eller beholdes til børnene.' using errcode = 'P0001', hint = 'vaelg';
  end if;
  if ny is null then
    select x.navn into n from public.husstande x where x.id = h;
    insert into public.husstande (navn) values (left(n || ' (kopi)', 40)) returning id into ny;
    insert into public.medlemmer (husstand_id, profil_id, godkendt) values (ny, p, true);
  elsif ny = h or not exists (select 1 from public.medlemmer where husstand_id = ny and profil_id = p and godkendt) then
    raise exception 'Vælg en af dine andre husstande.';
  end if;
  -- Kopien (husstanden beholder sit eget)
  insert into public.hjemme (ingrediens_id, maengde, enhed, husstand_id)
    select ingrediens_id, maengde, enhed, ny from public.hjemme where husstand_id = h on conflict do nothing;
  insert into public.indkob (tekst, krydset, husstand_id) select tekst, krydset, ny from public.indkob where husstand_id = h;
  insert into public.madplan (id, data, husstand_id)
    select 'h:' || ny, data, ny from public.madplan where husstand_id = h on conflict do nothing;
  insert into public.favoritter (opskrift_id, husstand_id)
    select opskrift_id, ny from public.favoritter where husstand_id = h on conflict do nothing;
  insert into public.stjerner (opskrift_id, husstand_id, profil_id, antal)
    select opskrift_id, ny, p, antal from public.stjerner where husstand_id = h and profil_id = p on conflict do nothing;
  update public.stjerner set profil_id = null where husstand_id = h and profil_id = p;  -- «En tidligere i husstanden»
  -- Ens opskrifter følger med (tips følger ejeren af sig selv)
  update public.opskrifter set husstand_id = ny where husstand_id = h and ejer = p;
  delete from public.medlemmer where husstand_id = h and profil_id = p;
  if not exists (select 1 from public.medlemmer where husstand_id = h) or (coalesce(slet, false) and voksne = 0) then
    delete from public.husstande where id = h;
  end if;
  return ny;
end $$;

revoke all on function adgang.ny_token(), adgang.hash(text), adgang.kraev_mig(), adgang.link(text),
  adgang.forlad(uuid, uuid, uuid, boolean) from public, anon, authenticated;

-- ---------- Konto og profil ----------
create function public.profil_opret(navn text, ikon text, under_15 boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Du skal være logget ind.' using errcode = '42501'; end if;
  if under_15 is null then raise exception 'Svar på, om du er under 15 år.'; end if;
  if exists (select 1 from public.profiler where id = u) then raise exception 'Du har allerede en profil.'; end if;
  if under_15 and not exists (select 1 from adgang.flag where flag.navn = 'boern') then
    raise exception 'Børnekonti kommer snart.' using errcode = 'P0001', hint = 'boern';
  end if;
  insert into public.profiler (id, navn, ikon) values (u, btrim(profil_opret.navn), profil_opret.ikon);
  insert into public.konti (id, voksen_fra, status)
    values (u, case when under_15 then 'infinity'::date end, case when under_15 then 'laast' else 'aktiv' end);
  if under_15 then insert into public.barn_tilladelser (barn_id) values (u); end if;
  return jsonb_build_object('id', u, 'status', case when under_15 then 'laast' else 'aktiv' end);
end $$;

-- Sletter alt med personens id (punkt 4, valg 28, A3, A6). Edge-funktionen sletter bagefter filerne og brugeren.
-- barn: en forælder sletter barnets konto (punkt 21).
create function public.konto_slet(barn uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p uuid := coalesce(barn, auth.uid()); filer text[]; h uuid;
begin
  if p is null then raise exception 'Du skal være logget ind.' using errcode = '42501'; end if;
  if barn is not null and not adgang.er_foraelder(barn) then
    raise exception 'Kun barnets forælder kan slette barnets konto.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.konti where id = p) then raise exception 'Kontoen findes ikke.'; end if;
  select coalesce(array_agg(f), '{}') into filer from public.opskrift_billeder b
    join public.opskrifter o on o.id = b.opskrift_id,
    lateral unnest(array[b.sti || '.jpg', b.sti || '-s.jpg']) f
    where o.ejer = p and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p);
  update public.tips set opskrift_id = null where ejer is null
    and opskrift_id in (select id from public.opskrifter where ejer = p);  -- appens tips bliver stående (punkt 67)
  delete from public.opskrifter o where o.ejer = p
    and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p);
  update public.opskrifter set ejer = null, husstand_id = null, deles_med_venner = false, maa_kopieres = false
    where ejer = p;  -- tilbud venter højst 14 dage (A3)
  delete from public.opskrift_modtagere where opskrift_id in (select opskrift_id from public.overdragelser where fra = p);
  delete from public.tips where ejer = p;
  delete from public.favoritter where profil_id = p;
  update public.stjerner set profil_id = null where profil_id = p;  -- svaret bliver uden navn (A6)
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
  return jsonb_build_object('id', p, 'filer', to_jsonb(filer));
end $$;

-- ---------- Husstande ----------
create function public.husstand_opret(navn text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); h uuid;
begin
  insert into public.husstande (navn) values (btrim(husstand_opret.navn)) returning id into h;
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (h, m, adgang.er_voksen(m));  -- et barn venter på en forælder (svar 3)
  return h;
end $$;

create function public.husstand_forlad(husstand uuid, maal uuid default null, slet_husstand boolean default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if exists (select 1 from public.medlemmer where husstand_id = husstand and profil_id = m and not godkendt) then
    delete from public.medlemmer where husstand_id = husstand and profil_id = m;
    return null;
  end if;
  return adgang.forlad(m, husstand, maal, slet_husstand);
end $$;

create function public.medlem_fjern(husstand uuid, profil uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if profil = m then raise exception 'Brug «Forlad husstanden».'; end if;
  if not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i husstanden.' using errcode = '42501'; end if;
  if not adgang.er_voksen(m) and exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.godkendt and adgang.er_voksen(x.profil_id)) then
    raise exception 'Kun de voksne i husstanden kan fjerne medlemmer.' using errcode = '42501';
  end if;
  if exists (select 1 from public.medlemmer where husstand_id = husstand and profil_id = profil and not godkendt) then
    delete from public.medlemmer where husstand_id = husstand and profil_id = profil;
    return null;
  end if;
  return adgang.forlad(profil, husstand, null, false);
end $$;

-- ---------- Links: invitation til husstand, venne-link, engangslink til en opskrift, samtykke (valg 16, 19) ----------
create function public.link_opret(art text, husstand uuid default null, opskrift uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare m uuid; t text := adgang.ny_token();
begin
  if art = 'samtykke' then
    m := auth.uid();
    if not exists (select 1 from public.konti k where k.id = m and k.status in ('laast', 'pause') and not adgang.er_voksen(m)) then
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

-- Hvad linket gælder, før man siger ja (fx barnets navn og ikon for den voksne).
create function public.link_vis(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); l public.links := adgang.link(token);
begin
  return jsonb_build_object('slags', l.slags, 'udloeber', l.udloeber,
    'fra', (select jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon) from public.profiler p where p.id = l.fra),
    'husstand', (select h.navn from public.husstande h where h.id = l.husstand_id),
    'opskrift', (select o.titel from public.opskrifter o where o.id = l.opskrift_id));
end $$;

create function public.link_brug(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); l public.links := adgang.link(token); svar jsonb;
begin
  if l.fra = m then raise exception 'Det er dit eget link.'; end if;
  if l.slags = 'husstand' then
    insert into public.medlemmer (husstand_id, profil_id, godkendt) values (l.husstand_id, m, adgang.er_voksen(m)) on conflict do nothing;
    svar := jsonb_build_object('husstand', l.husstand_id, 'venter', not adgang.er_voksen(m));
  elsif l.slags = 'ven' then
    if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
    insert into public.venskaber (fra, til) values (m, l.fra) on conflict do nothing;  -- en anmodning, som ejeren af linket accepterer
    svar := jsonb_build_object('ven', l.fra, 'venter', true);
  elsif l.slags = 'opskrift' then
    if not adgang.maa(m, 'modtage_ude') then raise exception 'Et barn skal have lov af en voksen for at modtage opskrifter.' using errcode = '42501'; end if;
    insert into public.opskrift_modtagere (opskrift_id, profil_id) values (l.opskrift_id, m) on conflict do nothing;
    svar := jsonb_build_object('opskrift', l.opskrift_id);
  else
    raise exception 'Brug godkendelsen af barnets konto.';
  end if;
  if l.engangs then update public.links set brugt = now() where id = l.id; end if;
  return svar;
end $$;

-- ---------- Børn (valg 16-18) ----------
create function public.barn_godkend(token text, foraeldremyndighed boolean, maaned int, aar int, tekstversion text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); l public.links := adgang.link(token); vf date;
begin
  if not adgang.er_voksen(m) then raise exception 'Kun en voksen kan godkende et barns konto.' using errcode = '42501'; end if;
  if l.slags <> 'samtykke' or l.fra = m then raise exception 'Linket er ikke et samtykkelink.'; end if;
  if foraeldremyndighed is not true then raise exception 'Bekræft, at du har forældremyndigheden.'; end if;
  if maaned is null or maaned not between 1 and 12 or aar is null or aar > extract(year from current_date) then
    raise exception 'Skriv barnets fødselsmåned og -år.';
  end if;
  vf := (make_date(aar + 15, maaned, 1) + interval '1 month')::date;  -- den sikre side: hele 15-årsmåneden med
  if vf <= current_date then raise exception 'Barnet er 15 år eller ældre og kan selv sige ja.'; end if;
  if coalesce(btrim(tekstversion), '') = '' then raise exception 'Tekstversionen mangler.'; end if;
  insert into public.foraeldre (barn_id, voksen_id, godkendt_af) values (l.fra, m, m) on conflict do nothing;
  insert into public.samtykker (barn_id, voksen_id, tekst_version) values (l.fra, m, tekstversion);
  update public.konti set status = 'aktiv', voksen_fra = vf, pause_fra = null where id = l.fra;  -- kun datoen gemmes
  update public.links set brugt = now() where id = l.id;
  return l.fra;
end $$;

create function public.foraelder_tilfoej(barn uuid, voksen uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan godkende en ny forælder.' using errcode = '42501'; end if;
  if not adgang.er_voksen(voksen) or not exists (select 1 from public.medlemmer a join public.medlemmer b on b.husstand_id = a.husstand_id
      where a.profil_id = barn and b.profil_id = voksen and a.godkendt and b.godkendt) then
    raise exception 'Den voksne skal være med i en af barnets husstande.';
  end if;
  insert into public.foraeldre (barn_id, voksen_id, godkendt_af) values (barn, voksen, m) on conflict do nothing;
end $$;

create function public.samtykke_traek(barn uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_mig();
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan trække samtykket tilbage.' using errcode = '42501'; end if;
  update public.konti set status = 'pause', pause_fra = now() where id = barn;
  update public.samtykker set trukket_tilbage = now() where barn_id = barn and trukket_tilbage is null;
end $$;

create function public.samtykke_igen(barn uuid, tekstversion text) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan give samtykket igen.' using errcode = '42501'; end if;
  if coalesce(btrim(tekstversion), '') = '' then raise exception 'Tekstversionen mangler.'; end if;
  update public.konti set status = 'aktiv', pause_fra = null where id = barn and status = 'pause';
  if not found then raise exception 'Kontoen er ikke på pause.'; end if;
  insert into public.samtykker (barn_id, voksen_id, tekst_version) values (barn, m, tekstversion);
end $$;

create function public.barn_tilladelse(barn uuid, hvad text, til boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.styrer_barn(barn) then
    raise exception 'Kun en forælder eller en voksen i barnets husstand kan give lov.' using errcode = '42501';
  end if;
  if hvad not in ('dele_ude', 'venner', 'modtage_ude', 'findes') or til is null then raise exception 'Ukendt tilladelse.'; end if;
  update public.barn_tilladelser set
    dele_ude = case when hvad = 'dele_ude' then til else dele_ude end,
    venner = case when hvad = 'venner' then til else venner end,
    modtage_ude = case when hvad = 'modtage_ude' then til else modtage_ude end,
    findes = case when hvad = 'findes' then til else findes end,
    aendret_af = m, aendret = now()
    where barn_id = barn;
  if hvad = 'findes' and not til then update public.konti set kan_findes = false where id = barn; end if;
end $$;

create function public.barn_husstand_godkend(barn uuid, husstand uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_mig();
  if not adgang.er_foraelder(barn) then raise exception 'Kun en forælder kan sige ja.' using errcode = '42501'; end if;
  update public.medlemmer set godkendt = true where husstand_id = husstand and profil_id = barn and not godkendt;
  if not found then raise exception 'Barnet venter ikke på den husstand.'; end if;
end $$;

-- ---------- Venner (valg 19) ----------
create function public.profil_soeg(tekst text) returns table (id uuid, navn text, ikon text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m uuid := adgang.kraev_mig(); t text := btrim(coalesce(tekst, ''));
begin
  if char_length(t) < 2 then raise exception 'Skriv mindst to bogstaver.'; end if;
  if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
  t := replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_');
  return query select p.id, p.navn, p.ikon from public.profiler p join public.konti k on k.id = p.id
    where k.kan_findes and k.status = 'aktiv' and adgang.maa(p.id, 'findes') and p.id <> m and p.navn ilike '%' || t || '%'
    order by p.navn limit 20;
end $$;

create function public.ven_anmod(profil uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
  if not exists (select 1 from public.konti k where k.id = profil and k.kan_findes and k.status = 'aktiv'
      and adgang.maa(profil, 'findes') and adgang.maa(profil, 'venner')) then
    raise exception 'Personen kan ikke findes.';
  end if;
  update public.venskaber set accepteret = now() where fra = profil and til = m and accepteret is null;
  if found then return 'venner'; end if;
  insert into public.venskaber (fra, til) values (m, profil) on conflict do nothing;
  return 'anmodet';
end $$;

create function public.ven_svar(profil uuid, ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if ja and not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
  if ja then
    update public.venskaber set accepteret = now() where fra = profil and til = m and accepteret is null;
  else
    delete from public.venskaber where fra = profil and til = m and accepteret is null;
  end if;
  if not found then raise exception 'Der er ingen anmodning fra den person.'; end if;
end $$;

-- ---------- Opskrifter: overdragelse, kopi og delt med mig (valg 22, 27) ----------
create function public.opskrift_overdrag(opskrift uuid, til uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); r public.opskrifter;
begin
  select * into r from public.opskrifter where id = opskrift and ejer = m;
  if not found then raise exception 'Kun ejeren kan overdrage opskriften.' using errcode = '42501'; end if;
  if til = m or not exists (select 1 from public.konti k where k.id = til and k.status = 'aktiv') or not adgang.kan_se_profil(til) then
    raise exception 'Vælg en anden person.';
  end if;
  if adgang.deler_husstand(til) then
    update public.opskrifter set ejer = til, deles_med_venner = false, maa_kopieres = false,
      husstand_id = case when exists (select 1 from public.medlemmer x where x.husstand_id = r.husstand_id and x.profil_id = til and x.godkendt)
        then r.husstand_id end
      where id = opskrift;
    delete from public.opskrift_modtagere where opskrift_id = opskrift;
    delete from public.overdragelser where opskrift_id = opskrift;
    return 'overdraget';
  end if;
  if not adgang.maa(m, 'dele_ude') or not adgang.maa(til, 'modtage_ude') then
    raise exception 'Et barn skal have lov af en voksen.' using errcode = '42501';
  end if;
  insert into public.overdragelser (opskrift_id, fra, til) values (opskrift, m, til)
    on conflict (opskrift_id) do update set fra = excluded.fra, til = excluded.til, oprettet = now(), udloeber = now() + interval '14 days';
  return 'tilbudt';
end $$;

create function public.overdragelse_svar(opskrift uuid, ja boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); x public.overdragelser; filer text[];
begin
  select * into x from public.overdragelser where opskrift_id = opskrift and til = m and udloeber > now();
  if not found then raise exception 'Tilbuddet findes ikke længere.'; end if;
  delete from public.overdragelser where opskrift_id = opskrift;
  if ja then
    update public.opskrifter set ejer = m, husstand_id = null, deles_med_venner = false, maa_kopieres = false where id = opskrift;
    delete from public.opskrift_modtagere where opskrift_id = opskrift;
    return jsonb_build_object('svar', 'ja');
  end if;
  if x.fra is null then  -- ejeren har slettet sin konto: opskriften slettes (A3)
    select coalesce(array_agg(f), '{}') into filer from public.opskrift_billeder b, lateral unnest(array[b.sti || '.jpg', b.sti || '-s.jpg']) f
      where b.opskrift_id = opskrift;
    update public.tips set opskrift_id = null where ejer is null and opskrift_id = opskrift;
    delete from public.opskrifter where id = opskrift;
  end if;
  return jsonb_build_object('svar', 'nej', 'filer', to_jsonb(coalesce(filer, '{}')));
end $$;

create function public.opskrift_kopier(opskrift uuid, husstand uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); r public.opskrifter; a text := adgang.adgang_til(opskrift); ny uuid; fuld boolean;
begin
  select * into r from public.opskrifter where id = opskrift;
  if a is null then raise exception 'Du kan ikke se opskriften.' using errcode = '42501'; end if;
  if r.ejer is distinct from m and not adgang.er_medlem(r.husstand_id) and not r.maa_kopieres then
    raise exception 'Ejeren har ikke tilladt kopiering.' using errcode = '42501';
  end if;
  if husstand is not null and not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i den husstand.' using errcode = '42501'; end if;
  fuld := r.ophav is not null and r.ophav <> 'importeret';  -- importerede kopieres uden kildens tekst (valg 22)
  insert into public.opskrifter (titel, beskrivelse, kategori, portioner, tid_minutter, ingredienser, fremgangsmaade, svaerhed, koekken,
      kilde, ejer, husstand_id, ophav, noter, kilde_url)
    values (r.titel, case when fuld then r.beskrivelse end, r.kategori, r.portioner, r.tid_minutter, r.ingredienser,
      case when fuld then r.fremgangsmaade end, r.svaerhed, r.koekken,
      r.kilde, m, husstand, coalesce(r.ophav, case when r.kilde = 'importeret' then 'importeret' end), r.noter, r.kilde_url)
    returning id into ny;
  return ny;
end $$;

-- Opskrifter, andre har delt med mig. Importerede kun med titel, ingredienser, ejerens noter og kildelinket.
create function public.delt_med_mig() returns table (id uuid, titel text, ingredienser jsonb, noter text, kilde_url text, ejer uuid, ophav text, begraenset boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m uuid := adgang.kraev_mig();
begin
  return query select o.id, o.titel, o.ingredienser, o.noter, o.kilde_url, o.ejer, o.ophav, adgang.adgang_til(o.id) = 'begraenset'
    from public.opskrifter o
    where o.ejer is distinct from m and not adgang.er_medlem(o.husstand_id) and not adgang.er_foraelder(o.ejer)
      and adgang.adgang_til(o.id) is not null;
end $$;

-- ---------- Tips (valg 36) ----------
create function public.tip_foreslaa(tip uuid, ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); t public.tips;
begin
  select * into t from public.tips where id = tip and ejer = m;
  if not found then raise exception 'Kun den, der skrev tippet, kan foreslå det.' using errcode = '42501'; end if;
  if ja then
    if not adgang.maa(m, 'dele_ude') then raise exception 'Et barn skal have lov af en voksen for at foreslå tips.' using errcode = '42501'; end if;
    update public.tips set status = 'foreslaaet' where id = tip;
  else
    update public.tips set status = 'personlig' where id = tip and status = 'foreslaaet';
    if not found then raise exception 'Tippet er ikke foreslået.'; end if;
  end if;
end $$;

-- Godkendt: tippet bliver appens, uden navn (punkt 67). Rasmus kan også gøre sine egne tips til appens.
create function public.tip_godkend(tip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan godkende tips.' using errcode = '42501'; end if;
  update public.tips set ejer = null, status = null where id = tip and (status = 'foreslaaet' or ejer = adgang.mig());
  if not found then raise exception 'Tippet er ikke foreslået.'; end if;
end $$;

create function public.tip_afvis(tip uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan afvise tips.' using errcode = '42501'; end if;
  update public.tips set status = 'afvist' where id = tip and status = 'foreslaaet';
  if not found then raise exception 'Tippet er ikke foreslået.'; end if;
end $$;

-- ---------- Rettigheder på de offentlige funktioner ----------
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('profil_opret','konto_slet','husstand_opret','husstand_forlad','medlem_fjern',
      'link_opret','link_vis','link_brug','barn_godkend','foraelder_tilfoej','samtykke_traek','samtykke_igen','barn_tilladelse',
      'barn_husstand_godkend','profil_soeg','ven_anmod','ven_svar','opskrift_overdrag','overdragelse_svar','opskrift_kopier',
      'delt_med_mig','tip_foreslaa','tip_godkend','tip_afvis') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- Kataloget (valg 24, fund 6) ----------
-- ingrediens_opret kører nu som ejeren. Uden login og før låsen virker den som før.
-- Med login: kun Rasmus opretter faste ingredienser. Andre opretter foreløbige, som kun deres husstande ser.
create or replace function public.ingrediens_opret(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $function$
declare x jsonb; n text; findes jsonb := '[]'; nye jsonb := '[]'; ny ingredienser; set_ text[] := '{}';
  m uuid := adgang.mig(); laast boolean := adgang.laast() and coalesce(auth.role(), '') in ('anon', 'authenticated');
  fast boolean; hus uuid[];
begin
  if laast and m is null then raise exception 'Du skal være logget ind.' using errcode = '42501'; end if;
  fast := not laast or adgang.er_rasmus();
  hus := array(select husstand_id from medlemmer where profil_id = m and godkendt);
  for x in select * from jsonb_array_elements(coalesce(p->'nye', '[]'::jsonb)) loop
    n := lower(regexp_replace(btrim(coalesce(x->>'navn', '')), '\s+', ' ', 'g'));
    if n = '' or n ~ '[(),;]' then raise exception 'Navnet «%» kan ikke bruges. Et navn må ikke være tomt eller have komma eller parentes.', x->>'navn'; end if;
    if n = any(set_) then continue; end if;
    set_ := set_ || n;
    perform pg_advisory_xact_lock(hashtext('ingtekst:' || n));
    if exists (select 1 from ingredienser i where i.navn_norm = n) then
      -- En foreløbig ingrediens fra en anden husstand: knyt den til mine husstande, så navnet ikke afslører mere, end jeg selv skrev
      insert into ingrediens_husstande (ingrediens_id, husstand_id)
        select i.id, h from ingredienser i, unnest(hus) h where i.navn_norm = n and i.foreloebig on conflict do nothing;
      findes := findes || (select jsonb_build_object('navn', n, 'via', 'navn', 'ingrediens', to_jsonb(i)) from ingredienser i where i.navn_norm = n);
    elsif exists (select 1 from ingrediens_regler r where r.tekst = n) then
      findes := findes || (select jsonb_build_object('navn', n, 'via', 'regel', 'regel', to_jsonb(r)) from ingrediens_regler r where r.tekst = n);
    end if;
  end loop;
  if jsonb_array_length(findes) > 0 then return jsonb_build_object('ok', false, 'findes', findes); end if;
  for x in select * from jsonb_array_elements(coalesce(p->'nye', '[]'::jsonb)) loop
    n := lower(regexp_replace(btrim(x->>'navn'), '\s+', ' ', 'g'));
    if exists (select 1 from jsonb_array_elements(nye) y where y->>'navn_norm' = n) then continue; end if;
    insert into ingredienser (id, navn, navn_norm, kategori_id, faelles_id, foreloebig)
      values (coalesce((x->>'id')::uuid, gen_random_uuid()), n, n, (x->>'kategori_id')::uuid, (x->>'faelles_id')::uuid,
        case when fast then coalesce((x->>'foreloebig')::boolean, false) else true end) returning * into ny;
    insert into ingrediens_husstande (ingrediens_id, husstand_id) select ny.id, h from unnest(hus) h on conflict do nothing;
    nye := nye || to_jsonb(ny);
  end loop;
  return jsonb_build_object('ok', true, 'ingredienser', nye);
end $function$;

-- Værkstedets funktioner: vagt øverst (kun Rasmus, når databasen er låst), og «Derhjemme» pr. husstand.
do $$
declare f text; d text; ny text;
begin
  foreach f in array array['ingrediens_ret(jsonb)', 'ingrediens_regel_gem(jsonb)', 'ingrediens_regel_slet(uuid,integer)', 'ingrediens_gendan(uuid)'] loop
    d := pg_get_functiondef(('public.' || f)::regprocedure);
    ny := regexp_replace(d, E'\nbegin\n', E'\nbegin\n  perform adgang.kraev_rasmus();\n');
    if f = 'ingrediens_ret(jsonb)' then
      ny := replace(ny, E'    if exists (select 1 from hjemme where ingrediens_id = r.til) then delete from hjemme where ingrediens_id = r.fra;\n    else update hjemme set ingrediens_id = r.til where ingrediens_id = r.fra; end if;',
        E'    delete from hjemme a where a.ingrediens_id = r.fra and exists (select 1 from hjemme b where b.ingrediens_id = r.til and b.husstand_id is not distinct from a.husstand_id);\n    update hjemme set ingrediens_id = r.til where ingrediens_id = r.fra;');
      if ny not like '%b.husstand_id is not distinct from a.husstand_id%' then raise exception 'ingrediens_ret: teksten blev ikke fundet'; end if;
    elsif f = 'ingrediens_gendan(uuid)' then
      ny := replace(ny, 'insert into hjemme (id, ingrediens_id, maengde, enhed, oprettet)', 'insert into hjemme (id, ingrediens_id, maengde, enhed, oprettet, husstand_id)');
      ny := replace(ny, 'select x.id, x.ingrediens_id, x.maengde, x.enhed, x.oprettet', 'select x.id, x.ingrediens_id, x.maengde, x.enhed, x.oprettet, x.husstand_id');
      ny := replace(ny, 'as x(id uuid, ingrediens_id uuid, maengde numeric, enhed text, oprettet timestamptz)', 'as x(id uuid, ingrediens_id uuid, maengde numeric, enhed text, oprettet timestamptz, husstand_id uuid)');
      if ny not like '%x.husstand_id%' then raise exception 'ingrediens_gendan: teksten blev ikke fundet'; end if;
    end if;
    if ny not like '%perform adgang.kraev_rasmus();%' then raise exception '%: vagten blev ikke sat ind', f; end if;
    execute ny;
  end loop;
end $$;

-- ---------- Overgangen (valg 7). Køres i fase 5, når Rasmus' konto findes. Kun fra SQL. ----------
create function adgang.overgang(rasmus uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h uuid; svar jsonb;
begin
  if not exists (select 1 from public.konti where id = rasmus and status = 'aktiv') then raise exception 'Rasmus'' konto findes ikke.'; end if;
  if exists (select 1 from public.opskrifter where ejer is not null) then raise exception 'Overgangen er allerede kørt.'; end if;
  insert into public.roller (profil_id, rolle) values (rasmus, 'udvikler') on conflict do nothing;
  insert into public.husstande (navn) values ('Hjemme') returning id into h;
  insert into public.medlemmer (husstand_id, profil_id) values (h, rasmus);
  update public.opskrift_billeder b set fra_kilde = true from public.opskrifter o where o.id = b.opskrift_id and o.kilde = 'importeret';
  update public.opskrifter set ejer = rasmus, husstand_id = h,
    ophav = case when kilde = 'importeret' then 'importeret' else rasmus::text end where ophav is null;
  update public.madplan set husstand_id = h where id = 'faelles';
  update public.hjemme set husstand_id = h where husstand_id is null;
  update public.indkob set husstand_id = h where husstand_id is null;
  update public.favoritter set husstand_id = h where profil_id is null and husstand_id is null;
  update public.stjerner set husstand_id = h where husstand_id is null;
  insert into public.vaerksted (noegle, data) select id, data from public.madplan where id in ('standardfarver', 'kopi-objekter-4d2')
    on conflict (noegle) do update set data = excluded.data;
  insert into public.ingrediens_husstande (ingrediens_id, husstand_id) select id, h from public.ingredienser where foreloebig on conflict do nothing;
  -- De 46 tips har ingen ejer og er derfor allerede appens tips.
  select jsonb_build_object('husstand', h,
    'opskrifter', (select count(*) from public.opskrifter where ejer = rasmus),
    'importeret', (select count(*) from public.opskrifter where ophav = 'importeret'),
    'egne', (select count(*) from public.opskrifter where ophav = rasmus::text),
    'billeder_fra_kilde', (select count(*) from public.opskrift_billeder where fra_kilde),
    'favoritter', (select count(*) from public.favoritter where husstand_id = h),
    'hjemme', (select count(*) from public.hjemme where husstand_id = h),
    'appens_tips', (select count(*) from public.tips where ejer is null)) into svar;
  return svar;
end $$;

-- ---------- Låsen (fase 7). Bruges også af testmatrixen i en transaktion, der rulles tilbage. Kun fra SQL. ----------
create function adgang.laas() returns void
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  insert into adgang.flag (navn) values ('laast') on conflict do nothing;
  foreach t in array array['opskrifter','tips','metoder','favoritter','stjerner','indkob'] loop
    execute format('drop policy if exists alle_kan_alt on public.%I', t);
  end loop;
  foreach t in array array['ingrediens_tvivl','tilpasning','ingrediens_kategorier','hjemme','madplan','opskrift_billeder',
      'ingrediens_backup','ingredienser','ingrediens_gennemgang','objekter'] loop
    execute format('drop policy if exists aaben on public.%I', t);
  end loop;
  drop policy if exists laes on public.ingrediens_regler;
  drop policy if exists billeder_laes on storage.objects;
  drop policy if exists billeder_gem on storage.objects;
  drop policy if exists billeder_ret on storage.objects;
  drop policy if exists billeder_slet on storage.objects;
  update storage.buckets set public = false where id = 'opskrift-billeder';
  foreach t in array array['opskrifter','tips','metoder','favoritter','stjerner','indkob','tilpasning','ingrediens_kategorier',
      'ingredienser','hjemme','madplan','objekter','opskrift_billeder','ingrediens_backup','ingrediens_regler',
      'ingrediens_gennemgang','ingrediens_tvivl'] loop
    execute format('revoke insert, update, delete, truncate on public.%I from anon', t);
  end loop;
  execute (select string_agg(format('revoke execute on function %1$s from public, anon; grant execute on function %1$s to authenticated', p.oid::regprocedure), '; ')
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ingrediens\_%');
end $$;

revoke all on function adgang.overgang(uuid), adgang.laas() from public, anon, authenticated;

-- ---------- Advisors: fast search_path på de gamle funktioner (migration profiler_4_search_path) ----------
alter function public.ingrediens_kopi(text) set search_path = public;
alter function public.ingrediens_tjek() set search_path = public;
alter function public.ingrediens_gruppe_ryd() set search_path = public;
alter function public.ingrediens_samme_fjern(jsonb) set search_path = public;
alter function public.ingrediens_import(jsonb) set search_path = public;
alter function public.ingrediens_samme(jsonb) set search_path = public;
