-- Testmatrix for fase 14 (husstandsinvitation som besked, venner ved husstand). Alt rulles tilbage (slutter med en fejl: «RESULTAT n ok, m fejl»).
-- Kørt 15. dec. 2026: 35 ok, 1 fejl i den første udgave: «select mine_invitationer()» som anon gav en række, fordi Postgres lægger en SQL-funktion ind i forespørgslen. Kaldt direkte nægtes anon (tjekket for sig), og uden login er listen alligevel tom. Linjen tester nu det sidste.
-- Personer: V voksen i H1, W voksen og ven med V, F fremmed voksen, B barn i H1 uden lov til venner, K barn med lov til venner (ven med V).
do $test$
declare
  V uuid := 'a1400000-0000-4000-8000-000000000001'; W uuid := 'a1400000-0000-4000-8000-000000000002';
  F uuid := 'a1400000-0000-4000-8000-000000000003'; B uuid := 'a1400000-0000-4000-8000-000000000004';
  K uuid := 'a1400000-0000-4000-8000-000000000005'; H1 uuid := 'b1400000-0000-4000-8000-000000000001';
  tok text; res text[] := '{}'; x text; r jsonb;
begin
  execute $f$create function pg_temp.k(navn text, u uuid, q text, forvent int) returns text language plpgsql as $b$
    declare n int; fejl text := '';
    begin
      begin
        perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', case when u is null then 'anon' else 'authenticated' end)::text, true);
        execute case when u is null then 'set local role anon' else 'set local role authenticated' end;
        if q ~* '^\s*(select|with)' then execute 'select count(*) from (' || q || ') x' into n;
        else execute q; get diagnostics n = row_count; end if;
        execute 'reset role';
      exception when others then n := -1; fejl := ' – ' || sqlerrm; execute 'reset role';
      end;
      perform set_config('request.jwt.claims', '', true);
      return case when (forvent = -1 and n <= 0) or (forvent >= 0 and n = forvent) then 'ok' else 'FEJL' end
        || ' ' || navn || ' (fik ' || n || ', ventede ' || forvent || ')' || case when forvent >= 0 then fejl else '' end;
    end $b$$f$;
  execute $f$create function pg_temp.t(navn text, sand boolean) returns text language sql as $b$
    select case when coalesce(sand, false) then 'ok ' else 'FEJL ' end || navn $b$$f$;

  insert into auth.users (id, email, aud, role)
    select u, 'test14-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[V, W, F, B, K]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (V, 'Vera', 'ko'), (W, 'Walter', 'gris'), (F, 'Frede', 'faar'), (B, 'Bo', 'aeble'), (K, 'Kim', 'bi');
  insert into public.konti (id) values (V), (W), (F);
  insert into public.konti (id, voksen_fra, status) values (B, current_date + 400, 'aktiv'), (K, current_date + 400, 'aktiv');
  insert into public.barn_tilladelser (barn_id, venner) values (B, false), (K, true);
  insert into public.husstande (id, navn) values (H1, 'TestHjem14');
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (H1, V, true), (H1, B, true);
  insert into public.venskaber (fra, til, accepteret) values (V, W, now()), (V, K, now());

  res := res || pg_temp.k('Uden login: mine_invitationer er tom', null, 'select 1 from jsonb_array_elements(mine_invitationer()) e', -1);
  res := res || pg_temp.k('Uden login: husstand_inviter', null, format('select husstand_inviter(%L, %L)', H1, W), -1);
  res := res || pg_temp.k('Tabellen kan ikke læses direkte', V, 'select * from husstand_invitationer', -1);
  res := res || pg_temp.k('V inviterer F (ikke ven)', V, format('select husstand_inviter(%L, %L)', H1, F), -1);
  res := res || pg_temp.k('F (ikke med) inviterer W', F, format('select husstand_inviter(%L, %L)', H1, W), -1);
  res := res || pg_temp.k('B (barn, der er voksne) inviterer', B, format('select husstand_inviter(%L, %L)', H1, W), -1);
  res := res || pg_temp.k('V inviterer B (allerede med)', V, format('select husstand_inviter(%L, %L)', H1, B), -1);
  res := res || pg_temp.k('V inviterer W', V, format('select husstand_inviter(%L, %L)', H1, W), 1);
  res := res || pg_temp.k('V inviterer W igen (fornyes)', V, format('select husstand_inviter(%L, %L)', H1, W), 1);
  res := res || pg_temp.k('V ser W som inviteret', V, format('select 1 from unnest(husstand_inviterede(%L)) u where u = %L', H1, W), 1);
  res := res || pg_temp.k('F ser ingen inviterede', F, format('select 1 from unnest(husstand_inviterede(%L)) u', H1), 0);
  res := res || pg_temp.k('W ser invitationen', W, $q$select 1 from jsonb_array_elements(mine_invitationer()) e where e->>'navn' = 'TestHjem14'$q$, 1);
  res := res || pg_temp.k('F ser den ikke', F, 'select 1 from jsonb_array_elements(mine_invitationer()) e', 0);
  res := res || pg_temp.k('F svarer på Ws invitation', F, format('select husstand_invitation_svar(%L, true)', H1), -1);
  res := res || pg_temp.k('W siger ja', W, format('select husstand_invitation_svar(%L, true)', H1), 1);
  res := res || pg_temp.t('… W er med og godkendt', exists (select 1 from public.medlemmer where husstand_id = H1 and profil_id = W and godkendt));
  res := res || pg_temp.t('… invitationen er væk', not exists (select 1 from public.husstand_invitationer where til = W));
  res := res || pg_temp.k('W svarer igen', W, format('select husstand_invitation_svar(%L, true)', H1), -1);
  res := res || pg_temp.k('V inviterer K (barn med lov til venner)', V, format('select husstand_inviter(%L, %L)', H1, K), 1);
  res := res || pg_temp.k('K siger nej tak', K, format('select husstand_invitation_svar(%L, false)', H1), 1);
  res := res || pg_temp.t('… K er ikke med', not exists (select 1 from public.medlemmer where husstand_id = H1 and profil_id = K));
  res := res || pg_temp.k('V inviterer K igen', V, format('select husstand_inviter(%L, %L)', H1, K), 1);
  res := res || pg_temp.k('V trækker den tilbage', V, format('select husstand_invitation_traek(%L, %L)', H1, K), 1);
  res := res || pg_temp.k('… K ser ingen invitation', K, 'select 1 from jsonb_array_elements(mine_invitationer()) e', 0);
  res := res || pg_temp.k('V inviterer K tredje gang', V, format('select husstand_inviter(%L, %L)', H1, K), 1);
  res := res || pg_temp.k('K siger ja', K, format('select husstand_invitation_svar(%L, true)', H1), 1);
  res := res || pg_temp.t('… K (barn) venter på en voksen', exists (select 1 from public.medlemmer where husstand_id = H1 and profil_id = K and not godkendt));
  perform set_config('request.jwt.claims', json_build_object('sub', V, 'role', 'authenticated')::text, true);
  tok := public.link_opret('husstand', H1);
  perform set_config('request.jwt.claims', '', true);
  res := res || pg_temp.k('F bruger invitationslinket', F, format('select link_brug(%L)', tok), 1);
  res := res || pg_temp.t('… F er med', exists (select 1 from public.medlemmer where husstand_id = H1 and profil_id = F and godkendt));
  res := res || pg_temp.t('… F og V er venner', exists (select 1 from public.venskaber where ((fra = F and til = V) or (fra = V and til = F)) and accepteret is not null));
  res := res || pg_temp.t('goer_venner: B uden lov', not adgang.goer_venner(B, F));
  res := res || pg_temp.t('… intet venskab B–F', not exists (select 1 from public.venskaber where (fra = B and til = F) or (fra = F and til = B)));
  res := res || pg_temp.k('goer_venner kan ikke kaldes udefra', V, format('select adgang.goer_venner(%L, %L)', V, F), -1);
  res := res || pg_temp.k('V inviterer W (er med) fejler', V, format('select husstand_inviter(%L, %L)', H1, W), -1);
  insert into public.husstand_invitationer (husstand_id, til, fra) values (H1, K, V) on conflict do nothing;
  res := res || pg_temp.k('Eksporten har invitationen', V, $q$select 1 from jsonb_array_elements(min_eksport()->'husstand_invitationer') e$q$, 1);
  perform adgang.slet_data(V);
  res := res || pg_temp.t('slet_data fjerner invitationer fra V', not exists (select 1 from public.husstand_invitationer where fra = V));

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
