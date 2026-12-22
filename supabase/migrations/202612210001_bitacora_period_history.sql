-- Cada frecuencia guarda su propio registro por período (día/semana/quincena/mes/año)
-- para poder recuperarlo e imprimirlo sin pisar historial completado.
begin;

alter table public.bitacora_templates
 drop constraint if exists bitacora_templates_recurrence_check;

alter table public.bitacora_templates
 add constraint bitacora_templates_recurrence_check
 check (recurrence in ('daily','weekdays','weekly','biweekly','monthly','yearly','once'));

create or replace function public.bitacora_period_date(p_recurrence text, p_date date)
 returns date
 language sql
 immutable
as $$
 select case coalesce(p_recurrence, 'daily')
  when 'weekly' then date_trunc('week', p_date)::date
  when 'biweekly' then (
   date_trunc('week', p_date)::date
   - ((((extract(week from p_date)::int - 1) % 2) * 7))
  )
  when 'monthly' then date_trunc('month', p_date)::date
  when 'yearly' then date_trunc('year', p_date)::date
  else p_date
 end;
$$;

create or replace function public.ops_upsert_bitacora_template(
 p_id uuid,
 p_title text,
 p_recurrence text,
 p_due_offset integer,
 p_active boolean,
 p_assignee uuid,
 p_kinds jsonb
) returns uuid
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  tid uuid;
  sid uuid;
  today date := (timezone('America/Costa_Rica', now()))::date;
  period date;
  item jsonb;
  i int := 0;
  k text;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if length(trim(coalesce(p_title,''))) not between 3 and 120 then
   raise exception 'El nombre de la plantilla debe tener entre 3 y 120 caracteres';
  end if;
  if p_recurrence not in ('daily','weekdays','weekly','biweekly','monthly','yearly','once') then
   raise exception 'Recurrencia inválida';
  end if;
  if coalesce(p_due_offset,1080) not between 5 and 44640 then
   raise exception 'Vencimiento inválido';
  end if;
  if p_assignee is not null and not exists(select 1 from public.employees where id=p_assignee and active) then
   raise exception 'Empleado asignado no válido';
  end if;
  if p_kinds is null or jsonb_typeof(p_kinds) <> 'array' or jsonb_array_length(p_kinds) < 1 then
   raise exception 'Agregá al menos una bitácora a la plantilla';
  end if;
  select id into sid from public.stations where active order by created_at limit 1;
  if sid is null then raise exception 'No hay estación activa'; end if;

  if p_id is null then
   insert into public.bitacora_templates(station_id, title, recurrence, due_offset_minutes, default_assignee_id, active)
   values (sid, trim(p_title), p_recurrence, coalesce(p_due_offset,1080), p_assignee, coalesce(p_active,true))
   returning id into tid;
  else
   update public.bitacora_templates set
    title = trim(p_title),
    recurrence = p_recurrence,
    due_offset_minutes = coalesce(p_due_offset,1080),
    default_assignee_id = p_assignee,
    active = coalesce(p_active,true)
   where id = p_id
   returning id into tid;
   if tid is null then raise exception 'Plantilla no encontrada'; end if;
   delete from public.bitacora_template_items where template_id = tid;
  end if;

  for item in select * from jsonb_array_elements(p_kinds) loop
   k := trim(both '"' from item::text);
   if jsonb_typeof(item) = 'object' then k := item->>'kind'; end if;
   if k not in (
    'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
    'descarga_combustible','quejas_denuncias','limpieza_tanques',
    'limpieza_trampas','control_pozos'
   ) then raise exception 'Bitácora inválida'; end if;
   insert into public.bitacora_template_items(template_id, kind, sort_order)
   values (tid, k, i)
   on conflict (template_id, kind) do nothing;
   i := i + 1;
  end loop;

  period := public.bitacora_period_date(p_recurrence, today);
  if p_assignee is not null and coalesce(p_active,true) then
   update public.bitacora_entries set
    assigned_employee_id = p_assignee,
    due_at = ((period::timestamp + make_interval(mins => coalesce(p_due_offset,1080))) at time zone 'America/Costa_Rica'),
    updated_at = now()
   where template_id = tid
     and run_date = period
     and status in ('pending','in_progress');
  end if;

  return tid;
 end;
$$;

