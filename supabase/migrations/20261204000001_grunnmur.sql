-- Varselvakt – grunnmur: tabeller, tilgangsregler (RLS) og logg som bare tar imot nye rader.
--
-- Prinsipper
-- * Alle tabeller har RLS. Klienten bruker bare anon-nøkkelen og brukerens innlogging.
-- * En bruker ser bare prosjekter hun er deltaker i.
-- * «Intern» = brukeren hører til firmaet som eier prosjektet. Bare interne kan lage og endre.
--   Eksterne (for eksempel byggherren) kan lese prosjektet og svare på endringer.
-- * Statusendringer på endringer (sendt, godkjent, avvist) skjer bare på serveren, i egne
--   funksjoner som kommer i steg 3 og 4. Klienten kan bare redigere utkast.
-- * events kan aldri endres eller slettes. Det håndheves med trigger, også for service_role.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Typer
-- ---------------------------------------------------------------------------
create type public.company_plan as enum ('standard', 'aar', 'pilot');
create type public.company_billing as enum ('stripe', 'faktura');
create type public.company_status as enum ('trial', 'active', 'cancelled');
create type public.contract_type as enum ('NS 8405', 'NS 8406', 'NS 8407', 'NS 8415', 'NS 8416', 'NS 8417', 'Annen');
create type public.member_role as enum ('approver', 'copy');
create type public.change_status as enum ('utkast', 'sendt', 'godkjent', 'avvist');
create type public.decision_via as enum ('confirm_page', 'email_reply', 'manual');
create type public.document_source as enum ('email', 'upload');

