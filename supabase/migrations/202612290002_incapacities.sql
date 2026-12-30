-- Incapacidades CCSS e INS. Requiere 202612290001_unjustified_absences.sql.
-- Salario diario = salario mensual / 30. Se cuentan todos los días naturales certificados.
-- CCSS: días 1-3 subsidio patronal 50%; desde el día 4 subsidio externo estimado 60%.
-- INS: sin subsidio patronal; días 1-45 estimado 60%; desde el 46, 100% del mínimo + 67% del excedente.
-- base_cents y gross_cents quedan como salario sujeto a cargas; el subsidio patronal solo suma al neto.
begin;

create table if not exists public.incapacities (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  incapacity_type text not null check (incapacity_type in ('CCSS','INS')),
  certificate_number text not null check (length(trim(certificate_number)) between 1 and 60),
  start_date date not null,
  end_date date not null,
  total_days integer generated always as (end_date - start_date + 1) stored,
  parent_incapacity_id uuid references public.incapacities(id),
  prior_days integer not null default 0 check (prior_days between 0 and 3650),
  pay_by_hours boolean not null default false,
  monthly_base_cents bigint not null default 0 check (monthly_base_cents between 0 and 10000000000),
  daily_salary_cents bigint not null default 0 check (daily_salary_cents >= 0),
  ins_minimum_daily_cents bigint check (ins_minimum_daily_cents is null or ins_minimum_daily_cents > 0),
  employer_subsidy_cents bigint not null default 0 check (employer_subsidy_cents >= 0),
  external_subsidy_cents bigint not null default 0 check (external_subsidy_cents >= 0),
  document_url text,
  skip_closed_periods boolean not null default false,
  note text not null default '' check (length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','cancelled')),
  created_by uuid default auth.uid(),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  cancelled_by uuid references public.profiles(id),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date and end_date - start_date < 730)
);

create index if not exists incapacities_employee_dates on public.incapacities(employee_id, start_date, end_date);
create index if not exists incapacities_parent on public.incapacities(parent_incapacity_id);
create unique index if not exists incapacities_certificate_unique
  on public.incapacities(employee_id, incapacity_type, upper(trim(certificate_number)))
  where status <> 'cancelled';

