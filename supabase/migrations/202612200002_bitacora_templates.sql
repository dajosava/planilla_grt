-- Plantillas de bitácoras: se definen una vez y se generan/asignan cuando corresponde.
begin;

create table if not exists public.bitacora_templates (
 id uuid primary key default gen_random_uuid(),
 station_id uuid not null references public.stations(id) on delete cascade,
 kind text not null check (kind in (
  'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
  'descarga_combustible','quejas_denuncias','limpieza_tanques',
  'limpieza_trampas','control_pozos'
 )),
 recurrence text not null default 'daily' check (recurrence in ('daily','weekdays','biweekly','monthly','once')),
 due_offset_minutes integer not null default 1080 check (due_offset_minutes between 5 and 44640),
 default_assignee_id uuid references public.employees(id) on delete set null,
 active boolean not null default true,
 created_at timestamptz not null default now()
);

alter table public.bitacora_entries
 add column if not exists template_id uuid references public.bitacora_templates(id) on delete set null;

create unique index if not exists bitacora_entries_template_day
 on public.bitacora_entries(template_id, run_date)
 where template_id is not null;

alter table public.bitacora_templates enable row level security;
revoke all on public.bitacora_templates from anon, authenticated;
grant select, insert, update, delete on public.bitacora_templates to authenticated;

drop policy if exists bitacora_templates_admin on public.bitacora_templates;
create policy bitacora_templates_admin on public.bitacora_templates
 for all to authenticated
 using (public.is_admin())
 with check (public.is_admin());

create or replace function public.ops_upsert_bitacora_template(
 p_id uuid,
 p_kind text,
 p_recurrence text,
 p_due_offset integer,
 p_active boolean,
 p_assignee uuid
) returns uuid
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  tid uuid;
  sid uuid;
  today date := (timezone('America/Costa_Rica', now()))::date;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_kind not in (
   'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
   'descarga_combustible','quejas_denuncias','limpieza_tanques',
   'limpieza_trampas','control_pozos'
  ) then raise exception 'Bitácora inválida'; end if;
  if p_recurrence not in ('daily','weekdays','biweekly','monthly','once') then
   raise exception 'Recurrencia inválida';
  end if;
  if coalesce(p_due_offset,1080) not between 5 and 44640 then
   raise exception 'Vencimiento inválido';
  end if;
  if p_assignee is not null and not exists(select 1 from public.employees where id=p_assignee and active) then
   raise exception 'Empleado asignado no válido';
  end if;
  select id into sid from public.stations where active order by created_at limit 1;
  if sid is null then raise exception 'No hay estación activa'; end if;

  if p_id is null then
   insert into public.bitacora_templates(station_id, kind, recurrence, due_offset_minutes, default_assignee_id, active)
   values (sid, p_kind, p_recurrence, coalesce(p_due_offset,1080), p_assignee, coalesce(p_active,true))
   returning id into tid;
  else
   update public.bitacora_templates set
    kind = p_kind,
    recurrence = p_recurrence,
    due_offset_minutes = coalesce(p_due_offset,1080),
    default_assignee_id = p_assignee,
    active = coalesce(p_active,true)
   where id = p_id
   returning id into tid;
   if tid is null then raise exception 'Plantilla no encontrada'; end if;
  end if;

  if p_assignee is not null then
   update public.bitacora_entries set
    assigned_employee_id = p_assignee,
    kind = p_kind,
    due_at = ((today::timestamp + make_interval(mins => coalesce(p_due_offset,1080))) at time zone 'America/Costa_Rica'),
    updated_at = now()
   where template_id = tid
     and run_date = today
     and status in ('pending','in_progress');
  end if;

  return tid;
 end;
$$;

create or replace function public.ops_delete_bitacora_template(p_id uuid, p_confirm_kind text)
 returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 declare t public.bitacora_templates;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into t from public.bitacora_templates where id=p_id for update;
  if t.id is null then raise exception 'Plantilla no encontrada'; end if;
  if trim(coalesce(p_confirm_kind,'')) <> t.kind then
   raise exception 'La confirmación no coincide.';
  end if;
  delete from public.bitacora_entries
   where template_id = t.id
     and status in ('pending','in_progress');
  delete from public.bitacora_templates where id = t.id;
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
  dow int;
  n int := 0;
  due timestamptz;
  inserted uuid;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  dow := extract(isodow from run)::int;

  for t in select * from public.bitacora_templates where active
  loop
   if t.default_assignee_id is null then continue; end if;
   if t.recurrence = 'weekdays' and dow not between 1 and 5 then continue; end if;
   if t.recurrence = 'once' and exists(select 1 from public.bitacora_entries where template_id = t.id) then continue; end if;
   if t.recurrence = 'biweekly' and exists(
    select 1 from public.bitacora_entries
    where template_id = t.id and run_date > run - 14 and run_date <> run
   ) then continue; end if;
   if t.recurrence = 'monthly' and exists(
    select 1 from public.bitacora_entries
    where template_id = t.id
      and date_trunc('month', run_date) = date_trunc('month', run)
      and run_date <> run
   ) then continue; end if;

   due := ((run::timestamp + make_interval(mins => t.due_offset_minutes)) at time zone 'America/Costa_Rica');
   insert into public.bitacora_entries(
    station_id, template_id, kind, run_date, due_at, assigned_employee_id, created_by, payload
   ) values (
    t.station_id, t.id, t.kind, run, due, t.default_assignee_id, auth.uid(),
    case when t.kind='quejas_denuncias'
     then jsonb_build_object('queja', jsonb_build_object(
      'boleta', 'Q-'||to_char(run,'YYYYMMDD')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,4)
     ))
     else '{}'::jsonb
    end
   )
   on conflict (template_id, run_date) where template_id is not null do nothing
   returning id into inserted;

   if inserted is not null then
    n := n + 1;
   else
    update public.bitacora_entries set
     assigned_employee_id = t.default_assignee_id,
     kind = t.kind,
     due_at = due,
     updated_at = now()
    where template_id = t.id
      and run_date = run
      and status in ('pending','in_progress');
   end if;
  end loop;

  return n;
 end;
$$;

revoke execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid) from public;
revoke execute on function public.ops_delete_bitacora_template(uuid, text) from public;
revoke execute on function public.ops_generate_bitacoras_for_date(date) from public;
grant execute on function public.ops_upsert_bitacora_template(uuid, text, text, integer, boolean, uuid) to authenticated;
grant execute on function public.ops_delete_bitacora_template(uuid, text) to authenticated;
grant execute on function public.ops_generate_bitacoras_for_date(date) to authenticated;

commit;
