# Listados reales de Momwire Razor2P

Los `.out` son la salida de `momwire-nec5-razor2p.exe` (Momwire 0.99.0, upstream v0.99.0, Steven Burns, licencia MIT) al ejecutar los decks `.nec` de esta carpeta en un runner Windows. Provienen de la carpeta `validacion/` de la Release [v0.99.0-es.1](https://github.com/sergiozxp/momwire-nec5-razor2p-windows/releases/tag/v0.99.0-es.1) de `sergiozxp/momwire-nec5-razor2p-windows`.

- Se conservan byte a byte (con saltos CRLF): `.gitattributes` los marca como `-text`.
- `referencia.json` son valores medidos por ese repositorio, para regresión. No están certificados ni contrastados con otro motor.
- No modificar estos archivos: si cambia el formato del motor, añadir listados nuevos y regenerar `tests/golden` con `python tools/make_golden.py`.
