-- Testmatrix for fase 9 (anmeldelser, klager, advarsler, tvister, aktive brugere, tilmelding).
-- Kørt 1. dec. 2026: RESULTAT 76 ok, 0 fejl.
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Personer: R Rasmus, A ejer i H1, S anden voksen i H1, V ven af A (H2), F fremmed (H3).
do $test$
declare
  R uuid := 'a0000000-0000-4000-8000-000000000001'; A uuid := 'a0000000-0000-4000-8000-000000000002';
  S uuid := 'a0000000-0000-4000-8000-000000000003'; V uuid := 'a0000000-0000-4000-8000-000000000004';
  F uuid := 'a0000000-0000-4000-8000-000000000005';
  H1 uuid := 'b0000000-0000-4000-8000-000000000001'; H2 uuid := 'b0000000-0000-4000-8000-000000000002';
  H3 uuid := 'b0000000-0000-4000-8000-000000000003';
  O1 uuid := 'c0000000-0000-4000-8000-000000000001'; TAPP uuid := 'd0000000-0000-4000-8000-000000000001';
  N1 uuid; N2 uuid; K1 uuid; res text[] := '{}'; x text; j jsonb;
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

  -- ---------- Opsætning (som postgres) ----------
  insert into auth.users (id, email, aud, role)
    select u, 'test9-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[R, A, S, V, F]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (R, 'Rasmus T', 'kok'), (A, 'Anna', 'ko'), (S, 'Søs', 'gris'), (V, 'Vera', 'hoene'), (F, 'Frede', 'faar');
  insert into public.konti (id) values (R), (A), (S), (V), (F);
  insert into public.roller values (R, 'udvikler');
  insert into public.husstande (id, navn) values (H1, 'TestHjem'), (H2, 'VeraHjem'), (H3, 'FredeHjem');
  insert into public.medlemmer (husstand_id, profil_id) values (H1, A), (H1, S), (H2, V), (H3, F);
  insert into public.venskaber (fra, til, accepteret) values (A, V, now());
  insert into public.opskrifter (id, titel, ingredienser, ejer, husstand_id, ophav, deles_med_venner)
    values (O1, 'Testret', '[]', A, H1, A::text, true);
  insert into public.tips (id, titel, tekst) values (TAPP, 'testord', 'Et af appens tips');

  -- ---------- Kun Rasmus læser tabellerne ----------
  res := res || pg_temp.k('anon læser anmeldelser', null, 'select 1 from public.anmeldelser', -1);
  res := res || pg_temp.k('anon læser klager', null, 'select 1 from public.klager', -1);
  res := res || pg_temp.k('anon læser advarsler', null, 'select 1 from public.advarsler', -1);
  res := res || pg_temp.k('anon læser tvister', null, 'select 1 from public.tvister', -1);
  res := res || pg_temp.k('anon læser dsa_aktive', null, 'select 1 from public.dsa_aktive', -1);
  res := res || pg_temp.k('A skriver i anmeldelser uden om funktionen', A,
    format($q$insert into public.anmeldelser (emne, opskrift_id, puid, indhold_dato, grund, god_tro) values ('opskrift', %L, 'x', current_date, 'andet', true)$q$, O1), -1);

  -- ---------- Anmeld (art. 16) ----------
  res := res || pg_temp.k('F anmelder en opskrift, han ikke kan se', F, format($q$select public.anmeld('opskrift', %L, 'andet', 'Det er en test af noget', true)$q$, O1), -1);
  res := res || pg_temp.k('A anmelder sin egen opskrift', A, format($q$select public.anmeld('opskrift', %L, 'andet', 'Det er en test af noget', true)$q$, O1), -1);
  res := res || pg_temp.k('V uden god tro', V, format($q$select public.anmeld('opskrift', %L, 'andet', 'Det er en test af noget', false)$q$, O1), -1);
  res := res || pg_temp.k('V for kort forklaring', V, format($q$select public.anmeld('opskrift', %L, 'andet', 'kort', true)$q$, O1), -1);
  res := res || pg_temp.k('V anmelder opskriften (ven)', V, format($q$select public.anmeld('opskrift', %L, 'ophavsret', 'Teksten er kopieret fra en bog', true)$q$, O1), 1);
  res := res || pg_temp.k('V anmelder igen (dublet)', V, format($q$select public.anmeld('opskrift', %L, 'ophavsret', 'Teksten er kopieret fra en bog', true)$q$, O1), -1);
  res := res || pg_temp.k('S anmelder opskriften (husstand)', S, format($q$select public.anmeld('opskrift', %L, 'andet', 'Jeg synes ikke om den her', true)$q$, O1), 1);
  res := res || pg_temp.k('V anmelder appens tip', V, format($q$select public.anmeld('tip', %L, 'farligt', 'Tippet er farligt at følge', true)$q$, TAPP), 1);
  select id into N1 from public.anmeldelser where opskrift_id = O1 and anmelder = V;
  select id into N2 from public.anmeldelser where tip_id = TAPP;
  res := res || pg_temp.k('V læser tabellen direkte', V, 'select 1 from public.anmeldelser', -1);
  res := res || pg_temp.k('V ser sine to anmeldelser', V, $q$select 1 where jsonb_array_length(public.mine_anmeldelser()->'anmeldt') = 2$q$, 1);
  res := res || pg_temp.k('A ser ingen afgørelse endnu', A, $q$select 1 where jsonb_array_length(public.mine_anmeldelser()->'afgoerelser') = 0$q$, 1);
  res := res || case when (select indhold->>'titel' = 'Testret' and anmelder_navn = 'Vera' and anmelder_mail like 'test9-%' and adresse like 'https://%' from public.anmeldelser where id = N1)
    then 'ok snapshot, navn, mail og adresse' else 'FEJL snapshot, navn, mail og adresse' end;

  -- ---------- Afgørelse (art. 17) ----------
  res := res || pg_temp.k('A afgør', A, format($q$select public.anmeldelse_afgoer(%L, 'fjernet', 'lov', 'Ophavsretsloven § 2', 'Teksten er kopieret.', 'Teksten er kopieret fra en bog.')$q$, N1), -1);
  res := res || pg_temp.k('V afgør', V, format($q$select public.anmeldelse_afgoer(%L, 'fjernet', 'lov', 'Ophavsretsloven § 2', 'Teksten er kopieret.', 'Teksten er kopieret fra en bog.')$q$, N1), -1);
  res := res || pg_temp.k('R læser køen', R, 'select 1 from public.anmeldelser', 3);
  res := res || pg_temp.k('R markerer pålidelig', R, format($q$select public.anmeldelse_paalidelig(%L, true)$q$, N1), 1);
  res := res || pg_temp.k('R afgør uden fakta', R, format($q$select public.anmeldelse_afgoer(%L, 'fjernet', 'lov', 'Ophavsretsloven § 2', null, 'Teksten er kopieret fra en bog.')$q$, N1), -1);
  res := res || pg_temp.k('R fjerner opskriften', R, format($q$select public.anmeldelse_afgoer(%L, 'fjernet', 'lov', 'Ophavsretsloven § 2', 'Trinene er kopieret ord for ord fra en bog.', 'Teksten er kopieret fra en bog uden lov.')$q$, N1), 1);
  res := res || case when (select count(*) from public.anmeldelser where opskrift_id = O1 and afgjort is not null) = 2
    then 'ok begge anmeldelser af opskriften afgjort' else 'FEJL begge anmeldelser af opskriften afgjort' end;
  res := res || case when (select sor->>'category' = 'STATEMENT_CATEGORY_INTELLECTUAL_PROPERTY_INFRINGEMENTS' and sor->>'source_type' = 'SOURCE_TRUSTED_FLAGGER'
      and sor->>'decision_ground' = 'DECISION_GROUND_ILLEGAL_CONTENT' and sor->>'puid' = O1::text and sor ? 'decision_facts' and not (sor::text like '%Vera%')
      from public.anmeldelser where id = N1) then 'ok begrundelse i databasens format' else 'FEJL begrundelse i databasens format' end;
  res := res || pg_temp.k('V ser ikke den fjernede', V, format('select 1 from public.opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('S (husstand) ser ikke den fjernede', S, format('select 1 from public.opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('A ser sin fjernede', A, format('select 1 from public.opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('A kan ikke selv vise den igen', A, format('update public.opskrifter set fjernet = null where id = %L', O1), -1);
  res := res || pg_temp.k('A ser afgørelsen', A, $q$select 1 where jsonb_array_length(public.mine_anmeldelser()->'afgoerelser') = 1 and public.mine_anmeldelser()->'afgoerelser'->0->>'fakta' is not null$q$, 1);
  res := res || pg_temp.k('A ser ikke anmelderens navn', A, $q$select 1 where public.mine_anmeldelser()::text like '%Vera%'$q$, 0);
  res := res || pg_temp.k('V ser afgørelsen', V, $q$select 1 from jsonb_array_elements(public.mine_anmeldelser()->'anmeldt') e where e->>'handling' = 'fjernet'$q$, 1);
  res := res || pg_temp.k('R fjerner appens tip', R, format($q$select public.anmeldelse_afgoer(%L, 'fjernet', 'vilkaar', 'Vilkår punkt 4', 'Tippet beskriver en farlig metode.', 'Tippet kan skade den, der følger det.')$q$, N2), 1);
  res := res || pg_temp.k('V ser ikke det fjernede tip', V, format('select 1 from public.tips where id = %L', TAPP), 0);
  res := res || pg_temp.k('R ser det fjernede tip', R, format('select 1 from public.tips where id = %L', TAPP), 1);

  -- ---------- Klage (art. 20) ----------
  res := res || pg_temp.k('F klager', F, format($q$select public.klag(%L, 'Jeg er uenig i det her')$q$, N1), -1);
  res := res || pg_temp.k('A klager for kort', A, format($q$select public.klag(%L, 'nej')$q$, N1), -1);
  res := res || pg_temp.k('A klager', A, format($q$select public.klag(%L, 'Jeg har selv skrevet teksten')$q$, N1), 1);
  res := res || pg_temp.k('A klager igen', A, format($q$select public.klag(%L, 'Jeg har selv skrevet teksten')$q$, N1), -1);
  res := res || pg_temp.k('A klager over samme afgørelse via S''s anmeldelse', A, format($q$select public.klag((select id from public.anmeldelser where opskrift_id = %L and anmelder <> %L), 'Jeg har selv skrevet teksten')$q$, O1, V), -1);
  select id into K1 from public.klager where anmeldelse_id = N1 and rolle = 'ejer';
  res := res || pg_temp.k('A afgør sin egen klage', A, format($q$select public.klage_afgoer(%L, true, 'Det er fint nok sådan')$q$, K1), -1);
  res := res || pg_temp.k('R omgør klagen', R, format($q$select public.klage_afgoer(%L, true, 'Du har vist, at teksten er din egen.')$q$, K1), 1);
  res := res || pg_temp.k('V ser opskriften igen', V, format('select 1 from public.opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('A ser svaret på klagen', A, $q$select 1 where public.mine_anmeldelser()->'afgoerelser'->0->'klage'->>'resultat' = 'omgjort'$q$, 1);
  update public.anmeldelser set afgjort = now() - interval '7 months' where id = N2;
  res := res || pg_temp.k('V klager efter fristen', V, format($q$select public.klag(%L, 'Tippet var fint nok')$q$, N2), -1);

  -- ---------- Misbrug (art. 23) ----------
  res := res || pg_temp.k('R giver pause uden advarsel', R, format($q$select public.advarsel_giv(%L, 'ulovligt_indhold', 30, 'Gentagne ulovlige opskrifter')$q$, A), -1);
  res := res || pg_temp.k('A giver advarsel', A, format($q$select public.advarsel_giv(%L, 'ulovligt_indhold', 0, 'Gentagne ulovlige opskrifter')$q$, V), -1);
  res := res || pg_temp.k('R giver advarsel', R, format($q$select public.advarsel_giv(%L, 'ulovligt_indhold', 0, 'Gentagne ulovlige opskrifter')$q$, A), 1);
  res := res || pg_temp.k('R giver pause over 90 dage', R, format($q$select public.advarsel_giv(%L, 'ulovligt_indhold', 120, 'Gentagne ulovlige opskrifter')$q$, A), -1);
  res := res || pg_temp.k('R giver pause', R, format($q$select public.advarsel_giv(%L, 'ulovligt_indhold', 30, 'Gentagne ulovlige opskrifter')$q$, A), 1);
  res := res || pg_temp.k('V ser ikke A''s delte opskrift under pausen', V, format('select 1 from public.opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('S (husstand) ser den stadig', S, format('select 1 from public.opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('A ophæver selv pausen', A, format('update public.konti set deling_stop_til = null where id = %L', A), -1);
  res := res || pg_temp.k('A ser advarslen og pausen', A, $q$select 1 where jsonb_array_length(public.mine_anmeldelser()->'advarsler') = 2$q$, 1);
  res := res || case when (select count(*) from public.advarsler where profil_id = A and sor is not null) = 1 then 'ok pausen har en begrundelse i databasens format' else 'FEJL pausen har en begrundelse i databasens format' end;
  perform set_config('request.jwt.claims', json_build_object('sub', R, 'role', 'authenticated')::text, true);
  perform public.advarsel_giv(V, 'grundloese_anmeldelser', 0, 'Mange anmeldelser uden grund');
  perform public.advarsel_giv(V, 'grundloese_anmeldelser', 14, 'Mange anmeldelser uden grund');
  perform set_config('request.jwt.claims', '', true);
  res := res || pg_temp.k('V anmelder under pause', V, format($q$select public.anmeld('opskrift', %L, 'andet', 'Endnu en anmeldelse her', true)$q$, O1), -1);
  res := res || pg_temp.k('V klager under pause', V, format($q$select public.klag(%L, 'Endnu en klage her')$q$, N1), -1);

  -- ---------- Tvister, tilmelding, gennemsigtighed ----------
  res := res || pg_temp.k('A registrerer en tvist', A, format($q$select public.tvist_registrer(%L, current_date)$q$, N1), -1);
  res := res || pg_temp.k('R registrerer en tvist', R, format($q$select public.tvist_registrer(%L, current_date, current_date, 'fastholdt', true)$q$, N1), 1);
  res := res || pg_temp.k('A åbner tilmeldingen', A, 'select public.tilmelding_saet(true)', -1);
  res := res || pg_temp.k('anon åbner tilmeldingen', null, 'select public.tilmelding_saet(true)', -1);
  res := res || pg_temp.k('R åbner tilmeldingen', R, 'select public.tilmelding_saet(true)', 1);
  res := res || pg_temp.k('anon ser, at den er åben', null, 'select 1 where public.tilmelding_aaben()', 1);
  res := res || case when adgang.tilmelding_tjek('{"user":{"email":"ny@kogebog.invalid"}}') = '{}'::jsonb then 'ok ukendt mail kan oprette sig' else 'FEJL ukendt mail kan oprette sig' end;
  res := res || pg_temp.k('anon læser gennemsigtighed', null, $q$select 1 where (public.gennemsigtighed(extract(year from now())::int)->'anmeldelser'->>'i_alt')::int = 3$q$, 1);
  j := public.gennemsigtighed(extract(year from now())::int);
  res := res || case when (j->'anmeldelser'->>'paalidelige')::int = 1 and (j->'klager'->>'omgjort')::int = 1 and (j->'tvister'->>'i_alt')::int = 1
      and (j->'pauser'->>'ulovligt_indhold')::int = 1 and (j->'pauser'->>'grundloese_anmeldelser')::int = 1 and j::text not like '%Vera%'
    then 'ok tallene i rapporten passer, uden navne' else 'FEJL tallene i rapporten: ' || j::text end;

  -- ---------- Aktive brugere, eksport, rydning og sletning ----------
  res := res || pg_temp.k('A åbner appen (konto_set)', A, 'select public.konto_set()', 1);
  res := res || case when exists (select 1 from adgang.aktive where profil_id = A) then 'ok A tæller som aktiv' else 'FEJL A tæller som aktiv' end;
  res := res || pg_temp.k('A læser adgang.aktive', A, 'select 1 from adgang.aktive', -1);
  res := res || pg_temp.k('V eksporterer sine anmeldelser', V, $q$select 1 where jsonb_array_length(public.min_eksport()->'anmeldelser_fra_dig') = 2$q$, 1);
  res := res || pg_temp.k('A eksporterer afgørelse, klage og advarsler', A, $q$select 1 where jsonb_array_length(public.min_eksport()->'afgoerelser_om_dit_indhold') = 1 and jsonb_array_length(public.min_eksport()->'klager') = 1 and jsonb_array_length(public.min_eksport()->'advarsler') = 2$q$, 1);
  -- Rydning efter 6 måneder: personoplysninger væk, tallene bliver
  update public.anmeldelser set afgjort = now() - interval '7 months', modtaget = now() - interval '7 months' where id = N1;
  update public.klager set afgjort = now() - interval '7 months' where anmeldelse_id = N1;
  perform adgang.dsa_daglig();
  res := res || case when (select anmelder is null and anmelder_navn is null and anmelder_mail is null and forklaring is null and indhold is null and ejer is null and anonym is not null and sor is not null
      from public.anmeldelser where id = N1) then 'ok anmeldelsen er uden personoplysninger efter 6 måneder' else 'FEJL anmeldelsen er uden personoplysninger efter 6 måneder' end;
  res := res || case when (select klager is null and forklaring is null from public.klager where anmeldelse_id = N1) then 'ok klagen er uden personoplysninger' else 'FEJL klagen er uden personoplysninger' end;
  res := res || case when (select anmelder = S from public.anmeldelser where opskrift_id = O1 and anmelder = S) then 'ok en nyere anmeldelse røres ikke' else 'FEJL en nyere anmeldelse røres ikke' end;
  -- Slet konto: navn og mail forsvinder fra anmeldelser
  perform adgang.slet_data(S); delete from auth.users where id = S;
  res := res || case when not exists (select 1 from public.anmeldelser where anmelder_navn = 'Søs' or anmelder = S or anmelder_mail like 'test9-3@%') then 'ok slettet konto: intet navn, ingen mail, intet id' else 'FEJL slettet konto: intet navn, ingen mail, intet id' end;

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
