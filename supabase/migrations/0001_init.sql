-- ============================================================
-- SIAM WA AUTOMATION X — Database Schema
-- Project: supabase (all objects prefixed wa_ to avoid clashes)
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- SYSTEM SETTINGS ----------
create table if not exists public.wa_system_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- PROFILES ----------
create table if not exists public.wa_profiles (
  id uuid primary key,                       -- references auth.users (added below)
  email text,
  full_name text,
  phone text,
  role text not null default 'user' check (role in ('user','admin')),
  status text not null default 'active' check (status in ('active','suspended','banned')),
  plan text not null default 'free' check (plan in ('free','starter','pro','enterprise')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- USER LIMITS + FEATURE PERMISSIONS ----------
create table if not exists public.wa_user_limits (
  user_id uuid primary key references public.wa_profiles(id) on delete cascade,
  max_accounts int not null default 1,
  max_messages_per_month int not null default 500,
  max_ai_replies_per_month int not null default 100,
  max_leads int not null default 100,
  max_workflows int not null default 3,
  features jsonb not null default '{
    "auto_reply": true, "keyword_reply": true, "welcome_message": true,
    "ai_replies": true, "lead_generation": true, "crm": true,
    "chat_history": true, "workflows": true, "follow_ups": true, "broadcast": false
  }'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- SUBSCRIPTIONS ----------
create table if not exists public.wa_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  plan text not null default 'free',
  status text not null default 'active' check (status in ('active','trialing','past_due','canceled','expired')),
  price numeric(10,2) not null default 0,
  currency text not null default 'USD',
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  notes text,
  created_by text default 'system',
  created_at timestamptz not null default now()
);

-- ---------- WHATSAPP ACCOUNTS ----------
create table if not exists public.wa_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  name text not null default 'WhatsApp Account',
  phone_number text,
  status text not null default 'disconnected'
    check (status in ('disconnected','qr_pending','pairing','connecting','connected','error')),
  qr_payload text,
  pairing_code text,
  auto_reply_enabled boolean not null default false,
  welcome_enabled boolean not null default false,
  keyword_reply_enabled boolean not null default false,
  ai_enabled boolean not null default false,
  ai_provider_id uuid,
  ai_prompt text,
  ai_history_length int not null default 12,
  welcome_message text,
  away_message text,
  away_enabled boolean not null default false,
  lead_capture_enabled boolean not null default true,
  followup_enabled boolean not null default false,
  last_seen timestamptz,
  error_message text,
  messages_in int not null default 0,
  messages_out int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- BAILEYS AUTH STATE (persistent sessions) ----------
create table if not exists public.wa_auth_state (
  account_id uuid not null references public.wa_accounts(id) on delete cascade,
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, key)
);

-- ---------- JOB QUEUE ----------
create table if not exists public.wa_jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references public.wa_accounts(id) on delete cascade,
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','done','failed')),
  result jsonb,
  error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

-- ---------- CHATS + MESSAGES ----------
create table if not exists public.wa_chats (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.wa_accounts(id) on delete cascade,
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  chat_jid text not null,
  contact_name text,
  last_message text,
  last_message_at timestamptz,
  unread_count int not null default 0,
  is_group boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (account_id, chat_jid)
);

create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.wa_accounts(id) on delete cascade,
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  chat_id uuid references public.wa_chats(id) on delete cascade,
  chat_jid text not null,
  sender_jid text,
  direction text not null check (direction in ('in','out')),
  message_type text not null default 'text',
  text text,
  status text default 'sent',
  is_automated boolean not null default false,
  automation_type text,
  wa_timestamp timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- CRM CONTACTS / LEADS ----------
create table if not exists public.wa_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  account_id uuid references public.wa_accounts(id) on delete set null,
  name text,
  phone text not null,
  email text,
  tags text[] not null default '{}',
  source text not null default 'manual' check (source in ('manual','chat','lead_gen','import')),
  status text not null default 'new' check (status in ('new','contacted','qualified','customer','lost')),
  notes text,
  last_contacted_at timestamptz,
  follow_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- AUTOMATION RULES ----------
create table if not exists public.wa_automation_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  account_id uuid references public.wa_accounts(id) on delete cascade,
  name text not null,
  rule_type text not null check (rule_type in ('keyword','welcome','auto','ai','follow_up')),
  trigger_keywords text[] not null default '{}',
  match_type text not null default 'contains' check (match_type in ('contains','exact','starts_with','regex','any')),
  response_text text,
  delay_seconds int not null default 0,
  enabled boolean not null default true,
  priority int not null default 0,
  trigger_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- AI PROVIDERS ----------