-- Comprobante médico: tabla aparte, sin auditoría de contenido, solo lectura admin.
create table if not exists public.incapacity_documents (
  incapacity_id uuid primary key references public.incapacities(id) on delete cascade,
  file_name text not null check (length(trim(file_name)) between 1 and 180),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  content bytea not null check (octet_length(content) between 1 and 4194304),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.incapacities enable row level security;
alter table public.incapacity_documents enable row level security;
revoke all on public.incapacities, public.incapacity_documents from anon, authenticated;
grant select on public.incapacities, public.incapacity_documents to authenticated;
drop policy if exists admin_read on public.incapacities;
create policy admin_read on public.incapacities for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.incapacity_documents;
create policy admin_read on public.incapacity_documents for select to authenticated using (public.is_admin());

drop trigger if exists audit on public.incapacities;
create trigger audit after insert or update or delete on public.incapacities
 for each row execute function public.audit_change();

alter table public.payroll_items
  add column if not exists incapacity_ccss_days integer not null default 0 check (incapacity_ccss_days >= 0),
  add column if not exists incapacity_ins_days integer not null default 0 check (incapacity_ins_days >= 0),
  add column if not exists incapacity_ccss_deduction_cents bigint not null default 0 check (incapacity_ccss_deduction_cents >= 0),
  add column if not exists incapacity_ins_deduction_cents bigint not null default 0 check (incapacity_ins_deduction_cents >= 0),
  add column if not exists employer_subsidy_days integer not null default 0 check (employer_subsidy_days >= 0),
  add column if not exists employer_subsidy_cents bigint not null default 0 check (employer_subsidy_cents >= 0),
  add column if not exists ccss_subsidy_cents bigint not null default 0 check (ccss_subsidy_cents >= 0),
  add column if not exists ins_subsidy_cents bigint not null default 0 check (ins_subsidy_cents >= 0),
  add column if not exists incapacity_rest_hours_removed numeric(8,2) not null default 0;

comment on column public.payroll_items.gross_cents is 'SALARY: salario devengado sujeto a cargas sociales.';
comment on column public.payroll_items.employer_subsidy_cents is 'EMPLOYER_SUBSIDY: subsidio patronal, fuera de CCSS y aguinaldo.';
comment on column public.payroll_items.ccss_subsidy_cents is 'CCSS_SUBSIDY: estimado informativo, lo paga la CCSS.';
comment on column public.payroll_items.ins_subsidy_cents is 'INS_SUBSIDY: estimado informativo, lo paga el INS.';

-- El neto incluye el subsidio patronal. Se recrea solo si aún no lo incluye.
do $$
begin
  if not exists(
    select 1 from pg_attrdef d
    join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    where d.adrelid = 'public.payroll_items'::regclass and a.attname = 'net_cents'
      and pg_get_expr(d.adbin, d.adrelid) like '%employer_subsidy_cents%'
  ) then
    alter table public.payroll_items drop column net_cents;
    alter table public.payroll_items add column net_cents bigint
      generated always as (base_cents + addition_cents + employer_subsidy_cents - deduction_cents) stored;
  end if;
end $$;

-- Cálculo de un tramo. p_first es el número de día (1..n) dentro de la cadena de incapacidades.
create or replace function public._incapacity_calc(
  p_type text, p_monthly bigint, p_first int, p_days int, p_minimum bigint,
  out employer_days int, out employer_cents bigint, out external_cents bigint
) language plpgsql immutable set search_path='' as $$
declare
  v_days int := greatest(coalesce(p_days,0),0);
  v_early int;
  v_late int;
  v_daily numeric := p_monthly::numeric / 30;
begin
  if p_type = 'CCSS' then
    v_early := least(v_days, greatest(0, 4 - p_first));
    v_late := v_days - v_early;
    employer_days := case when p_monthly > 0 then v_early else 0 end;
    employer_cents := round(p_monthly::numeric * v_early * 50 / 3000)::bigint;
    external_cents := round(p_monthly::numeric * v_late * 60 / 3000)::bigint;
  else
    v_early := least(v_days, greatest(0, 46 - p_first));
    v_late := v_days - v_early;
    employer_days := 0;
    employer_cents := 0;
    external_cents := round(
      p_monthly::numeric * v_early * 60 / 3000
      + case when p_minimum is not null and p_monthly > 0
          then v_late * (least(v_daily, p_minimum) + greatest(v_daily - p_minimum, 0) * 0.67)
          else 0 end
    )::bigint;
  end if;
end;
$$;

create or replace function public._is_incapacitated(p_employee uuid, p_date date)
 returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.incapacities c
    where c.employee_id = p_employee and c.status = 'approved'
      and p_date between c.start_date and c.end_date
  );
$$;

-- Recalcula ausencias e incapacidades sobre un ítem. Idempotente.
create or replace function public._payroll_item_with_leave(p_item public.payroll_items, r public.payroll_runs)
 returns public.payroll_items language plpgsql stable security definer set search_path='' as $$
declare
  it public.payroll_items := p_item;
  c public.incapacities;
  k record;
  v_hourly boolean := coalesce(p_item.pay_by_hours,false);
  v_full bigint := p_item.base_cents + p_item.absence_deduction_cents
    + p_item.incapacity_ccss_deduction_cents + p_item.incapacity_ins_deduction_cents;
  v_from date;
  v_days int;
  v_total int;
  v_span int := r.period_end - r.period_start + 1;
  v_cut bigint;
