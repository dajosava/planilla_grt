-- Acumulación mensual de vacaciones: 12 días por cada 350 días computables.
-- Conserva el saldo actual como saldo inicial. La automatización de empleados
-- existentes arranca el 1 de enero de 2027. El derecho legal (12 días al
-- completar cada período de 350) se controla aparte del saldo proyectado.
begin;

alter table public.employees drop constraint if exists employees_vacation_balance_check;
alter table public.employees
  alter column vacation_balance type numeric(12,8) using vacation_balance::numeric(12,8);
alter table public.employees
  add constraint employees_vacation_balance_check check (vacation_balance >= 0);

alter table public.vacation_movements drop constraint if exists vacation_movements_days_check;
alter table public.vacation_movements
  alter column days type numeric(12,8) using days::numeric(12,8);
alter table public.vacation_movements
  add constraint vacation_movements_days_check check (days <> 0);

alter table public.vacation_movements drop constraint if exists vacation_movements_absence_id_key;
alter table public.vacation_movements
  add column if not exists kind text not null default 'adjust';
alter table public.vacation_movements drop constraint if exists vacation_movements_kind_check;
alter table public.vacation_movements
  add constraint vacation_movements_kind_check
  check (kind in ('opening','accrual','taken','restore','adjust'));

update public.vacation_movements
set kind = 'taken'
where absence_id is not null and kind = 'adjust';

alter table public.absences drop constraint if exists absences_status_check;
alter table public.absences
  add constraint absences_status_check
  check (status in ('pending','approved','rejected','cancelled'));

alter table public.employees
  add column if not exists vacation_initial_balance numeric(12,8),
  add column if not exists vacation_accrual_start_date date,
  add column if not exists vacation_last_accrual_date date,
  add column if not exists vacation_period_start_date date,
  add column if not exists vacation_auto_accrual boolean not null default true,
  add column if not exists vacation_computable_days integer not null default 0,
  add column if not exists vacation_period_computable_days integer not null default 0,
  add column if not exists vacation_legal_days numeric(12,8) not null default 0,
  add column if not exists vacation_accrual_stopped_on date,
  add column if not exists vacation_settlement_days numeric(12,8);

alter table public.employees drop constraint if exists employees_vacation_computable_days_check;
alter table public.employees
  add constraint employees_vacation_computable_days_check check (vacation_computable_days >= 0);
alter table public.employees drop constraint if exists employees_vacation_period_computable_days_check;
alter table public.employees
  add constraint employees_vacation_period_computable_days_check check (vacation_period_computable_days >= 0);
alter table public.employees drop constraint if exists employees_vacation_legal_days_check;
alter table public.employees
  add constraint employees_vacation_legal_days_check check (vacation_legal_days >= 0);
alter table public.employees drop constraint if exists employees_vacation_settlement_days_check;
alter table public.employees
  add constraint employees_vacation_settlement_days_check
  check (vacation_settlement_days is null or vacation_settlement_days >= 0);

comment on column public.employees.vacation_balance is
  'Saldo proyectado de vacaciones. Se muestra con 2 decimales y se guarda con precisión interna.';
comment on column public.employees.vacation_legal_days is
  'Derecho legal adquirido: 12 días al completar cada período de 350 días computables.';
comment on column public.employees.vacation_settlement_days is
  'Saldo proyectado al desactivar al empleado, para liquidación.';

update public.employees set
  vacation_initial_balance = coalesce(vacation_initial_balance, vacation_balance),
  vacation_accrual_start_date = coalesce(vacation_accrual_start_date, date '2027-01-01'),
  vacation_period_start_date = coalesce(vacation_period_start_date, date '2027-01-01'),
  vacation_auto_accrual = active,
  vacation_accrual_stopped_on = case when active then null else coalesce(vacation_accrual_stopped_on, (timezone('America/Costa_Rica', now()))::date) end,
  vacation_settlement_days = case when active then vacation_settlement_days else coalesce(vacation_settlement_days, vacation_balance) end
