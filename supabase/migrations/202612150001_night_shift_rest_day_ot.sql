-- Turno de noche: 6 h ordinarias (1×) por quincena por no tomar día de descanso.
-- Editable en el ítem de planilla; no mezcla con OT del reloj ni feriados.
begin;

alter table public.employees
  add column if not exists night_shift boolean not null default false;

comment on column public.employees.night_shift is
  'Turno de noche sin día de descanso: acredita 6 h ordinarias (1×) por quincena.';

alter table public.payroll_items
  add column if not exists rest_day_ot_hours numeric(8,2) not null default 0
    check (rest_day_ot_hours >= 0 and rest_day_ot_hours <= 400),
  add column if not exists rest_day_ot_amount_cents bigint not null default 0
    check (rest_day_ot_amount_cents >= 0);

comment on column public.payroll_items.rest_day_ot_hours is
  'Horas ordinarias por no descanso (turno noche), normalmente 6 a 1×.';
comment on column public.payroll_items.rest_day_ot_amount_cents is
  'Monto del recargo por no descanso (turno noche) a valor hora normal.';

-- create_employee + night_shift
drop function if exists public.create_employee(text,text,text,text,bigint,text,numeric,date,text,text,numeric,boolean,boolean,bigint);
drop function if exists public.create_employee(text,text,text,text,bigint,text,numeric,date,text,text,numeric,boolean,boolean,bigint,boolean);

create or replace function public.create_employee(
  p_code text,
  p_name text,
  p_department text,
  p_position text,
  p_salary bigint,
  p_pin text,
  p_vacation numeric,
  p_hired_on date,
  p_cedula text,
  p_email text,
  p_hours_month numeric default 243.36,
  p_exempt_ccss boolean default false,
  p_pay_by_hours boolean default false,
  p_hourly_rate bigint default 0,
  p_night_shift boolean default false
) returns uuid
 language plpgsql
 security definer
 set search_path=''
as $$
declare
  eid uuid;
  v_cedula text;
  v_email text;
  v_hours numeric;
  v_salary bigint;
  v_rate bigint;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_department not in ('Gasolinera','Supermercado','Transporte') then
    raise exception 'La sociedad debe ser Gasolinera, Supermercado o Transporte';
  end if;
  if coalesce(p_pin,'') !~ '^\d{4}$' then raise exception 'El PIN debe tener 4 dígitos'; end if;
  if p_hired_on is null or p_hired_on > (timezone('America/Costa_Rica',now()))::date then
    raise exception 'La fecha de ingreso no es válida';
  end if;
  if p_hired_on < date '1950-01-01' then raise exception 'La fecha de ingreso no es válida'; end if;
  v_cedula := regexp_replace(coalesce(p_cedula,''),'\D','','g');
  if v_cedula !~ '^\d{9,12}$' then raise exception 'La cédula debe tener entre 9 y 12 dígitos'; end if;
  v_email := lower(trim(coalesce(p_email,'')));
  if v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' or length(v_email)>254 then
    raise exception 'El correo electrónico no es válido';
  end if;
  v_hours := coalesce(p_hours_month,243.36);
  if v_hours < 1 or v_hours > 400 then raise exception 'Horas/mes inválidas'; end if;

  if coalesce(p_pay_by_hours,false) then
    v_rate := coalesce(p_hourly_rate,0);
    if v_rate <= 0 then raise exception 'Indicá el precio por hora (CRC)'; end if;
    v_salary := 0;
  else
    v_salary := coalesce(p_salary,0);
    if v_salary < 0 then raise exception 'Salario inválido'; end if;
    v_rate := 0;
  end if;

  insert into public.employees(
    code,full_name,department,position,monthly_salary_cents,vacation_balance,
    hired_on,cedula,email,hours_per_month,exempt_from_ccss,pay_by_hours,hourly_rate_cents,night_shift
  ) values (
    p_code,p_name,p_department,p_position,v_salary,p_vacation,
    p_hired_on,v_cedula,v_email,v_hours,coalesce(p_exempt_ccss,false),
    coalesce(p_pay_by_hours,false),v_rate,coalesce(p_night_shift,false)
  ) returning id into eid;

  insert into public.employee_secrets(employee_id,pin_hash)
  values(eid,extensions.crypt(p_pin,extensions.gen_salt('bf',10)));
  return eid;
