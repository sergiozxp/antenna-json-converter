"""Adaptador de la API directa de Momwire (salida `momwire-api-3`) al contrato de NEC2CG.

Recibe DOS documentos: el JSON de entrada del modelo (el que lee `momwire_api.py`) y el JSON de resultados
`momwire-api-3`. La salida solo trae el tipo de suelo, no εr ni σ, y no repite la geometría ni los materiales;
por eso la entrada es obligatoria: de ella salen geometría, suelo, conductividad del hilo y frecuencias
(`cards.FR`, `cards.GN`, `cards.LD`, `cards.RP`). La versión JavaScript (js/src/momwire_api.mjs) debe dar lo mismo.

Ganancia: en `momwire-api-3` la ganancia nula (potencia 0, p. ej. bajo el suelo) sale como -200 dB, el piso
10*log10(1e-20). Aquí se guarda como `null` en `gainDb`, igual que NEC2CG con -999,99 dB. Un dato no disponible
(sin `gain_dbi`) NO es ganancia nula: el patrón queda vacío y `pattern.status` = "unavailable". Un valor
ausente en medio de una malla, no numérico o no finito es un error; no se rellena.
"""
import json
import math
import re

from .deck import deck_cards

GAIN_FLOOR_DB = -200.0
SCHEMA = "momwire-api-3"
# Claves de la entrada sin campo equivalente en el esquema NEC2CG (se conservan en sourceText).
UNMAPPED = ("insulation_radius", "insulation_eps_r", "insulation_loss_tangent",
            "distributed_rlc", "junctions", "extended_kernel")


def fmt(x):
    """Número en texto sin notación científica y sin ceros sobrantes; idéntico en JavaScript."""
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
        raise ValueError("Valor numérico inválido en la entrada")
    if x == 0:
        return "0"
    s = repr(float(x))
    sign = "-" if s[0] == "-" else ""
    s = s.lstrip("-")
    if "e" in s:
        mant, exp = s.split("e")
        ip, _, fp = mant.partition(".")
        digits, point = ip + fp, len(ip) + int(exp)
        if point <= 0:
            s = "0." + "0" * (-point) + digits
        elif point >= len(digits):
            s = digits + "0" * (point - len(digits))
        else:
            s = digits[:point] + "." + digits[point:]
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return sign + s


def _numbers(value, what):
    if not isinstance(value, list) or not value:
        raise ValueError(what + " debe ser una lista no vacía")
    for x in value:
        if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x):
            raise ValueError(what + " contiene valores no numéricos")
    return [float(x) for x in value]


def _close(a, b):
    return abs(a - b) <= 1e-9 * max(abs(a), abs(b), 1.0)


def _uniform(values):
    """(inicio, paso) si la lista es uniforme; None si no."""
    step = values[1] - values[0] if len(values) > 1 else 0.0
    step = float("%.12g" % step)  # quita el ruido de la resta (0,0999999999999996 -> 0,1); igual a toPrecision(12) en JS
    if all(_close(v, values[0] + i * step) for i, v in enumerate(values)):
        return values[0], step
    return None


def _gain(v):
    """-200 dB (piso de la API) -> None (ganancia nula). Lo no numérico es un error, no un nulo."""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        raise ValueError("Ganancia no numérica en los resultados")
    return None if v <= GAIN_FLOOR_DB else float(v)


def _ground(model):
    g = model.get("ground")
    if g is None:
        g = {"kind": "free"}
    if not isinstance(g, dict):
        raise ValueError("ground de la entrada debe ser un objeto")
    kind = g.get("kind", "free")
    if kind in ("reflection", "sommerfeld"):
        for k in ("eps_r", "sigma"):
            if isinstance(g.get(k), bool) or not isinstance(g.get(k), (int, float)) or not math.isfinite(g[k]):
                raise ValueError("ground." + k + " de la entrada es obligatorio para suelo " + kind)
    elif kind not in ("free", "pec"):
        raise ValueError("Tipo de suelo no reconocido: " + str(kind))
    return kind, g


