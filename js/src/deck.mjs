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
