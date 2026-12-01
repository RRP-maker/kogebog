-- Testmatrix (valg 6). Kører alle tests i én DO-blok, som altid slutter med en fejl,
-- så låsen og testdata rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Personer: R Rasmus, A voksen i H1, F fremmed (H3), V ven af A (H2), P bestemt person, B barn i H1, Q B's forælder, L låst barn.
do $test$
declare
  R uuid := 'a0000000-0000-4000-8000-000000000001'; A uuid := 'a0000000-0000-4000-8000-000000000002';
  F uuid := 'a0000000-0000-4000-8000-000000000003'; V uuid := 'a0000000-0000-4000-8000-000000000004';
  P uuid := 'a0000000-0000-4000-8000-000000000005'; B uuid := 'a0000000-0000-4000-8000-000000000006';
  Q uuid := 'a0000000-0000-4000-8000-000000000007'; L uuid := 'a0000000-0000-4000-8000-000000000008';
  H1 uuid := 'b0000000-0000-4000-8000-000000000001'; H2 uuid := 'b0000000-0000-4000-8000-000000000002';
  H3 uuid := 'b0000000-0000-4000-8000-000000000003';
  O1 uuid := 'c0000000-0000-4000-8000-000000000001'; O2 uuid := 'c0000000-0000-4000-8000-000000000002';
  O3 uuid := 'c0000000-0000-4000-8000-000000000003'; O4 uuid := 'c0000000-0000-4000-8000-000000000004';
  O5 uuid := 'c0000000-0000-4000-8000-000000000005'; O6 uuid := 'c0000000-0000-4000-8000-000000000006';
  O7 uuid := 'c0000000-0000-4000-8000-000000000007';
  TAPP uuid := 'd0000000-0000-4000-8000-000000000001'; TA uuid := 'd0000000-0000-4000-8000-000000000002';
  TF uuid := 'd0000000-0000-4000-8000-000000000003'; TFF uuid := 'd0000000-0000-4000-8000-000000000004';
  TB uuid := 'd0000000-0000-4000-8000-000000000005';
  P1 uuid := 'e0000000-0000-4000-8000-000000000001';
  X1 uuid; X2 uuid; X3 uuid; tok text; tok2 text; res text[] := '{}'; x text; lager boolean := true;