create table if not exists public.wa_ai_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  provider text not null check (provider in ('gemini','openai','deepseek')),
  model text not null,
  api_key text not null,
  base_url text,
  enabled boolean not null default true,
  is_default boolean not null default false,
  temperature numeric(3,2) not null default 0.70,
  max_tokens int not null default 1024,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe catalog (no api_key column) for end users
create or replace view public.wa_ai_provider_catalog as
  select id, name, provider, model, enabled, is_default
  from public.wa_ai_providers;

-- ---------- WORKFLOWS ----------
create table if not exists public.wa_workflows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  account_id uuid references public.wa_accounts(id) on delete cascade,
  name text not null,
  description text,
  trigger_type text not null default 'keyword' check (trigger_type in ('keyword','new_chat','message','manual','schedule')),
  trigger_keywords text[] not null default '{}',
  steps jsonb not null default '[]'::jsonb,
  enabled boolean not null default true,
  runs int not null default 0,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wa_workflow_runs (
  id uuid primary key default gen_random_uuid(),
  workflow_id uuid not null references public.wa_workflows(id) on delete cascade,
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  status text not null default 'success',
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- FOLLOW UPS ----------
create table if not exists public.wa_follow_ups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  contact_id uuid references public.wa_contacts(id) on delete cascade,
  account_id uuid references public.wa_accounts(id) on delete cascade,
  scheduled_at timestamptz not null,
  message text not null,
  status text not null default 'scheduled' check (status in ('scheduled','sent','canceled','failed')),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------- NOTIFICATIONS ----------
create table if not exists public.wa_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.wa_profiles(id) on delete cascade, -- null = broadcast
  title text not null,
  body text,
  type text not null default 'info' check (type in ('info','success','warning','error','promo')),
  read boolean not null default false,
  created_by text not null default 'system',
  created_at timestamptz not null default now()
);

-- ---------- USAGE ----------
create table if not exists public.wa_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.wa_profiles(id) on delete cascade,
  account_id uuid references public.wa_accounts(id) on delete cascade,
  event_type text not null,
  count int not null default 1,
  created_at timestamptz not null default now()
);

-- ---------- ADMIN ----------
create table if not exists public.wa_admin_sessions (
  token uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  label text default 'admin-console'
);

create table if not exists public.wa_admin_login_attempts (
  id bigserial primary key,
  success boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists public.wa_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- WORKER STATUS ----------
create table if not exists public.wa_worker_status (
  id text primary key default 'main',
  status text not null default 'offline',
  version text,
  accounts_connected int not null default 0,
  last_heartbeat timestamptz,
  info jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ============================================================
-- INDEXES
-- ============================================================
create index if not exists idx_wa_accounts_user on public.wa_accounts(user_id);
create index if not exists idx_wa_jobs_status on public.wa_jobs(status, created_at);
create index if not exists idx_wa_messages_chat on public.wa_messages(account_id, chat_jid, created_at desc);
create index if not exists idx_wa_messages_user on public.wa_messages(user_id, created_at desc);
create index if not exists idx_wa_chats_user on public.wa_chats(user_id, last_message_at desc nulls last);
create index if not exists idx_wa_contacts_user on public.wa_contacts(user_id, created_at desc);
create index if not exists idx_wa_contacts_phone on public.wa_contacts(user_id, phone);
create index if not exists idx_wa_rules_account on public.wa_automation_rules(account_id, enabled);
create index if not exists idx_wa_followups_due on public.wa_follow_ups(status, scheduled_at);
create index if not exists idx_wa_usage_user_time on public.wa_usage_events(user_id, created_at desc);
create index if not exists idx_wa_notifications_user on public.wa_notifications(user_id, created_at desc);

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================
create or replace function public.wa_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_wa_profiles_updated on public.wa_profiles;
create trigger trg_wa_profiles_updated before update on public.wa_profiles
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_accounts_updated on public.wa_accounts;
create trigger trg_wa_accounts_updated before update on public.wa_accounts
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_chats_updated on public.wa_chats;
create trigger trg_wa_chats_updated before update on public.wa_chats
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_limits_updated on public.wa_user_limits;
create trigger trg_wa_limits_updated before update on public.wa_user_limits
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_contacts_updated on public.wa_contacts;
create trigger trg_wa_contacts_updated before update on public.wa_contacts
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_rules_updated on public.wa_automation_rules;
create trigger trg_wa_rules_updated before update on public.wa_automation_rules
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_ai_updated on public.wa_ai_providers;
create trigger trg_wa_ai_updated before update on public.wa_ai_providers
  for each row execute function public.wa_set_updated_at();
drop trigger if exists trg_wa_workflows_updated on public.wa_workflows;
create trigger trg_wa_workflows_updated before update on public.wa_workflows
  for each row execute function public.wa_set_updated_at();

-- ============================================================
-- NEW USER BOOTSTRAP
-- ============================================================
create or replace function public.wa_handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.wa_profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email,'user'), '@', 1)))
  on conflict (id) do nothing;
  insert into public.wa_user_limits (user_id) values (new.id) on conflict (user_id) do nothing;
  insert into public.wa_notifications (user_id, title, body, type)
  values (new.id, 'Welcome to SIAM WA AUTOMATION X 🚀',
          'Connect a WhatsApp account from the Accounts tab to start automating. QR & Pairing code both supported.',
          'success');
  return new;
