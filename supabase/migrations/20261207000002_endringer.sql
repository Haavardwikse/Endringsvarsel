-- Steg 3: sende endringer og registrere svar.
-- Status endres bare her, i funksjoner som sjekker tilgang og låser raden.

-- Kontraktssum etter godkjente endringer akkurat nå (brukes som «før denne endringen» ved sending).
create or replace function public.current_contract_sum(p_project uuid) returns numeric
language sql stable security definer set search_path = '' as $$
  select coalesce(p.contract_sum, 0) + coalesce((
    select sum(c.amount) from public.changes c where c.project_id = p.id and c.status = 'godkjent'), 0)
  from public.projects p where p.id = p_project
$$;
revoke all on function public.current_contract_sum(uuid) from public, anon;
grant execute on function public.current_contract_sum(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Send endring: utkast → sendt. Lagrer «før»-summen og hvem den gikk til (rolle på sendetidspunktet).
-- PDF og e-post lages etterpå av serveren.
-- ---------------------------------------------------------------------------
create or replace function public.send_change(p_change uuid) returns public.changes
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  c public.changes;
  n int;
begin
  select * into c from public.changes where id = p_change for update;
  if not found or not public.is_internal_member(c.project_id) then
    raise exception 'Fant ikke endringen' using errcode = '42501';
  end if;
  if c.status <> 'utkast' then raise exception 'Endringen er allerede sendt' using errcode = '55000'; end if;
  if c.amount is null then raise exception 'Beløp mangler' using errcode = '23514'; end if;
  if length(trim(c.title)) = 0 then raise exception 'Tittel mangler' using errcode = '23514'; end if;

  update public.changes
     set status = 'sendt', sent_at = now(), sent_by = me,
         before_sum = public.current_contract_sum(c.project_id)
   where id = c.id
  returning * into c;

  insert into public.change_recipients (change_id, user_id, email, role_at_send)
  select c.id, u.id, u.email, m.role
    from public.project_members m join public.users u on u.id = m.user_id
   where m.project_id = c.project_id;
  get diagnostics n = row_count;

  insert into public.events (company_id, project_id, change_id, actor_user_id, type, data)
  select p.company_id, c.project_id, c.id, me, 'change.sent',
         jsonb_build_object('nr', c.nr, 'amount', c.amount, 'before_sum', c.before_sum, 'recipients', n)
    from public.projects p where p.id = c.project_id;
  return c;
end $$;
revoke all on function public.send_change(uuid) from public, anon;
grant execute on function public.send_change(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Registrer svar: sendt → godkjent/avvist. Det første svaret gjelder (raden låses, status sjekkes).
--  * 'manual': registrert av en intern deltaker for en deltaker som svarte på telefon eller i møte.
--  * 'confirm_page' og 'email_reply': kalles av serveren (service_role) etter at token eller e-post er sjekket.
--    Den som svarer må være godkjenner.
-- Returnerer endringen. Var den allerede besvart, returneres den uendret (sjekk status og decided_by).
-- ---------------------------------------------------------------------------
create or replace function public.decide_change(
  p_change uuid,
  p_decided_by uuid,
  p_status public.change_status,
  p_comment text,
  p_via public.decision_via,
  p_ip inet default null,
  p_user_agent text default null
) returns public.changes
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  c public.changes;
  is_server boolean := coalesce(auth.role(), '') = 'service_role' or (me is null and current_setting('role', true) in ('postgres', 'none', ''));
begin
  if p_status not in ('godkjent', 'avvist') then raise exception 'Ugyldig svar' using errcode = '22023'; end if;
  if p_status = 'avvist' and length(trim(coalesce(p_comment, ''))) = 0 then
    raise exception 'Skriv en kommentar når du avviser' using errcode = '23514';
  end if;

  select * into c from public.changes where id = p_change for update;
  if not found then raise exception 'Fant ikke endringen' using errcode = '42501'; end if;

  if p_via = 'manual' then
    if me is null or not public.is_internal_member(c.project_id) then
      raise exception 'Ingen tilgang' using errcode = '42501';
    end if;
    if not exists (select 1 from public.project_members where project_id = c.project_id and user_id = p_decided_by) then
      raise exception 'Personen er ikke med i prosjektet' using errcode = '23514';
    end if;
  else
    if not is_server then raise exception 'Ingen tilgang' using errcode = '42501'; end if;
    if not exists (select 1 from public.project_members
                   where project_id = c.project_id and user_id = p_decided_by and role = 'approver') then
      raise exception 'Bare godkjennere kan svare' using errcode = '42501';
    end if;
  end if;

  if c.status <> 'sendt' then
    return c; -- allerede besvart (eller ikke sendt): første svar gjelder
  end if;

  update public.changes
     set status = p_status, decided_at = now(), decided_by = p_decided_by,
         decision_comment = nullif(trim(p_comment), ''), decision_via = p_via
   where id = c.id
  returning * into c;

  insert into public.events (company_id, project_id, change_id, actor_user_id, type, data, ip, user_agent)
  select p.company_id, c.project_id, c.id, coalesce(me, p_decided_by), 'change.decided',
         jsonb_build_object('nr', c.nr, 'status', p_status, 'via', p_via, 'decided_by', p_decided_by,
                            'comment', c.decision_comment, 'registered_by', me),
         p_ip, p_user_agent
    from public.projects p where p.id = c.project_id;
  return c;
end $$;
revoke all on function public.decide_change(uuid, uuid, public.change_status, text, public.decision_via, inet, text) from public, anon;
grant execute on function public.decide_change(uuid, uuid, public.change_status, text, public.decision_via, inet, text) to authenticated, service_role;

-- Logg også nye utkast (hvem laget hva, når).
create or replace function public.log_change_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.events (company_id, project_id, change_id, actor_user_id, type, data)
  select p.company_id, new.project_id, new.id, coalesce(auth.uid(), new.created_by), 'change.created', jsonb_build_object('nr', new.nr)
    from public.projects p where p.id = new.project_id;
  return new;
end $$;
create trigger changes_log_created after insert on public.changes
  for each row execute function public.log_change_created();

-- Utkast kan slettes, men loggen kan ikke endres. Loggen beholder derfor endringens id som historikk
-- uten fremmednøkkel, slik at sletting av et utkast ikke stoppes av logg-radene.
alter table public.events drop constraint events_change_id_fkey;

-- Filer: interne kan slette bilder fra utkast (stien er <prosjekt>/bilder/<endring>/…).
create policy "bilder: slett som intern" on storage.objects for delete to authenticated
  using (bucket_id = 'prosjekter'
         and (string_to_array(name, '/'))[2] = 'bilder'
         and public.is_internal_member(public.storage_project_id(name)));

-- Mottakere: serveren oppdaterer Message-ID og leveringsstatus.
create index if not exists change_recipients_change on public.change_recipients (change_id);

-- Løpenummeret settes alltid av triggeren. Standardverdien gjør bare at klienten slipper å sende det.
alter table public.changes alter column nr set default 0;
