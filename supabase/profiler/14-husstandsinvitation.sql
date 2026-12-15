-- Fase 14 (2.60.1): direkte invitation til en husstand som besked, og venner, når man går med i en husstand.
-- Rasmus 15. dec.: «Invitér» ved en ven skal sendes som en besked, og en husstandsinvitation gør jer til venner.
-- Migration profiler_fase14_husstandsinvitation. Testmatrix: 14-testmatrix.sql.

create table public.husstand_invitationer (
  husstand_id uuid not null references public.husstande (id) on delete cascade,
  til uuid not null references public.profiler (id) on delete cascade,
  fra uuid not null references public.profiler (id) on delete cascade,
  oprettet timestamptz not null default now(),
  udloeber timestamptz not null default now() + interval '14 days',
  primary key (husstand_id, til));
create index on public.husstand_invitationer (til);
create index on public.husstand_invitationer (fra);
alter table public.husstand_invitationer enable row level security; -- ingen politikker: kun gennem funktionerne herunder
revoke all on public.husstand_invitationer from anon, authenticated;

-- To personer bliver venner, hvis begge må have venner (børn kræver lov). En ventende anmodning bliver accepteret.
create function adgang.goer_venner(a uuid, b uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if a = b or not adgang.maa(a, 'venner') or not adgang.maa(b, 'venner') then return false; end if;
  update public.venskaber set accepteret = coalesce(accepteret, now()) where (fra = a and til = b) or (fra = b and til = a);
  if not found then insert into public.venskaber (fra, til, accepteret) values (a, b, now()) on conflict do nothing; end if;
  return true;
end $$;
revoke all on function adgang.goer_venner(uuid, uuid) from public, anon, authenticated;

-- Invitér en ven til en husstand. Samme regler som invitationslinket: man skal være med, og er der voksne, kun voksne.
create function public.husstand_inviter(husstand uuid, profil uuid) returns void language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  if not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i husstanden.' using errcode = '42501'; end if;
  if not adgang.er_voksen(m) and exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.godkendt and adgang.er_voksen(x.profil_id)) then
    raise exception 'Kun de voksne i husstanden kan invitere.' using errcode = '42501';
  end if;
  if not adgang.er_ven(profil) then raise exception 'Du kan kun invitere dine venner. Send et link til andre.'; end if;
  if exists (select 1 from public.medlemmer x where x.husstand_id = husstand and x.profil_id = profil) then raise exception 'Personen er allerede med i husstanden.'; end if;
  insert into public.husstand_invitationer (husstand_id, til, fra) values (husstand, profil, m)
    on conflict (husstand_id, til) do update set fra = excluded.fra, oprettet = now(), udloeber = now() + interval '14 days';
end $$;

-- Træk en invitation tilbage (alle voksne i husstanden kan)
create function public.husstand_invitation_traek(husstand uuid, profil uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_mig();
  if not adgang.er_medlem(husstand) then raise exception 'Du er ikke med i husstanden.' using errcode = '42501'; end if;
  delete from public.husstand_invitationer where husstand_id = husstand and til = profil;
end $$;

-- Hvem er inviteret til en husstand (for Invitér-listen)
create function public.husstand_inviterede(husstand uuid) returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(i.til), '{}') from public.husstand_invitationer i
  where i.husstand_id = husstand and i.udloeber > now() and adgang.er_medlem(husstand)
$$;

-- Mine invitationer (Beskeder)
create function public.mine_invitationer() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('husstand', h.id, 'navn', h.navn, 'udloeber', i.udloeber,
      'fra', (select jsonb_build_object('id', p.id, 'navn', p.navn, 'ikon', p.ikon) from public.profiler p where p.id = i.fra),
      'medlemmer', (select count(*) from public.medlemmer x where x.husstand_id = h.id and x.godkendt))
    order by i.oprettet), '[]'::jsonb)
  from public.husstand_invitationer i join public.husstande h on h.id = i.husstand_id
  where i.til = adgang.mig() and i.udloeber > now()
