-- Testmatrix for fase 13 (Publicér, 2.62.0). Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage.
-- Personer: A og B voksne i H1 (A ejer), C barn med lov til at dele ude, P voksen på pause (art. 23), F en fremmed. null = uden login.
-- O1 A's egen (to billeder: eget og fra kilden), O2 A's importerede, O3 C's egen, O4 P's egen, O5 og O6 A's nye.
do $test$
declare
  A uuid := 'a1600000-0000-4000-8000-000000000001'; B uuid := 'a1600000-0000-4000-8000-000000000002';
  C uuid := 'a1600000-0000-4000-8000-000000000003'; P uuid := 'a1600000-0000-4000-8000-000000000004';
  F uuid := 'a1600000-0000-4000-8000-000000000005';
  H1 uuid := 'b1600000-0000-4000-8000-000000000001';
  O1 uuid := 'c1600000-0000-4000-8000-000000000001'; O2 uuid := 'c1600000-0000-4000-8000-000000000002';
  O3 uuid := 'c1600000-0000-4000-8000-000000000003'; O4 uuid := 'c1600000-0000-4000-8000-000000000004';
  O5 uuid := 'c1600000-0000-4000-8000-000000000005'; O6 uuid := 'c1600000-0000-4000-8000-000000000006';
  res text[] := '{}'; x text;
