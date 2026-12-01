-- Testmatrix for fase 13 (oprydning): favoritter og stjerner uden bruger_id, slet_data, de fjernede ting.
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden.
-- Personer: A og B i H1, F i H2. O1 er H1's opskrift.
do $test$
declare
  A uuid := 'a1300000-0000-4000-8000-000000000001'; B uuid := 'a1300000-0000-4000-8000-000000000002';
  F uuid := 'a1300000-0000-4000-8000-000000000003';
  H1 uuid := 'b1300000-0000-4000-8000-000000000001'; H2 uuid := 'b1300000-0000-4000-8000-000000000002';
  O1 uuid := 'c1300000-0000-4000-8000-000000000001';
  res text[] := '{}'; x text;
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
    select u, 'test13-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[A, B, F]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (A, 'Anna', 'ko'), (B, 'Bo', 'gris'), (F, 'Frede', 'faar');
  insert into public.konti (id) values (A), (B), (F);
  insert into public.husstande (id, navn) values (H1, 'Hjem13'), (H2, 'Andet13');
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (H1, A, true), (H1, B, true), (H2, F, true);
  insert into public.opskrifter (id, titel, ingredienser, kilde, ejer, husstand_id, ophav) values (O1, 'T13', '[]', 'egen', A, H1, A::text);

  -- De fjernede ting
  res := res || pg_temp.t('madplan har kun husstandsrækker', not exists (select 1 from public.madplan where husstand_id is null));
  res := res || pg_temp.t('bruger_id findes ikke', not exists (select 1 from information_schema.columns where table_schema = 'public' and column_name = 'bruger_id'));
  res := res || pg_temp.t('metoder findes ikke', to_regclass('public.metoder') is null);
  res := res || pg_temp.t('slet_data nævner ikke bruger_id', position('bruger_id' in pg_get_functiondef('adgang.slet_data(uuid)'::regprocedure)) = 0);

  -- Favoritter
  res := res || pg_temp.k('A personlig favorit', A, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O1, A), 1);
  res := res || pg_temp.k('A personlig favorit igen (dublet)', A, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O1, A), -1);
  res := res || pg_temp.k('B husstandens favorit', B, format('insert into favoritter (opskrift_id, husstand_id) values (%L, %L)', O1, H1), 1);
  res := res || pg_temp.k('A husstandens favorit igen (dublet)', A, format('insert into favoritter (opskrift_id, husstand_id) values (%L, %L)', O1, H1), -1);
  res := res || pg_temp.k('B personlig favorit', B, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O1, B), 1);
  res := res || pg_temp.k('B ser husstandens og egen, ikke A''s', B, format('select 1 from favoritter where opskrift_id = %L', O1), 2);
  res := res || pg_temp.k('F ser ingen', F, format('select 1 from favoritter where opskrift_id = %L', O1), 0);
  res := res || pg_temp.k('F favorit i H1', F, format('insert into favoritter (opskrift_id, husstand_id) values (%L, %L)', O1, H1), -1);
  res := res || pg_temp.k('A personlig favorit for B', A, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O1, B), -1);
  res := res || pg_temp.k('B sletter A''s personlige', B, format('delete from favoritter where profil_id = %L', A), 0);

  -- Stjerner
  res := res || pg_temp.k('A svarer', A, format('insert into stjerner (opskrift_id, husstand_id, antal) values (%L, %L, 4)', O1, H1), 1);
  res := res || pg_temp.t('… svaret har A''s profil_id', (select profil_id from public.stjerner where opskrift_id = O1) = A);
  res := res || pg_temp.k('A svarer igen (dublet)', A, format('insert into stjerner (opskrift_id, husstand_id, antal) values (%L, %L, 2)', O1, H1), -1);
  res := res || pg_temp.k('B ser A''s svar', B, format('select 1 from stjerner where opskrift_id = %L', O1), 1);
  res := res || pg_temp.k('B retter A''s svar', B, format('update stjerner set antal = 1 where opskrift_id = %L', O1), 0);
  res := res || pg_temp.k('F ser svaret', F, format('select 1 from stjerner where opskrift_id = %L', O1), 0);

  -- Sletning af B
  perform adgang.slet_data(B);
  res := res || pg_temp.t('B''s personlige favorit er væk', not exists (select 1 from public.favoritter where profil_id = B));
  res := res || pg_temp.t('husstandens favorit står', exists (select 1 from public.favoritter where husstand_id = H1 and opskrift_id = O1));
  res := res || pg_temp.t('A''s svar og favorit står', exists (select 1 from public.stjerner where profil_id = A) and exists (select 1 from public.favoritter where profil_id = A));
  perform adgang.slet_data(A);
  res := res || pg_temp.t('A''s svar står uden navn', exists (select 1 from public.stjerner where opskrift_id = O1 and profil_id is null) or not exists (select 1 from public.opskrifter where id = O1));

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