def _num(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and math.isfinite(x)


def _feed_z(model):
    """Altura z del punto de alimentación; None si la entrada no lo indica."""
    iw, s = model.get("feed_wire_index"), model.get("feed_arclength")
    if iw is None or s is None:
        return None
    wires = model.get("wires")
    if not _num(iw) or not _num(s) or float(iw) != int(iw) or not 0 <= iw < len(wires):
        raise ValueError("feed_wire_index o feed_arclength inválido")
    pts = wires[int(iw)]
    done = 0.0
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        dx, dy, dz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        length = math.sqrt(dx * dx + dy * dy + dz * dz)
        if s <= done + length or i == len(pts) - 2:
            if s > done + length + 1e-9 * max(length, 1.0) or s < -1e-9:
                raise ValueError("feed_arclength fuera del hilo de alimentación")
            if length == 0:
                return float(a[2])
            return a[2] + (min(max(s - done, 0.0), length) / length) * dz
        done += length
    raise ValueError("feed_arclength fuera del hilo de alimentación")


def _geometry(model, kind):
    wires = model.get("wires")
    if not isinstance(wires, list) or not wires:
        raise ValueError("wires de la entrada debe ser una lista no vacía")
    zs = []
    for w in wires:
        if not isinstance(w, list) or len(w) < 2:
            raise ValueError("Cada hilo de la entrada necesita al menos dos puntos")
        for p in w:
            if not isinstance(p, list) or len(p) != 3 or not all(_num(c) for c in p):
                raise ValueError("Punto de hilo inválido en la entrada")
            zs.append(float(p[2]))
    above = kind != "free"
    return dict(referencePlaneZ_M=0.0 if above else None, minimumWireZ_M=min(zs), maximumWireZ_M=max(zs),
                feedpointZ_M=_feed_z(model), heightsAreAboveGroundPlane=True if above else None,
                referenceDefinition="Plano de suelo en z = 0 (API directa de Momwire)" if above
                else "Espacio libre: sin plano de referencia (API directa de Momwire)")


def _sigmas(model):
    """None si no hay conductividad; (True, s) con un valor para todos los hilos; (False, [s|None, ...]) por hilo."""
    s = model.get("wire_conductivity")
    if s is None:
        return None
    if isinstance(s, list):
        wires = model.get("wires")
        if not isinstance(wires, list) or len(s) != len(wires):
            raise ValueError("wire_conductivity debe tener un valor por hilo")
        if any(x is not None and not _num(x) for x in s):
            raise ValueError("Valor numérico inválido en la entrada")
        return (False, list(s))
    if not _num(s):
        raise ValueError("Valor numérico inválido en la entrada")
    return (True, s)


def _uniform_sigma(sig):
    """Valor único si todos los hilos tienen la misma conductividad; None si no."""
    if sig[0]:
        return sig[1]
    v = sig[1]
    return v[0] if v and v[0] is not None and all(x == v[0] for x in v) else None


def _ld_lines(model):
    sig = _sigmas(model)
    if sig is None:
        return []
    u = _uniform_sigma(sig)
    if u is not None:
        return ["LD 5 0 0 0 " + fmt(u)]
    return ["LD 5 %d 0 0 %s" % (i + 1, fmt(x)) for i, x in enumerate(sig[1]) if x is not None]


def synthetic_deck(model, result, kind, ground):
    """Tarjetas NEC equivalentes a los datos de la entrada, solo para derivar cards.* con deck_cards."""
    f = _numbers(model.get("frequencies_mhz"), "frequencies_mhz")
    lines = []
    u = _uniform(f)
    if u:
        lines.append("FR 0 %d 0 0 %s %s" % (len(f), fmt(u[0]), fmt(u[1])))
    else:
        lines += ["FR 0 1 0 0 %s 0" % fmt(x) for x in f]
    if kind == "free":
        lines.append("GN -1")
    elif kind == "pec":
        lines.append("GN 1 0 0 0 0 0")
    elif kind == "reflection":
        lines.append("GN 0 0 0 0 %s %s" % (fmt(ground["eps_r"]), fmt(ground["sigma"])))
    elif kind == "sommerfeld":
        lines.append("GN 2 0 0 0 %s %s" % (fmt(ground["eps_r"]), fmt(ground["sigma"])))
    lines += _ld_lines(model)
    th, ph = _numbers(result.get("theta_deg"), "theta_deg"), _numbers(result.get("phi_deg"), "phi_deg")
    ut, up = _uniform(th), _uniform(ph)
    if ut and up:
        lines.append("RP 0 %d %d 1000 %s %s %s %s" % (len(th), len(ph), fmt(ut[0]), fmt(up[0]), fmt(ut[1]), fmt(up[1])))
    return "\n".join(lines) + "\n"


def ground_description(kind, ground):
    if kind == "free":
        return "Espacio libre (momwire-api-3: ground.kind = free)"
    if kind == "pec":
        return "Plano conductor perfecto en z = 0 (momwire-api-3: ground.kind = pec)"
    name = "coeficiente de reflexión" if kind == "reflection" else "solución de Sommerfeld"
    return "Suelo finito, %s; εr = %s, σ = %s S/m (momwire-api-3: ground.kind = %s)" % (
        name, fmt(ground["eps_r"]), fmt(ground["sigma"]), kind)


def parse(model, result):
    """(bloques por frecuencia, datos de la entrada) con el mismo formato que converters.nec.parse."""
    if not isinstance(model, dict):
        raise ValueError("La entrada de Momwire debe ser un objeto JSON")
    if not isinstance(result, dict) or result.get("schema") != SCHEMA:
        raise ValueError("Los resultados deben ser un JSON " + SCHEMA)
    kind, ground = _ground(model)
    if result.get("ground") != kind:
        shown = result.get("ground")
        raise ValueError("El suelo de la entrada (%s) no coincide con el de los resultados (%s)" % (kind, shown if isinstance(shown, str) else "ausente"))
    freqs = _numbers(model.get("frequencies_mhz"), "frequencies_mhz")
    rows = result.get("results")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Los resultados no contienen frecuencias")
    got = [r.get("frequency_mhz") if isinstance(r, dict) else None for r in rows]
    if len(got) != len(freqs) or any(not isinstance(g, (int, float)) or isinstance(g, bool) or not _close(g, f) for g, f in zip(got, freqs)):
        raise ValueError("Las frecuencias de la entrada y de los resultados no coinciden")
    theta = _numbers(result.get("theta_deg"), "theta_deg")
    phi = _numbers(result.get("phi_deg"), "phi_deg")
    for key, grid in (("theta_deg", theta), ("phi_deg", phi)):
        if key in model and _numbers(model[key], key) != grid:
            raise ValueError("%s de la entrada y de los resultados no coinciden" % key)
    has_pattern = [isinstance(r, dict) and r.get("gain_dbi") is not None for r in rows]
    if any(has_pattern) and not all(has_pattern):
        raise ValueError("Solo algunas frecuencias traen patrón; no se completa")
    blocks = []
    for r, fr in zip(rows, freqs):
        if not isinstance(r, dict):
            raise ValueError("Fila de resultados inválida")
        z = [r.get("r_ohm"), r.get("x_ohm")]
        if any(isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) for x in z):
            raise ValueError("Impedancia no finita")
        pin = r.get("input_power_w")
        power = {}
        if pin is not None:
            if isinstance(pin, bool) or not isinstance(pin, (int, float)) or not math.isfinite(pin):
                raise ValueError("Potencia de entrada no finita")
            power["inputPowerW"] = float(pin)
        points = []
        if has_pattern[0]:
            comp = {}
            for key in ("gain_dbi", "gain_theta_dbi", "gain_phi_dbi"):
                m = r.get(key)
                if m is None:
                    comp[key] = None
                    continue
                if (not isinstance(m, list) or len(m) != len(theta)
                        or any(not isinstance(row, list) or len(row) != len(phi) for row in m)):
                    raise ValueError(key + " no coincide con la malla theta_deg x phi_deg")
                comp[key] = m
            for j, ph in enumerate(phi):
                for i, th in enumerate(theta):
                    points.append(dict(thetaDeg=th, phiDeg=ph, gainDb=_gain(comp["gain_dbi"][i][j]),
                                       verticalDb=None if comp["gain_theta_dbi"] is None else _gain(comp["gain_theta_dbi"][i][j]),
                                       horizontalDb=None if comp["gain_phi_dbi"] is None else _gain(comp["gain_phi_dbi"][i][j]),
                                       axialRatio=None, tiltDeg=None, polarizationSense=None))
        blocks.append(dict(frequency=fr, impedance=[float(z[0]), float(z[1])], points=points, power=power,
                           environment=ground_description(kind, ground)))
    return blocks, dict(kind=kind, ground=ground, deck=synthetic_deck(model, result, kind, ground))


