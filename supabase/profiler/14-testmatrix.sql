-- Testmatrix for fase 6 (brugernavn og personsøgning, 2.55.0).
-- Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage. Resultatet står i fejlbeskeden: «RESULTAT n ok, m fejl».
-- Prøvekørt 14. dec. 2026 sammen med migrationen i én blok, der rulles tilbage: 45 ok, 1 fejl i selve testen («Uden login: brugernavn_tjek» blev aldrig kaldt, rettet).
-- Personer: V voksen, der kan findes (Mette), W voksen, der ikke kan findes, X voksen, der søger, Q forælder til barnet B (må have venner).
do $test$
declare
  V uuid := 'a1400000-0000-4000-8000-000000000001'; W uuid := 'a1400000-0000-4000-8000-000000000002';
  X uuid := 'a1400000-0000-4000-8000-000000000003'; Q uuid := 'a1400000-0000-4000-8000-000000000004';
  B uuid := 'a1400000-0000-4000-8000-000000000005';
  res text[] := '{}'; ud text; n text;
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
    select u, 'test14-' || i || '@kogebog.invalid', 'authenticated', 'authenticated' from unnest(array[V, W, X, Q, B]) with ordinality t(u, i);
  insert into public.profiler (id, navn, ikon) values (V, 'Mette', 'aeg'), (W, 'Mette W', 'gris'), (X, 'Xenia', 'ko'), (Q, 'Quinn', 'faar'), (B, 'Bo Mette', 'bi');
  insert into public.konti (id, status, kan_findes) values (V, 'aktiv', true), (W, 'aktiv', false), (X, 'aktiv', false), (Q, 'aktiv', false);
  insert into public.konti (id, status, voksen_fra) values (B, 'aktiv', current_date + 365);
  insert into public.barn_tilladelser (barn_id, venner) values (B, true);
  insert into public.foraeldre (barn_id, voksen_id) values (B, Q);

  -- ---------- Brugernavn ----------
  res := res || pg_temp.k('V vælger « @Mette.K »', V, format('update profiler set brugernavn = '' @Mette.K '' where id = %L', V), 1);
  res := res || pg_temp.t('… gemt som mette.k', (select brugernavn from public.profiler where id = V) = 'mette.k');
  res := res || pg_temp.k('W tager mette.k', W, format('update profiler set brugernavn = ''mette.k'' where id = %L', W), -1);
  res := res || pg_temp.k('W tager METTE.K', W, format('update profiler set brugernavn = ''METTE.K'' where id = %L', W), -1);
  foreach n in array array['ab', '9abc', 'æble', 'a..b', 'abc.', 'abc def', 'kogebogen', 'rasmus', repeat('a', 21)] loop
    res := res || pg_temp.k('W afvises: ' || n, W, format('update profiler set brugernavn = %L where id = %L', n, W), -1);
  end loop;
  res := res || pg_temp.k('W vælger w_test', W, format('update profiler set brugernavn = ''w_test'' where id = %L', W), 1);
  res := res || pg_temp.k('W retter navn uden at røre brugernavnet', W, format('update profiler set navn = ''Mette W.'' where id = %L', W), 1);
  res := res || pg_temp.k('W fjerner sit brugernavn', W, format('update profiler set brugernavn = null where id = %L', W), 1);
  res := res || pg_temp.k('W vælger w_test igen', W, format('update profiler set brugernavn = ''w_test'' where id = %L', W), 1);
  res := res || pg_temp.k('V retter W''s brugernavn', V, format('update profiler set brugernavn = ''hack'' where id = %L', W), 0);
  res := res || pg_temp.k('Barnet B vælger et brugernavn', B, format('update profiler set brugernavn = ''bo.barn'' where id = %L', B), 1);
  res := res || pg_temp.k('X tjekker mette.k (taget)', X, $q$select 1 where public.brugernavn_tjek('mette.k') = 'Brugernavnet er taget. Prøv et andet.'$q$, 1);
  res := res || pg_temp.k('X tjekker @Xenia.N (ledigt)', X, $q$select 1 where public.brugernavn_tjek('@Xenia.N') is null$q$, 1);
  res := res || pg_temp.k('V tjekker sit eget (ledigt for V)', V, $q$select 1 where public.brugernavn_tjek('mette.k') is null$q$, 1);
  res := res || pg_temp.k('B tjekker sit eget (ledigt for B)', B, $q$select 1 where public.brugernavn_tjek('bo.barn') is null$q$, 1);
  res := res || pg_temp.k('X tjekker bo.barn (taget)', X, $q$select 1 where public.brugernavn_tjek('bo.barn') is not null$q$, 1);
  res := res || pg_temp.k('Uden login: brugernavn_tjek', null, $q$select 1 where public.brugernavn_tjek('mette.k') is not null$q$, -1);

  -- ---------- Søgning ----------
  res := res || pg_temp.k('X søger «Mette»: kun V', X, $q$select 1 from public.profil_soeg('Mette')$q$, 1);
  res := res || pg_temp.k('X søger «@mette»', X, $q$select 1 from public.profil_soeg('@mette') where brugernavn = 'mette.k'$q$, 1);
  res := res || pg_temp.k('X søger «mette.k» uden @', X, $q$select 1 from public.profil_soeg('mette.k')$q$, 1);
  res := res || pg_temp.k('X søger «@ette» (kun starten af brugernavne)', X, $q$select 1 from public.profil_soeg('@ette')$q$, 0);
  res := res || pg_temp.k('X søger «w_test» (W kan ikke findes)', X, $q$select 1 from public.profil_soeg('w_test')$q$, 0);
  res := res || pg_temp.k('X søger «m_tte» (_ er ikke et jokertegn)', X, $q$select 1 from public.profil_soeg('m_tte')$q$, 0);
  res := res || pg_temp.k('V finder ikke sig selv', V, $q$select 1 from public.profil_soeg('Mette')$q$, 0);
  res := res || pg_temp.k('Uden login: profil_soeg', null, $q$select 1 from public.profil_soeg('Mette')$q$, -1);
  res := res || pg_temp.k('X søger med ét bogstav', X, $q$select 1 from public.profil_soeg('@m')$q$, -1);

  -- ---------- Et barn kan findes, kun med lov (som i dag) ----------
  res := res || pg_temp.k('B slår «Kan findes» til uden lov', B, format('update public.konti set kan_findes = true where id = %L', B), -1);
  res := res || pg_temp.k('X søger «@bo» (B har ikke lov)', X, $q$select 1 from public.profil_soeg('@bo')$q$, 0);
  res := res || pg_temp.k('Q giver B lov til at findes', Q, format('select public.barn_tilladelse(%L, ''findes'', true)', B), 1);
  res := res || pg_temp.k('B slår «Kan findes» til med lov', B, format('update public.konti set kan_findes = true where id = %L', B), 1);
  res := res || pg_temp.k('X søger «@bo» (B har lov)', X, $q$select 1 from public.profil_soeg('@bo') where brugernavn = 'bo.barn'$q$, 1);
  res := res || pg_temp.k('Q tager lov tilbage', Q, format('select public.barn_tilladelse(%L, ''findes'', false)', B), 1);
  res := res || pg_temp.k('X søger «Bo» (lov taget tilbage)', X, $q$select 1 from public.profil_soeg('Bo')$q$, 0);
  res := res || pg_temp.t('… B''s kontakt er slået fra', not (select kan_findes from public.konti where id = B));
  res := res || pg_temp.k('B søger «Mette» (B må have venner)', B, $q$select 1 from public.profil_soeg('Mette')$q$, 1);

  -- ---------- Eksport og sletning ----------
  res := res || pg_temp.k('V eksporterer brugernavnet', V, $q$select 1 where public.min_eksport()->'profil'->>'brugernavn' = 'mette.k'$q$, 1);
  perform adgang.slet_data(V);
  res := res || pg_temp.t('Slettet: V''s brugernavn er frigivet', (select brugernavn from public.profiler where id = V) is null);
  res := res || pg_temp.k('X søger «Mette» efter sletning', X, $q$select 1 from public.profil_soeg('Mette')$q$, 0);
  res := res || pg_temp.k('X tager mette.k', X, format('update profiler set brugernavn = ''mette.k'' where id = %L', X), 1);

  select string_agg(z, E'\n') into ud from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), coalesce(ud, '');
end $test$;
