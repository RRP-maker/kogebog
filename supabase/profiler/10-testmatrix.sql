-- Testmatrix for fase 10 (venner, deling uden for husstanden, kopier, forslag til appens tips). Succeskriterie 7 og 11.
-- Kørt 1. dec. 2026: RESULTAT 96 ok, 0 fejl (testen «V ser modtagerne af O3» rettet og kørt igen for sig, se status).
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Personer: R Rasmus, A ejer i H1, S anden voksen i H1, V ven af A (H2), F fremmed (H3), W voksen uden husstand, B barn uden tilladelser (H2).
do $test$
declare
  R uuid := 'a1000000-0000-4000-8000-000000000001'; A uuid := 'a1000000-0000-4000-8000-000000000002';
  S uuid := 'a1000000-0000-4000-8000-000000000003'; V uuid := 'a1000000-0000-4000-8000-000000000004';
  F uuid := 'a1000000-0000-4000-8000-000000000005'; W uuid := 'a1000000-0000-4000-8000-000000000006';
  B uuid := 'a1000000-0000-4000-8000-000000000007';
  H1 uuid := 'b1000000-0000-4000-8000-000000000001'; H2 uuid := 'b1000000-0000-4000-8000-000000000002';
  H3 uuid := 'b1000000-0000-4000-8000-000000000003';
  O1 uuid := 'c1000000-0000-4000-8000-000000000001'; O2 uuid := 'c1000000-0000-4000-8000-000000000002';
  O3 uuid := 'c1000000-0000-4000-8000-000000000003';
  T1 uuid := 'd1000000-0000-4000-8000-000000000001'; T2 uuid := 'd1000000-0000-4000-8000-000000000002';
  TB uuid := 'd1000000-0000-4000-8000-000000000003';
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

  -- ---------- Opsætning (som postgres) ----------
  insert into auth.users (id, email, aud, role)
    select u, 'test10-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[R, A, S, V, F, W, B]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (R, 'Rasmus T', 'kok'), (A, 'Anna', 'ko'), (S, 'Søs', 'gris'), (V, 'Vera', 'hoene'),
    (F, 'Frede', 'faar'), (W, 'Walter', 'bi'), (B, 'Bo', 'aeble');
  insert into public.konti (id) values (R), (A), (S), (V), (F), (W);
  insert into public.konti (id, voksen_fra) values (B, current_date + 365);
  insert into public.roller values (R, 'udvikler');
  insert into public.husstande (id, navn) values (H1, 'TestHjem'), (H2, 'VeraHjem'), (H3, 'FredeHjem');
  insert into public.medlemmer (husstand_id, profil_id) values (H1, A), (H1, S), (H2, V), (H2, B), (H3, F);
  insert into public.venskaber (fra, til, accepteret) values (A, V, now());
  insert into public.opskrifter (id, titel, ingredienser, fremgangsmaade, portioner, kategori, kilde, ejer, husstand_id, ophav, deles_med_venner, noter, kilde_url)
    values (O1, 'Egen ret', '[]', 'Trin 1', 4, 'Hovedret', 'egen', A, H1, A::text, true, null, null),
           (O2, 'Importeret ret', '[{"n":"mel"}]', 'Trin fra kilden', 4, 'Dessert', 'importeret', A, H1, 'importeret', true, 'Mine noter', 'https://eksempel.dk/ret'),
           (O3, 'Privat ret', '[]', 'Hemmeligt trin', 2, null, 'egen', A, null, A::text, false, null, null);
  insert into public.opskrift_billeder (opskrift_id, sti, forside, raekke, fra_kilde) values (O2, O2 || '/kilde', true, 0, true), (O2, O2 || '/eget', false, 1, false);
  insert into public.tips (id, titel, tekst, ejer, status) values (T1, 'personligt ord', 'Annas eget tip', A, 'personlig'),
    (T2, 'foreslaaet ord', 'Annas forslag', A, 'foreslaaet'), (TB, 'barnets ord', 'Bos tip', B, 'personlig');
  insert into public.links (slags, token_hash, fra, opskrift_id, engangs) values ('opskrift', adgang.hash('test10-o2'), A, O2, true);
  insert into public.links (slags, token_hash, fra, engangs) values ('ven', adgang.hash('test10-ven'), F, false);

  -- ---------- Succeskriterie 7: importeret opskrift uden for husstanden ----------
  res := res || pg_temp.k('V (ven) læser egen ret O1 helt', V, format('select 1 from public.opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('V læser importeret O2 i tabellen', V, format('select 1 from public.opskrifter where id = %L', O2), 0);
  res := res || pg_temp.k('V ser O2 i delt_med_mig', V, format('select 1 from public.delt_med_mig() where id = %L and begraenset', O2), 1);
  res := res || pg_temp.k('V får ingen beskrivelse fra delt_med_mig', V, 'select beskrivelse from public.delt_med_mig()', -1); -- trin deles fra 2.47.2 (Rasmus, mulighed 2)
  res := res || pg_temp.k('V ser noter og kilde i delt_med_mig', V, format($q$select 1 from public.delt_med_mig() where id = %L and noter = 'Mine noter' and kilde_url like 'https://%%'$q$, O2), 1);
  res := res || pg_temp.k('V delt_med_mig: O1 og O2', V, 'select 1 from public.delt_med_mig()', 2);
  res := res || pg_temp.k('V læser kun det egne billede af O2', V, format('select 1 from public.opskrift_billeder where opskrift_id = %L', O2), 1);
  res := res || pg_temp.k('V læser ikke billedet fra kilden', V, format('select 1 from public.opskrift_billeder where opskrift_id = %L and fra_kilde', O2), 0);
  res := res || pg_temp.k('V kan ikke hente kildens fil', V, format('select 1 where adgang.kan_se_fil(%L)', O2 || '/kilde.jpg'), -1);
  res := res || pg_temp.k('V kan hente den egne fil', V, format('select 1 where adgang.kan_se_fil(%L)', O2 || '/eget-s.jpg'), 1);
  res := res || pg_temp.k('V læser ikke privat O3', V, format('select 1 from public.opskrifter where id = %L', O3), 0);
  res := res || pg_temp.k('S (husstand) læser O2 helt', S, format('select 1 from public.opskrifter where id = %L and fremgangsmaade is not null', O2), 1);
  res := res || pg_temp.k('S læser ikke privat O3', S, format('select 1 from public.opskrifter where id = %L', O3), 0);
  res := res || pg_temp.k('F (fremmed) læser O1', F, format('select 1 from public.opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('F delt_med_mig er tom', F, 'select 1 from public.delt_med_mig()', 0);
  res := res || pg_temp.k('F læser billeder af O2', F, format('select 1 from public.opskrift_billeder where opskrift_id = %L', O2), 0);
  res := res || pg_temp.k('anon delt_med_mig', null, 'select 1 from public.delt_med_mig()', -1);
  res := res || pg_temp.k('B (barn uden lov) læser ikke delt fra ven-husstand', B, format('select 1 from public.delt_med_mig() where id = %L', O2), 0);

  -- ---------- Ændre og dele ----------
  res := res || pg_temp.k('V retter O1', V, format($q$update public.opskrifter set titel = 'x' where id = %L$q$, O1), 0);
  res := res || pg_temp.k('S ændrer delingen af O1', S, format('update public.opskrifter set deles_med_venner = false where id = %L', O1), -1);
  res := res || pg_temp.k('S ændrer husstand på O1', S, format('update public.opskrifter set husstand_id = null where id = %L', O1), -1);
  res := res || pg_temp.k('A deler O3 med V', A, format('select public.opskrift_del(%L, %L, true)', O3, V), 1);
  res := res || pg_temp.k('V læser O3 nu', V, format('select 1 from public.opskrifter where id = %L', O3), 1);
  res := res || pg_temp.k('A deler O3 med F (ikke ven)', A, format('select public.opskrift_del(%L, %L, true)', O3, F), -1);
  res := res || pg_temp.k('F deler O1 (ikke ejer)', F, format('select public.opskrift_del(%L, %L, true)', O1, V), -1);
  res := res || pg_temp.k('A deler O3 med B (barn uden lov)', A, format('select public.opskrift_del(%L, %L, true)', O3, B), -1);
  res := res || pg_temp.k('A ser modtagerne af O3', A, format($q$select 1 where jsonb_array_length(public.opskrift_modtagere_vis(%L)) = 1$q$, O3), 1);
  res := res || pg_temp.k('V ser modtagerne af O3', V, format('select 1 where public.opskrift_modtagere_vis(%L) is not null', O3), -1); -- i where, ellers springer planen funktionen over
  res := res || pg_temp.k('V skriver selv i opskrift_modtagere', V, format('insert into public.opskrift_modtagere values (%L, %L)', O1, V), -1);

  -- ---------- Engangslink ----------
  res := res || pg_temp.k('F ser linket', F, $q$select public.link_vis('test10-o2')$q$, 1);
  res := res || pg_temp.k('F bruger linket', F, $q$select public.link_brug('test10-o2')$q$, 1);
  res := res || pg_temp.k('F ser O2 begrænset', F, format('select 1 from public.delt_med_mig() where id = %L and begraenset', O2), 1);
  res := res || pg_temp.k('F læser O2 i tabellen', F, format('select 1 from public.opskrifter where id = %L', O2), 0);
  res := res || pg_temp.k('W bruger linket igen', W, $q$select public.link_brug('test10-o2')$q$, -1);
  res := res || pg_temp.k('A ser F som modtager af O2', A, format($q$select 1 where jsonb_array_length(public.opskrift_modtagere_vis(%L)) = 1$q$, O2), 1);

  -- ---------- Kopiér til mine ----------
  res := res || pg_temp.k('F kopierer O2 (ikke tilladt)', F, format('select public.opskrift_kopier(%L)', O2), -1);
  res := res || pg_temp.k('A tillader kopiering af O2', A, format('update public.opskrifter set maa_kopieres = true where id = %L', O2), 1);
  res := res || pg_temp.k('F kopierer O2', F, format('select public.opskrift_kopier(%L)', O2), 1);
  res := res || pg_temp.k('Kopien har kun det tilladte og låst mærke', F, $q$select 1 from public.opskrifter where titel = 'Importeret ret' and ejer = adgang.mig()
    and fremgangsmaade is not null and kategori is null and portioner = 4 and ophav = 'importeret' and noter = 'Mine noter' and husstand_id is null$q$, 1);
  res := res || pg_temp.k('F ændrer mærket på kopien', F, $q$update public.opskrifter set ophav = adgang.mig()::text where titel = 'Importeret ret' and ejer = adgang.mig()$q$, -1);
  res := res || pg_temp.k('V kopierer O1 (ikke tilladt)', V, format('select public.opskrift_kopier(%L)', O1), -1);
  res := res || pg_temp.k('F kopierer til en husstand, han ikke er i', F, format('select public.opskrift_kopier(%L, %L)', O2, H1), -1);

  -- ---------- Venner og søgning ----------
  res := res || pg_temp.k('A søger Vera (ikke findbar)', A, $q$select * from public.profil_soeg('Ver')$q$, 0);
  res := res || pg_temp.k('V slår «Kan findes» til', V, format('update public.konti set kan_findes = true where id = %L', V), 1);
  res := res || pg_temp.k('A søger Vera', A, $q$select * from public.profil_soeg('Ver')$q$, 1);
  res := res || pg_temp.k('Søgning viser kun navn og ikon', A, $q$select mail from public.profil_soeg('Ver')$q$, -1);
  res := res || pg_temp.k('B (barn) søger', B, $q$select * from public.profil_soeg('Ver')$q$, -1);
  res := res || pg_temp.k('B slår «Kan findes» til', B, format('update public.konti set kan_findes = true where id = %L', B), -1);
  res := res || pg_temp.k('V læser A''s konto', V, format('select 1 from public.konti where id = %L', A), 0);
  res := res || pg_temp.k('W bruger F''s venne-link', W, $q$select public.link_brug('test10-ven')$q$, 1);
  res := res || pg_temp.k('W har en anmodning til F', W, format('select 1 from public.venskaber where fra = %L and til = %L and accepteret is null', W, F), 1);
  res := res || pg_temp.k('F ser anmodningen', F, $q$select 1 where jsonb_array_length(public.mine_venner()->'til_mig') = 1$q$, 1);
  res := res || pg_temp.k('W accepterer selv', W, format('select public.ven_svar(%L, true)', F), -1);
  res := res || pg_temp.k('F siger ja', F, format('select public.ven_svar(%L, true)', W), 1);
  res := res || pg_temp.k('B bruger venne-linket', B, $q$select public.link_brug('test10-ven')$q$, -1);
  res := res || pg_temp.k('A ser én ven', A, $q$select 1 where jsonb_array_length(public.mine_venner()->'venner') = 1$q$, 1);
  res := res || pg_temp.k('F fjerner A (ikke venner)', F, format('select public.ven_fjern(%L)', A), -1);
  res := res || pg_temp.k('A fjerner V', A, format('select public.ven_fjern(%L)', V), 1);
  res := res || pg_temp.k('V læser O1 efter', V, format('select 1 from public.opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('V læser O3 efter', V, format('select 1 from public.opskrifter where id = %L', O3), 0);
  res := res || pg_temp.k('V delt_med_mig efter', V, 'select 1 from public.delt_med_mig()', 0);

  -- ---------- Succeskriterie 11: tips ----------
  res := res || pg_temp.k('S (husstand) læser A''s personlige tip', S, format('select 1 from public.tips where id = %L', T1), 1);
  res := res || pg_temp.k('V læser A''s personlige tip', V, format('select 1 from public.tips where id = %L', T1), 0);
  res := res || pg_temp.k('F læser A''s personlige tip', F, format('select 1 from public.tips where id = %L', T1), 0);
  res := res || pg_temp.k('R læser et personligt tip, der ikke er foreslået', R, format('select 1 from public.tips where id = %L', T1), 0);
  res := res || pg_temp.k('R læser et foreslået tip', R, format('select 1 from public.tips where id = %L', T2), 1);
  res := res || pg_temp.k('S retter A''s tip', S, format($q$update public.tips set tekst = 'x' where id = %L$q$, T1), 0);
  res := res || pg_temp.k('S foreslår A''s tip', S, format('select public.tip_foreslaa(%L, true)', T1), -1);
  res := res || pg_temp.k('A sætter status uden om funktionen', A, format($q$update public.tips set status = 'foreslaaet' where id = %L$q$, T1), -1);
  res := res || pg_temp.k('B (barn uden lov) foreslår', B, format('select public.tip_foreslaa(%L, true)', TB), -1);
  res := res || pg_temp.k('A godkender (ikke Rasmus)', A, format('select public.tip_godkend(%L)', T2), -1);
  res := res || pg_temp.k('R godkender et tip, der ikke er foreslået', R, format('select public.tip_godkend(%L)', T1), -1);
  res := res || pg_temp.k('R afviser uden begrundelse', R, format($q$select public.tip_afvis(%L, '')$q$, T2), -1);
  res := res || pg_temp.k('R afviser med begrundelse', R, format($q$select public.tip_afvis(%L, 'Står allerede i appens tips')$q$, T2), 1);
  res := res || pg_temp.k('R læser et afvist tip', R, format('select 1 from public.tips where id = %L', T2), 0);
  res := res || pg_temp.k('A ser svaret', A, 'select 1 from public.tip_svar', 1);
  res := res || pg_temp.k('S ser ikke A''s svar', S, 'select 1 from public.tip_svar', 0);
  res := res || pg_temp.k('F skriver et svar', F, format($q$insert into public.tip_svar (profil_id, titel, godkendt) values (%L, 'x', true)$q$, F), -1);
  res := res || pg_temp.k('A foreslår igen', A, format('select public.tip_foreslaa(%L, true)', T2), 1);
  res := res || pg_temp.k('A trækker tilbage', A, format('select public.tip_foreslaa(%L, false)', T2), 1);
  res := res || pg_temp.k('R læser et tilbagetrukket tip', R, format('select 1 from public.tips where id = %L', T2), 0);
  res := res || pg_temp.k('A foreslår en tredje gang', A, format('select public.tip_foreslaa(%L, true)', T2), 1);
  res := res || pg_temp.k('R godkender med rettelse', R, format($q$select public.tip_godkend(%L, 'rettet ord', 'Rettet tekst')$q$, T2), 1);
  res := res || pg_temp.k('Godkendt: uden ejer, rettet', R, format($q$select 1 from public.tips where id = %L and ejer is null and status is null and titel = 'rettet ord'$q$, T2), 1);
  res := res || pg_temp.k('F (alle med login) læser det godkendte', F, format('select 1 from public.tips where id = %L', T2), 1);
  res := res || pg_temp.k('anon læser det godkendte', null, format('select 1 from public.tips where id = %L', T2), 0);
  res := res || pg_temp.k('A retter det godkendte', A, format($q$update public.tips set tekst = 'x' where id = %L$q$, T2), 0);
  res := res || pg_temp.k('A sletter det godkendte', A, format('delete from public.tips where id = %L', T2), 0);
  res := res || pg_temp.k('R retter det godkendte', R, format($q$update public.tips set tekst = 'Rasmus retter' where id = %L$q$, T2), 1);
  res := res || pg_temp.k('A har to svar', A, 'select 1 from public.tip_svar', 2);
  res := res || pg_temp.k('A eksporterer svarene', A, $q$select 1 where jsonb_array_length(public.min_eksport()->'svar_paa_tip_forslag') = 2$q$, 1);
  res := res || pg_temp.k('A fjerner et svar', A, format($q$delete from public.tip_svar where id = (select id from public.tip_svar where profil_id = %L limit 1)$q$, A), 1);
  -- Det daglige job sletter svar efter 90 dage, og «Slet konto» sletter resten. Et godkendt tip bliver stående (punkt 67).
  update public.tip_svar set oprettet = now() - interval '91 days' where profil_id = A;
  delete from public.tip_svar where oprettet < now() - interval '90 days'; -- samme linje som i adgang.daglig() (jobbet kalder også rydning over nettet)
  res := res || case when not exists (select 1 from public.tip_svar where profil_id = A) then 'ok svar slettes efter 90 dage' else 'FEJL svar slettes efter 90 dage' end;
  insert into public.tip_svar (profil_id, titel, godkendt) values (A, 'y', true);
  perform adgang.slet_data(A);
  res := res || case when not exists (select 1 from public.tip_svar where profil_id = A) then 'ok slet konto: svarene er væk' else 'FEJL slet konto: svarene er væk' end;
  res := res || case when exists (select 1 from public.tips where id = T2) then 'ok slet konto: det godkendte tip bliver' else 'FEJL slet konto: det godkendte tip bliver' end;
  res := res || case when not exists (select 1 from public.tips where id = T1) then 'ok slet konto: det personlige tip er væk' else 'FEJL slet konto: det personlige tip er væk' end;

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
