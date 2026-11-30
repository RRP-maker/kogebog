-- Profiler fase 7: databasen låses (migration profiler_fase7_laas). Kør først, når appen 2.44.0 er live.
-- adgang.laas() står i 2-funktioner.sql: de gamle åbne politikker fjernes, anon kan ikke skrive, lageret bliver privat,
-- og ingrediens-funktionerne kan kun kaldes med login (Værkstedets kun af Rasmus, ingrediens_opret af alle med login).

-- Standardfarverne er en del af layoutet: alle kan læse rækken i vaerksted, kun Rasmus kan skrive (politikken «rasmus»).
-- Rækken synkes fra madplan først, hvis farverne er ændret siden overgangen.
update public.vaerksted v set data = m.data, opdateret = now()
  from public.madplan m where m.id = 'standardfarver' and v.noegle = 'standardfarver' and v.data is distinct from m.data;
grant select on public.vaerksted to anon;
create policy farver_laes on public.vaerksted for select to anon, authenticated using (noegle = 'standardfarver');

select adgang.laas();
