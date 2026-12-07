// Adaptador de la API directa de Momwire (salida momwire-api-3) al contrato de NEC2CG.
// Port exacto de converters/momwire_api.py (referencia). Lee la entrada del modelo Y los resultados; ver el docstring de Python.
import { deckCards } from "./deck.mjs";

export const GAIN_FLOOR_DB = -200;
export const SCHEMA = "momwire-api-3";
const UNMAPPED = ["insulation_radius", "insulation_eps_r", "insulation_loss_tangent", "distributed_rlc", "junctions", "extended_kernel"];

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isNum = (x) => typeof x === "number" && Number.isFinite(x);

// Número en texto sin notación científica y sin ceros sobrantes; idéntico a fmt() de Python.
export function fmt(x) {
  if (!isNum(x)) throw new Error("Valor numérico inválido en la entrada");
  if (x === 0) return "0";
  let s = String(Math.abs(x));
  const sign = x < 0 ? "-" : "";
  if (s.includes("e")) {
    const [mant, exp] = s.split("e");
    const dot = mant.indexOf(".");
    const ip = dot < 0 ? mant : mant.slice(0, dot);
    const fp = dot < 0 ? "" : mant.slice(dot + 1);
    const digits = ip + fp;
    const point = ip.length + parseInt(exp, 10);
    if (point <= 0) s = "0." + "0".repeat(-point) + digits;
    else if (point >= digits.length) s = digits + "0".repeat(point - digits.length);
    else s = digits.slice(0, point) + "." + digits.slice(point);
  }
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return sign + s;
}

function numbers(value, what) {
  if (!Array.isArray(value) || !value.length) throw new Error(what + " debe ser una lista no vacía");
  if (!value.every(isNum)) throw new Error(what + " contiene valores no numéricos");
  return value.slice();
}

const close = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1.0);

function uniform(values) {
  let step = values.length > 1 ? values[1] - values[0] : 0;
  step = Number(step.toPrecision(12)); // igual a float("%.12g") de Python
  if (values.every((v, i) => close(v, values[0] + i * step))) return [values[0], step];
  return null;
}

function gain(v) {
  if (!isNum(v)) throw new Error("Ganancia no numérica en los resultados");
  return v <= GAIN_FLOOR_DB ? null : v;
}

function groundOf(model) {
  let g = model.ground;
  if (g === undefined || g === null) g = { kind: "free" };
  if (!isObj(g)) throw new Error("ground de la entrada debe ser un objeto");
  const kind = g.kind === undefined ? "free" : g.kind;
  if (kind === "reflection" || kind === "sommerfeld") {
    for (const k of ["eps_r", "sigma"]) {
      if (!isNum(g[k])) throw new Error("ground." + k + " de la entrada es obligatorio para suelo " + kind);
    }
  } else if (kind !== "free" && kind !== "pec") {
    throw new Error("Tipo de suelo no reconocido: " + String(kind));
  }
  return [kind, g];
}

function feedZ(model) {
  const iw = model.feed_wire_index, s = model.feed_arclength;
  if (iw === undefined || iw === null || s === undefined || s === null) return null;
  const wires = model.wires;
  if (!isNum(iw) || !isNum(s) || !Number.isInteger(iw) || !(iw >= 0 && iw < wires.length)) {
    throw new Error("feed_wire_index o feed_arclength inválido");
  }
  const pts = wires[iw];
  let done = 0.0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (s <= done + length || i === pts.length - 2) {
      if (s > done + length + 1e-9 * Math.max(length, 1.0) || s < -1e-9) throw new Error("feed_arclength fuera del hilo de alimentación");
      if (length === 0) return a[2];
      return a[2] + (Math.min(Math.max(s - done, 0.0), length) / length) * dz;
    }
    done += length;
  }
  throw new Error("feed_arclength fuera del hilo de alimentación");
}

export function geometry(model, kind) {
  const wires = model.wires;
  if (!Array.isArray(wires) || !wires.length) throw new Error("wires de la entrada debe ser una lista no vacía");
  const zs = [];
  for (const w of wires) {
    if (!Array.isArray(w) || w.length < 2) throw new Error("Cada hilo de la entrada necesita al menos dos puntos");
    for (const p of w) {
      if (!Array.isArray(p) || p.length !== 3 || !p.every(isNum)) throw new Error("Punto de hilo inválido en la entrada");
      zs.push(p[2]);
    }
  }
  const above = kind !== "free";
  return {
    referencePlaneZ_M: above ? 0.0 : null, minimumWireZ_M: Math.min(...zs), maximumWireZ_M: Math.max(...zs),
    feedpointZ_M: feedZ(model), heightsAreAboveGroundPlane: above ? true : null,
    referenceDefinition: above ? "Plano de suelo en z = 0 (API directa de Momwire)"
      : "Espacio libre: sin plano de referencia (API directa de Momwire)",
  };
}