def _present(v):
    return v is not None and v is not False and v != []


_ADV = re.compile(r"^(\S+) MHz: ([\s\S]*)$")


def _group_advisories(adv):
    """Momwire repite el mismo aviso en cada frecuencia («13 MHz: texto»): se agrupa por texto, en orden de aparición."""
    order, freqs = [], {}
    for a in adv:
        a = a if isinstance(a, str) else canon_json(a)
        m = _ADV.match(a)
        text = m.group(2) if m else a
        if text not in freqs:
            freqs[text] = []
            order.append(text)
        if m:
            freqs[text].append(m.group(1))
    out = []
    for text in order:
        f = freqs[text]
        if not f:
            out.append(text)
        elif len(f) == 1:
            out.append("%s (%s MHz)" % (text, f[0]))
        else:
            out.append("%s (%d frecuencias, de %s a %s MHz)" % (text, len(f), f[0], f[-1]))
    return out


def notes(model, result, blocks):
    parts = ["Conversión desde momwire-api-3 (entrada y resultados). Ganancia nula (-200 dB) guardada como null; "
             "lo que la salida no informa queda nulo."]
    nulls = sum(1 for b in blocks for p in b["points"] if p["gainDb"] is None)
    if nulls:
        parts.append("Puntos con ganancia nula: %d." % nulls)
    adv = result.get("advisories")
    if isinstance(adv, list) and adv:
        parts.append("Avisos del motor: " + " | ".join(_group_advisories(adv)) + ".")
    extra = [k for k in UNMAPPED if _present(model.get(k))]
    if extra:
        parts.append("Parámetros de la entrada sin campo en el esquema (conservados en sourceText): " + ", ".join(extra) + ".")
    return " ".join(parts)


def canon_json(v):
    """JSON canónico (claves ordenadas, números sin notación científica) idéntico en JavaScript."""
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, (int, float)):
        return fmt(v)
    if isinstance(v, str):
        return json.dumps(v, ensure_ascii=False)
    if isinstance(v, list):
        return "[" + ",".join(canon_json(x) for x in v) + "]"
    if isinstance(v, dict):
        return "{" + ",".join(json.dumps(k, ensure_ascii=False) + ":" + canon_json(v[k]) for k in sorted(v)) + "}"
    raise ValueError("Valor no serializable en la entrada")


def source_text(model):
    return canon_json(model)


def wire_loss(model):
    sig = _sigmas(model)
    if sig is None or (not sig[0] and all(x is None for x in sig[1])):
        return dict(included=None, sigmaSPerM=None, source="No indicado en la entrada")
    u = _uniform_sigma(sig)
    if u is None:
        return dict(included=True, sigmaSPerM=None, source="Entrada momwire-api-3: wire_conductivity distinta por hilo (ver cards.LD)")
    return dict(included=True, sigmaSPerM=float(u), source="Entrada momwire-api-3: wire_conductivity")
