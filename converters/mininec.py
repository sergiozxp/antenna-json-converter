"""Adaptador inicial del texto nativo PyMININEC."""
import re
from .nec import NUM, gain

FREQ = re.compile(r"FREQUENCY\s*\(\s*MHZ\s*\)\s*:\s*("+NUM+r")",re.I)
IMP = re.compile(r"IMPEDANCE\s*=\s*\(\s*("+NUM+r")\s*,\s*("+NUM+r")\s*J\s*\)",re.I)
ROW = re.compile(r"^\s*"+r"\s+".join(["("+NUM+")"]*5)+r"\s*$")

def parse(text):
    blocks=[]
    mode=False
    for line in text.splitlines():
        m=FREQ.search(line)
        if m:
            blocks.append(dict(frequency=float(m[1]),impedance=None,points=[]))
            mode=False
        if not blocks:
            continue
        b=blocks[-1]
        m=IMP.search(line)
        if m:
            if b["impedance"] is not None:
                raise ValueError("Más de una impedancia")
            b["impedance"]=[float(m[1]),float(m[2])]
        if "PATTERN DATA" in line.upper():
            mode=True
        m=ROW.match(line) if mode else None
        if m:
            th,ph,v,h,g=map(float,m.groups())
            b["points"].append(dict(thetaDeg=th,phiDeg=ph,gainDb=gain(g),verticalDb=gain(v),horizontalDb=gain(h),axialRatio=None,tiltDeg=None,polarizationSense=None))
    if not blocks or any(b["impedance"] is None or not b["points"] for b in blocks):
        raise ValueError("Listado incompleto o formato no reconocido")
    return blocks
