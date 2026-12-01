-- Fase 13: oprydning. Fjerner det gamle fra før profiler og husstande. Intet her bruges af appen fra 2.49.1.
-- Kør først, når Rasmus har sagt ja, og sikkerhedskopien er sendt.

-- 1. De gamle rækker i madplan. Kopien af objekter og standardfarverne ligger (ens) i vaerksted. Koden til Værkstedet er afløst af rollen.
delete from public.madplan where id in ('vaerksted-kode', 'kopi-objekter-4d2', 'standardfarver');

-- 2. bruger_id (en id pr. enhed fra før login) på favoritter og stjerner.
do $$ begin
  execute replace(replace(pg_get_functiondef('adgang.slet_data(uuid)'::regprocedure),
    ' or bruger_id = p::text', ''), ', bruger_id = null', '');
end $$;
alter table public.favoritter drop constraint if exists favoritter_opskrift_id_bruger_id_key, drop column bruger_id;
alter table public.stjerner drop constraint if exists stjerner_opskrift_id_bruger_id_key, drop column bruger_id;

-- 3. opskrifter.billede_url: tom i alle rækker siden opdatering 4 (billederne ligger i opskrift_billeder).
alter table public.opskrifter drop column billede_url;

-- 4. Tabellen metoder: tom og aldrig brugt af appen.
drop table public.metoder;

-- 5. Engangsfunktionerne fra overgangen (fase 5) og låsen (fase 7). De er kørt og må ikke køres igen.
drop function adgang.overgang(uuid);
drop function adgang.laas();