end;
$$;

revoke execute on function public.create_employee(text,text,text,text,bigint,text,numeric,date,text,text,numeric,boolean,boolean,bigint,boolean) from public,anon;
grant execute on function public.create_employee(text,text,text,text,bigint,text,numeric,date,text,text,numeric,boolean,boolean,bigint,boolean) to authenticated;

-- update_employee + night_shift
drop function if exists public.update_employee(uuid,text,text,text,bigint,date,text,text,numeric,boolean,boolean,bigint);
drop function if exists public.update_employee(uuid,text,text,text,bigint,date,text,text,numeric,boolean,boolean,bigint,boolean);

create or replace function public.update_employee(
  p_id uuid,
  p_name text,
  p_department text,
  p_position text,
  p_salary bigint,
  p_hired_on date,
  p_cedula text,
  p_email text,
  p_hours_month numeric default 243.36,
  p_exempt_ccss boolean default false,
  p_pay_by_hours boolean default false,
  p_hourly_rate bigint default 0,
  p_night_shift boolean default false
) returns void
 language plpgsql
 security definer
 set search_path=''
as $$
declare
  v_cedula text;
  v_email text;
  v_hours numeric;
  v_salary bigint;
  v_rate bigint;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_department not in ('Gasolinera','Supermercado','Transporte') then
    raise exception 'La sociedad debe ser Gasolinera, Supermercado o Transporte';
  end if;
  if p_hired_on is null or p_hired_on > (timezone('America/Costa_Rica',now()))::date then
    raise exception 'La fecha de ingreso no es válida';
  end if;
  if p_hired_on < date '1950-01-01' then raise exception 'La fecha de ingreso no es válida'; end if;
  v_cedula := regexp_replace(coalesce(p_cedula,''),'\D','','g');
  if v_cedula !~ '^\d{9,12}$' then raise exception 'La cédula debe tener entre 9 y 12 dígitos'; end if;
  v_email := lower(trim(coalesce(p_email,'')));
  if v_email !~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' or length(v_email)>254 then
    raise exception 'El correo electrónico no es válido';
  end if;
  v_hours := coalesce(p_hours_month,243.36);
  if v_hours < 1 or v_hours > 400 then raise exception 'Horas/mes inválidas'; end if;

  if coalesce(p_pay_by_hours,false) then
    v_rate := coalesce(p_hourly_rate,0);
    if v_rate <= 0 then raise exception 'Indicá el precio por hora (CRC)'; end if;
    v_salary := 0;
  else
    v_salary := coalesce(p_salary,0);
    if v_salary < 0 then raise exception 'Salario inválido'; end if;
    v_rate := 0;
  end if;

  update public.employees set
    full_name=p_name,
    department=p_department,
    position=p_position,
    monthly_salary_cents=v_salary,
    hired_on=p_hired_on,
    cedula=v_cedula,
    email=v_email,
    hours_per_month=v_hours,
    exempt_from_ccss=coalesce(p_exempt_ccss,false),
    pay_by_hours=coalesce(p_pay_by_hours,false),
    hourly_rate_cents=v_rate,
    night_shift=coalesce(p_night_shift,false)
  where id=p_id;
  if not found then raise exception 'Empleado no encontrado'; end if;
end;
$$;

revoke execute on function public.update_employee(uuid,text,text,text,bigint,date,text,text,numeric,boolean,boolean,bigint,boolean) from public,anon;
grant execute on function public.update_employee(uuid,text,text,text,bigint,date,text,text,numeric,boolean,boolean,bigint,boolean) to authenticated;

