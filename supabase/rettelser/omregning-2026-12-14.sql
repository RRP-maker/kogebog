-- Fase 5 (2.54.0): gemte pladser regnes om til den nye model én gang (valg 12).
-- Kopi først: adgang.kopi_tilpasning_20261214 og adgang.kopi_objekter_20261214 (og JSON i supabase/sikkerhedskopi).
-- Læg tilbage: supabase/sikkerhedskopi/laeg-tilbage-2026-12-14.sql.
-- Alt eller intet. Stopper, hvis tallene ikke er dem, tørkørslen viste.
do $$
declare n int;
begin
  -- 1) Gamle pixelplaceringer på felter, der ikke er låst: den nye model har ingen forskydning (plads = rækkefølge, kant og bredde).
  --    24 er allerede regnet om i «objekter», og 8 hører til nøgler, appen ikke bruger længere, eller en placering uden for skærmen (madplan, bred).
  if exists (select 1 from tilpasning where pos is not null and laast) then raise exception 'Låst felt med placering i tilpasning: ikke med i tørkørslen'; end if;
  update tilpasning set pos = null where pos is not null and laast is not true;
  get diagnostics n = row_count; if n <> 32 then raise exception 'tilpasning.pos: % rækker, ventede 32', n; end if;

  -- 2) Alle rækker i «objekter» er regnet om, så ingen gammel placering kan komme igen.
  update objekter set omregnet = 'begge' where omregnet is distinct from 'begge';
  get diagnostics n = row_count; if n <> 23 then raise exception 'objekter.omregnet: % rækker, ventede 23', n; end if;

  -- 3) Egne mellemrum gemt som rækker (1, 2) bliver px (32, 64), som i de seks størrelser.
  update objekter set indhold = (indhold::int * 32)::text where type = 'afstand' and indhold ~ '^[1-7]$';
  get diagnostics n = row_count; if n <> 2 then raise exception 'afstand: % rækker, ventede 2', n; end if;
end $$;