-- ---------------------------------------------------------------------------
-- Tabeller
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) between 1 and 200),
  orgnr text check (orgnr ~ '^[0-9]{9}$'),
  address text,
  plan public.company_plan not null default 'standard',
  billing public.company_billing not null default 'stripe',
  stripe_customer_id text unique,
  status public.company_status not null default 'trial',
  cancelled_at timestamptz
);

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  email text not null unique check (email = lower(email) and email like '%_@_%'),
  name text check (length(name) <= 200),
  active boolean not null default false,             -- har logget inn eller blitt med
  company_id uuid references public.companies (id) on delete set null, -- null = ekstern
  is_admin boolean not null default false            -- administrator i eget firma
);
create index on public.users (company_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  company_id uuid not null references public.companies (id) on delete cascade,
  -- Brukes i prosjektadressen (fjs@…). Unik i hele systemet, fordi adressen er felles for alle firmaer.
  -- Ved kollisjon legges det på et tall: fjs, fjs2, fjs3 …
  code text not null unique check (code ~ '^[a-z]{3,4}[0-9]{0,3}$'),
  name text not null check (length(trim(name)) between 1 and 200),
  byggherre text check (length(byggherre) <= 200),
  kontrakt public.contract_type,
  contract_sum numeric(14, 2),                        -- før endringer, eks. mva
  needs_check boolean not null default false,
  ai_extraction jsonb,
  created_by uuid references public.users (id) on delete set null
);
create index on public.projects (company_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role public.member_role not null default 'copy',
  added_by uuid references public.users (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index on public.project_members (user_id);

create table public.project_words (
  project_id uuid not null references public.projects (id) on delete cascade,
  word text not null check (length(trim(word)) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (project_id, word)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  filename text not null,
  storage_path text not null unique,
  mime text not null,
  size integer not null check (size between 0 and 26214400), -- maks 25 MB
  from_user_id uuid references public.users (id) on delete set null,
  source public.document_source not null,
  received_at timestamptz not null default now()
);
create index on public.documents (project_id);

create table public.changes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  nr integer not null,                                -- vises som E-01, E-02 …
  status public.change_status not null default 'utkast',
  title text not null default '' check (length(title) <= 200),
  description text not null default '',
  amount numeric(14, 2),                              -- eks. mva, negativ = fradrag, null = ikke fylt inn
  days integer check (days between -3650 and 3650),
  ai_fields jsonb not null default '{}'::jsonb,       -- {"title":"ai","amount":"missing",…}
  transcript text,
  before_sum numeric(14, 2),                          -- kontraktssum etter godkjente endringer da den ble sendt
  created_by uuid references public.users (id) on delete set null,
  sent_at timestamptz,
  sent_by uuid references public.users (id) on delete set null,
  decided_at timestamptz,
  decided_by uuid references public.users (id) on delete set null,
  decision_comment text,
  decision_via public.decision_via,
  pdf_path text,
  pdf_sha256 text check (pdf_sha256 ~ '^[0-9a-f]{64}$'),
  unique (project_id, nr),
  -- En sendt endring har alltid beløp og sendetidspunkt. En besvart endring har alltid hvem og når.
  check (status = 'utkast' or (amount is not null and sent_at is not null)),
  check (status not in ('godkjent', 'avvist') or (decided_at is not null and decision_via is not null))
);
create index on public.changes (project_id, status);

create table public.change_photos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  change_id uuid not null references public.changes (id) on delete cascade,
  storage_path text not null unique,
  taken_at timestamptz
);
create index on public.change_photos (change_id);

create table public.change_recipients (
  change_id uuid not null references public.changes (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  email text not null,
  role_at_send public.member_role not null,
  mailgun_message_id text,
  delivered_at timestamptz,
  opened_at timestamptz,
  bounced_at timestamptz,
  primary key (change_id, user_id)
);
create index on public.change_recipients (mailgun_message_id);

create table public.reply_tokens (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  change_id uuid not null references public.changes (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  token_hash text not null unique,                    -- SHA-256 av tokenet. Selve tokenet lagres aldri.
  expires_at timestamptz not null,
  used_at timestamptz
);
create index on public.reply_tokens (change_id);

create table public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  company_id uuid references public.companies (id) on delete restrict,
  project_id uuid references public.projects (id) on delete restrict,
  change_id uuid references public.changes (id) on delete restrict,
  actor_user_id uuid references public.users (id) on delete restrict,
  type text not null check (type ~ '^[a-z_.]{2,60}$'),
  data jsonb not null default '{}'::jsonb,
  ip inet,
  user_agent text
);
create index on public.events (project_id, at);
create index on public.events (change_id, at);

create table public.offline_uploads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_id text not null unique check (length(client_id) between 8 and 100), -- én per opptak på enheten
  user_id uuid not null references public.users (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  status text not null default 'mottatt' check (status in ('mottatt', 'behandles', 'ferdig', 'feilet')),
  change_id uuid references public.changes (id) on delete set null
);

-- ---------------------------------------------------------------------------
-- Hjelpefunksjoner for tilgang (security definer, så de ikke selv stoppes av RLS)
-- ---------------------------------------------------------------------------
create or replace function public.my_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.users where id = auth.uid()
$$;

create or replace function public.is_member(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project_members where project_id = p_project and user_id = auth.uid())
$$;

-- Deltaker og ansatt i firmaet som eier prosjektet.
create or replace function public.is_internal_member(p_project uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.project_members m
    join public.projects p on p.id = m.project_id
    join public.users u on u.id = m.user_id
    where m.project_id = p_project and m.user_id = auth.uid() and u.company_id = p.company_id
  )
$$;

create or replace function public.change_project(p_change uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select project_id from public.changes where id = p_change
$$;

create or replace function public.change_is_draft(p_change uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.changes where id = p_change and status = 'utkast')
$$;

-- Brukere jeg har lov til å se: meg selv, kolleger i firmaet og folk i samme prosjekt.
create or replace function public.can_see_user(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid()
    or exists (select 1 from public.users a, public.users b
               where a.id = auth.uid() and b.id = p_user and a.company_id is not null and a.company_id = b.company_id)
    or exists (select 1 from public.project_members x
               join public.project_members y on y.project_id = x.project_id
               where x.user_id = auth.uid() and y.user_id = p_user)
$$;

revoke all on function public.my_company_id(), public.is_member(uuid), public.is_internal_member(uuid),
  public.change_project(uuid), public.change_is_draft(uuid), public.can_see_user(uuid) from public, anon;
grant execute on function public.my_company_id(), public.is_member(uuid), public.is_internal_member(uuid),
  public.change_project(uuid), public.change_is_draft(uuid), public.can_see_user(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Triggere
-- ---------------------------------------------------------------------------

-- Ny innlogging i Supabase Auth gir en rad i public.users.
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.users (id, email, name)
  values (new.id, lower(new.email), nullif(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Første innlogging gjør brukeren aktiv (brukes for «Invitert»-merket).
create or replace function public.handle_auth_user_sign_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.last_sign_in_at is not null and old.last_sign_in_at is null then
    update public.users set active = true where id = new.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_signed_in
  after update of last_sign_in_at on auth.users
  for each row execute function public.handle_auth_user_sign_in();

-- Løpenummer per prosjekt. Låser prosjektraden, så to samtidige utkast ikke får samme nummer.
create or replace function public.assign_change_nr() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.projects where id = new.project_id for update;
  select coalesce(max(nr), 0) + 1 into new.nr from public.changes where project_id = new.project_id;
  return new;
end $$;

create trigger changes_assign_nr
  before insert on public.changes
  for each row execute function public.assign_change_nr();

-- Klienten kan bare redigere innholdet i et utkast. Status, sending og svar settes av serveren.
create or replace function public.guard_change_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if old.status <> 'utkast' or new.status <> 'utkast' then
      raise exception 'Bare utkast kan endres' using errcode = '42501';
    end if;
    if new.project_id <> old.project_id or new.nr <> old.nr or new.created_by is distinct from old.created_by
       or new.sent_at is not null or new.sent_by is not null or new.before_sum is not null
       or new.decided_at is not null or new.decided_by is not null or new.decision_via is not null
       or new.pdf_path is not null or new.pdf_sha256 is not null then
      raise exception 'Feltet kan ikke endres her' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger changes_guard_update
  before update on public.changes
  for each row execute function public.guard_change_update();

-- events: bare nye rader. Gjelder alle roller, også service_role.
create or replace function public.events_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Loggen kan ikke endres eller slettes' using errcode = '42501';
end $$;

create trigger events_no_update before update on public.events
  for each row execute function public.events_append_only();
create trigger events_no_delete before delete on public.events
  for each row execute function public.events_append_only();
create trigger events_no_truncate before truncate on public.events
  for each statement execute function public.events_append_only();

-- Brukere kan bare endre eget navn. Firma og administrator settes av serveren.
create or replace function public.guard_user_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.id <> old.id or new.email <> old.email or new.active <> old.active
       or new.company_id is distinct from old.company_id or new.is_admin <> old.is_admin then
      raise exception 'Feltet kan ikke endres her' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger users_guard_update
  before update on public.users
  for each row execute function public.guard_user_update();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.companies enable row level security;
alter table public.users enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_words enable row level security;
alter table public.documents enable row level security;
alter table public.changes enable row level security;
alter table public.change_photos enable row level security;
alter table public.change_recipients enable row level security;
alter table public.reply_tokens enable row level security;
alter table public.events enable row level security;
alter table public.offline_uploads enable row level security;

-- Anonyme (ikke innlogget) får ingen direkte tilgang til noe. Svar-siden går via serveren.
revoke all on all tables in schema public from anon;

-- companies
create policy "eget firma: les" on public.companies for select to authenticated
  using (id = public.my_company_id());
create policy "admin: oppdater eget firma" on public.companies for update to authenticated
  using (id = public.my_company_id() and exists (select 1 from public.users where id = auth.uid() and is_admin))
  with check (id = public.my_company_id());
-- Abonnement og Stripe-felter settes bare av serveren.
revoke update on public.companies from authenticated;
grant update (name, orgnr, address) on public.companies to authenticated;

-- users
create policy "brukere: les synlige" on public.users for select to authenticated
  using (public.can_see_user(id));
create policy "brukere: oppdater meg selv" on public.users for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- projects
create policy "prosjekter: les som deltaker" on public.projects for select to authenticated
  using (public.is_member(id));
create policy "prosjekter: opprett i eget firma" on public.projects for insert to authenticated
  with check (company_id = public.my_company_id() and created_by = auth.uid());
create policy "prosjekter: oppdater som intern" on public.projects for update to authenticated
  using (public.is_internal_member(id)) with check (company_id = public.my_company_id());
revoke update on public.projects from authenticated;
grant update (name, byggherre, kontrakt, contract_sum, needs_check) on public.projects to authenticated;

-- project_members
create policy "deltakere: les" on public.project_members for select to authenticated
  using (public.is_member(project_id));
-- Den som oppretter et prosjekt i eget firma, kan legge seg selv til.
create policy "deltakere: legg til" on public.project_members for insert to authenticated
  with check (
    public.is_internal_member(project_id)
    or (user_id = auth.uid() and exists (
      select 1 from public.projects p where p.id = project_id and p.created_by = auth.uid() and p.company_id = public.my_company_id()))
  );
create policy "deltakere: endre rolle" on public.project_members for update to authenticated
  using (public.is_internal_member(project_id)) with check (public.is_internal_member(project_id));
create policy "deltakere: fjern" on public.project_members for delete to authenticated
  using (public.is_internal_member(project_id));

-- project_words
create policy "ord: les" on public.project_words for select to authenticated
  using (public.is_member(project_id));
create policy "ord: legg til" on public.project_words for insert to authenticated
  with check (public.is_internal_member(project_id));
create policy "ord: fjern" on public.project_words for delete to authenticated
  using (public.is_internal_member(project_id));

-- documents (innkommende e-post lagres av serveren)
create policy "dokumenter: les" on public.documents for select to authenticated
  using (public.is_member(project_id));
create policy "dokumenter: last opp" on public.documents for insert to authenticated
  with check (public.is_member(project_id) and from_user_id = auth.uid() and source = 'upload');

-- changes
create policy "endringer: les" on public.changes for select to authenticated
  using (public.is_member(project_id));
create policy "endringer: nytt utkast" on public.changes for insert to authenticated
  with check (public.is_internal_member(project_id) and status = 'utkast' and created_by = auth.uid()
              and sent_at is null and decided_at is null);
create policy "endringer: rediger utkast" on public.changes for update to authenticated
  using (public.is_internal_member(project_id) and status = 'utkast')
  with check (public.is_internal_member(project_id) and status = 'utkast');
create policy "endringer: slett utkast" on public.changes for delete to authenticated
  using (public.is_internal_member(project_id) and status = 'utkast');

-- change_photos
create policy "bilder: les" on public.change_photos for select to authenticated
  using (public.is_member(public.change_project(change_id)));
create policy "bilder: legg til i utkast" on public.change_photos for insert to authenticated
  with check (public.is_internal_member(public.change_project(change_id)) and public.change_is_draft(change_id));
create policy "bilder: fjern fra utkast" on public.change_photos for delete to authenticated
  using (public.is_internal_member(public.change_project(change_id)) and public.change_is_draft(change_id));

-- change_recipients (skrives bare av serveren)
create policy "mottakere: les" on public.change_recipients for select to authenticated
  using (public.is_member(public.change_project(change_id)));

-- reply_tokens: ingen policy = ingen tilgang for innloggede. Bare serveren.
revoke all on public.reply_tokens from authenticated;

-- events: les for deltakere (eller eget firma for hendelser uten prosjekt). Skrives av serveren.
create policy "logg: les" on public.events for select to authenticated
  using ((project_id is not null and public.is_member(project_id))
         or (project_id is null and company_id is not null and company_id = public.my_company_id()));
revoke insert, update, delete, truncate on public.events from authenticated;

-- offline_uploads
create policy "kø: les egne" on public.offline_uploads for select to authenticated
  using (user_id = auth.uid());
create policy "kø: legg til egne" on public.offline_uploads for insert to authenticated
  with check (user_id = auth.uid() and public.is_internal_member(project_id));

-- ---------------------------------------------------------------------------
-- Filer (Supabase Storage). Private bøtter. Første mappe i stien er prosjektets id:
--   prosjekter/<project_id>/dokumenter/…, prosjekter/<project_id>/bilder/…, prosjekter/<project_id>/pdf/…
-- Nedlasting skjer med signerte lenker som serveren lager (maks 10 minutter).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('prosjekter', 'prosjekter', false, 26214400,
   array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp',
         'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
         'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
         'application/msword', 'application/vnd.ms-excel', 'text/plain']),
  -- Lyd ligger her bare til den er transkribert, og slettes da.
  ('lyd', 'lyd', false, 26214400,
   array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'audio/wav', 'audio/x-m4a'])
on conflict (id) do nothing;

create or replace function public.storage_project_id(p_name text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return (string_to_array(p_name, '/'))[1]::uuid;
exception when others then
  return null;
end $$;

create policy "filer: les som deltaker" on storage.objects for select to authenticated
  using (bucket_id = 'prosjekter' and public.is_member(public.storage_project_id(name)));
create policy "filer: last opp som deltaker" on storage.objects for insert to authenticated
  with check (bucket_id = 'prosjekter' and public.is_member(public.storage_project_id(name)));
create policy "lyd: last opp som intern" on storage.objects for insert to authenticated
  with check (bucket_id = 'lyd' and public.is_internal_member(public.storage_project_id(name)));