begin
  -- MIGRATION (tørkørsel: migrationen sættes ind her, før den er lagt på)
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
    select u, 'test16-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[A, B, C, P, F]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (A, 'Anna', 'ko'), (B, 'Bo', 'gris'), (C, 'Cille', 'kylling'), (P, 'Per', 'faar'), (F, 'Frede', 'ged');
  insert into public.konti (id) values (A), (B), (F);
  insert into public.konti (id, voksen_fra) values (C, current_date + 365);
  insert into public.konti (id, deling_stop_til) values (P, now() + interval '10 days');
  insert into public.barn_tilladelser (barn_id, dele_ude, venner, modtage_ude) values (C, true, true, true);
  insert into public.husstande (id, navn) values (H1, 'Hjem16');
  insert into public.medlemmer (husstand_id, profil_id, godkendt) values (H1, A, true), (H1, B, true);
  insert into public.opskrifter (id, titel, ingredienser, kilde, ejer, husstand_id, ophav) values
    (O1, 'Egen16', '[]', 'egen', A, H1, A::text), (O2, 'Importeret16', '[]', 'importeret', A, H1, 'importeret'),
    (O3, 'Barn16', '[]', 'egen', C, null, C::text), (O4, 'Pause16', '[]', 'egen', P, null, P::text);
  insert into public.opskrift_billeder (opskrift_id, sti, forside, raekke, fra_kilde) values
    (O1, O1 || '/eget', true, 0, false), (O1, O1 || '/kilde', false, 1, true);
  insert into storage.objects (bucket_id, name) values ('opskrift-billeder', O1 || '/eget.jpg'), ('opskrift-billeder', O1 || '/eget-s.jpg'), ('opskrift-billeder', O1 || '/kilde.jpg');

  -- Aldrig forvalgt
  res := res || pg_temp.t('ny opskrift er ikke publiceret', (select publiceret is null and vis_navn from public.opskrifter where id = O1));
  res := res || pg_temp.k('uden login: upubliceret kan ikke læses', null, format('select 1 where public.publiceret_vis(%L) is not null', O1), 0);
  res := res || pg_temp.k('uden login: billedet til en upubliceret', null, format('select 1 from storage.objects where name = %L', O1 || '/eget.jpg'), 0);

  -- Ejeren publicerer. Tidspunktet sættes af databasen
  res := res || pg_temp.k('B (husstand, ikke ejer) publicerer O1', B, format('update opskrifter set publiceret = now() where id = %L', O1), -1);
  res := res || pg_temp.k('A publicerer O1', A, format('update opskrifter set publiceret = %L where id = %L', '2000-01-01', O1), 1);
  res := res || pg_temp.t('tidspunktet er databasens', (select publiceret > now() - interval '1 minute' from public.opskrifter where id = O1));
  res := res || pg_temp.k('B ændrer titlen (publiceret står)', B, format('update opskrifter set titel = ''Egen16b'' where id = %L', O1), 1);
  res := res || pg_temp.t('… stadig publiceret', (select publiceret is not null from public.opskrifter where id = O1));

  -- Uden login: kun det publicerede, og kun gennem funktionen
  res := res || pg_temp.k('uden login: O1 kan læses', null, format('select 1 where public.publiceret_vis(%L) is not null', O1), 1);
  res := res || pg_temp.k('uden login: tabellen giver intet', null, 'select 1 from opskrifter', -1);
  res := res || pg_temp.k('uden login: kan ikke rette', null, format('update opskrifter set titel = ''x'' where id = %L', O1), -1);
  res := res || pg_temp.k('uden login: O2 (importeret, ikke publiceret)', null, format('select 1 where public.publiceret_vis(%L) is not null', O2), 0);
  res := res || pg_temp.t('ingen id''er eller kilde i svaret', not (public.publiceret_vis(O1) ?| array['ejer', 'husstand_id', 'ophav', 'kilde_url', 'deles_med_venner']));
  res := res || pg_temp.t('navnet vises som standard', public.publiceret_vis(O1) ->> 'navn' = 'Anna');
  res := res || pg_temp.t('kun det egne billede i svaret', jsonb_array_length(public.publiceret_vis(O1) -> 'billeder') = 1
    and public.publiceret_vis(O1) -> 'billeder' -> 0 ->> 'sti' = O1 || '/eget');
  res := res || pg_temp.k('uden login: eget billede (stort og lille)', null, format('select 1 from storage.objects where name in (%L, %L)', O1 || '/eget.jpg', O1 || '/eget-s.jpg'), 2);
  res := res || pg_temp.k('uden login: billede fra kilden aldrig', null, format('select 1 from storage.objects where name = %L', O1 || '/kilde.jpg'), 0);
  res := res || pg_temp.k('F (fremmed) læser O1', F, format('select 1 where public.publiceret_vis(%L) is not null', O1), 1);
  res := res || pg_temp.k('F ser eget billede', F, format('select 1 from storage.objects where name = %L', O1 || '/eget.jpg'), 1);
  res := res || pg_temp.k('F ser ikke billedet fra kilden', F, format('select 1 from storage.objects where name = %L', O1 || '/kilde.jpg'), 0);
  res := res || pg_temp.k('F ser ikke rækken i tabellen', F, format('select 1 from opskrifter where id = %L', O1), 0);
  res := res || pg_temp.k('A skjuler sit navn', A, format('update opskrifter set vis_navn = false where id = %L', O1), 1);
  res := res || pg_temp.t('… navnet er væk', public.publiceret_vis(O1) ->> 'navn' is null);

  -- Hvem kan ikke publicere
  res := res || pg_temp.k('A publicerer en importeret', A, format('update opskrifter set publiceret = now() where id = %L', O2), -1);
  res := res || pg_temp.k('C (barn med lov til at dele ude) publicerer', C, format('update opskrifter set publiceret = now() where id = %L', O3), -1);
  res := res || pg_temp.k('C opretter en publiceret', C, format('insert into opskrifter (titel, ejer, kilde, publiceret) values (''Barn2'', %L, ''egen'', now())', C), -1);
  res := res || pg_temp.k('P (på pause) publicerer en ny', P, format('update opskrifter set publiceret = now() where id = %L', O4), -1);
  update public.opskrifter set publiceret = now() where id = O4; -- publiceret før pausen
  res := res || pg_temp.k('uden login: P''s opskrift står under pausen', null, format('select 1 where public.publiceret_vis(%L) is not null', O4), 1);
  update public.konti set status = 'laast' where id = P;
  res := res || pg_temp.k('uden login: P''s opskrift står, når kontoen er låst', null, format('select 1 where public.publiceret_vis(%L) is not null', O4), 1);

  -- Gem, kopiér og anmeld (logget ind)
  res := res || pg_temp.k('uden login: kan ikke gemme', null, format('select public.gem_publiceret(%L)', O1), -1);
  res := res || pg_temp.k('F gemmer O1', F, format('select 1 where public.gem_publiceret(%L)', O1), 1);
  res := res || pg_temp.k('F gemmer O2 (ikke publiceret)', F, format('select public.gem_publiceret(%L)', O2), -1);
  res := res || pg_temp.k('F kan ikke skrive i gemte selv', F, format('insert into gemte (profil_id, opskrift_id, titel) values (%L, %L, ''x'')', F, O2), -1);
  res := res || pg_temp.k('F ser sit gemte', F, 'select 1 from gemte', 1);
  res := res || pg_temp.k('B ser ikke F''s gemte', B, 'select 1 from gemte', 0);
  res := res || pg_temp.k('publiceret_vis siger gemt til F', F, format('select 1 where (public.publiceret_vis(%L) ->> ''gemt'')::boolean', O1), 1);
  res := res || pg_temp.k('F kopierer uden lov', F, format('select public.opskrift_kopier(%L)', O1), -1);
  res := res || pg_temp.k('A tillader kopiering', A, format('update opskrifter set maa_kopieres = true where id = %L', O1), 1);
  res := res || pg_temp.k('F kopierer O1', F, format('select 1 where public.opskrift_kopier(%L) is not null', O1), 1);
  res := res || pg_temp.k('F anmelder O1', F, format('select public.anmeld(''opskrift'', %L, ''andet'', ''Det her er en test af anmeld.'', true)', O1), 1);

  -- Forsvinder: fjernet af Rasmus, trukket tilbage, slettet. Dem, der har gemt den, får besked
  res := res || pg_temp.k('A opretter O5 publiceret', A, format('insert into opskrifter (id, titel, ejer, kilde, publiceret) values (%L, ''Ny16'', %L, ''egen'', now())', O5, A), 1);
  res := res || pg_temp.k('F gemmer O5', F, format('select public.gem_publiceret(%L)', O5), 1);
  update public.opskrifter set fjernet = now() where id = O5;
  res := res || pg_temp.k('uden login: fjernet O5 vises ikke', null, format('select 1 where public.publiceret_vis(%L) is not null', O5), 0);
  res := res || pg_temp.t('F får besked: fjernet', exists (select 1 from public.gemte where profil_id = F and opskrift_id = O5 and grund = 'fjernet'));
  res := res || pg_temp.k('B trækker O1 tilbage (ikke ejer)', B, format('update opskrifter set publiceret = null where id = %L', O1), -1);
  res := res || pg_temp.k('A trækker O1 tilbage', A, format('update opskrifter set publiceret = null where id = %L', O1), 1);
  res := res || pg_temp.k('uden login: O1 efter tilbagetrækning', null, format('select 1 where public.publiceret_vis(%L) is not null', O1), 0);
  res := res || pg_temp.k('uden login: billedet efter tilbagetrækning', null, format('select 1 from storage.objects where name = %L', O1 || '/eget.jpg'), 0);
  res := res || pg_temp.t('F får besked: privat', exists (select 1 from public.gemte where profil_id = F and opskrift_id = O1 and grund = 'privat'));
  res := res || pg_temp.k('A opretter O6 publiceret', A, format('insert into opskrifter (id, titel, ejer, kilde, publiceret) values (%L, ''Slet16'', %L, ''egen'', now())', O6, A), 1);
  res := res || pg_temp.k('F gemmer O6', F, format('select public.gem_publiceret(%L)', O6), 1);
  res := res || pg_temp.k('A sletter O6', A, format('delete from opskrifter where id = %L', O6), 1);
  res := res || pg_temp.k('F får besked: slettet, med titlen', F, 'select 1 from jsonb_array_elements(public.gemte_vis()) e where e ->> ''grund'' = ''slettet'' and e ->> ''titel'' = ''Slet16''', 1);
  res := res || pg_temp.k('F fjerner beskeden', F, format('delete from gemte where opskrift_id = %L', O6), 1);

  -- Ny ejer: forbliver publiceret, navnet skjules. Et barn kan ikke eje en publiceret
  res := res || pg_temp.k('A publicerer O1 igen og viser navn', A, format('update opskrifter set publiceret = now(), vis_navn = true where id = %L', O1), 1);
  update public.opskrifter set ejer = B where id = O1;
  res := res || pg_temp.t('ny ejer: stadig publiceret, navn skjult', (select publiceret is not null and not vis_navn from public.opskrifter where id = O1));
  update public.opskrifter set ejer = C where id = O1;
  res := res || pg_temp.t('barn som ejer: ikke publiceret', (select publiceret is null from public.opskrifter where id = O1));

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(x, '');
end $test$;
