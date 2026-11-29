// Ejecuta todos los casos de tests/cases.json con la implementación JS y escribe
// el resultado en el archivo indicado (lo usa la prueba de equivalencia de Python).
import { writeFileSync } from "node:fs";
import { cargarCasos, ejecutarCaso } from "./casos.mjs";

const salida = process.argv[2];
if (!salida) { console.error("uso: node ejecutar_casos.mjs salida.json"); process.exit(2); }
const { savedAt, cases } = cargarCasos();
const res = {};
for (const caso of cases) {
  try { res[caso.id] = { ok: true, data: ejecutarCaso(caso, savedAt) }; }
  catch (e) { res[caso.id] = { ok: false, error: e.message }; }
}
writeFileSync(salida, JSON.stringify(res), "utf8");