begin
  if r.kind is distinct from 'fortnight' then return it; end if;
  it.incapacity_ccss_days := 0; it.incapacity_ins_days := 0;
  it.incapacity_ccss_deduction_cents := 0; it.incapacity_ins_deduction_cents := 0;
  it.employer_subsidy_days := 0; it.employer_subsidy_cents := 0;
  it.ccss_subsidy_cents := 0; it.ins_subsidy_cents := 0;

  for c in
    select * from public.incapacities x
    where x.employee_id = it.employee_id and x.status = 'approved'
      and x.start_date <= r.period_end and x.end_date >= r.period_start
    order by x.start_date
  loop
    v_from := greatest(c.start_date, r.period_start);
    v_days := least(c.end_date, r.period_end) - v_from + 1;
    select * into k from public._incapacity_calc(
      c.incapacity_type,
      case when v_hourly then (case when c.pay_by_hours then c.monthly_base_cents else 0 end) else v_full * 2 end,
      c.prior_days + (v_from - c.start_date) + 1, v_days, c.ins_minimum_daily_cents);
    it.employer_subsidy_days := it.employer_subsidy_days + k.employer_days;
    it.employer_subsidy_cents := it.employer_subsidy_cents + k.employer_cents;
    if c.incapacity_type = 'CCSS' then
      it.incapacity_ccss_days := it.incapacity_ccss_days + v_days;
      it.ccss_subsidy_cents := it.ccss_subsidy_cents + k.external_cents;
    else
      it.incapacity_ins_days := it.incapacity_ins_days + v_days;
      it.ins_subsidy_cents := it.ins_subsidy_cents + k.external_cents;
    end if;
  end loop;
  v_total := it.incapacity_ccss_days + it.incapacity_ins_days;

  if not v_hourly then
    -- Una quincena completa incapacitada deja el salario en cero aunque tenga menos de 15 días.
    v_cut := case when v_total >= v_span then v_full
      else least(v_full, round(v_full::numeric * 2 * v_total / 30)::bigint) end;
    it.incapacity_ccss_deduction_cents := case when v_total = 0 then 0
      else round(v_cut::numeric * it.incapacity_ccss_days / v_total)::bigint end;
    it.incapacity_ins_deduction_cents := v_cut - it.incapacity_ccss_deduction_cents;
    it.absence_days := public._absence_days(it.employee_id, r.period_start, r.period_end);
    it.absence_deduction_cents := least(v_full - v_cut, public._absence_deduction(v_full, it.absence_days));
    it.base_cents := v_full - v_cut - it.absence_deduction_cents;
  end if;

  -- No acreditar automáticamente horas por no descanso en una quincena completa de incapacidad.
  if v_total >= v_span and coalesce(it.rest_day_ot_hours,0) > 0
     and p_item.incapacity_ccss_days + p_item.incapacity_ins_days < v_span then
    it.incapacity_rest_hours_removed := it.rest_day_ot_hours;
    it.addition_cents := greatest(0, it.addition_cents - it.rest_day_ot_amount_cents);
    it.rest_day_ot_hours := 0;
    it.rest_day_ot_amount_cents := 0;
  elsif v_total < v_span and it.incapacity_rest_hours_removed > 0 then
    if coalesce(it.rest_day_ot_hours,0) = 0 then
      it.rest_day_ot_hours := it.incapacity_rest_hours_removed;
      it.rest_day_ot_amount_cents := round(it.rest_day_ot_hours * it.hourly_rate_cents)::bigint;
      it.addition_cents := it.addition_cents + it.rest_day_ot_amount_cents;
    end if;
    it.incapacity_rest_hours_removed := 0;
  end if;
  return it;
end;
$$;

create or replace function public.apply_payroll_item_absences()
 returns trigger language plpgsql security definer set search_path='' as $$
declare r public.payroll_runs;
begin
  select * into r from public.payroll_runs where id = NEW.run_id;
  if r.kind is distinct from 'fortnight' then return NEW; end if;
  NEW := public._payroll_item_with_leave(NEW, r);
  return NEW;
