// Adaptador del texto nativo PyMININEC. Port exacto de converters/mininec.py.
import { NUM, gain, splitLines, toFloat } from "./nec.mjs";

const FREQ = new RegExp(String.raw`FREQUENCY\s*\(\s*MHZ\s*\)\s*:\s*(${NUM})`, "i");
const IMP = new RegExp(String.raw`IMPEDANCE\s*=\s*\(\s*(${NUM})\s*,\s*(${NUM})\s*J\s*\)`, "i");
const ROW = new RegExp(String.raw`^\s*${Array(5).fill(`(${NUM})`).join(String.raw`\s+`)}\s*$`);

export function parse(text) {
  const blocks = [];
  let mode = false;
  for (const line of splitLines(text)) {
    let m = FREQ.exec(line);
    if (m) {
      blocks.push({ frequency: toFloat(m[1]), impedance: null, points: [], power: {}, environment: null });
      mode = false;
    }
    if (!blocks.length) continue;
    const b = blocks[blocks.length - 1];
    m = IMP.exec(line);
    if (m) {
      if (b.impedance !== null) throw new Error("Más de una impedancia");
      b.impedance = [toFloat(m[1]), toFloat(m[2])];
    }
    if (line.toUpperCase().includes("PATTERN DATA")) mode = true;
    m = mode ? ROW.exec(line) : null;
    if (m) {
      const [th, ph, v, h, g] = m.slice(1, 6).map(toFloat);
      b.points.push({ thetaDeg: th, phiDeg: ph, gainDb: gain(g), verticalDb: gain(v),
                      horizontalDb: gain(h), axialRatio: null, tiltDeg: null, polarizationSense: null });
    }
  }
  if (!blocks.length || blocks.some((b) => b.impedance === null || !b.points.length)) {
    throw new Error("Listado incompleto o formato no reconocido");
  }
  return blocks;
}
