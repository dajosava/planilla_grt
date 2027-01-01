import {PGlite} from "@electric-sql/pglite";
import {pgcrypto} from "@electric-sql/pglite/contrib/pgcrypto";
import {readFileSync,readdirSync} from "node:fs";
import {beforeAll,afterAll,describe,it,expect} from "vitest";
const admin="11111111-1111-4111-8111-111111111111";
const kiosk="22222222-2222-4222-8222-222222222222";
const outsider="33333333-3333-4333-8333-333333333333";
let db:PGlite;let employee:string;
async function asUser(id:string){await db.exec(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${id}',false);`)}
async function rpc<T=unknown>(name:string,args:unknown[]){const marks=args.map((_,i)=>`$${i+1}`).join(',');return (await db.query<{value:T}>(`select public.${name}(${marks}) value`,args)).rows[0].value;}
beforeAll(async()=>{
 db=new PGlite({extensions:{pgcrypto}});
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public to authenticated,anon;grant execute on function auth.uid() to authenticated;
 insert into auth.users values ('${admin}'),('${kiosk}'),('${outsider}');`);
 for(const file of readdirSync('supabase/migrations').sort())await db.exec(readFileSync('supabase/migrations/'+file,'utf8'));
 await db.exec(`insert into public.profiles values('${admin}','Administrador','admin'),('${kiosk}','Tablet','kiosk');insert into public.devices(user_id,name) values('${kiosk}','Tablet oficina');`);
 await asUser(admin);employee=await rpc<string>('create_employee',['RT001','Empleado de prueba','Gasolinera','Pistero',50000000,'1234',10,'2026-01-15','101230456','empleado@grt.com']);
},30000);
afterAll(async()=>{await db?.close()});
describe('Migraciones y seguridad PostgreSQL',()=>{
 it('kiosk no puede leer empleados, hashes ni planillas',async()=>{await asUser(kiosk);expect((await db.query('select * from public.employees')).rows).toHaveLength(0);expect((await db.query('select * from public.payroll_items')).rows).toHaveLength(0);await expect(db.query('select * from public.employee_secrets')).rejects.toThrow();});
 it('usuarios sin rol no pueden crear empleados',async()=>{await asUser(outsider);await expect(rpc('create_employee',['RT002','Otro empleado','Supermercado','Vendedor',100,'1234',0,'2026-01-15','109876543','otro@grt.com'])).rejects.toThrow();});
 it('acepta códigos numéricos simples como 1, 2, 3',async()=>{await asUser(admin);const id=await rpc<string>('create_employee',['1','Empleado uno','Gasolinera','Pistero',40000000,'6543',0,'2026-02-01','201234567','uno@grt.com']);expect((await db.query<{code:string}>('select code from public.employees where id=$1',[id])).rows[0].code).toBe('1');await rpc('delete_employee',[id,'1']);});
 it('guarda y actualiza la fecha de ingreso, cédula y correo del empleado',async()=>{await asUser(admin);const asDay=(v:string|Date)=>typeof v==='string'?v.slice(0,10):v.toISOString().slice(0,10);expect(asDay((await db.query<{hired_on:string|Date}>('select hired_on from public.employees where id=$1',[employee])).rows[0].hired_on)).toBe('2026-01-15');expect((await db.query<{cedula:string;email:string}>('select cedula,email from public.employees where id=$1',[employee])).rows[0]).toMatchObject({cedula:'101230456',email:'empleado@grt.com'});await rpc('update_employee',[employee,'Empleado de prueba','Gasolinera','Pistero',50000000,'2025-06-01','1-0987-6543','nuevo@grt.com']);expect(asDay((await db.query<{hired_on:string|Date}>('select hired_on from public.employees where id=$1',[employee])).rows[0].hired_on)).toBe('2025-06-01');expect((await db.query<{cedula:string;email:string}>('select cedula,email from public.employees where id=$1',[employee])).rows[0]).toMatchObject({cedula:'109876543',email:'nuevo@grt.com'});await expect(rpc('update_employee',[employee,'Empleado de prueba','Gasolinera','Pistero',50000000,'2099-01-01','109876543','nuevo@grt.com'])).rejects.toThrow();await expect(rpc('update_employee',[employee,'Empleado de prueba','Gasolinera','Pistero',50000000,'2025-06-01','123','nuevo@grt.com'])).rejects.toThrow(/cédula/);await expect(rpc('update_employee',[employee,'Empleado de prueba','Gasolinera','Pistero',50000000,'2025-06-01','109876543','no-es-correo'])).rejects.toThrow(/correo/);});
 it('no permite suplantar roles ni editar eventos',async()=>{await asUser(kiosk);await expect(db.query(`update public.profiles set role='admin' where id=$1`,[kiosk])).rejects.toThrow();await expect(db.query('delete from public.attendance_events')).rejects.toThrow();});
 it('un PIN null no permite marcar',async()=>{await asUser(kiosk);const result=await rpc<{error:string}>('register_punch',['RT001',null,'entry',crypto.randomUUID()]);expect(result.error).toContain('incorrecto');});
 it('valida el flujo e idempotencia',async()=>{await asUser(kiosk);const id=crypto.randomUUID();const first=await rpc<{ok:boolean;at:string}>('register_punch',['RT001','1234','entry',id]);expect(first.ok).toBe(true);expect(await rpc('register_punch',['RT001','1234','entry',id])).toMatchObject({ok:true,at:first.at,replay:true});expect((await rpc<{error:string}>('register_punch',['RT001','1234','entry',crypto.randomUUID()])).error).toContain('abierta');expect((await rpc<{ok:boolean}>('register_punch',['RT001','1234','break_start',crypto.randomUUID()])).ok).toBe(true);expect((await rpc<{error:string}>('register_punch',['RT001','1234','exit',crypto.randomUUID()])).error).toContain('descanso');expect((await rpc<{ok:boolean}>('register_punch',['RT001','1234','break_end',crypto.randomUUID()])).ok).toBe(true);expect((await rpc<{ok:boolean}>('register_punch',['RT001','1234','exit',crypto.randomUUID()])).ok).toBe(true);await asUser(admin);expect((await db.query('select * from public.attendance_events')).rows).toHaveLength(4);});
 it('aprobar vacaciones descuenta una vez y rechaza sobregiro',async()=>{await asUser(admin);const {rows}=await db.query<{id:string}>(`insert into public.absences(employee_id,kind,starts_on,ends_on,vacation_days) values($1,'vacation','2026-10-05','2026-10-06',2) returning id`,[employee]);await rpc('review_absence',[rows[0].id,'approved']);await expect(rpc('review_absence',[rows[0].id,'approved'])).rejects.toThrow();expect(Number((await db.query<{vacation_balance:string}>('select vacation_balance from public.employees where id=$1',[employee])).rows[0].vacation_balance)).toBe(8);const over=(await db.query<{id:string}>(`insert into public.absences(employee_id,kind,starts_on,ends_on,vacation_days) values($1,'vacation','2026-11-01','2026-11-20',20) returning id`,[employee])).rows[0];await expect(rpc('review_absence',[over.id,'approved'])).rejects.toThrow();expect((await db.query<{status:string}>('select status from public.absences where id=$1',[over.id])).rows[0].status).toBe('pending');});
 it('el cierre exige revisión y bloquea cambios posteriores',async()=>{await asUser(admin);const run=await rpc<string>('create_payroll',['2026-08-01']);await expect(rpc('close_payroll',[run])).rejects.toThrow();const item=(await db.query<{id:string}>('select id from public.payroll_items where run_id=$1',[run])).rows[0];await rpc('update_payroll_item',[item.id,0,0,100,0,0,200,'Base y deducciones revisadas',true]);await rpc('close_payroll',[run]);await expect(rpc('update_payroll_item',[item.id,0,0,0,0,0,0,'Intento',true])).rejects.toThrow();await expect(db.query('update public.payroll_items set base_cents=1')).rejects.toThrow();});
 it('rechaza turnos superpuestos y acepta relevos contiguos',async()=>{await asUser(admin);await db.query(`insert into public.shifts(employee_id,starts_at,ends_at) values($1,'2026-10-01 06:00-06','2026-10-01 14:00-06')`,[employee]);await expect(db.query(`insert into public.shifts(employee_id,starts_at,ends_at) values($1,'2026-10-01 13:00-06','2026-10-01 18:00-06')`,[employee])).rejects.toThrow();await db.query(`insert into public.shifts(employee_id,starts_at,ends_at) values($1,'2026-10-01 14:00-06','2026-10-01 18:00-06')`,[employee]);});
 it('no permite cerrar un período futuro',async()=>{await db.exec('reset role');await db.query(`update public.attendance_sessions set ended_at=coalesce(ended_at,started_at + interval '8 hours') where ended_at is null`);await asUser(admin);const run=await rpc<string>('create_payroll',['2099-01-01']);const item=(await db.query<{id:string}>('select id from public.payroll_items where run_id=$1',[run])).rows[0];await rpc('update_payroll_item',[item.id,0,0,0,0,0,0,'Conceptos revisados',true]);await expect(rpc('close_payroll',[run])).rejects.toThrow(/terminado/);});
 it('ajusta una jornada nocturna sin borrar eventos y cierra la sesión derivada',async()=>{await db.exec('reset role');await db.query(`update public.attendance_sessions set ended_at=coalesce(ended_at,started_at + interval '8 hours') where ended_at is null`);const session=(await db.query<{id:string}>(`insert into public.attendance_sessions(employee_id,started_at) values($1,'2026-09-30 22:00-06') returning id`,[employee])).rows[0];await asUser(admin);await rpc('correct_session',[session.id,'2026-09-30 22:00-06','2026-10-01 06:00-06',30,'Salida olvidada verificada por encargado']);const effective=(await db.query<{worked_hours:string;adjusted:boolean}>('select * from public.effective_sessions where id=$1',[session.id])).rows[0];expect(Number(effective.worked_hours)).toBe(7.5);expect(effective.adjusted).toBe(true);expect((await db.query('select * from public.attendance_sessions where id=$1 and ended_at is null',[session.id])).rows).toHaveLength(0);expect((await db.query('select * from public.attendance_events')).rows).toHaveLength(4);});
 it('rechaza ajustes en planillas cerradas',async()=>{await db.exec('reset role');const session=(await db.query<{id:string}>(`insert into public.attendance_sessions(employee_id,started_at,ended_at) values($1,'2026-08-10 06:00-06','2026-08-10 14:00-06') returning id`,[employee])).rows[0];await asUser(admin);await expect(rpc('correct_session',[session.id,'2026-08-10 06:00-06','2026-08-10 15:00-06',0,'Corrección posterior'])).rejects.toThrow(/cerrada/);});
 it('guarda la foto solo en marcas válidas y solo el admin puede verla',async()=>{await db.exec('reset role');await db.query(`update public.attendance_sessions set ended_at=coalesce(ended_at,started_at + interval '8 hours') where ended_at is null`);await asUser(kiosk);const jpeg='/9j/4AAQSkZJRg==';const entry=crypto.randomUUID(),exit=crypto.randomUUID(),failed=crypto.randomUUID();expect(await rpc('register_punch_with_photo',['RT001','1234','entry',entry,jpeg])).toMatchObject({ok:true,photo:true});expect(await rpc('register_punch_with_photo',['RT001','1234','exit',exit,'aGVsbG8='])).toMatchObject({ok:true,photo:false});expect((await rpc<{error:string}>('register_punch_with_photo',['RT001','0000','entry',failed,jpeg])).error).toContain('incorrecto');expect((await db.query('select * from public.punch_photos')).rows).toHaveLength(0);await asUser(admin);const rows=(await db.query<{event_id:string;status:string}>('select event_id,status from public.punch_photos')).rows;expect(rows).toHaveLength(2);expect(rows.find(r=>r.event_id===entry)?.status).toBe('captured');expect(rows.find(r=>r.event_id===exit)?.status).toBe('missing');});
 it('genera tareas, las asigna al empleado y el kiosk completa solo las suyas',async()=>{
  await asUser(admin);
  const created=await rpc<number>('ops_generate_tasks_for_date',[null]);
  expect(created).toBeGreaterThan(0);
  expect(await rpc<number>('ops_generate_tasks_for_date',[null])).toBe(0);
  const dash=await rpc<{tasks:{total:number;pending:number};by_status:unknown[];from:string}>('ops_dashboard_today',[]);
  expect(dash.tasks.total).toBeGreaterThan(0);
  const ranged=await rpc<{tasks:{total:number};by_day:unknown[]}>('ops_dashboard',[dash.from,dash.from]);
  expect(ranged.tasks.total).toBe(dash.tasks.total);
  const taskId=(await db.query<{id:string}>('select id from public.tasks order by due_at limit 1')).rows[0].id;
  await asUser(kiosk);
  const session=await rpc<{ok:boolean;token:string}>('ops_start_session',['RT001','1234']);
  expect(session.ok).toBe(true);
  expect((await rpc<{tasks:unknown[]}>('ops_list_my_tasks',[session.token])).tasks).toHaveLength(0);
  await asUser(admin);
  await rpc('ops_assign_task',[taskId,employee]);
  await asUser(kiosk);
  const list=await rpc<{employee:{code:string};tasks:{id:string;checklist:{id:string;requires_photo:boolean}[]}[]}>('ops_list_my_tasks',[session.token]);
  expect(list.employee.code).toBe('RT001');
  expect(list.tasks).toHaveLength(1);
  const task=list.tasks[0];
  for(const item of task.checklist)await rpc('ops_toggle_checklist',[session.token,item.id,true]);
  const jpeg='/9j/4AAQSkZJRg==';
  const needsPhoto=task.checklist.some(c=>c.requires_photo);
  const done=await rpc<{ok?:boolean;error?:string}>('ops_complete_task',[session.token,task.id,'Hecho',needsPhoto?jpeg:null]);
  expect(done.ok).toBe(true);
  const incident=await rpc<{ok:boolean}>('ops_report_incident',[session.token,'Dispensador','high','Bomba 3 falla','Pantalla en error',jpeg]);
  expect(incident.ok).toBe(true);
  await asUser(admin);
  await rpc('ops_review_task',[task.id,true,'OK']);
  expect((await db.query<{status:string}>('select status from public.tasks where id=$1',[task.id])).rows[0].status).toBe('approved');
 });
 it('permite panel de tareas solo con código+PIN sin sesión kiosk',async()=>{
  // Limpia el claim de sesión (is_local=false) para simular tablet sin login Auth.
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  const open=await rpc<{ok?:boolean;token?:string;error?:string}>('ops_start_session',['RT001','1234']);
  expect(open).toMatchObject({ok:true});
  expect(open.token).toBeTruthy();
  const mine=await rpc<{employee:{code:string};error?:string}>('ops_list_my_tasks',[open.token!]);
  expect(mine.error).toBeUndefined();
  expect(mine.employee.code).toBe('RT001');
  await rpc('ops_end_session',[open.token!]);
  expect((await rpc<{error?:string}>('ops_list_my_tasks',[open.token!])).error).toBeTruthy();
 });
 it('guarda el token ops hasheado y el cliente sigue usando el valor original',async()=>{
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  const open=await rpc<{ok?:boolean;token?:string}>('ops_start_session',['RT001','1234']);
  expect(open.ok).toBe(true);
  expect(open.token).toHaveLength(48);
  await db.exec('reset role');
  const stored=(await db.query<{token:string}>('select token from public.ops_sessions where employee_id=$1',[employee])).rows[0];
  expect(stored.token).toHaveLength(64);
  expect(stored.token).not.toBe(open.token);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  expect((await rpc<{employee:{code:string};error?:string}>('ops_list_my_tasks',[open.token!])).employee.code).toBe('RT001');
  await rpc('ops_end_session',[open.token!]);
 });
 it('impide que un empleado complete la tarea de otro',async()=>{
  await asUser(admin);
  const other=await rpc<string>('create_employee',['RT002','Empleado dos','Gasolinera','Pistero',40000000,'4321',0,'2026-02-01','201234567','dos@grt.com']);
  await rpc('ops_generate_tasks_for_date',[null]);
  const taskId=(await db.query<{id:string}>("select id from public.tasks where status in ('pending','in_progress','rejected') order by due_at limit 1")).rows[0]?.id;
  expect(taskId).toBeTruthy();
  await rpc('ops_assign_task',[taskId,employee]);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  const sessionB=await rpc<{ok:boolean;token:string}>('ops_start_session',['RT002','4321']);
  expect(sessionB.ok).toBe(true);
  expect((await rpc<{tasks:unknown[]}>('ops_list_my_tasks',[sessionB.token])).tasks).toHaveLength(0);
  expect((await rpc<{error:string}>('ops_complete_task',[sessionB.token,taskId,'No es mía',null])).error).toMatch(/no está asignada/i);
  await rpc('ops_end_session',[sessionB.token]);
  await asUser(admin);
  await rpc('delete_employee',[other,'RT002']);
 });
 it('bloquea el PIN del panel de tareas tras 10 intentos fallidos',async()=>{
  await asUser(admin);
  const locked=await rpc<string>('create_employee',['PINL','Empleado bloqueo','Gasolinera','Pistero',40000000,'2468',0,'2026-02-01','301234567','pinl@grt.com']);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  for(let i=0;i<10;i++){
   expect((await rpc<{error:string}>('ops_start_session',['PINL','0000'])).error).toMatch(/incorrecto/i);
  }
  expect((await rpc<{error:string}>('ops_start_session',['PINL','2468'])).error).toMatch(/bloqueado/i);
  await asUser(admin);
  await rpc('delete_employee',[locked,'PINL']);
 });
 it('asigna una bitácora, el empleado la guarda y otro empleado no la puede cerrar',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['control_pozos',employee,'2026-12-20',1080]);
  expect(bitId).toBeTruthy();
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  const session=await rpc<{ok:boolean;token:string}>('ops_start_session',['RT001','1234']);
  expect(session.ok).toBe(true);
  const listed=await rpc<{entries:{id:string;kind:string}[]}>('ops_list_my_bitacoras',[session.token]);
  expect(listed.entries.some(item=>item.id===bitId&&item.kind==='control_pozos')).toBe(true);
  const signature='data:image/png;base64,'+'A'.repeat(40);
  expect((await rpc<{error?:string}>('ops_save_bitacora',[session.token,bitId,{pozos:{}},null,true])).error).toMatch(/Firmá/);
  const saved=await rpc<{ok?:boolean;status?:string;error?:string}>('ops_save_bitacora',[session.token,bitId,{horaInicio:'06:00',horaFin:'14:00'},signature,false]);
  expect(saved).toMatchObject({ok:true,status:'in_progress'});
  const closed=await rpc<{ok?:boolean;status?:string}>('ops_save_bitacora',[session.token,bitId,{horaInicio:'06:00',horaFin:'14:00'},signature,true]);
  expect(closed).toMatchObject({ok:true,status:'completed'});
  await rpc('ops_end_session',[session.token]);
  await asUser(admin);
  const other=await rpc<string>('create_employee',['BIT2','Empleado bitácora','Gasolinera','Pistero',40000000,'4321',0,'2026-02-01','201234567','bit2@grt.com']);
  const otherId=await rpc<string>('ops_assign_bitacora',['quejas_denuncias',other,'2026-12-20',600]);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  const again=await rpc<{ok:boolean;token:string}>('ops_start_session',['RT001','1234']);
  expect((await rpc<{error?:string}>('ops_save_bitacora',[again.token,otherId,{motivo:'x'},signature,false])).error).toMatch(/no asignada/i);
  await rpc('ops_end_session',[again.token]);
  await asUser(kiosk);
  expect((await db.query('select * from public.bitacora_entries')).rows).toHaveLength(0);
  await asUser(admin);
  await rpc('ops_delete_bitacora',[bitId]);
  await rpc('delete_employee',[other,'BIT2']);
 });
 it('genera las bitácoras de una plantilla con nombre solo cuando hay empleado asignado',async()=>{
  await asUser(admin);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Cierre de tanques','once',1080,true,employee,['limpieza_tanques','control_pozos']]);
  expect(templateId).toBeTruthy();
  expect(await rpc<number>('ops_generate_bitacoras_for_date',['2026-12-21'])).toBe(2);
  expect(await rpc<number>('ops_generate_bitacoras_for_date',['2026-12-21'])).toBe(0);
  expect(await rpc<number>('ops_generate_bitacoras_for_date',['2026-12-22'])).toBe(0);
  const rows=(await db.query<{assigned_employee_id:string;kind:string}>('select assigned_employee_id,kind from public.bitacora_entries where template_id=$1 order by kind',[templateId])).rows;
  expect(rows).toEqual([
   {assigned_employee_id:employee,kind:'control_pozos'},
   {assigned_employee_id:employee,kind:'limpieza_tanques'},
  ]);
  const assigned=await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-23']);
  expect(assigned).toBe(2);
  await rpc('ops_delete_bitacora_template',[templateId,'Cierre de tanques']);
 });
 it('permite asignar la inspección semanal de surtidores',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_surtidores',employee,'2026-12-21',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Inspección semanal','weekly',1080,true,employee,['inspeccion_surtidores']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-23'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_surtidores'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Inspección semanal']);
 });
 it('permite asignar la inspección interna mensual de surtidores',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_interna_surtidores',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Inspección interna','monthly',1080,true,employee,['inspeccion_interna_surtidores']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_interna_surtidores'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Inspección interna']);
 });
 it('permite asignar el mantenimiento eventual de dispensadores',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['mantenimiento_dispensadores',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Mantenimiento de dispensadores','once',1080,true,employee,['mantenimiento_dispensadores']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'mantenimiento_dispensadores'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Mantenimiento de dispensadores']);
 });
 it('permite asignar la revisión mensual de extintores',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_extintores',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Revisión de extintores','monthly',1080,true,employee,['inspeccion_extintores']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_extintores'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Revisión de extintores']);
 });
 it('permite asignar la revisión mensual de lámparas de emergencia',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_lamparas',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Revisión de lámparas','monthly',1080,true,employee,['inspeccion_lamparas']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_lamparas'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Revisión de lámparas']);
 });
 it('permite asignar la inspección semanal de tanques',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_tanques',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Inspección de tanques','weekly',1080,true,employee,['inspeccion_tanques']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_tanques'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Inspección de tanques']);
 });
 it('permite asignar la inspección mensual de componentes internos de tanques',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['inspeccion_interna_tanques',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Inspección interna de tanques','monthly',1080,true,employee,['inspeccion_interna_tanques']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'inspeccion_interna_tanques'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Inspección interna de tanques']);
 });
 it('permite asignar el mantenimiento ocasional de tanques',async()=>{
  await asUser(admin);
  const bitId=await rpc<string>('ops_assign_bitacora',['mantenimiento_tanques',employee,'2026-12-28',1080]);
  expect(bitId).toBeTruthy();
  await rpc('ops_delete_bitacora',[bitId]);
  const templateId=await rpc<string>('ops_upsert_bitacora_template',[null,'Mantenimiento de tanques','once',1080,true,employee,['mantenimiento_tanques']]);
  expect(await rpc<number>('ops_assign_bitacora_template',[templateId,employee,'2026-12-28'])).toBe(1);
  const rows=(await db.query<{kind:string}>('select kind from public.bitacora_entries where template_id=$1',[templateId])).rows;
  expect(rows).toEqual([{kind:'mantenimiento_tanques'}]);
  await rpc('ops_delete_bitacora_template',[templateId,'Mantenimiento de tanques']);
 });
 it('permite editar y quitar de uso una bitácora del catálogo',async()=>{
  await asUser(admin);
  await rpc('ops_save_bitacora_catalog',['limpieza_trampas','Trampas de la estación','Eventos','Cuando se limpia','Control de empresa gestora y certificado.',false]);
  const row=(await db.query<{title:string;active:boolean}>("select title,active from public.bitacora_catalog where kind='limpieza_trampas'")).rows[0];
  expect(row).toEqual({title:'Trampas de la estación',active:false});
  await expect(rpc('ops_assign_bitacora',['limpieza_trampas',employee,'2026-12-28',1080])).rejects.toThrow(/fuera de uso/);
  await rpc('ops_save_bitacora_catalog',['limpieza_trampas','Limpieza de Trampas','Eventos','Evento','Control de empresa gestora, reciclaje y certificación.',true]);
  const restored=await rpc<string>('ops_assign_bitacora',['limpieza_trampas',employee,'2026-12-28',1080]);
  expect(restored).toBeTruthy();
  await rpc('ops_delete_bitacora',[restored]);
 });
 it('anónimo y kiosk no leen PII, fotos ni planilla',async()=>{
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub','',false);`);
  await expect(db.query('select * from public.employees')).rejects.toThrow();
  await expect(db.query('select * from public.employee_secrets')).rejects.toThrow();
  await expect(db.query('select * from public.payroll_items')).rejects.toThrow();
  await expect(db.query('select * from public.punch_photos')).rejects.toThrow();
  await expect(db.query('select * from public.ops_sessions')).rejects.toThrow();
  await asUser(kiosk);
  expect((await db.query('select * from public.punch_photos')).rows).toHaveLength(0);
  expect((await db.query('select * from public.task_evidence')).rows).toHaveLength(0);
  expect((await db.query('select * from public.employees')).rows).toHaveLength(0);
 });
 it('crea empleado por horas, exige tarifa y no aplica CCSS en planilla',async()=>{
  await asUser(admin);
  await expect(rpc('create_employee',[
   'LIM0','Sin tarifa','Gasolinera','Limpieza',0,'5555',0,'2026-01-15','401234567','lim0@grt.com',243.36,true,true,0,
  ])).rejects.toThrow(/precio por hora/i);

  const hourlyId=await rpc<string>('create_employee',[
   'LIM1','Ana Limpieza','Gasolinera','Limpieza',0,'9999',0,'2026-01-15','401234568','lim1@grt.com',243.36,true,true,150000,
  ]);
  const emp=(await db.query<{
   pay_by_hours:boolean;hourly_rate_cents:string|number;monthly_salary_cents:string|number;exempt_from_ccss:boolean;vacation_balance:string;
  }>('select pay_by_hours,hourly_rate_cents,monthly_salary_cents,exempt_from_ccss,vacation_balance from public.employees where id=$1',[hourlyId])).rows[0];
  expect(emp.pay_by_hours).toBe(true);
  expect(Number(emp.hourly_rate_cents)).toBe(150000);
  expect(Number(emp.monthly_salary_cents)).toBe(0);
  expect(emp.exempt_from_ccss).toBe(true);
  expect(Number(emp.vacation_balance)).toBe(0);

  await db.exec('reset role');
  // Cerrar sesiones abiertas de otros tests para no bloquear sync de planilla
  await db.query(`update public.attendance_sessions set ended_at=started_at + interval '8 hours' where ended_at is null`);
  await db.query(
   `insert into public.attendance_sessions(employee_id,started_at,ended_at)
    values($1,'2026-07-03 08:00-06','2026-07-03 12:00-06')`,
   [hourlyId]
  );

  await asUser(admin);
  const run=await rpc<string>('create_payroll_fortnight',['2026-07-01',1,'Gasolinera']);
  const item=(await db.query<{
   pay_by_hours:boolean;ordinary_hours:string;base_cents:string|number;ccss_cents:string|number;hourly_rate_cents:string|number;exempt_from_ccss:boolean;
  }>(`select pay_by_hours,ordinary_hours,base_cents,ccss_cents,hourly_rate_cents,exempt_from_ccss
      from public.payroll_items where run_id=$1 and employee_id=$2`,[run,hourlyId])).rows[0];

  expect(item.pay_by_hours).toBe(true);
  expect(item.exempt_from_ccss).toBe(true);
  expect(Number(item.hourly_rate_cents)).toBe(150000);
  expect(Number(item.ordinary_hours)).toBe(4);
  expect(Number(item.base_cents)).toBe(600000); // 4 h × ₡1,500
  expect(Number(item.ccss_cents)).toBe(0);

  await rpc('delete_employee',[hourlyId,'LIM1']);
 });
 it('rebaja ausencias injustificadas aprobadas de la quincena',async()=>{
  await asUser(admin);
  const emp=await rpc<string>('create_employee',['AUS1','Empleado ausente','Transporte','Chofer',60840000,'1234',0,'2026-01-15','501234567','aus1@grt.com']);
  const hourly=await rpc<string>('create_employee',['AUS2','Empleado horas','Transporte','Chofer',0,'1234',0,'2026-01-15','501234568','aus2@grt.com',243.36,true,true,150000]);
  const add=async(who:string,from:string,to:string,days:number)=>(await db.query<{id:string}>(`insert into public.absences(employee_id,kind,starts_on,ends_on,unpaid_days) values($1,'unjustified',$2,$3,$4) returning id`,[who,from,to,days])).rows[0].id;
  const item=async(run:string,who=emp)=>{
   const r=(await db.query<Record<string,string|boolean>>('select id,base_cents,absence_days,absence_deduction_cents,ccss_cents,net_cents,reviewed from public.payroll_items where run_id=$1 and employee_id=$2',[run,who])).rows[0];
   return {id:String(r.id),base:Number(r.base_cents),days:Number(r.absence_days),cut:Number(r.absence_deduction_cents),ccss:Number(r.ccss_cents),net:Number(r.net_cents),reviewed:r.reviewed};
  };
  await expect(add(emp,'2026-06-14','2026-06-15',2)).rejects.toThrow(/dos quincenas/);
  await expect(add(emp,'2026-06-29','2026-06-30',2)).rejects.toThrow(/dos quincenas/);
  await expect(add(emp,'2026-06-10','2026-06-10',2)).rejects.toThrow();
  // Aprobada antes de crear la quincena (incluye el último día del mes anterior).
  const first=await add(emp,'2026-05-31','2026-06-01',2);
  await rpc('review_absence',[first,'approved']);
  await rpc('review_absence',[await add(hourly,'2026-06-02','2026-06-02',1),'approved']);
  const run=await rpc<string>('create_payroll_fortnight',['2026-06-01',1,'Transporte']);
  const full=30420000,day=2000000;
  const ccss=(b:number)=>Math.round(b*0.1083);
  expect(await item(run)).toMatchObject({base:full-2*day,days:2,cut:2*day,ccss:ccss(full-2*day),net:full-2*day-ccss(full-2*day)});
  expect(await item(run,hourly)).toMatchObject({base:0,cut:0});
  const {id}=await item(run);
  await rpc('update_payroll_item',[id,0,0,0,0,0,0,'Revisado',true]);
  await rpc('update_payroll_item',[(await item(run,hourly)).id,0,0,0,0,0,0,'Revisado',true]);
  await rpc('sync_payroll_ot_from_attendance',[run]);
  expect((await item(run)).base).toBe(full-2*day);
  const second=await add(emp,'2026-06-05','2026-06-05',0.5);
  await expect(rpc('close_payroll',[run])).rejects.toThrow(/injustificadas pendientes/);
  await rpc('review_absence',[second,'approved']);
  expect(await item(run)).toMatchObject({base:full-2.5*day,days:2.5,reviewed:false});
  await asUser(outsider);
  await expect(rpc('cancel_unjustified_absence',[second])).rejects.toThrow();
  await asUser(admin);
  await rpc('cancel_unjustified_absence',[second]);
  expect(await item(run)).toMatchObject({base:full-2*day,days:2,cut:2*day});
  await rpc('update_payroll_item',[id,0,0,0,0,0,0,'Revisado',true]);
  await rpc('close_payroll',[run]);
  await expect(add(emp,'2026-06-08','2026-06-08',1)).rejects.toThrow(/cerrada/);
  await expect(rpc('cancel_unjustified_absence',[first])).rejects.toThrow(/cerrada/);
  // El rebajo nunca supera el adelanto.
  await rpc('review_absence',[await add(emp,'2026-07-15','2026-07-30',16),'approved']);
  const run2=await rpc<string>('create_payroll_fortnight',['2026-07-01',2,'Transporte']);
  expect(await item(run2)).toMatchObject({base:0,cut:full,ccss:0,net:0});
  await rpc('delete_employee',[emp,'AUS1']);
  await rpc('delete_employee',[hourly,'AUS2']);
 });
 it('kiosk reporta presencia del reloj y solo el admin la consulta',async()=>{
  await asUser(kiosk);
  expect(await rpc<{ok:boolean}>('report_kiosk_presence',['tablet-test-01',2,'Reloj marcación','UA-test'])).toMatchObject({ok:true});
  await asUser(admin);
  const list=await rpc<{ok:boolean;any_online:boolean;devices:{device_id:string;queue_pending:number;online:boolean}[]}>('list_kiosk_presence',[90]);
  expect(list.ok).toBe(true);
  expect(list.any_online).toBe(true);
  expect(list.devices.some(d=>d.device_id==='tablet-test-01'&&d.queue_pending===2&&d.online)).toBe(true);
  expect(await rpc<{ok:boolean}>('report_kiosk_presence',['tablet-from-admin',0])).toMatchObject({ok:false});
  await asUser(outsider);
  expect(await rpc<{ok:boolean}>('list_kiosk_presence',[90])).toMatchObject({ok:false});
 });
 it('acumula vacaciones una sola vez al mes, recupera meses pendientes y detiene al desactivar',async()=>{
  await asUser(admin);
  const id=await rpc<string>('create_employee',['VAC1','Vacaciones prueba','Gasolinera','Pistero',40000000,'2468',8,'2026-01-01','301234567','vac1@grt.com']);
  const fresh=(await db.query<{vacation_balance:string;vacation_initial_balance:string;vacation_accrual_start_date:string|Date}>('select vacation_balance,vacation_initial_balance,vacation_accrual_start_date from public.employees where id=$1',[id])).rows[0];
  expect(Number(fresh.vacation_balance)).toBe(8);
  expect(Number(fresh.vacation_initial_balance)).toBe(8);
  const start=typeof fresh.vacation_accrual_start_date==='string'?fresh.vacation_accrual_start_date.slice(0,10):fresh.vacation_accrual_start_date.toISOString().slice(0,10);
  expect(start).toBe('2027-01-01');
  await db.exec('reset role');
  await db.query(`update public.employees set vacation_accrual_start_date='2026-01-01', vacation_period_start_date='2026-01-01' where id=$1`,[id]);
  await asUser(admin);
  await rpc('accrue_vacation_balances',['2026-01-15']);
  const midMonth=(await db.query<{vacation_balance:string;vacation_computable_days:number}>('select vacation_balance,vacation_computable_days from public.employees where id=$1',[id])).rows[0];
  expect(midMonth.vacation_computable_days).toBe(0);
  expect(Number(midMonth.vacation_balance)).toBe(8);
  const first=await rpc<{days:number}>('accrue_vacation_balances',['2026-01-31']);
  expect(first.days).toBeGreaterThanOrEqual(31);
  const afterJan=(await db.query<{vacation_balance:string;vacation_computable_days:number;vacation_legal_days:string}>('select vacation_balance,vacation_computable_days,vacation_legal_days from public.employees where id=$1',[id])).rows[0];
  expect(afterJan.vacation_computable_days).toBe(31);
  expect(Number(afterJan.vacation_balance)).toBeCloseTo(8+31*12/350,6);
  expect(Number(afterJan.vacation_legal_days)).toBe(0);
  await rpc('accrue_vacation_balances',['2026-01-31']);
  const again=(await db.query<{vacation_balance:string;vacation_computable_days:number}>('select vacation_balance,vacation_computable_days from public.employees where id=$1',[id])).rows[0];
  expect(again.vacation_computable_days).toBe(31);
  expect(Number(again.vacation_balance)).toBe(Number(afterJan.vacation_balance));
  await rpc('accrue_vacation_balances',['2026-03-31']);
  const after90=(await db.query<{vacation_balance:string;vacation_computable_days:number}>('select vacation_balance,vacation_computable_days from public.employees where id=$1',[id])).rows[0];
  expect(after90.vacation_computable_days).toBe(90);
  expect(Number(after90.vacation_balance)).toBeCloseTo(8+90*12/350,6);
  await rpc('set_employee_active',[id,false]);
  const stopped=(await db.query<{vacation_auto_accrual:boolean;vacation_settlement_days:string;vacation_balance:string;vacation_computable_days:number;active:boolean}>('select vacation_auto_accrual,vacation_settlement_days,vacation_balance,vacation_computable_days,active from public.employees where id=$1',[id])).rows[0];
  expect(stopped.active).toBe(false);
  expect(stopped.vacation_auto_accrual).toBe(false);
  expect(stopped.vacation_computable_days).toBeGreaterThanOrEqual(90);
  expect(Number(stopped.vacation_settlement_days)).toBeCloseTo(Number(stopped.vacation_balance),8);
  await rpc('accrue_vacation_balances',['2026-04-10']);
  expect((await db.query<{vacation_computable_days:number}>('select vacation_computable_days from public.employees where id=$1',[id])).rows[0].vacation_computable_days).toBe(stopped.vacation_computable_days);
  await asUser(kiosk);
  await expect(rpc('accrue_vacation_balances',['2026-04-10'])).rejects.toThrow();
  await asUser(admin);
  await rpc('delete_employee',[id,'VAC1']);
 });
 it('anular vacaciones aprobadas restaura el saldo',async()=>{
  await asUser(admin);
  const id=await rpc<string>('create_employee',['VAC2','Vacaciones anular','Supermercado','Cajero',40000000,'1357',10,'2026-01-01','301234568','vac2@grt.com']);
  const absence=(await db.query<{id:string}>(`insert into public.absences(employee_id,kind,starts_on,ends_on,vacation_days) values($1,'vacation','2026-06-01','2026-06-02',2) returning id`,[id])).rows[0];
  await rpc('review_absence',[absence.id,'approved']);
  expect(Number((await db.query<{vacation_balance:string}>('select vacation_balance from public.employees where id=$1',[id])).rows[0].vacation_balance)).toBe(8);
  await rpc('cancel_vacation_absence',[absence.id]);
  expect(Number((await db.query<{vacation_balance:string}>('select vacation_balance from public.employees where id=$1',[id])).rows[0].vacation_balance)).toBe(10);
  expect((await db.query<{status:string}>('select status from public.absences where id=$1',[absence.id])).rows[0].status).toBe('cancelled');
  await expect(rpc('cancel_vacation_absence',[absence.id])).rejects.toThrow();
  await rpc('delete_employee',[id,'VAC2']);
 });
 it('elimina un empleado con todo su historial solo con el código correcto',async()=>{await asUser(outsider);await expect(rpc('delete_employee',[employee,'RT001'])).rejects.toThrow();await asUser(admin);await expect(rpc('delete_employee',[employee,'RT999'])).rejects.toThrow(/no coincide/);await rpc('delete_employee',[employee,'RT001']);await db.exec('reset role');for(const t of ['employees','employee_secrets','attendance_sessions','attendance_events','shifts','absences','payroll_items','task_evidence','ops_sessions'])expect((await db.query(`select 1 from public.${t} where ${t==='employees'?'id':'employee_id'}=$1`,[employee])).rows).toHaveLength(0);expect((await db.query('select 1 from public.punch_photos')).rows).toHaveLength(0);expect((await db.query('select 1 from public.incidents where reported_by_employee_id=$1',[employee])).rows).toHaveLength(0);expect((await db.query(`select 1 from public.audit_log where table_name='employees' and operation='DELETE' and record_id=$1`,[employee])).rows).toHaveLength(1);});
 it('limita intentos fallidos sin revertir el contador',async()=>{await asUser(kiosk);for(let i=0;i<10;i++)await rpc('register_punch',['RT001','0000','entry',crypto.randomUUID()]);expect((await rpc<{error:string}>('register_punch',['RT001','1234','entry',crypto.randomUUID()])).error).toContain('bloqueada');});
});
