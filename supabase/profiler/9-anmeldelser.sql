-- Profiler og husstande, fase 9: anmeldelser og gennemsigtighed (migration profiler_fase9_anmeldelser, 1. dec. 2026).
-- DSA art. 16-18, 20-24 (valg 29, lovgivning §9). Alt skrives gennem låste funktioner. Kun Rasmus kan læse tabellerne direkte.
-- Anmelderen og ejeren får deres beskeder gennem mine_anmeldelser(). Tallene til «Gennemsigtighed» kommer fra gennemsigtighed(aar),
-- som også kan kaldes uden login. Personoplysninger i anmeldelser og klager fjernes 6 måneder efter afgørelsen (lovgivning §10),
-- og rækkerne bliver stående uden navne til rapporten.

-- ---------- Nye kolonner ----------
alter table public.opskrifter add column if not exists fjernet timestamptz;
comment on column public.opskrifter.fjernet is 'Fjernet af Rasmus efter en anmeldelse (DSA art. 17). Kun ejeren (og forældre) kan se den.';
alter table public.tips add column if not exists fjernet timestamptz;
comment on column public.tips.fjernet is 'Fjernet af Rasmus efter en anmeldelse. Kun Rasmus kan se et fjernet af appens tips.';
alter table public.konti add column if not exists deling_stop_til timestamptz,
  add column if not exists anmeld_stop_til timestamptz;
comment on column public.konti.deling_stop_til is 'Pause efter DSA art. 23(1): må ikke dele uden for husstanden til da.';
comment on column public.konti.anmeld_stop_til is 'Pause efter DSA art. 23(2): anmeldelser og klager behandles ikke til da.';

alter table adgang.flag drop constraint if exists flag_navn_check;
alter table adgang.flag add constraint flag_navn_check check (navn in ('laast', 'boern', 'aaben'));

-- ---------- Tabeller ----------
create table public.anmeldelser (
  id uuid primary key default gen_random_uuid(),
  emne text not null check (emne in ('opskrift', 'tip')),
  opskrift_id uuid references public.opskrifter (id) on delete set null,
  tip_id uuid references public.tips (id) on delete set null,
  puid text not null,                       -- indholdets id. Bliver, når indholdet slettes (Gennemsigtighedsdatabasen)
  titel text,                               -- til beskeder. Fjernes efter 6 måneder
  indhold jsonb,                            -- det, anmelderen kunne se, da det blev anmeldt
  indhold_dato date not null,
  adresse text,                             -- art. 16(2)(b)
  ejer uuid references public.profiler (id) on delete set null,   -- tom for appens tips
  grund text not null check (grund in ('ophavsret', 'personoplysninger', 'kraenkende', 'farligt', 'boern', 'svindel', 'andet')),
  forklaring text check (forklaring is null or char_length(btrim(forklaring)) between 10 and 2000),
  anmelder uuid references public.profiler (id) on delete set null,
  anmelder_navn text,
  anmelder_mail text,
  god_tro boolean not null check (god_tro),
  paalidelig boolean not null default false,  -- art. 22: Rasmus markerer, behandles først
  modtaget timestamptz not null default now(),
  afgjort timestamptz,
  handling text check (handling in ('ingen', 'fjernet', 'deling_stoppet')),
  grundlag text check (grundlag in ('lov', 'vilkaar')),
  regel text check (regel is null or char_length(btrim(regel)) between 3 and 300),
  fakta text check (fakta is null or char_length(btrim(fakta)) between 10 and 2000),
  begrundelse text check (begrundelse is null or char_length(btrim(begrundelse)) between 10 and 2000),
  kategori text,                            -- STATEMENT_CATEGORY_… (sættes ved afgørelsen)
  politi timestamptz,                       -- art. 18: Rasmus har givet politiet besked
  sor jsonb,                                -- begrundelse i Gennemsigtighedsdatabasens format (K6, valg B)
  anonym timestamptz,                       -- personoplysningerne er fjernet
  check ((emne = 'opskrift' and tip_id is null) or (emne = 'tip' and opskrift_id is null)),
  check ((afgjort is null) = (handling is null))
);
create index anmeldelser_anmelder on public.anmeldelser (anmelder);
create index anmeldelser_ejer on public.anmeldelser (ejer);
create index anmeldelser_opskrift on public.anmeldelser (opskrift_id);
create index anmeldelser_tip on public.anmeldelser (tip_id);
comment on table public.anmeldelser is 'Anmeldelser og afgørelser (DSA art. 16-18). Kun Rasmus læser tabellen. Personoplysninger fjernes 6 måneder efter afgørelsen.';

create table public.klager (
  id uuid primary key default gen_random_uuid(),
  anmeldelse_id uuid not null references public.anmeldelser (id) on delete cascade,
  klager uuid references public.profiler (id) on delete set null,
  rolle text not null check (rolle in ('ejer', 'anmelder')),
  forklaring text check (forklaring is null or char_length(btrim(forklaring)) between 10 and 2000),
  modtaget timestamptz not null default now(),
  afgjort timestamptz,
  resultat text check (resultat in ('fastholdt', 'omgjort')),
  svar text check (svar is null or char_length(btrim(svar)) between 10 and 2000),
  check ((afgjort is null) = (resultat is null))
);
create unique index klager_en on public.klager (anmeldelse_id, rolle);
create index klager_klager on public.klager (klager);
comment on table public.klager is 'Klager over afgørelser (DSA art. 20). Kun Rasmus læser tabellen.';

