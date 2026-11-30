-- Profiler og husstande, fase 3 (del 1): nye tabeller, kolonner, hjælpefunktioner, vagter og politikker.
-- Lægges ved siden af det gamle: de gamle politikker (true) står, til adgang.laas() køres i fase 7.
-- Ingen eksisterende rækker ændres. Filen er den samlede tilstand efter migrationerne profiler_1_skema og profiler_3_rettelser.

-- ---------- Skema til hjælpefunktioner (ikke en del af API'et) ----------
create schema if not exists adgang;
revoke all on schema adgang from public;
grant usage on schema adgang to anon, authenticated;

create table adgang.flag (navn text primary key check (navn in ('laast', 'boern')));
alter table adgang.flag enable row level security;
revoke all on adgang.flag from public, anon, authenticated;

-- ---------- Nye tabeller ----------
create table public.profiler (
  id uuid primary key references auth.users (id) on delete cascade,
  navn text not null check (char_length(btrim(navn)) between 1 and 40),
  ikon text not null check (ikon ~ '^[a-z][a-z-]{0,29}$'),
  oprettet timestamptz not null default now()
);
comment on table public.profiler is 'Navn og ikon. Ses af husstand, venner, forældre og dem, der kan se ens opskrifter.';

create table public.konti (
  id uuid primary key references public.profiler (id) on delete cascade,
  voksen_fra date,             -- 15-årsdagen for et barn ('infinity' indtil en forælder har godkendt). null = 15 år eller ældre
  status text not null default 'aktiv' check (status in ('aktiv', 'laast', 'pause', 'accept', 'slettes')),
  pause_fra timestamptz,
  kan_findes boolean not null default false,
  indstillinger jsonb not null default '{}',
  vilkaar_version text,
  vilkaar_accepteret timestamptz,
  sidst_set timestamptz not null default now()
);
comment on table public.konti is 'Det private om en konto. Ses kun af personen selv og barnets forældre.';

create table public.roller (
  profil_id uuid primary key references public.profiler (id) on delete cascade,
  rolle text not null check (rolle = 'udvikler')
);

create table public.husstande (
  id uuid primary key default gen_random_uuid(),
  navn text not null check (char_length(btrim(navn)) between 1 and 40),
  oprettet timestamptz not null default now()
);

create table public.medlemmer (
  husstand_id uuid not null references public.husstande (id) on delete cascade,
  profil_id uuid not null references public.profiler (id) on delete cascade,
  godkendt boolean not null default true,  -- false: et barn venter på en forælders ja (svar 3)
  oprettet timestamptz not null default now(),
  primary key (husstand_id, profil_id)
);
create index medlemmer_profil on public.medlemmer (profil_id);

create table public.foraeldre (
  barn_id uuid not null references public.profiler (id) on delete cascade,
  voksen_id uuid not null references public.profiler (id) on delete cascade,
  godkendt_af uuid references public.profiler (id) on delete set null,
  oprettet timestamptz not null default now(),
  primary key (barn_id, voksen_id),
  check (barn_id <> voksen_id)
);

create table public.samtykker (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references public.profiler (id) on delete cascade,
  voksen_id uuid references public.profiler (id) on delete set null,
  tekst_version text not null,
  givet timestamptz not null default now(),
  trukket_tilbage timestamptz
);

create table public.barn_tilladelser (
  barn_id uuid primary key references public.profiler (id) on delete cascade,
  dele_ude boolean not null default false,     -- dele uden for husstanden, også foreslå tips
  venner boolean not null default false,
  modtage_ude boolean not null default false,  -- modtage opskrifter uden for husstanden
  findes boolean not null default false,       -- kunne findes ved søgning
  aendret_af uuid references public.profiler (id) on delete set null,
  aendret timestamptz not null default now()
);

create table public.venskaber (
  fra uuid not null references public.profiler (id) on delete cascade,
  til uuid not null references public.profiler (id) on delete cascade,
  accepteret timestamptz,
  oprettet timestamptz not null default now(),
  primary key (fra, til),
  check (fra <> til)
);
create unique index venskaber_par on public.venskaber (least(fra, til), greatest(fra, til));

create table public.links (
  id uuid primary key default gen_random_uuid(),
  slags text not null check (slags in ('husstand', 'ven', 'opskrift', 'samtykke')),
  token_hash text not null unique,
  fra uuid not null references public.profiler (id) on delete cascade,
  husstand_id uuid references public.husstande (id) on delete cascade,
  opskrift_id uuid references public.opskrifter (id) on delete cascade,
  engangs boolean not null,
  udloeber timestamptz not null default now() + interval '14 days',
  brugt timestamptz,
  oprettet timestamptz not null default now()
);

create table public.opskrift_modtagere (
  opskrift_id uuid not null references public.opskrifter (id) on delete cascade,
  profil_id uuid not null references public.profiler (id) on delete cascade,
  oprettet timestamptz not null default now(),
  primary key (opskrift_id, profil_id)
);

create table public.overdragelser (
  opskrift_id uuid primary key references public.opskrifter (id) on delete cascade,
  fra uuid references public.profiler (id) on delete set null,
  til uuid not null references public.profiler (id) on delete cascade,
  oprettet timestamptz not null default now(),
  udloeber timestamptz not null default now() + interval '14 days'
);

create table public.rasmus_adgang (
  id uuid primary key default gen_random_uuid(),
  opskrift_id uuid,
  ejer uuid not null references public.profiler (id) on delete cascade,
  formaal text not null check (formaal in ('fejlretning', 'hjaelp')),
  begrundelse text not null check (char_length(btrim(begrundelse)) >= 5),
  tidspunkt timestamptz not null default now()
);
comment on table public.rasmus_adgang is 'Log over Rasmus'' adgang til private opskrifter (valg 30). Funktionen bygges i fase 12.';

create table public.vaerksted (
  noegle text primary key,
  data jsonb not null default '{}',
  opdateret timestamptz not null default now()
);

create table public.ingrediens_husstande (
  ingrediens_id uuid not null references public.ingredienser (id) on delete cascade,
  husstand_id uuid not null references public.husstande (id) on delete cascade,
  primary key (ingrediens_id, husstand_id)
);

-- ---------- Nye kolonner på de gamle tabeller (tomme, til overgangen i fase 5) ----------
alter table public.opskrifter
  add column ejer uuid references public.profiler (id) on delete set null,
  add column husstand_id uuid references public.husstande (id) on delete set null,
  add column ophav text check (ophav = 'importeret' or ophav ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  add column deles_med_venner boolean not null default false,
  add column maa_kopieres boolean not null default false,
  add column noter text,
  add column kilde_url text check (kilde_url is null or kilde_url ~* '^https?://');
comment on column public.opskrifter.ophav is 'Mærket (valg 21): importeret eller id på den, der lavede opskriften. Låst, når det er sat.';
create index opskrifter_ejer on public.opskrifter (ejer);
create index opskrifter_husstand on public.opskrifter (husstand_id);

alter table public.opskrift_billeder add column fra_kilde boolean not null default false;

alter table public.tips
  add column ejer uuid references public.profiler (id) on delete cascade,
  add column status text check (status in ('personlig', 'foreslaaet', 'afvist')),
  add constraint tips_ejer_status check ((ejer is null) = (status is null));
comment on column public.tips.ejer is 'Tom = appens tip (valg 36).';

alter table public.favoritter
  add column profil_id uuid references public.profiler (id) on delete cascade,
  add column husstand_id uuid references public.husstande (id) on delete cascade,
  add constraint favoritter_en_slags check (num_nonnulls(profil_id, husstand_id) <= 1),
  alter column bruger_id drop not null;
create unique index favoritter_profil on public.favoritter (opskrift_id, profil_id) where profil_id is not null;
create unique index favoritter_husstand on public.favoritter (opskrift_id, husstand_id) where husstand_id is not null;

alter table public.stjerner
  add column profil_id uuid references public.profiler (id) on delete set null,
  add column husstand_id uuid references public.husstande (id) on delete cascade,
  alter column bruger_id drop not null;
create unique index stjerner_svar on public.stjerner (opskrift_id, husstand_id, profil_id) where profil_id is not null;

alter table public.hjemme add column husstand_id uuid references public.husstande (id) on delete cascade;
-- Én vare pr. husstand. Uden husstand (i dag) gælder det samme som før: én vare i alt.
alter table public.hjemme drop constraint hjemme_ingrediens_id_key;
create unique index hjemme_vare on public.hjemme (coalesce(husstand_id, '00000000-0000-0000-0000-000000000000'::uuid), ingrediens_id);

alter table public.indkob add column husstand_id uuid references public.husstande (id) on delete cascade;
alter table public.madplan add column husstand_id uuid references public.husstande (id) on delete cascade;
create unique index madplan_husstand on public.madplan (husstand_id) where husstand_id is not null;

-- ---------- Hjælpefunktioner (valg 5) ----------
-- mig(): den aktive bruger, kun hvis kontoen er aktiv (ikke låst, på pause eller ved at blive slettet).
create function adgang.mig() returns uuid language sql stable security definer set search_path = '' as $$
  select k.id from public.konti k where k.id = auth.uid() and k.status = 'aktiv'
$$;

create function adgang.laast() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from adgang.flag where navn = 'laast')
$$;

create function adgang.er_rasmus() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.roller r where r.profil_id = adgang.mig() and r.rolle = 'udvikler')
$$;