end;
$$;

-- Misma sincronización de 202612010001, ahora por ítem y excluyendo días de incapacidad.
create or replace function public._sync_payroll_ot(p_run_id uuid, p_item_id uuid)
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

  for it in select * from public.payroll_items where run_id=p_run_id and (p_item_id is null or id=p_item_id) loop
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
      -- Las marcas durante una incapacidad aprobada quedan para revisión manual.
      continue when public._is_incapacitated(it.employee_id, day_row.work_date);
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

create or replace function public.sync_payroll_ot_from_attendance(p_run_id uuid)
 returns jsonb language plpgsql security definer set search_path='' as $$
begin
  return public._sync_payroll_ot(p_run_id, null);
end;
$$;

create or replace function public._store_payroll_item_leave(p_item_id uuid, r public.payroll_runs)
 returns void language plpgsql security definer set search_path='' as $$
declare
  old_it public.payroll_items;
  it public.payroll_items;
begin
  select * into old_it from public.payroll_items where id = p_item_id for update;
  it := public._payroll_item_with_leave(old_it, r);
  update public.payroll_items set
    base_cents = it.base_cents,
    absence_days = it.absence_days,
    absence_deduction_cents = it.absence_deduction_cents,
    incapacity_ccss_days = it.incapacity_ccss_days,
    incapacity_ins_days = it.incapacity_ins_days,
    incapacity_ccss_deduction_cents = it.incapacity_ccss_deduction_cents,
    incapacity_ins_deduction_cents = it.incapacity_ins_deduction_cents,
    employer_subsidy_days = it.employer_subsidy_days,
    employer_subsidy_cents = it.employer_subsidy_cents,
    ccss_subsidy_cents = it.ccss_subsidy_cents,
    ins_subsidy_cents = it.ins_subsidy_cents,
    rest_day_ot_hours = it.rest_day_ot_hours,
    rest_day_ot_amount_cents = it.rest_day_ot_amount_cents,
    incapacity_rest_hours_removed = it.incapacity_rest_hours_removed,
    addition_cents = it.addition_cents,
    reviewed = false
  where id = p_item_id;
end;
$$;

create or replace function public._apply_absences_to_drafts(p_employee uuid, p_date date)
 returns void language plpgsql security definer set search_path='' as $$
declare
  r public.payroll_runs;
  v_item uuid;
  v_hourly boolean;
begin
  for r in
    select pr.* from public.payroll_runs pr
    where pr.kind = 'fortnight' and p_date between pr.period_start and pr.period_end
      and exists(select 1 from public.payroll_items i where i.run_id = pr.id and i.employee_id = p_employee)
    order by pr.id
    for update
  loop
    if r.status <> 'draft' then
      raise exception 'La quincena de esa fecha ya está cerrada para este empleado';
    end if;
    select i.id, coalesce(i.pay_by_hours,false) into v_item, v_hourly
    from public.payroll_items i where i.run_id = r.id and i.employee_id = p_employee;
    if not v_hourly then perform public._store_payroll_item_leave(v_item, r); end if;
  end loop;
end;
$$;

create or replace function public._assert_incapacity_free(p_employee uuid, p_start date, p_end date, p_self uuid)
 returns void language plpgsql security definer set search_path='' as $$
declare v_cert text;
begin
  select c.certificate_number into v_cert from public.incapacities c
  where c.employee_id = p_employee and c.status <> 'cancelled'
    and c.id is distinct from p_self
    and c.start_date <= p_end and c.end_date >= p_start
  limit 1;
  if found then raise exception 'Las fechas se superponen con la incapacidad de boleta %', v_cert; end if;
  -- Las incapacidades antiguas sin clasificar no bloquean: se pueden volver a registrar aquí.
  if exists(
    select 1 from public.absences a
    where a.employee_id = p_employee and a.status = 'approved' and a.kind <> 'sick'
      and a.starts_on <= p_end and a.ends_on >= p_start
  ) then
    raise exception 'Hay una ausencia o vacaciones aprobadas que se superponen con estas fechas';
  end if;
