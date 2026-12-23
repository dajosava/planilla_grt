begin;
-- Archivo documental del negocio: carpetas con nombre libre y archivos importantes.

create table public.document_folders (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 2 and 80),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now()
);

create unique index document_folders_name_uidx on public.document_folders (lower(trim(name)));

create table public.document_files (
 id uuid primary key default gen_random_uuid(),
 folder_id uuid not null references public.document_folders(id) on delete cascade,
 file_name text not null check (length(trim(file_name)) between 1 and 180),
 mime_type text not null check (mime_type in (
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
 )),
 file_size integer not null check (file_size > 0 and file_size <= 5242880),
 content bytea not null check (octet_length(content) <= 5242880),
 created_by uuid default auth.uid(),
 created_at timestamptz not null default now()
);

create index document_files_folder on public.document_files(folder_id, created_at desc);

alter table public.document_folders enable row level security;
alter table public.document_files enable row level security;
revoke all on public.document_folders from anon, authenticated;
revoke all on public.document_files from anon, authenticated;
grant select on public.document_folders to authenticated;
grant select on public.document_files to authenticated;

create policy admin_document_folders_read on public.document_folders
 for select to authenticated using (public.is_admin());
create policy admin_document_files_read on public.document_files
 for select to authenticated using (public.is_admin());

create or replace function public.create_document_folder(p_name text)
 returns uuid language plpgsql security definer set search_path='' as $$
 declare
  fid uuid;
  fname text:=trim(coalesce(p_name,''));
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if length(fname) < 2 or length(fname) > 80 then
   raise exception 'El nombre de la carpeta debe tener entre 2 y 80 caracteres';
  end if;
  if exists(select 1 from public.document_folders where lower(trim(name))=lower(fname)) then
   raise exception 'Ya existe una carpeta con ese nombre';
  end if;
  insert into public.document_folders(name,created_by) values(fname,auth.uid()) returning id into fid;
  return fid;
 end;
$$;

create or replace function public.delete_document_folder(p_id uuid)
 returns void language plpgsql security definer set search_path='' as $$
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  delete from public.document_folders where id=p_id;
  if not found then raise exception 'Carpeta no encontrada'; end if;
 end;
$$;

create or replace function public.upload_document_file(
 p_folder_id uuid,
 p_file_name text,
 p_mime text,
 p_content_b64 text
) returns uuid language plpgsql security definer set search_path='' as $$
 declare
  did uuid;
  raw bytea;
  fname text:=trim(coalesce(p_file_name,''));
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  if not exists(select 1 from public.document_folders where id=p_folder_id) then
   raise exception 'Primero creá o elegí una carpeta';
  end if;
  if length(fname) < 1 or length(fname) > 180 then raise exception 'Nombre de archivo inválido'; end if;
  if p_mime not in (
   'application/pdf','image/jpeg','image/png','image/webp',
   'application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) then raise exception 'Tipo de archivo no permitido. Usá PDF, JPG, PNG, WEBP o Word.'; end if;
  if p_content_b64 is null or length(p_content_b64) < 8 or length(p_content_b64) > 7000000 then
   raise exception 'El archivo es inválido o demasiado grande (máx. 5 MB)';
  end if;
  begin
   raw:=decode(p_content_b64,'base64');
  exception when others then
   raise exception 'No se pudo leer el archivo';
  end;
  if raw is null or octet_length(raw) < 1 or octet_length(raw) > 5242880 then
   raise exception 'El archivo es inválido o demasiado grande (máx. 5 MB)';
  end if;
  if p_mime='application/pdf' and substring(raw from 1 for 4) <> '%PDF'::bytea then
   raise exception 'El PDF no es válido';
  end if;
  if p_mime='image/jpeg' and substring(raw from 1 for 3) <> '\xffd8ff'::bytea then
   raise exception 'La imagen JPEG no es válida';
  end if;
  if p_mime='image/png' and substring(raw from 1 for 8) <> '\x89504e470d0a1a0a'::bytea then
   raise exception 'La imagen PNG no es válida';
  end if;

  insert into public.document_files(folder_id,file_name,mime_type,file_size,content,created_by)
  values(p_folder_id,fname,p_mime,octet_length(raw),raw,auth.uid())
  returning id into did;
  return did;
 end;
$$;

create or replace function public.delete_document_file(p_id uuid)
 returns void language plpgsql security definer set search_path='' as $$
 begin
  if not public.is_admin() then raise exception 'No autorizado'; end if;
  delete from public.document_files where id=p_id;
  if not found then raise exception 'Documento no encontrado'; end if;
 end;
$$;

revoke execute on function public.create_document_folder(text) from public,anon;
revoke execute on function public.delete_document_folder(uuid) from public,anon;
revoke execute on function public.upload_document_file(uuid,text,text,text) from public,anon;
revoke execute on function public.delete_document_file(uuid) from public,anon;
grant execute on function public.create_document_folder(text) to authenticated;
grant execute on function public.delete_document_folder(uuid) to authenticated;
grant execute on function public.upload_document_file(uuid,text,text,text) to authenticated;
grant execute on function public.delete_document_file(uuid) to authenticated;

commit;
