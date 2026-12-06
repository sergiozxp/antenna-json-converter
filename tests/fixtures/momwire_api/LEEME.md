# Fixtures de `momwire-api-3` (datos reales)

Entradas y resultados generados con `momwire_api.py` de [momwire-python](https://github.com/sergiozxp/momwire-python) y Momwire 0.99.0 (aceleración C++), solvers `bs2` y `razor2p`, el 2026-12-06:

| Antena | Entrada (sin modificar) | Resultados |
|---|---|---|
| Dipolo plegado de 20 m con forro de PVC (101 frecuencias, 13,7–14,7 MHz, Z0 300 Ω, `wire_conductivity` escalar) | `E_plegado_20m_PVC-entrada.json` | `E_plegado_20m_PVC-bs2-resultados.json.gz`, `…-razor2p-resultados.json.gz` |
| Vertical de 20 m con 4 radiales de 5 m a 5 cm del suelo (35 frecuencias, 13–14,7 MHz, `wire_radius` y `wire_conductivity` por hilo) | `F_vertical_20m_radiales_5cm-entrada.json` | `F_vertical_20m_radiales_5cm-bs2-resultados.json.gz`, `…-razor2p-resultados.json.gz` |

Los resultados son los de Momwire sin cambiar ningún valor: solo se guardaron sin sangrías y comprimidos con gzip (pesan 18 MB sin comprimir). Los casos `api-mapeo-*` y `api-error-*` de `tests/cases.json` derivan de estos datos con pequeñas mutaciones en memoria (otro tipo de suelo, sin patrón, un dato dañado); sus resultados no son físicos y solo prueban la conversión.
