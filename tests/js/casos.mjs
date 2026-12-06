// Utilidades compartidas por las pruebas JS: lectura de cases.json y de fixtures.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { convert, convertMomwireApi } from "../../js/src/converter.mjs";

export const TESTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// latin-1 como en Python: cada byte es un carácter; en el navegador el equivalente
// es TextDecoder("latin1") o el texto ya leído por el ejecutor.
export const leerLatin1 = (rel) => readFileSync(path.join(TESTS, rel)).toString("latin1");
export const leerJson = (rel) => {
  const b = readFileSync(path.join(TESTS, rel));
  return JSON.parse((rel.endsWith(".gz") ? gunzipSync(b) : b).toString("utf8")); // .gz: resultados reales de Momwire
};

// Copia de obj con operaciones {ruta, valor | borrar}; "*" recorre todos los elementos de una lista (ver make_golden.py).
export function mutar(obj, operaciones = []) {
  const aplicar = (nodo, ruta, op) => {
    const k = ruta[0];
    const claves = k === "*" ? nodo.map((_, i) => i) : [k];
    // al borrar elementos de una lista se recorre de atrás hacia delante para no desplazar índices
    for (const c of (op.borrar && ruta.length === 1 ? claves.slice().reverse() : claves)) {
      if (ruta.length === 1) {
        if (op.borrar) { if (Array.isArray(nodo)) nodo.splice(c, 1); else delete nodo[c]; } else nodo[c] = op.valor;
      } else aplicar(nodo[c], ruta.slice(1), op);
    }
  };
  const copia = JSON.parse(JSON.stringify(obj));
  for (const op of operaciones) aplicar(copia, op.ruta, op);
  return copia;
}

export function cargarCasos() {
  const c = leerJson("cases.json");
  return { savedAt: c.savedAt, cases: c.cases };
}

export function ejecutarCaso(caso, savedAt) {
  const entrada = path.basename(caso.input);
  if (caso.engine === "momwire-api-3") {
    const mut = caso.mutar || {};
    return convertMomwireApi(mutar(leerJson(caso.model), mut.modelo), mutar(leerJson(caso.input), mut.resultados), entrada, {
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