end;
$$;

create or replace function public._apply_incapacity_to_payroll(c public.incapacities, p_cancelling boolean)
 returns void language plpgsql security definer set search_path='' as $$
declare
  r public.payroll_runs;
  v_item uuid;
begin
  for r in
    select pr.* from public.payroll_runs pr
    where pr.kind = 'fortnight' and pr.period_start <= c.end_date and pr.period_end >= c.start_date
      and exists(select 1 from public.payroll_items i where i.run_id = pr.id and i.employee_id = c.employee_id)
    order by pr.id
    for update
  loop
    if r.status <> 'draft' then
      if c.skip_closed_periods and (not p_cancelling or r.closed_at < c.approved_at) then continue; end if;
      raise exception 'La quincena del % al % ya está cerrada para este empleado',
        to_char(r.period_start,'DD/MM/YYYY'), to_char(r.period_end,'DD/MM/YYYY');
    end if;
    select i.id into v_item from public.payroll_items i where i.run_id = r.id and i.employee_id = c.employee_id;
    perform public._store_payroll_item_leave(v_item, r);
    if exists(
      select 1 from public.effective_sessions es
      where es.employee_id = c.employee_id and es.ended_at is not null
        and (timezone('America/Costa_Rica', es.started_at))::date
          between greatest(c.start_date, r.period_start) and least(c.end_date, r.period_end)
    ) then
      perform public._sync_payroll_ot(r.id, v_item);
    end if;
  end loop;
end;
$$;

create or replace function public.upload_incapacity_document(p_id uuid, p_file_name text, p_mime text, p_content_b64 text)
 returns void language plpgsql security definer set search_path='' as $$
declare
  raw bytea;
  fname text := trim(coalesce(p_file_name,''));
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  perform 1 from public.incapacities where id = p_id and status <> 'cancelled' for update;
  if not found then raise exception 'Incapacidad no disponible'; end if;
  if length(fname) not between 1 and 180 then raise exception 'Nombre de archivo inválido'; end if;
  if p_content_b64 is null or length(p_content_b64) not between 8 and 5600000 then
    raise exception 'El archivo es inválido o demasiado grande (máx. 4 MB)';
  end if;
  begin
    raw := decode(p_content_b64,'base64');
  exception when others then
    raise exception 'No se pudo leer el archivo';
  end;
  if octet_length(raw) not between 1 and 4194304 then
    raise exception 'El archivo es inválido o demasiado grande (máx. 4 MB)';
  end if;
  if not coalesce(case p_mime
      when 'application/pdf' then substring(raw from 1 for 4) = '%PDF'::bytea
      when 'image/jpeg' then substring(raw from 1 for 3) = '\xffd8ff'::bytea
      when 'image/png' then substring(raw from 1 for 8) = '\x89504e470d0a1a0a'::bytea
      when 'image/webp' then substring(raw from 1 for 4) = 'RIFF'::bytea and substring(raw from 9 for 4) = 'WEBP'::bytea
    end, false) then
    raise exception 'El comprobante debe ser un PDF, JPG, PNG o WEBP válido';
  end if;
  insert into public.incapacity_documents(incapacity_id,file_name,mime_type,content)
  values(p_id,fname,p_mime,raw)
  on conflict (incapacity_id) do update
    set file_name = excluded.file_name, mime_type = excluded.mime_type, content = excluded.content,
        created_by = auth.uid(), created_at = now();
  update public.incapacities set document_url = '/api/incapacidades/' || p_id, updated_at = now() where id = p_id;
end;
$$;