where vacation_accrual_start_date is null or vacation_initial_balance is null;

insert into public.vacation_movements(employee_id, days, reason, kind)
select e.id, e.vacation_balance, 'Saldo inicial de vacaciones', 'opening'
from public.employees e
where e.vacation_balance <> 0
  and not exists (
    select 1 from public.vacation_movements m
    where m.employee_id = e.id and m.kind = 'opening'
  );

create table if not exists public.vacation_accrual_days (
  employee_id uuid not null references public.employees(id) on delete cascade,
  accrual_date date not null,
  days numeric(12,8) not null check (days > 0),
  created_at timestamptz not null default now(),
  primary key (employee_id, accrual_date)
);

alter table public.vacation_accrual_days enable row level security;
revoke all on public.vacation_accrual_days from anon, authenticated;
grant select on public.vacation_accrual_days to authenticated;
drop policy if exists admin_read on public.vacation_accrual_days;
create policy admin_read on public.vacation_accrual_days
  for select to authenticated using (public.is_admin());

create or replace function public.vacation_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (timezone('America/Costa_Rica', now()))::date;
$$;

create or replace function public.prepare_employee_vacation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.vacation_initial_balance := coalesce(new.vacation_initial_balance, new.vacation_balance);
  new.vacation_accrual_start_date := coalesce(
    new.vacation_accrual_start_date,
    greatest(new.hired_on, date '2027-01-01')
  );
  new.vacation_period_start_date := coalesce(new.vacation_period_start_date, new.vacation_accrual_start_date);
  if not new.active then
    new.vacation_auto_accrual := false;
    new.vacation_accrual_stopped_on := coalesce(new.vacation_accrual_stopped_on, public.vacation_today());
    new.vacation_settlement_days := coalesce(new.vacation_settlement_days, new.vacation_balance);
  else
    new.vacation_auto_accrual := coalesce(new.vacation_auto_accrual, true);
  end if;
  return new;
end;
$$;

drop trigger if exists prepare_employee_vacation on public.employees;
create trigger prepare_employee_vacation
  before insert on public.employees
  for each row execute function public.prepare_employee_vacation();

create or replace function public.record_employee_vacation_opening()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.vacation_balance <> 0 then
    insert into public.vacation_movements(employee_id, days, reason, kind)
    values (new.id, new.vacation_balance, 'Saldo inicial de vacaciones', 'opening');
  end if;
  return new;
end;
$$;

drop trigger if exists record_employee_vacation_opening on public.employees;
create trigger record_employee_vacation_opening
  after insert on public.employees
  for each row execute function public.record_employee_vacation_opening();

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
    -- Los días ya estaban acreditados: avanzar la marca sin duplicar el saldo.
    update public.employees
    set vacation_last_accrual_date = p_through
    where id = e.id
      and (vacation_last_accrual_date is null or vacation_last_accrual_date < p_through);
  end if;

  return v_added;
end;
$$;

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

