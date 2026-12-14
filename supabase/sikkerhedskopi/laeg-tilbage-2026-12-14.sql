-- Lægger «tilpasning» og «objekter» tilbage, som de var 14. dec. 2026 før omregningen (fase 5, 2.54.0).
-- Fra kopien i databasen. Er den slettet, så læs tilpasning-2026-12-14.json og objekter-2026-12-14.json ind i stedet.
-- Alt eller intet. Ændringer i Designer efter omregningen går tabt.
begin;
delete from public.tilpasning;
insert into public.tilpasning select * from adgang.kopi_tilpasning_20261214;
delete from public.objekter;
insert into public.objekter select * from adgang.kopi_objekter_20261214;
-- Kontrolsum før omregningen: tilpasning 80 rækker ba5cb94cce069cefbc7530bf4d23da75, objekter 78 rækker 342091e3b0152418630fb55cfa26042d
select 'tilpasning', count(*), md5(string_agg(x::text, '|' order by x.noegle)) from public.tilpasning x
union all select 'objekter', count(*), md5(string_agg(x::text, '|' order by x.id)) from public.objekter x;
commit;
