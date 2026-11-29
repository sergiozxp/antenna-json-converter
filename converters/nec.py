"""Adaptador inicial NEC-2 y NEC-5; requiere validación con listados reales."""
import re
import math

NUM = r"[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?"
FREQ = re.compile(r"FREQUENCY\s*[:=]\s*("+NUM+r")", re.I)

def gain(v):
    return v if math.isfinite(v) and v > -998 else None

def parse(text):
    blocks = []
    mode = None
    for line in text.splitlines():
        u = line.upper()
        if re.search(r"NEC ERROR|NOT SERVED|REFUSED", u):
            raise ValueError("El motor rechazó el deck")
        m = FREQ.search(line)
        if m:
            blocks.append(dict(frequency=float(m[1]), impedance=None, points=[]))
            mode = None
            continue
        if not blocks:
            continue
        b = blocks[-1]
        if "ANTENNA INPUT PARAMETERS" in u:
            mode = "z"
        elif "RADIATION PATTERNS" in u:
            mode = "pattern"
        elif any(x in u for x in ("POWER BUDGET", "POWER BUDGET", "WIRE CURRENTS", "MATRIX TIMING", "STRUCTURE IMPEDANCE", "CURRENTS AND LOCATION")):
            mode = None
        elif mode:
            t = line.split()
            if not t or not re.fullmatch(NUM,t[0]):
                continue
            try:
                if mode == "z" and len(t) >= 11:
                    vals = [float(x.replace("D","E")) for x in t[:11]]
                    if b["impedance"] is not None:
                        raise ValueError("Más de una fuente: selección no implementada")
                    b["impedance"] = vals[6:8]
                elif mode == "pattern" and len(t) >= 9:
                    th,ph,v,h,g = map(float,t[:5])
                    if not 0 <= th <= 180 or not 0 <= ph <= 360:
                        continue
                    b["points"].append(dict(thetaDeg=th,phiDeg=ph,gainDb=gain(g),verticalDb=gain(v),horizontalDb=gain(h),axialRatio=None,tiltDeg=None,polarizationSense=None))
            except ValueError as exc:
                if "fuente" in str(exc):
                    raise
    if not blocks or any(b["impedance"] is None or not b["points"] for b in blocks):
        raise ValueError("Listado incompleto o formato no reconocido")
    return blocks