$$;

-- Svar på en invitation. Ja: med i husstanden (et barn venter på en voksen, som ved linket) og venner med den, der inviterede.
create function public.husstand_invitation_svar(husstand uuid, ja boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); i public.husstand_invitationer; ven boolean := false;
begin
  select * into i from public.husstand_invitationer x where x.husstand_id = husstand and x.til = m and x.udloeber > now();
  if not found then raise exception 'Invitationen findes ikke længere.'; end if;
  delete from public.husstand_invitationer x where x.husstand_id = husstand and x.til = m;
  if not ja then return jsonb_build_object('husstand', husstand, 'ja', false); end if;
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (husstand, m, adgang.er_voksen(m)) on conflict do nothing;
  if exists (select 1 from public.profiler p where p.id = i.fra) then ven := adgang.goer_venner(m, i.fra); end if;
  return jsonb_build_object('husstand', husstand, 'ja', true, 'venter', not adgang.er_voksen(m), 'ven', ven);
end $$;

revoke all on function public.husstand_inviter(uuid, uuid), public.husstand_invitation_traek(uuid, uuid), public.husstand_inviterede(uuid),
  public.mine_invitationer(), public.husstand_invitation_svar(uuid, boolean) from public, anon;
grant execute on function public.husstand_inviter(uuid, uuid), public.husstand_invitation_traek(uuid, uuid), public.husstand_inviterede(uuid),
  public.mine_invitationer(), public.husstand_invitation_svar(uuid, boolean) to authenticated;

-- Invitationslinket til en husstand gør også jer til venner
do $m$ declare d text; begin
  d := pg_get_functiondef('public.link_brug(text)'::regprocedure);
  d := replace(d, $a$    svar := jsonb_build_object('husstand', l.husstand_id, 'venter', not adgang.er_voksen(m));$a$,
    $a$    svar := jsonb_build_object('husstand', l.husstand_id, 'venter', not adgang.er_voksen(m), 'ven', adgang.goer_venner(m, l.fra));
    delete from public.husstand_invitationer x where x.husstand_id = l.husstand_id and x.til = m;$a$);
  if d not like '%goer_venner%' then raise exception 'link_brug: teksten passede ikke'; end if;
  execute d;
  -- Sletning: invitationer til og fra personen
  d := pg_get_functiondef('adgang.slet_data(uuid)'::regprocedure);
  d := replace(d, '  delete from public.links where fra = p;', '  delete from public.links where fra = p;
  delete from public.husstand_invitationer where fra = p or til = p;');
  if d not like '%husstand_invitationer%' then raise exception 'slet_data: teksten passede ikke'; end if;
  execute d;
  -- Det daglige job rydder udløbne invitationer
  d := pg_get_functiondef('adgang.daglig()'::regprocedure);
  d := replace(d, '  delete from adgang.invitationer_mail where udloeber < now();', '  delete from adgang.invitationer_mail where udloeber < now();
  delete from public.husstand_invitationer where udloeber < now();');
  if d not like '%husstand_invitationer%' then raise exception 'daglig: teksten passede ikke'; end if;
  execute d;
  -- Eksporten: invitationer til og fra mig
  d := pg_get_functiondef('public.min_eksport()'::regprocedure);
  d := replace(d, $a$'tilbud', (select$a$, $a$'husstand_invitationer', (select coalesce(jsonb_agg(jsonb_build_object('husstand', h.navn, 'til_dig', i.til = m, 'oprettet', i.oprettet, 'udloeber', i.udloeber)), '[]'::jsonb)
         from public.husstand_invitationer i join public.husstande h on h.id = i.husstand_id where i.fra = m or i.til = m),
       'tilbud', (select$a$);
  if d not like '%husstand_invitationer%' then raise exception 'min_eksport: teksten passede ikke'; end if;
  execute d;
end $m$;
