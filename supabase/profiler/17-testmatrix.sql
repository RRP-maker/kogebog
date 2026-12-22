-- Testmatrix for den natlige kopi (17-natlig-kopi.sql). Én DO-blok, der altid slutter med en fejl, så alt rulles tilbage.
do $test$
declare
  A uuid := 'a1700000-0000-4000-8000-000000000001'; O1 uuid := 'c1700000-0000-4000-8000-000000000001';
  res text[] := '{}'; x text; r record; rol text; k1 bigint; k2 bigint; k3 bigint; n bigint; m bigint; f1 bigint; f2 bigint; foer bigint; info text;
begin
  -- MIGRATION (tørkørsel: migrationen sættes ind her, før den er lagt på)
  execute $f$create function pg_temp.t(navn text, sand boolean) returns text language sql as $b$
    select case when coalesce(sand, false) then 'ok ' else 'FEJL ' end || navn $b$$f$;
  -- Prøver q som rollen rol. Skal afvises med «permission denied» (42501)
  execute $f$create function pg_temp.afvis(rol text, q text) returns text language plpgsql as $b$
    declare s text := 'ingen fejl';
    begin
      begin
        execute format('set local role %I', rol); execute q; execute 'reset role';
      exception when others then s := sqlstate; execute 'reset role';
      end;
      return case when s = '42501' then 'ok ' else 'FEJL ' end || rol || ' afvises: ' || q || ' (' || s || ')';
    end $b$$f$;

  -- En kopi med en testbruger og en opskrift
  insert into auth.users (id, email, aud, role) values (A, 'test17@kogebog.invalid', 'authenticated', 'authenticated');
  insert into public.profiler (id, navn, ikon) values (A, 'Kopitest17', 'ko');
  insert into public.konti (id) values (A);
  insert into public.opskrifter (id, titel, ingredienser, kilde, ejer, ophav) values (O1, 'Kopi17', '[{"n":"mel","m":1.50}]', 'egen', A, A::text);
  create table public.zz17 (t text, a int);  -- en kolonne ved navn t må ikke ødelægge kopien
  insert into public.zz17 values ('x', 1), (null, 2);
  foer := pg_database_size(current_database());
  k1 := kopier.tag();
  info := 'kopien fylder ' || pg_size_pretty(pg_database_size(current_database()) - foer);

  -- Alt er med, og intet er ændret: hver tabel gendannes til en midlertidig tabel og sammenlignes række for række
  n := 0;
  for r in select s.nspname, c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace
    where s.nspname in ('public', 'adgang') and c.relkind in ('r', 'p') and not c.relispartition and c.relname !~ '^kopi_.*_[0-9]{8}$' loop
    n := n + 1;
    execute format('create temp table gendan as select * from %I.%I limit 0', r.nspname, r.relname);
    execute format('insert into gendan select g.* from kopier.raekker k, jsonb_populate_record(null::%I.%I, k.raekke) g where k.kopi_id = %s and k.tabel = %L',
      r.nspname, r.relname, k1, r.nspname || '.' || r.relname);
    execute format('select count(*) from %I.%I', r.nspname, r.relname) into m;
    execute 'select count(*) from gendan' into f1;
    execute format('select count(*) from ((table %1$I.%2$I except all table pg_temp.gendan) union all (table pg_temp.gendan except all table %1$I.%2$I)) d', r.nspname, r.relname) into f2;
    if m <> f1 or f2 <> 0 then res := res || format('FEJL %s.%s: %s rækker, %s gendannet, %s forskelle', r.nspname, r.relname, m, f1, f2); end if;
    drop table pg_temp.gendan;
  end loop;
  info := info || ', ' || n || ' tabeller sammenlignet';
  res := res || pg_temp.t('alle tabeller er med (talt uafhængigt)', n > 40 and (select tabeller = n from kopier.koersler where id = k1)
    and n = (select count(*) from pg_tables where schemaname in ('public', 'adgang') and tablename not in ('kopi_objekter_20261214', 'kopi_tilpasning_20261214')));
  res := res || pg_temp.t('antal rækker i koersler passer', (select k.raekker = (select count(*) from kopier.raekker where kopi_id = k1) from kopier.koersler k where id = k1));
  res := res || pg_temp.t('engangskopier er ikke med', not exists (select 1 from kopier.raekker where tabel ~ 'kopi_.*_[0-9]{8}$'));

  -- Ingen af appens roller kan se eller køre noget
  foreach rol in array array['anon', 'authenticated', 'service_role', 'authenticator', 'supabase_auth_admin', 'supabase_storage_admin'] loop
    res := res || pg_temp.t(rol || ' har ingen adgang til skemaet', not has_schema_privilege(rol, 'kopier', 'usage') and not has_schema_privilege(rol, 'kopier', 'create'));
    res := res || pg_temp.t(rol || ' har ingen rettigheder på tabeller og funktioner', not exists (
      select 1 from pg_class c where c.relnamespace = 'kopier'::regnamespace and c.relkind = 'r' and has_table_privilege(rol, c.oid, 'select, insert, update, delete, truncate'))
      and not exists (select 1 from pg_proc p where p.pronamespace = 'kopier'::regnamespace and has_function_privilege(rol, p.oid, 'execute')));
  end loop;
  foreach rol in array array['anon', 'authenticated', 'service_role'] loop
    res := res || pg_temp.afvis(rol, 'select count(*) from kopier.raekker');
    res := res || pg_temp.afvis(rol, 'select count(*) from kopier.koersler');
    res := res || pg_temp.afvis(rol, 'delete from kopier.koersler');
    res := res || pg_temp.afvis(rol, 'select kopier.tag()');
    res := res || pg_temp.afvis(rol, 'select kopier.ryd()');
  end loop;

  -- Gendan i den rigtige tabel, som i vejledningen: en forkert rettet række og en slettet række
  update public.opskrifter set titel = 'Ødelagt' where id = O1;
  create temp table gendan as select * from public.opskrifter limit 0;
  insert into gendan select g.* from kopier.raekker k, jsonb_populate_record(null::public.opskrifter, k.raekke) g where k.kopi_id = k1 and k.tabel = 'public.opskrifter';
  update public.opskrifter o set titel = g.titel from gendan g where g.id = o.id and o.titel is distinct from g.titel;
  get diagnostics n = row_count;
  res := res || pg_temp.t('en forkert titel rettes, og kun den', n = 1 and (select titel = 'Kopi17' from public.opskrifter where id = O1));
  delete from public.opskrifter where id = O1;
  insert into public.opskrifter select * from gendan on conflict do nothing;
  get diagnostics n = row_count;
  res := res || pg_temp.t('en slettet opskrift lægges tilbage, og kun den', n = 1 and exists (select 1 from public.opskrifter where id = O1 and ejer = A));
  drop table pg_temp.gendan;

  -- Slettede data er væk fra kopierne inden for 7 dage
  perform adgang.slet_data(A);
  delete from auth.users where id = A;
  k2 := kopier.tag();
  k3 := kopier.tag();
  res := res || pg_temp.t('før: den slettede bruger står i den gamle kopi', exists (select 1 from kopier.raekker where kopi_id = k1 and raekke::text like '%' || A || '%'));
  res := res || pg_temp.t('den slettede bruger står ikke i en ny kopi', not exists (select 1 from kopier.raekker where kopi_id = k2 and raekke::text like '%' || A || '%'));
  -- Rydningen kører hver time: en kopi skal være slettet, når den er 6 dage og 23 timer
  update kopier.koersler set taget = now() - interval '6 days 22 hours 1 minute' where id = k1;
  update kopier.koersler set taget = now() - interval '6 days 12 hours' where id = k2;
  perform kopier.ryd();
  res := res || pg_temp.t('kopien slettes, før den er 7 dage', not exists (select 1 from kopier.koersler where id = k1) and not exists (select 1 from kopier.raekker where kopi_id = k1));
  res := res || pg_temp.t('en kopi på 6½ dag og den nye står', (select count(*) = 2 from kopier.koersler where id in (k2, k3)));
  res := res || pg_temp.t('den slettede bruger er væk fra alle kopier', not exists (select 1 from kopier.raekker where raekke::text like '%' || A || '%' or raekke::text like '%' || O1 || '%'));

  -- Bremsen: fylder databasen for meget, tages ingen kopi, og intet ændres
  select count(*) into n from kopier.koersler;
  begin
    perform kopier.tag(1); res := res || 'FEJL bremsen virker ikke'::text;
  exception when raise_exception then res := res || pg_temp.t('bremsen stopper kopien: ' || sqlerrm, (select count(*) = n from kopier.koersler));
  end;

  -- Jobbene
  res := res || pg_temp.t('jobbet kopi hver nat', exists (select 1 from cron.job where jobname = 'kogebog-kopi' and schedule = '37 2 * * *' and active and username = 'postgres'));
  res := res || pg_temp.t('jobbet rydning hver time', exists (select 1 from cron.job where jobname = 'kogebog-kopi-ryd' and schedule = '32 * * * *' and active and username = 'postgres'));
  res := res || pg_temp.t('de gamle job er der stadig', (select count(*) = 2 from cron.job where jobname in ('kogebog-daglig', 'kogebog-dsa') and active));

  select string_agg(z, E'\n') into x from unnest(res) z where z not like 'ok%';
  raise exception E'RESULTAT % ok, % fejl (%)\n%', (select count(*) from unnest(res) z where z like 'ok%'), (select count(*) from unnest(res) z where z not like 'ok%'), info, coalesce(x, '');
end $test$;
