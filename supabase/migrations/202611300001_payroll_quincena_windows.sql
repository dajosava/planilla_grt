-- Quincenas operativas GRT:
--  1ª: último día del mes anterior → día 14
--      (cierre típico el 15, cuando ya está la salida del turno nocturno del 14).
--  2ª: día 15 → penúltimo día del mes
--      (el último día del mes pertenece a la 1ª del mes siguiente).
-- La asistencia se agrupa por fecha CR de entrada (started_at).
begin;

create or replace function public.create_payroll_fortnight(p_month date, p_half int, p_company text)
 returns uuid
 language plpgsql
 security definer
 set search_path=''
as $$
declare
  rid uuid;
  v_start date;
  v_end date;
  v_last int;
  n int;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_company not in ('Gasolinera','Supermercado','Transporte') then
    raise exception 'La planilla debe ser de Gasolinera, Supermercado o Transporte';
  end if;
  if p_half not in (1,2) then
    raise exception 'La quincena debe ser 1 (último día mes ant.→14) o 2 (15→penúltimo día)';
  end if;
  if p_month <> date_trunc('month',p_month)::date then
    raise exception 'Indica el primer día del mes';
  end if;

  v_last := extract(day from (p_month + interval '1 month' - interval '1 day'))::int;

  if p_half = 1 then
    v_start := (p_month - interval '1 day')::date;
    v_end := (p_month + 13)::date; -- día 14
  else
    if v_last < 16 then
      raise exception 'Mes inválido para 2ª quincena';
    end if;
    v_start := (p_month + 14)::date; -- día 15
    v_end := (p_month + (v_last - 2) * interval '1 day')::date; -- penúltimo
  end if;

  insert into public.payroll_runs(period_start,period_end,kind,company)
  values(v_start,v_end,'fortnight',p_company) returning id into rid;

  insert into public.payroll_items(
    run_id,employee_id,employee_name,employee_code,employee_email,
    base_cents,hours_month,hourly_rate_cents,double_rate_cents,ccss_cents,exempt_from_ccss,
    addition_cents,deduction_cents,pay_by_hours,ordinary_hours
  )
  select
    rid,e.id,e.full_name,e.code,e.email,
    case when e.pay_by_hours then 0
         else round(e.monthly_salary_cents::numeric/2)::bigint end,
    e.hours_per_month,
    case when e.pay_by_hours then e.hourly_rate_cents
         else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month) end,
    case when e.pay_by_hours then e.hourly_rate_cents * 2
         else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month)*2 end,
    case
      when e.exempt_from_ccss or e.pay_by_hours then 0
      else round(round(e.monthly_salary_cents::numeric/2) * 0.1083)::bigint
    end,
    (e.exempt_from_ccss or e.pay_by_hours),
    0,
    case
      when e.exempt_from_ccss or e.pay_by_hours then 0
      else round(round(e.monthly_salary_cents::numeric/2) * 0.1083)::bigint
    end,
    e.pay_by_hours,
    0
  from public.employees e
  where e.active and e.department=p_company;

  get diagnostics n = row_count;
  if n = 0 then
    delete from public.payroll_runs where id=rid;
    raise exception 'No hay empleados activos en %', p_company;
  end if;

  perform public.sync_payroll_ot_from_attendance(rid);
  return rid;
end;
$$;

revoke all on function public.create_payroll_fortnight(date,int,text) from public,anon;
grant execute on function public.create_payroll_fortnight(date,int,text) to authenticated;

comment on function public.create_payroll_fortnight(date,int,text) is
 'Quincena 1: último día mes ant.→14; quincena 2: 15→penúltimo. Cierre operativo el día después de period_end.';

commit;
