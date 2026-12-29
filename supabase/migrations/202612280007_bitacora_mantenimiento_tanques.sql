-- Nueva bitácora: Mantenimiento de tanques y componentes asociados.
begin;

alter table public.bitacora_entries drop constraint if exists bitacora_entries_kind_check;
alter table public.bitacora_entries add constraint bitacora_entries_kind_check check (kind in (
  'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
  'descarga_combustible','quejas_denuncias','limpieza_tanques',
  'limpieza_trampas','control_pozos','inspeccion_surtidores','inspeccion_interna_surtidores',
  'mantenimiento_dispensadores','inspeccion_extintores','inspeccion_lamparas','inspeccion_tanques',
  'inspeccion_interna_tanques',
  'mantenimiento_tanques'
));

alter table public.bitacora_template_items drop constraint if exists bitacora_template_items_kind_check;
alter table public.bitacora_template_items add constraint bitacora_template_items_kind_check check (kind in (
  'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
  'descarga_combustible','quejas_denuncias','limpieza_tanques',
  'limpieza_trampas','control_pozos','inspeccion_surtidores','inspeccion_interna_surtidores',
  'mantenimiento_dispensadores','inspeccion_extintores','inspeccion_lamparas','inspeccion_tanques',
  'inspeccion_interna_tanques',
  'mantenimiento_tanques'
));

create or replace function public.ops_assign_bitacora(
 p_kind text,
 p_employee_id uuid,
 p_run_date date,
 p_due_offset_minutes integer default 1080
) returns uuid
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  sid uuid;
  eid uuid;
  due timestamptz;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_kind not in (
   'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
   'descarga_combustible','quejas_denuncias','limpieza_tanques',
   'limpieza_trampas','control_pozos','inspeccion_surtidores','inspeccion_interna_surtidores',
   'mantenimiento_dispensadores','inspeccion_extintores','inspeccion_lamparas','inspeccion_tanques',
   'inspeccion_interna_tanques',
   'mantenimiento_tanques'
  ) then raise exception 'Bitácora inválida'; end if;
  if p_run_date is null then raise exception 'Fecha inválida'; end if;
  if coalesce(p_due_offset_minutes,1080) not between 5 and 44640 then
   raise exception 'Vencimiento inválido';
  end if;
  select id into sid from public.stations where active order by created_at limit 1;
  if sid is null then raise exception 'No hay estación activa'; end if;
  if not exists(select 1 from public.employees where id=p_employee_id and active) then
   raise exception 'Empleado inválido';
  end if;
  due := ((p_run_date::timestamp + make_interval(mins => coalesce(p_due_offset_minutes,1080))) at time zone 'America/Costa_Rica');
  insert into public.bitacora_entries(
   station_id, kind, run_date, due_at, assigned_employee_id, created_by, payload
  ) values (
   sid, p_kind, p_run_date, due, p_employee_id, auth.uid(),
   case when p_kind='quejas_denuncias'
    then jsonb_build_object('queja', jsonb_build_object(
     'boleta', 'Q-'||to_char(p_run_date,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4)
    ))
    else '{}'::jsonb
   end
  ) returning id into eid;
  return eid;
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
    'limpieza_trampas','control_pozos','inspeccion_surtidores','inspeccion_interna_surtidores',
    'mantenimiento_dispensadores','inspeccion_extintores','inspeccion_lamparas','inspeccion_tanques',
    'inspeccion_interna_tanques',
    'mantenimiento_tanques'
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

revoke execute on function public.ops_assign_bitacora(text, uuid, date, integer) from public;
grant execute on function public.ops_assign_bitacora(text, uuid, date, integer) to authenticated;
revoke execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) from public;
grant execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) to authenticated;

commit;