-- Quincena: precarga 6 h simples si night_shift.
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
    v_end := (p_month + 13)::date;
  else
    if v_last < 16 then
      raise exception 'Mes inválido para 2ª quincena';
    end if;
    v_start := (p_month + 14)::date;
    v_end := (p_month + (v_last - 2) * interval '1 day')::date;
  end if;

  insert into public.payroll_runs(period_start,period_end,kind,company)
  values(v_start,v_end,'fortnight',p_company) returning id into rid;

  insert into public.payroll_items(
    run_id,employee_id,employee_name,employee_code,employee_email,
    base_cents,hours_month,hourly_rate_cents,double_rate_cents,ccss_cents,exempt_from_ccss,
    addition_cents,deduction_cents,pay_by_hours,ordinary_hours,
    rest_day_ot_hours,rest_day_ot_amount_cents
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
      else round((
        case when e.pay_by_hours then 0 else round(e.monthly_salary_cents::numeric/2) end
        + case when e.night_shift then round(
            6 * (case when e.pay_by_hours then e.hourly_rate_cents
                      else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month) end)
          ) else 0 end
      ) * 0.1083)::bigint
    end,
    (e.exempt_from_ccss or e.pay_by_hours),
    case when e.night_shift then round(
      6 * (case when e.pay_by_hours then e.hourly_rate_cents
                else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month) end)
    )::bigint else 0 end,
    case
      when e.exempt_from_ccss or e.pay_by_hours then 0
      else round((
        case when e.pay_by_hours then 0 else round(e.monthly_salary_cents::numeric/2) end
        + case when e.night_shift then round(
            6 * (case when e.pay_by_hours then e.hourly_rate_cents
                      else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month) end)
          ) else 0 end
      ) * 0.1083)::bigint
    end,
    e.pay_by_hours,
    0,
    case when e.night_shift then 6 else 0 end,
    case when e.night_shift then round(
      6 * (case when e.pay_by_hours then e.hourly_rate_cents
                else public._crc_hourly(e.monthly_salary_cents,e.hours_per_month) end)
    )::bigint else 0 end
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

-- Edición manual incluye rest_day_ot_hours.
drop function if exists public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric);
drop function if exists public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric,numeric);

create or replace function public.update_payroll_item(
 p_id uuid,
 p_ot_hours numeric,
 p_double_hours numeric,
 p_other_pay bigint,
 p_shortage bigint,
 p_receipt bigint,
 p_other_deduction bigint,
 p_note text,
 p_reviewed boolean,
 p_ot_double_hours numeric default 0,
 p_ot_triple_hours numeric default 0,
 p_rest_day_ot_hours numeric default 0
) returns void language plpgsql security definer set search_path='' as $$
declare
  rid uuid;
  it public.payroll_items;
  v_ot bigint;
  v_ot_double bigint;
  v_ot_triple bigint;
  v_rest bigint;
  v_holiday_regular bigint;
  v_add bigint;
  v_ccss bigint;
  v_ded bigint;
  v_ot_status text;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into it from public.payroll_items where id=p_id for update;
  if not found then raise exception 'Ítem no encontrado'; end if;
  rid := it.run_id;
  perform 1 from public.payroll_runs where id=rid and status='draft' for update;
  if not found then raise exception 'La planilla ya está cerrada'; end if;
  if coalesce(p_ot_hours,0) < 0
     or coalesce(p_double_hours,0) < 0
     or coalesce(p_ot_double_hours,0) < 0
     or coalesce(p_ot_triple_hours,0) < 0
     or coalesce(p_rest_day_ot_hours,0) < 0 then
    raise exception 'Las horas no pueden ser negativas';
  end if;

  v_ot := round(coalesce(p_ot_hours,0) * it.hourly_rate_cents * 1.5)::bigint;
  v_ot_double := round(coalesce(p_ot_double_hours,0) * it.hourly_rate_cents * 2)::bigint;
  v_ot_triple := round(coalesce(p_ot_triple_hours,0) * it.hourly_rate_cents * 3)::bigint;
  v_rest := round(coalesce(p_rest_day_ot_hours,0) * it.hourly_rate_cents)::bigint;
  v_holiday_regular := round(
    coalesce(p_double_hours,0) * it.hourly_rate_cents
    * case when it.pay_by_hours then 2 else 1 end
  )::bigint;
  v_add := v_ot
    + v_ot_double
    + v_ot_triple
    + v_rest
    + v_holiday_regular
    + coalesce(it.holiday_ot_amount_cents,0)
    + coalesce(p_other_pay,0);
  v_ccss := case
    when it.exempt_from_ccss or it.pay_by_hours then 0
    else round((it.base_cents + v_add) * 0.1083)::bigint
  end;
  v_ded := v_ccss
    + coalesce(p_shortage,0)
    + coalesce(p_receipt,0)
    + coalesce(p_other_deduction,0);
  if v_ded > it.base_cents + v_add then
    raise exception 'Las deducciones superan el salario bruto';
  end if;

  if coalesce(p_ot_hours,0) > 0
     or coalesce(p_ot_double_hours,0) > 0
     or coalesce(p_ot_triple_hours,0) > 0
     or it.ot_status in ('pending','approved','rejected') then
    v_ot_status := 'approved';
  else
    v_ot_status := it.ot_status;
  end if;

  update public.payroll_items set
    ot_hours=coalesce(p_ot_hours,0),
    ot_amount_cents=v_ot,
    ot_double_hours=coalesce(p_ot_double_hours,0),
    ot_double_amount_cents=v_ot_double,
    ot_triple_hours=coalesce(p_ot_triple_hours,0),
    ot_triple_amount_cents=v_ot_triple,
    rest_day_ot_hours=coalesce(p_rest_day_ot_hours,0),
    rest_day_ot_amount_cents=v_rest,
    double_hours=coalesce(p_double_hours,0),
    double_amount_cents=v_holiday_regular,
    other_pay_cents=coalesce(p_other_pay,0),
    addition_cents=v_add,
    ccss_cents=v_ccss,
    shortage_cents=coalesce(p_shortage,0),
    receipt_cents=coalesce(p_receipt,0),
    other_deduction_cents=coalesce(p_other_deduction,0),
    deduction_cents=v_ded,
    note=coalesce(p_note,''),
    reviewed=coalesce(p_reviewed,false),
    ot_status=v_ot_status
  where id=p_id;
 end;