// null si no hay conductividad; [true, s] con un valor para todos los hilos; [false, [s|null, ...]] por hilo.
function sigmas(model) {
  const s = model.wire_conductivity;
  if (s === undefined || s === null) return null;
  if (Array.isArray(s)) {
    if (!Array.isArray(model.wires) || s.length !== model.wires.length) throw new Error("wire_conductivity debe tener un valor por hilo");
    if (s.some((x) => x !== null && !isNum(x))) throw new Error("Valor numérico inválido en la entrada");
    return [false, s.slice()];
  }
  if (!isNum(s)) throw new Error("Valor numérico inválido en la entrada");
  return [true, s];
}

function uniformSigma(sig) {
  if (sig[0]) return sig[1];
  const v = sig[1];
  return v.length && v[0] !== null && v.every((x) => x === v[0]) ? v[0] : null;
}

function ldLines(model) {
  const sig = sigmas(model);
  if (sig === null) return [];
  const u = uniformSigma(sig);
  if (u !== null) return ["LD 5 0 0 0 " + fmt(u)];
  return sig[1].flatMap((x, i) => (x === null ? [] : [`LD 5 ${i + 1} 0 0 ${fmt(x)}`]));
}

function syntheticDeck(model, result, kind, ground) {
  const f = numbers(model.frequencies_mhz, "frequencies_mhz");
  const lines = [];
  const u = uniform(f);
  if (u) lines.push(`FR 0 ${f.length} 0 0 ${fmt(u[0])} ${fmt(u[1])}`);
  else for (const x of f) lines.push(`FR 0 1 0 0 ${fmt(x)} 0`);
  if (kind === "free") lines.push("GN -1");
  else if (kind === "pec") lines.push("GN 1 0 0 0 0 0");
  else if (kind === "reflection") lines.push(`GN 0 0 0 0 ${fmt(ground.eps_r)} ${fmt(ground.sigma)}`);
  else if (kind === "sommerfeld") lines.push(`GN 2 0 0 0 ${fmt(ground.eps_r)} ${fmt(ground.sigma)}`);
  lines.push(...ldLines(model));
  const th = numbers(result.theta_deg, "theta_deg"), ph = numbers(result.phi_deg, "phi_deg");
  const ut = uniform(th), up = uniform(ph);
  if (ut && up) lines.push(`RP 0 ${th.length} ${ph.length} 1000 ${fmt(ut[0])} ${fmt(up[0])} ${fmt(ut[1])} ${fmt(up[1])}`);
  return lines.join("\n") + "\n";
}

function groundDescription(kind, ground) {
  if (kind === "free") return "Espacio libre (momwire-api-3: ground.kind = free)";
  if (kind === "pec") return "Plano conductor perfecto en z = 0 (momwire-api-3: ground.kind = pec)";
  const name = kind === "reflection" ? "coeficiente de reflexión" : "solución de Sommerfeld";
  return `Suelo finito, ${name}; εr = ${fmt(ground.eps_r)}, σ = ${fmt(ground.sigma)} S/m (momwire-api-3: ground.kind = ${kind})`;
}

