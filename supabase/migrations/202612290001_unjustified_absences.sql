-- Ausencias injustificadas: al aprobarlas se rebajan del salario base de la quincena.
-- Valor del día = salario mensual / 30.42 (jornada diaria del Excel de planilla).
-- base_cents queda neto del rebajo, así CCSS y aguinaldo usan lo realmente devengado.
-- Adelanto completo = base_cents + absence_deduction_cents.
begin;

alter table public.absences
  add column if not exists unpaid_days numeric(6,2) not null default 0;

alter table public.absences drop constraint if exists absences_kind_check;
alter table public.absences add constraint absences_kind_check
  check (kind in ('vacation','sick','permission','unjustified'));

alter table public.absences drop constraint if exists absences_unpaid_days_check;
alter table public.absences add constraint absences_unpaid_days_check
  check (
    (kind = 'unjustified' and unpaid_days > 0 and unpaid_days <= (ends_on - starts_on + 1))
    or (kind <> 'unjustified' and unpaid_days = 0)
  );

alter table public.payroll_items
  add column if not exists absence_days numeric(6,2) not null default 0 check (absence_days >= 0),
  add column if not exists absence_deduction_cents bigint not null default 0 check (absence_deduction_cents >= 0);

comment on column public.payroll_items.absence_days is
  'Días de ausencia injustificada aprobados en la quincena.';
comment on column public.payroll_items.absence_deduction_cents is
  'Rebajo por ausencias injustificadas, ya restado de base_cents.';

-- Último día de la quincena que contiene p_date (mismas ventanas que create_payroll_fortnight).
create or replace function public._fortnight_end(p_date date)
 returns date language sql immutable set search_path='' as $$
  select case
    when extract(day from p_date) <= 14 then (date_trunc('month',p_date::timestamp) + interval '13 days')::date
    when extract(day from p_date + 1) = 1 then (p_date + 14)
    else (date_trunc('month',p_date::timestamp) + interval '1 month' - interval '2 days')::date
  end;
$$;

create or replace function public._absence_days(p_employee uuid, p_start date, p_end date)
 returns numeric language sql stable security definer set search_path='' as $$
  select coalesce(sum(a.unpaid_days),0)
  from public.absences a
  where a.employee_id = p_employee
    and a.kind = 'unjustified'
    and a.status = 'approved'
    and a.starts_on between p_start and p_end;
$$;

create or replace function public._absence_deduction(p_full_base bigint, p_days numeric)
 returns bigint language sql immutable set search_path='' as $$
  select least(p_full_base, greatest(0, round(p_full_base::numeric * 2 * coalesce(p_days,0) / 30.42)::bigint));
$$;

create or replace function public._assert_absence_period_open(p_employee uuid, p_date date)
 returns void language plpgsql security definer set search_path='' as $$
begin
  if exists(
    select 1 from public.payroll_items i
    join public.payroll_runs r on r.id = i.run_id
    where i.employee_id = p_employee and r.kind = 'fortnight' and r.status = 'closed'
      and p_date between r.period_start and r.period_end
  ) then
    raise exception 'La quincena de esa fecha ya está cerrada para este empleado';
  end if;
end;
$$;

create or replace function public._apply_absences_to_drafts(p_employee uuid, p_date date)
 returns void language plpgsql security definer set search_path='' as $$
declare
  rec record;
  v_full bigint;
  v_days numeric;
  v_cut bigint;
begin
  for rec in
    select r.id, r.status, r.period_start, r.period_end, i.id as item_id
    from public.payroll_runs r
    join public.payroll_items i on i.run_id = r.id
    where i.employee_id = p_employee and r.kind = 'fortnight'
      and p_date between r.period_start and r.period_end
    order by r.id
    for update of r
  loop
    if rec.status <> 'draft' then
      raise exception 'La quincena de esa fecha ya está cerrada para este empleado';
    end if;
    v_days := public._absence_days(p_employee, rec.period_start, rec.period_end);
    select i.base_cents + i.absence_deduction_cents into v_full
    from public.payroll_items i
    where i.id = rec.item_id and not coalesce(i.pay_by_hours,false)
    for update;
    if found then
      v_cut := public._absence_deduction(v_full, v_days);
      update public.payroll_items set
        base_cents = v_full - v_cut,
        absence_days = v_days,
        absence_deduction_cents = v_cut,
        reviewed = false
      where id = rec.item_id;
    end if;
  end loop;
end;
$$;

