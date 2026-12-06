// Utilidades compartidas por las pruebas JS: lectura de cases.json y de fixtures.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { convert, convertMomwireApi } from "../../js/src/converter.mjs";

export const TESTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// latin-1 como en Python: cada byte es un carácter; en el navegador el equivalente
// es TextDecoder("latin1") o el texto ya leído por el ejecutor.
export const leerLatin1 = (rel) => readFileSync(path.join(TESTS, rel)).toString("latin1");
export const leerJson = (rel) => JSON.parse(readFileSync(path.join(TESTS, rel), "utf8"));

export function cargarCasos() {
  const c = leerJson("cases.json");
  return { savedAt: c.savedAt, cases: c.cases };
}

export function ejecutarCaso(caso, savedAt) {
  const entrada = path.basename(caso.input);
  if (caso.engine === "momwire-api-3") {
    return convertMomwireApi(leerJson(caso.model), leerJson(caso.input), entrada, {
      reference: caso.reference ?? null, z0: caso.z0 ?? null, savedAt,
      engineMeta: caso.meta ? leerJson(caso.meta) : null,
    });
  }
  return convert(leerLatin1(caso.input), caso.engine, entrada, {
    reference: caso.reference ?? null,
    z0: caso.z0 ?? 50,
    savedAt,
    sourceText: caso.deck ? leerLatin1(caso.deck) : "",
    engineMeta: caso.meta ? leerJson(caso.meta) : null,
  });
}

// Igualdad estructural de JSON que trata -0 y 0 como iguales (Python escribe -0.0).
export function mismoJson(a, b, ruta = "$") {
  if (typeof a === "number" && typeof b === "number") {
    if (a !== b) throw new Error(`${ruta}: ${a} != ${b}`);
    return;
  }
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    if (a !== b) throw new Error(`${ruta}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) throw new Error(`${ruta}: tipo distinto`);
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (JSON.stringify(ka) !== JSON.stringify(kb)) throw new Error(`${ruta}: claves distintas ${ka} vs ${kb}`);
  for (const k of ka) mismoJson(a[k], b[k], `${ruta}.${k}`);
}
