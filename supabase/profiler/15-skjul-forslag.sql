-- «Foreslå ikke retten i madplanen» pr. husstand (fase 6, 2.55.1). Migration profiler_15_skjul_forslag.
-- Afgjort af Rasmus 14. dec.: hver husstand bestemmer selv. Alle i husstanden kan slå det til og fra for en ret, de kan se.
-- Ingen personens id i tabellen: den hører til husstanden og slettes med den (min_eksport viser den under husstanden).
-- Kolonnen opskrifter.skjul_forslag bruges ikke mere (ikke slettet). Testmatrix: 15-testmatrix.sql.

create table public.skjul_forslag (
  husstand_id uuid not null references public.husstande (id) on delete cascade,
  opskrift_id uuid not null references public.opskrifter (id) on delete cascade,
  oprettet timestamptz not null default now(),
  primary key (husstand_id, opskrift_id)
);
create index skjul_forslag_opskrift on public.skjul_forslag (opskrift_id);
comment on table public.skjul_forslag is 'Retter, som en husstands madplan ikke foreslår. Ses og ændres af husstandens medlemmer.';
alter table public.skjul_forslag enable row level security;
revoke all on public.skjul_forslag from anon, authenticated;
grant select, insert, delete on public.skjul_forslag to authenticated;
create policy laes on public.skjul_forslag for select to authenticated using (adgang.er_medlem(husstand_id));
create policy ny on public.skjul_forslag for insert to authenticated
  with check (adgang.er_medlem(husstand_id) and adgang.adgang_til(opskrift_id) is not null);
create policy fjern on public.skjul_forslag for delete to authenticated using (adgang.er_medlem(husstand_id));

-- Det, der var skjult før: en husstands ret skjules i husstanden, en privat ret i alle ejerens husstande.
insert into public.skjul_forslag (husstand_id, opskrift_id)
  select coalesce(o.husstand_id, m.husstand_id), o.id from public.opskrifter o
    left join public.medlemmer m on o.husstand_id is null and m.profil_id = o.ejer and m.godkendt
  where o.skjul_forslag and coalesce(o.husstand_id, m.husstand_id) is not null
  on conflict do nothing;

-- min_eksport: husstandens skjulte retter står ved husstanden (som favoritterne).
do $$
declare d text := pg_get_functiondef('public.min_eksport()'::regprocedure);
begin
  d := replace(d, $a$'favoritter', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', f.opskrift_id, 'titel', o.titel)), '[]'::jsonb)
          from public.favoritter f join public.opskrifter o on o.id = f.opskrift_id where f.husstand_id = h.id))$a$,
    $a$'favoritter', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', f.opskrift_id, 'titel', o.titel)), '[]'::jsonb)
          from public.favoritter f join public.opskrifter o on o.id = f.opskrift_id where f.husstand_id = h.id),
        'foreslaa_ikke', (select coalesce(jsonb_agg(jsonb_build_object('opskrift_id', s.opskrift_id, 'titel', o.titel)), '[]'::jsonb)
          from public.skjul_forslag s join public.opskrifter o on o.id = s.opskrift_id where s.husstand_id = h.id))$a$);
  if d not like '%foreslaa_ikke%' then raise exception 'min_eksport blev ikke ændret'; end if;
  execute d;
end $$;