$$;

revoke execute on function public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric,numeric) from public,anon;
grant execute on function public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric,numeric) to authenticated;

-- Aprobar OT del reloj conserva el recargo de no descanso.
create or replace function public._payroll_apply_ot(p_item_id uuid, p_ot_hours numeric)
 returns void language plpgsql security definer set search_path='' as $$
declare
  it public.payroll_items;
  v_ot bigint;
  v_add bigint;
  v_ccss bigint;
  v_ded bigint;
 begin
  select * into it from public.payroll_items where id=p_item_id for update;
  if not found then raise exception 'Ítem no encontrado'; end if;

  v_ot := round(coalesce(p_ot_hours,0) * it.hourly_rate_cents * 1.5)::bigint;
  v_add := v_ot
    + coalesce(it.ot_double_amount_cents,0)
    + coalesce(it.ot_triple_amount_cents,0)
    + coalesce(it.rest_day_ot_amount_cents,0)
    + coalesce(it.double_amount_cents,0)
    + coalesce(it.holiday_ot_amount_cents,0)
    + coalesce(it.other_pay_cents,0);
  v_ccss := case
    when it.exempt_from_ccss or it.pay_by_hours then 0
    else round((it.base_cents + v_add) * 0.1083)::bigint
  end;
  v_ded := v_ccss
    + coalesce(it.shortage_cents,0)
    + coalesce(it.receipt_cents,0)
    + coalesce(it.other_deduction_cents,0);
  if v_ded > it.base_cents + v_add then
    raise exception 'Las deducciones superan el salario bruto';
  end if;

  update public.payroll_items set
    ot_hours=coalesce(p_ot_hours,0),
    ot_amount_cents=v_ot,
    addition_cents=v_add,
    ccss_cents=v_ccss,
    deduction_cents=v_ded
  where id=p_item_id;
 end;
$$;

create or replace function public.rebuild_payroll_item_additions()
 returns trigger
 language plpgsql
 set search_path=''
as $$
begin
  NEW.addition_cents :=
    coalesce(NEW.ot_amount_cents,0)
    + coalesce(NEW.ot_double_amount_cents,0)
    + coalesce(NEW.ot_triple_amount_cents,0)
    + coalesce(NEW.rest_day_ot_amount_cents,0)
    + coalesce(NEW.double_amount_cents,0)
    + coalesce(NEW.holiday_ot_amount_cents,0)
    + coalesce(NEW.other_pay_cents,0);
  return NEW;
end;
$$;

drop trigger if exists payroll_item_rebuild_additions on public.payroll_items;
create trigger payroll_item_rebuild_additions
 before insert or update of
  ot_amount_cents,
  ot_double_amount_cents,
  ot_triple_amount_cents,
  rest_day_ot_amount_cents,
  double_amount_cents,
  holiday_ot_amount_cents,
  other_pay_cents
 on public.payroll_items
 for each row
 execute function public.rebuild_payroll_item_additions();

commit;
