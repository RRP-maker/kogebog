-- Profiler og husstande, fase 12: Rasmus' adgang til private opskrifter (valg 30, lovgivning K1 og K9).
-- Migration profiler_12_rasmus_adgang. Tabellen rasmus_adgang findes fra fase 3 (1-skema.sql), og ejeren kan læse sine egne rækker.
-- Formålene er kun fejlretning (når en fejl ikke kan løses med tal, id'er eller logs) og hjælp efter ejerens anmodning.
-- Adgangen går kun gennem rasmus_aabn, som skriver loggen først. Ingen række i loggen = ingen opskrift. Billeder gives ikke (dataminimering).

-- Loggen skrives kun af funktionen. Ingen kan rette eller slette en række (sletning sker kun med ejerens konto).
revoke insert, update, delete, truncate on public.rasmus_adgang from authenticated, anon;
alter table public.rasmus_adgang add constraint rasmus_adgang_begrundelse_laengde check (char_length(begrundelse) <= 500);

create or replace function public.rasmus_aabn(opskrift uuid, formaal text, begrundelse text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m uuid := adgang.kraev_mig(); o public.opskrifter; b text := btrim(coalesce(begrundelse, ''));
begin
  if not adgang.er_rasmus() then raise exception 'Kun Rasmus kan åbne andres opskrifter på denne måde.' using errcode = '42501'; end if;
  if formaal is null or formaal not in ('fejlretning', 'hjaelp') then
    raise exception 'Vælg et formål: fejlretning eller hjælp, som ejeren har bedt om.' using errcode = 'P0001';
  end if;
  if char_length(b) < 5 then raise exception 'Skriv en begrundelse. Ejeren kan læse den.' using errcode = 'P0001'; end if;
  if char_length(b) > 500 then raise exception 'Begrundelsen må højst være 500 tegn.' using errcode = 'P0001'; end if;
  select * into o from public.opskrifter x where x.id = opskrift;
  if not found then raise exception 'Opskriften findes ikke.' using errcode = 'P0001'; end if;
  if o.ejer is null or o.ejer = m then raise exception 'Det er din egen opskrift. Åbn den som normalt.' using errcode = 'P0001'; end if;
  insert into public.rasmus_adgang (opskrift_id, ejer, formaal, begrundelse) values (o.id, o.ejer, formaal, b);
  return (to_jsonb(o) - 'billede_url') || jsonb_build_object(
    'billeder', (select count(*) from public.opskrift_billeder ob where ob.opskrift_id = o.id));
end $$;
revoke all on function public.rasmus_aabn(uuid, text, text) from public, anon;
grant execute on function public.rasmus_aabn(uuid, text, text) to authenticated;
comment on function public.rasmus_aabn(uuid, text, text) is 'Valg 30: Rasmus åbner en andens opskrift (uden billeder). Skriver formål og begrundelse i rasmus_adgang, som ejeren kan se.';
