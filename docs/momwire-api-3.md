# Adaptador `momwire-api-3`

Convierte la API directa de Momwire (`momwire_api.py`, [documentación](https://github.com/sergiozxp/momwire-python/blob/main/docs/direct-api.md)) al JSON estandarizado de NEC2CG (`schemaVersion: 1`, sin cambios en el esquema).

## Entradas

Hacen falta **los dos** JSON:

1. La **entrada** del modelo (`wires`, `frequencies_mhz`, `ground`, `wire_conductivity`, …). La salida `momwire-api-3` solo indica el *tipo* de suelo, no εr ni σ, y no repite geometría ni materiales.
2. Los **resultados** `momwire-api-3` (`results[]` por frecuencia, `theta_deg`, `phi_deg`, `ground`, `reference_ohm`).

Se rechaza (error en español, igual en Python y JavaScript) si el esquema no es `momwire-api-3`, si el suelo de la entrada y el de los resultados difieren, si las frecuencias no coinciden, o si `theta_deg`/`phi_deg` de la entrada difieren de los de los resultados.

```sh
python converter.py --engine momwire-api-3 --model entrada.json resultados.json salida.json
```
```js
import { convertMomwireApi } from "./js/src/converter.mjs";
const json = convertMomwireApi(entrada, resultados, "resultados.json", { savedAt, engineMeta });
```

## Qué sale de dónde

| Campo NEC2CG | Origen |
|---|---|
| `cards.FR` | `frequencies_mhz`: `FR 0 n 0 0 f0 paso` si es uniforme (tolerancia 1e-9); si no, una `FR 0 1 0 0 f 0` por frecuencia |
| `cards.GN`, `groundModel` | `ground`: `free` → `GN -1`; `pec` → `GN 1 0 0 0 0 0`; `reflection` → `GN 0 0 0 0 εr σ`; `sommerfeld` → `GN 2 0 0 0 εr σ`. `reflection` y `sommerfeld` exigen `eps_r` y `sigma` |
| `cards.LD`, `conductorMaterials`, `wireLoss` | `wire_conductivity` escalar (o lista con valores iguales) → `LD 5 0 0 0 σ`; lista con valores distintos → una `LD 5 <hilo> 0 0 σ` por hilo (numerado desde 1) y `wireLoss.sigmaSPerM = null`. Sin él: `wireLoss.included = null` («no indicado»), no «sin pérdidas» |
| `cards.RP`, `pattern`, `patternSeries` | `theta_deg` × `phi_deg` de los resultados (`RP 0 nθ nφ 1000 θ0 φ0 Δθ Δφ` si ambas mallas son uniformes; si no, solo la descripción extraída, sin tarjeta inventada). Orden de puntos: θ varía más rápido, como en un listado NEC |
| `geometryHeights` | mínimo y máximo de z de `wires`; z del punto de alimentación por `feed_wire_index` y `feed_arclength` (null si no se indican); con suelo, plano z = 0 |
| `frequencies`, `metrics` | `r_ohm`, `x_ohm`, `input_power_w` (alimentación de 1 V pico) y el máximo del patrón; eficiencia y pérdidas quedan en null (la salida no las informa) |
| `engine` | `solver` → `momwire-<solver>`; versión de `momwire_version` (o de `engineMeta`, que manda) |
| `impedanceReferenceOhm` | `reference_ohm` de los resultados, salvo que se pase `z0` |
| `sourceText` | la entrada en JSON canónico (claves ordenadas), para conservar geometría y materiales |
| `cards.GE` | no se deriva (no hay equivalente en la entrada) |

Parámetros de la entrada sin campo propio en el esquema (`insulation_*`, `distributed_rlc`, `junctions`, `extended_kernel`) no se pierden: quedan en `sourceText` y se anotan en `notes`, junto con los `advisories` del motor.

## Ganancia nula y datos no disponibles

- **Ganancia nula**: `momwire-api-3` entrega -200 dB (el piso `10·log10(1e-20)`) cuando no hay radiación, por ejemplo en θ = 90° sobre suelo. Se guarda como `null` en `gainDb`, `verticalDb` y `horizontalDb`, el mismo `null` que NEC2CG usa para -999,99 dB. Los máximos ignoran esos puntos. `notes` indica cuántos puntos son nulos.
- **Dato no disponible**: si los resultados no traen `gain_dbi`, el patrón queda vacío (`gainDb: []`, `pattern.status = "unavailable"`, ganancia máxima `null`).
- **Inconsistente**: un valor no numérico o no finito, una matriz que no coincide con la malla, o patrón en unas frecuencias y no en otras, es un error; no se rellena ni se interpola.

## Pruebas y límites

Las pruebas usan resultados reales de Momwire 0.99.0 (BS2 y Razor2P) de dos antenas, con sus entradas (`tests/fixtures/momwire_api/LEEME.md`). Casos reales observados: la ganancia nula aparece en θ = 0° y 90° de la vertical, y la componente φ de una vertical es nula en casi toda la malla (`horizontalDb` = null).

- `notes` copia los `advisories` del motor tal cual. Momwire repite el mismo aviso largo en cada frecuencia, así que con barridos largos `notes` crece (unos 45 KB con 35 frecuencias y 110 KB con 101).
- `wire_radius` no tiene campo en el esquema NEC2CG: queda en `sourceText`.
- No se hace validación científica de los resultados.