-- Al crear la quincena. El nombre hace que corra antes de payroll_item_ccss_total.
create or replace function public.apply_payroll_item_absences()
 returns trigger language plpgsql security definer set search_path='' as $$
declare
  r public.payroll_runs;
begin
  if coalesce(NEW.pay_by_hours,false) then return NEW; end if;
  select * into r from public.payroll_runs where id = NEW.run_id;
  if r.kind is distinct from 'fortnight' then return NEW; end if;
  NEW.absence_days := public._absence_days(NEW.employee_id, r.period_start, r.period_end);
  NEW.absence_deduction_cents := public._absence_deduction(NEW.base_cents, NEW.absence_days);
  NEW.base_cents := NEW.base_cents - NEW.absence_deduction_cents;
  return NEW;
end;
$$;

drop trigger if exists payroll_item_absence_cut on public.payroll_items;
create trigger payroll_item_absence_cut
 before insert on public.payroll_items
 for each row execute function public.apply_payroll_item_absences();

create or replace function public.guard_unjustified_absence()
 returns trigger language plpgsql security definer set search_path='' as $$
begin
  if NEW.ends_on > public._fortnight_end(NEW.starts_on) then
    raise exception 'La ausencia cruza dos quincenas. Registrá una ausencia por quincena (esta termina el %)',
      to_char(public._fortnight_end(NEW.starts_on),'DD/MM/YYYY');
  end if;
  perform public._assert_absence_period_open(NEW.employee_id, NEW.starts_on);
  return NEW;
end;
$$;

drop trigger if exists guard_unjustified_absence on public.absences;
create trigger guard_unjustified_absence
 before insert on public.absences
 for each row when (NEW.kind = 'unjustified')
 execute function public.guard_unjustified_absence();

create or replace function public.review_absence(p_id uuid, p_status text)
 returns void language plpgsql security definer set search_path='' as $$
declare a public.absences;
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
    update public.employees set vacation_balance = vacation_balance - a.vacation_days where id = a.employee_id;
    insert into public.vacation_movements(employee_id,days,reason,absence_id)
    values(a.employee_id,-a.vacation_days,'Vacaciones aprobadas',a.id);
  end if;
  update public.absences set status = p_status, reviewed_by = auth.uid(), reviewed_at = now() where id = a.id;
  if p_status = 'approved' and a.kind = 'unjustified' then
    perform public._apply_absences_to_drafts(a.employee_id, a.starts_on);
  end if;
end;
$$;

-- Revierte una ausencia injustificada aprobada mientras la quincena no esté cerrada.
create or replace function public.cancel_unjustified_absence(p_id uuid)
 returns void language plpgsql security definer set search_path='' as $$
declare a public.absences;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into a from public.absences where id = p_id for update;
  if a.id is null or a.kind <> 'unjustified' or a.status <> 'approved' then
    raise exception 'Solo se pueden anular ausencias injustificadas aprobadas';
  end if;
  perform 1 from public.employees where id = a.employee_id for update;
  update public.absences set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now() where id = a.id;
  perform public._apply_absences_to_drafts(a.employee_id, a.starts_on);
end;
$$;

create or replace function public.guard_close_pending_absences()
 returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(
    select 1 from public.absences a
    join public.payroll_items i on i.employee_id = a.employee_id and i.run_id = NEW.id
    where a.kind = 'unjustified' and a.status = 'pending'
      and a.starts_on between NEW.period_start and NEW.period_end
  ) then
    raise exception 'Hay ausencias injustificadas pendientes en esta quincena. Aprobalas o rechazalas en Vacaciones y ausencias antes de cerrar';
  end if;
  return NEW;
end;
$$;

drop trigger if exists guard_close_pending_absences on public.payroll_runs;
create trigger guard_close_pending_absences
 before update of status on public.payroll_runs
 for each row when (OLD.status = 'draft' and NEW.status = 'closed' and NEW.kind = 'fortnight')
 execute function public.guard_close_pending_absences();

revoke all on function
  public._fortnight_end(date),
  public._absence_days(uuid,date,date),
  public._absence_deduction(bigint,numeric),
  public._assert_absence_period_open(uuid,date),
  public._apply_absences_to_drafts(uuid,date),
  public.apply_payroll_item_absences(),
  public.guard_unjustified_absence(),
  public.guard_close_pending_absences(),
  public.cancel_unjustified_absence(uuid)
from public, anon, authenticated;
grant execute on function public.cancel_unjustified_absence(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
