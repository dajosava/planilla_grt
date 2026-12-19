-- Endurecimiento: bloqueo de PIN (reloj y panel de tareas), token ops hasheado,
-- y lectura de stations solo para admin/kiosk. No cambia flujos de negocio.

begin;

create table if not exists public.pin_attempt_guards (
  code text primary key,
  failed_attempts integer not null default 0,
  window_started_at timestamptz not null default now()
);

alter table public.pin_attempt_guards enable row level security;
revoke all on public.pin_attempt_guards from anon, authenticated;

create or replace function public.pin_guard_normalize(p_code text)
 returns text
 language sql
 immutable
 set search_path=''
as $$
  select upper(trim(coalesce(p_code,'')));
$$;

create or replace function public.pin_guard_blocked(p_code text)
 returns boolean
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  g public.pin_attempt_guards;
  k text := public.pin_guard_normalize(p_code);
  now_ts timestamptz := clock_timestamp();
 begin
  if k = '' then
   return false;
  end if;
  select * into g from public.pin_attempt_guards where code = k for update;
  if g.code is null then
   return false;
  end if;
  if g.window_started_at < now_ts - interval '15 minutes' then
   update public.pin_attempt_guards
    set failed_attempts = 0, window_started_at = now_ts
    where code = k;
   return false;
  end if;
  return g.failed_attempts >= 10;
 end;
$$;

create or replace function public.pin_guard_fail(p_code text)
 returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  k text := public.pin_guard_normalize(p_code);
  now_ts timestamptz := clock_timestamp();
 begin
  if k = '' then
   return;
  end if;
  insert into public.pin_attempt_guards(code, failed_attempts, window_started_at)
  values (k, 1, now_ts)
  on conflict (code) do update
   set failed_attempts = case
     when public.pin_attempt_guards.window_started_at < now_ts - interval '15 minutes' then 1
     else public.pin_attempt_guards.failed_attempts + 1
    end,
    window_started_at = case
     when public.pin_attempt_guards.window_started_at < now_ts - interval '15 minutes' then now_ts
     else public.pin_attempt_guards.window_started_at
    end;
 end;
$$;

create or replace function public.pin_guard_clear(p_code text)
 returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 declare k text := public.pin_guard_normalize(p_code);
 begin
  if k = '' then
   return;
  end if;
  delete from public.pin_attempt_guards where code = k;
 end;
$$;

create or replace function public.ops_token_hash(p_token text)
 returns text
 language sql
 immutable
 set search_path=''
as $$
  select encode(extensions.digest(convert_to(coalesce(p_token,''), 'UTF8'), 'sha256'), 'hex');
$$;

-- Sesiones vigentes: el cliente sigue usando el token en claro; en BD queda el hash.
update public.ops_sessions
 set token = public.ops_token_hash(token)
 where length(token) <> 64;

create or replace function public.ops_current_employee(p_token text)
 returns uuid
 language plpgsql
 stable
 security definer
 set search_path=''
as $$
 declare eid uuid;
 begin
  if coalesce(p_token,'') = '' then
   return null;
  end if;
  select s.employee_id into eid
  from public.ops_sessions s
  where s.token = public.ops_token_hash(p_token)
    and s.expires_at > now();
  return eid;
 end;
$$;

create or replace function public.ops_start_session(p_code text, p_pin text)
 returns jsonb
 language plpgsql
 security definer
 set search_path=''
as $$
 declare
  d public.devices;
  e public.employees;
  h text;
  tok text;
  exp timestamptz := now() + interval '8 hours';
  is_kiosk boolean := false;
  code_key text := public.pin_guard_normalize(p_code);
 begin
  if auth.uid() is not null then
   select exists(
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'kiosk'
   ) into is_kiosk;
   if not is_kiosk then
    return jsonb_build_object('error','Terminal no autorizada.');
   end if;
   d := public.ops_device();
   if d.id is null then
    return jsonb_build_object('error','Terminal no autorizada.');
   end if;
  end if;

  if public.pin_guard_blocked(code_key) then
   return jsonb_build_object('error','Código bloqueado temporalmente por intentos fallidos. Espera 15 minutos.');
  end if;

  select * into e
  from public.employees
  where code = code_key and active;

  select pin_hash into h
  from public.employee_secrets
  where employee_id = e.id;

  if e.id is null
     or coalesce(p_pin,'') !~ '^\d{4}$'
     or h is null
     or extensions.crypt(p_pin, h) <> h then
   perform public.pin_guard_fail(code_key);
   return jsonb_build_object('error','Código o PIN incorrecto.');
  end if;

  perform public.pin_guard_clear(code_key);

  tok := encode(extensions.gen_random_bytes(24), 'hex');

  delete from public.ops_sessions
  where expires_at < now()
     or (d.id is not null and device_id = d.id)
     or (d.id is null and device_id is null and employee_id = e.id);

  insert into public.ops_sessions(token, employee_id, device_id, expires_at)
  values (public.ops_token_hash(tok), e.id, d.id, exp);

  return jsonb_build_object(
   'ok', true,
   'token', tok,
   'employee_id', e.id,
   'full_name', e.full_name,
   'code', e.code,
   'expires_at', exp
  );
 end;
$$;

create or replace function public.ops_end_session(p_token text)
 returns void
 language plpgsql
 security definer
 set search_path=''
as $$
 begin
  delete from public.ops_sessions
  where token = public.ops_token_hash(p_token);
 end;
$$;

