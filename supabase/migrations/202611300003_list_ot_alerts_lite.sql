-- Lista liviana de días OT pendientes (misma regla que count_attendance_ot_day_alerts / badge).
-- Evita el atajo incorrecto worked_hours > 8.5 de la UI “Solo alertas”.
begin;

create or replace function public.list_attendance_ot_day_alerts_lite(
  p_from date,
  p_to date
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  d_from date:=p_from;
  d_to date:=p_to;
  rows jsonb;
  n int:=0;
  people int:=0;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok',false,'error','No autorizado','count',0,'people',0,'items','[]'::jsonb);
  end if;
  if d_from is null or d_to is null then
    return jsonb_build_object('ok',true,'count',0,'people',0,'items','[]'::jsonb);
  end if;
  if d_to < d_from then
    d_to := d_from;
  end if;

  with daily as (
    select
      es.employee_id,
      (timezone('America/Costa_Rica', es.started_at))::date as work_date,
      round(sum(coalesce(es.worked_hours,0))::numeric, 2) as worked_hours,
      min(es.started_at) as window_start,
      max(es.ended_at) as window_end
    from public.effective_sessions es
    where es.ended_at is not null
      and (timezone('America/Costa_Rica', es.started_at))::date between d_from and d_to
    group by 1, 2
  ),
  classified as (
    select
      d.*,
      public.shift_ot_context(d.employee_id, d.work_date, d.window_start, d.window_end, d.worked_hours) as ctx
    from daily d
  ),
  with_ot as (
    select
      c.employee_id,
      c.work_date,
      least(c.worked_hours, 24) as worked_hours,
      least(coalesce((c.ctx->>'otHours')::numeric, 0), 16) as ot_hours,
      coalesce(c.ctx->>'type','DAY') as shift_type,
      coalesce(c.ctx->>'label','Diurna') as shift_label,
      coalesce((c.ctx->>'ordinaryLimitHours')::numeric, 8) as ordinary_limit_hours,
      coalesce((c.ctx->>'nightMinutes')::int, 0) as night_minutes,
      coalesce((c.ctx->>'scheduled')::boolean, false) as scheduled,
      coalesce((c.ctx->>'needs_review')::boolean, true) as needs_review,
      (c.employee_id::text || '|' || c.work_date::text) as ack_ref
    from classified c
    where coalesce((c.ctx->>'otHours')::numeric, 0) > 0
  ),
  enriched as (
    select
      w.employee_id,
      e.full_name as employee_name,
      e.code as employee_code,
      e.department,
      w.work_date,
      w.worked_hours,
      w.ot_hours,
      w.shift_type,
      w.shift_label,
      w.ordinary_limit_hours,
      w.night_minutes,
      w.scheduled,
      w.needs_review,
      w.ack_ref,
      x.item_id,
      x.run_id,
      x.company,
      case
        when x.ot_status = 'pending' then 'pending_approval'
        when x.ot_status = 'approved' then 'approved'
        when x.ot_status = 'rejected' then 'rejected'
        when x.run_id is null then 'needs_payroll'
        else 'needs_sync'
      end as alert_status
    from with_ot w
    join public.employees e on e.id = w.employee_id
    left join lateral (
      select
        i.id as item_id,
        i.ot_status,
        r.id as run_id,
        r.company
      from public.payroll_items i
      join public.payroll_runs r on r.id = i.run_id
      where i.employee_id = w.employee_id
        and w.work_date between r.period_start and r.period_end
        and r.company = e.department
      order by case when r.status='draft' then 0 else 1 end, r.period_start desc
      limit 1
    ) x on true
  ),
  pending as (
    select *
    from enriched enr
    where enr.alert_status in ('pending_approval','needs_payroll','needs_sync')
      and not exists (
        select 1 from public.attendance_alert_acks a
        where a.kind = 'ot_day' and a.ref_id = enr.ack_ref
      )
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'employee_id', p.employee_id,
      'employee_name', p.employee_name,
      'employee_code', p.employee_code,
      'department', p.department,
      'work_date', p.work_date,
      'worked_hours', p.worked_hours,
      'ot_hours', p.ot_hours,
      'shift_type', p.shift_type,
      'shift_label', p.shift_label,
      'ordinary_limit_hours', p.ordinary_limit_hours,
      'night_minutes', p.night_minutes,
      'scheduled', p.scheduled,
      'needs_review', p.needs_review,
      'item_id', p.item_id,
      'run_id', p.run_id,
      'company', p.company,
      'alert_status', p.alert_status,
      'ack_ref', p.ack_ref
    ) order by p.work_date desc, p.employee_name), '[]'::jsonb),
    coalesce((select count(*)::int from pending), 0),
    coalesce((select count(distinct employee_id)::int from pending), 0)
  into rows, n, people
  from pending p;

  return jsonb_build_object(
    'ok', true,
    'count', n,
    'people', people,
    'items', coalesce(rows, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.list_attendance_ot_day_alerts_lite(date, date) from public, anon;
grant execute on function public.list_attendance_ot_day_alerts_lite(date, date) to authenticated;

commit;