create or replace function public.create_incapacity(
  p_employee uuid, p_type text, p_certificate text, p_start date, p_end date,
  p_continuity text default null,          -- 'new' | 'extension'
  p_parent uuid default null,
  p_prior_days int default 0,              -- prórroga de una boleta anterior al sistema
  p_daily_reference bigint default null,   -- solo empleados por horas
  p_ins_minimum bigint default null,
  p_skip_closed boolean default false,
  p_note text default '',
  p_file_name text default null, p_mime text default null, p_content_b64 text default null
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  e public.employees;
  parent public.incapacities;
  k record;
  v_cert text := trim(coalesce(p_certificate,''));
  v_prior int := 0;
  v_monthly bigint;
  v_min bigint := case when p_type = 'INS' then nullif(p_ins_minimum,0) end;
  v_id uuid;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_type is null or p_type not in ('CCSS','INS') then raise exception 'Elegí incapacidad CCSS o INS'; end if;
  if length(v_cert) not between 1 and 60 then raise exception 'Indicá el número de boleta'; end if;
  if p_start is null or p_end is null or p_end < p_start then raise exception 'Revisá las fechas'; end if;
  if p_end - p_start >= 730 then raise exception 'Una boleta no puede superar 730 días'; end if;
  if length(coalesce(p_note,'')) > 1000 then raise exception 'Las observaciones son demasiado largas'; end if;
  if coalesce(v_min,0) < 0 or coalesce(v_min,0) > 100000000 then raise exception 'Salario mínimo diario inválido'; end if;

  select * into e from public.employees where id = p_employee for update;
  if e.id is null or not e.active then raise exception 'Empleado no encontrado o inactivo'; end if;

  if exists(select 1 from public.incapacities c where c.employee_id = e.id and c.incapacity_type = p_type
      and c.status <> 'cancelled' and upper(trim(c.certificate_number)) = upper(v_cert)) then
    raise exception 'La boleta % ya está registrada para este empleado', v_cert;
  end if;
  perform public._assert_incapacity_free(e.id, p_start, p_end, null);

  if not coalesce(p_skip_closed,false) and exists(
    select 1 from public.payroll_items i join public.payroll_runs r on r.id = i.run_id
    where i.employee_id = e.id and r.kind = 'fortnight' and r.status = 'closed'
      and r.period_start <= p_end and r.period_end >= p_start
  ) then
    raise exception 'Parte de estas fechas cae en una quincena cerrada. Marcá la opción para registrarla sin ajustar esa quincena';
  end if;

  if p_continuity = 'extension' then
    if p_parent is not null then
      select * into parent from public.incapacities where id = p_parent for update;
      if parent.id is null or parent.employee_id <> e.id or parent.incapacity_type <> p_type or parent.status = 'cancelled' then
        raise exception 'La incapacidad anterior debe ser del mismo empleado y tipo, y seguir vigente';
      end if;
      if parent.end_date >= p_start then raise exception 'La prórroga debe empezar después de la incapacidad anterior'; end if;
      if exists(select 1 from public.incapacities c where c.parent_incapacity_id = parent.id and c.status <> 'cancelled') then
        raise exception 'Esa incapacidad ya tiene una prórroga. Elegí la boleta más reciente';
      end if;
      v_prior := parent.prior_days + parent.total_days;
    else
      v_prior := coalesce(p_prior_days,0);
      if v_prior < 1 then raise exception 'Elegí la incapacidad anterior o indicá los días previos'; end if;
    end if;
    if v_prior > 3650 then raise exception 'Demasiados días previos'; end if;
  elsif p_continuity is distinct from 'new' and exists(
    select 1 from public.incapacities c
    where c.employee_id = e.id and c.incapacity_type = p_type and c.status <> 'cancelled'
      and c.end_date between p_start - 30 and p_start - 1
  ) then
    raise exception 'Hay una incapacidad reciente. Indicá si esta boleta es nueva o una prórroga';
  end if;

  if coalesce(e.pay_by_hours,false) then
    if coalesce(p_daily_reference,0) < 0 or coalesce(p_daily_reference,0) > 100000000 then
      raise exception 'Salario diario de referencia inválido';
    end if;
    v_monthly := coalesce(p_daily_reference,0) * 30;
  else
    v_monthly := e.monthly_salary_cents;
  end if;
  select * into k from public._incapacity_calc(p_type, v_monthly, v_prior + 1, p_end - p_start + 1, v_min);

  insert into public.incapacities(
    employee_id, incapacity_type, certificate_number, start_date, end_date, parent_incapacity_id, prior_days,
    pay_by_hours, monthly_base_cents, daily_salary_cents, ins_minimum_daily_cents,
    employer_subsidy_cents, external_subsidy_cents, skip_closed_periods, note
  ) values (
    e.id, p_type, v_cert, p_start, p_end, parent.id, v_prior,
    coalesce(e.pay_by_hours,false), v_monthly, round(v_monthly::numeric / 30)::bigint, v_min,
    k.employer_cents, k.external_cents, coalesce(p_skip_closed,false), trim(coalesce(p_note,''))
  ) returning id into v_id;

  if p_content_b64 is not null then
    perform public.upload_incapacity_document(v_id, p_file_name, p_mime, p_content_b64);
  end if;
  return v_id;
end;
$$;

create or replace function public.approve_incapacity(p_id uuid)
 returns void language plpgsql security definer set search_path='' as $$
declare
  c public.incapacities;
  e public.employees;
  k record;
  v_emp uuid;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select employee_id into v_emp from public.incapacities where id = p_id;
  select * into e from public.employees where id = v_emp for update;
  select * into c from public.incapacities where id = p_id for update;
  if c.id is null or c.status <> 'pending' then raise exception 'La incapacidad ya fue revisada o no existe'; end if;
  if c.parent_incapacity_id is not null and not exists(
    select 1 from public.incapacities p where p.id = c.parent_incapacity_id and p.status = 'approved'
  ) then
    raise exception 'Aprobá primero la incapacidad anterior';
  end if;
  perform public._assert_incapacity_free(c.employee_id, c.start_date, c.end_date, c.id);

  if not coalesce(e.pay_by_hours,false) then c.monthly_base_cents := e.monthly_salary_cents;
  elsif not c.pay_by_hours then c.monthly_base_cents := 0; end if;
  select * into k from public._incapacity_calc(c.incapacity_type, c.monthly_base_cents, c.prior_days + 1, c.total_days, c.ins_minimum_daily_cents);

  update public.incapacities set
    status = 'approved', approved_by = auth.uid(), approved_at = now(), updated_at = now(),
    pay_by_hours = coalesce(e.pay_by_hours,false),
    monthly_base_cents = c.monthly_base_cents,
    daily_salary_cents = round(c.monthly_base_cents::numeric / 30)::bigint,
    employer_subsidy_cents = k.employer_cents,
    external_subsidy_cents = k.external_cents
  where id = c.id returning * into c;
  perform public._apply_incapacity_to_payroll(c, false);
end;
$$;

create or replace function public.cancel_incapacity(p_id uuid)
 returns void language plpgsql security definer set search_path='' as $$
declare
  c public.incapacities;
  v_emp uuid;
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select employee_id into v_emp from public.incapacities where id = p_id;
  perform 1 from public.employees where id = v_emp for update;
  select * into c from public.incapacities where id = p_id for update;
  if c.id is null or c.status = 'cancelled' then raise exception 'La incapacidad ya fue anulada o no existe'; end if;
  if exists(select 1 from public.incapacities x where x.parent_incapacity_id = c.id and x.status <> 'cancelled') then
    raise exception 'Anulá primero la prórroga de esta incapacidad';
  end if;
  update public.incapacities set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now(), updated_at = now()
  where id = c.id;
  if c.status = 'approved' then perform public._apply_incapacity_to_payroll(c, true); end if;
end;
$$;

-- Jornadas iniciadas durante una incapacidad vigente.
create or replace function public.list_incapacity_punches(p_from date, p_to date)
 returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  return coalesce((
    select jsonb_agg(to_jsonb(q) order by q.started_at desc) from (
      select es.id as session_id, es.employee_id, e.full_name, e.code, es.started_at, es.ended_at,
        (timezone('America/Costa_Rica', es.started_at))::date as work_date,
        c.id as incapacity_id, c.incapacity_type, c.certificate_number, c.status
      from public.incapacities c
      join public.employees e on e.id = c.employee_id
      join public.effective_sessions es on es.employee_id = c.employee_id
        and es.started_at >= (greatest(c.start_date, p_from)::timestamp at time zone 'America/Costa_Rica')
        and es.started_at < ((least(c.end_date, p_to) + 1)::timestamp at time zone 'America/Costa_Rica')
      where c.status <> 'cancelled' and c.start_date <= p_to and c.end_date >= p_from
      order by es.started_at desc
      limit 100
    ) q
  ), '[]'::jsonb);
end;
$$;

-- Las ausencias nuevas no pueden pisar una incapacidad aprobada.
create or replace function public.guard_absence_over_incapacity()
 returns trigger language plpgsql security definer set search_path='' as $$
begin
  if NEW.kind <> 'sick' and exists(
    select 1 from public.incapacities c
    where c.employee_id = NEW.employee_id and c.status = 'approved'
      and c.start_date <= NEW.ends_on and c.end_date >= NEW.starts_on
  ) then
    raise exception 'Hay una incapacidad aprobada que se superpone';
  end if;
  return NEW;
end;
$$;
drop trigger if exists guard_absence_over_incapacity on public.absences;
create trigger guard_absence_over_incapacity
 before update of status on public.absences
 for each row when (NEW.status = 'approved' and OLD.status is distinct from 'approved')
 execute function public.guard_absence_over_incapacity();

create or replace function public.guard_close_pending_incapacities()
 returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(
    select 1 from public.incapacities c
    join public.payroll_items i on i.employee_id = c.employee_id and i.run_id = NEW.id
    where c.status = 'pending' and c.start_date <= NEW.period_end and c.end_date >= NEW.period_start
  ) then
    raise exception 'Hay incapacidades pendientes en esta quincena. Aprobalas o anulalas en Incapacidades antes de cerrar';
  end if;
  return NEW;
end;
$$;
drop trigger if exists guard_close_pending_incapacities on public.payroll_runs;
create trigger guard_close_pending_incapacities
 before update of status on public.payroll_runs
 for each row when (OLD.status = 'draft' and NEW.status = 'closed' and NEW.kind = 'fortnight')
 execute function public.guard_close_pending_incapacities();

revoke all on function
  public._incapacity_calc(text,bigint,int,int,bigint),
  public._is_incapacitated(uuid,date),
  public._payroll_item_with_leave(public.payroll_items,public.payroll_runs),
  public._sync_payroll_ot(uuid,uuid),
  public._store_payroll_item_leave(uuid,public.payroll_runs),
  public._assert_incapacity_free(uuid,date,date,uuid),
  public._apply_incapacity_to_payroll(public.incapacities,boolean),
  public.guard_absence_over_incapacity(),
  public.guard_close_pending_incapacities(),
  public.upload_incapacity_document(uuid,text,text,text),
  public.create_incapacity(uuid,text,text,date,date,text,uuid,int,bigint,bigint,boolean,text,text,text,text),
  public.approve_incapacity(uuid),
  public.cancel_incapacity(uuid),
  public.list_incapacity_punches(date,date)
from public, anon, authenticated;
grant execute on function
  public.upload_incapacity_document(uuid,text,text,text),
  public.create_incapacity(uuid,text,text,date,date,text,uuid,int,bigint,bigint,boolean,text,text,text,text),
  public.approve_incapacity(uuid),
  public.cancel_incapacity(uuid),
  public.list_incapacity_punches(date,date)
to authenticated;

notify pgrst, 'reload schema';
commit;
