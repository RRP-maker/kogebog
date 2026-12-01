-- Profiler og husstande, fase 10: venner og deling uden for husstanden, forslag til appens tips.
-- Bygger på 1-skema.sql og 2-funktioner.sql (tabellerne venskaber, links, opskrift_modtagere og tips.status findes).
-- Migration: profiler_fase10_deling.

-- ---------- Svar på forslag til appens tips (valg 36) ----------
-- Ejeren ser svaret under Beskeder. Et godkendt tip har ingen ejer mere, så svaret gemmes for sig. Slettes efter 90 dage.
create table public.tip_svar (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiler (id) on delete cascade,
  titel text not null,
  godkendt boolean not null,
  begrundelse text,
  oprettet timestamptz not null default now()
);
create index tip_svar_profil on public.tip_svar (profil_id);
alter table public.tip_svar enable row level security;
revoke all on public.tip_svar from anon, authenticated;
grant select, delete on public.tip_svar to authenticated;
create policy laes on public.tip_svar for select to authenticated using (profil_id = adgang.mig());
create policy slet on public.tip_svar for delete to authenticated using (profil_id = adgang.mig());

-- Godkend (evt. med rettelse). Tippet bliver appens: ingen ejer, intet navn, og linket til en opskrift fjernes (den kan være privat).
drop function public.tip_godkend(uuid);
create function public.tip_godkend(tip uuid, titel text default null, tekst text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tips;
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan godkende tips.' using errcode = '42501'; end if;
  select * into t from public.tips x where x.id = tip and (x.status = 'foreslaaet' or x.ejer = adgang.mig());
  if not found then raise exception 'Tippet er ikke foreslået.'; end if;
  if nullif(btrim(titel), '') is not null and nullif(btrim(tekst), '') is null or nullif(btrim(titel), '') is null and nullif(btrim(tekst), '') is not null then
    raise exception 'Skriv både navn og tip.';
  end if;
  update public.tips x set ejer = null, status = null,
    titel = coalesce(nullif(btrim(tip_godkend.titel), ''), x.titel), tekst = coalesce(nullif(btrim(tip_godkend.tekst), ''), x.tekst),
    opskrift_id = case when t.ejer = adgang.mig() then x.opskrift_id end
  where x.id = tip;
  if t.ejer is distinct from adgang.mig() then
    insert into public.tip_svar (profil_id, titel, godkendt) values (t.ejer, coalesce(nullif(btrim(titel), ''), t.titel), true);
  end if;
end $$;

drop function public.tip_afvis(uuid);
create function public.tip_afvis(tip uuid, begrundelse text) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.tips;
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan afvise tips.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(begrundelse, ''))) < 3 then raise exception 'Skriv en kort begrundelse.'; end if;
  update public.tips x set status = 'afvist' where x.id = tip and x.status = 'foreslaaet' returning * into t;
  if not found then raise exception 'Tippet er ikke foreslået.'; end if;
  insert into public.tip_svar (profil_id, titel, godkendt, begrundelse) values (t.ejer, t.titel, false, btrim(begrundelse));
end $$;

-- ---------- Venner (punkt 33-35, valg 19) ----------
-- Alt om ens venner på én gang, også hvad et barn har lov til (S9: forklar i stedet for at skjule).
create function public.mine_venner() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  return jsonb_build_object(
    'kan_findes', (select k.kan_findes from public.konti k where k.id = m),
    'maa_venner', adgang.maa(m, 'venner'), 'maa_findes', adgang.maa(m, 'findes'),
    'maa_dele', adgang.maa(m, 'dele_ude'), 'maa_modtage', adgang.maa(m, 'modtage_ude'),
    'venner', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon) order by p.navn), '[]'::jsonb)
      from public.venskaber v join public.profiler p on p.id = case when v.fra = m then v.til else v.fra end
      where (v.fra = m or v.til = m) and v.accepteret is not null),
    'til_mig', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon) order by v.oprettet), '[]'::jsonb)
      from public.venskaber v join public.profiler p on p.id = v.fra where v.til = m and v.accepteret is null),
    'fra_mig', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon) order by v.oprettet), '[]'::jsonb)
      from public.venskaber v join public.profiler p on p.id = v.til where v.fra = m and v.accepteret is null));
end $$;

