// Tarjetas del deck en el formato que NEC2CG guarda y compara (réplica de comparisonSourceInfo en index.html).
// Debe dar lo mismo que converters/deck.py. Un número no numérico es null (NaN en JSON).
const NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function num(token) {
  if (token === undefined || token === null || !NUM.test(token)) return null;
  const v = Number(token);
  return Number.isFinite(v) ? v : null;
}

const normalize = (line) => line.trim().split(/\s+/).join(" ");
const tokens = (raw) => raw.trim().split(/\s+/);
const values = (raw) => tokens(raw).slice(1).map(num);

function cardLines(source, card) {
  return String(source || "").split(/\r?\n/).filter((line) => {
    const t = line.trim();
    if (!t || /^CM\b/i.test(t)) return false;
    return t.split(/\s+/)[0].toUpperCase() === card;
  });
}

export function deckCards(source) {
  const FR = cardLines(source, "FR").map((raw) => ({ raw: normalize(raw), values: values(raw) }));
  const gnRaw = cardLines(source, "GN");
  const GE = cardLines(source, "GE").map(normalize);
  const ground = gnRaw.map((raw) => ({ raw: normalize(raw), values: values(raw) }));
  const LD = cardLines(source, "LD").map((raw) => ({ raw: normalize(raw), values: values(raw) }));
  const RP = cardLines(source, "RP").map((raw, index) => {
    const p = tokens(raw);
    const nTheta = num(p[2]), nPhi = num(p[3]);
    const t0 = num(p[5]), p0 = num(p[6]), dt = num(p[7]), dp = num(p[8]);
    const supported = [nTheta, nPhi, t0, p0, dt, dp].every((x) => x !== null);
    return { index, raw: normalize(raw), nTheta, nPhi, thetaStart: t0,
      thetaStop: supported ? t0 + dt * (nTheta - 1) : null, thetaStep: dt,
      phiStart: p0, phiStop: supported ? p0 + dp * (nPhi - 1) : null, phiStep: dp, supported,
      kind: supported && nTheta > 1 && nPhi > 1 ? "Patrón completo" : "Patrón parcial" };
  });
  return { FR, GN: gnRaw.map(normalize), GE, RP, LD, ground };
}

// Deck de MININEC (sintaxis por palabras: FREQ, SWEEP, GROUND, THETA, PHI) → tarjetas equivalentes en formato NEC.
// Solo sirve para que NEC2CG pueda comparar el resultado con los de NEC (exige FR, GN y RP idénticos): los parámetros
// (frecuencias, εr/σ, malla angular) son los del deck, pero el modelo de suelo de MININEC no es el de NEC. Devuelve null
// si el texto no es un deck de MININEC.
export function mininecDeckCards(source) {
  const lines = String(source || "").split(/\r?\n/).map((l) => l.replace(/#.*/, "").trim()).filter(Boolean);
  const find = (w) => lines.map(tokens).find((t) => t[0].toUpperCase() === w);
  const freq = find("FREQ");
  if (!freq || freq.length < 2 || num(freq[1]) === null) return null;
  const sweep = find("SWEEP"), ground = find("GROUND"), theta = find("THETA"), phi = find("PHI");
  const n = sweep && num(sweep[2]) !== null ? sweep[2] : "1";
  const step = sweep && num(sweep[1]) !== null ? sweep[1] : "0";
  const frRaw = `FR 0 ${n} 0 0 ${freq[1]} ${step}`;
  const FR = [{ raw: frRaw, values: values(frRaw) }];
  let gnRaw;
  if (!ground) gnRaw = "GN -1";
  else if (ground.slice(1).every((t) => num(t) === 0)) gnRaw = "GN 1";
  else gnRaw = `GN 2 0 0 0 ${ground[1]} ${ground[2]} 0 0`;
  const ground2 = [{ raw: gnRaw, values: values(gnRaw) }];
  // CONDUCTIVITY σ (S/m): conductividad finita de los hilos → se informa como la tarjeta NEC equivalente (LD 5).
  const cond = find("CONDUCTIVITY");
  const LD = cond && cond.length >= 2 && num(cond[1]) !== null
    ? [{ raw: `LD 5 0 0 0 ${cond[1]} 0 0`, values: values(`LD 5 0 0 0 ${cond[1]} 0 0`) }] : [];
  const RP = [];
  if (theta && phi && theta.length >= 4 && phi.length >= 4) {
    const raw = `RP 0 ${theta[3]} ${phi[3]} 1000 ${theta[1]} ${phi[1]} ${theta[2]} ${phi[2]} 0 0`;
    const nT = num(theta[3]), nP = num(phi[3]), t0 = num(theta[1]), dt = num(theta[2]), p0 = num(phi[1]), dp = num(phi[2]);
    const supported = [nT, nP, t0, dt, p0, dp].every((x) => x !== null);
    RP.push({ index: 0, raw, nTheta: nT, nPhi: nP, thetaStart: t0, thetaStop: supported ? t0 + dt * (nT - 1) : null, thetaStep: dt,
      phiStart: p0, phiStop: supported ? p0 + dp * (nP - 1) : null, phiStep: dp, supported,
      kind: supported && nT > 1 && nP > 1 ? "Patrón completo" : "Patrón parcial" });
  }
  return { FR, GN: [gnRaw], GE: [], RP, LD, ground: ground2 };
}
