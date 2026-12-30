import path from "node:path";

/** Solo servidor. Rutas literales para que el empaquetado incluya únicamente estos PDF. */
export const MANUAL_FILES:Record<string,string>={
 "manual-operativo":path.join(process.cwd(),"docs","manuales","manual-operativo.pdf"),
 "incapacidades":path.join(process.cwd(),"docs","manual-incapacidades","manual-incapacidades.pdf"),
 "corte-quincenal":path.join(process.cwd(),"docs","manuales","corte-quincenal.pdf"),
};
