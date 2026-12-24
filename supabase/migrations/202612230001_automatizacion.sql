begin;
-- Automatizaciones del negocio: envíos programados de documentos por correo.

create table public.automations (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 3 and 120),
 kind text not null default 'send_document_email' check (kind = 'send_document_email'),
 enabled boolean not null default true,
 document_file_id uuid references public.document_files(id) on delete set null,
 recipient_email text not null check (recipient_email ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'),
 recipient_name text not null default '' check (length(recipient_name) <= 120),
 subject text not null check (length(trim(subject)) between 3 and 160),
 message text not null default '' check (length(message) <= 2000),
 frequency text not null check (frequency in ('once','monthly','quarterly','semiannual','yearly')),
 run_on date,
 schedule_month smallint check (schedule_month between 1 and 12),
 schedule_day smallint check (schedule_day between 1 and 31),
 schedule_month_b smallint check (schedule_month_b between 1 and 12),
 schedule_day_b smallint check (schedule_day_b between 1 and 31),
 next_run_on date,
 last_run_at timestamptz,
 last_status text check (last_status in ('sent','failed')),
 last_error text check (last_error is null or length(last_error) <= 500),
 claimed_at timestamptz,
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create index automations_due_idx on public.automations (enabled, next_run_on);

create table public.automation_runs (
 id uuid primary key default gen_random_uuid(),
 automation_id uuid not null references public.automations(id) on delete cascade,
 ran_at timestamptz not null default now(),
 status text not null check (status in ('sent','failed')),
 detail text not null default '' check (length(detail) <= 500),
 recipient_email text not null default '',
 document_name text not null default ''
);

create index automation_runs_recent_idx on public.automation_runs (ran_at desc);

alter table public.automations enable row level security;
alter table public.automation_runs enable row level security;
revoke all on public.automations from anon, authenticated;
revoke all on public.automation_runs from anon, authenticated;
grant select on public.automations to authenticated;
grant select on public.automation_runs to authenticated;

create policy admin_automations_read on public.automations
 for select to authenticated using (public.is_admin());
create policy admin_automation_runs_read on public.automation_runs
 for select to authenticated using (public.is_admin());

create or replace function public.upsert_automation(
 p_id uuid,
 p_name text,
 p_document_file_id uuid,
 p_recipient_email text,
 p_recipient_name text,
 p_subject text,
 p_message text,
 p_frequency text,
 p_run_on date,
 p_schedule_month smallint,
 p_schedule_day smallint,
 p_schedule_month_b smallint,
 p_schedule_day_b smallint,
 p_next_run_on date,
 p_enabled boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare
 vid uuid;
 vname text:=trim(coalesce(p_name,''));
 vemail text:=lower(trim(coalesce(p_recipient_email,'')));
 vsubject text:=trim(coalesce(p_subject,''));
 vmessage text:=coalesce(p_message,'');
 vrecipient text:=trim(coalesce(p_recipient_name,''));
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 if length(vname) < 3 or length(vname) > 120 then
  raise exception 'El nombre debe tener entre 3 y 120 caracteres';
 end if;
 if vemail !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then
  raise exception 'Indicá un correo válido';
 end if;
 if length(vrecipient) > 120 then raise exception 'El nombre del destinatario es demasiado largo'; end if;
 if length(vsubject) < 3 or length(vsubject) > 160 then
  raise exception 'El asunto debe tener entre 3 y 160 caracteres';
 end if;
 if length(vmessage) > 2000 then raise exception 'El mensaje es demasiado largo'; end if;
 if p_frequency not in ('once','monthly','quarterly','semiannual','yearly') then
  raise exception 'Frecuencia inválida';
 end if;
 if p_document_file_id is null or not exists(select 1 from public.document_files where id=p_document_file_id) then
  raise exception 'Elegí un documento de Documentación';
 end if;
 if p_enabled and p_next_run_on is null then
  raise exception 'La automatización activa necesita una próxima fecha';
 end if;

 if p_id is null then
  insert into public.automations(
   name,document_file_id,recipient_email,recipient_name,subject,message,frequency,
   run_on,schedule_month,schedule_day,schedule_month_b,schedule_day_b,next_run_on,enabled,created_by
  ) values (
   vname,p_document_file_id,vemail,vrecipient,vsubject,vmessage,p_frequency,
   p_run_on,p_schedule_month,p_schedule_day,p_schedule_month_b,p_schedule_day_b,p_next_run_on,coalesce(p_enabled,true),auth.uid()
  ) returning id into vid;
 else
  update public.automations set
   name=vname,
   document_file_id=p_document_file_id,
   recipient_email=vemail,
   recipient_name=vrecipient,
   subject=vsubject,
   message=vmessage,
   frequency=p_frequency,
   run_on=p_run_on,
   schedule_month=p_schedule_month,
   schedule_day=p_schedule_day,
   schedule_month_b=p_schedule_month_b,
   schedule_day_b=p_schedule_day_b,
   next_run_on=p_next_run_on,
   enabled=coalesce(p_enabled,enabled),
   claimed_at=null,
   updated_at=now()
  where id=p_id
  returning id into vid;
  if vid is null then raise exception 'Automatización no encontrada'; end if;
 end if;
 return vid;
end;
$$;

create or replace function public.set_automation_enabled(p_id uuid, p_enabled boolean, p_next_run_on date)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 if p_enabled and p_next_run_on is null then
  raise exception 'No se puede activar sin una próxima fecha';
 end if;
 update public.automations
 set enabled=p_enabled,
     next_run_on=case when p_enabled then p_next_run_on else next_run_on end,
     claimed_at=null,
     updated_at=now()
 where id=p_id;
 if not found then raise exception 'Automatización no encontrada'; end if;
end;
$$;

create or replace function public.delete_automation(p_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 delete from public.automations where id=p_id;
 if not found then raise exception 'Automatización no encontrada'; end if;
end;
$$;

create or replace function public.claim_due_automations(p_today date)
returns setof public.automations language plpgsql security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 return query
 update public.automations a
 set claimed_at=now(), updated_at=now()
 where a.id in (
  select d.id from public.automations d
  where d.enabled
    and d.next_run_on is not null
    and d.next_run_on <= p_today
    and (d.claimed_at is null or d.claimed_at < now() - interval '15 minutes')
  order by d.next_run_on, d.created_at
  limit 5
 )
 and (a.claimed_at is null or a.claimed_at < now() - interval '15 minutes')
 returning a.*;
end;
$$;

create or replace function public.claim_automation(p_id uuid)
returns public.automations language plpgsql security definer set search_path='' as $$
declare
 row public.automations;
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 update public.automations
 set claimed_at=now(), updated_at=now()
 where id=p_id
   and (claimed_at is null or claimed_at < now() - interval '15 minutes')
 returning * into row;
 if row.id is null then raise exception 'Esa automatización ya se está enviando'; end if;
 return row;
end;
$$;

create or replace function public.finish_automation_run(
 p_id uuid,
 p_ok boolean,
 p_detail text,
 p_next_run_on date,
 p_disable boolean,
 p_document_name text,
 p_recipient_email text
) returns void language plpgsql security definer set search_path='' as $$
declare
 vdetail text:=left(coalesce(p_detail,''),500);
begin
 if not public.is_admin() then raise exception 'No autorizado'; end if;
 if not exists(select 1 from public.automations where id=p_id) then
  raise exception 'Automatización no encontrada';
 end if;

 insert into public.automation_runs(automation_id,status,detail,recipient_email,document_name)
 values(
  p_id,
  case when p_ok then 'sent' else 'failed' end,
  vdetail,
  coalesce(p_recipient_email,''),
  coalesce(p_document_name,'')
 );

 if p_ok then
  update public.automations set
   last_run_at=now(),
   last_status='sent',
   last_error=null,
   claimed_at=null,
   next_run_on=p_next_run_on,
   enabled=case when coalesce(p_disable,false) then false else enabled end,
   updated_at=now()
  where id=p_id;
 else
  update public.automations set
   last_run_at=now(),
   last_status='failed',
   last_error=vdetail,
   claimed_at=null,
   updated_at=now()
  where id=p_id;
 end if;
end;
$$;

revoke execute on function public.upsert_automation(uuid,text,uuid,text,text,text,text,text,date,smallint,smallint,smallint,smallint,date,boolean) from public,anon;
revoke execute on function public.set_automation_enabled(uuid,boolean,date) from public,anon;
revoke execute on function public.delete_automation(uuid) from public,anon;
revoke execute on function public.claim_due_automations(date) from public,anon;
revoke execute on function public.claim_automation(uuid) from public,anon;
revoke execute on function public.finish_automation_run(uuid,boolean,text,date,boolean,text,text) from public,anon;
grant execute on function public.upsert_automation(uuid,text,uuid,text,text,text,text,text,date,smallint,smallint,smallint,smallint,date,boolean) to authenticated;
grant execute on function public.set_automation_enabled(uuid,boolean,date) to authenticated;
grant execute on function public.delete_automation(uuid) to authenticated;
grant execute on function public.claim_due_automations(date) to authenticated;
grant execute on function public.claim_automation(uuid) to authenticated;
grant execute on function public.finish_automation_run(uuid,boolean,text,date,boolean,text,text) to authenticated;

commit;
