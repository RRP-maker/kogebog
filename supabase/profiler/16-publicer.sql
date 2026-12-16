-- Publicér (opdatering rod/gitter/designer, fase 13, 2.62.0). Migration profiler_16_publicer.
-- Ejeren kan publicere en opskrift: alle med linket (#/se/<id>) kan læse den, også uden konto. Den står ikke i lister eller søgninger.
-- Afgjort af Rasmus 16. dec.: aldrig forvalgt, kun ejeren, kun voksne med lov til at dele ude, ikke importerede, aldrig billeder fra kilden.
-- Pause og låst konto skjuler den ikke. Fjernet (Rasmus) skjuler den. En ny ejer beholder den publiceret (dog ikke et barn).
-- Ejeren vælger, om navnet vises (standard ja). Logget ind kan man gemme den (bogmærke) og kopiere den, hvis ejeren tillader det.
-- Dem, der har gemt den, får besked, når den fjernes, trækkes tilbage eller slettes.
-- anon får ingen adgang til tabellen: kun publiceret_vis og billederne til en publiceret opskrift.

alter table public.opskrifter add column if not exists publiceret timestamptz,
  add column if not exists vis_navn boolean not null default true;
comment on column public.opskrifter.publiceret is 'Hvornår ejeren publicerede opskriften (fase 13). null = ikke publiceret. Kun ejeren kan sætte det (adgang.vagt_publiceret).';
comment on column public.opskrifter.vis_navn is 'Vis ejerens navn på den publicerede opskrift (fase 13). Ejeren vælger. Sættes til false ved ny ejer.';

-- Må ejeren publicere nu? (Kun ved publicering. Visningen spørger adgang.offentlig.)
create or replace function adgang.kan_publicere(ejer uuid, ophav text) returns boolean
language sql stable security definer set search_path = '' as $$
  select ophav is not null and ophav <> 'importeret' and adgang.er_voksen(ejer) and adgang.maa(ejer, 'dele_ude')
$$;

create or replace function adgang.offentlig(o uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.opskrifter r where r.id = o and r.publiceret is not null and r.fjernet is null)
$$;

-- Kun ejeren publicerer eller trækker tilbage, og tidspunktet sættes af databasen.
-- Ny ejer: forbliver publiceret, men navnet skjules, til den nye ejer vælger. Et barn kan ikke eje en publiceret opskrift.
create or replace function adgang.vagt_publiceret() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.ejer is distinct from old.ejer then
    new.vis_navn := false;
    if new.publiceret is not null and not adgang.er_voksen(new.ejer) then new.publiceret := null; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.publiceret is null) = (old.publiceret is null) then new.publiceret := old.publiceret; return new; end if;
  if tg_op = 'INSERT' and new.publiceret is null then return new; end if;
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if adgang.mig() is distinct from new.ejer then
      raise exception 'Kun ejeren kan publicere opskriften.' using errcode = '42501';
    end if;
    if new.publiceret is not null and not adgang.kan_publicere(new.ejer, new.ophav) then
      raise exception 'Opskriften kan ikke publiceres.' using errcode = '42501';
    end if;
  end if;
  if new.publiceret is not null then new.publiceret := now(); end if;
  return new;
end $$;

drop trigger if exists vagt_publiceret on public.opskrifter;
create trigger vagt_publiceret before insert or update of publiceret, ejer on public.opskrifter
  for each row execute function adgang.vagt_publiceret();

-- Gemte (bogmærker). Titlen gemmes, så beskeden kan nævne den, også efter sletning. Ingen fremmednøgle til opskriften af samme grund.
create table if not exists public.gemte (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid not null references public.profiler(id) on delete cascade,
  opskrift_id uuid not null,
  titel text not null,
  gemt timestamptz not null default now(),
  forsvandt timestamptz,
  grund text check (grund in ('fjernet', 'privat', 'slettet')),
  unique (profil_id, opskrift_id)
);
comment on table public.gemte is 'Publicerede opskrifter, en bruger har gemt (fase 13). forsvandt/grund: beskeden, når den ikke er publiceret mere. Slettes med profilen.';
alter table public.gemte enable row level security;
create policy gemte_laes on public.gemte for select to authenticated using (profil_id = adgang.mig());
create policy gemte_slet on public.gemte for delete to authenticated using (profil_id = adgang.mig());
revoke insert, update on public.gemte from anon, authenticated;

