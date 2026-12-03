"""Adaptador NEC-2 y NEC-5 (nec2c, Momwire Razor2P/BS2).

Implementación de referencia. La versión JavaScript (js/src/nec.mjs) debe
producir exactamente los mismos resultados; ambas se comprueban con los mismos
listados reales (tests/fixtures) y con archivos "golden" (tests/golden).

Notas de formato verificadas con listados reales de Momwire 0.99.0 (Razor2P):
- La fila de "ANTENNA INPUT PARAMETERS" de NEC-5 tiene 12 campos
  (TAG SEG FUENTE V.re V.im I.re I.im Z.re Z.im Y.re Y.im POTENCIA); la de
  NEC-2 tiene 11 (sin FUENTE). Para no depender de las columnas iniciales se
  leen los 9 últimos campos: V(2) I(2) Z(2) Y(2) P(1). La impedancia son los
  campos -5 y -4.
- Los saltos de línea pueden ser CRLF.
"""
import re
import math

NUM = r"[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?"
NUM_RE = re.compile(NUM)
FREQ = re.compile(r"FREQUENCY\s*[:=]\s*(" + NUM + r")", re.I)
LINE_SPLIT = re.compile(r"\r\n|\r|\n")
ERROR_RE = re.compile(r"NEC ERROR|NOT SERVED|REFUSED")

# Presupuesto de potencia. Se busca dentro de cada bloque de frecuencia sin
# depender del encabezado de sección (NEC-2 y NEC-5 lo rotulan distinto).
POWER_KEYS = (
    ("inputPowerW", re.compile(r"INPUT POWER\s*=\s*(" + NUM + r")")),
    ("radiatedPowerW", re.compile(r"RADIATED POWER\s*=\s*(" + NUM + r")")),
    ("structureLossW", re.compile(r"(?:WIRE|STRUCTURE) LOSS\s*=\s*(" + NUM + r")")),
    ("networkLossW", re.compile(r"NETWORK LOSS\s*=\s*(" + NUM + r")")),
    ("efficiencyPercent", re.compile(r"EFFICIENCY\s*=\s*(" + NUM + r")")),
)

VERSION_RE = re.compile(r"^\s*(momwire)\s+(\S+)\s+(\S+)(?:\s+(\S+))?\s*$", re.I)


def split_lines(text):
    """Divide solo en CR/LF (str.splitlines también divide en \\x0c, \\x85...)."""
    return LINE_SPLIT.split(text)


def is_num(token):
    return NUM_RE.fullmatch(token) is not None


def to_float(token):
    return float(token.replace("D", "E").replace("d", "e"))


def gain(v):
    return v if math.isfinite(v) and v > -998 else None


def listing_version(text):
    """Versión del motor impresa en las primeras líneas (Momwire), o None."""
    for line in split_lines(text)[:6]:
        m = VERSION_RE.match(line)
        if m:
            return dict(program=m[1].lower(), version=m[2], solver=m[3],
                        isa=m[4], line=line.strip())
    return None


def environment_text(lines):
    """Texto de 'ANTENNA ENVIRONMENT' sin la línea de constante compleja."""
    keep = [x.strip() for x in lines
            if x.strip() and "COMPLEX DIELECTRIC" not in x.upper()]
    return "; ".join(keep) if keep else None


def parse(text):
    blocks = []
    mode = None
    env_lines = None
    for line in split_lines(text):
        u = line.upper()
        if ERROR_RE.search(u):
            raise ValueError("El motor rechazó el deck")
        m = FREQ.search(line)
        if m:
            blocks.append(dict(frequency=to_float(m[1]), impedance=None,
                               points=[], power={}, environment=None))
            mode = None
            env_lines = None
            continue
        if not blocks:
            continue
        b = blocks[-1]
        if "POWER" in u or "LOSS" in u or "EFFICIENCY" in u:
            for key, rx in POWER_KEYS:
                pm = rx.search(u)
                if pm and key not in b["power"]:
                    b["power"][key] = to_float(pm[1])
        if "ANTENNA ENVIRONMENT" in u:
            mode = "env"
            env_lines = []
            continue
        if "ANTENNA INPUT PARAMETERS" in u:
            mode = "z"
        elif "RADIATION PATTERNS" in u:
            mode = "pattern"
        elif any(x in u for x in ("POWER BUDGET", "WIRE CURRENTS", "MATRIX TIMING",
                                  "STRUCTURE IMPEDANCE", "CURRENTS AND LOCATION")):
            mode = None
        elif mode == "env":
            env_lines.append(line)
            b["environment"] = environment_text(env_lines)
            continue
        elif mode:
            t = line.split()
            if not t or not is_num(t[0]):
                continue
            if mode == "z" and len(t) >= 11 and all(is_num(x) for x in t[-9:]):
                if b["impedance"] is not None:
                    raise ValueError("Más de una fuente: selección no implementada")
                b["impedance"] = [to_float(t[-5]), to_float(t[-4])]
            elif mode == "pattern" and len(t) >= 9 and all(is_num(x) for x in t[:5]):
                th, ph, v, h, g = (to_float(x) for x in t[:5])
                if not 0 <= th <= 180 or not 0 <= ph <= 360:
                    continue
                b["points"].append(dict(thetaDeg=th, phiDeg=ph, gainDb=gain(g),
                                        verticalDb=gain(v), horizontalDb=gain(h),
                                        axialRatio=None, tiltDeg=None,
                                        polarizationSense=None))
    merged = []
    by_frequency = {}
    for block in blocks:
        current = by_frequency.get(block["frequency"])
        if current is None:
            current = dict(block)
            current["power"] = dict(block["power"])
            by_frequency[block["frequency"]] = current
            merged.append(current)
            continue
        if block["impedance"] is not None:
            current["impedance"] = block["impedance"]
        if block["points"]:
            current["points"] = block["points"]
        current["power"].update(block["power"])
        if block["environment"] is not None:
            current["environment"] = block["environment"]
    blocks = merged
    if not blocks or any(b["impedance"] is None for b in blocks):
        raise ValueError("Listado incompleto o formato no reconocido")
    return blocks
