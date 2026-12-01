-- Testmatrix for fase 11 (børn). Succeskriterie 5 med tiden skubbet i SQL.
-- Kørt 1. dec. 2026: RESULTAT 73 ok, 0 fejl (testen «Uden login: mine_boern» rettet og kørt igen for sig).
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Personer: Q forælder (H1), A anden voksen i H1, F fremmed voksen (H3), L låst barn, B barn i H1 (Q er forælder, venter på H3),
-- C barn, der fylder 15 i dag (Q er forælder, venter på H3), G låst barn oprettet for 31 dage siden, J låst barn oprettet for 5 dage siden.
do $test$
declare
  Q uuid := 'a1100000-0000-4000-8000-000000000001'; A uuid := 'a1100000-0000-4000-8000-000000000002';
  F uuid := 'a1100000-0000-4000-8000-000000000003'; L uuid := 'a1100000-0000-4000-8000-000000000004';
  B uuid := 'a1100000-0000-4000-8000-000000000005'; C uuid := 'a1100000-0000-4000-8000-000000000006';
  G uuid := 'a1100000-0000-4000-8000-000000000007'; J uuid := 'a1100000-0000-4000-8000-000000000008';
  H1 uuid := 'b1100000-0000-4000-8000-000000000001'; H3 uuid := 'b1100000-0000-4000-8000-000000000003';
  O1 uuid := 'c1100000-0000-4000-8000-000000000001'; OC uuid := 'c1100000-0000-4000-8000-000000000002';
  OB uuid := 'c1100000-0000-4000-8000-000000000003';
  aar int := extract(year from current_date)::int; tok text; res text[] := '{}'; x text; r jsonb;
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
    select u, 'test11-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[Q, A, F, L, B, C, G, J]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (Q, 'Quinn', 'ko'), (A, 'Anna', 'gris'), (F, 'Frede', 'faar'), (L, 'Lis', 'lam'),
    (B, 'Bo', 'aeble'), (C, 'Cille', 'kylling'), (J, 'Jens', 'bi');
  insert into public.profiler (id, navn, ikon, oprettet) values (G, 'Gry', 'hoene', now() - interval '31 days');
  insert into public.konti (id) values (Q), (A), (F);
  insert into public.konti (id, voksen_fra, status) values (L, 'infinity', 'laast'), (G, 'infinity', 'laast'), (J, 'infinity', 'laast'),
    (B, current_date + 400, 'aktiv'), (C, current_date, 'aktiv');
  insert into public.barn_tilladelser (barn_id) values (L), (G), (J), (B), (C);
  insert into public.husstande (id, navn) values (H1, 'TestHjem'), (H3, 'FredeHjem');
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (H1, Q, true), (H1, A, true), (H1, B, true), (H3, F, true),
    (H3, B, false), (H1, C, true), (H3, C, false);
  insert into public.foraeldre (barn_id, voksen_id, godkendt_af) values (B, Q, Q), (C, Q, Q);
  insert into public.samtykker (barn_id, voksen_id, tekst_version) values (B, Q, 'v1'), (C, Q, 'v1');
  insert into public.opskrifter (id, titel, ingredienser, kategori, kilde, ejer, husstand_id, ophav)
    values (O1, 'Husstandens ret', '[]', null, 'egen', Q, H1, Q::text), (OC, 'Cilles hemmelige', '[]', null, 'egen', C, null, C::text),
           (OB, 'Bos hemmelige', '[]', null, 'egen', B, null, B::text);

  -- ---------- Samtykkelinket ----------
  res := res || pg_temp.k('B (aktivt barn) laver samtykkelink', B, 'select link_opret(''samtykke'')', -1);
  res := res || pg_temp.k('Q (voksen) laver samtykkelink', Q, 'select link_opret(''samtykke'')', -1);
  perform set_config('request.jwt.claims', json_build_object('sub', L, 'role', 'authenticated')::text, true);
  tok := public.link_opret('samtykke');
  perform set_config('request.jwt.claims', '', true);
  res := res || pg_temp.t('L (låst barn) laver samtykkelink', tok is not null);
  res := res || pg_temp.k('Uden login: link_kort viser barnets navn', null, format('select 1 from link_kort(%L) v where v->>''fra'' = ''Lis'' and v->>''slags'' = ''samtykke''', tok), 1);
  res := res || pg_temp.k('L læser husstandens ret (låst)', L, format('select 1 from opskrifter where id = %L', O1), 0);

  -- ---------- Godkendelsen ----------
  res := res || pg_temp.k('Q godkender med husstand, Q ikke er med i', Q, format('select barn_godkend(%L, true, 6, %s, ''v1'', %L)', tok, aar - 10, H3), -1);
  res := res || pg_temp.k('Q godkender uden at vælge måned', Q, format('select barn_godkend(%L, true, null, %s, ''v1'')', tok, aar - 10), -1);
  res := res || pg_temp.k('Q godkender L ind i H1', Q, format('select barn_godkend(%L, true, 6, %s, ''v1'', %L)', tok, aar - 10, H1), 1);
  res := res || pg_temp.t('… L er aktiv med 15-årsdato', exists (select 1 from public.konti where id = L and status = 'aktiv' and voksen_fra = make_date(aar + 5, 7, 1)));
  res := res || pg_temp.t('… L er medlem af H1', exists (select 1 from public.medlemmer where profil_id = L and husstand_id = H1 and godkendt));
  res := res || pg_temp.t('… samtykket er gemt med version', exists (select 1 from public.samtykker where barn_id = L and voksen_id = Q and tekst_version = 'v1'));
  res := res || pg_temp.k('Q bruger linket igen', Q, format('select barn_godkend(%L, true, 6, %s, ''v1'')', tok, aar - 10), -1);
  res := res || pg_temp.k('L (aktiv) laver samtykkelink igen', L, 'select link_opret(''samtykke'')', -1);
  res := res || pg_temp.k('L læser husstandens ret', L, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('L har ingen tilladelser', L, format('select 1 from barn_tilladelser where barn_id = %L and not (dele_ude or venner or modtage_ude or findes)', L), 1);

  -- ---------- Forældresiden ----------
  res := res || pg_temp.k('Q ser B som forælder', Q, format('select 1 from jsonb_array_elements(mine_boern()) e where e->>''id'' = %L and (e->>''foraelder'')::boolean', B), 1);
  res := res || pg_temp.k('Q ser B''s private opskrift i mine_boern', Q, format('select 1 from jsonb_array_elements(mine_boern()) e, jsonb_array_elements(e->''opskrifter'') o where e->>''id'' = %L and o->>''id'' = %L', B, OB), 1);
  res := res || pg_temp.k('Q ser, at B venter på FredeHjem', Q, format('select 1 from jsonb_array_elements(mine_boern()) e where e->>''id'' = %L and e->''venter''->0->>''navn'' = ''FredeHjem''', B), 1);
  res := res || pg_temp.k('A ser B uden forælderdelen', A, format('select 1 from jsonb_array_elements(mine_boern()) e where e->>''id'' = %L and not (e ? ''opskrifter'') and not (e ? ''status'')', B), 1);
  res := res || pg_temp.k('F ser ingen børn', F, 'select 1 from jsonb_array_elements(mine_boern())', 0);
  res := res || pg_temp.k('Uden login: mine_boern', null, 'select 1 from (select mine_boern() m) y where m is not null', -1); -- stabil: skal bruges, ellers kaldes den ikke
  res := res || pg_temp.k('Q læser B''s private opskrift', Q, format('select 1 from opskrifter where id = %L', OB), 1);
  res := res || pg_temp.k('A læser B''s private opskrift', A, format('select 1 from opskrifter where id = %L', OB), 0);

  -- ---------- Husstande, forældre og tilladelser ----------
  res := res || pg_temp.k('A siger nej til B''s FredeHjem (ikke forælder)', A, format('select barn_husstand_afvis(%L, %L)', B, H3), -1);
  res := res || pg_temp.k('Q siger nej til B''s FredeHjem', Q, format('select barn_husstand_afvis(%L, %L)', B, H3), 1);
  res := res || pg_temp.t('… B venter ikke mere', not exists (select 1 from public.medlemmer where profil_id = B and husstand_id = H3));
  res := res || pg_temp.k('Q siger nej igen', Q, format('select barn_husstand_afvis(%L, %L)', B, H3), -1);
  res := res || pg_temp.k('A giver B lov til venner (voksen i husstand)', A, format('select barn_tilladelse(%L, ''venner'', true)', B), 1);
  res := res || pg_temp.k('F giver B lov', F, format('select barn_tilladelse(%L, ''dele_ude'', true)', B), -1);
  res := res || pg_temp.k('B giver sig selv lov', B, format('select barn_tilladelse(%L, ''dele_ude'', true)', B), -1);
  res := res || pg_temp.k('Q ser A som mulig forælder til L', Q, format('select 1 from jsonb_array_elements(mine_boern()) e, jsonb_array_elements(e->''kan_blive_foraelder'') v where e->>''id'' = %L and v->>''id'' = %L', L, A), 1);
  res := res || pg_temp.k('F gør A til forælder', F, format('select foraelder_tilfoej(%L, %L)', L, A), -1);
  res := res || pg_temp.k('Q gør F til forælder (ikke i husstanden)', Q, format('select foraelder_tilfoej(%L, %L)', L, F), -1);
  res := res || pg_temp.k('Q gør A til forælder til L', Q, format('select foraelder_tilfoej(%L, %L)', L, A), 1);
  res := res || pg_temp.k('… A ser nu L som forælder', A, format('select 1 from jsonb_array_elements(mine_boern()) e where e->>''id'' = %L and (e->>''foraelder'')::boolean', L), 1);

  -- ---------- Pause, mail og sletning (succeskriterie 5) ----------
  res := res || pg_temp.k('A trækker samtykket for B (ikke forælder)', A, format('select samtykke_traek(%L)', B), -1);
  res := res || pg_temp.k('Q trækker samtykket for B', Q, format('select samtykke_traek(%L)', B), 1);
  res := res || pg_temp.t('… B er på pause', exists (select 1 from public.konti where id = B and status = 'pause' and pause_fra is not null));
  res := res || pg_temp.t('… samtykket er markeret trukket tilbage', exists (select 1 from public.samtykker where barn_id = B and trukket_tilbage is not null));
  res := res || pg_temp.k('Q trækker igen (allerede på pause)', Q, format('select samtykke_traek(%L)', B), -1);
  res := res || pg_temp.k('B (pause) læser husstandens ret', B, format('select 1 from opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('B (pause) laver samtykkelink', B, 'select link_opret(''samtykke'')', -1);
  res := res || pg_temp.k('B (pause) læser egen konto', B, format('select 1 from konti where id = %L and status = ''pause''', B), 1);
  res := res || pg_temp.k('B retter pause_advaret', B, format('update konti set pause_advaret = now() where id = %L', B), -1);
  r := public.rydning_hent();
  res := res || pg_temp.t('Ingen mail lige efter pausen', not exists (select 1 from jsonb_array_elements(r->'pause_mails') e where e->>'id' = B::text));
  update public.konti set pause_fra = now() - interval '24 days' where id = B;
  r := public.rydning_hent();
  res := res || pg_temp.t('Mail efter 24 dage til barnet og forælderen', exists (select 1 from jsonb_array_elements(r->'pause_mails') e
    where e->>'id' = B::text and e->>'barn_mail' = 'test11-5@kogebog.invalid' and e->'til'->0->>'mail' = 'test11-1@kogebog.invalid'
      and e->>'dato' = to_char((now() + interval '6 days') at time zone 'Europe/Copenhagen', 'DD.MM.YYYY')));
  perform public.rydning_faerdig('{}', '{}', array[B]);
  res := res || pg_temp.t('… mailen sendes kun én gang', not exists (select 1 from jsonb_array_elements(public.rydning_hent()->'pause_mails') e where e->>'id' = B::text));
  res := res || pg_temp.k('Q kalder rydning_hent', Q, 'select rydning_hent()', -1);
  res := res || pg_temp.k('Uden login: rydning_faerdig', null, format('select rydning_faerdig(''{}'', ''{}'', array[%L]::uuid[])', B), -1);
  res := res || pg_temp.k('Q giver samtykket igen', Q, format('select samtykke_igen(%L, ''v1'')', B), 1);
  res := res || pg_temp.t('… B er aktiv, og mailen er nulstillet', exists (select 1 from public.konti where id = B and status = 'aktiv' and pause_fra is null and pause_advaret is null));
  update public.konti set status = 'pause', pause_fra = now() - interval '31 days' where id = B;

  -- ---------- 15-årsdagen (valg 33) ----------
  res := res || pg_temp.k('Q læser Cilles private på 15-årsdagen', Q, format('select 1 from opskrifter where id = %L', OC), 0);
  res := res || pg_temp.k('C kan findes uden lov på 15-årsdagen', C, format('update konti set kan_findes = true where id = %L', C), 1);
  r := adgang.boern_daglig();
  res := res || pg_temp.t('Jobbet: 1 femten, 1 pause, 1 låst (' || r::text || ')', (r->>'femten')::int = 1 and (r->>'pause')::int = 1 and (r->>'laast')::int = 1);
  res := res || pg_temp.t('B er slettet efter 30 dages pause', not exists (select 1 from public.profiler where id = B) and not exists (select 1 from public.opskrifter where id = OB));
  res := res || pg_temp.t('G (låst i 31 dage) er slettet', not exists (select 1 from public.profiler where id = G));
  res := res || pg_temp.t('J (låst i 5 dage) er der stadig', exists (select 1 from public.konti where id = J and status = 'laast'));
  res := res || pg_temp.t('C: datoen er slettet, status accept', exists (select 1 from public.konti where id = C and voksen_fra is null and status = 'accept'));
  res := res || pg_temp.t('C: tilladelser og forældre er væk', not exists (select 1 from public.barn_tilladelser where barn_id = C) and not exists (select 1 from public.foraeldre where barn_id = C));
  res := res || pg_temp.t('C: FredeHjem er godkendt', exists (select 1 from public.medlemmer where profil_id = C and husstand_id = H3 and godkendt));
  res := res || pg_temp.t('C: samtykket er gemt', exists (select 1 from public.samtykker where barn_id = C));
  res := res || pg_temp.k('Q ser ikke C mere', Q, format('select 1 from jsonb_array_elements(mine_boern()) e where e->>''id'' = %L', C), 0);
  res := res || pg_temp.k('C (accept) læser egen opskrift', C, format('select 1 from opskrifter where id = %L', OC), 0);
  res := res || pg_temp.k('C bruger vilkaar_accepter', C, 'select vilkaar_accepter(''2026-12-01'')', -1);
  res := res || pg_temp.k('Q bruger femten_accepter', Q, 'select femten_accepter(''2026-12-01'')', -1);
  res := res || pg_temp.k('C accepterer selv', C, 'select femten_accepter(''2026-12-01'')', 1);
  res := res || pg_temp.t('… C er aktiv med vilkårene', exists (select 1 from public.konti where id = C and status = 'aktiv' and vilkaar_version = '2026-12-01'));
  res := res || pg_temp.k('C læser egen opskrift', C, format('select 1 from opskrifter where id = %L', OC), 1);
  res := res || pg_temp.k('C accepterer igen', C, 'select femten_accepter(''2026-12-01'')', -1);
  res := res || pg_temp.k('Q læser Cilles private efter 15', Q, format('select 1 from opskrifter where id = %L', OC), 0);

  -- ---------- Slet barnets konto (punkt 21) ----------
  res := res || pg_temp.k('F sletter L''s konto', F, format('select konto_slet(%L)', L), -1);
  res := res || pg_temp.k('A (forælder nu) sletter L''s konto', A, format('select konto_slet(%L)', L), 1);
  res := res || pg_temp.t('… L er væk', not exists (select 1 from auth.users where id = L));

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