begin
  -- Hjælpere: k(navn, bruger, sql, forventet). forventet -1 = nægtet (0 rækker eller fejl). null-bruger = anon.
  execute $f$create function pg_temp.k(navn text, u uuid, q text, forvent int) returns text language plpgsql as $b$
    declare n int; fejl text := '';
    begin
      begin
        perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', case when u is null then 'anon' else 'authenticated' end)::text, true);
        execute case when u is null then 'set local role anon' else 'set local role authenticated' end;
        if q ~* '^\s*(select|with)' then execute 'select count(*) from (' || q || ') x' into n;
        else execute q; get diagnostics n = row_count; end if;
        execute 'reset role';
      exception when others then n := -1; fejl := ' – ' || sqlerrm;
      end;
      perform set_config('request.jwt.claims', '', true);
      return case when (forvent = -1 and n <= 0) or (forvent >= 0 and n = forvent) then 'ok' else 'FEJL' end
        || ' ' || navn || ' (fik ' || n || ', ventede ' || forvent || ')' || case when forvent >= 0 then fejl else '' end;
    end $b$$f$;
  execute $f$create function pg_temp.som(u uuid) returns void language plpgsql as $b$ begin
    perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated'; end $b$$f$;
  execute $f$create function pg_temp.ud() returns void language plpgsql as $b$ begin
    execute 'reset role'; perform set_config('request.jwt.claims', '', true); end $b$$f$;

  -- ---------- Opsætning (som postgres) ----------
  -- adgang.laas() er kørt i fase 7 og fjernet i fase 13.
  insert into adgang.flag values ('boern') on conflict do nothing;
  insert into auth.users (id, email, aud, role)
    select u, 'test' || i || '@kogebog.invalid', 'authenticated', 'authenticated'
    from unnest(array[R, A, F, V, P, B, Q, L]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (R, 'Rasmus T', 'kok'), (A, 'Anna', 'ko'), (F, 'Frede', 'gris'),
    (V, 'Vera', 'hane'), (P, 'Per', 'and'), (B, 'Bo', 'kylling'), (Q, 'Quinn', 'hest'), (L, 'Lis', 'lam');
  insert into public.konti (id) values (R), (A), (F), (V), (P), (Q);
  insert into public.konti (id, voksen_fra) values (B, current_date + 1500);
  insert into public.konti (id, voksen_fra, status) values (L, 'infinity', 'laast');
  insert into public.barn_tilladelser (barn_id) values (B), (L);
  insert into public.roller values (R, 'udvikler');
  insert into public.husstande (id, navn) values (H1, 'TestHjem'), (H2, 'VeraHjem'), (H3, 'FredeHjem');
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (H1, R, true), (H1, A, true), (H1, B, true),
    (H2, V, true), (H3, F, true), (H1, L, false);
  insert into public.foraeldre (barn_id, voksen_id) values (B, Q);
  insert into public.venskaber (fra, til, accepteret) values (A, V, now()), (B, V, now());
  insert into public.opskrifter (id, titel, ejer, husstand_id, ophav, kilde, deles_med_venner, maa_kopieres, fremgangsmaade) values
    (O1, 'T1', A, H1, A::text, 'egen', true, true, 'trin'), (O2, 'T2', A, null, A::text, 'egen', false, false, null),
    (O3, 'T3', A, H1, 'importeret', 'importeret', true, false, 'kildens tekst'), (O4, 'T4', B, H1, B::text, 'egen', true, false, null),
    (O5, 'T5', B, null, B::text, 'egen', false, false, null), (O6, 'T6', F, null, F::text, 'egen', false, false, null),
    (O7, 'T7', V, H2, V::text, 'egen', false, false, null);
  insert into public.opskrift_modtagere values (O6, P);
  insert into public.opskrift_billeder (opskrift_id, sti, fra_kilde) values (O3, O3 || '/b1', true), (O3, O3 || '/b2', false);
  begin
    insert into storage.objects (bucket_id, name) values ('opskrift-billeder', O3 || '/b1.jpg'), ('opskrift-billeder', O3 || '/b2.jpg');
  exception when others then lager := false; res := res || ('INFO lageret kunne ikke få testfiler: ' || sqlerrm);
  end;
  insert into public.tips (id, tekst, ejer, status) values (TAPP, 'app', null, null), (TA, 'a', A, 'personlig'),
    (TF, 'f', F, 'personlig'), (TFF, 'ff', F, 'foreslaaet'), (TB, 'b', B, 'personlig');
  insert into public.favoritter (opskrift_id, profil_id, husstand_id) values (O1, A, null), (O1, null, H1), (O5, null, H1);
  insert into public.stjerner (opskrift_id, husstand_id, profil_id, antal) values (O1, H1, A, 4);
  select id into X1 from public.ingredienser where not foreloebig order by id limit 1;
  select id into X2 from public.ingredienser where not foreloebig order by id offset 1 limit 1;
  select id into X3 from public.ingredienser where not foreloebig order by id offset 2 limit 1;
  insert into public.hjemme (ingrediens_id, husstand_id) values (X1, H1), (X2, H3);
  insert into public.indkob (tekst, husstand_id) values ('mælk', H1), ('brød', H3);
  insert into public.madplan (id, data, husstand_id) values ('h:' || H1, '{}', H1);
  insert into public.ingredienser (id, navn, navn_norm, foreloebig) values (P1, 'zz test foreløbig', 'zz test foreløbig', true);
  insert into public.ingrediens_husstande values (P1, H3);

  -- ---------- Læs ----------
  res := res || pg_temp.k('anon læser opskrift', null, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('anon læser appens tip', null, format('select 1 from tips where id = %L', TAPP), -1);
  res := res || pg_temp.k('anon læser kataloget', null, 'select 1 from ingredienser where not foreloebig limit 1', 1);
  res := res || pg_temp.k('anon læser foreløbig', null, format('select 1 from ingredienser where id = %L', P1), -1);
  res := res || pg_temp.k('anon læser layout', null, 'select 1 from tilpasning limit 1', 1);
  res := res || pg_temp.k('anon læser objekter', null, 'select 1 from objekter limit 1', 1);
  res := res || pg_temp.k('anon læser profiler', null, 'select 1 from profiler', -1);
  res := res || pg_temp.k('anon læser madplan', null, 'select 1 from madplan', -1);
  res := res || pg_temp.k('anon læser hjemme', null, 'select 1 from hjemme', -1);
  res := res || pg_temp.k('anon læser billeder', null, 'select 1 from opskrift_billeder', -1);
  res := res || pg_temp.k('anon læser favoritter', null, 'select 1 from favoritter', -1);
  res := res || pg_temp.k('anon læser værkstedets backup', null, 'select 1 from ingrediens_backup', -1);
  res := res || pg_temp.k('anon læser filer', null, 'select 1 from storage.objects where bucket_id = ''opskrift-billeder''', -1);
  res := res || pg_temp.k('F læser A''s husstandsopskrift', F, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('F læser A''s private', F, format('select 1 from opskrifter where id = %L', O2), -1);
  res := res || pg_temp.k('A læser husstandens', A, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('A læser egen private', A, format('select 1 from opskrifter where id = %L', O2), 1);
  res := res || pg_temp.k('A læser barnets i husstanden', A, format('select 1 from opskrifter where id = %L', O4), 1);
  res := res || pg_temp.k('A læser barnets private', A, format('select 1 from opskrifter where id = %L', O5), -1);
  res := res || pg_temp.k('A læser V''s husstand', A, format('select 1 from opskrifter where id = %L', O7), -1);
  res := res || pg_temp.k('R læser husstandens', R, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('R læser A''s private', R, format('select 1 from opskrifter where id = %L', O2), -1);
  res := res || pg_temp.k('R læser barnets private', R, format('select 1 from opskrifter where id = %L', O5), -1);
  res := res || pg_temp.k('V (ven) læser delt egen', V, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('V læser delt importeret i tabellen', V, format('select 1 from opskrifter where id = %L', O3), -1);
  res := res || pg_temp.k('V får importeret begrænset', V, format('select 1 from delt_med_mig() d where d.id = %L and d.begraenset', O3), 1);
  res := res || pg_temp.k('V læser barnets uden lov', V, format('select 1 from opskrifter where id = %L', O4), -1);
  res := res || pg_temp.k('P (bestemt person) læser', P, format('select 1 from opskrifter where id = %L', O6), 1);
  res := res || pg_temp.k('P læser husstandens', P, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('B læser egen i husstand', B, format('select 1 from opskrifter where id = %L', O4), 1);
  res := res || pg_temp.k('B læser egen private', B, format('select 1 from opskrifter where id = %L', O5), 1);
  res := res || pg_temp.k('B læser husstandens', B, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('B læser A''s private', B, format('select 1 from opskrifter where id = %L', O2), -1);
  res := res || pg_temp.k('Q (forælder) læser barnets private', Q, format('select 1 from opskrifter where id = %L', O5), 1);
  res := res || pg_temp.k('Q læser barnets i husstanden', Q, format('select 1 from opskrifter where id = %L', O4), 1);
  res := res || pg_temp.k('Q læser husstandens', Q, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('L (låst) læser husstandens', L, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('L læser egen profil', L, format('select 1 from profiler where id = %L', L), 1);
  res := res || pg_temp.k('L læser egen konto', L, format('select 1 from konti where id = %L', L), 1);
  res := res || pg_temp.k('V ser kun eget billede fra importeret', V, format('select 1 from opskrift_billeder where opskrift_id = %L', O3), 1);
  res := res || pg_temp.k('A ser begge billeder', A, format('select 1 from opskrift_billeder where opskrift_id = %L', O3), 2);
  res := res || pg_temp.k('F ser ingen billeder', F, format('select 1 from opskrift_billeder where opskrift_id = %L', O3), -1);
  if lager then
    res := res || pg_temp.k('V henter kun egen fil', V, format('select 1 from storage.objects where name like %L', O3 || '/%'), 1);
    res := res || pg_temp.k('A henter begge filer', A, format('select 1 from storage.objects where name like %L', O3 || '/%'), 2);
    res := res || pg_temp.k('F henter ingen filer', F, format('select 1 from storage.objects where name like %L', O3 || '/%'), -1);
  end if;
  res := res || pg_temp.k('F læser appens tip', F, format('select 1 from tips where id = %L', TAPP), 1);
  res := res || pg_temp.k('F læser A''s tip', F, format('select 1 from tips where id = %L', TA), -1);
  res := res || pg_temp.k('R læser husstandens tip', R, format('select 1 from tips where id = %L', TA), 1);
  res := res || pg_temp.k('R læser F''s personlige tip', R, format('select 1 from tips where id = %L', TF), -1);
  res := res || pg_temp.k('R læser foreslået tip', R, format('select 1 from tips where id = %L', TFF), 1);
  res := res || pg_temp.k('A læser F''s foreslåede tip', A, format('select 1 from tips where id = %L', TFF), -1);
  res := res || pg_temp.k('A læser egen favorit', A, format('select 1 from favoritter where profil_id = %L', A), 1);
  res := res || pg_temp.k('R læser A''s favorit', R, format('select 1 from favoritter where profil_id = %L', A), -1);
  res := res || pg_temp.k('R læser husstandens favorit', R, format('select 1 from favoritter where husstand_id = %L and opskrift_id = %L', H1, O1), 1);
  res := res || pg_temp.k('A læser favorit på opskrift, A ikke kan se', A, format('select 1 from favoritter where opskrift_id = %L', O5), -1);
  res := res || pg_temp.k('B læser favorit på egen opskrift', B, format('select 1 from favoritter where opskrift_id = %L', O5), 1);
  res := res || pg_temp.k('F læser H1''s favoritter', F, format('select 1 from favoritter where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('R læser A''s svar i husstanden', R, format('select 1 from stjerner where husstand_id = %L', H1), 1);
  res := res || pg_temp.k('F læser H1''s svar', F, format('select 1 from stjerner where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('A læser H1''s varer', A, format('select 1 from hjemme where husstand_id = %L', H1), 1);
  res := res || pg_temp.k('F læser H1''s varer', F, format('select 1 from hjemme where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('F læser egne varer', F, format('select 1 from hjemme where husstand_id = %L', H3), 1);
  res := res || pg_temp.k('A læser H1''s indkøb', A, format('select 1 from indkob where husstand_id = %L', H1), 1);
  res := res || pg_temp.k('F læser H1''s indkøb', F, format('select 1 from indkob where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('A læser H1''s madplan', A, format('select 1 from madplan where husstand_id = %L', H1), 1);
  res := res || pg_temp.k('F læser H1''s madplan', F, format('select 1 from madplan where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('A læser Værkstedets række i madplan', A, 'select 1 from madplan where id = ''standardfarver''', -1);
  res := res || pg_temp.k('R læser Værkstedets række i madplan', R, 'select 1 from madplan where id = ''standardfarver''', 1);
  res := res || pg_temp.k('A læser F''s foreløbige', A, format('select 1 from ingredienser where id = %L', P1), -1);
  res := res || pg_temp.k('F læser egen foreløbige', F, format('select 1 from ingredienser where id = %L', P1), 1);
  res := res || pg_temp.k('R læser foreløbige', R, format('select 1 from ingredienser where id = %L', P1), 1);
  res := res || pg_temp.k('A læser Værkstedets backup', A, 'select 1 from ingrediens_backup', -1);
  res := res || pg_temp.k('R læser Værkstedets backup', R, 'select 1 from ingrediens_backup limit 1', 1);
  res := res || pg_temp.k('A læser gennemgang', A, 'select 1 from ingrediens_gennemgang', -1);
  res := res || pg_temp.k('F læser A''s profil', F, format('select 1 from profiler where id = %L', A), -1);
  res := res || pg_temp.k('R læser A''s profil', R, format('select 1 from profiler where id = %L', A), 1);
  res := res || pg_temp.k('V (ven) læser A''s profil', V, format('select 1 from profiler where id = %L', A), 1);
  res := res || pg_temp.k('P læser ejerens profil', P, format('select 1 from profiler where id = %L', F), 1);
  res := res || pg_temp.k('P læser A''s profil', P, format('select 1 from profiler where id = %L', A), -1);
  res := res || pg_temp.k('R læser A''s konto', R, format('select 1 from konti where id = %L', A), -1);
  res := res || pg_temp.k('A læser egen konto', A, format('select 1 from konti where id = %L', A), 1);
  res := res || pg_temp.k('Q læser barnets konto', Q, format('select 1 from konti where id = %L', B), 1);
  res := res || pg_temp.k('A læser barnets konto', A, format('select 1 from konti where id = %L', B), -1);
  res := res || pg_temp.k('F læser H1''s medlemmer', F, format('select 1 from medlemmer where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('R læser H1''s medlemmer', R, format('select 1 from medlemmer where husstand_id = %L', H1), 4);
  res := res || pg_temp.k('A læser barnets tilladelser', A, format('select 1 from barn_tilladelser where barn_id = %L', B), 1);
  res := res || pg_temp.k('Q læser barnets tilladelser', Q, format('select 1 from barn_tilladelser where barn_id = %L', B), 1);
  res := res || pg_temp.k('F læser barnets tilladelser', F, format('select 1 from barn_tilladelser where barn_id = %L', B), -1);
  res := res || pg_temp.k('F læser roller', F, 'select 1 from roller', -1);
  res := res || pg_temp.k('F læser samtykker', F, 'select 1 from samtykker', -1);
  res := res || pg_temp.k('R læser loggen over egen adgang', R, 'select 1 from rasmus_adgang', -1);
  -- Fase 7: standardfarver i vaerksted, Værkstedets kode
  res := res || pg_temp.k('anon læser standardfarver', null, 'select 1 from vaerksted where noegle = ''standardfarver''', 1);
  res := res || pg_temp.k('anon læser resten af Værkstedet', null, 'select 1 from vaerksted where noegle <> ''standardfarver''', -1);
  res := res || pg_temp.k('A retter standardfarver', A, 'update vaerksted set opdateret = now() where noegle = ''standardfarver''', -1);
  res := res || pg_temp.k('anon retter standardfarver', null, 'update vaerksted set opdateret = now() where noegle = ''standardfarver''', -1);
  res := res || pg_temp.k('R retter standardfarver', R, 'update vaerksted set opdateret = opdateret where noegle = ''standardfarver''', 1);
  res := res || pg_temp.k('A læser Værkstedets kode', A, 'select 1 from madplan where id = ''vaerksted-kode''', -1);

  -- ---------- Skriv ----------
  res := res || pg_temp.k('F retter A''s opskrift', F, format('update opskrifter set titel = ''x'' where id = %L', O1), -1);
  res := res || pg_temp.k('V (ven) retter delt opskrift', V, format('update opskrifter set titel = ''x'' where id = %L', O1), -1);
  res := res || pg_temp.k('Q retter barnets opskrift', Q, format('update opskrifter set titel = ''x'' where id = %L', O5), -1);
  res := res || pg_temp.k('A retter egen', A, format('update opskrifter set titel = ''T1a'' where id = %L', O1), 1);
  res := res || pg_temp.k('R retter husstandens', R, format('update opskrifter set titel = ''T1r'' where id = %L', O1), 1);
  res := res || pg_temp.k('B retter egen', B, format('update opskrifter set titel = ''T5b'' where id = %L', O5), 1);
  res := res || pg_temp.k('R ændrer delingen på A''s', R, format('update opskrifter set husstand_id = null where id = %L', O1), -1);
  res := res || pg_temp.k('A skifter ejer direkte', A, format('update opskrifter set ejer = %L where id = %L', R, O1), -1);
  res := res || pg_temp.k('A ændrer mærket', A, format('update opskrifter set ophav = ''importeret'' where id = %L', O1), -1);
  res := res || pg_temp.k('A retter kilde (ignoreres)', A, format('update opskrifter set kilde = ''egen'' where id = %L', O3), 1);
  res := res || pg_temp.k('… kilde står fast', A, format('select 1 from opskrifter where id = %L and kilde = ''importeret''', O3), 1);
  res := res || pg_temp.k('A slår deling med venner fra', A, format('update opskrifter set deles_med_venner = false where id = %L', O1), 1);
  res := res || pg_temp.k('… V kan ikke se den', V, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('A slår deling til igen', A, format('update opskrifter set deles_med_venner = true where id = %L', O1), 1);
  res := res || pg_temp.k('A opretter i fremmed husstand', A, format('insert into opskrifter (titel, husstand_id) values (''x'', %L)', H3), -1);
  res := res || pg_temp.k('A opretter i husstand', A, format('insert into opskrifter (titel, husstand_id, kilde) values (''Ny A'', %L, ''egen'')', H1), 1);
  res := res || pg_temp.k('… ejer og mærke sat af databasen', A, format('select 1 from opskrifter where titel = ''Ny A'' and ejer = %L and ophav = %L', A, A::text), 1);
  res := res || pg_temp.k('A importerer', A, 'insert into opskrifter (titel, kilde) values (''Imp A'', ''importeret'')', 1);
  res := res || pg_temp.k('… mærket importeret', A, 'select 1 from opskrifter where titel = ''Imp A'' and ophav = ''importeret''', 1);
  res := res || pg_temp.k('A forfalsker ejer ved oprettelse', A, format('insert into opskrifter (titel, ejer, ophav) values (''Falsk'', %L, %L)', F, F::text), 1);
  res := res || pg_temp.k('… ejeren er stadig A', A, format('select 1 from opskrifter where titel = ''Falsk'' and ejer = %L and ophav = %L', A, A::text), 1);
  res := res || pg_temp.k('B opretter delt med venner uden lov', B, 'insert into opskrifter (titel, deles_med_venner) values (''x'', true)', -1);
  res := res || pg_temp.k('F sletter A''s', F, format('delete from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('R sletter A''s i husstanden', R, format('delete from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('anon opretter opskrift', null, 'insert into opskrifter (titel) values (''x'')', -1);
  res := res || pg_temp.k('anon retter layout', null, 'update tilpasning set farve = farve', -1);
  res := res || pg_temp.k('anon opretter vare', null, format('insert into hjemme (ingrediens_id) values (%L)', X3), -1);
  res := res || pg_temp.k('anon sletter opskrifter', null, 'delete from opskrifter', -1);
  res := res || pg_temp.k('F retter appens tip', F, format('update tips set tekst = ''x'' where id = %L', TAPP), -1);
  res := res || pg_temp.k('R retter appens tip', R, format('update tips set tekst = ''app2'' where id = %L', TAPP), 1);
  res := res || pg_temp.k('A sætter status direkte', A, format('update tips set status = ''foreslaaet'' where id = %L', TA), -1);
  res := res || pg_temp.k('A retter eget tip', A, format('update tips set tekst = ''a2'' where id = %L', TA), 1);
  res := res || pg_temp.k('R retter A''s tip', R, format('update tips set tekst = ''x'' where id = %L', TA), -1);
  res := res || pg_temp.k('F opretter tip', F, 'insert into tips (tekst) values (''F ny'')', 1);
  res := res || pg_temp.k('… personligt med ejer', F, format('select 1 from tips where tekst = ''F ny'' and ejer = %L and status = ''personlig''', F), 1);
  res := res || pg_temp.k('R sletter F''s tip', R, format('delete from tips where id = %L', TF), -1);
  res := res || pg_temp.k('A favorit i fremmed husstand', A, format('insert into favoritter (opskrift_id, husstand_id) values (%L, %L)', O1, H3), -1);
  res := res || pg_temp.k('A egen favorit', A, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O2, A), 1);
  res := res || pg_temp.k('F favorit på opskrift, F ikke ser', F, format('insert into favoritter (opskrift_id, profil_id) values (%L, %L)', O1, F), -1);
  res := res || pg_temp.k('R retter A''s svar', R, format('update stjerner set antal = 1 where husstand_id = %L', H1), -1);
  res := res || pg_temp.k('R svarer selv', R, format('insert into stjerner (opskrift_id, husstand_id, antal) values (%L, %L, 5)', O1, H1), 1);
  res := res || pg_temp.k('R svarer i A''s navn', R, format('insert into stjerner (opskrift_id, husstand_id, profil_id, antal) values (%L, %L, %L, 5)', O1, H1, A), -1);
  res := res || pg_temp.k('A vare i fremmed husstand', A, format('insert into hjemme (ingrediens_id, husstand_id) values (%L, %L)', X3, H3), -1);
  res := res || pg_temp.k('A vare i husstand', A, format('insert into hjemme (ingrediens_id, husstand_id) values (%L, %L)', X3, H1), 1);
  res := res || pg_temp.k('A skriver i kataloget', A, 'insert into ingredienser (navn, navn_norm) values (''zz a'', ''zz a'')', -1);
  res := res || pg_temp.k('R skriver i kataloget', R, 'insert into ingredienser (navn, navn_norm) values (''zz r'', ''zz r'')', 1);
  res := res || pg_temp.k('A retter layout', A, 'update tilpasning set farve = farve', -1);
  res := res || pg_temp.k('R retter layout', R, 'update tilpasning set farve = farve where noegle = (select min(noegle) from tilpasning)', 1);
  res := res || pg_temp.k('A opretter ingrediens gennem funktionen', A, 'select ingrediens_opret(''{"nye":[{"navn":"zz a ny"}]}'')', 1);
  res := res || pg_temp.k('… den er foreløbig', A, 'select 1 from ingredienser where navn_norm = ''zz a ny'' and foreloebig', 1);
  res := res || pg_temp.k('… R ser den', R, 'select 1 from ingredienser where navn_norm = ''zz a ny''', 1);
  res := res || pg_temp.k('… F ser den ikke', F, 'select 1 from ingredienser where navn_norm = ''zz a ny''', -1);
  res := res || pg_temp.k('F skriver samme navn og får den knyttet', F, 'select ingrediens_opret(''{"nye":[{"navn":"zz a ny"}]}'')', 1);
  res := res || pg_temp.k('… nu ser F den', F, 'select 1 from ingredienser where navn_norm = ''zz a ny''', 1);
  res := res || pg_temp.k('A melder til gennemgang', A, 'insert into ingrediens_gennemgang (slags, tekst) values (''ny'', ''zz a ny'')', 1);
  res := res || pg_temp.k('A bruger ingrediens_ret', A, 'select ingrediens_ret(''{}'')', -1);
  res := res || pg_temp.k('A bruger ingrediens_regel_slet', A, format('select ingrediens_regel_slet(%L, 1)', gen_random_uuid()), -1);
  res := res || pg_temp.k('R bruger ingrediens_regel_slet', R, format('select ingrediens_regel_slet(%L, 1)', gen_random_uuid()), 1);
  res := res || pg_temp.k('anon bruger ingrediens_opret', null, 'select ingrediens_opret(''{"nye":[]}'')', -1);
  res := res || pg_temp.k('A skriver i Værkstedet', A, 'insert into vaerksted (noegle) values (''x'')', -1);
  res := res || pg_temp.k('R skriver i Værkstedet', R, 'insert into vaerksted (noegle) values (''x'')', 1);
  res := res || pg_temp.k('A ændrer egen status', A, format('update konti set status = ''pause'' where id = %L', A), -1);
  res := res || pg_temp.k('B gør sig selv voksen', B, format('update konti set voksen_fra = null where id = %L', B), -1);
  res := res || pg_temp.k('A kan findes', A, format('update konti set kan_findes = true where id = %L', A), 1);
  res := res || pg_temp.k('B kan findes uden lov', B, format('update konti set kan_findes = true where id = %L', B), -1);
  res := res || pg_temp.k('Q retter barnets konto direkte', Q, format('update konti set status = ''aktiv'' where id = %L', B), -1);
  res := res || pg_temp.k('A retter eget navn', A, format('update profiler set navn = ''Anne'' where id = %L', A), 1);
  res := res || pg_temp.k('A retter F''s navn', A, format('update profiler set navn = ''x'' where id = %L', F), -1);
  res := res || pg_temp.k('A giver sig selv rollen', A, format('insert into roller values (%L, ''udvikler'')', A), -1);
  res := res || pg_temp.k('A melder sig ind direkte', A, format('insert into medlemmer (husstand_id, profil_id) values (%L, %L)', H3, A), -1);
  res := res || pg_temp.k('A gør sig til forælder', A, format('insert into foraeldre (barn_id, voksen_id) values (%L, %L)', B, A), -1);
  res := res || pg_temp.k('A giver barnet lov direkte', A, format('update barn_tilladelser set dele_ude = true where barn_id = %L', B), -1);
  res := res || pg_temp.k('A må rette fil i egen opskrift', A, format('select 1 where adgang.kan_rette_fil(%L)', O1 || '/x.jpg'), 1);
  res := res || pg_temp.k('F må ikke rette fil', F, format('select 1 where adgang.kan_rette_fil(%L)', O1 || '/x.jpg'), -1);

  -- ---------- Låste funktioner ----------
  res := res || pg_temp.k('B foreslår tip uden lov', B, format('select tip_foreslaa(%L, true)', TB), -1);
  res := res || pg_temp.k('A godkender tip', A, format('select tip_godkend(%L)', TFF), -1);
  res := res || pg_temp.k('R godkender foreslået tip', R, format('select tip_godkend(%L)', TFF), 1);
  res := res || pg_temp.k('… det er appens uden navn', F, format('select 1 from tips where id = %L and ejer is null', TFF), 1);
  res := res || pg_temp.k('R afviser ikke-foreslået', R, format('select tip_afvis(%L)', TA), -1);
  res := res || pg_temp.k('F foreslår eget tip', F, format('select tip_foreslaa(%L, true)', TF), 1);
  res := res || pg_temp.k('… R kan læse det', R, format('select 1 from tips where id = %L', TF), 1);
  res := res || pg_temp.k('F trækker forslaget tilbage', F, format('select tip_foreslaa(%L, false)', TF), 1);
  res := res || pg_temp.k('… R kan ikke læse det', R, format('select 1 from tips where id = %L', TF), -1);
  res := res || pg_temp.k('B laver invitation (der er voksne)', B, format('select link_opret(''husstand'', %L)', H1), -1);
  res := res || pg_temp.k('F laver invitation til H1', F, format('select link_opret(''husstand'', %L)', H1), -1);
  res := res || pg_temp.k('F deler A''s opskrift med link', F, format('select link_opret(''opskrift'', null, %L)', O1), -1);
  res := res || pg_temp.k('A laver samtykkelink (voksen)', A, 'select link_opret(''samtykke'')', -1);
  begin
    perform pg_temp.som(A); tok := public.link_opret('husstand', H1); perform pg_temp.ud();
    perform pg_temp.som(L); tok2 := public.link_opret('samtykke'); perform pg_temp.ud();
  exception when others then res := res || ('FEJL links kunne ikke laves: ' || sqlerrm);
  end;
  res := res || pg_temp.k('P bruger invitationen', P, format('select link_brug(%L)', tok), 1);
  res := res || pg_temp.k('… P ser H1''s varer', P, format('select 1 from hjemme where husstand_id = %L', H1), 2);
  res := res || pg_temp.k('anon bruger invitationen', null, format('select link_brug(%L)', tok), -1);
  res := res || pg_temp.k('B godkender L (barn)', B, format('select barn_godkend(%L, true, 6, %s, ''v1'')', tok2, extract(year from current_date)::int - 10), -1);
  res := res || pg_temp.k('Q ser barnet bag linket', Q, format('select 1 from link_vis(%L) v where v->''fra''->>''navn'' = ''Lis''', tok2), 1);
  res := res || pg_temp.k('Q godkender uden forældremyndighed', Q, format('select barn_godkend(%L, false, 6, %s, ''v1'')', tok2, extract(year from current_date)::int - 10), -1);
  res := res || pg_temp.k('Q godkender et barn på 15', Q, format('select barn_godkend(%L, true, 1, %s, ''v1'')', tok2, extract(year from current_date)::int - 16), -1);
  res := res || pg_temp.k('Q godkender L', Q, format('select barn_godkend(%L, true, 6, %s, ''v1'')', tok2, extract(year from current_date)::int - 10), 1);
  res := res || pg_temp.k('… L er aktiv med 15-årsdato', Q, format('select 1 from konti where id = %L and status = ''aktiv'' and voksen_fra = %L', L,
    (make_date(extract(year from current_date)::int + 5, 7, 1))), 1);
  res := res || pg_temp.k('… samtykket er gemt med version', Q, format('select 1 from samtykker where barn_id = %L and tekst_version = ''v1''', L), 1);
  res := res || pg_temp.k('Q bruger linket igen', Q, format('select barn_godkend(%L, true, 6, %s, ''v1'')', tok2, extract(year from current_date)::int - 10), -1);
  res := res || pg_temp.k('… L venter stadig på H1', L, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('A godkender L''s husstand (ikke forælder)', A, format('select barn_husstand_godkend(%L, %L)', L, H1), -1);
  res := res || pg_temp.k('Q siger ja til L''s husstand', Q, format('select barn_husstand_godkend(%L, %L)', L, H1), 1);
  res := res || pg_temp.k('… L ser husstandens', L, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('F giver B lov', F, format('select barn_tilladelse(%L, ''dele_ude'', true)', B), -1);
  res := res || pg_temp.k('A (voksen i H1) giver B lov at dele', A, format('select barn_tilladelse(%L, ''dele_ude'', true)', B), 1);
  res := res || pg_temp.k('… V ser stadig ikke B''s (B må ikke have venner)', V, format('select 1 from opskrifter where id = %L', O4), -1);
  res := res || pg_temp.k('Q giver B lov at have venner', Q, format('select barn_tilladelse(%L, ''venner'', true)', B), 1);
  res := res || pg_temp.k('… nu ser V B''s delte', V, format('select 1 from opskrifter where id = %L', O4), 1);
  res := res || pg_temp.k('Q trækker samtykket tilbage', Q, format('select samtykke_traek(%L)', B), 1);
  res := res || pg_temp.k('… B kan intet på pause', B, format('select 1 from opskrifter where id = %L', O4), -1);
  res := res || pg_temp.k('… B kan ikke oprette', B, 'insert into opskrifter (titel) values (''x'')', -1);
  res := res || pg_temp.k('Q giver samtykket igen', Q, format('select samtykke_igen(%L, ''v1'')', B), 1);
  res := res || pg_temp.k('… B kan igen', B, format('select 1 from opskrifter where id = %L', O4), 1);
  res := res || pg_temp.k('Q tilføjer A som forælder', Q, format('select foraelder_tilfoej(%L, %L)', B, A), 1);
  res := res || pg_temp.k('… A ser barnets private', A, format('select 1 from opskrifter where id = %L', O5), 1);
  res := res || pg_temp.k('F tilføjer sig som forælder', F, format('select foraelder_tilfoej(%L, %L)', B, F), -1);
  res := res || pg_temp.k('F søger uden at nogen kan findes', F, 'select 1 from profil_soeg(''Ve'')', -1);
  res := res || pg_temp.k('V kan findes', V, format('update konti set kan_findes = true where id = %L', V), 1);
  res := res || pg_temp.k('F søger og finder V', F, 'select 1 from profil_soeg(''Ve'')', 1);
  res := res || pg_temp.k('… søgningen viser ikke mail eller konto', F, 'select 1 from profil_soeg(''Ve'') s where s.navn = ''Vera''', 1);
  res := res || pg_temp.k('F søger med ét bogstav', F, 'select 1 from profil_soeg(''V'')', -1);
  res := res || pg_temp.k('F sender venneanmodning', F, format('select ven_anmod(%L)', V), 1);
  res := res || pg_temp.k('F accepterer sin egen', F, format('select ven_svar(%L, true)', V), -1);
  res := res || pg_temp.k('V accepterer', V, format('select ven_svar(%L, true)', F), 1);
  res := res || pg_temp.k('A overdrager til R i husstanden', A, format('select opskrift_overdrag(%L, %L)', O2, R), 1);
  res := res || pg_temp.k('… R ejer den', R, format('select 1 from opskrifter where id = %L and ejer = %L', O2, R), 1);
  res := res || pg_temp.k('… A ser den ikke mere', A, format('select 1 from opskrifter where id = %L', O2), -1);
  res := res || pg_temp.k('A overdrager R''s opskrift', A, format('select opskrift_overdrag(%L, %L)', O2, A), -1);
  res := res || pg_temp.k('F tilbyder P sin opskrift', F, format('select opskrift_overdrag(%L, %L)', O6, P), 1);
  res := res || pg_temp.k('… P ser tilbuddet', P, format('select 1 from delt_med_mig() d where d.id = %L', O6), 1);
  res := res || pg_temp.k('V svarer på P''s tilbud', V, format('select overdragelse_svar(%L, true)', O6), -1);
  res := res || pg_temp.k('P siger ja', P, format('select overdragelse_svar(%L, true)', O6), 1);
  res := res || pg_temp.k('… P ejer den, mærket er F''s', P, format('select 1 from opskrifter where id = %L and ejer = %L and ophav = %L', O6, P, F::text), 1);
  res := res || pg_temp.k('… F ser den ikke mere', F, format('select 1 from opskrifter where id = %L', O6), -1);
  res := res || pg_temp.k('V kopierer A''s delte (må kopieres)', V, format('select opskrift_kopier(%L, %L)', O1, H2), 1);
  res := res || pg_temp.k('… kopien er V''s med A''s mærke', V, format('select 1 from opskrifter where ejer = %L and ophav = %L', V, A::text), 1);
  res := res || pg_temp.k('V ændrer mærket på kopien', V, format('update opskrifter set ophav = %L where ejer = %L and ophav = %L', V::text, V, A::text), -1);
  res := res || pg_temp.k('V kopierer importeret (ikke tilladt)', V, format('select opskrift_kopier(%L, %L)', O3, H2), -1);
  -- Fase 6: navn, mine husstande, sletning (A og R er voksne i H1, B er barn)
  res := res || pg_temp.k('B omdøber H1 (der er voksne)', B, format('update husstande set navn = ''x'' where id = %L', H1), -1);
  res := res || pg_temp.k('F omdøber H1', F, format('update husstande set navn = ''x'' where id = %L', H1), -1);
  res := res || pg_temp.k('A omdøber H1', A, format('update husstande set navn = ''TestHjem'' where id = %L', H1), 1);
  res := res || pg_temp.k('A ser H1 med medlemmer', A, format('select 1 from jsonb_array_elements(mine_husstande()) e where e->>''id'' = %L and jsonb_array_length(e->''medlemmer'') >= 3 and (e->>''styrer'')::boolean', H1), 1);
  res := res || pg_temp.k('B ser H1, men styrer den ikke', B, format('select 1 from jsonb_array_elements(mine_husstande()) e where e->>''id'' = %L and not (e->>''styrer'')::boolean', H1), 1);
  res := res || pg_temp.k('F ser ikke H1', F, format('select 1 from jsonb_array_elements(mine_husstande()) e where e->>''id'' = %L', H1), -1);
  res := res || pg_temp.k('anon kalder mine_husstande', null, 'select 1 from jsonb_array_elements(mine_husstande())', -1);
  res := res || pg_temp.k('F sletter H1', F, format('select husstand_slet(%L)', H1), -1);
  res := res || pg_temp.k('A sletter H1 (andre er med)', A, format('select husstand_slet(%L)', H1), -1);
  res := res || pg_temp.k('A forlader H1', A, format('select husstand_forlad(%L)', H1), 1);
  res := res || pg_temp.k('… R ser ikke A''s opskrift mere', R, format('select 1 from opskrifter where id = %L', O1), -1);
  res := res || pg_temp.k('… A har den stadig', A, format('select 1 from opskrifter where id = %L', O1), 1);
  res := res || pg_temp.k('… A har kopi af varerne', A, format('select 1 from hjemme where husstand_id <> %L', H1), 2);
  res := res || pg_temp.k('… husstanden beholder varerne', R, format('select 1 from hjemme where husstand_id = %L', H1), 2);
  if (select count(*) from public.stjerner where husstand_id = H1 and opskrift_id = O1 and profil_id is null) = 1 then res := res || 'ok A''s svar står uden navn'::text;
  else res := res || 'FEJL A''s svar står ikke uden navn'::text; end if;
  res := res || pg_temp.k('… og ses ikke, når opskriften er væk fra husstanden', R, format('select 1 from stjerner where husstand_id = %L and opskrift_id = %L', H1, O1), -1);
  res := res || pg_temp.k('R fjerner P', R, format('select medlem_fjern(%L, %L)', H1, P), 1);
  res := res || pg_temp.k('R (sidste voksne) forlader uden at vælge', R, format('select husstand_forlad(%L)', H1), -1);
  res := res || pg_temp.k('R forlader og beholder til børnene', R, format('select husstand_forlad(%L, null, false)', H1), 1);
  res := res || pg_temp.k('… B har stadig husstanden', B, format('select 1 from hjemme where husstand_id = %L', H1), 2);
  res := res || pg_temp.k('F sletter B''s konto', F, format('select konto_slet(%L)', B), -1);
  res := res || pg_temp.k('Q sletter B''s konto', Q, format('select konto_slet(%L)', B), 1);
  res := res || pg_temp.k('… B kan intet', B, 'select 1 from tips', -1);
  res := res || pg_temp.k('… B''s opskrifter er væk', Q, format('select 1 from opskrifter where ejer = %L', B), -1);
  res := res || pg_temp.k('F sletter sin konto', F, 'select konto_slet()', 1);
  res := res || pg_temp.k('… F kan intet', F, 'select 1 from tips', -1);
  res := res || pg_temp.k('… F''s godkendte tip bliver', R, format('select 1 from tips where id = %L', TFF), 1);
  if exists (select 1 from public.tips where id = TF) or exists (select 1 from public.medlemmer where profil_id = F) then
    res := res || 'FEJL F''s tip eller medlemskab findes stadig'::text;
  else res := res || 'ok F''s data er væk'::text; end if;

  res := res || pg_temp.k('V sletter H2 (alene)', V, format('select husstand_slet(%L)', H2), 1);
  if exists (select 1 from public.husstande where id = H2) or (select husstand_id from public.opskrifter where id = O7) is not null then
    res := res || 'FEJL H2 findes stadig, eller V''s opskrift er ikke privat'::text;
  else res := res || 'ok H2 er væk, og V''s opskrift er privat'::text; end if;

  -- ---------- Resultat ----------
  raise exception 'RESULTAT % ok, % fejl%', (select count(*) from unnest(res) s where s like 'ok%'),
    (select count(*) from unnest(res) s where s like 'FEJL%'),
    coalesce(E'\n' || (select string_agg(s, E'\n') from unnest(res) s where s not like 'ok%'), '');
end $test$;
