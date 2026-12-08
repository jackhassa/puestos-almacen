begin;

-- Remove the default PUBLIC EXECUTE privilege inherited by the new history
-- wrapper, then expose it only to authenticated management users.
revoke all on function public.warehouse_manager_get_cart_history_auth(uuid)
  from public, anon;
grant execute on function public.warehouse_manager_get_cart_history_auth(uuid)
  to authenticated;

-- Terminal RPCs validate their terminal credentials or revocable session
-- tokens and are used from both signed-out and signed-in terminal browsers.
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
    execute format('grant execute on function %s to anon, authenticated', function_row.signature);
  end loop;
end;
$migration$;

commit;

notify pgrst, 'reload schema';
