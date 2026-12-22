-- Natlig kopi af alle Kogebogens tabeller (migration profiler_17_natlig_kopi, 22. dec. 2026).
-- Kopierne ligger i det låste skema «kopier» i samme database. Ingen af appens roller kan se det (heller ikke Edge-funktionerne).
-- Hver nat kl. 02.37 UTC (03.37 dansk vintertid), efter det daglige job, gemmes alle rækker i public og adgang som JSON.
-- Kopier slettes, før de er 7 dage gamle. Det, en bruger sletter, er derfor væk fra alle kopier inden for 7 dage.
--
-- Ikke med: billedfilerne (lageret), login (auth.users: mail og adgangskoder) og engangskopier (kopi_…_ÅÅÅÅMMDD).
-- En ny tabel i public eller adgang kommer selv med. Kopierne skal ikke med i min_eksport() og slet_data(), fordi de udløber selv.
--
-- Fejler et job, får ingen besked. Se efter: select max(taget) from kopier.koersler (skal være under 26 timer gammel).
--
-- GENDAN. Kør trin 2-4 i ét kald (den midlertidige tabel findes kun dér), og prøv først med rollback. Eksempel: opskrifter.
--   1. select * from kopier.koersler order by id;  -- vælg en kopi, og tag så en ny af det nuværende: select kopier.tag();
--   2. create temp table gendan as select * from public.opskrifter limit 0;
--      insert into gendan select r.* from kopier.raekker k, jsonb_populate_record(null::public.opskrifter, k.raekke) r
--        where k.kopi_id = <id> and k.tabel = 'public.opskrifter';
--   3. Sammenlign antal og indhold med den rigtige tabel.
--   4. Rækker, der mangler:    insert into public.opskrifter select * from gendan where id = any(…) on conflict do nothing;
--      Rækker, der er forkerte: update public.opskrifter o set titel = g.titel from gendan g
--                                 where g.id = o.id and o.titel is distinct from g.titel;  -- kun de berørte kolonner
--   Er kolonner ændret siden kopien: sammenlign jsonb_object_keys(raekke) med tabellen. En ny kolonne får en værdi med
--   '{"ny": true}'::jsonb || k.raekke, og en omdøbt flyttes i JSON'en først. En omdøbt tabel står under sit gamle navn.
--   Husk: · Læg aldrig noget tilbage, som en bruger selv har slettet siden kopien, og intet fra en konto, der ikke findes mere.
--         · En slettet opskrift tager billeder, favoritter, stjerner, modtagere m.m. med sig. Læg dem tilbage efter opskriften.
--           Billedfilerne er ikke i kopien og kan være slettet.
--         · En opskrift, der var publiceret, bliver offentlig igen, hvis publiceret ikke sættes til null først.
--         · ophav kan ikke rettes med update (adgang.opskrift_vagt).
--         · En slettet konto kan ikke gendannes herfra, fordi login ikke er med.
-- FORTRYD DET HELE: select cron.unschedule('kogebog-kopi'); select cron.unschedule('kogebog-kopi-ryd'); drop schema kopier cascade;

create schema kopier;
comment on schema kopier is 'Natlige kopier af Kogebogens tabeller. Slettes, før de er 7 dage gamle. Ingen af appens roller har adgang.';
revoke all on schema kopier from public, anon, authenticated, service_role;

create table kopier.koersler (
  id bigint generated always as identity primary key,
  taget timestamptz not null default now(),
  tabeller int not null default 0,
  raekker bigint not null default 0
);
create table kopier.raekker (
  kopi_id bigint not null references kopier.koersler (id) on delete cascade,
  tabel text not null,
  raekke jsonb not null
) with (autovacuum_vacuum_scale_factor = 0.05, toast.autovacuum_vacuum_scale_factor = 0.05);  -- pladsen fra slettede kopier frigives hurtigt
create index raekker_kopi on kopier.raekker (kopi_id, tabel);
alter table kopier.koersler enable row level security;
alter table kopier.raekker enable row level security;
revoke all on all tables in schema kopier from public, anon, authenticated, service_role;
revoke all on all sequences in schema kopier from public, anon, authenticated, service_role;

-- Tager én kopi (t.* og ikke t: ellers vinder en kolonne ved navn «t» over rækken). Alle tabeller læses i én sætning, så kopien er fra ét og samme øjeblik.
-- Over graens (standard 350 MB af gratisplanens 500 MB) tages ingen kopi, så kopierne aldrig kan låse appen.
create function kopier.tag(graens bigint default 350 * 1024 * 1024::bigint) returns bigint
language plpgsql set search_path = '' as $$
declare k bigint; q text; n_tab int; n bigint;
begin
  if pg_database_size(current_database()) > graens then
    raise exception 'Ingen kopi: databasen fylder %, og grænsen er %.',
      pg_size_pretty(pg_database_size(current_database())), pg_size_pretty(graens);
  end if;
  select count(*), string_agg(format('select %L::text, to_jsonb(t.*) from %I.%I t', s.nspname || '.' || c.relname, s.nspname, c.relname), ' union all ')
    into n_tab, q
    from pg_catalog.pg_class c join pg_catalog.pg_namespace s on s.oid = c.relnamespace
    where s.nspname in ('public', 'adgang') and c.relkind in ('r', 'p') and not c.relispartition
      and c.relname !~ '^kopi_.*_[0-9]{8}$';
  insert into kopier.koersler (tabeller) values (n_tab) returning id into k;
  execute format('insert into kopier.raekker (kopi_id, tabel, raekke) select %s, x.tabel, x.raekke from (%s) x (tabel, raekke)', k, q);
  get diagnostics n = row_count;
  update kopier.koersler set raekker = n where id = k;
  return k;
end $$;

-- Sletter kopier, der er ved at blive 7 dage gamle. Et job for sig, så gamle kopier også slettes, hvis en ny kopi fejler.
-- Kører hver time, så en kopi er højst 6 dage og 23 timer gammel, uanset hvornår på døgnet den er taget.
create function kopier.ryd() returns int
language plpgsql set search_path = '' as $$
declare n int;
begin
  delete from kopier.koersler where taget < now() - interval '6 days 22 hours';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on all functions in schema kopier from public, anon, authenticated, service_role;

select cron.schedule('kogebog-kopi', '37 2 * * *', 'select kopier.tag()');
select cron.schedule('kogebog-kopi-ryd', '32 * * * *', 'select kopier.ryd()');
