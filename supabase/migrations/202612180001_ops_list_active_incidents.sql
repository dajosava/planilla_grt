-- Lista incidentes abiertos/asignados para avisar en el panel de operaciones (tablet).

begin;

create or replace function public.ops_list_active_incidents(p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path=''
as $$
 declare eid uuid;
 begin
  eid := public.ops_current_employee(p_token);
  if eid is null then
   return jsonb_build_object('error','Sesión de operaciones inválida o expirada.');
  end if;

  return jsonb_build_object(
   'incidents', coalesce((
    select jsonb_agg(row_to_json(x) order by x.created_at desc)
    from (
     select
      i.id,
      i.title,
      i.category,
      i.severity::text as severity,
      i.status::text as status,
      i.created_at
     from public.incidents i
     where i.status in ('open','assigned')
     order by i.created_at desc
     limit 20
    ) x
   ), '[]'::jsonb)
  );
 end;
$$;

revoke execute on function public.ops_list_active_incidents(text) from public;
grant execute on function public.ops_list_active_incidents(text) to anon, authenticated;

commit;
