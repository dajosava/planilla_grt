-- Pago de feriados según MTSS:
-- Mensual: ordinarias trabajadas = recargo 1× (el otro 1× ya está en el adelanto).
-- Por horas: ordinarias trabajadas = pago 2× (no están incluidas en un adelanto).
-- Extraordinarias en feriado = 3× para ambos casos.
begin;

alter table public.payroll_items
  add column if not exists holiday_ot_hours numeric(8,2) not null default 0
    check (holiday_ot_hours between 0 and 400),
  add column if not exists holiday_ot_amount_cents bigint not null default 0
    check (holiday_ot_amount_cents between 0 and 10000000000);

comment on column public.payroll_items.double_hours is
  'Horas ordinarias trabajadas en feriado';
comment on column public.payroll_items.double_amount_cents is
  'Recargo ordinario de feriado: 1× mensual; pago total 2× para empleado por horas';
comment on column public.payroll_items.holiday_ot_hours is
  'Horas extraordinarias trabajadas en feriado';
comment on column public.payroll_items.holiday_ot_amount_cents is
  'Pago de horas extraordinarias en feriado a 3×';

-- Toda recalculación de OT normal debe conservar e incluir ambos conceptos de feriado.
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
    + coalesce(it.double_amount_cents,0)
    + coalesce(it.holiday_ot_amount_cents,0)
    + coalesce(it.other_pay_cents,0);
  v_ccss := case
    when it.exempt_from_ccss or it.pay_by_hours then 0
    else round(it.base_cents * 0.1083)::bigint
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

-- La edición manual conserva la OT de feriado calculada por asistencia.
-- double_hours representa únicamente ordinarias de feriado:
--   mensual suma 1×; por horas suma 2×.
create or replace function public.update_payroll_item(
 p_id uuid,
 p_ot_hours numeric,
 p_double_hours numeric,
 p_other_pay bigint,
 p_shortage bigint,
 p_receipt bigint,
 p_other_deduction bigint,
 p_note text,
 p_reviewed boolean
) returns void language plpgsql security definer set search_path='' as $$
 declare
  rid uuid;
  it public.payroll_items;
  v_ot bigint;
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
  if coalesce(p_ot_hours,0) < 0 or coalesce(p_double_hours,0) < 0 then
    raise exception 'Las horas no pueden ser negativas';
  end if;

  v_ot := round(coalesce(p_ot_hours,0) * it.hourly_rate_cents * 1.5)::bigint;
  v_holiday_regular := round(
    coalesce(p_double_hours,0) * it.hourly_rate_cents
    * case when it.pay_by_hours then 2 else 1 end
  )::bigint;
  v_add := v_ot
    + v_holiday_regular
    + coalesce(it.holiday_ot_amount_cents,0)
    + coalesce(p_other_pay,0);
  v_ccss := case
    when it.exempt_from_ccss or it.pay_by_hours then 0
    else round(it.base_cents * 0.1083)::bigint
  end;
  v_ded := v_ccss
    + coalesce(p_shortage,0)
    + coalesce(p_receipt,0)
    + coalesce(p_other_deduction,0);
  if v_ded > it.base_cents + v_add then
    raise exception 'Las deducciones superan el salario bruto';
  end if;

  if coalesce(p_ot_hours,0) > 0 or it.ot_status in ('pending','approved','rejected') then
    v_ot_status := 'approved';
  else
    v_ot_status := it.ot_status;
  end if;

  update public.payroll_items set
    ot_hours=coalesce(p_ot_hours,0),
    ot_amount_cents=v_ot,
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

