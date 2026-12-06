// Conversión al esquema NEC2CG v1 (navegador y Node, sin dependencias).
// Port exacto de converter.py (implementación de referencia).
import * as nec from "./nec.mjs";
import * as mininec from "./mininec.mjs";
import { deckCards, mininecDeckCards } from "./deck.mjs";
import * as api from "./momwire_api.mjs";
export { VERSION } from "./version.mjs";

export const API_ENGINE = "momwire-api-3";

// clave -> [nombre en el JSON, analizador, formato nativo, lector de versión]
export const ENGINES = {
  "nec2": ["nec2c", nec.parse, "nec2c .out", nec.listingVersion],
  "momwire-nec2": ["momwire", nec.parse, "nec2c .out", nec.listingVersion],
  "razor2p": ["momwire-razor2p", nec.parse, "NEC-5 .out", nec.listingVersion],
  "bs2": ["momwire-bs2", nec.parse, "NEC-5 .out", nec.listingVersion],
  "mininec": ["mininec", mininec.parse, "MININEC salida de texto", () => null],
};

function engineInfo(listing, engineMeta, origin = "el listado", evidence = null) {
  let note = "";
  const metaVer = engineMeta ? engineMeta.version : undefined;
  let lVer = null;
  let lEv = "No extraída";
  if (listing) {
    lVer = listing.version;
    lEv = evidence || "Línea de cabecera del listado: " + pyRepr(listing.line);
  }
  if (metaVer) {
    const sha = engineMeta.sha256;
    const ev = "Informada por el ejecutor local" + (sha ? " (SHA-256 del motor verificado: " + sha + ")" : "");
    if (lVer && lVer !== metaVer) {
      note = " Discrepancia: " + origin + " indica versión " + lVer + " y el ejecutor informó " + metaVer + ".";
    }
    return [metaVer, ev, note];
  }
  return [lVer, lEv, note];
}

// repr() de Python para cadenas simples: comillas simples salvo que contenga una simple y ninguna doble.
function pyRepr(s) {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  const body = s.replace(/\\/g, "\\\\").replace(new RegExp(q, "g"), "\\" + q);
  return q + body + q;
}

function stemOf(filename) {
  const base = filename.slice(filename.lastIndexOf("/") + 1);
  const i = base.lastIndexOf(".");
  return i > 0 && i < base.length - 1 ? base.slice(0, i) : base;
}

function peak(b) {
  let best = null;
  for (const p of b.points) {
    if (p.gainDb !== null && (best === null || p.gainDb > best.gainDb)) best = p;
  }
  return best;
}

const sortNum = (a) => a.slice().sort((x, y) => x - y);
const uniq = (a) => Array.from(new Set(a));

export function convert(text, engine, filename, options = {}) {
  const { reference = null, z0 = 50, savedAt = null, sourceText = "", engineMeta = null } = options;
  if (!Number.isFinite(z0) || z0 <= 0) throw new Error("Impedancia de referencia inválida");
  if (!Object.hasOwn(ENGINES, engine)) throw new Error("Motor desconocido: " + engine);
  const [name, parse, fmt, readVersion] = ENGINES[engine];
  const blocks = parse(text);
  const [version, versionEvidence, versionNote] = engineInfo(readVersion(text), engineMeta);
  const srcN = sourceText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const dc = (engine === "mininec" && mininecDeckCards(srcN)) || deckCards(srcN);
  return assemble(blocks, name, fmt, engine, version, versionEvidence, versionNote, filename, { reference, z0, savedAt, sourceText }, dc);
}

