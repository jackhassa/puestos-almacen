begin;

-- Management access is tied to approved Supabase Auth user IDs. The allowlist
-- starts empty and can only be changed by a trusted database administrator.
create schema if not exists warehouse_private;
revoke all on schema warehouse_private from public, anon, authenticated;
grant usage on schema warehouse_private to authenticated;

create table if not exists warehouse_private.management_users (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table warehouse_private.management_users enable row level security;
revoke all on table warehouse_private.management_users
  from public, anon, authenticated;

create or replace function warehouse_private.is_management_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from warehouse_private.management_users as management_users
    where management_users.auth_user_id = auth.uid()
  );
$function$;

revoke all on function warehouse_private.is_management_user() from public, anon;
grant execute on function warehouse_private.is_management_user() to authenticated;

create or replace function warehouse_private.assert_management_user()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not warehouse_private.is_management_user() then
    raise exception 'Esta cuenta no tiene acceso de gestión.'
      using errcode = '42501';
  end if;
end;
$function$;

revoke all on function warehouse_private.assert_management_user()
  from public, anon, authenticated;

create or replace function public.warehouse_is_management_user()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select warehouse_private.is_management_user();
$function$;

revoke all on function public.warehouse_is_management_user()
  from public, anon, authenticated;
grant execute on function public.warehouse_is_management_user() to authenticated;

-- Remove policies that expose planning data to anon. A signed-in user still
-- needs an explicit allowlist entry before RLS permits any row access.
do $migration$
declare
  table_name text;
  policy_row record;
begin
  foreach table_name in array array[
    'absence_periods',
    'afternoon_manager_settings',
    'daily_assignment_overrides',
    'employee_monthly_shifts',
    'employees',
    'non_working_days',
    'shift_reinforcements',
    'year_shift_settings'
  ] loop
    for policy_row in
      select policyname
      from pg_policies
      where schemaname = 'public'
        and tablename = table_name
    loop
      execute format(
        'drop policy %I on public.%I',
        policy_row.policyname,
        table_name
      );
    end loop;

    execute format(
      'create policy %I on public.%I for all to authenticated using (warehouse_private.is_management_user()) with check (warehouse_private.is_management_user())',
      'warehouse_management_only',
      table_name
    );
    execute format(
      'grant select, insert, update, delete on table public.%I to authenticated',
      table_name
    );
  end loop;
end;
$migration$;

-- Keep the monitor's single live-control signal readable without exposing the
-- underlying planning and personnel tables.
grant select on table public.warehouse_live_control_signal to anon, authenticated;

-- Only known terminal operations are callable anonymously. Each one validates
-- terminal credentials or an unguessable, revocable terminal session token.
do $migration$
declare
  function_row record;
begin
  for function_row in
    select p.oid::regprocedure as signature
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'warehouse_get_terminal_info',
        'warehouse_resume_terminal_session',
        'warehouse_get_current_state',
        'warehouse_get_entries_summary',
        'warehouse_get_picking_summary',
        'warehouse_get_shipping_summary',
        'warehouse_get_break_types',
        'warehouse_start_work_session',
        'warehouse_terminal_login',
        'warehouse_change_work_context',
        'warehouse_start_picking_job',
        'warehouse_finish_picking_job',
        'warehouse_claim_shipping_cart',
        'warehouse_finish_shipping_job',
        'warehouse_start_break',
        'warehouse_end_break',
        'warehouse_finish_work_session',
        'warehouse_terminal_logout'
      ])
  loop
    execute format('grant execute on function %s to anon', function_row.signature);
  end loop;
end;
$migration$;

-- Add an Auth allowlist check to manager/admin SECURITY DEFINER RPCs. These
-- routines bypass table RLS, so every client-callable entrypoint must enforce
-- the allowlist inside the function itself.
do $migration$
declare
  function_row record;
  function_definition text;
  guarded_definition text;