-- Gem eller fjern et bogmærke
create or replace function public.gem_publiceret(opskrift uuid, ja boolean default true) returns boolean
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not ja then delete from public.gemte g where g.profil_id = m and g.opskrift_id = opskrift; return false; end if;
  if not adgang.offentlig(opskrift) then raise exception 'Opskriften er ikke publiceret.' using errcode = '42501'; end if;
  insert into public.gemte (profil_id, opskrift_id, titel)
    select m, o.id, o.titel from public.opskrifter o where o.id = opskrift
  on conflict (profil_id, opskrift_id) do update set gemt = now(), forsvandt = null, grund = null, titel = excluded.titel;
  return true;
end $$;
revoke all on function public.gem_publiceret(uuid, boolean) from public;
grant execute on function public.gem_publiceret(uuid, boolean) to authenticated;

-- Mine gemte, med de nuværende titler og beskeder. Ved «fjernet» kommer Rasmus' regel og grundlag med (ingen navne), ikke begrundelsen til ejeren.
create or replace function public.gemte_vis() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'opskrift', g.opskrift_id,
      'titel', coalesce((select o.titel from public.opskrifter o where o.id = g.opskrift_id and g.forsvandt is null), g.titel),
      'gemt', g.gemt, 'forsvandt', g.forsvandt, 'grund', g.grund,
      'regel', case when g.grund = 'fjernet' then (select a.regel from public.anmeldelser a where a.opskrift_id = g.opskrift_id and a.handling = 'fjernet' order by a.afgjort desc limit 1) end,
      'grundlag', case when g.grund = 'fjernet' then (select a.grundlag from public.anmeldelser a where a.opskrift_id = g.opskrift_id and a.handling = 'fjernet' order by a.afgjort desc limit 1) end)
    order by g.gemt desc), '[]'::jsonb)
  from public.gemte g where g.profil_id = adgang.kraev_mig()
$$;
revoke all on function public.gemte_vis() from public;
grant execute on function public.gemte_vis() to authenticated;

-- Besked til dem, der har gemt den, når den forsvinder
create or replace function adgang.gemte_besked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g text;
begin
  if tg_op = 'DELETE' then
    if old.publiceret is not null and old.fjernet is null then g := 'slettet'; end if;
  elsif old.publiceret is not null and old.fjernet is null then
    if new.fjernet is not null then g := 'fjernet';
    elsif new.publiceret is null then g := 'privat'; end if;
  end if;
  if g is not null then
    update public.gemte x set forsvandt = now(), grund = g where x.opskrift_id = old.id and x.forsvandt is null;
  end if;
  return null;
end $$;
drop trigger if exists gemte_besked on public.opskrifter;
create trigger gemte_besked after update or delete on public.opskrifter
  for each row execute function adgang.gemte_besked();

