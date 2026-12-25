# Changelog

Todos los cambios notables de `dir-sv` se documentan en este archivo. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el versionado semántico.

## [0.1.0] — 2026-12-24

Primera versión publicada de `dir-sv` (librería) y `dir-sv-cli` (bin `dir-sv`).

### Añadido

- **Parser determinista en 5 etapas** (`normalize` → `territory` → `reference` → `components` → `formatter`/`confidence`) con máscara de spans y trazas de depuración.
- **Catálogo oficial MH V 1.1**: 14 departamentos (`CAT-012`), 44 municipios (`CAT-013`) y 262 distritos (`CAT-008`), con la relación distrito → municipio de 44 tomada del Decreto Legislativo No. 762.
- **API pública**: `parseSvAddress`, `toMhAddress`, `migrateLegacyTerritory`, `resolveTerritory`, `formatSvAddress`, `validateMhAddress`, `CATALOG_METADATA`, `CATALOG`, `DEPARTMENTS`, `MUNICIPALITIES`, `DISTRICTS`, `ALIASES`.
- **CLI en streaming** con 4 comandos: `parse`, `lookup`, `migrate` y `validate` (CSV, JSON y NDJSON; `--out`, `--review-out`, `--strict`, `--mode current-44|legacy-262`, `--min-confidence`). Memoria O(1) por fila: RSS estable ~94–102 MB en 500,000 filas (pico ~120 MiB).
- **Dataset de oro sintético de 300 casos** y reporte `pnpm report:accuracy` con gates §9 (territorial ≥ 97 %, asentamiento / vía / unidad ≥ 92 %). Test de privacidad `fixtures-privacy.test.ts`.
- **CI** con matriz de smoke tests: Node ESM, Node CJS, Bun y Deno.

### Cambiado / Decisiones de diseño

- **Códigos postales:** en `v0.1.0` todo `postalCode` es `null` y `CATALOG_METADATA.postalCodesIncluded === false`. El parser tolera códigos postales en el texto de entrada, pero **no los resuelve ni los inventa**. La tabla oficial de Correos de El Salvador se validará en `v0.2.0`.
- **`MhDteAddress`** conserva 3 campos (`departamento`, `municipio`, `complemento`); `distrito` (CAT-008) queda en `territory.district` y su soporte en el DTE será opt-in por versión de esquema (los JSON Schema del MH usan `additionalProperties: false`).
- **Deriva oficial del catálogo MH `V1.0 → V1.1`:** el proyecto fija la versión **1.1** (xlsx modificado 2026-06-29) como fuente. Entre la revisión archivada (2025-10-13) y la V 1.1:
  - `CAT-013` **intercambió los códigos de Cabañas Este/Oeste**: antes `10 = CABAÑAS OESTE`, `11 = CABAÑAS ESTE`; vigente `10 = CABAÑAS ESTE`, `11 = CABAÑAS OESTE`.
  - Se añadió `CAT-008` (distritos), ausente en la copia archivada.
  - `CAT-012` no cambió.
  - Los consumidores deben fijar la versión de catálogo (`CATALOG_METADATA.version`).
- **Nombres `CAT-008` abreviados** (`SAN FCO GOTERA`, `STA ROSA GUACHI`, …) se conservan en `cat008Name`; el nombre completo oficial se toma de la ley.

### Puntuación y rendimiento

- Bundle de `dir-sv`: 15.36 KB gzip / 42.70 KB min (techo ≤ 30 KB gzip).
- Latencia: ~28,900 direcciones/seg.
- Precisión sobre 300 fixtures sintéticos: 100 % territorial / asentamiento / vía / unidad / global (gates §9 en verde).