create or replace function public.register_punch(
  p_code text,
  p_pin text,
  p_kind public.punch_kind,
  p_request_id uuid,
  p_occurred_at timestamptz default null
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  d public.devices;
  e public.employees;
  s public.attendance_sessions;
  ev public.attendance_events;
  h text;
  now_ts timestamptz:=clock_timestamp();
  ts timestamptz;
  code_key text := public.pin_guard_normalize(p_code);
begin
  select * into d from public.devices where user_id=auth.uid() and active for update;
  if d.id is null or not exists(select 1 from public.profiles where id=auth.uid() and role='kiosk') then
    return jsonb_build_object('error','Terminal no autorizada.');
  end if;

  if d.window_started_at<now_ts-interval '15 minutes' then
    update public.devices set failed_attempts=0,window_started_at=now_ts where id=d.id;
    d.failed_attempts:=0;
  end if;
  if d.failed_attempts>=10 then
    return jsonb_build_object('error','Terminal bloqueada temporalmente por intentos fallidos. Espera 15 minutos.');
  end if;
  if public.pin_guard_blocked(code_key) then
    return jsonb_build_object('error','Código bloqueado temporalmente por intentos fallidos. Espera 15 minutos.');
  end if;

  ts:=coalesce(p_occurred_at,now_ts);
  if p_occurred_at is not null then
    if p_occurred_at > now_ts + interval '2 minutes' then
      return jsonb_build_object('error','Hora de marcación inválida (parece del futuro). Revisá la fecha/hora de la tablet.');
    end if;
    if p_occurred_at < now_ts - interval '72 hours' then
      return jsonb_build_object('error','Marcación offline demasiado antigua (máximo 72 horas).');
    end if;
  end if;

  select * into e from public.employees where code=code_key and active for update;
  select pin_hash into h from public.employee_secrets where employee_id=e.id;
  if e.id is null or coalesce(p_pin,'') !~ '^\d{4}$' or h is null or extensions.crypt(p_pin,h)<>h then
    update public.devices set failed_attempts=failed_attempts+1 where id=d.id;
    perform public.pin_guard_fail(code_key);
    return jsonb_build_object('error','Código o PIN incorrecto.');
  end if;

  perform public.pin_guard_clear(code_key);

  select * into ev from public.attendance_events where id=p_request_id;
  if ev.id is not null then
    if ev.employee_id<>e.id or ev.device_id<>d.id or ev.kind<>p_kind then
      return jsonb_build_object('error','Identificador de marcación inválido.');
    end if;
    return jsonb_build_object('ok',true,'at',ev.occurred_at,'replay',true);
  end if;

  select * into s from public.attendance_sessions where employee_id=e.id and ended_at is null for update;

  if p_kind='entry' then
    if s.id is not null then
      return jsonb_build_object('error','Ya tienes una entrada abierta.');
    end if;
    insert into public.attendance_sessions(employee_id,started_at) values(e.id,ts) returning * into s;
  else
    if s.id is null then
      return jsonb_build_object('error','Debes registrar una entrada primero.');
    end if;
    if ts < s.started_at then
      return jsonb_build_object('error','La hora de esta marca es anterior a la entrada abierta. Revisá la cola offline.');
    end if;
    if p_kind='break_start' then
      if s.break_started_at is not null then
        return jsonb_build_object('error','Ya tienes un descanso abierto.');
      end if;
      update public.attendance_sessions set break_started_at=ts where id=s.id;
    elsif p_kind='break_end' then
      if s.break_started_at is null then
        return jsonb_build_object('error','No tienes un descanso abierto.');
      end if;
      if ts < s.break_started_at then
        return jsonb_build_object('error','La hora de fin de descanso es inválida.');
      end if;
      update public.attendance_sessions
        set break_seconds=break_seconds+floor(extract(epoch from ts-break_started_at))::integer,
            break_started_at=null
      where id=s.id;
    elsif p_kind='exit' then
      if s.break_started_at is not null then
        return jsonb_build_object('error','Registra el fin del descanso antes de salir.');
      end if;
      update public.attendance_sessions set ended_at=ts where id=s.id;
    end if;
  end if;

  insert into public.attendance_events(id,employee_id,device_id,session_id,kind,occurred_at)
  values(p_request_id,e.id,d.id,s.id,p_kind,ts);

  return jsonb_build_object('ok',true,'at',ts,'offline_sourced',p_occurred_at is not null);
end;
$$;

drop policy if exists kiosk_read_stations on public.stations;
create policy staff_read_stations on public.stations
 for select to authenticated
 using (
  public.is_admin()
  or exists(select 1 from public.profiles p where p.id = auth.uid() and p.role = 'kiosk')
 );

revoke execute on function public.pin_guard_normalize(text) from public, anon, authenticated;
revoke execute on function public.pin_guard_blocked(text) from public, anon, authenticated;
revoke execute on function public.pin_guard_fail(text) from public, anon, authenticated;
revoke execute on function public.pin_guard_clear(text) from public, anon, authenticated;
revoke execute on function public.ops_token_hash(text) from public, anon, authenticated;
revoke execute on function public.ops_current_employee(text) from public, anon, authenticated;

revoke execute on function public.ops_start_session(text, text) from public;
revoke execute on function public.ops_end_session(text) from public;
grant execute on function public.ops_start_session(text, text) to anon, authenticated;
grant execute on function public.ops_end_session(text) to anon, authenticated;

revoke all on function public.register_punch(text,text,public.punch_kind,uuid,timestamptz) from public,anon;
grant execute on function public.register_punch(text,text,public.punch_kind,uuid,timestamptz) to authenticated;

commit;