-- Det, alle kan læse. Ingen ejer-id, husstand, venner eller kilde. Navnet kun, hvis ejeren har valgt det. Billeder fra kilden aldrig.
create or replace function public.publiceret_vis(opskrift uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'titel', o.titel, 'beskrivelse', o.beskrivelse, 'kategori', o.kategori,
      'portioner', o.portioner, 'tid_minutter', o.tid_minutter, 'svaerhed', o.svaerhed, 'koekken', o.koekken,
      'ingredienser', o.ingredienser, 'fremgangsmaade', o.fremgangsmaade, 'noter', o.noter, 'publiceret', o.publiceret,
      'maa_kopieres', o.maa_kopieres,
      'navn', case when o.vis_navn then (select p.navn from public.profiler p where p.id = o.ejer) end,
      'egen', o.ejer = adgang.mig(),
      'gemt', exists (select 1 from public.gemte g where g.opskrift_id = o.id and g.profil_id = adgang.mig() and g.forsvandt is null),
      'billeder', (select coalesce(jsonb_agg(jsonb_build_object('sti', b.sti, 'forside', b.forside, 'trin', b.trin,
          'trin_tekst', b.trin_tekst, 'raekke', b.raekke, 'bredde', b.bredde, 'hoejde', b.hoejde) order by b.raekke), '[]'::jsonb)
        from public.opskrift_billeder b where b.opskrift_id = o.id and not b.fra_kilde))
  from public.opskrifter o where o.id = opskrift and adgang.offentlig(o.id)
$$;
revoke all on function public.publiceret_vis(uuid) from public;
grant execute on function public.publiceret_vis(uuid) to anon, authenticated;

-- Billedfilerne til en publiceret opskrift, uden billeder fra kilden. Lageret er stadig privat (tidsbegrænsede adresser).
create or replace function adgang.kan_se_offentlig_fil(navn text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare o uuid;
begin
  begin o := split_part(navn, '/', 1)::uuid; exception when others then return false; end;
  return adgang.offentlig(o) and exists (select 1 from public.opskrift_billeder b
    where b.opskrift_id = o and not b.fra_kilde and navn in (b.sti || '.jpg', b.sti || '-s.jpg'));
end $$;

drop policy if exists ny_billeder_offentlig on storage.objects;
create policy ny_billeder_offentlig on storage.objects for select to anon, authenticated
  using (bucket_id = 'opskrift-billeder' and adgang.kan_se_offentlig_fil(name));

-- Anmeld og Kopiér til mine virker også for en publiceret opskrift (logget ind). Kun én linje ændres i hver.
do $p$
declare d text;
begin
  d := pg_get_functiondef('public.anmeld(text,uuid,text,text,boolean)'::regprocedure);
  if position('a := adgang.adgang_til(id);' in d) = 0 then raise exception 'anmeld: linjen findes ikke'; end if;
  execute replace(d, 'a := adgang.adgang_til(id);', 'a := coalesce(adgang.adgang_til(id), case when adgang.offentlig(id) then ''hel'' end);');
  d := pg_get_functiondef('public.opskrift_kopier(uuid,uuid)'::regprocedure);
  if position('a text := adgang.adgang_til(opskrift);' in d) = 0 then raise exception 'opskrift_kopier: linjen findes ikke'; end if;
  execute replace(d, 'a text := adgang.adgang_til(opskrift);', 'a text := coalesce(adgang.adgang_til(opskrift), case when adgang.offentlig(opskrift) then ''hel'' end);');
end $p$;

-- Migration profiler_16b_publicer_anon (efter get_advisors): Supabase giver anon adgang direkte, så det fjernes her.
revoke execute on function public.gem_publiceret(uuid, boolean) from anon;
revoke execute on function public.gemte_vis() from anon;
revoke all on table public.gemte from anon;

-- Migration profiler_16c_gemte_eksport: gemte kommer med i «Hent dine data» (min_eksport). Sletning: gemte følger profilen (on delete cascade fra slet_data).
do $p$
declare d text := pg_get_functiondef('public.min_eksport()'::regprocedure);
  a text := $a$    'aktiv_i_maaned', (select coalesce(jsonb_agg(x.maaned), '[]'::jsonb) from adgang.aktive x where x.profil_id = m)$a$;
begin
  if position(a in d) = 0 then raise exception 'min_eksport: linjen findes ikke'; end if;
  execute replace(d, a, $b$    'gemte_opskrifter', (select coalesce(jsonb_agg(to_jsonb(g) - 'profil_id' order by g.gemt), '[]'::jsonb) from public.gemte g where g.profil_id = m),
$b$ || a);
end $p$;