create function adgang.er_voksen(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.konti k where k.id = p and (k.voksen_fra is null or k.voksen_fra <= current_date))
$$;

-- maa(p, hvad): voksne må alt. Et barn kun det, en voksen har slået til (valg 17).
create function adgang.maa(p uuid, hvad text) returns boolean language sql stable security definer set search_path = '' as $$
  select adgang.er_voksen(p) or coalesce((select case hvad when 'dele_ude' then t.dele_ude when 'venner' then t.venner
    when 'modtage_ude' then t.modtage_ude when 'findes' then t.findes else false end
    from public.barn_tilladelser t where t.barn_id = p), false)
$$;

create function adgang.er_medlem(h uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select h is not null and exists (select 1 from public.medlemmer m where m.husstand_id = h and m.profil_id = adgang.mig() and m.godkendt)
$$;

create function adgang.er_voksen_i(h uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select adgang.er_medlem(h) and adgang.er_voksen(adgang.mig())
$$;

create function adgang.deler_husstand(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.medlemmer a join public.medlemmer b on b.husstand_id = a.husstand_id
    where a.profil_id = adgang.mig() and b.profil_id = p and a.godkendt and b.godkendt)
$$;

create function adgang.er_ven(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venskaber v where v.accepteret is not null
    and ((v.fra = adgang.mig() and v.til = p) or (v.fra = p and v.til = adgang.mig())))
    and adgang.maa(adgang.mig(), 'venner') and adgang.maa(p, 'venner')
$$;

create function adgang.er_foraelder(barn uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.foraeldre f join public.konti k on k.id = f.barn_id
    where f.barn_id = barn and f.voksen_id = adgang.mig() and k.voksen_fra > current_date)
$$;

-- Må mig styre barnets tilladelser? En forælder, eller en voksen i en af barnets husstande (punkt 16).
create function adgang.styrer_barn(barn uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select not adgang.er_voksen(barn) and (adgang.er_foraelder(barn) or (adgang.er_voksen(adgang.mig()) and adgang.deler_husstand(barn)))
$$;

-- adgang_til(opskrift): 'hel', 'begraenset' (importeret og delt udefra, valg 22) eller null.
create function adgang.adgang_til(o uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare r public.opskrifter; m uuid := adgang.mig();
begin
  if m is null or o is null then return null; end if;
  select * into r from public.opskrifter where id = o;
  if not found then return null; end if;
  if r.ejer = m or adgang.er_medlem(r.husstand_id) or adgang.er_foraelder(r.ejer) then return 'hel'; end if;
  if not adgang.maa(m, 'modtage_ude') then return null; end if;
  if not (exists (select 1 from public.overdragelser x where x.opskrift_id = o and x.til = m)
     or (adgang.maa(r.ejer, 'dele_ude') and (
          (r.deles_med_venner and adgang.er_ven(r.ejer))
          or exists (select 1 from public.opskrift_modtagere x where x.opskrift_id = o and x.profil_id = m)))) then
    return null;
  end if;
  return case when r.ophav is not null and r.ophav <> 'importeret' then 'hel' else 'begraenset' end;
end $$;

create function adgang.kan_rette(o uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.opskrifter r where r.id = o and adgang.mig() is not null
    and (r.ejer = adgang.mig() or adgang.er_medlem(r.husstand_id)))
$$;

create function adgang.kan_se_profil(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select p = auth.uid() or (adgang.mig() is not null and (
    adgang.deler_husstand(p) or adgang.er_ven(p) or adgang.er_foraelder(p)
    or exists (select 1 from public.foraeldre f where f.barn_id = adgang.mig() and f.voksen_id = p)
    or exists (select 1 from public.medlemmer m where m.profil_id = p and adgang.er_medlem(m.husstand_id))  -- også et barn, der venter
    or exists (select 1 from public.venskaber v where (v.fra = p and v.til = adgang.mig()) or (v.til = p and v.fra = adgang.mig()))
    or exists (select 1 from public.overdragelser x where (x.fra = p and x.til = adgang.mig()) or (x.til = p and x.fra = adgang.mig()))
    or exists (select 1 from public.opskrift_modtagere x join public.opskrifter o on o.id = x.opskrift_id
               where x.profil_id = p and o.ejer = adgang.mig())
    or exists (select 1 from public.opskrifter o where (o.ejer = p or o.ophav = p::text) and adgang.adgang_til(o.id) is not null)))
$$;

-- Foreløbige ingredienser (valg 24). Som funktion, så anon ikke skal have adgang til ingrediens_husstande.
create function adgang.ser_foreloebig(i uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select adgang.er_rasmus() or exists (select 1 from public.ingrediens_husstande x where x.ingrediens_id = i and adgang.er_medlem(x.husstand_id))
$$;

create function adgang.kan_se_fil(navn text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare o uuid; a text;
begin
  begin o := split_part(navn, '/', 1)::uuid; exception when others then return false; end;
  a := adgang.adgang_til(o);
  if a = 'hel' then return true; end if;
  return a = 'begraenset' and exists (select 1 from public.opskrift_billeder b
    where b.opskrift_id = o and not b.fra_kilde and navn in (b.sti || '.jpg', b.sti || '-s.jpg'));
end $$;

create function adgang.kan_rette_fil(navn text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return adgang.kan_rette(split_part(navn, '/', 1)::uuid);
exception when others then return false;
end $$;

-- Værkstedets funktioner: når databasen er låst, kun Rasmus. Kald fra SQL (ingen rolle i tokenet) er altid tilladt.
create function adgang.kraev_rasmus() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if adgang.laast() and coalesce(auth.role(), '') in ('anon', 'authenticated') and not adgang.er_rasmus() then
    raise exception 'Kun Rasmus kan bruge Værkstedet.' using errcode = '42501';
  end if;
end $$;

revoke all on all functions in schema adgang from public;
grant execute on all functions in schema adgang to anon, authenticated;

-- ---------- Vagter (rækker, som politikker ikke kan beskytte kolonne for kolonne) ----------
-- Gælder kun kald med en bruger-token (current_user = authenticated). Låste funktioner kører som ejeren og går fri.
-- Vagterne er almindelige funktioner (ikke security definer), så current_user er den, der kaldte.
create function adgang.opskrift_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.ophav is not null and new.ophav is distinct from old.ophav then
    raise exception 'Mærket på en opskrift kan ikke ændres.' using errcode = '42501';
  end if;
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then
    new.ejer := auth.uid();
    new.ophav := case when new.kilde = 'importeret' then 'importeret' else auth.uid()::text end;
    if new.deles_med_venner and not adgang.maa(auth.uid(), 'dele_ude') then
      raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.ejer is distinct from old.ejer then
    raise exception 'Ejeren skiftes kun ved en overdragelse.' using errcode = '42501';
  end if;
  new.kilde := old.kilde;  -- mærket låses (punkt 48)
  if (new.husstand_id, new.deles_med_venner, new.maa_kopieres) is distinct from (old.husstand_id, old.deles_med_venner, old.maa_kopieres) then
    if old.ejer is distinct from auth.uid() then
      raise exception 'Kun ejeren kan ændre, hvem der kan se opskriften.' using errcode = '42501';
    end if;
    if new.husstand_id is not null and not adgang.er_medlem(new.husstand_id) then
      raise exception 'Du er ikke med i den husstand.' using errcode = '42501';
    end if;
    if (new.deles_med_venner and not old.deles_med_venner) and not adgang.maa(auth.uid(), 'dele_ude') then
      raise exception 'Et barn skal have lov af en voksen for at dele uden for husstanden.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger opskrift_vagt before insert or update on public.opskrifter for each row execute function adgang.opskrift_vagt();

create function adgang.tip_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'INSERT' then new.ejer := auth.uid(); new.status := 'personlig'; return new; end if;
  if new.ejer is distinct from old.ejer or new.status is distinct from old.status then
    raise exception 'Brug «Foreslå til alle» eller «Træk forslaget tilbage».' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger tip_vagt before insert or update on public.tips for each row execute function adgang.tip_vagt();

create function adgang.konto_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if (new.id, new.voksen_fra, new.status, new.pause_fra, new.vilkaar_version, new.vilkaar_accepteret)
     is distinct from (old.id, old.voksen_fra, old.status, old.pause_fra, old.vilkaar_version, old.vilkaar_accepteret) then
    raise exception 'Det kan kun ændres gennem appens funktioner.' using errcode = '42501';
  end if;
  if new.kan_findes and not old.kan_findes and not adgang.maa(new.id, 'findes') then
    raise exception 'Et barn skal have lov af en voksen for at kunne findes.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger konto_vagt before update on public.konti for each row execute function adgang.konto_vagt();

create function adgang.svar_vagt() returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then new.profil_id := auth.uid();
    elsif (new.profil_id, new.husstand_id, new.opskrift_id) is distinct from (old.profil_id, old.husstand_id, old.opskrift_id) then
      raise exception 'Kun stjernerne kan ændres.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger svar_vagt before insert or update on public.stjerner for each row execute function adgang.svar_vagt();

-- ---------- RLS på de nye tabeller ----------
do $$ declare t text; begin
  foreach t in array array['profiler','konti','roller','husstande','medlemmer','foraeldre','samtykker','barn_tilladelser','venskaber',
    'links','opskrift_modtagere','overdragelser','rasmus_adgang','vaerksted','ingrediens_husstande'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Ingen politik giver anon noget i de nye tabeller. Skrivning sker for det meste gennem de låste funktioner (del 2).
create policy laes on public.profiler for select to authenticated using (adgang.kan_se_profil(id));
create policy ret on public.profiler for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy laes on public.konti for select to authenticated using (id = auth.uid() or adgang.er_foraelder(id));
create policy ret on public.konti for update to authenticated using (id = adgang.mig()) with check (id = adgang.mig());

create policy laes on public.roller for select to authenticated using (profil_id = auth.uid());

create policy laes on public.husstande for select to authenticated
  using (exists (select 1 from public.medlemmer m where m.husstand_id = id and m.profil_id = adgang.mig()));
create policy ret on public.husstande for update to authenticated using (adgang.er_medlem(id)) with check (adgang.er_medlem(id));

create policy laes on public.medlemmer for select to authenticated
  using (profil_id = adgang.mig() or adgang.er_medlem(husstand_id) or adgang.er_foraelder(profil_id));

create policy laes on public.foraeldre for select to authenticated
  using (barn_id = auth.uid() or voksen_id = adgang.mig() or adgang.er_foraelder(barn_id));

create policy laes on public.samtykker for select to authenticated
  using (barn_id = auth.uid() or voksen_id = adgang.mig() or adgang.er_foraelder(barn_id));

create policy laes on public.barn_tilladelser for select to authenticated
  using (barn_id = auth.uid() or adgang.styrer_barn(barn_id));

create policy laes on public.venskaber for select to authenticated using (fra = adgang.mig() or til = adgang.mig());
create policy slet on public.venskaber for delete to authenticated using (fra = adgang.mig() or til = adgang.mig());

create policy laes on public.links for select to authenticated using (fra = auth.uid());
create policy slet on public.links for delete to authenticated using (fra = auth.uid());

create policy laes on public.opskrift_modtagere for select to authenticated
  using (profil_id = adgang.mig() or exists (select 1 from public.opskrifter o where o.id = opskrift_id and o.ejer = adgang.mig()));
create policy slet on public.opskrift_modtagere for delete to authenticated
  using (profil_id = adgang.mig() or exists (select 1 from public.opskrifter o where o.id = opskrift_id and o.ejer = adgang.mig()));

create policy laes on public.overdragelser for select to authenticated using (fra = adgang.mig() or til = adgang.mig());
create policy slet on public.overdragelser for delete to authenticated using (fra = adgang.mig());

create policy laes on public.rasmus_adgang for select to authenticated using (ejer = adgang.mig());

create policy rasmus on public.vaerksted for all to authenticated using (adgang.er_rasmus()) with check (adgang.er_rasmus());

create policy laes on public.ingrediens_husstande for select to authenticated using (adgang.er_medlem(husstand_id) or adgang.er_rasmus());
create policy rasmus on public.ingrediens_husstande for all to authenticated using (adgang.er_rasmus()) with check (adgang.er_rasmus());

-- ---------- Nye politikker på de gamle tabeller (kun authenticated; de gamle true-politikker står ved siden af) ----------
create policy ny_laes on public.opskrifter for select to authenticated using (adgang.adgang_til(id) = 'hel');
create policy ny_opret on public.opskrifter for insert to authenticated
  with check (adgang.mig() is not null and ejer = adgang.mig() and (husstand_id is null or adgang.er_medlem(husstand_id)));
create policy ny_ret on public.opskrifter for update to authenticated
  using (ejer = adgang.mig() or adgang.er_medlem(husstand_id))
  with check (ejer = adgang.mig() or adgang.er_medlem(husstand_id));
create policy ny_slet on public.opskrifter for delete to authenticated using (ejer = adgang.mig());

create policy ny_laes on public.opskrift_billeder for select to authenticated
  using (case adgang.adgang_til(opskrift_id) when 'hel' then true when 'begraenset' then not fra_kilde else false end);
create policy ny_skriv on public.opskrift_billeder for all to authenticated
  using (adgang.kan_rette(opskrift_id)) with check (adgang.kan_rette(opskrift_id));

create policy ny_laes on public.tips for select to authenticated using (
  adgang.mig() is not null and (ejer is null or ejer = adgang.mig() or adgang.deler_husstand(ejer)
    or (status = 'foreslaaet' and adgang.er_rasmus())));
create policy ny_opret on public.tips for insert to authenticated with check (adgang.mig() is not null and ejer = adgang.mig());
create policy ny_ret on public.tips for update to authenticated
  using (ejer = adgang.mig() or (ejer is null and adgang.er_rasmus()))
  with check (ejer = adgang.mig() or (ejer is null and adgang.er_rasmus()));
create policy ny_slet on public.tips for delete to authenticated
  using (ejer = adgang.mig() or (ejer is null and adgang.er_rasmus()));

create policy ny_alt on public.favoritter for all to authenticated
  using (adgang.adgang_til(opskrift_id) is not null and (profil_id = adgang.mig() or adgang.er_medlem(husstand_id)))
  with check (adgang.adgang_til(opskrift_id) is not null and (profil_id = adgang.mig() or adgang.er_medlem(husstand_id)));

create policy ny_laes on public.stjerner for select to authenticated
  using (adgang.er_medlem(husstand_id) and adgang.adgang_til(opskrift_id) is not null);
create policy ny_skriv on public.stjerner for all to authenticated
  using (profil_id = adgang.mig() and adgang.er_medlem(husstand_id) and adgang.adgang_til(opskrift_id) is not null)
  with check (profil_id = adgang.mig() and adgang.er_medlem(husstand_id) and adgang.adgang_til(opskrift_id) is not null);

create policy ny_alt on public.hjemme for all to authenticated using (adgang.er_medlem(husstand_id)) with check (adgang.er_medlem(husstand_id));
create policy ny_alt on public.indkob for all to authenticated using (adgang.er_medlem(husstand_id)) with check (adgang.er_medlem(husstand_id));
create policy ny_alt on public.madplan for all to authenticated
  using (adgang.er_medlem(husstand_id) or (husstand_id is null and adgang.er_rasmus()))
  with check (adgang.er_medlem(husstand_id) or (husstand_id is null and adgang.er_rasmus()));

-- Kataloget og layoutet: alle læser, kun Rasmus skriver (valg 24). Foreløbige ingredienser ses kun af deres husstande og Rasmus.
create policy ny_laes on public.ingredienser for select to anon, authenticated using (not foreloebig or adgang.ser_foreloebig(id));
do $$ declare t text; begin
  foreach t in array array['ingrediens_kategorier','ingrediens_regler','tilpasning','objekter'] loop
    execute format('create policy ny_laes on public.%I for select to anon, authenticated using (true)', t);
  end loop;
  foreach t in array array['ingredienser','ingrediens_kategorier','ingrediens_regler','tilpasning','objekter',
      'ingrediens_backup','ingrediens_gennemgang','ingrediens_tvivl','metoder'] loop
    execute format('create policy ny_rasmus on public.%I for all to authenticated using (adgang.er_rasmus()) with check (adgang.er_rasmus())', t);
  end loop;
end $$;
-- Brugere melder nye ingredienser til gennemgang (fund 6). Kun Rasmus læser dem.
create policy ny_meld on public.ingrediens_gennemgang for insert to authenticated with check (adgang.mig() is not null);

-- ---------- Lageret (stien er <opskrift_id>/…, valg 23) ----------
create policy ny_billeder_laes on storage.objects for select to authenticated
  using (bucket_id = 'opskrift-billeder' and adgang.kan_se_fil(name));
create policy ny_billeder_gem on storage.objects for insert to authenticated
  with check (bucket_id = 'opskrift-billeder' and adgang.kan_rette_fil(name));
create policy ny_billeder_ret on storage.objects for update to authenticated
  using (bucket_id = 'opskrift-billeder' and adgang.kan_rette_fil(name))
  with check (bucket_id = 'opskrift-billeder' and adgang.kan_rette_fil(name));
create policy ny_billeder_slet on storage.objects for delete to authenticated
  using (bucket_id = 'opskrift-billeder' and adgang.kan_rette_fil(name));
