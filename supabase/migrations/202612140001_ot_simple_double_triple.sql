-- Horas extra tipificadas: simples (1.5×), dobles (2×) y triples (3×),
-- aparte del recargo/OT de feriado (double_hours / holiday_ot_*).
begin;

alter table public.payroll_items
  add column if not exists ot_double_hours numeric(8,2) not null default 0
    check (ot_double_hours >= 0 and ot_double_hours <= 400),
  add column if not exists ot_double_amount_cents bigint not null default 0
    check (ot_double_amount_cents >= 0),
  add column if not exists ot_triple_hours numeric(8,2) not null default 0
    check (ot_triple_hours >= 0 and ot_triple_hours <= 400),
  add column if not exists ot_triple_amount_cents bigint not null default 0
    check (ot_triple_amount_cents >= 0);

comment on column public.payroll_items.ot_hours is
  'Horas extra simples (1.5×).';
comment on column public.payroll_items.ot_double_hours is
  'Horas extra dobles (2×), distintas del recargo de feriado.';
comment on column public.payroll_items.ot_triple_hours is
  'Horas extra triples (3×), distintas de las extras en feriado.';

-- Sustituye la firma anterior (9 args) por una con dobles/triples opcionales.
drop function if exists public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean);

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
 p_ot_triple_hours numeric default 0
) returns void language plpgsql security definer set search_path='' as $$
 declare
  rid uuid;
  it public.payroll_items;
  v_ot bigint;
  v_ot_double bigint;
  v_ot_triple bigint;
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
     or coalesce(p_ot_triple_hours,0) < 0 then
    raise exception 'Las horas no pueden ser negativas';
  end if;

  v_ot := round(coalesce(p_ot_hours,0) * it.hourly_rate_cents * 1.5)::bigint;
  v_ot_double := round(coalesce(p_ot_double_hours,0) * it.hourly_rate_cents * 2)::bigint;
  v_ot_triple := round(coalesce(p_ot_triple_hours,0) * it.hourly_rate_cents * 3)::bigint;
  v_holiday_regular := round(
    coalesce(p_double_hours,0) * it.hourly_rate_cents
    * case when it.pay_by_hours then 2 else 1 end
  )::bigint;
  v_add := v_ot
    + v_ot_double
    + v_ot_triple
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

revoke execute on function public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric) from public,anon;
grant execute on function public.update_payroll_item(uuid,numeric,numeric,bigint,bigint,bigint,bigint,text,boolean,numeric,numeric) to authenticated;


-- Al aprobar OT 1.5× desde asistencia, conservar dobles/triples manuales.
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

-- Garantiza que addition_cents siempre sume OT tipificada + feriado + otros.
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
  double_amount_cents,
  holiday_ot_amount_cents,
  other_pay_cents
 on public.payroll_items
 for each row
 execute function public.rebuild_payroll_item_additions();

commit;

