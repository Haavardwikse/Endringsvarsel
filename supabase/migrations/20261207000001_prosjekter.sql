-- Steg 2: prosjekter, deltakere og invitasjoner.

-- ---------------------------------------------------------------------------
-- Invitasjoner («Bli med i prosjektet»). Bare hash av tokenet lagres.
-- ---------------------------------------------------------------------------
create table public.invite_tokens (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  invited_by uuid references public.users (id) on delete set null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index on public.invite_tokens (user_id);
alter table public.invite_tokens enable row level security;
-- Ingen policy: bare serveren leser og skriver invitasjoner.
revoke all on public.invite_tokens from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Prosjektkode: forbokstavene i navnet (3–4 bokstaver), med tall ved kollisjon.
-- «Fjordby skole – grunnarbeider» → fsg, fsg2 …  Unik i hele systemet.
-- ---------------------------------------------------------------------------
create or replace function public.project_code_base(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  w text[];
  base text := '';
  clean text;
begin
  clean := lower(translate(p_name, 'ÆØÅæøåÉéÈèÜüÖöÄä', 'aoaaoaeeeeuuooaa'));
  clean := regexp_replace(clean, '[^a-z ]', ' ', 'g');
  w := array_remove(regexp_split_to_array(trim(clean), '\s+'), '');
  if array_length(w, 1) >= 3 then
    base := left(w[1], 1) || left(w[2], 1) || left(w[3], 1);
  elsif array_length(w, 1) = 2 then
    base := left(w[1], 2) || left(w[2], 1);
  elsif array_length(w, 1) = 1 then
    base := left(w[1], 3);
  end if;
  if length(base) < 3 then
    base := rpad(base, 3, 'x');
  end if;
  return base;
end $$;

create or replace function public.next_project_code(p_name text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  base text := public.project_code_base(p_name);
  candidate text := base;
  n int := 2;
begin
  -- Lås, så to prosjekter som opprettes samtidig ikke får samme kode.
  perform pg_advisory_xact_lock(hashtext('project_code:' || base));
  while exists (select 1 from public.projects where code = candidate)
        or candidate in ('prosjekt', 'post', 'varsel', 'admin', 'sikkerhet', 'support', 'noreply', 'abuse') loop
    candidate := base || n;
    n := n + 1;
  end loop;
  return candidate;
end $$;
revoke all on function public.next_project_code(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Opprett prosjekt (fra skjema nå, fra kontrakt på e-post i steg 5).
-- Kjøres som innlogget bruker. Brukeren må høre til et firma, og blir deltaker selv.
-- ---------------------------------------------------------------------------
create or replace function public.create_project(
  p_name text,
  p_byggherre text default null,
  p_kontrakt public.contract_type default null,
  p_contract_sum numeric default null
) returns public.projects
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  co uuid;
  p public.projects;
begin
  if me is null then raise exception 'Ikke innlogget' using errcode = '42501'; end if;
  select company_id into co from public.users where id = me;
  if co is null then raise exception 'Du må høre til et firma for å lage prosjekter' using errcode = '42501'; end if;
  if p_name is null or length(trim(p_name)) = 0 then raise exception 'Prosjektet må ha et navn' using errcode = '22023'; end if;

  insert into public.projects (company_id, code, name, byggherre, kontrakt, contract_sum, created_by)
  values (co, public.next_project_code(p_name), trim(p_name), nullif(trim(p_byggherre), ''), p_kontrakt, p_contract_sum, me)
  returning * into p;

  insert into public.project_members (project_id, user_id, role, added_by) values (p.id, me, 'copy', me);
  return p;
end $$;
revoke all on function public.create_project(text, text, public.contract_type, numeric) from public, anon;
grant execute on function public.create_project(text, text, public.contract_type, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- Logg via triggere: kan ikke glemmes og kan ikke forfalskes fra klienten.
-- Aktør = innlogget bruker, ellers den serveren oppga (added_by / created_by).
-- ---------------------------------------------------------------------------
create or replace function public.log_project_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb := '{}'::jsonb;
  k text;
begin
  if tg_op = 'INSERT' then
    insert into public.events (company_id, project_id, actor_user_id, type, data)
    values (new.company_id, new.id, coalesce(auth.uid(), new.created_by), 'project.created',
            jsonb_build_object('name', new.name, 'code', new.code));
  elsif tg_op = 'UPDATE' then
    foreach k in array array['name', 'byggherre', 'kontrakt', 'contract_sum', 'needs_check'] loop
      if (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
        changed := changed || jsonb_build_object(k, jsonb_build_object('fra', to_jsonb(old) -> k, 'til', to_jsonb(new) -> k));
      end if;
    end loop;
    if changed <> '{}'::jsonb then
      insert into public.events (company_id, project_id, actor_user_id, type, data)
      values (new.company_id, new.id, auth.uid(),
              case when changed ? 'needs_check' and old.needs_check and not new.needs_check and (changed - 'needs_check') = '{}'::jsonb
                   then 'project.confirmed' else 'project.updated' end,
              changed);
    end if;
  end if;
  return new;
end $$;

create trigger projects_log after insert or update on public.projects
  for each row execute function public.log_project_event();

create or replace function public.log_member_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  co uuid;
  r record := coalesce(new, old);
  em text;
begin
  select company_id into co from public.projects where id = r.project_id;
  select email into em from public.users where id = r.user_id;
  if co is null then return r; end if; -- prosjektet slettes
  if tg_op = 'INSERT' then
    insert into public.events (company_id, project_id, actor_user_id, type, data)
    values (co, new.project_id, coalesce(auth.uid(), new.added_by), 'member.added',
            jsonb_build_object('user_id', new.user_id, 'email', em, 'role', new.role));
  elsif tg_op = 'UPDATE' and new.role <> old.role then
    insert into public.events (company_id, project_id, actor_user_id, type, data)
    values (co, new.project_id, auth.uid(), 'member.role_changed',
            jsonb_build_object('user_id', new.user_id, 'email', em, 'fra', old.role, 'til', new.role));
  elsif tg_op = 'DELETE' then
    insert into public.events (company_id, project_id, actor_user_id, type, data)
    values (co, old.project_id, auth.uid(), 'member.removed', jsonb_build_object('user_id', old.user_id, 'email', em));
  end if;
  return r;
end $$;

create trigger project_members_log after insert or update or delete on public.project_members
  for each row execute function public.log_member_event();

-- Den som opprettet prosjektet kan ikke fjernes, og ingen kan fjerne seg selv som siste interne deltaker.
create or replace function public.guard_member_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Security definer: current_user er eieren her, så vi sjekker rollen i innloggingen (JWT).
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and not exists (
    select 1 from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.users u on u.id = m.user_id
    where m.project_id = old.project_id and m.user_id <> old.user_id and u.company_id = p.company_id
  ) then
    raise exception 'Prosjektet må ha minst én deltaker fra firmaet' using errcode = '42501';
  end if;
  return old;
end $$;

create trigger project_members_guard_delete before delete on public.project_members
  for each row execute function public.guard_member_delete();

-- Ordlisten: små bokstaver er ikke påkrevd, men ingen dubletter uavhengig av store/små.
create unique index project_words_ci on public.project_words (project_id, lower(word));
