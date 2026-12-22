-- Dashboard de operaciones: incluye bitácoras junto a tareas y expone atrasadas.
begin;

create or replace function public.ops_dashboard(p_from date default null, p_to date default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  today date := (timezone('America/Costa_Rica', now()))::date;
  d_from date := coalesce(p_from, today);
  d_to date := coalesce(p_to, today);
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if d_to < d_from then raise exception 'La fecha final debe ser posterior o igual a la inicial'; end if;
  if d_to - d_from > 90 then raise exception 'El rango máximo es de 90 días'; end if;

  return (
   with work as (
    select
     t.id,
     t.run_date,
     t.due_at,
     t.status::text as status,
     t.area::text as area,
     t.assigned_employee_id,
     'task'::text as kind
    from public.tasks t
    where t.run_date between d_from and d_to
    union all
    select
     b.id,
     b.run_date,
     b.due_at,
     b.status::text as status,
     'Bitácoras'::text as area,
     b.assigned_employee_id,
     'bitacora'::text as kind
    from public.bitacora_entries b
    where b.run_date between d_from and d_to
   ),
   labeled as (
    select
     w.*,
     case
      when w.status in ('pending','in_progress')
       and coalesce(
        w.due_at,
        ((w.run_date::timestamp + interval '18 hours') at time zone 'America/Costa_Rica')
       ) < now()
      then 'late'
      else w.status
     end as chart_status,
     case when w.status in ('completed','approved') then true else false end as is_done,
     case
      when w.status in ('pending','in_progress')
       and coalesce(
        w.due_at,
        ((w.run_date::timestamp + interval '18 hours') at time zone 'America/Costa_Rica')
       ) < now()
      then true else false
     end as is_late
    from work w
   )
   select jsonb_build_object(
    'from', d_from,
    'to', d_to,
    'tasks', (select jsonb_build_object(
      'total', count(*),
      'pending', count(*) filter (where status='pending'),
      'in_progress', count(*) filter (where status='in_progress'),
      'completed', count(*) filter (where status='completed'),
      'approved', count(*) filter (where status='approved'),
      'rejected', count(*) filter (where status='rejected'),
      'late', count(*) filter (where is_late),
      'done', count(*) filter (where is_done),
      'bitacoras', count(*) filter (where kind='bitacora'),
      'task_items', count(*) filter (where kind='task')
     ) from labeled),
    'by_status', coalesce((
     select jsonb_agg(row_to_json(s) order by s.sort) from (
      select chart_status as status, count(*)::int as count,
       case chart_status
        when 'late' then 0
        when 'pending' then 1
        when 'in_progress' then 2
        when 'completed' then 3
        when 'approved' then 4
        when 'rejected' then 5
        else 6
       end as sort
      from labeled
      group by chart_status
     ) s
    ), '[]'::jsonb),
    'by_area', coalesce((
     select jsonb_agg(row_to_json(a) order by a.area) from (
      select area,
       count(*)::int as total,
       count(*) filter (where status='pending')::int as pending,
       count(*) filter (where status='in_progress')::int as in_progress,
       count(*) filter (where is_done)::int as done,
       count(*) filter (where status='approved')::int as approved,
       count(*) filter (where status='rejected')::int as rejected
      from labeled
      group by area
     ) a
    ), '[]'::jsonb),
    'by_day', coalesce((
     select jsonb_agg(row_to_json(d) order by d.day) from (
      select run_date::text as day,
       count(*)::int as total,
       count(*) filter (where is_done)::int as done,
       count(*) filter (where status='pending')::int as pending,
       count(*) filter (where status='in_progress')::int as in_progress,
       count(*) filter (where status='rejected')::int as rejected
      from labeled
      group by run_date
     ) d
    ), '[]'::jsonb),
    'by_employee', coalesce((
     select jsonb_agg(row_to_json(e) order by e.full_name) from (
      select emp.id as employee_id, emp.full_name, emp.code,
       count(*)::int as total,
       count(*) filter (where l.is_done)::int as done,
       count(*) filter (where l.status in ('pending','in_progress'))::int as pending,
       count(*) filter (where l.status='in_progress')::int as in_progress,
       count(*) filter (where l.status='rejected')::int as rejected
      from labeled l
      join public.employees emp on emp.id = l.assigned_employee_id
      group by emp.id, emp.full_name, emp.code
     ) e
    ), '[]'::jsonb),
    'unassigned', (
     select count(*)::int from labeled
     where assigned_employee_id is null
       and status in ('pending','in_progress','rejected')
    ),
    'incidents', (select jsonb_build_object(
      'open', count(*) filter (where status in ('open','assigned')),
      'critical', count(*) filter (where severity='critical' and status in ('open','assigned')),
      'resolved', count(*) filter (where status in ('resolved','closed')
        and coalesce(resolved_at,closed_at,created_at)::date between d_from and d_to),
      'reported', count(*) filter (where created_at::date between d_from and d_to)
     ) from public.incidents)
   )
  );
 end;
$$;

revoke execute on function public.ops_dashboard(date, date) from public, anon;
grant execute on function public.ops_dashboard(date, date) to authenticated;

commit;