-- Fjern en ven (eller træk en anmodning tilbage). Opskrifter, I har sendt til hinanden, kan I ikke se mere.
create function public.ven_fjern(profil uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  delete from public.venskaber where (fra = m and til = profil) or (fra = profil and til = m);
  if not found then raise exception 'I er ikke venner.'; end if;
  delete from public.opskrift_modtagere x using public.opskrifter o
    where o.id = x.opskrift_id and ((o.ejer = m and x.profil_id = profil) or (o.ejer = profil and x.profil_id = m));
end $$;

-- Venne-linket: har den anden allerede spurgt, bliver I venner med det samme. Ellers en anmodning, den anden siger ja til.
create or replace function public.link_brug(token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); l public.links := adgang.link(token); svar jsonb;
begin
  if l.fra = m then raise exception 'Det er dit eget link.'; end if;
  if l.slags = 'husstand' then
    insert into public.medlemmer (husstand_id, profil_id, godkendt) values (l.husstand_id, m, adgang.er_voksen(m)) on conflict do nothing;
    svar := jsonb_build_object('husstand', l.husstand_id, 'venter', not adgang.er_voksen(m));
  elsif l.slags = 'ven' then
    if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
    update public.venskaber set accepteret = now() where fra = l.fra and til = m and accepteret is null;
    if found or exists (select 1 from public.venskaber v where v.accepteret is not null and ((v.fra = m and v.til = l.fra) or (v.fra = l.fra and v.til = m))) then
      svar := jsonb_build_object('ven', l.fra, 'venter', false);
    else
      insert into public.venskaber (fra, til) values (m, l.fra) on conflict do nothing;
      svar := jsonb_build_object('ven', l.fra, 'venter', true);
    end if;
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

-- ---------- Deling med udvalgte venner (arket «Hvem kan se den?», valg 20) ----------
create function public.opskrift_del(opskrift uuid, profil uuid, ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not exists (select 1 from public.opskrifter o where o.id = opskrift and o.ejer = m) then
    raise exception 'Kun ejeren kan dele opskriften.' using errcode = '42501';
  end if;
  if not ja then delete from public.opskrift_modtagere where opskrift_id = opskrift and profil_id = profil; return; end if;
  if not adgang.maa(m, 'dele_ude') then raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501'; end if;
  if not adgang.er_ven(profil) then raise exception 'I er ikke venner.' using errcode = '42501'; end if;
  if not adgang.maa(profil, 'modtage_ude') then raise exception 'Din ven må ikke modtage opskrifter endnu.' using errcode = '42501'; end if;
  insert into public.opskrift_modtagere (opskrift_id, profil_id) values (opskrift, profil) on conflict do nothing;
end $$;

-- Hvem en opskrift er delt med (kun ejeren): udvalgte venner og personer, der har brugt et engangslink
create function public.opskrift_modtagere_vis(opskrift uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not exists (select 1 from public.opskrifter o where o.id = opskrift and o.ejer = m) then
    raise exception 'Kun ejeren kan se, hvem opskriften er delt med.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon, 'ven', adgang.er_ven(p.id)) order by p.navn), '[]'::jsonb)
    from public.opskrift_modtagere x join public.profiler p on p.id = x.profil_id where x.opskrift_id = opskrift);
end $$;

-- ---------- Kopiér til mine (punkt 47): en importeret kopi får kun det, modtageren må se (valg 22) ----------
create or replace function public.opskrift_kopier(opskrift uuid, husstand uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); r public.opskrifter; a text := adgang.adgang_til(opskrift); ny uuid; fuld boolean;
begin
  select * into r from public.opskrifter where id = opskrift;
  if a is null then raise exception 'Du kan ikke se opskriften.' using errcode = '42501'; end if;
  if r.ejer is distinct from m and not adgang.er_medlem(r.husstand_id) and not r.maa_kopieres then
    raise exception 'Ejeren har ikke tilladt kopiering.' using errcode = '42501';
  end if;
  if husstand is not null and not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i den husstand.' using errcode = '42501'; end if;
  fuld := a = 'hel';
  insert into public.opskrifter (titel, beskrivelse, kategori, portioner, tid_minutter, ingredienser, fremgangsmaade, svaerhed, koekken,
      kilde, ejer, husstand_id, ophav, noter, kilde_url)
    values (r.titel, case when fuld then r.beskrivelse end, case when fuld then r.kategori end, case when fuld then r.portioner end,
      case when fuld then r.tid_minutter end, r.ingredienser, case when fuld then r.fremgangsmaade end,
      case when fuld then r.svaerhed end, case when fuld then r.koekken end,
      r.kilde, m, husstand, coalesce(r.ophav, case when r.kilde = 'importeret' then 'importeret' end), r.noter, r.kilde_url)
    returning id into ny;
  return ny;
end $$;

-- ---------- Eksport, sletning og det daglige job ----------
do $$ declare d text; begin
  d := pg_get_functiondef('public.min_eksport()'::regprocedure);
  d := replace(d, $x$'aktiv_i_maaned', $x$, $x$'svar_paa_tip_forslag', (select coalesce(jsonb_agg(to_jsonb(s) - 'profil_id' order by s.oprettet), '[]'::jsonb) from public.tip_svar s where s.profil_id = m),
    'aktiv_i_maaned', $x$);
  if d not like '%tip_svar%' then raise exception 'min_eksport blev ikke ændret'; end if;
  execute d;
  d := pg_get_functiondef('adgang.slet_data(uuid)'::regprocedure);
  d := replace(d, $x$  delete from public.roller where profil_id = p;$x$, $x$  delete from public.roller where profil_id = p;
  delete from public.tip_svar where profil_id = p;$x$);
  if d not like '%tip_svar%' then raise exception 'slet_data blev ikke ændret'; end if;
  execute d;
  d := pg_get_functiondef('adgang.daglig()'::regprocedure);
  d := replace(d, $x$  delete from adgang.invitationer_mail where udloeber < now();$x$, $x$  delete from adgang.invitationer_mail where udloeber < now();
  delete from public.tip_svar where oprettet < now() - interval '90 days';$x$);
  if d not like '%tip_svar%' then raise exception 'daglig blev ikke ændret'; end if;
  execute d;
end $$;

-- ---------- Rettigheder ----------
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('tip_godkend', 'tip_afvis', 'mine_venner', 'ven_fjern', 'link_brug', 'opskrift_del',
      'opskrift_modtagere_vis', 'opskrift_kopier') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- Migration profiler_fase10_delt_med_mig ----------
-- «Delt med mig» skal vide, om ejeren tillader kopiering (knappen «Kopiér til mine» på en begrænset opskrift).
drop function public.delt_med_mig();
create function public.delt_med_mig()
returns table (id uuid, titel text, ingredienser jsonb, noter text, kilde_url text, ejer uuid, ophav text, begraenset boolean, maa_kopieres boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m uuid := adgang.kraev_mig();
begin
  return query select o.id, o.titel, o.ingredienser, o.noter, o.kilde_url, o.ejer, o.ophav, adgang.adgang_til(o.id) = 'begraenset', o.maa_kopieres
    from public.opskrifter o
    where o.ejer is distinct from m and not adgang.er_medlem(o.husstand_id) and not adgang.er_foraelder(o.ejer)
      and adgang.adgang_til(o.id) is not null;
end $$;
revoke all on function public.delt_med_mig() from public, anon;
grant execute on function public.delt_med_mig() to authenticated;

-- ---------- Migration profiler_fase10_trin_deles (Rasmus 1. dec., mulighed 2) ----------
-- Importerede opskrifter deles uden for husstanden med trin og portioner. Billeder fra kilden deles stadig ikke.
-- delt_med_mig() returnerer nu også fremgangsmaade og portioner, og opskrift_kopier() kopierer dem. Se migrationen i Supabase for den fulde tekst.

-- ---------- Migration profiler_fase10_link_kort (gennemgang fund 6) ----------
-- Før login viser landingssiden afsenderens navn og hvad linket er. Kun for et gyldigt, ubrugt link (husstand, ven, opskrift).
create function public.link_kort(token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.links;
begin
  select * into l from public.links x where x.token_hash = adgang.hash(token) and x.udloeber > now() and x.brugt is null and x.slags in ('husstand', 'ven', 'opskrift');
  if not found then return null; end if;
  return jsonb_build_object('slags', l.slags,
    'fra', (select p.navn from public.profiler p where p.id = l.fra),
    'husstand', (select h.navn from public.husstande h where h.id = l.husstand_id),
    'opskrift', (select o.titel from public.opskrifter o where o.id = l.opskrift_id));
end $$;
revoke all on function public.link_kort(text) from public;
grant execute on function public.link_kort(text) to anon, authenticated;
