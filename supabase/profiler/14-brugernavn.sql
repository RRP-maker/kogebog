-- Brugernavn og personsøgning (opdatering rod/gitter/designer, fase 6, 2.55.0). Migration profiler_14_brugernavn.
-- «Foreslå ikke retten i madplanen» findes allerede (opskrifter.skjul_forslag, hjemme.sql) og ændres ikke.
-- Ingen eksisterende rækker ændres. Testmatrix: 14-testmatrix.sql.
-- Afgjort af Rasmus 14. dec.: børn kan få et brugernavn, og et barn kan stadig findes, når en voksen giver lov (som i dag).

-- ---------- Brugernavn: valgfrit og unikt ----------
-- Gemmes med små bogstaver og uden @. 3-20 tegn: a-z, tal, punktum og bundstreg. Starter med et bogstav.
alter table public.profiler add column brugernavn text
  check (brugernavn ~ '^[a-z][a-z0-9._]{1,18}[a-z0-9]$' and brugernavn !~ '[._]{2}');
create unique index profiler_brugernavn on public.profiler (brugernavn);
comment on column public.profiler.brugernavn is 'Valgfrit. Ses af dem, der kan se profilen. Kan søges frem, kun når kan_findes er slået til (og et barn har lov).';

-- Det, brugeren skriver, gøres til et brugernavn: mellemrum og @ forrest væk, små bogstaver. Tomt = intet brugernavn.
create function adgang.brugernavn_norm(n text) returns text
language sql immutable set search_path = '' as $$
  select nullif(lower(btrim(regexp_replace(btrim(coalesce(n, '')), '^@', ''))), '')
$$;

-- Én kort dansk forklaring pr. fejl, eller null når brugernavnet kan bruges. Bruges af vagten og af brugernavn_tjek.
create function adgang.brugernavn_fejl(n text, p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when n is null then 'Skriv et brugernavn.'
    when char_length(n) < 3 then 'Brugernavnet skal have mindst 3 tegn.'
    when char_length(n) > 20 then 'Brugernavnet må højst have 20 tegn.'
    when n !~ '^[a-z]' then 'Brugernavnet skal starte med et bogstav.'
    when n !~ '^[a-z0-9._]+$' then 'Brug kun a-z, tal, punktum og bundstreg. Æ, ø og å kan ikke bruges.'
    when n ~ '[._]$' then 'Brugernavnet må ikke slutte med punktum eller bundstreg.'
    when n ~ '[._]{2}' then 'Brug ikke to punktummer eller bundstreger i træk.'
    when n in ('kogebog', 'kogebogen', 'grydelil', 'rasmus', 'admin', 'administrator', 'support', 'hjaelp', 'udvikler', 'system')
      or exists (select 1 from public.profiler x where x.brugernavn = n and x.id is distinct from p)
      then 'Brugernavnet er taget. Prøv et andet.'
  end
$$;

-- Vagt: brugernavnet skal kunne bruges. Appens egne funktioner (ikke «authenticated») går uden om.
create function adgang.profil_vagt() returns trigger
language plpgsql set search_path = '' as $$
declare f text;
begin
  new.brugernavn := adgang.brugernavn_norm(new.brugernavn);
  if current_user <> 'authenticated' or new.brugernavn is null then return new; end if;
  if tg_op = 'UPDATE' and new.brugernavn is not distinct from old.brugernavn then return new; end if;
  f := adgang.brugernavn_fejl(new.brugernavn, new.id);
  if f is not null then raise exception '%', f using errcode = '23514'; end if;
  return new;
end $$;
create trigger profil_vagt before insert or update of brugernavn on public.profiler
  for each row execute function adgang.profil_vagt();

-- Til feltet i formularen: tjekkes, når feltet forlades. Svarer null, når brugernavnet kan bruges.
create function public.brugernavn_tjek(navn text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig();
begin
  return adgang.brugernavn_fejl(adgang.brugernavn_norm(navn), m);
end $$;
revoke all on function public.brugernavn_tjek(text) from public, anon;
grant execute on function public.brugernavn_tjek(text) to authenticated;

-- ---------- Personsøgning: navn eller brugernavn, kun dem, der selv har sagt ja (og børn med lov) ----------
-- Svarer nu også med brugernavnet. Starter teksten med @, søges kun i brugernavne. Et præcist brugernavn står først.
drop function public.profil_soeg(text);
create function public.profil_soeg(tekst text) returns table (id uuid, navn text, ikon text, brugernavn text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare m uuid := adgang.kraev_mig(); t text := btrim(coalesce(tekst, '')); kunb boolean := left(btrim(coalesce(tekst, '')), 1) = '@';
  b text := adgang.brugernavn_norm(tekst);
begin
  t := btrim(regexp_replace(t, '^@', ''));
  if char_length(t) < 2 then raise exception 'Skriv mindst to bogstaver.'; end if;
  if not adgang.maa(m, 'venner') then raise exception 'Et barn skal have lov af en voksen for at have venner.' using errcode = '42501'; end if;
  t := replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_');
  return query select p.id, p.navn, p.ikon, p.brugernavn from public.profiler p join public.konti k on k.id = p.id
    where k.kan_findes and k.status = 'aktiv' and adgang.maa(p.id, 'findes') and p.id <> m
      and ((not kunb and p.navn ilike '%' || t || '%') or p.brugernavn like lower(t) || '%')
    order by p.brugernavn is not distinct from b desc, p.navn limit 20;
end $$;
revoke all on function public.profil_soeg(text) from public, anon;
grant execute on function public.profil_soeg(text) to authenticated;

-- ---------- Sletning: brugernavnet frigives med det samme ----------
-- adgang.slet_data er uændret bortset fra den sidste linje (brugernavn = null).
create or replace function adgang.slet_data(p uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  update public.tips set opskrift_id = null where ejer is distinct from p
    and opskrift_id in (select o.id from public.opskrifter o where o.ejer = p
      and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p));
  delete from public.opskrifter o where o.ejer = p
    and not exists (select 1 from public.overdragelser x where x.opskrift_id = o.id and x.fra = p);
  update public.opskrifter set ejer = null, husstand_id = null, deles_med_venner = false, maa_kopieres = false where ejer = p;
  perform set_config('kogebog.anonymiser', 'ja', true);
  update public.opskrifter set ophav = '00000000-0000-0000-0000-000000000000' where ophav = p::text;
  perform set_config('kogebog.anonymiser', '', true);
  delete from public.opskrift_modtagere where opskrift_id in (select opskrift_id from public.overdragelser where fra = p);
  delete from public.tips where ejer = p;
  delete from public.favoritter where profil_id = p;
  update public.stjerner set profil_id = null where profil_id = p;
  for h in select husstand_id from public.medlemmer where profil_id = p loop
    delete from public.medlemmer where husstand_id = h and profil_id = p;
    if not exists (select 1 from public.medlemmer where husstand_id = h) then delete from public.husstande where id = h; end if;
  end loop;
  delete from public.venskaber where fra = p or til = p;
  delete from public.links where fra = p;
  delete from public.opskrift_modtagere where profil_id = p;
  delete from public.overdragelser where til = p;
  delete from public.foraeldre where voksen_id = p;
  delete from public.roller where profil_id = p;
  delete from public.tip_svar where profil_id = p;
  update public.konti set status = 'slettes', indstillinger = '{}', kan_findes = false where id = p;
  update public.profiler set brugernavn = null where id = p;
end $$;

-- min_eksport() ændres ikke: 'profil' er hele rækken (to_jsonb(p) - 'id'), så brugernavnet kommer med af sig selv.
