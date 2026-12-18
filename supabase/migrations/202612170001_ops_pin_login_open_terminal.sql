-- Panel de tareas en tablet aparte del reloj:
-- permite iniciar sesión ops solo con código + PIN (rol anon),
-- sin exigir cuenta kiosk. El reloj/marcación no cambia.

begin;

alter table public.ops_sessions
 alter column device_id drop not null;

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
    and s.expires_at > now()
    and (
     s.device_id is null
     or s.device_id = (select d.id from public.devices d where d.user_id = auth.uid() and d.active)
    );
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
     or (d.id is not null and device_id = d.id)
     or (d.id is null and device_id is null and employee_id = e.id);

  insert into public.ops_sessions(token, employee_id, device_id, expires_at)
  values (tok, e.id, d.id, exp);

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
  delete from public.ops_sessions s
  where s.token = p_token
    and (
     s.device_id is null
     or s.device_id = (select d.id from public.devices d where d.user_id = auth.uid() and d.active)
    );
 end;
$$;

revoke execute on function public.ops_start_session(text, text) from public;
revoke execute on function public.ops_end_session(text) from public;
revoke execute on function public.ops_list_my_tasks(text) from public;
revoke execute on function public.ops_toggle_checklist(text, uuid, boolean) from public;
revoke execute on function public.ops_complete_task(text, uuid, text, text) from public;
revoke execute on function public.ops_report_incident(text, text, public.incident_severity, text, text, text) from public;

grant execute on function public.ops_start_session(text, text) to anon, authenticated;
grant execute on function public.ops_end_session(text) to anon, authenticated;
grant execute on function public.ops_list_my_tasks(text) to anon, authenticated;
grant execute on function public.ops_toggle_checklist(text, uuid, boolean) to anon, authenticated;
grant execute on function public.ops_complete_task(text, uuid, text, text) to anon, authenticated;
grant execute on function public.ops_report_incident(text, text, public.incident_severity, text, text, text) to anon, authenticated;

commit;
