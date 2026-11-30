-- Feriados CR restante 2026 + 2027 (nombre + tipo en el texto para la UI).
-- upsert: si ya existe la fecha, actualiza el nombre.
begin;

insert into public.holidays (holiday_date, name, updated_at) values
  ('2026-12-01', 'Abolición del Ejército (no obligatorio)', now()),
  ('2026-12-25', 'Navidad (obligatorio)', now()),
  ('2027-01-01', 'Año Nuevo (obligatorio)', now()),
  ('2027-03-25', 'Jueves Santo (obligatorio)', now()),
  ('2027-03-26', 'Viernes Santo (obligatorio)', now()),
  ('2027-04-11', 'Juan Santamaría (obligatorio)', now()),
  ('2027-05-01', 'Día del Trabajo (obligatorio)', now()),
  ('2027-07-25', 'Anexión del Partido de Nicoya (obligatorio)', now()),
  ('2027-08-02', 'Virgen de los Ángeles (no obligatorio)', now()),
  ('2027-08-15', 'Día de la Madre (obligatorio)', now()),
  ('2027-08-31', 'Persona Negra y Cultura Afrocostarricense (no obligatorio)', now()),
  ('2027-09-15', 'Independencia (obligatorio)', now()),
  ('2027-12-01', 'Abolición del Ejército (no obligatorio)', now()),
  ('2027-12-25', 'Navidad (obligatorio)', now())
on conflict (holiday_date) do update set
  name = excluded.name,
  updated_at = now();

commit;
