from pathlib import Path

files = {
  Path(r"src/app/admin/planilla/[id]/reporte/page.tsx"): (
"""  const extras=Number(i.ot_amount_cents??0)
   +Number(i.double_amount_cents??0)
   +Number(i.holiday_ot_amount_cents??0)
   +Number(i.other_pay_cents??0);""",
"""  const extras=Number(i.ot_amount_cents??0)
   +Number(i.ot_double_amount_cents??0)
   +Number(i.ot_triple_amount_cents??0)
   +Number(i.double_amount_cents??0)
   +Number(i.holiday_ot_amount_cents??0)
   +Number(i.other_pay_cents??0);""",
  ),
}

# historial page
hp = Path(r"src/app/admin/planilla/historial/page.tsx")
hc = hp.read_text(encoding="utf-8")
old_h = """      const extras=r.ot_amount_cents
       +r.double_amount_cents
       +r.holiday_ot_amount_cents"""
if old_h in hc:
    hc = hc.replace(old_h, """      const extras=r.ot_amount_cents
       +r.ot_double_amount_cents
       +r.ot_triple_amount_cents
       +r.double_amount_cents
       +r.holiday_ot_amount_cents""")
    hp.write_text(hc, encoding="utf-8")
    print("historial page ok")
else:
    print("historial page pattern missing or done")

for path,(old,new) in files.items():
    t = path.read_text(encoding="utf-8")
    if "ot_double_amount_cents??0" in t:
        print(path, "already")
        continue
    if old not in t:
        print(path, "MISSING")
        continue
    path.write_text(t.replace(old,new), encoding="utf-8")
    print(path, "ok")

# api reportes
api = Path(r"src/app/api/reportes/[id]/route.ts")
ac = api.read_text(encoding="utf-8")
if "ot_double" not in ac:
    # extend header and row mapping carefully
    ac = ac.replace(
        '["Código","Empleado","Adelanto CRC","Valor hora","Horas extra","Monto extra","Horas ordinarias feriado","Recargo/pago feriado","Horas extra feriado","Monto extra feriado 3x","Otros pagos","CCSS","Faltantes","Facturas","Otras deducciones","Neto CRC","Detalle"]',
        '["Código","Empleado","Adelanto CRC","Valor hora","Horas simples","Monto simples","Horas dobles","Monto dobles","Horas triples","Monto triples","Horas ordinarias feriado","Recargo/pago feriado","Horas extra feriado","Monto extra feriado 3x","Otros pagos","CCSS","Faltantes","Facturas","Otras deducciones","Neto CRC","Detalle"]',
    )
    # find row mapping - read around ot_hours
    print("api header updated" if "Horas dobles" in ac else "api header fail")
    api.write_text(ac, encoding="utf-8")