create table public.advarsler (
  id uuid primary key default gen_random_uuid(),
  profil_id uuid references public.profiler (id) on delete set null,
  grund text not null check (grund in ('ulovligt_indhold', 'grundloese_anmeldelser', 'grundloese_klager')),
  slags text not null check (slags in ('advarsel', 'pause')),
  til timestamptz,
  begrundelse text check (begrundelse is null or char_length(btrim(begrundelse)) between 10 and 2000),
  anmeldelse_id uuid references public.anmeldelser (id) on delete set null,
  givet timestamptz not null default now(),
  sor jsonb,
  check ((slags = 'pause') = (til is not null))
);
create index advarsler_profil on public.advarsler (profil_id);
create index advarsler_anmeldelse on public.advarsler (anmeldelse_id);
comment on table public.advarsler is 'Advarsler og pauser ved misbrug (DSA art. 23). Kun Rasmus læser tabellen.';

create table public.tvister (
  id uuid primary key default gen_random_uuid(),
  anmeldelse_id uuid references public.anmeldelser (id) on delete set null,
  modtaget date not null,
  afgjort date,
  resultat text check (resultat in ('fastholdt', 'delvist', 'omgjort', 'ingen_afgoerelse')),
  gennemfoert boolean,
  check ((afgjort is null) = (resultat is null))
);
create index tvister_anmeldelse on public.tvister (anmeldelse_id);
comment on table public.tvister is 'Sager hos et udenretsligt organ (DSA art. 21, 24(1)(a)). Kun tal, ingen personoplysninger.';

-- Aktive brugere (art. 24(2)): hvem har brugt appen i den løbende måned. Afsluttede måneder bliver til et tal og slettes.
create table adgang.aktive (
  maaned date not null,
  profil_id uuid not null references public.profiler (id) on delete cascade,
  primary key (maaned, profil_id)
);
create index aktive_profil on adgang.aktive (profil_id);
alter table adgang.aktive enable row level security;
revoke all on adgang.aktive from public, anon, authenticated;

create table public.dsa_aktive (
  maaned date primary key,
  antal int not null check (antal >= 0)
);
comment on table public.dsa_aktive is 'Antal aktive brugere pr. måned (DSA art. 24(2)). Kun tal.';

alter table public.anmeldelser enable row level security;
alter table public.klager enable row level security;
alter table public.advarsler enable row level security;
alter table public.tvister enable row level security;
alter table public.dsa_aktive enable row level security;
revoke all on public.anmeldelser, public.klager, public.advarsler, public.tvister, public.dsa_aktive from anon;
create policy rasmus_laes on public.anmeldelser for select to authenticated using (adgang.er_rasmus());
create policy rasmus_laes on public.klager for select to authenticated using (adgang.er_rasmus());
create policy rasmus_laes on public.advarsler for select to authenticated using (adgang.er_rasmus());
create policy rasmus_laes on public.tvister for select to authenticated using (adgang.er_rasmus());
create policy rasmus_laes on public.dsa_aktive for select to authenticated using (adgang.er_rasmus());

-- ---------- Vagter: fjernet og pauserne ændres kun af funktionerne ----------
create or replace function adgang.fjernet_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (tg_op = 'INSERT' and new.fjernet is not null) or (tg_op = 'UPDATE' and new.fjernet is distinct from old.fjernet) then
    raise exception 'Det kan kun ændres gennem appens funktioner.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger fjernet_vagt before insert or update on public.opskrifter for each row execute function adgang.fjernet_vagt();
create trigger fjernet_vagt before insert or update on public.tips for each row execute function adgang.fjernet_vagt();

create or replace function adgang.konto_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.voksen_fra, new.status, new.pause_fra, new.vilkaar_version, new.vilkaar_accepteret, new.sidst_set, new.advaret,
      new.deling_stop_til, new.anmeld_stop_til)
     is distinct from (old.id, old.voksen_fra, old.status, old.pause_fra, old.vilkaar_version, old.vilkaar_accepteret, old.sidst_set, old.advaret,
      old.deling_stop_til, old.anmeld_stop_til) then
    raise exception 'Det kan kun ændres gennem appens funktioner.' using errcode = '42501';
  end if;
  if new.kan_findes and not old.kan_findes and not adgang.maa(new.id, 'findes') then
    raise exception 'Et barn skal have lov af en voksen for at kunne findes.' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------- Adgang: en fjernet opskrift ses kun af ejeren (og forældre). En pause stopper deling uden for husstanden ----------
create or replace function adgang.maa(p uuid, hvad text) returns boolean language sql stable security definer set search_path = '' as $$
  select (adgang.er_voksen(p) or coalesce((select case hvad when 'dele_ude' then t.dele_ude when 'venner' then t.venner
      when 'modtage_ude' then t.modtage_ude when 'findes' then t.findes else false end
      from public.barn_tilladelser t where t.barn_id = p), false))
    and (hvad <> 'dele_ude' or not exists (select 1 from public.konti k where k.id = p and k.deling_stop_til > now()))
$$;

