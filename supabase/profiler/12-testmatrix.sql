-- Testmatrix for fase 12 (Rasmus' adgang, valg 30). Samme opbygning som 11-testmatrix.sql.
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Personer: R testudvikler (rollen «udvikler»), F ejer af en privat opskrift, A anden voksen.
do $test$
declare
  R uuid := 'a1200000-0000-4000-8000-000000000001'; F uuid := 'a1200000-0000-4000-8000-000000000002';
  A uuid := 'a1200000-0000-4000-8000-000000000003';
  O1 uuid := 'c1200000-0000-4000-8000-000000000001'; O2 uuid := 'c1200000-0000-4000-8000-000000000002';
  res text[] := '{}'; x text; svar jsonb;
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

  -- ---------- Opsætning (som postgres) ----------
  insert into auth.users (id, email, aud, role)
    select u, 'test12-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[R, F, A]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (R, 'Ras', 'ko'), (F, 'Frede', 'faar'), (A, 'Anna', 'gris');
  insert into public.konti (id) values (R), (F), (A);
  insert into public.roller (profil_id, rolle) values (R, 'udvikler');
  insert into public.opskrifter (id, titel, ingredienser, kilde, ejer, husstand_id, ophav, billede_url)
    values (O1, 'Fredes hemmelige', '[]', 'egen', F, null, F::text, 'x/y.jpg'), (O2, 'Ras'' egen', '[]', 'egen', R, null, R::text, null);

  -- ---------- Uden funktionen: ingen adgang ----------
  res := res || pg_temp.k('R læser Fredes private direkte', R, format('select 1 from opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('R læser loggen', R, 'select 1 from rasmus_adgang', 0);

  -- ---------- Formål og begrundelse ----------
  res := res || pg_temp.k('R: formålet «anmeldelse» afvises', R, format('select rasmus_aabn(%L, ''anmeldelse'', ''Anmeldt af en ven'')', O1), -1);
  res := res || pg_temp.k('R: formålet «forbedring» afvises', R, format('select rasmus_aabn(%L, ''forbedring'', ''Vil se, hvordan folk skriver'')', O1), -1);
  res := res || pg_temp.k('R: intet formål afvises', R, format('select rasmus_aabn(%L, null, ''Fejl i visningen'')', O1), -1);
  res := res || pg_temp.k('R: tom begrundelse afvises', R, format('select rasmus_aabn(%L, ''fejlretning'', ''   '')', O1), -1);
  res := res || pg_temp.k('R: for lang begrundelse afvises', R, format('select rasmus_aabn(%L, ''fejlretning'', %L)', O1, repeat('a', 501)), -1);
  res := res || pg_temp.k('R: egen opskrift afvises', R, format('select rasmus_aabn(%L, ''fejlretning'', ''Prøver min egen'')', O2), -1);
  res := res || pg_temp.k('R: ukendt opskrift afvises', R, 'select rasmus_aabn(gen_random_uuid(), ''fejlretning'', ''Findes ikke'')', -1);
  res := res || pg_temp.t('… ingen rækker i loggen efter afvisningerne', not exists (select 1 from public.rasmus_adgang where ejer = F));

  -- ---------- Andre end Rasmus ----------
  res := res || pg_temp.k('F kalder funktionen', F, format('select rasmus_aabn(%L, ''fejlretning'', ''Min egen'')', O2), -1);
  res := res || pg_temp.k('A kalder funktionen', A, format('select rasmus_aabn(%L, ''hjaelp'', ''Frede bad mig'')', O1), -1);
  res := res || pg_temp.k('Uden login kalder funktionen', null, format('select rasmus_aabn(%L, ''hjaelp'', ''Frede bad mig'')', O1), -1);

  -- ---------- Gyldig adgang: loggen skrives ----------
  res := res || pg_temp.k('R åbner med fejlretning', R, format('select rasmus_aabn(%L, ''fejlretning'', ''Ingredienserne vises ikke, fejl #12'')', O1), 1);
  res := res || pg_temp.k('R åbner med hjælp', R, format('select rasmus_aabn(%L, ''hjaelp'', ''Frede bad om hjælp på mail 1. dec.'')', O1), 1);
  perform set_config('request.jwt.claims', json_build_object('sub', R, 'role', 'authenticated')::text, true);
  svar := public.rasmus_aabn(O1, 'fejlretning', 'Tjekker svaret');
  perform set_config('request.jwt.claims', '', true);
  res := res || pg_temp.t('… svaret har titlen', svar->>'titel' = 'Fredes hemmelige');
  res := res || pg_temp.t('… svaret har ingen billede_url', not (svar ? 'billede_url'));
  res := res || pg_temp.t('… 3 rækker i loggen med ejer F', (select count(*) from public.rasmus_adgang where ejer = F and opskrift_id = O1) = 3);

  -- ---------- Loggen: kun ejeren læser, ingen skriver ----------
  res := res || pg_temp.k('F læser sin log', F, 'select 1 from rasmus_adgang', 3);
  res := res || pg_temp.k('A læser Fredes log', A, 'select 1 from rasmus_adgang', 0);
  res := res || pg_temp.k('R læser stadig ikke loggen', R, 'select 1 from rasmus_adgang', 0);
  res := res || pg_temp.k('F sletter sin log', F, 'delete from rasmus_adgang', -1);
  res := res || pg_temp.k('F retter sin log', F, 'update rasmus_adgang set begrundelse = ''intet''', -1);
  res := res || pg_temp.k('R skriver direkte i loggen', R, format('insert into rasmus_adgang (opskrift_id, ejer, formaal, begrundelse) values (%L, %L, ''hjaelp'', ''Uden funktionen'')', O1, F), -1);
  res := res || pg_temp.k('R sletter loggen', R, 'delete from rasmus_adgang', -1);
  res := res || pg_temp.t('… stadig 3 rækker', (select count(*) from public.rasmus_adgang where ejer = F) = 3);
  res := res || pg_temp.k('R læser stadig ikke opskriften direkte', R, format('select 1 from opskrifter where id = %L', O1), 0);

  -- ---------- Eksport ----------
  perform set_config('request.jwt.claims', json_build_object('sub', F, 'role', 'authenticated')::text, true);
  svar := public.min_eksport();
  perform set_config('request.jwt.claims', '', true);
  res := res || pg_temp.t('Fredes eksport har loggen', jsonb_array_length(svar->'rasmus_adgang') = 3);

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
