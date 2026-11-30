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


def mininec_deck_cards(source):
    """Deck de MININEC (FREQ, SWEEP, GROUND, THETA, PHI) -> tarjetas equivalentes en formato NEC (réplica de deck.mjs).
    Solo para que NEC2CG pueda comparar con resultados NEC (exige FR, GN y RP idénticos); el modelo de suelo de MININEC
    no es el de NEC. Devuelve None si el texto no es un deck de MININEC."""
    lines=[re.sub(r"#.*","",l).strip() for l in str(source or "").splitlines()]
    toks=[l.split() for l in lines if l]
    def find(w):
        for t in toks:
            if t[0].upper()==w:
                return t
        return None
    freq=find("FREQ")
    if not freq or len(freq)<2 or num(freq[1]) is None:
        return None
    sweep,ground,theta,phi=find("SWEEP"),find("GROUND"),find("THETA"),find("PHI")
    n=sweep[2] if sweep and len(sweep)>2 and num(sweep[2]) is not None else "1"
    step=sweep[1] if sweep and len(sweep)>1 and num(sweep[1]) is not None else "0"
    fr_raw="FR 0 %s 0 0 %s %s"%(n,freq[1],step)
    fr=[dict(raw=fr_raw,values=_values(fr_raw))]
    if not ground:
        gn_raw="GN -1"
    elif all(num(t)==0 for t in ground[1:]):
        gn_raw="GN 1"
    else:
        gn_raw="GN 2 0 0 0 %s %s 0 0"%(ground[1],ground[2])
    ground_cards=[dict(raw=gn_raw,values=_values(gn_raw))]
    cond=find("CONDUCTIVITY")
    ld=[]
    if cond and len(cond)>=2 and num(cond[1]) is not None:
        ld_raw="LD 5 0 0 0 %s 0 0"%cond[1]
        ld=[dict(raw=ld_raw,values=_values(ld_raw))]
    rp=[]
    if theta and phi and len(theta)>=4 and len(phi)>=4:
        raw="RP 0 %s %s 1000 %s %s %s %s 0 0"%(theta[3],phi[3],theta[1],phi[1],theta[2],phi[2])
        n_t,n_p,t0,dt,p0,dp=num(theta[3]),num(phi[3]),num(theta[1]),num(theta[2]),num(phi[1]),num(phi[2])
        supported=all(x is not None for x in (n_t,n_p,t0,dt,p0,dp))
        rp.append(dict(index=0,raw=raw,nTheta=n_t,nPhi=n_p,thetaStart=t0,thetaStop=t0+dt*(n_t-1) if supported else None,thetaStep=dt,
            phiStart=p0,phiStop=p0+dp*(n_p-1) if supported else None,phiStep=dp,supported=supported,
            kind="Patrón completo" if supported and n_t>1 and n_p>1 else "Patrón parcial"))
    return dict(FR=fr,GN=[gn_raw],GE=[],RP=rp,LD=ld,ground=ground_cards)