create or replace function adgang.adgang_til(o uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare r public.opskrifter; m uuid := adgang.mig();
begin
  if m is null or o is null then return null; end if;
  select * into r from public.opskrifter where id = o;
  if not found then return null; end if;
  if r.ejer = m or adgang.er_foraelder(r.ejer) then return 'hel'; end if;
  if r.fjernet is not null then return null; end if;
  if adgang.er_medlem(r.husstand_id) then return 'hel'; end if;
  if not adgang.maa(m, 'modtage_ude') then return null; end if;
  if not (exists (select 1 from public.overdragelser x where x.opskrift_id = o and x.til = m)
     or (adgang.maa(r.ejer, 'dele_ude') and (
          (r.deles_med_venner and adgang.er_ven(r.ejer))
          or exists (select 1 from public.opskrift_modtagere x where x.opskrift_id = o and x.profil_id = m)))) then
    return null;
  end if;
  return case when r.ophav is not null and r.ophav <> 'importeret' then 'hel' else 'begraenset' end;
end $$;

drop policy if exists ny_laes on public.opskrifter;
create policy ny_laes on public.opskrifter for select to authenticated
  using (ejer = adgang.mig() or (fjernet is null and adgang.er_medlem(husstand_id)) or adgang.adgang_til(id) = 'hel');
drop policy if exists ny_ret on public.opskrifter;
create policy ny_ret on public.opskrifter for update to authenticated
  using (ejer = adgang.mig() or (fjernet is null and adgang.er_medlem(husstand_id)))
  with check (ejer = adgang.mig() or (fjernet is null and adgang.er_medlem(husstand_id)));

drop policy if exists ny_laes on public.tips;
create policy ny_laes on public.tips for select to authenticated
  using (adgang.mig() is not null and (fjernet is null or ejer = adgang.mig() or (ejer is null and adgang.er_rasmus()))
    and (ejer is null or ejer = adgang.mig() or adgang.deler_husstand(ejer) or (status = 'foreslaaet' and adgang.er_rasmus())));

-- ---------- Hjælpere ----------
create or replace function adgang.kategori(grund text, grundlag text) returns text language sql immutable set search_path = '' as $$
  select case grund
    when 'ophavsret' then 'STATEMENT_CATEGORY_INTELLECTUAL_PROPERTY_INFRINGEMENTS'
    when 'personoplysninger' then 'STATEMENT_CATEGORY_DATA_PROTECTION_AND_PRIVACY_VIOLATIONS'
    when 'kraenkende' then 'STATEMENT_CATEGORY_ILLEGAL_OR_HARMFUL_SPEECH'
    when 'farligt' then 'STATEMENT_CATEGORY_RISK_FOR_PUBLIC_SECURITY'
    when 'boern' then 'STATEMENT_CATEGORY_PROTECTION_OF_MINORS'
    when 'svindel' then 'STATEMENT_CATEGORY_SCAMS_AND_FRAUD'
    else case when grundlag = 'vilkaar' then 'STATEMENT_CATEGORY_OTHER_VIOLATION_TC' else 'STATEMENT_CATEGORY_NOT_SPECIFIED_NOTICE' end
  end
$$;

-- Begrundelse i Gennemsigtighedsdatabasens skema (API v1). Ingen personoplysninger: fakta skrives uden navne.
create or replace function adgang.sor(a public.anmeldelser) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'decision_visibility', case a.handling when 'fjernet' then '["DECISION_VISIBILITY_CONTENT_DISABLED"]'::jsonb
                                           when 'deling_stoppet' then '["DECISION_VISIBILITY_OTHER"]'::jsonb end,
    'decision_visibility_other', case when a.handling = 'deling_stoppet' then 'Deling uden for husstanden stoppet' end,
    'decision_ground', case a.grundlag when 'lov' then 'DECISION_GROUND_ILLEGAL_CONTENT' else 'DECISION_GROUND_INCOMPATIBLE_CONTENT' end,
    'illegal_content_legal_ground', case when a.grundlag = 'lov' then a.regel end,
    'illegal_content_explanation', case when a.grundlag = 'lov' then a.begrundelse end,
    'incompatible_content_ground', case when a.grundlag = 'vilkaar' then a.regel end,
    'incompatible_content_explanation', case when a.grundlag = 'vilkaar' then a.begrundelse end,
    'decision_ground_reference_url', case when a.grundlag = 'vilkaar' then 'https://rrp-maker.github.io/kogebog/#/om/vilkaar' end,
    'category', a.kategori,
    'content_type', '["CONTENT_TYPE_TEXT"]'::jsonb,
    'content_language', 'DA',
    'content_date', to_char(a.indhold_dato, 'YYYY-MM-DD'),
    'application_date', to_char(a.afgjort at time zone 'Europe/Copenhagen', 'YYYY-MM-DD'),
    'decision_facts', a.fakta,
    'source_type', case when a.paalidelig then 'SOURCE_TRUSTED_FLAGGER' else 'SOURCE_ARTICLE_16' end,
    'automated_detection', 'No',
    'automated_decision', 'AUTOMATED_DECISION_NOT_AUTOMATED',
    'account_type', 'ACCOUNT_TYPE_PRIVATE',
    'territorial_scope', '["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO"]'::jsonb,
    'puid', a.puid))
$$;

create or replace function adgang.kraev_rasmus_dsa() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan behandle anmeldelser.' using errcode = '42501'; end if;
  return adgang.mig();
end $$;

-- ---------- Anmeld (art. 16) ----------
create or replace function public.anmeld(emne text, id uuid, grund text, forklaring text, god_tro boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); a text; o public.opskrifter; t public.tips; ny public.anmeldelser; stop timestamptz;
begin
  select k.anmeld_stop_til into stop from public.konti k where k.id = m;
  if stop > now() then
    raise exception 'Dine anmeldelser behandles ikke før %.', to_char(stop at time zone 'Europe/Copenhagen', 'DD.MM.YYYY') using errcode = '42501';
  end if;
  if god_tro is not true then raise exception 'Bekræft, at du anmelder i god tro.'; end if;
  if forklaring is null or char_length(btrim(forklaring)) < 10 then raise exception 'Skriv mindst 10 tegn om, hvad der er galt.'; end if;
  if emne = 'opskrift' then
    a := adgang.adgang_til(id);
    select * into o from public.opskrifter x where x.id = anmeld.id;
    if a is null or o.ejer = m then raise exception 'Du kan kun anmelde opskrifter, andre har delt med dig.' using errcode = '42501'; end if;
    if exists (select 1 from public.anmeldelser x where x.opskrift_id = o.id and x.anmelder = m and x.afgjort is null) then
      raise exception 'Du har allerede anmeldt opskriften. Rasmus ser på det.';
    end if;
    insert into public.anmeldelser (emne, opskrift_id, puid, titel, indhold, indhold_dato, adresse, ejer, grund, forklaring,
        anmelder, anmelder_navn, anmelder_mail, god_tro)
      values ('opskrift', o.id, o.id::text, o.titel,
        case when a = 'hel' then jsonb_build_object('titel', o.titel, 'beskrivelse', o.beskrivelse, 'ingredienser', o.ingredienser,
            'fremgangsmaade', o.fremgangsmaade, 'noter', o.noter, 'kilde_url', o.kilde_url,
            'billeder', (select count(*) from public.opskrift_billeder b where b.opskrift_id = o.id))
          else jsonb_build_object('titel', o.titel, 'ingredienser', o.ingredienser, 'noter', o.noter, 'kilde_url', o.kilde_url) end,
        o.oprettet::date, 'https://rrp-maker.github.io/kogebog/#/opskrifter/' || o.id, o.ejer, grund, btrim(forklaring),
        m, (select p.navn from public.profiler p where p.id = m), (select u.email from auth.users u where u.id = m), true)
      returning * into ny;
  elsif emne = 'tip' then
    select * into t from public.tips x where x.id = anmeld.id and x.ejer is null and x.fjernet is null;
    if not found then raise exception 'Du kan kun anmelde appens tips.' using errcode = '42501'; end if;
    if exists (select 1 from public.anmeldelser x where x.tip_id = t.id and x.anmelder = m and x.afgjort is null) then
      raise exception 'Du har allerede anmeldt tippet. Rasmus ser på det.';
    end if;
    insert into public.anmeldelser (emne, tip_id, puid, titel, indhold, indhold_dato, adresse, grund, forklaring,
        anmelder, anmelder_navn, anmelder_mail, god_tro)
      values ('tip', t.id, t.id::text, t.titel, jsonb_build_object('titel', t.titel, 'tekst', t.tekst), t.oprettet::date,
        'https://rrp-maker.github.io/kogebog/#/tips/' || t.id, grund, btrim(forklaring),
        m, (select p.navn from public.profiler p where p.id = m), (select u.email from auth.users u where u.id = m), true)
      returning * into ny;
  else
    raise exception 'Ukendt emne.';
  end if;
  return jsonb_build_object('id', ny.id, 'modtaget', ny.modtaget);
