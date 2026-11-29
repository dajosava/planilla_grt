-- Asistencia: índices para rangos + contador de alertas sin armar el JSON completo de OT.
begin;

-- Rangos por fecha (la UI filtra por started_at / occurred_at).
create index if not exists attendance_sessions_started_at_idx
  on public.attendance_sessions (started_at desc);

create index if not exists attendance_sessions_open_started_idx
  on public.attendance_sessions (started_at)
  where ended_at is null;

create index if not exists attendance_events_session_idx
  on public.attendance_events (session_id, occurred_at);

create index if not exists attendance_events_employee_time_idx
  on public.attendance_events (employee_id, occurred_at desc);

-- Panel “sin foto”: solo filas missing.
create index if not exists punch_photos_missing_idx
  on public.punch_photos (event_id)
  where status = 'missing';

/**
 * Cuenta días con OT pendiente (misma regla que list_attendance_ot_alerts)
 * sin construir el array JSON de items — usado por el badge del menú.
 */
create or replace function public.count_attendance_ot_day_alerts(
  p_from date,
  p_to date
) returns integer
language plpgsql
security definer
set search_path=''
as $$
declare
  d_from date:=p_from;
  d_to date:=p_to;
  n int:=0;
begin
  if not public.is_admin() then
    return 0;
  end if;
  if d_from is null or d_to is null then
    return 0;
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
  with_ot as (
    select
      d.employee_id,
      d.work_date,
      (d.employee_id::text || '|' || d.work_date::text) as ack_ref,
      public.shift_ot_context(
        d.employee_id, d.work_date, d.window_start, d.window_end, d.worked_hours
      ) as ctx
    from daily d
  ),
  pending as (
    select
      w.ack_ref,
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
        i.ot_status,
        r.id as run_id
      from public.payroll_items i
      join public.payroll_runs r on r.id = i.run_id
      where i.employee_id = w.employee_id
        and w.work_date between r.period_start and r.period_end
        and r.company = e.department
      order by case when r.status='draft' then 0 else 1 end, r.period_start desc
      limit 1
    ) x on true
    where coalesce((w.ctx->>'otHours')::numeric, 0) > 0
  )
  select count(*)::int into n
  from pending p
  where p.alert_status in ('pending_approval','needs_payroll','needs_sync')
    and not exists (
      select 1 from public.attendance_alert_acks a
      where a.kind = 'ot_day' and a.ref_id = p.ack_ref
    );

  return coalesce(n, 0);
end;
$$;

revoke all on function public.count_attendance_ot_day_alerts(date, date) from public, anon;
grant execute on function public.count_attendance_ot_day_alerts(date, date) to authenticated;

-- Badge del menú: open + missing photo + OT count liviano (sin jsonb_agg de items).
create or replace function public.count_attendance_alerts()
 returns integer
 language plpgsql
 security definer
 set search_path=''
as $$
declare
  today date:=(timezone('America/Costa_Rica', now()))::date;
  d_from date:=today - 6;
  n_open int:=0;
  n_photo int:=0;
  n_ot int:=0;
begin
  if not public.is_admin() then
    return 0;
  end if;

  select count(*)::int into n_open
  from public.effective_sessions s
  where s.ended_at is null
    and (
      (timezone('America/Costa_Rica', s.started_at))::date < today
      or extract(epoch from (now() - s.started_at)) / 3600.0 > 12
    )
    and not exists (
      select 1 from public.attendance_alert_acks a
      where a.kind = 'missing_exit' and a.ref_id = s.id::text
    );

  select count(*)::int into n_photo
  from public.punch_photos p
  join public.attendance_events e on e.id = p.event_id
  where p.status = 'missing'
    and e.occurred_at >= ((d_from::text || ' 00:00:00')::timestamp at time zone 'America/Costa_Rica')
    and e.occurred_at < (((today + 1)::text || ' 00:00:00')::timestamp at time zone 'America/Costa_Rica')
    and not exists (
      select 1 from public.attendance_alert_acks a
      where a.kind = 'missing_photo' and a.ref_id = e.id::text
    );

  begin
    n_ot := public.count_attendance_ot_day_alerts(d_from, today);
  exception when others then
    n_ot := 0;
  end;

  return coalesce(n_open, 0) + coalesce(n_photo, 0) + coalesce(n_ot, 0);
end;
$$;

revoke all on function public.count_attendance_alerts() from public, anon;
grant execute on function public.count_attendance_alerts() to authenticated;

commit;
