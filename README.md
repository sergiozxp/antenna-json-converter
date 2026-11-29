# Antenna JSON Converter

Conversor modular de resultados electromagnéticos al formato JSON de [NEC2CG](https://nec2cg.charlygolf.com/), para CharlyGolf Antenna Runner y otras aplicaciones.

**Estado: 0.1.0 experimental, sin release.** El contrato observado en tres exportaciones NEC2CG tiene 26 campos principales, `schemaVersion: 1` y `patternSeries.format: nec2c-pattern-series-v2`. El [esquema provisional](schema/nec2cg-v1.json) no sustituye las pruebas de importación en NEC2CG.

## Uso inicial (Python 3)

```sh
python converter.py --engine razor2p dipolo.out dipolo.json
python converter.py --engine nec2 dipolo.out dipolo.json
python converter.py --engine mininec native_output.txt dipolo.json
python -m unittest discover -s tests -v
```

Opciones: `--reference 7.1` (MHz), `--z0 50` (ohmios). Por defecto se elige la frecuencia simulada más cercana al punto medio del barrido. Los motores se seleccionan explícitamente; no se detectan ni verifican sus versiones todavía.

| Motor | Adaptador | Estado |
|---|---|---|
| NEC-2c / Momwire NEC-2 | converters/nec.py | Experimental |
| Razor2P / BS2 NEC-5 | converters/nec.py | Experimental |
| MININEC | converters/mininec.py | Experimental |
| openEMS | Pendiente | Sin implementar |

## Ampliación

Cada adaptador devuelve bloques por frecuencia con impedancia y puntos angulares. El módulo central normaliza al contrato NEC2CG. Para añadir un motor, incorpora un adaptador, regístralo en ENGINES, aporta listados reales y pruebas de regresión. No inventar parámetros faltantes; usar null. No interpolar mallas sin autorización explícita.

## Validación y distribución

Las pruebas iniciales usan datos sintéticos. GitHub Actions está configurado para Linux y Windows. Antes de una release, recuperar el código existente de NEC2CG, probar salidas nativas reales y verificar importación, metadatos, convenciones y precisión. El EXE autónomo y API REST son objetivos posteriores. Ver [estado y limitaciones](docs/estado.md).

## Referencias de implementación

- [NEC-2c Windows](https://github.com/sergiozxp/nec2c-windows)
- [MININEC Windows](https://github.com/sergiozxp/mininec-windows)
- [Momwire Razor2P Windows](https://github.com/sergiozxp/momwire-nec5-razor2p-windows)