end $$;

-- ---------- Beskeder til anmelderen og ejeren (art. 16(4)-(5), 17, 20, 23) ----------
create or replace function public.mine_anmeldelser() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'anmeldt', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'emne', a.emne, 'titel', a.titel, 'modtaget', a.modtaget,
        'afgjort', a.afgjort, 'handling', a.handling, 'grundlag', a.grundlag, 'regel', a.regel, 'begrundelse', a.begrundelse,
        'klag_til', case when a.afgjort is not null then a.afgjort + interval '6 months' end,
        'klage', (select jsonb_build_object('modtaget', k.modtaget, 'afgjort', k.afgjort, 'resultat', k.resultat, 'svar', k.svar)
                  from public.klager k where k.anmeldelse_id = a.id and k.rolle = 'anmelder'))
      order by a.modtaget desc), '[]'::jsonb)
      from public.anmeldelser a where a.anmelder = adgang.mig() and a.anonym is null),
    'afgoerelser', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'emne', a.emne, 'titel', a.titel, 'opskrift', a.opskrift_id,
        'afgjort', a.afgjort, 'handling', a.handling, 'grundlag', a.grundlag, 'regel', a.regel, 'fakta', a.fakta, 'begrundelse', a.begrundelse,
        'klag_til', a.afgjort + interval '6 months',
        'klage', (select jsonb_build_object('modtaget', k.modtaget, 'afgjort', k.afgjort, 'resultat', k.resultat, 'svar', k.svar)
                  from public.klager k where k.anmeldelse_id = a.id and k.rolle = 'ejer'))
      order by a.afgjort desc), '[]'::jsonb)
      from public.anmeldelser a where a.ejer = adgang.mig() and a.handling in ('fjernet', 'deling_stoppet') and a.anonym is null),
    'advarsler', (select coalesce(jsonb_agg(jsonb_build_object('grund', v.grund, 'slags', v.slags, 'til', v.til,
        'begrundelse', v.begrundelse, 'givet', v.givet) order by v.givet desc), '[]'::jsonb)
      from public.advarsler v where v.profil_id = adgang.mig() and v.givet > now() - interval '12 months')
  )
$$;

-- ---------- Klag (art. 20): gratis, i appen, inden for 6 måneder ----------
create or replace function public.klag(anmeldelse uuid, forklaring text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); a public.anmeldelser; r text; stop timestamptz; ny public.klager;
begin
  select k.anmeld_stop_til into stop from public.konti k where k.id = m;
  if stop > now() then
    raise exception 'Dine klager behandles ikke før %.', to_char(stop at time zone 'Europe/Copenhagen', 'DD.MM.YYYY') using errcode = '42501';
  end if;
  select * into a from public.anmeldelser x where x.id = anmeldelse;
  if not found or a.afgjort is null then raise exception 'Afgørelsen findes ikke.'; end if;
  r := case when a.anmelder = m then 'anmelder' when a.ejer = m and a.handling <> 'ingen' then 'ejer' end;
  if r is null then raise exception 'Du kan kun klage over afgørelser, der handler om dig.' using errcode = '42501'; end if;
  if a.afgjort < now() - interval '6 months' then raise exception 'Fristen for at klage er udløbet.'; end if;
  if forklaring is null or char_length(btrim(forklaring)) < 10 then raise exception 'Skriv mindst 10 tegn om, hvorfor du er uenig.'; end if;
  if exists (select 1 from public.klager k where k.anmeldelse_id = a.id and k.rolle = r) then raise exception 'Du har allerede klaget over afgørelsen.'; end if;
  insert into public.klager (anmeldelse_id, klager, rolle, forklaring) values (a.id, m, r, btrim(forklaring)) returning * into ny;
  return jsonb_build_object('id', ny.id, 'modtaget', ny.modtaget);
end $$;