create or replace function public.set_employee_active(p_employee uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.vacation_today();
  v_yesterday date := v_today - 1;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if not p_active and exists(
    select 1 from public.attendance_sessions
    where employee_id = p_employee and ended_at is null
  ) then
    raise exception 'Cierra la jornada antes de desactivar';
  end if;

  if not p_active then
    perform public._accrue_employee_vacation(p_employee, v_yesterday);
    update public.employees set
      active = false,
      vacation_auto_accrual = false,
      vacation_accrual_stopped_on = v_today,
      vacation_settlement_days = vacation_balance
    where id = p_employee;
  else
    update public.employees set
      active = true,
      vacation_auto_accrual = true,
      vacation_accrual_stopped_on = null,
      vacation_settlement_days = null,
      vacation_last_accrual_date = case
        when vacation_accrual_start_date is null or vacation_accrual_start_date > v_yesterday then vacation_last_accrual_date
        else greatest(coalesce(vacation_last_accrual_date, vacation_accrual_start_date - 1), v_yesterday)
      end
    where id = p_employee;
  end if;
end;
$$;

create or replace function public.add_vacation_balance(p_employee uuid, p_days numeric, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance numeric(12,8);
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_days = 0 or length(trim(p_reason)) < 5 then raise exception 'Días o motivo inválidos'; end if;
  select vacation_balance into v_balance from public.employees where id = p_employee for update;
  if v_balance is null then raise exception 'Empleado no encontrado'; end if;
  if v_balance + p_days < 0 then raise exception 'El ajuste dejaría el saldo de vacaciones en negativo'; end if;
  update public.employees set vacation_balance = vacation_balance + p_days where id = p_employee;
  insert into public.vacation_movements(employee_id, days, reason, kind)
  values (p_employee, p_days, trim(p_reason), 'adjust');
end;
$$;

create or replace function public.review_absence(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.absences;
  v_balance numeric(12,8);
begin
  if not public.is_admin() or p_status is null or p_status not in ('approved','rejected') then
    raise exception 'No autorizado o estado inválido';
  end if;
  select * into a from public.absences where id = p_id for update;
  if a.id is null or a.status <> 'pending' then raise exception 'La ausencia ya fue revisada o no existe'; end if;
  perform 1 from public.employees where id = a.employee_id for update;
  if p_status = 'approved' and exists(
    select 1 from public.absences
    where employee_id = a.employee_id and status = 'approved'
      and starts_on <= a.ends_on and ends_on >= a.starts_on
  ) then
    raise exception 'Hay una ausencia aprobada que se superpone';
  end if;
  if p_status = 'approved' and a.kind = 'vacation' then
    select vacation_balance into v_balance from public.employees where id = a.employee_id;
    if v_balance < a.vacation_days then
      raise exception 'Saldo de vacaciones insuficiente';
    end if;
    update public.employees
    set vacation_balance = vacation_balance - a.vacation_days
    where id = a.employee_id;
    insert into public.vacation_movements(employee_id, days, reason, absence_id, kind)
    values (a.employee_id, -a.vacation_days, 'Vacaciones aprobadas', a.id, 'taken');
  end if;
  update public.absences
  set status = p_status, reviewed_by = auth.uid(), reviewed_at = now()
  where id = a.id;
  if p_status = 'approved' and a.kind = 'unjustified' then
    perform public._apply_absences_to_drafts(a.employee_id, a.starts_on);
  end if;
end;
$$;

create or replace function public.cancel_vacation_absence(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.absences;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into a from public.absences where id = p_id for update;
  if a.id is null or a.kind <> 'vacation' or a.status <> 'approved' then
    raise exception 'Solo se pueden anular vacaciones aprobadas';
  end if;
  perform 1 from public.employees where id = a.employee_id for update;
  update public.employees
  set vacation_balance = vacation_balance + a.vacation_days
  where id = a.employee_id;
  insert into public.vacation_movements(employee_id, days, reason, absence_id, kind)
  values (a.employee_id, a.vacation_days, 'Vacaciones anuladas', a.id, 'restore');
  update public.absences
  set status = 'cancelled', reviewed_by = auth.uid(), reviewed_at = now()
  where id = a.id;
end;
$$;

revoke all on function public.vacation_today() from public, anon;
revoke all on function public.prepare_employee_vacation() from public, anon, authenticated;
revoke all on function public.record_employee_vacation_opening() from public, anon, authenticated;
revoke all on function public._accrue_employee_vacation(uuid, date) from public, anon, authenticated;
revoke all on function public.accrue_vacation_balances(date) from public, anon;
revoke all on function public.cancel_vacation_absence(uuid) from public, anon;
grant execute on function public.accrue_vacation_balances(date) to authenticated;
grant execute on function public.cancel_vacation_absence(uuid) to authenticated;
grant execute on function public.set_employee_active(uuid, boolean) to authenticated;
grant execute on function public.add_vacation_balance(uuid, numeric, text) to authenticated;
grant execute on function public.review_absence(uuid, text) to authenticated;

commit;