-- Separa cada feriado usando la jornada real (diurna/mixta/nocturna o programada):
-- ordinarias -> double_hours; extraordinarias -> holiday_ot_hours.
create or replace function public.sync_payroll_ot_from_attendance(p_run_id uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path=''
as $$
declare
  r public.payroll_runs;
  it public.payroll_items;
  v_suggested numeric;
  v_ordinary numeric;
  v_holiday_regular numeric;
  v_holiday_ot numeric;
  v_holiday_regular_amt bigint;
  v_holiday_ot_amt bigint;
  v_add bigint;
  v_base bigint;
  v_ccss bigint;
  v_ded bigint;
  n_pending int:=0;
  n_items int:=0;
  n_holiday_days int:=0;
  bad record;
  day_row record;
  ctx jsonb;
  day_ot numeric;
  day_regular numeric;
  is_holiday boolean;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into r from public.payroll_runs where id=p_run_id for update;
  if not found then raise exception 'Planilla no encontrada'; end if;
  if r.status <> 'draft' then
    raise exception 'Solo se pueden sincronizar extras en planillas en borrador';
  end if;

  for it in select * from public.payroll_items where run_id=p_run_id loop
    n_items:=n_items+1;
    delete from public.payroll_ot_days where item_id=it.id;
    v_ordinary := 0;
    v_holiday_regular := 0;
    v_holiday_ot := 0;

    select d.work_date, d.hours into bad
    from (
      select
        (timezone('America/Costa_Rica', es.started_at))::date as work_date,
        round(sum(coalesce(es.worked_hours,0))::numeric, 2) as hours
      from public.effective_sessions es
      where es.employee_id = it.employee_id
        and es.ended_at is not null
        and (timezone('America/Costa_Rica', es.started_at))::date
          between r.period_start and r.period_end
      group by 1
    ) d
    where d.hours > 24
    order by d.hours desc
    limit 1;

    if found then
      raise exception
       'Asistencia inválida: % (%) el % tiene % h trabajadas (máx. 24). Corregí esa jornada en Asistencia y volvé a crear/sincronizar la planilla.',
       it.employee_name, it.employee_code, bad.work_date, bad.hours;
    end if;

    for day_row in
      select
        (timezone('America/Costa_Rica', es.started_at))::date as work_date,
        round(sum(coalesce(es.worked_hours,0))::numeric, 2) as hours,
        min(es.started_at) as window_start,
        max(es.ended_at) as window_end
      from public.effective_sessions es
      where es.employee_id = it.employee_id
        and es.ended_at is not null
        and (timezone('America/Costa_Rica', es.started_at))::date
          between r.period_start and r.period_end
      group by 1
    loop
      ctx := public.shift_ot_context(
        it.employee_id,
        day_row.work_date,
        day_row.window_start,
        day_row.window_end,
        day_row.hours
      );
      day_ot := least(coalesce((ctx->>'otHours')::numeric, 0), 16);
      day_regular := greatest(least(day_row.hours, 24) - day_ot, 0);
      is_holiday := exists (
        select 1 from public.holidays h where h.holiday_date=day_row.work_date
      );

      if is_holiday then
        v_holiday_regular := v_holiday_regular + day_regular;
        v_holiday_ot := v_holiday_ot + day_ot;
        n_holiday_days := n_holiday_days + 1;
      else
        v_ordinary := v_ordinary + day_regular;
        if day_ot > 0 then
          insert into public.payroll_ot_days(item_id,work_date,worked_hours,ot_hours)
          values(it.id,day_row.work_date,least(day_row.hours,24),day_ot);
        end if;
      end if;
    end loop;

    v_ordinary := round(v_ordinary,2);
    v_holiday_regular := round(v_holiday_regular,2);
    v_holiday_ot := round(v_holiday_ot,2);
    v_holiday_regular_amt := round(
      v_holiday_regular * it.hourly_rate_cents
      * case when it.pay_by_hours then 2 else 1 end
    )::bigint;
    v_holiday_ot_amt := round(v_holiday_ot * it.hourly_rate_cents * 3)::bigint;

    select coalesce(round(sum(ot_hours)::numeric,2),0) into v_suggested
    from public.payroll_ot_days where item_id=it.id;

    if it.pay_by_hours then
      -- Solo ordinarias de días normales van al base. El feriado va como pago 2×.
      v_base := round(v_ordinary * it.hourly_rate_cents)::bigint;
    else
      v_base := it.base_cents;
    end if;

    v_ccss := case
      when it.exempt_from_ccss or it.pay_by_hours then 0
      else round(v_base * 0.1083)::bigint
    end;
    v_add := coalesce(it.ot_amount_cents,0)
      + v_holiday_regular_amt
      + v_holiday_ot_amt
      + coalesce(it.other_pay_cents,0);
    v_ded := v_ccss
      + coalesce(it.shortage_cents,0)
      + coalesce(it.receipt_cents,0)
      + coalesce(it.other_deduction_cents,0);
    if v_ded > v_base + v_add then
      v_ded := v_base + v_add;
    end if;

    update public.payroll_items set
      ordinary_hours=v_ordinary,
      base_cents=v_base,
      ccss_cents=v_ccss,
      deduction_cents=v_ded,
      double_hours=v_holiday_regular,
      double_amount_cents=v_holiday_regular_amt,
      holiday_ot_hours=v_holiday_ot,
      holiday_ot_amount_cents=v_holiday_ot_amt,
      addition_cents=v_add
    where id=it.id;

    if v_suggested > 0 then
      if it.ot_status='approved' then
        update public.payroll_items
        set suggested_ot_hours=v_suggested
        where id=it.id;
      else
        update public.payroll_items
        set suggested_ot_hours=v_suggested,ot_status='pending'
        where id=it.id;
        n_pending:=n_pending+1;
      end if;
    else
      update public.payroll_items
      set suggested_ot_hours=0,
          ot_status=case when ot_status='pending' then 'none' else ot_status end
      where id=it.id;
    end if;
  end loop;

  return jsonb_build_object(
    'ok',true,
    'items',n_items,
    'pending',n_pending,
    'holiday_days',n_holiday_days
  );
end;
$$;

revoke all on function public.sync_payroll_ot_from_attendance(uuid) from public,anon;
grant execute on function public.sync_payroll_ot_from_attendance(uuid) to authenticated;

commit;