-- ---------- Rasmus' kø ----------
create or replace function public.anmeldelse_paalidelig(anmeldelse uuid, ja boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_rasmus_dsa();
  update public.anmeldelser set paalidelig = ja where id = anmeldelse and afgjort is null;
  if not found then raise exception 'Anmeldelsen er afgjort eller findes ikke.'; end if;
end $$;

create or replace function public.anmeldelse_politi(anmeldelse uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_rasmus_dsa();
  update public.anmeldelser set politi = coalesce(politi, now()) where id = anmeldelse;
  if not found then raise exception 'Anmeldelsen findes ikke.'; end if;
end $$;

-- handling: ingen, fjernet eller deling_stoppet (kun opskrifter). Afgørelsen gælder alle åbne anmeldelser af samme indhold.
create or replace function public.anmeldelse_afgoer(anmeldelse uuid, handling text, grundlag text, regel text, fakta text, begrundelse text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.anmeldelser; n int;
begin
  perform adgang.kraev_rasmus_dsa();
  select * into a from public.anmeldelser x where x.id = anmeldelse;
  if not found then raise exception 'Anmeldelsen findes ikke.'; end if;
  if a.afgjort is not null then raise exception 'Anmeldelsen er allerede afgjort.'; end if;
  if handling not in ('ingen', 'fjernet', 'deling_stoppet') or (handling = 'deling_stoppet' and a.emne <> 'opskrift') then
    raise exception 'Vælg en handling.';
  end if;
  if begrundelse is null or char_length(btrim(begrundelse)) < 10 then raise exception 'Skriv en begrundelse på mindst 10 tegn.'; end if;
  if handling <> 'ingen' then
    if grundlag not in ('lov', 'vilkaar') or grundlag is null then raise exception 'Vælg, om det er loven eller vilkårene.'; end if;
    if regel is null or char_length(btrim(regel)) < 3 then raise exception 'Skriv, hvilken regel der er brudt.'; end if;
    if fakta is null or char_length(btrim(fakta)) < 10 then raise exception 'Skriv fakta på mindst 10 tegn, uden navne.'; end if;
  end if;
  if handling = 'fjernet' then
    if a.emne = 'opskrift' then update public.opskrifter set fjernet = now() where id = a.opskrift_id;
    else update public.tips set fjernet = now() where id = a.tip_id; end if;
  elsif handling = 'deling_stoppet' then
    update public.opskrifter set deles_med_venner = false, maa_kopieres = false where id = a.opskrift_id;
    delete from public.opskrift_modtagere where opskrift_id = a.opskrift_id;
  end if;
  update public.anmeldelser x set afgjort = now(), handling = anmeldelse_afgoer.handling,
      grundlag = case when anmeldelse_afgoer.handling = 'ingen' then null else anmeldelse_afgoer.grundlag end,
      regel = nullif(btrim(coalesce(anmeldelse_afgoer.regel, '')), ''), fakta = nullif(btrim(coalesce(anmeldelse_afgoer.fakta, '')), ''),
      begrundelse = btrim(anmeldelse_afgoer.begrundelse),
      kategori = adgang.kategori(x.grund, anmeldelse_afgoer.grundlag)
    where x.afgjort is null and (x.id = a.id or (a.opskrift_id is not null and x.opskrift_id = a.opskrift_id) or (a.tip_id is not null and x.tip_id = a.tip_id));
  get diagnostics n = row_count;
  update public.anmeldelser x set sor = adgang.sor(x) where x.handling in ('fjernet', 'deling_stoppet') and x.sor is null and x.afgjort = now();
  return jsonb_build_object('afgjort', n);
end $$;

-- En klage afgøres af Rasmus (aldrig automatisk). Omgjort: ejerens indhold vises igen, eller anmeldelsen åbnes igen til en ny afgørelse.
create or replace function public.klage_afgoer(klage uuid, omgjort boolean, svar text) returns void
language plpgsql security definer set search_path = '' as $$
declare k public.klager; a public.anmeldelser;
begin
  perform adgang.kraev_rasmus_dsa();
  select * into k from public.klager x where x.id = klage;
  if not found or k.afgjort is not null then raise exception 'Klagen er afgjort eller findes ikke.'; end if;
  if svar is null or char_length(btrim(svar)) < 10 then raise exception 'Skriv et svar på mindst 10 tegn.'; end if;
  select * into a from public.anmeldelser x where x.id = k.anmeldelse_id;
  update public.klager x set afgjort = now(), resultat = case when omgjort then 'omgjort' else 'fastholdt' end, svar = btrim(klage_afgoer.svar) where x.id = klage;
  if omgjort and k.rolle = 'ejer' then
    if a.handling = 'fjernet' then
      if a.emne = 'opskrift' then update public.opskrifter set fjernet = null where id = a.opskrift_id;
      else update public.tips set fjernet = null where id = a.tip_id; end if;
    end if;
  elsif omgjort and k.rolle = 'anmelder' then
    update public.anmeldelser x set afgjort = null, handling = null, grundlag = null, regel = null, fakta = null,
      begrundelse = null, kategori = null, sor = null where x.id = a.id and x.handling = 'ingen';
  end if;
end $$;

-- Art. 23: først en advarsel, så en pause af rimelig længde (1-90 dage).
create or replace function public.advarsel_giv(profil uuid, grund text, pause_dage int, begrundelse text, anmeldelse uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare til timestamptz; s text;
begin
  perform adgang.kraev_rasmus_dsa();
  if profil = adgang.mig() then raise exception 'Du kan ikke advare dig selv.'; end if;
  if not exists (select 1 from public.konti k where k.id = profil) then raise exception 'Kontoen findes ikke.'; end if;
  if grund not in ('ulovligt_indhold', 'grundloese_anmeldelser', 'grundloese_klager') then raise exception 'Vælg en grund.'; end if;
  if begrundelse is null or char_length(btrim(begrundelse)) < 10 then raise exception 'Skriv en begrundelse på mindst 10 tegn.'; end if;
  if coalesce(pause_dage, 0) > 0 then
    if pause_dage > 90 then raise exception 'En pause kan højst vare 90 dage.'; end if;
    if not exists (select 1 from public.advarsler v where v.profil_id = profil and v.grund = advarsel_giv.grund and v.slags = 'advarsel') then
      raise exception 'Giv en advarsel først (DSA art. 23).';
    end if;
    til := now() + make_interval(days => pause_dage);
    if grund = 'ulovligt_indhold' then update public.konti k set deling_stop_til = til where k.id = profil;
    else update public.konti k set anmeld_stop_til = til where k.id = profil; end if;
  end if;
  s := case when til is null then 'advarsel' else 'pause' end;
  insert into public.advarsler (profil_id, grund, slags, til, begrundelse, anmeldelse_id, sor)
    values (profil, grund, s, til, btrim(begrundelse), anmeldelse,
      case when s = 'pause' and grund = 'ulovligt_indhold' then jsonb_build_object(
        'decision_provision', 'DECISION_PROVISION_PARTIAL_SUSPENSION', 'end_date_service_restriction', to_char(til, 'YYYY-MM-DD'),
        'decision_ground', 'DECISION_GROUND_INCOMPATIBLE_CONTENT', 'incompatible_content_ground', 'Vilkår punkt 7 (gentagne brud)',
        'incompatible_content_explanation', btrim(begrundelse), 'category', 'STATEMENT_CATEGORY_OTHER_VIOLATION_TC',
        'content_type', '["CONTENT_TYPE_TEXT"]'::jsonb, 'content_date', to_char(now(), 'YYYY-MM-DD'), 'application_date', to_char(now(), 'YYYY-MM-DD'),
        'decision_facts', 'Gentagne opskrifter, der tydeligt var ulovlige, efter en advarsel.', 'source_type', 'SOURCE_VOLUNTARY',
        'automated_detection', 'No', 'automated_decision', 'AUTOMATED_DECISION_NOT_AUTOMATED', 'account_type', 'ACCOUNT_TYPE_PRIVATE',
        'territorial_scope', '["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE","IS","LI","NO"]'::jsonb,
        'puid', 'konto-' || left(md5(profil::text), 12)) end);
end $$;

create or replace function public.tvist_registrer(anmeldelse uuid, modtaget date, afgjort date default null, resultat text default null, gennemfoert boolean default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare ny uuid;
begin
  perform adgang.kraev_rasmus_dsa();
  insert into public.tvister (anmeldelse_id, modtaget, afgjort, resultat, gennemfoert) values (anmeldelse, modtaget, afgjort, resultat, gennemfoert)
    returning id into ny;
  return ny;
end $$;

-- ---------- Tilmelding for alle voksne (Rasmus slår den til i Værkstedet) ----------
create or replace function adgang.tilmelding_tjek(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m text := lower(btrim(coalesce(event->'user'->>'email', '')));
begin
  if exists (select 1 from adgang.flag where navn = 'aaben') then return '{}'::jsonb; end if;
  if m <> '' and exists (select 1 from adgang.invitationer_mail i where i.mail = m and i.udloeber > now()) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Du skal have en invitation for at oprette en konto.'));
end $$;

create or replace function public.tilmelding_aaben() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from adgang.flag where navn = 'aaben')
$$;

create or replace function public.tilmelding_saet(aaben boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform adgang.kraev_rasmus_dsa();
  if aaben then insert into adgang.flag values ('aaben') on conflict do nothing;
  else delete from adgang.flag where navn = 'aaben'; end if;
  return aaben;
end $$;

-- ---------- Vilkår: accepteres ved tilmeldingen og igen, når de ændres ----------
drop function if exists public.profil_opret(text, text, boolean);
create function public.profil_opret(navn text, ikon text, under_15 boolean, vilkaar text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Du skal være logget ind.' using errcode = '42501'; end if;
  if under_15 is null then raise exception 'Svar på, om du er under 15 år.'; end if;
  if exists (select 1 from public.profiler where id = u) then raise exception 'Du har allerede en profil.'; end if;
  if under_15 and not exists (select 1 from adgang.flag where flag.navn = 'boern') then
    raise exception 'Børnekonti kommer snart.' using errcode = 'P0001', hint = 'boern';
  end if;
  insert into public.profiler (id, navn, ikon) values (u, btrim(profil_opret.navn), profil_opret.ikon);
  insert into public.konti (id, voksen_fra, status, vilkaar_version, vilkaar_accepteret)
    values (u, case when under_15 then 'infinity'::date end, case when under_15 then 'laast' else 'aktiv' end,
      case when not under_15 then vilkaar end, case when not under_15 and vilkaar is not null then now() end);
  if under_15 then insert into public.barn_tilladelser (barn_id) values (u); end if;
  return jsonb_build_object('id', u, 'status', case when under_15 then 'laast' else 'aktiv' end);
end $$;

create or replace function public.vilkaar_accepter(version text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if version is null or version !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Ukendt version.'; end if;
  update public.konti set vilkaar_version = version, vilkaar_accepteret = now() where id = adgang.kraev_mig() and voksen_fra is null;
  return true;
end $$;

-- ---------- Aktive brugere: appen kalder konto_set() ved start ----------
create or replace function public.konto_set() returns boolean language sql security definer set search_path = '' as $$
  insert into adgang.aktive (maaned, profil_id)
    select date_trunc('month', now() at time zone 'Europe/Copenhagen')::date, k.id from public.konti k where k.id = auth.uid() and k.status = 'aktiv'
    on conflict do nothing;
  update public.konti set sidst_set = now(), advaret = null
    where id = auth.uid() and (sidst_set < now() - interval '1 hour' or advaret is not null);
  select true;
$$;

-- ---------- Gennemsigtighed (art. 15, 24): kun tal. Kan læses uden login ----------
create or replace function public.gennemsigtighed(aar int) returns jsonb
language sql stable security definer set search_path = '' as $$
  with a as (select * from public.anmeldelser where extract(year from modtaget at time zone 'Europe/Copenhagen') = aar),
  k as (select k.*, x.handling from public.klager k join public.anmeldelser x on x.id = k.anmeldelse_id
        where extract(year from k.modtaget at time zone 'Europe/Copenhagen') = aar),
  t as (select * from public.tvister where extract(year from modtaget) = aar),
  v as (select * from public.advarsler where slags = 'pause' and extract(year from givet at time zone 'Europe/Copenhagen') = aar),
  m as (select maaned, antal from public.dsa_aktive
        union all select date_trunc('month', now() at time zone 'Europe/Copenhagen')::date, count(*)::int from adgang.aktive
          where maaned = date_trunc('month', now() at time zone 'Europe/Copenhagen')::date)
  select jsonb_build_object(
    'aar', aar, 'fra', make_date(aar, 1, 1), 'til', make_date(aar, 12, 31), 'lavet', now(),
    'anmeldelser', jsonb_build_object(
      'i_alt', (select count(*) from a), 'paalidelige', (select count(*) from a where paalidelig),
      'pr_kategori', (select coalesce(jsonb_object_agg(kat, n), '{}'::jsonb) from (select coalesce(kategori, adgang.kategori(grund, grundlag)) kat, count(*) n from a group by 1) x),
      'pr_kategori_paalidelige', (select coalesce(jsonb_object_agg(kat, n), '{}'::jsonb) from (select coalesce(kategori, adgang.kategori(grund, grundlag)) kat, count(*) n from a where paalidelig group by 1) x),
      'handling_lov', (select count(*) from a where handling in ('fjernet', 'deling_stoppet') and grundlag = 'lov'),
      'handling_vilkaar', (select count(*) from a where handling in ('fjernet', 'deling_stoppet') and grundlag = 'vilkaar'),
      'handling_lov_paalidelige', (select count(*) from a where paalidelig and handling in ('fjernet', 'deling_stoppet') and grundlag = 'lov'),
      'handling_vilkaar_paalidelige', (select count(*) from a where paalidelig and handling in ('fjernet', 'deling_stoppet') and grundlag = 'vilkaar'),
      'ingen_handling', (select count(*) from a where handling = 'ingen'),
      'aabne', (select count(*) from a where afgjort is null),
      'median_timer', (select round((percentile_cont(0.5) within group (order by extract(epoch from afgjort - modtaget) / 3600))::numeric, 1) from a where afgjort is not null),
      'median_timer_paalidelige', (select round((percentile_cont(0.5) within group (order by extract(epoch from afgjort - modtaget) / 3600))::numeric, 1) from a where afgjort is not null and paalidelig),
      'politi', (select count(*) from a where politi is not null),
      'automatik', 0),
    'egne_initiativ', 0, 'myndigheder', 0,
    'klager', jsonb_build_object(
      'i_alt', (select count(*) from k),
      'over_fjernet', (select count(*) from k where rolle = 'ejer'),
      'over_ingen_handling', (select count(*) from k where rolle = 'anmelder'),
      'fastholdt', (select count(*) from k where resultat = 'fastholdt'),
      'omgjort', (select count(*) from k where resultat = 'omgjort'),
      'aabne', (select count(*) from k where afgjort is null),
      'median_timer', (select round((percentile_cont(0.5) within group (order by extract(epoch from afgjort - modtaget) / 3600))::numeric, 1) from k where afgjort is not null)),
    'tvister', jsonb_build_object(
      'i_alt', (select count(*) from t), 'fastholdt', (select count(*) from t where resultat = 'fastholdt'),
      'delvist', (select count(*) from t where resultat = 'delvist'), 'omgjort', (select count(*) from t where resultat = 'omgjort'),
      'ingen_afgoerelse', (select count(*) from t where resultat = 'ingen_afgoerelse'),
      'median_dage', (select percentile_cont(0.5) within group (order by afgjort - modtaget) from t where afgjort is not null),
      'gennemfoert', (select count(*) from t where gennemfoert)),
    'pauser', jsonb_build_object(
      'ulovligt_indhold', (select count(*) from v where grund = 'ulovligt_indhold'),
      'grundloese_anmeldelser', (select count(*) from v where grund = 'grundloese_anmeldelser'),
      'grundloese_klager', (select count(*) from v where grund = 'grundloese_klager')),
    'aktive', (select coalesce(jsonb_agg(jsonb_build_object('maaned', maaned, 'antal', antal) order by maaned), '[]'::jsonb) from m
               where maaned > (date_trunc('month', now() at time zone 'Europe/Copenhagen') - interval '12 months')),
    'aar_med_tal', (select coalesce(jsonb_agg(distinct y order by y), '[]'::jsonb) from (
        select extract(year from modtaget at time zone 'Europe/Copenhagen')::int y from public.anmeldelser
        union select extract(year from now() at time zone 'Europe/Copenhagen')::int) z)
  )
$$;

-- Begrundelserne i databasens format (valg B): Rasmus kan hente dem samlet.
create or replace function public.begrundelser_eksport(aar int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform adgang.kraev_rasmus_dsa();
  return (select coalesce(jsonb_agg(s order by d), '[]'::jsonb) from (
    select sor s, afgjort d from public.anmeldelser where sor is not null and extract(year from afgjort at time zone 'Europe/Copenhagen') = aar
    union all select sor, givet from public.advarsler where sor is not null and extract(year from givet at time zone 'Europe/Copenhagen') = aar) x);
end $$;

-- ---------- Det daglige job for DSA (pg_cron kl. 03.27) ----------
-- 1) Afsluttede måneder bliver til et tal. 2) Personoplysninger i anmeldelser og klager fjernes 6 måneder efter afgørelsen
-- (eller når klagen er afgjort). 3) Advarsler mister personens id 12 måneder efter (pausen er slut).
create or replace function adgang.dsa_daglig() returns jsonb language plpgsql security definer set search_path = '' as $$
declare n_m int; n_a int; n_v int; nu date := date_trunc('month', now() at time zone 'Europe/Copenhagen')::date;
begin
  insert into public.dsa_aktive (maaned, antal) select maaned, count(*) from adgang.aktive where maaned < nu group by maaned
    on conflict (maaned) do update set antal = greatest(public.dsa_aktive.antal, excluded.antal);
  delete from adgang.aktive where maaned < nu;
  get diagnostics n_m = row_count;
  update public.anmeldelser a set anmelder = null, anmelder_navn = null, anmelder_mail = null, forklaring = null, indhold = null,
      adresse = null, titel = null, ejer = null, anonym = now()
    where a.anonym is null and a.afgjort < now() - interval '6 months'
      and not exists (select 1 from public.klager k where k.anmeldelse_id = a.id and (k.afgjort is null or k.afgjort > now() - interval '6 months'));
  get diagnostics n_a = row_count;
  update public.klager k set klager = null, forklaring = null, svar = null
    from public.anmeldelser a where a.id = k.anmeldelse_id and a.anonym is not null and (k.klager is not null or k.forklaring is not null);
  update public.advarsler set profil_id = null, begrundelse = null
    where profil_id is not null and coalesce(til, givet) < now() - interval '12 months';
  get diagnostics n_v = row_count;
  return jsonb_build_object('maaneder', n_m, 'anmeldelser', n_a, 'advarsler', n_v);
end $$;
revoke all on function adgang.dsa_daglig() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'kogebog-dsa';
select cron.schedule('kogebog-dsa', '27 2 * * *', 'select adgang.dsa_daglig()');

-- ---------- Slet konto og Hent dine data ----------
-- Når en profil slettes, bliver anmeldelser og klager stående uden navn og mail (id'erne sættes til null af fremmednøglerne).
create or replace function adgang.profil_slettes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.anmeldelser set anmelder_navn = null, anmelder_mail = null where anmelder = old.id;
  return old;
end $$;
revoke all on function adgang.profil_slettes() from public, anon, authenticated;
create trigger profil_slettes before delete on public.profiler for each row execute function adgang.profil_slettes();

do $$ declare d text; begin
  d := pg_get_functiondef('public.min_eksport()'::regprocedure);
  d := replace(d, E'r.ejer = m)\n  );', E'r.ejer = m),\n'
    || E'    ''anmeldelser_fra_dig'', (select coalesce(jsonb_agg(to_jsonb(a) - ''ejer'' - ''anmelder'' - ''sor'' - ''kategori'' order by a.modtaget), ''[]''::jsonb) from public.anmeldelser a where a.anmelder = m),\n'
    || E'    ''afgoerelser_om_dit_indhold'', (select coalesce(jsonb_agg(jsonb_build_object(''emne'', a.emne, ''titel'', a.titel, ''afgjort'', a.afgjort, ''handling'', a.handling, ''grundlag'', a.grundlag, ''regel'', a.regel, ''fakta'', a.fakta, ''begrundelse'', a.begrundelse) order by a.afgjort), ''[]''::jsonb) from public.anmeldelser a where a.ejer = m and a.afgjort is not null),\n'
    || E'    ''klager'', (select coalesce(jsonb_agg(to_jsonb(k) - ''klager'' order by k.modtaget), ''[]''::jsonb) from public.klager k where k.klager = m),\n'
    || E'    ''advarsler'', (select coalesce(jsonb_agg(to_jsonb(v) - ''profil_id'' - ''sor'' order by v.givet), ''[]''::jsonb) from public.advarsler v where v.profil_id = m),\n'
    || E'    ''aktiv_i_maaned'', (select coalesce(jsonb_agg(x.maaned), ''[]''::jsonb) from adgang.aktive x where x.profil_id = m)\n  );');
  if position('anmeldelser_fra_dig' in d) = 0 then raise exception 'min_eksport: ændringen passede ikke'; end if;
  execute d;
end $$;

-- ---------- Rettigheder ----------
revoke all on function adgang.fjernet_vagt(), adgang.kategori(text, text), adgang.sor(public.anmeldelser) from public, anon, authenticated;
revoke all on function adgang.kraev_rasmus_dsa() from public, anon;
grant execute on function adgang.kraev_rasmus_dsa() to authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('anmeld', 'mine_anmeldelser', 'klag', 'anmeldelse_paalidelig', 'anmeldelse_politi',
      'anmeldelse_afgoer', 'klage_afgoer', 'advarsel_giv', 'tvist_registrer', 'tilmelding_saet', 'profil_opret', 'vilkaar_accepter',
      'konto_set', 'begrundelser_eksport') loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
revoke all on function public.gennemsigtighed(int), public.tilmelding_aaben() from public;
grant execute on function public.gennemsigtighed(int), public.tilmelding_aaben() to anon, authenticated;

-- ---------- Migration profiler_fase9_en_afgoerelse_pr_indhold ----------
-- Flere anmeldelser af samme indhold afgøres samlet. Ejeren ser og klager over én afgørelse pr. indhold:
-- mine_anmeldelser()->'afgoerelser' og min_eksport()->'afgoerelser_om_dit_indhold' bruger «distinct on (puid, afgjort)»,
-- og klag() afviser en ny klage fra ejeren, hvis der er klaget over en anden anmeldelse med samme puid og afgørelse.
-- (Den fulde tekst står i migrationen i Supabase.)

-- ---------- Migration profiler_fase9_anmelder_ser_klageresultat ----------
-- mine_anmeldelser()->'anmeldt' får feltet «aendret»: ejerens klage har ændret afgørelsen, og indholdet vises igen.

-- ---------- Migrationer gennemsigtighed_rader_pr_kategori og gennemsigtighed_klager_pr_type (1. dec. 2026) ----------
-- gennemsigtighed(aar)->'anmeldelser'->'rader': pr. kategori fra anmelderens grund (adgang.kategori(grund, null), andet = kategori 17)
-- med antal, pålidelige, mediantid og handlinger efter lov og vilkår. ->'klager'->'pr_type': ejer og anmelder hver for sig.
