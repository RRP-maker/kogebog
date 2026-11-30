-- Profiler og husstande, fase 4: kun inviterede kan oprette en konto (valg 8).
-- Supabase Auth kalder adgang.tilmelding_tjek, før en ny bruger oprettes (Auth Hook «Before User Created»).
-- Gælder alle tre måder: kode på mail, adgangskode og Google. Et login på en konto, der findes, kalder den ikke.
-- Fase 9 åbner tilmeldingen for voksne ved at ændre funktionen.

create table adgang.invitationer_mail (
  mail text primary key check (mail = lower(btrim(mail)) and mail like '%_@_%'),
  oprettet timestamptz not null default now(),
  udloeber timestamptz not null default now() + interval '14 days'  -- som andre links (valg 19)
);
comment on table adgang.invitationer_mail is 'Mails, der må oprette en konto, til tilmeldingen åbner (fase 9). Slettes, når kontoen findes.';
alter table adgang.invitationer_mail enable row level security;
revoke all on adgang.invitationer_mail from public, anon, authenticated;

create function adgang.tilmelding_tjek(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m text := lower(btrim(coalesce(event->'user'->>'email', '')));
begin
  if m <> '' and exists (select 1 from adgang.invitationer_mail i where i.mail = m and i.udloeber > now()) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403,
    'message', 'Du skal have en invitation for at oprette en konto.'));
end $$;
revoke execute on function adgang.tilmelding_tjek(jsonb) from public, anon, authenticated;
grant usage on schema adgang to supabase_auth_admin;
grant execute on function adgang.tilmelding_tjek(jsonb) to supabase_auth_admin;

-- Invitationen er brugt, når kontoen findes
create function adgang.invitation_brugt() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from adgang.invitationer_mail where mail = lower(btrim(new.email));
  return new;
end $$;
revoke execute on function adgang.invitation_brugt() from public, anon, authenticated;
create trigger invitation_brugt after insert on auth.users for each row execute function adgang.invitation_brugt();
