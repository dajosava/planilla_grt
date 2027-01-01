-- La acumulación de vacaciones corre una vez al mes y suma a cada empleado
-- los días del mes cerrado: días computables × 12 / 350.
begin;

create or replace function public.accrue_vacation_balances(p_through date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.vacation_today();
  v_through date;
  v_employee uuid;
  v_employees integer := 0;
  v_days integer := 0;
  v_added integer;
begin
  if auth.uid() is not null then
    if not public.is_admin() then
      raise exception 'No autorizado';
    end if;
  elsif current_user in ('authenticated', 'anon') then
    raise exception 'No autorizado';
  end if;

  -- Una vez al mes: solo se acreditan meses ya cerrados, hora de Costa Rica.
  v_through := (date_trunc('month', v_today::timestamp) - interval '1 day')::date;
  if p_through is not null then
    if p_through = ((date_trunc('month', p_through::timestamp) + interval '1 month' - interval '1 day')::date) then
      v_through := least(v_through, p_through);
    else
      v_through := least(v_through, (date_trunc('month', p_through::timestamp) - interval '1 day')::date);
    end if;
  end if;

  for v_employee in
    select id from public.employees
    where active and vacation_auto_accrual
    order by id
  loop
    v_added := public._accrue_employee_vacation(v_employee, v_through);
    if v_added > 0 then
      v_employees := v_employees + 1;
      v_days := v_days + v_added;
    end if;
  end loop;

  return jsonb_build_object(
    'through', v_through,
    'employees', v_employees,
    'days', v_days
  );
end;
$$;

create or replace function public._accrue_employee_vacation(p_employee uuid, p_through date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.employees;
  v_from date;
  v_day date;
  v_rate numeric(12,8) := (12::numeric / 350);
  v_added integer := 0;
  v_days numeric(12,8) := 0;
  v_period integer;
  v_legal numeric(12,8);
  v_period_start date;
  v_computable integer;
begin
  select * into e from public.employees where id = p_employee for update;
  if e.id is null then
    return 0;
  end if;
  if not e.active or not e.vacation_auto_accrual or e.vacation_accrual_start_date is null then
    return 0;
  end if;
  if p_through < e.vacation_accrual_start_date then
    return 0;
  end if;

  v_from := coalesce(e.vacation_last_accrual_date + 1, e.vacation_accrual_start_date);
  if v_from > p_through then
    return 0;
  end if;

  v_period := e.vacation_period_computable_days;
  v_legal := e.vacation_legal_days;
  v_period_start := coalesce(e.vacation_period_start_date, e.vacation_accrual_start_date);
  v_computable := e.vacation_computable_days;

  for v_day in
    select d::date
    from generate_series(v_from::timestamp, p_through::timestamp, interval '1 day') as d
  loop
    insert into public.vacation_accrual_days(employee_id, accrual_date, days)
    values (e.id, v_day, v_rate)
    on conflict (employee_id, accrual_date) do nothing;

    if found then
      v_added := v_added + 1;
      v_days := v_days + v_rate;
      v_computable := v_computable + 1;
      v_period := v_period + 1;
      if v_period >= 350 then
        v_legal := v_legal + 12;
        v_period := v_period - 350;
        v_period_start := v_day + 1;
      end if;
    end if;
  end loop;

  if v_added > 0 then
    update public.employees set
      vacation_balance = vacation_balance + v_days,
      vacation_computable_days = v_computable,
      vacation_period_computable_days = v_period,
      vacation_legal_days = v_legal,
      vacation_period_start_date = v_period_start,
      vacation_last_accrual_date = p_through
    where id = e.id;

    insert into public.vacation_movements(employee_id, days, reason, kind)
    values (
      e.id,
      v_days,
      'Acumulación mensual del ' || v_from::text || ' al ' || p_through::text,
      'accrual'
    );
  elsif e.vacation_last_accrual_date is distinct from p_through
        and p_through >= e.vacation_accrual_start_date then
    update public.employees
    set vacation_last_accrual_date = p_through
    where id = e.id
      and (vacation_last_accrual_date is null or vacation_last_accrual_date < p_through);
  end if;

  return v_added;
end;
$$;

revoke all on function public._accrue_employee_vacation(uuid, date) from public, anon, authenticated;
revoke all on function public.accrue_vacation_balances(date) from public, anon;
grant execute on function public.accrue_vacation_balances(date) to authenticated;

commit;
