-- Testmatrix for «Foreslå ikke» pr. husstand (2.55.1). Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage.
-- Personer: A voksen i H1 (ejer O1, husstandens ret), F voksen i H2 (ejer O2, privat ret).
do $test$
declare
  A uuid := 'a1500000-0000-4000-8000-000000000001'; F uuid := 'a1500000-0000-4000-8000-000000000002';
  H1 uuid := 'b1500000-0000-4000-8000-000000000001'; H2 uuid := 'b1500000-0000-4000-8000-000000000002';
  O1 uuid := 'c1500000-0000-4000-8000-000000000001'; O2 uuid := 'c1500000-0000-4000-8000-000000000002';
  res text[] := '{}'; ud text;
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
  insert into auth.users (id, email, aud, role) values (A, 'test15-1@kogebog.invalid', 'authenticated', 'authenticated'), (F, 'test15-2@kogebog.invalid', 'authenticated', 'authenticated');
  insert into public.profiler (id, navn, ikon) values (A, 'Anna', 'gris'), (F, 'Frede', 'ko');
  insert into public.konti (id, status) values (A, 'aktiv'), (F, 'aktiv');
  insert into public.husstande (id, navn) values (H1, 'Hjem 1'), (H2, 'Hjem 2');
  insert into public.medlemmer (husstand_id, profil_id) values (H1, A), (H2, F);
  insert into public.opskrifter (id, titel, ejer, husstand_id) values (O1, 'Suppe', A, H1), (O2, 'Salat', F, null);

  res := res || pg_temp.t('Den skjulte ret fra før er flyttet', exists (select 1 from public.skjul_forslag where opskrift_id = '3215d3f7-9464-4cd9-a466-582abe226f7d'));
  res := res || pg_temp.k('A skjuler O1 i H1', A, format('insert into skjul_forslag (husstand_id, opskrift_id) values (%L, %L)', H1, O1), 1);
  res := res || pg_temp.k('A læser H1''s skjulte', A, format('select 1 from skjul_forslag where husstand_id = %L', H1), 1);
  res := res || pg_temp.k('F læser H1''s skjulte', F, format('select 1 from skjul_forslag where husstand_id = %L', H1), 0);
  res := res || pg_temp.k('F skjuler O2 i H1 (ikke medlem)', F, format('insert into skjul_forslag (husstand_id, opskrift_id) values (%L, %L)', H1, O2), -1);
  res := res || pg_temp.k('F skjuler O1 i H2 (kan ikke se O1)', F, format('insert into skjul_forslag (husstand_id, opskrift_id) values (%L, %L)', H2, O1), -1);
  res := res || pg_temp.k('F skjuler O2 i H2', F, format('insert into skjul_forslag (husstand_id, opskrift_id) values (%L, %L)', H2, O2), 1);
  res := res || pg_temp.k('A fjerner F''s række', A, format('delete from skjul_forslag where husstand_id = %L', H2), 0);
  res := res || pg_temp.k('F retter en række (ingen update)', F, format('update skjul_forslag set oprettet = now() where husstand_id = %L', H2), -1);
  res := res || pg_temp.k('A eksporterer H1''s skjulte', A, $q$select 1 from jsonb_array_elements(public.min_eksport()->'husstande') h where jsonb_array_length(h->'foreslaa_ikke') = 1$q$, 1);
  res := res || pg_temp.k('Uden login: læs', null, 'select 1 from skjul_forslag', -1);
  res := res || pg_temp.k('A slår O1 til igen', A, format('delete from skjul_forslag where husstand_id = %L and opskrift_id = %L', H1, O1), 1);
  insert into public.skjul_forslag values (H1, O1);
  delete from public.opskrifter where id = O1;
  res := res || pg_temp.t('Slettet ret: rækken er væk', not exists (select 1 from public.skjul_forslag where opskrift_id = O1));
  delete from public.husstande where id = H2;
  res := res || pg_temp.t('Slettet husstand: rækken er væk', not exists (select 1 from public.skjul_forslag where husstand_id = H2));

  select string_agg(z, E'\n') into ud from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(ud, '');
end $test$;
