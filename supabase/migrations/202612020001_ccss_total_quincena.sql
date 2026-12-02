-- CCSS 10.83% sobre el total salarial de la quincena:
-- adelanto/base + OT normal + recargo de feriado + OT feriado 3× + otros pagos.
-- Los ítems exentos (incluido el modo por horas actual) conservan CCSS = 0.
begin;

create or replace function public.recalculate_payroll_item_ccss()
 returns trigger
 language plpgsql
 set search_path=''
as $$
declare
  v_gross bigint;
begin
  v_gross := coalesce(NEW.base_cents,0) + coalesce(NEW.addition_cents,0);

  NEW.ccss_cents := case
    when coalesce(NEW.exempt_from_ccss,false) or coalesce(NEW.pay_by_hours,false) then 0
    else round(v_gross * 0.1083)::bigint
  end;

  NEW.deduction_cents :=
    NEW.ccss_cents
    + coalesce(NEW.shortage_cents,0)
    + coalesce(NEW.receipt_cents,0)
    + coalesce(NEW.other_deduction_cents,0);

  if NEW.deduction_cents > v_gross then
    raise exception 'Las deducciones superan el salario bruto total';
  end if;

  return NEW;
end;
$$;

drop trigger if exists payroll_item_ccss_total on public.payroll_items;
create trigger payroll_item_ccss_total
 before insert or update of
  base_cents,
  addition_cents,
  exempt_from_ccss,
  pay_by_hours,
  shortage_cents,
  receipt_cents,
  other_deduction_cents
 on public.payroll_items
 for each row
 execute function public.recalculate_payroll_item_ccss();

comment on function public.recalculate_payroll_item_ccss() is
 'Recalcula CCSS 10.83% sobre base+adiciones y reconstruye deducciones del ítem.';

-- Recalcular únicamente borradores; no alterar planillas históricas cerradas.
update public.payroll_items i
set addition_cents=i.addition_cents
from public.payroll_runs r
where r.id=i.run_id
  and r.status='draft';

commit;
