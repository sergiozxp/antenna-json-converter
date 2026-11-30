"""Tarjetas del deck (texto fuente) en el formato que NEC2CG guarda y compara.

Réplica de comparisonSourceInfo() de NEC2CG (index.html): «Comparar antenas» usa cards.FR y cards.GN (error si
difieren), cards.RP y cards.GE (advertencia). Sin el deck esas listas quedarían vacías y la comparación no
detectaría un suelo o un barrido distintos. La versión JavaScript (js/src/deck.mjs) debe dar lo mismo.

Un número no numérico se guarda como None (JSON null), igual que NaN en JavaScript.
"""
import math
import re

_NUM = re.compile(r"^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$")
_LINES = re.compile(r"\r?\n")


def num(token):
    if token is None or not _NUM.match(token):
        return None
    v = float(token)
    return v if math.isfinite(v) else None


def normalize(line):
    return " ".join(line.split())


def card_lines(source, card):
    out = []
    for line in _LINES.split(source or ""):
        t = line.strip()
        if not t or re.match(r"^CM\b", t, re.I):
            continue
        if t.split()[0].upper() == card:
            out.append(line)
    return out


def _values(raw):
    return [num(t) for t in raw.strip().split()[1:]]


def _tok(p, i):
    return p[i] if i < len(p) else None


def deck_cards(source):
    fr = [dict(raw=normalize(r), values=_values(r)) for r in card_lines(source, "FR")]
    gn_raw = card_lines(source, "GN")
    ge = [normalize(r) for r in card_lines(source, "GE")]
    ground = [dict(raw=normalize(r), values=_values(r)) for r in gn_raw]
    ld = [dict(raw=normalize(r), values=_values(r)) for r in card_lines(source, "LD")]
    rp = []
    for index, raw in enumerate(card_lines(source, "RP")):
        p = raw.strip().split()
        n_theta, n_phi = num(_tok(p, 2)), num(_tok(p, 3))
        t0, p0, dt, dp = num(_tok(p, 5)), num(_tok(p, 6)), num(_tok(p, 7)), num(_tok(p, 8))
        supported = all(x is not None for x in (n_theta, n_phi, t0, p0, dt, dp))
        rp.append(dict(
            index=index, raw=normalize(raw), nTheta=n_theta, nPhi=n_phi, thetaStart=t0,
            thetaStop=t0 + dt * (n_theta - 1) if supported else None, thetaStep=dt,
            phiStart=p0, phiStop=p0 + dp * (n_phi - 1) if supported else None, phiStep=dp,
            supported=supported,
            kind="Patrón completo" if supported and n_theta > 1 and n_phi > 1 else "Patrón parcial"))
    return dict(FR=fr, GN=[normalize(r) for r in gn_raw], GE=ge, RP=rp, LD=ld, ground=ground)