create or replace function public.ops_generate_bitacoras_for_date(p_date date default null)
 returns integer
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  run date := coalesce(p_date, (timezone('America/Costa_Rica', now()))::date);
  t public.bitacora_templates;
  item public.bitacora_template_items;
  dow int;
  n int := 0;
  due timestamptz;
  inserted uuid;
  period date;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  dow := extract(isodow from run)::int;

  for t in select * from public.bitacora_templates where active
  loop
   if t.default_assignee_id is null then continue; end if;
   if t.recurrence = 'weekdays' and dow not between 1 and 5 then continue; end if;
   if t.recurrence = 'once' and exists(
    select 1 from public.bitacora_entries where template_id = t.id
   ) then continue; end if;

   period := public.bitacora_period_date(t.recurrence, run);
   due := ((period::timestamp + make_interval(mins => t.due_offset_minutes)) at time zone 'America/Costa_Rica');

   for item in
    select * from public.bitacora_template_items where template_id = t.id order by sort_order
   loop
    -- Una fila por (plantilla, bitácora, período). Completadas no se tocan.
    insert into public.bitacora_entries(
     station_id, template_id, kind, run_date, due_at, assigned_employee_id, created_by, payload
    ) values (
     t.station_id, t.id, item.kind, period, due, t.default_assignee_id, auth.uid(),
     case when item.kind='quejas_denuncias'
      then jsonb_build_object('queja', jsonb_build_object(
       'boleta', 'Q-'||to_char(period,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4)
      ))
      else '{}'::jsonb
     end
    )
    on conflict (template_id, kind, run_date) where template_id is not null do nothing
    returning id into inserted;

    if inserted is not null then
     n := n + 1;
    else
     update public.bitacora_entries set
      assigned_employee_id = t.default_assignee_id,
      due_at = due,
      updated_at = now()
     where template_id = t.id
       and kind = item.kind
       and run_date = period
       and status in ('pending','in_progress');
    end if;
   end loop;
  end loop;

  return n;
 end;
$$;

create or replace function public.ops_assign_bitacora_template(
 p_template_id uuid,
 p_employee_id uuid,
 p_run_date date
) returns integer
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  t public.bitacora_templates;
  item public.bitacora_template_items;
  due timestamptz;
  n int := 0;
  inserted uuid;
  period date;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into t from public.bitacora_templates where id = p_template_id and active;
  if t.id is null then raise exception 'Plantilla no encontrada'; end if;
  if p_run_date is null then raise exception 'Fecha inválida'; end if;
  if not exists(select 1 from public.employees where id=p_employee_id and active) then
   raise exception 'Empleado inválido';
  end if;

  period := public.bitacora_period_date(t.recurrence, p_run_date);
  due := ((period::timestamp + make_interval(mins => t.due_offset_minutes)) at time zone 'America/Costa_Rica');

  for item in
   select * from public.bitacora_template_items where template_id = t.id order by sort_order
  loop
   insert into public.bitacora_entries(
    station_id, template_id, kind, run_date, due_at, assigned_employee_id, created_by, payload
   ) values (
    t.station_id, t.id, item.kind, period, due, p_employee_id, auth.uid(),
    case when item.kind='quejas_denuncias'
     then jsonb_build_object('queja', jsonb_build_object(
      'boleta', 'Q-'||to_char(period,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4)
     ))
     else '{}'::jsonb
    end
   )
   on conflict (template_id, kind, run_date) where template_id is not null do update
    set assigned_employee_id = excluded.assigned_employee_id,
        due_at = excluded.due_at,
        updated_at = now()
    where public.bitacora_entries.status in ('pending','in_progress')
   returning id into inserted;
   if inserted is not null then n := n + 1; end if;
  end loop;

  return n;
 end;
$$;

revoke execute on function public.bitacora_period_date(text, date) from public, anon, authenticated;
grant execute on function public.bitacora_period_date(text, date) to authenticated;
revoke execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) from public;
revoke execute on function public.ops_generate_bitacoras_for_date(date) from public;
revoke execute on function public.ops_assign_bitacora_template(uuid, uuid, date) from public;
grant execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) to authenticated;
grant execute on function public.ops_generate_bitacoras_for_date(date) to authenticated;
grant execute on function public.ops_assign_bitacora_template(uuid, uuid, date) to authenticated;

commit;
