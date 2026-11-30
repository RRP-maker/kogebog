-- Fase 6: husstande (migration profiler_fase6_husstande, 30. nov. 2026)
-- Hvem styrer en husstand (voksne, eller alle i en husstand uden voksne), mine husstande med medlemmer, sletning af en husstand, man er alene i.
create or replace function adgang.styrer_husstand(h uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select adgang.er_medlem(h) and (adgang.er_voksen(adgang.mig()) or not exists (
    select 1 from public.medlemmer x where x.husstand_id = h and x.godkendt and adgang.er_voksen(x.profil_id)))
$$;
revoke all on function adgang.styrer_husstand(uuid) from public;
grant execute on function adgang.styrer_husstand(uuid) to anon, authenticated;

drop policy if exists ret on public.husstande;
create policy ret on public.husstande for update to authenticated
  using (adgang.styrer_husstand(id)) with check (adgang.styrer_husstand(id));

create or replace function public.mine_husstande() returns jsonb
  language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'navn', h.navn, 'styrer', adgang.styrer_husstand(h.id),
    'medlemmer', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon,
        'voksen', adgang.er_voksen(p.id), 'godkendt', m.godkendt) order by m.oprettet), '[]'::jsonb)
      from public.medlemmer m join public.profiler p on p.id = m.profil_id where m.husstand_id = h.id))
    order by h.oprettet), '[]'::jsonb)
  from public.medlemmer mm join public.husstande h on h.id = mm.husstand_id
  where mm.profil_id = adgang.mig() and mm.godkendt
$$;
revoke all on function public.mine_husstande() from public, anon;
grant execute on function public.mine_husstande() to authenticated, service_role;

create or replace function public.husstand_slet(husstand uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i husstanden.' using errcode = '42501'; end if;
  if exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.profil_id <> m) then
    raise exception 'Der er andre i husstanden. Brug «Forlad husstanden».' using errcode = '42501';
  end if;
  delete from public.husstande where id = husstand;
end $$;
revoke all on function public.husstand_slet(uuid) from public, anon;
grant execute on function public.husstand_slet(uuid) to authenticated, service_role;
