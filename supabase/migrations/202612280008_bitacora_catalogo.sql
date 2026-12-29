-- Catálogo administrable de bitácoras: nombre, frecuencia, descripción y uso.
begin;

create table if not exists public.bitacora_catalog(
 kind text primary key,
 number integer not null check (number between 1 and 99),
 title text not null check (length(trim(title)) between 3 and 120),
 category text not null check (category in ('Diarias','Semanales','Quincenales','Mensuales','Eventos')),
 frequency text not null check (length(trim(frequency)) between 2 and 40),
 description text not null check (length(trim(description)) between 3 and 280),
 active boolean not null default true,
 updated_at timestamptz not null default now()
);

insert into public.bitacora_catalog(kind,number,title,category,frequency,description,active) values
 ('medicion_dispensadores',1,'Medición Dispensadores','Diarias','Diaria','Control diario de volumen y calidad por dispensador y manguera.',true),
 ('reporte_operacional',2,'Reporte Operacional','Mensuales','Mensual','Lectura de sólidos sedimentables, pH y temperatura °C.',true),
 ('calibracion_dispensadores',3,'Calibración Dispensadores','Eventos','Evento','Registro de grado de descalibración y cambio de marchamos.',true),
 ('descarga_combustible',4,'Descarga de Combustible','Diarias','Diaria / Evento','Seguridad, muestras de calidad y balance de tanques RECOPE.',true),
 ('quejas_denuncias',5,'Quejas y Denuncias','Eventos','Evento','Boleta de atención al cliente y seguimiento de oficina.',true),
 ('limpieza_tanques',6,'Limpieza de Tanques','Diarias','Diaria','Inspección de agua y sedimentos en Diésel, Regular y Súper.',true),
 ('limpieza_trampas',7,'Limpieza de Trampas','Eventos','Evento','Control de empresa gestora, reciclaje y certificación.',true),
 ('control_pozos',8,'Control de Pozos','Quincenales','Quincenal','Monitoreo de presencia de combustible en pozos de observación.',true),
 ('inspeccion_surtidores',9,'Inspección visual externa de surtidores','Semanales','Semanal','Inspección visual externa de cada surtidor: carcasa, mangueras, válvulas, pistolas, display y fugas.',true),
 ('inspeccion_interna_surtidores',10,'Inspección interna de surtidores','Mensuales','Mensual','Inspección interna de cada surtidor: componente, conexiones, filtros, sellos, sensores y limpieza.',true),
 ('mantenimiento_dispensadores',11,'Mantenimiento de dispensadores','Eventos','Evento','Registro del mantenimiento de cada dispensador: trabajo, condición, repuesto, técnico, horas, costo y orden.',true),
 ('inspeccion_extintores',12,'Revisión mensual de extintores','Mensuales','Mensual','Inspección mensual de cada extintor: ubicación, tipo, acceso, manómetro, pasador, manguera, cilindro y carga.',true),
 ('inspeccion_lamparas',13,'Revisión mensual de lámparas de emergencia','Mensuales','Mensual','Prueba mensual de cada lámpara: carga, encendido, iluminación, batería y carcasa.',true),
 ('inspeccion_tanques',14,'Inspección visual exterior del sistema de tanques','Semanales','Semanal','Inspección visual exterior de cada tanque: accesos, tapa, contenedor de derrames, tuberías, venteo e indicios de fuga.',true),
 ('inspeccion_interna_tanques',15,'Inspección mensual de componentes internos y sistemas accesibles','Mensuales','Mensual','Inspección mensual de sump, conexiones, monitoreo intersticial, detección de fugas, válvulas y humedad.',true),
 ('mantenimiento_tanques',16,'Mantenimiento de tanques y componentes asociados','Eventos','Evento','Registro ocasional del mantenimiento de cada tanque: tipo, componente, trabajo, condición, técnico, horas, costo y orden.',true)
on conflict (kind) do nothing;

alter table public.bitacora_catalog enable row level security;
drop policy if exists bitacora_catalog_read on public.bitacora_catalog;
create policy bitacora_catalog_read on public.bitacora_catalog
 for select to anon, authenticated using (true);
drop policy if exists bitacora_catalog_admin on public.bitacora_catalog;
create policy bitacora_catalog_admin on public.bitacora_catalog
 for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.bitacora_catalog to anon, authenticated;
grant insert, update, delete on public.bitacora_catalog to authenticated;

create or replace function public.bitacora_kind_in_use(p_kind text)
 returns boolean
 language sql
 stable
 security definer
 set search_path=''
as $$
 select coalesce((select active from public.bitacora_catalog where kind=p_kind), true);
$$;

create or replace function public.ops_save_bitacora_catalog(
 p_kind text,
 p_title text,
 p_category text,
 p_frequency text,
 p_description text,
 p_active boolean
) returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if not exists(select 1 from public.bitacora_catalog where kind=p_kind) then
   raise exception 'Bitácora inválida';
  end if;
  if length(trim(coalesce(p_title,''))) not between 3 and 120 then
   raise exception 'El nombre debe tener entre 3 y 120 caracteres';
  end if;
  if p_category not in ('Diarias','Semanales','Quincenales','Mensuales','Eventos') then
   raise exception 'Categoría inválida';
  end if;
  if length(trim(coalesce(p_frequency,''))) not between 2 and 40 then
   raise exception 'La frecuencia debe tener entre 2 y 40 caracteres';
  end if;
  if length(trim(coalesce(p_description,''))) not between 3 and 280 then
   raise exception 'La descripción debe tener entre 3 y 280 caracteres';
  end if;
  update public.bitacora_catalog set
   title=trim(p_title),
   category=p_category,
   frequency=trim(p_frequency),
   description=trim(p_description),
   active=coalesce(p_active,true),
   updated_at=now()
  where kind=p_kind;
 end;
$$;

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
   'inspeccion_interna_tanques','mantenimiento_tanques'
  ) then raise exception 'Bitácora inválida'; end if;
  if not public.bitacora_kind_in_use(p_kind) then raise exception 'Bitácora fuera de uso'; end if;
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
    'inspeccion_interna_tanques','mantenimiento_tanques'
   ) then raise exception 'Bitácora inválida'; end if;
   if not public.bitacora_kind_in_use(k) then continue; end if;
   insert into public.bitacora_template_items(template_id, kind, sort_order)
   values (tid, k, i)
   on conflict (template_id, kind) do nothing;
   i := i + 1;
  end loop;
  if i < 1 then raise exception 'Agregá al menos una bitácora a la plantilla'; end if;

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
    if not public.bitacora_kind_in_use(item.kind) then continue; end if;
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
   if not public.bitacora_kind_in_use(item.kind) then continue; end if;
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

revoke execute on function public.bitacora_kind_in_use(text) from public;
grant execute on function public.bitacora_kind_in_use(text) to authenticated;
revoke execute on function public.ops_save_bitacora_catalog(text, text, text, text, text, boolean) from public;
grant execute on function public.ops_save_bitacora_catalog(text, text, text, text, text, boolean) to authenticated;
revoke execute on function public.ops_assign_bitacora(text, uuid, date, integer) from public;
grant execute on function public.ops_assign_bitacora(text, uuid, date, integer) to authenticated;
revoke execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) from public;
grant execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid, jsonb) to authenticated;
revoke execute on function public.ops_generate_bitacoras_for_date(date) from public;
grant execute on function public.ops_generate_bitacoras_for_date(date) to authenticated;
revoke execute on function public.ops_assign_bitacora_template(uuid, uuid, date) from public;
grant execute on function public.ops_assign_bitacora_template(uuid, uuid, date) to authenticated;

commit;
