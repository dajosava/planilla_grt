-- Bitácoras obligatorias: asignación por empleado, captura JSON, firmas, fotos y consulta admin.
begin;

create table if not exists public.bitacora_entries (
 id uuid primary key default gen_random_uuid(),
 station_id uuid not null references public.stations(id) on delete cascade,
 kind text not null check (kind in (
  'medicion_dispensadores','reporte_operacional','calibracion_dispensadores',
  'descarga_combustible','quejas_denuncias','limpieza_tanques',
  'limpieza_trampas','control_pozos'
 )),
 run_date date not null,
 due_at timestamptz,
 assigned_employee_id uuid not null references public.employees(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','in_progress','completed')),
 payload jsonb not null default '{}'::jsonb,
 office_payload jsonb not null default '{}'::jsonb,
 signature_employee text,
 signature_supervisor text,
 completed_at timestamptz,
 completed_by uuid references public.employees(id) on delete set null,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (signature_employee is null or length(signature_employee) between 32 and 120000),
 check (signature_supervisor is null or length(signature_supervisor) between 32 and 120000),
 check (octet_length(payload::text) <= 200000),
 check (octet_length(office_payload::text) <= 20000)
);

create index if not exists bitacora_entries_assignee_date
 on public.bitacora_entries(assigned_employee_id, run_date desc);
create index if not exists bitacora_entries_kind_date
 on public.bitacora_entries(kind, run_date desc);
create index if not exists bitacora_entries_status
 on public.bitacora_entries(status, due_at);

create table if not exists public.bitacora_photos (
 id uuid primary key default gen_random_uuid(),
 entry_id uuid not null references public.bitacora_entries(id) on delete cascade,
 slot text not null check (length(slot) between 2 and 80),
 image bytea not null check (octet_length(image) between 32 and 200000),
 created_at timestamptz not null default now(),
 unique(entry_id, slot)
);

alter table public.bitacora_entries enable row level security;
alter table public.bitacora_photos enable row level security;
revoke all on public.bitacora_entries, public.bitacora_photos from anon, authenticated;
grant select, insert, update, delete on public.bitacora_entries to authenticated;
grant select on public.bitacora_photos to authenticated;

drop policy if exists bitacora_entries_admin on public.bitacora_entries;
create policy bitacora_entries_admin on public.bitacora_entries
 for all to authenticated
 using (public.is_admin())
 with check (public.is_admin());

drop policy if exists bitacora_photos_admin on public.bitacora_photos;
create policy bitacora_photos_admin on public.bitacora_photos
 for select to authenticated
 using (public.is_admin());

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
   'limpieza_trampas','control_pozos'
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

create or replace function public.ops_delete_bitacora(p_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  delete from public.bitacora_entries where id=p_id;
  if not found then raise exception 'Bitácora no encontrada'; end if;
 end;
$$;

create or replace function public.ops_save_bitacora_office(
 p_id uuid,
 p_office jsonb,
 p_signature text
) returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 declare sig text := nullif(trim(coalesce(p_signature,'')), '');
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if p_office is null or jsonb_typeof(p_office) <> 'object' then
   raise exception 'Seguimiento inválido';
  end if;
  if octet_length(p_office::text) > 20000 then raise exception 'Seguimiento demasiado largo'; end if;
  if sig is not null and (length(sig) < 32 or length(sig) > 120000) then
   raise exception 'Firma inválida';
  end if;
  update public.bitacora_entries set
   office_payload = p_office,
   signature_supervisor = coalesce(sig, signature_supervisor),
   updated_at = now()
  where id = p_id;
  if not found then raise exception 'Bitácora no encontrada'; end if;
 end;
$$;

create or replace function public.ops_get_bitacora_admin(p_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path=''
as $$
 declare row public.bitacora_entries;
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  select * into row from public.bitacora_entries where id=p_id;
  if row.id is null then return jsonb_build_object('error','Bitácora no encontrada'); end if;
  return jsonb_build_object(
   'entry', jsonb_build_object(
    'id', row.id,
    'kind', row.kind,
    'run_date', row.run_date,
    'due_at', row.due_at,
    'status', row.status,
    'payload', row.payload,
    'office_payload', row.office_payload,
    'signature_employee', row.signature_employee,
    'signature_supervisor', row.signature_supervisor,
    'completed_at', row.completed_at,
    'assigned_employee_id', row.assigned_employee_id
   ),
   'photos', coalesce((
    select jsonb_object_agg(p.slot, encode(p.image,'base64'))
    from public.bitacora_photos p where p.entry_id=row.id
   ), '{}'::jsonb)
  );
 end;
$$;

create or replace function public.ops_list_my_bitacoras(p_token text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path=''
as $$
 declare eid uuid;
 begin
  eid := public.ops_current_employee(p_token);
  if eid is null then
   return jsonb_build_object('error','Sesión de operaciones inválida o expirada.');
  end if;
  return jsonb_build_object(
   'station', (select jsonb_build_object('name', s.name) from public.stations s where s.active order by s.created_at limit 1),
   'entries', coalesce((
    select jsonb_agg(jsonb_build_object(
     'id', e.id,
     'kind', e.kind,
     'run_date', e.run_date,
     'due_at', e.due_at,
     'status', e.status,
     'payload', e.payload,
     'has_signature', e.signature_employee is not null,
     'updated_at', e.updated_at
    ) order by e.due_at nulls last, e.created_at)
    from public.bitacora_entries e
    where e.assigned_employee_id = eid
      and (
       e.status in ('pending','in_progress')
       or e.run_date = (timezone('America/Costa_Rica', now()))::date
      )
   ), '[]'::jsonb)
  );
 end;
$$;

create or replace function public.ops_get_bitacora(p_token text, p_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path=''
as $$
 declare
  eid uuid;
  row public.bitacora_entries;
 begin
  eid := public.ops_current_employee(p_token);
  if eid is null then
   return jsonb_build_object('error','Sesión de operaciones inválida o expirada.');
  end if;
  select * into row from public.bitacora_entries where id=p_id;
  if row.id is null or row.assigned_employee_id <> eid then
   return jsonb_build_object('error','Bitácora no asignada a este empleado.');
  end if;
  return jsonb_build_object(
   'entry', jsonb_build_object(
    'id', row.id,
    'kind', row.kind,
    'run_date', row.run_date,
    'due_at', row.due_at,
    'status', row.status,
    'payload', row.payload,
    'has_signature', row.signature_employee is not null,
    'signature_employee', row.signature_employee
   ),
   'photos', coalesce((
    select jsonb_object_agg(p.slot, encode(p.image,'base64'))
    from public.bitacora_photos p where p.entry_id=row.id
   ), '{}'::jsonb)
  );
 end;
$$;

create or replace function public.ops_save_bitacora(
 p_token text,
 p_id uuid,
 p_payload jsonb,
 p_signature text,
 p_complete boolean
) returns jsonb
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  eid uuid;
  row public.bitacora_entries;
  sig text := nullif(trim(coalesce(p_signature,'')), '');
 begin
  eid := public.ops_current_employee(p_token);
  if eid is null then
   return jsonb_build_object('error','Sesión de operaciones inválida o expirada.');
  end if;
  select * into row from public.bitacora_entries where id = p_id for update;
  if row.id is null or row.assigned_employee_id <> eid then
   return jsonb_build_object('error','Bitácora no asignada a este empleado.');
  end if;
  if row.status = 'completed' then
   return jsonb_build_object('error','Esta bitácora ya fue cerrada.');
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
   return jsonb_build_object('error','Los datos de la bitácora no son válidos.');
  end if;
  if octet_length(p_payload::text) > 200000 then
   return jsonb_build_object('error','La bitácora supera el tamaño permitido.');
  end if;
  if sig is not null and (length(sig) < 32 or length(sig) > 120000) then
   return jsonb_build_object('error','La firma no es válida.');
  end if;
  if coalesce(p_complete,false) and sig is null and row.signature_employee is null then
   return jsonb_build_object('error','Firmá la bitácora antes de cerrarla.');
  end if;

  update public.bitacora_entries set
   payload = p_payload,
   signature_employee = coalesce(sig, signature_employee),
   status = case when coalesce(p_complete,false) then 'completed' else 'in_progress' end,
   completed_at = case when coalesce(p_complete,false) then now() else completed_at end,
   completed_by = case when coalesce(p_complete,false) then eid else completed_by end,
   updated_at = now()
  where id = p_id;

  return jsonb_build_object('ok', true, 'status', case when coalesce(p_complete,false) then 'completed' else 'in_progress' end);
 end;
$$;

create or replace function public.ops_save_bitacora_photo(
 p_token text,
 p_id uuid,
 p_slot text,
 p_photo text
) returns jsonb
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  eid uuid;
  row public.bitacora_entries;
  raw bytea;
 begin
  eid := public.ops_current_employee(p_token);
  if eid is null then
   return jsonb_build_object('error','Sesión de operaciones inválida o expirada.');
  end if;
  select * into row from public.bitacora_entries where id = p_id;
  if row.id is null or row.assigned_employee_id <> eid then
   return jsonb_build_object('error','Bitácora no asignada a este empleado.');
  end if;
  if row.status = 'completed' then
   return jsonb_build_object('error','Esta bitácora ya fue cerrada.');
  end if;
  if coalesce(p_slot,'') = '' or length(p_slot) > 80 then
   return jsonb_build_object('error','Foto inválida.');
  end if;
  begin
   raw := decode(regexp_replace(coalesce(p_photo,''), '^data:image/\w+;base64,', ''), 'base64');
  exception when others then
   return jsonb_build_object('error','No se pudo leer la foto.');
  end;
  if raw is null or octet_length(raw) < 32 or octet_length(raw) > 200000 then
   return jsonb_build_object('error','La foto supera el tamaño permitido.');
  end if;
  insert into public.bitacora_photos(entry_id, slot, image)
  values (p_id, p_slot, raw)
  on conflict (entry_id, slot) do update set image = excluded.image, created_at = now();
  update public.bitacora_entries
   set status = case when status = 'pending' then 'in_progress' else status end,
       updated_at = now()
   where id = p_id and status <> 'completed';
  return jsonb_build_object('ok', true);
 end;
$$;

revoke execute on function public.ops_assign_bitacora(text, uuid, date, integer) from public;
revoke execute on function public.ops_delete_bitacora(uuid) from public;
revoke execute on function public.ops_save_bitacora_office(uuid, jsonb, text) from public;
revoke execute on function public.ops_get_bitacora_admin(uuid) from public;
revoke execute on function public.ops_list_my_bitacoras(text) from public;
revoke execute on function public.ops_get_bitacora(text, uuid) from public;
revoke execute on function public.ops_save_bitacora(text, uuid, jsonb, text, boolean) from public;
revoke execute on function public.ops_save_bitacora_photo(text, uuid, text, text) from public;

grant execute on function public.ops_assign_bitacora(text, uuid, date, integer) to authenticated;
grant execute on function public.ops_delete_bitacora(uuid) to authenticated;
grant execute on function public.ops_save_bitacora_office(uuid, jsonb, text) to authenticated;
grant execute on function public.ops_get_bitacora_admin(uuid) to authenticated;
grant execute on function public.ops_list_my_bitacoras(text) to anon, authenticated;
grant execute on function public.ops_get_bitacora(text, uuid) to anon, authenticated;
grant execute on function public.ops_save_bitacora(text, uuid, jsonb, text, boolean) to anon, authenticated;
grant execute on function public.ops_save_bitacora_photo(text, uuid, text, text) to anon, authenticated;

commit;