function assemble(blocks, name, fmt, engine, version, versionEvidence, versionNote, filename, options, dc) {
  const { reference, z0, savedAt, sourceText } = options;
  const fs = blocks.map((b) => b.frequency);
  if (fs.some((x) => !Number.isFinite(x) || x <= 0)) throw new Error("Frecuencia inválida");
  const patternBlocks = blocks.filter((b) => b.points.length);
  const patternSource = patternBlocks[0] || null;
  const points = patternSource ? patternSource.points.map((p) => ({ thetaDeg: p.thetaDeg, phiDeg: p.phiDeg })) : [];
  const keyOf = (p) => p.thetaDeg + "," + p.phiDeg;
  const keys = points.map(keyOf);
  if (new Set(keys).size !== keys.length) throw new Error("Patrones múltiples o ángulos duplicados");
  for (const b of blocks) {
    const k = b.points.map(keyOf);
    if (k.length && (k.length !== keys.length || k.some((x, i) => x !== keys[i]))) {
      throw new Error("Mallas angulares distintas; no se interpolan");
    }
    if (b.impedance === null || b.impedance.some((x) => !Number.isFinite(x))) throw new Error("Impedancia no finita");
  }
  const center = (Math.min(...fs) + Math.max(...fs)) / 2;
  const target = reference === null ? center : reference;
  let ref = (patternBlocks.length ? patternBlocks : blocks)[0];
  for (const b of (patternBlocks.length ? patternBlocks : blocks)) {
    if (Math.abs(b.frequency - target) < Math.abs(ref.frequency - target)) ref = b;
  }
  const p = peak(ref);
  const th = sortNum(uniq(points.map((q) => q.thetaDeg)));
  const ph = sortNum(uniq(points.map((q) => q.phiDeg)));
  const rp = {
    index: 0, raw: null, nTheta: th.length, nPhi: ph.length,
    thetaStart: th.length ? Math.min(...th) : null, thetaStop: th.length ? Math.max(...th) : null, thetaStep: th.length > 1 ? th[1] - th[0] : null,
    phiStart: ph.length ? Math.min(...ph) : null, phiStop: ph.length ? Math.max(...ph) : null, phiStep: ph.length > 1 ? ph[1] - ph[0] : null,
    supported: keys.length > 0 && keys.length === th.length * ph.length, kind: "Patrón extraído",
  };
  const pw = (b, k) => (k in (b.power || {}) ? b.power[k] : null);
  return {
    schemaVersion: 1,
    savedAt: savedAt !== null ? savedAt : new Date().toISOString(),
    name: stemOf(filename),
    description: "",
    installationHeightM: null,
    geometryHeights: { referencePlaneZ_M: null, minimumWireZ_M: null, maximumWireZ_M: null, feedpointZ_M: null,
      heightsAreAboveGroundPlane: null, referenceDefinition: "No extraído" },
    engine: { name, version, versionEvidence, numericPrecision: "Precisión impresa por el motor",
      gainType: "dBi", gainTypeNote: "Ganancia total impresa" },
    angleConvention: { thetaZero: "cenit (+Z)", thetaNinety: "horizonte", phiZero: "+X; convención NEC" },
    groundModel: { cards: dc.ground, modelTypeCodes: dc.ground.map((c) => (c.values.length ? c.values[0] : null)), description: blocks[0].environment },
    wireLoss: { included: null, sigmaSPerM: null, source: "No extraído" },
    conductorMaterials: dc.LD.map((c) => ({ cardType: c.values.length ? c.values[0] : null,
      conductivitySPerM: c.values.length > 4 && c.values[0] === 5 ? c.values[4] : null, card: c })),
    notes: "Conversión experimental; metadatos no extraídos quedan nulos." + versionNote,
    fileName: filename,
    sourceText: sourceText.replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
    nativeOutput: { format: fmt, fileName: filename, embedded: false, engineSelectedByUser: engine },
    cards: { FR: dc.FR, GN: dc.GN, GE: dc.GE, RP: dc.RP.length ? dc.RP : [rp], LD: dc.LD },
    patternSeries: { format: "nec2c-pattern-series-v2", points,
      frequencies: blocks.map((b) => ({ frequencyMHz: b.frequency, gainDb: b.points.length ? b.points.map((q) => q.gainDb) : [] })) },
    theoreticalCenterFrequencyMHz: center,
    referenceFrequencyMHz: ref.frequency,
    impedanceReferenceOhm: z0,
    frequencies: blocks.map((b) => ({ frequencyMHz: b.frequency, resistanceOhm: b.impedance[0], reactanceOhm: b.impedance[1] })),
    metrics: blocks.map((b) => {
      const pk = peak(b);
      return { frequencyMHz: b.frequency, maximumGainDb: pk ? pk.gainDb : null,
        efficiencyPercent: pw(b, "efficiencyPercent"), inputPowerW: pw(b, "inputPowerW"),
        radiatedPowerW: pw(b, "radiatedPowerW"), structureLossW: pw(b, "structureLossW"),
        networkLossW: pw(b, "networkLossW") };
    }),
    maximumGainAtReference: p ? p.gainDb : null,
    maximumDirectionAtReference: { thetaDeg: p ? p.thetaDeg : null, phiDeg: p ? p.phiDeg : null,
      elevationDeg: p ? 90 - p.thetaDeg : null, polarization: null },
    frontBack: { defined: false, frontAzimuthDeg: null, elevationDeg: null, valueDb: null },
    pattern: { status: ref.points.length ? "available" : "unavailable", rpIndex: 0, rp: dc.RP.length ? dc.RP[0] : rp, frequencyMHz: ref.frequency, thetaDeg: th, phiDeg: ph, points: ref.points },
  };
}

// Entrada JSON de Momwire + resultados momwire-api-3 -> JSON de NEC2CG. z0 = null usa reference_ohm de los resultados.
export function convertMomwireApi(model, result, filename, options = {}) {
  const { reference = null, savedAt = null, engineMeta = null } = options;
  let z0 = options.z0 ?? null;
  const [blocks, info] = api.parse(model, result);
  if (z0 === null) z0 = result.reference_ohm !== undefined ? result.reference_ohm : 50;
  if (typeof z0 !== "number" || !Number.isFinite(z0) || z0 <= 0) throw new Error("Impedancia de referencia inválida");
  const ver = result.momwire_version;
  const listing = ver ? { version: ver, line: null } : null;
  const [version, versionEvidence, versionNote] = engineInfo(listing, engineMeta, "la salida", "Campo momwire_version de la salida momwire-api-3");
  const solver = result.solver;
  if (typeof solver !== "string" || !solver) throw new Error("Los resultados no indican el solver");
  const dc = deckCards(info.deck);
  const d = assemble(blocks, "momwire-" + solver, "momwire-api-3 JSON", API_ENGINE, version, versionEvidence, versionNote, filename,
    { reference, z0, savedAt, sourceText: api.sourceText(model) }, dc);
  d.geometryHeights = api.geometry(model, info.kind);
  d.wireLoss = api.wireLoss(model);
  d.notes = api.notes(model, result, blocks) + versionNote;
  d.engine.numericPrecision = "Valores de la API directa sin redondear";
  d.engine.gainTypeNote = "Ganancia total de la API directa; -200 dB (ganancia nula) se guarda como null";
  return d;
}