begin
  for function_row in
    select p.oid, p.proname, l.lanname
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    join pg_language as l on l.oid = p.prolang
    where n.nspname = 'public'
      and p.proname = any (array[
        'warehouse_admin_get_setup_state_open',
        'warehouse_admin_set_employee_credential_open',
        'warehouse_admin_set_credential_active_open',
        'warehouse_admin_upsert_terminal_open',
        'warehouse_admin_create_cart_open',
        'warehouse_admin_remove_cart_open',
        'warehouse_admin_set_cart_active_open',
        'warehouse_admin_set_cart_cubetas_open',
        'warehouse_admin_create_break_type_open',
        'warehouse_admin_remove_break_type_open',
        'warehouse_admin_set_break_type_active_open',
        'warehouse_manager_apply_cart_action',
        'warehouse_manager_get_control_state',
        'warehouse_manager_set_cart_sla',
        'warehouse_statistics_get_snapshot'
      ])
  loop
    if function_row.lanname <> 'plpgsql' then
      raise exception 'Expected PL/pgSQL for public.%', function_row.proname;
    end if;

    function_definition := pg_get_functiondef(function_row.oid);
    guarded_definition := regexp_replace(
      function_definition,
      chr(10) || 'BEGIN' || chr(10),
      chr(10) || 'BEGIN' || chr(10)
        || '  PERFORM warehouse_private.assert_management_user();' || chr(10),
      'i'
    );

    if guarded_definition = function_definition then
      raise exception 'Could not add Auth check to public.%', function_row.proname;
    end if;

    execute guarded_definition;
  end loop;
end;
$migration$;

-- Auth users in the allowlist can use the existing token-based manager RPCs
-- without storing a management token in browser localStorage.
create or replace function public.warehouse_manager_require_session(
  target_session_token text
)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $function$
declare
  actor_name text;
begin
  if warehouse_private.is_management_user() then
    select settings.management_username
      into actor_name
    from public.warehouse_admin_settings as settings
    where settings.id = 1
    limit 1;

    return coalesce(nullif(btrim(actor_name), ''), 'Gestor');
  end if;

  if nullif(btrim(coalesce(target_session_token, '')), '') is null then
    raise exception 'Sesion de gestion no valida o caducada.';
  end if;

  perform 1
  from public.warehouse_management_sessions as management_sessions
  where management_sessions.token_hash = digest(target_session_token, 'sha256')
    and management_sessions.revoked_at is null
    and management_sessions.expires_at > now()
  limit 1;

  if not found then
    raise exception 'Sesion de gestion no valida o caducada.';
  end if;

  select settings.management_username
    into actor_name
  from public.warehouse_admin_settings as settings
  where settings.id = 1
  limit 1;

  return coalesce(nullif(btrim(actor_name), ''), 'Gestor');
end;
$function$;

-- The SQL-language history routine is wrapped so the allowlist is checked
-- before the SECURITY DEFINER query runs.
create or replace function public.warehouse_manager_get_cart_history_auth(
  target_cart_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, warehouse_private, extensions, pg_temp
as $function$
begin
  perform warehouse_private.assert_management_user();
  return public.warehouse_manager_get_cart_history_open(target_cart_id);
end;
$function$;

-- Remove legacy browser login RPCs. Supabase Auth now owns manager sessions.
revoke execute on function public.warehouse_management_login(text, text)
  from public, anon, authenticated;
revoke execute on function public.warehouse_management_validate(text)
  from public, anon, authenticated;
revoke execute on function public.warehouse_management_logout(text)
  from public, anon, authenticated;

-- Grant only the manager entrypoints used by the app. Each SECURITY DEFINER
-- function above checks warehouse_private.management_users before proceeding.
do $migration$
declare
  function_row record;
begin
  for function_row in
    select p.oid::regprocedure as signature
    from pg_proc as p
    join pg_namespace as n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'warehouse_is_management_user',
        'warehouse_admin_get_setup_state_open',
        'warehouse_admin_set_employee_credential_open',
        'warehouse_admin_set_credential_active_open',
        'warehouse_admin_upsert_terminal_open',
        'warehouse_admin_create_cart_open',
        'warehouse_admin_remove_cart_open',
        'warehouse_admin_set_cart_active_open',
        'warehouse_admin_set_cart_cubetas_open',
        'warehouse_admin_create_break_type_open',
        'warehouse_admin_remove_break_type_open',
        'warehouse_admin_set_break_type_active_open',
        'warehouse_manager_apply_cart_action',
        'warehouse_manager_get_control_state',
        'warehouse_manager_set_cart_sla',
        'warehouse_manager_get_cart_history_auth',
        'warehouse_statistics_get_snapshot'
      ])
  loop
    execute format('grant execute on function %s to authenticated', function_row.signature);
  end loop;
end;
$migration$;

-- Private employee photos remain in the private storage bucket and are
-- available only to allowlisted managers.
drop policy if exists warehouse_management_employee_photos
  on storage.objects;
create policy warehouse_management_employee_photos
  on storage.objects
  for all to authenticated
  using (
    bucket_id = 'employee-photos'
    and warehouse_private.is_management_user()
  )
  with check (
    bucket_id = 'employee-photos'
    and warehouse_private.is_management_user()
  );

commit;

notify pgrst, 'reload schema';