const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// [bloques por frecuencia, datos de la entrada] con el mismo formato que nec.parse.
export function parse(model, result) {
  if (!isObj(model)) throw new Error("La entrada de Momwire debe ser un objeto JSON");
  if (!isObj(result) || result.schema !== SCHEMA) throw new Error("Los resultados deben ser un JSON " + SCHEMA);
  const [kind, ground] = groundOf(model);
  if (result.ground !== kind) {
    throw new Error(`El suelo de la entrada (${kind}) no coincide con el de los resultados (${typeof result.ground === "string" ? result.ground : "ausente"})`);
  }
  const freqs = numbers(model.frequencies_mhz, "frequencies_mhz");
  const rows = result.results;
  if (!Array.isArray(rows) || !rows.length) throw new Error("Los resultados no contienen frecuencias");
  const got = rows.map((r) => (isObj(r) ? r.frequency_mhz : null));
  if (got.length !== freqs.length || got.some((g, i) => !isNum(g) || !close(g, freqs[i]))) {
    throw new Error("Las frecuencias de la entrada y de los resultados no coinciden");
  }
  const theta = numbers(result.theta_deg, "theta_deg");
  const phi = numbers(result.phi_deg, "phi_deg");
  for (const [key, grid] of [["theta_deg", theta], ["phi_deg", phi]]) {
    if (Object.hasOwn(model, key) && !sameList(numbers(model[key], key), grid)) {
      throw new Error(`${key} de la entrada y de los resultados no coinciden`);
    }
  }
  const hasPattern = rows.map((r) => isObj(r) && r.gain_dbi !== undefined && r.gain_dbi !== null);
  if (hasPattern.some(Boolean) && !hasPattern.every(Boolean)) throw new Error("Solo algunas frecuencias traen patrón; no se completa");
  const blocks = [];
  rows.forEach((r, n) => {
    if (!isObj(r)) throw new Error("Fila de resultados inválida");
    const z = [r.r_ohm, r.x_ohm];
    if (!z.every(isNum)) throw new Error("Impedancia no finita");
    const pin = r.input_power_w;
    const power = {};
    if (pin !== undefined && pin !== null) {
      if (!isNum(pin)) throw new Error("Potencia de entrada no finita");
      power.inputPowerW = pin;
    }
    const points = [];
    if (hasPattern[0]) {
      const comp = {};
      for (const key of ["gain_dbi", "gain_theta_dbi", "gain_phi_dbi"]) {
        const m = r[key];
        if (m === undefined || m === null) { comp[key] = null; continue; }
        if (!Array.isArray(m) || m.length !== theta.length || m.some((row) => !Array.isArray(row) || row.length !== phi.length)) {
          throw new Error(key + " no coincide con la malla theta_deg x phi_deg");
        }
        comp[key] = m;
      }
      for (let j = 0; j < phi.length; j++) {
        for (let i = 0; i < theta.length; i++) {
          points.push({ thetaDeg: theta[i], phiDeg: phi[j], gainDb: gain(comp.gain_dbi[i][j]),
            verticalDb: comp.gain_theta_dbi === null ? null : gain(comp.gain_theta_dbi[i][j]),
            horizontalDb: comp.gain_phi_dbi === null ? null : gain(comp.gain_phi_dbi[i][j]),
            axialRatio: null, tiltDeg: null, polarizationSense: null });
        }
      }
    }
    blocks.push({ frequency: freqs[n], impedance: [z[0], z[1]], points, power, environment: groundDescription(kind, ground) });
  });
  return [blocks, { kind, ground, deck: syntheticDeck(model, result, kind, ground) }];
}

const present = (v) => v !== undefined && v !== null && v !== false && !(Array.isArray(v) && v.length === 0);

export function canonJson(v) {
  if (v === null) return "null";
  if (v === true) return "true";
  if (v === false) return "false";
  if (typeof v === "number") return fmt(v);
  if (typeof v === "string") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonJson).join(",") + "]";
  if (isObj(v)) return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonJson(v[k])).join(",") + "}";
  throw new Error("Valor no serializable en la entrada");
}

export const sourceText = (model) => canonJson(model);

// Momwire repite el mismo aviso en cada frecuencia («13 MHz: texto»): se agrupa por texto, en orden de aparición.
function groupAdvisories(adv) {
  const order = [];
  const freqs = new Map();
  for (const raw of adv) {
    const a = typeof raw === "string" ? raw : canonJson(raw);
    const m = /^(\S+) MHz: ([\s\S]*)$/.exec(a);
    const text = m ? m[2] : a;
    if (!freqs.has(text)) { freqs.set(text, []); order.push(text); }
    if (m) freqs.get(text).push(m[1]);
  }
  return order.map((text) => {
    const f = freqs.get(text);
    if (!f.length) return text;
    if (f.length === 1) return `${text} (${f[0]} MHz)`;
    return `${text} (${f.length} frecuencias, de ${f[0]} a ${f[f.length - 1]} MHz)`;
  });
}

export function notes(model, result, blocks) {
  const parts = ["Conversión desde momwire-api-3 (entrada y resultados). Ganancia nula (-200 dB) guardada como null; lo que la salida no informa queda nulo."];
  const nulls = blocks.reduce((n, b) => n + b.points.filter((p) => p.gainDb === null).length, 0);
  if (nulls) parts.push(`Puntos con ganancia nula: ${nulls}.`);
  const adv = result.advisories;
  if (Array.isArray(adv) && adv.length) parts.push("Avisos del motor: " + groupAdvisories(adv).join(" | ") + ".");
  const extra = UNMAPPED.filter((k) => present(model[k]));
  if (extra.length) parts.push("Parámetros de la entrada sin campo en el esquema (conservados en sourceText): " + extra.join(", ") + ".");
  return parts.join(" ");
}

export function wireLoss(model) {
  const sig = sigmas(model);
  if (sig === null || (!sig[0] && sig[1].every((x) => x === null))) return { included: null, sigmaSPerM: null, source: "No indicado en la entrada" };
  const u = uniformSigma(sig);
  if (u === null) return { included: true, sigmaSPerM: null, source: "Entrada momwire-api-3: wire_conductivity distinta por hilo (ver cards.LD)" };
  return { included: true, sigmaSPerM: u, source: "Entrada momwire-api-3: wire_conductivity" };
}