end $$;

drop trigger if exists trg_wa_on_auth_user_created on auth.users;
create trigger trg_wa_on_auth_user_created
  after insert on auth.users
  for each row execute function public.wa_handle_new_user();

-- ============================================================
-- ADMIN AUTH (server-side, master key hashed)
-- ============================================================
create or replace function public.wa_admin_request()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.wa_admin_sessions s
    where s.token::text = coalesce(
      nullif(current_setting('request.headers', true)::json->>'x-admin-token', ''), 'none')
      and s.expires_at > now()
  );
$$;

create or replace function public.wa_admin_login(p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_expected text;
  v_given text;
  v_token uuid;
  v_recent_fail int;
begin
  select count(*) into v_recent_fail from public.wa_admin_login_attempts
   where success = false and created_at > now() - interval '15 minutes';
  if v_recent_fail > 20 then
    raise exception 'RATE_LIMITED: too many attempts, try again later';
  end if;

  select value->>'master_key_hash' into v_expected from public.wa_system_settings where key = 'security';
  if v_expected is null then
    v_expected := encode(sha256('SIAMVIP'::bytea), 'hex');
  end if;

  v_given := encode(sha256(coalesce(p_key, '')::bytea), 'hex');
  if v_given <> v_expected then
    insert into public.wa_admin_login_attempts (success) values (false);
    raise exception 'INVALID_CREDENTIALS';
  end if;

  insert into public.wa_admin_login_attempts (success) values (true);
  delete from public.wa_admin_sessions where expires_at < now();
  v_token := gen_random_uuid();
  insert into public.wa_admin_sessions (token, expires_at) values (v_token, now() + interval '24 hours');
  insert into public.wa_admin_audit_log (action, details) values ('admin_login', jsonb_build_object('token_prefix', left(v_token::text, 8)));
  return jsonb_build_object('token', v_token::text, 'expires_at', (now() + interval '24 hours'));
end $$;

create or replace function public.wa_admin_logout(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.wa_admin_sessions where token::text = coalesce(p_token, 'none');
end $$;

create or replace function public.wa_admin_rotate_master_key(p_token text, p_new_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.wa_admin_sessions where token::text = coalesce(p_token,'none') and expires_at > now()) then
    raise exception 'UNAUTHORIZED';
  end if;
  if length(coalesce(p_new_key,'')) < 6 then
    raise exception 'KEY_TOO_SHORT';
  end if;
  insert into public.wa_system_settings (key, value)
  values ('security', jsonb_build_object('master_key_hash', encode(sha256(p_new_key::bytea), 'hex')))
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.wa_admin_audit_log (action, details) values ('rotate_master_key', '{}'::jsonb);
end $$;

-- Guarded SQL console for the admin panel
create or replace function public.wa_admin_run_sql(p_token text, p_sql text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rows jsonb;
  v_count int;
  v_cmd text;
  v_sql text;
begin
  if not exists (select 1 from public.wa_admin_sessions where token::text = coalesce(p_token,'none') and expires_at > now()) then
    raise exception 'UNAUTHORIZED';
  end if;
  v_sql := trim(coalesce(p_sql,''));
  v_sql := trim(trailing ';' from v_sql);
  if length(v_sql) < 3 then
    raise exception 'EMPTY_SQL';
  end if;
  v_cmd := upper(v_sql);
  if v_cmd like 'ALTER ROLE%' or v_cmd like 'DROP DATABASE%' or v_cmd like 'CREATE USER%' or v_cmd like 'ALTER USER%' then
    raise exception 'STATEMENT_BLOCKED';
  end if;
  if v_cmd like 'SELECT%' or v_cmd like 'WITH%' or v_cmd like 'TABLE%' then
    execute 'select coalesce(jsonb_agg(t), ''[]''::jsonb) from (' || v_sql || ') t' into v_rows;
    return jsonb_build_object('type','select','rows', coalesce(v_rows,'[]'::jsonb));
  else
    execute v_sql;
    get diagnostics v_count = row_count;
    insert into public.wa_admin_audit_log (action, details)
    values ('admin_sql', jsonb_build_object('sql', left(p_sql, 500), 'row_count', v_count));
    return jsonb_build_object('type','command','row_count', v_count);
  end if;
end $$;

create or replace function public.wa_admin_audit(p_action text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.wa_admin_sessions where token::text = coalesce(current_setting('request.headers', true)::json->>'x-admin-token','none') and expires_at > now()) then
    insert into public.wa_admin_audit_log (action, details) values (p_action, coalesce(p_details,'{}'::jsonb));
  end if;
end $$;

-- ============================================================
-- STATS RPCs
-- ============================================================
create or replace function public.wa_user_dashboard_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v jsonb;
begin
  v_uid := auth.uid();
  if v_uid is null then raise exception 'UNAUTHORIZED'; end if;
  select jsonb_build_object(
    'accounts', (select count(*) from public.wa_accounts where user_id = v_uid),
    'accounts_connected', (select count(*) from public.wa_accounts where user_id = v_uid and status = 'connected'),
    'messages_in', (select coalesce(sum(messages_in),0) from public.wa_accounts where user_id = v_uid),
    'messages_out', (select coalesce(sum(messages_out),0) from public.wa_accounts where user_id = v_uid),
    'messages_today', (select count(*) from public.wa_messages where user_id = v_uid and created_at > date_trunc('day', now())),
    'leads', (select count(*) from public.wa_contacts where user_id = v_uid),
    'leads_new', (select count(*) from public.wa_contacts where user_id = v_uid and status = 'new'),
    'rules', (select count(*) from public.wa_automation_rules where user_id = v_uid and enabled),
    'workflows', (select count(*) from public.wa_workflows where user_id = v_uid and enabled),
    'ai_replies', (select coalesce(sum(count),0) from public.wa_usage_events where user_id = v_uid and event_type = 'ai_reply'),
    'automations', (select coalesce(sum(count),0) from public.wa_usage_events where user_id = v_uid and event_type in ('auto_reply','keyword_reply','welcome')),
    'unread', (select coalesce(sum(unread_count),0) from public.wa_chats where user_id = v_uid)
  ) into v;
  return v;
end $$;

create or replace function public.wa_admin_dashboard_stats()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not exists (select 1 from public.wa_admin_sessions where token::text = coalesce(current_setting('request.headers', true)::json->>'x-admin-token','none') and expires_at > now()) then
    raise exception 'UNAUTHORIZED';
  end if;
  select jsonb_build_object(
    'users', (select count(*) from public.wa_profiles),
    'users_active', (select count(*) from public.wa_profiles where status = 'active'),
    'users_today', (select count(*) from public.wa_profiles where created_at > date_trunc('day', now())),
    'accounts', (select count(*) from public.wa_accounts),
    'accounts_connected', (select count(*) from public.wa_accounts where status = 'connected'),
    'messages', (select count(*) from public.wa_messages),
    'messages_today', (select count(*) from public.wa_messages where created_at > date_trunc('day', now())),
    'leads', (select count(*) from public.wa_contacts),
    'rules', (select count(*) from public.wa_automation_rules),
    'workflows', (select count(*) from public.wa_workflows),
    'subscriptions_active', (select count(*) from public.wa_subscriptions where status in ('active','trialing')),
    'revenue', (select coalesce(sum(price),0) from public.wa_subscriptions where status in ('active','trialing')),
    'worker_status', (select status from public.wa_worker_status where id = 'main'),
    'worker_heartbeat', (select last_heartbeat from public.wa_worker_status where id = 'main')
  ) into v;
  return v;
end $$;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.wa_system_settings enable row level security;
alter table public.wa_profiles enable row level security;
alter table public.wa_user_limits enable row level security;
alter table public.wa_subscriptions enable row level security;
alter table public.wa_accounts enable row level security;
alter table public.wa_auth_state enable row level security;
alter table public.wa_jobs enable row level security;
alter table public.wa_chats enable row level security;
alter table public.wa_messages enable row level security;
alter table public.wa_contacts enable row level security;
alter table public.wa_automation_rules enable row level security;
alter table public.wa_ai_providers enable row level security;
alter table public.wa_workflows enable row level security;
alter table public.wa_workflow_runs enable row level security;
alter table public.wa_follow_ups enable row level security;
alter table public.wa_notifications enable row level security;
alter table public.wa_usage_events enable row level security;
alter table public.wa_admin_sessions enable row level security;
alter table public.wa_admin_login_attempts enable row level security;
alter table public.wa_admin_audit_log enable row level security;
alter table public.wa_worker_status enable row level security;

-- wa_profiles
drop policy if exists wa_profiles_select on public.wa_profiles;
create policy wa_profiles_select on public.wa_profiles for select to authenticated
  using (id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_profiles_update on public.wa_profiles;
create policy wa_profiles_update on public.wa_profiles for update to authenticated
  using (id = auth.uid() or public.wa_admin_request())
  with check (id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_profiles_insert on public.wa_profiles;
create policy wa_profiles_insert on public.wa_profiles for insert to authenticated
  with check (id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_profiles_delete on public.wa_profiles;
create policy wa_profiles_delete on public.wa_profiles for delete to authenticated
  using (public.wa_admin_request());

-- wa_user_limits
drop policy if exists wa_limits_select on public.wa_user_limits;
create policy wa_limits_select on public.wa_user_limits for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_limits_write on public.wa_user_limits;
create policy wa_limits_write on public.wa_user_limits for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());
drop policy if exists wa_limits_self_insert on public.wa_user_limits;
create policy wa_limits_self_insert on public.wa_user_limits for insert to authenticated
  with check (user_id = auth.uid());

-- wa_subscriptions
drop policy if exists wa_subs_select on public.wa_subscriptions;
create policy wa_subs_select on public.wa_subscriptions for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_subs_write on public.wa_subscriptions;
create policy wa_subs_write on public.wa_subscriptions for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_accounts
drop policy if exists wa_accounts_select on public.wa_accounts;
create policy wa_accounts_select on public.wa_accounts for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_accounts_insert on public.wa_accounts;
create policy wa_accounts_insert on public.wa_accounts for insert to authenticated
  with check (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_accounts_update on public.wa_accounts;
create policy wa_accounts_update on public.wa_accounts for update to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_accounts_delete on public.wa_accounts;
create policy wa_accounts_delete on public.wa_accounts for delete to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());

-- wa_auth_state (never for users; admin read for diagnostics)
drop policy if exists wa_auth_state_admin on public.wa_auth_state;
create policy wa_auth_state_admin on public.wa_auth_state for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_jobs
drop policy if exists wa_jobs_select on public.wa_jobs;
create policy wa_jobs_select on public.wa_jobs for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_jobs_insert on public.wa_jobs;
create policy wa_jobs_insert on public.wa_jobs for insert to authenticated
  with check (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_jobs_admin on public.wa_jobs;
create policy wa_jobs_admin on public.wa_jobs for update to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_chats
drop policy if exists wa_chats_select on public.wa_chats;
create policy wa_chats_select on public.wa_chats for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_chats_write on public.wa_chats;
create policy wa_chats_write on public.wa_chats for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_messages
drop policy if exists wa_messages_select on public.wa_messages;
create policy wa_messages_select on public.wa_messages for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_messages_write on public.wa_messages;
create policy wa_messages_write on public.wa_messages for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_contacts
drop policy if exists wa_contacts_select on public.wa_contacts;
create policy wa_contacts_select on public.wa_contacts for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_contacts_write on public.wa_contacts;
create policy wa_contacts_write on public.wa_contacts for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_automation_rules
drop policy if exists wa_rules_select on public.wa_automation_rules;
create policy wa_rules_select on public.wa_automation_rules for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_rules_write on public.wa_automation_rules;
create policy wa_rules_write on public.wa_automation_rules for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_ai_providers: admin only on base table
drop policy if exists wa_ai_admin on public.wa_ai_providers;
create policy wa_ai_admin on public.wa_ai_providers for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_workflows / runs
drop policy if exists wa_workflows_select on public.wa_workflows;
create policy wa_workflows_select on public.wa_workflows for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_workflows_write on public.wa_workflows;
create policy wa_workflows_write on public.wa_workflows for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_runs_select on public.wa_workflow_runs;
create policy wa_runs_select on public.wa_workflow_runs for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_runs_write on public.wa_workflow_runs;
create policy wa_runs_write on public.wa_workflow_runs for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_follow_ups
drop policy if exists wa_follow_select on public.wa_follow_ups;
create policy wa_follow_select on public.wa_follow_ups for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_follow_write on public.wa_follow_ups;
create policy wa_follow_write on public.wa_follow_ups for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- wa_notifications
drop policy if exists wa_notif_select on public.wa_notifications;
create policy wa_notif_select on public.wa_notifications for select to authenticated
  using (user_id = auth.uid() or user_id is null or public.wa_admin_request());
drop policy if exists wa_notif_update on public.wa_notifications;
create policy wa_notif_update on public.wa_notifications for update to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_notif_write on public.wa_notifications;
create policy wa_notif_write on public.wa_notifications for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_usage_events
drop policy if exists wa_usage_select on public.wa_usage_events;
create policy wa_usage_select on public.wa_usage_events for select to authenticated
  using (user_id = auth.uid() or public.wa_admin_request());
drop policy if exists wa_usage_write on public.wa_usage_events;
create policy wa_usage_write on public.wa_usage_events for all to authenticated
  using (user_id = auth.uid() or public.wa_admin_request())
  with check (user_id = auth.uid() or public.wa_admin_request());

-- admin internals: admin-only read
drop policy if exists wa_admin_sessions_admin on public.wa_admin_sessions;
create policy wa_admin_sessions_admin on public.wa_admin_sessions for select to authenticated
  using (public.wa_admin_request());
drop policy if exists wa_admin_audit_admin on public.wa_admin_audit_log;
create policy wa_admin_audit_admin on public.wa_admin_audit_log for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_system_settings: admin only
drop policy if exists wa_settings_admin on public.wa_system_settings;
create policy wa_settings_admin on public.wa_system_settings for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- wa_worker_status: read for all signed-in users, admin write
drop policy if exists wa_worker_select on public.wa_worker_status;
create policy wa_worker_select on public.wa_worker_status for select to authenticated
  using (true);
drop policy if exists wa_worker_write on public.wa_worker_status;
create policy wa_worker_write on public.wa_worker_status for all to authenticated
  using (public.wa_admin_request()) with check (public.wa_admin_request());

-- ============================================================
-- REALTIME
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table public.wa_accounts;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.wa_messages;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.wa_chats;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.wa_notifications;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.wa_jobs;
exception when duplicate_object then null; end $$;
do $$
begin
  alter publication supabase_realtime add table public.wa_worker_status;
exception when duplicate_object then null; end $$;

-- ============================================================
-- SEEDS
-- ============================================================
insert into public.wa_system_settings (key, value) values
  ('security', jsonb_build_object('master_key_hash', encode(digest('SIAMVIP','sha256'),'hex'))),
  ('general', jsonb_build_object(
    'site_name', 'SIAM WA AUTOMATION X',
    'registration_enabled', true,
    'maintenance_mode', false,
    'default_limits', jsonb_build_object(
      'max_accounts', 1, 'max_messages_per_month', 500,
      'max_ai_replies_per_month', 100, 'max_leads', 100, 'max_workflows', 3))),
  ('ai', jsonb_build_object('enabled', true, 'default_provider', 'gemini'))
on conflict (key) do nothing;

insert into public.wa_worker_status (id, status, version) values ('main', 'offline', '1.0.0')
on conflict (id) do nothing;

-- Public settings view (site name / registration toggle for login + register pages)
create or replace view public.wa_public_settings as
  select key, value from public.wa_system_settings where key = 'general';
grant select on public.wa_public_settings to anon, authenticated;

-- Rule trigger counter (called by the worker on keyword matches)
create or replace function public.wa_bump_rule_trigger(p_rule_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.wa_automation_rules set trigger_count = trigger_count + 1 where id = p_rule_id;
end $$;
