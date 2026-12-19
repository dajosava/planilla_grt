-- Sesiones del panel de tareas (código+PIN): validar solo por token vigente.
-- El device_id queda para kiosk/reloj; no debe bloquear el panel abierto con anon.

begin;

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
  where s.token = p_token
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
  device uuid := null;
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
   device := d.id;
  end if;

  select * into e
  from public.employees
  where code = upper(trim(p_code)) and active;

  select pin_hash into h
  from public.employee_secrets
  where employee_id = e.id;

  if e.id is null
     or coalesce(p_pin,'') !~ '^\d{4}$'
     or h is null
     or extensions.crypt(p_pin, h) <> h then
   return jsonb_build_object('error','Código o PIN incorrecto.');
  end if;

  tok := encode(extensions.gen_random_bytes(24), 'hex');

  delete from public.ops_sessions
  where expires_at < now()
     or (device is not null and device_id = device)
     or (device is null and device_id is null and employee_id = e.id);

  insert into public.ops_sessions(token, employee_id, device_id, expires_at)
  values (tok, e.id, device, exp);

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
  where token = p_token;
 end;
$$;

commit;
