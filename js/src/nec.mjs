// Adaptador NEC-2 / NEC-5 (nec2c, Momwire Razor2P/BS2).
// Port exacto de converters/nec.py: ambas implementaciones deben producir los
// mismos resultados (pruebas de equivalencia en tests/).

export const NUM = String.raw`[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?`;
const NUM_RE = new RegExp(`^(?:${NUM})$`);
const FREQ = new RegExp(String.raw`FREQUENCY\s*[:=]\s*(${NUM})`, "i");
const ERROR_RE = /NEC ERROR|NOT SERVED|REFUSED/;

const POWER_KEYS = [
  ["inputPowerW", new RegExp(String.raw`INPUT POWER\s*=\s*(${NUM})`)],
  ["radiatedPowerW", new RegExp(String.raw`RADIATED POWER\s*=\s*(${NUM})`)],
  ["structureLossW", new RegExp(String.raw`(?:WIRE|STRUCTURE) LOSS\s*=\s*(${NUM})`)],
  ["networkLossW", new RegExp(String.raw`NETWORK LOSS\s*=\s*(${NUM})`)],
  ["efficiencyPercent", new RegExp(String.raw`EFFICIENCY\s*=\s*(${NUM})`)],
];

const VERSION_RE = /^\s*(momwire)\s+(\S+)\s+(\S+)(?:\s+(\S+))?\s*$/i;

export function splitLines(text) {
  return text.split(/\r\n|\r|\n/);
}

export function isNum(token) {
  return NUM_RE.test(token);
}

export function toFloat(token) {
  return Number(token.replace(/D/g, "E").replace(/d/g, "e"));
}

export function gain(v) {
  return Number.isFinite(v) && v > -998 ? v : null;
}

// Equivalente a str.split() de Python: separa por espacios en blanco, sin vacíos.
export function tokens(line) {
  const t = line.trim();
  return t === "" ? [] : t.split(/\s+/);
}

export function listingVersion(text) {
  for (const line of splitLines(text).slice(0, 6)) {
    const m = VERSION_RE.exec(line);
    if (m) {
      return { program: m[1].toLowerCase(), version: m[2], solver: m[3],
               isa: m[4] === undefined ? null : m[4], line: line.trim() };
    }
  }
  return null;
}

function environmentText(lines) {
  const keep = lines.map((x) => x.trim())
    .filter((x) => x !== "" && !x.toUpperCase().includes("COMPLEX DIELECTRIC"));
  return keep.length ? keep.join("; ") : null;
}

export function parse(text) {
  const blocks = [];
  let mode = null;
  let envLines = null;
  for (const line of splitLines(text)) {
    const u = line.toUpperCase();
    if (ERROR_RE.test(u)) throw new Error("El motor rechazó el deck");
    const m = FREQ.exec(line);
    if (m) {
      blocks.push({ frequency: toFloat(m[1]), impedance: null, points: [], power: {}, environment: null });
      mode = null;
      envLines = null;
      continue;
    }
    if (!blocks.length) continue;
    const b = blocks[blocks.length - 1];
    if (u.includes("POWER") || u.includes("LOSS") || u.includes("EFFICIENCY")) {
      for (const [key, rx] of POWER_KEYS) {
        const pm = rx.exec(u);
        if (pm && !(key in b.power)) b.power[key] = toFloat(pm[1]);
      }
    }
    if (u.includes("ANTENNA ENVIRONMENT")) {
      mode = "env";
      envLines = [];
      continue;
    }
    if (u.includes("ANTENNA INPUT PARAMETERS")) {
      mode = "z";
    } else if (u.includes("RADIATION PATTERNS")) {
      mode = "pattern";
    } else if (["POWER BUDGET", "WIRE CURRENTS", "MATRIX TIMING", "STRUCTURE IMPEDANCE", "CURRENTS AND LOCATION"].some((x) => u.includes(x))) {
      mode = null;
    } else if (mode === "env") {
      envLines.push(line);
      b.environment = environmentText(envLines);
      continue;
    } else if (mode) {
      const t = tokens(line);
      if (!t.length || !isNum(t[0])) continue;
      if (mode === "z" && t.length >= 11 && t.slice(-9).every(isNum)) {
        if (b.impedance !== null) throw new Error("Más de una fuente: selección no implementada");
        b.impedance = [toFloat(t[t.length - 5]), toFloat(t[t.length - 4])];
      } else if (mode === "pattern" && t.length >= 9 && t.slice(0, 5).every(isNum)) {
        const [th, ph, v, h, g] = t.slice(0, 5).map(toFloat);
        if (!(th >= 0 && th <= 180) || !(ph >= 0 && ph <= 360)) continue;
        b.points.push({ thetaDeg: th, phiDeg: ph, gainDb: gain(g), verticalDb: gain(v),
                        horizontalDb: gain(h), axialRatio: null, tiltDeg: null, polarizationSense: null });
      }
    }
  }
  const merged = [];
  const byFrequency = new Map();
  for (const block of blocks) {
    let current = byFrequency.get(block.frequency);
    if (!current) {
      current = { ...block, power: { ...block.power } };
      byFrequency.set(block.frequency, current);
      merged.push(current);
      continue;
    }
    if (block.impedance !== null) current.impedance = block.impedance;
    if (block.points.length) current.points = block.points;
    Object.assign(current.power, block.power);
    if (block.environment !== null) current.environment = block.environment;
  }
  if (!merged.length || merged.some((b) => b.impedance === null)) {
    throw new Error("Listado incompleto o formato no reconocido");
  }
  return merged;
}
