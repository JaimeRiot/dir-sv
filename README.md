# dir-sv

Librería TypeScript + CLI para **parsear, normalizar, validar y migrar direcciones postales y territoriales de El Salvador** de forma determinista, local y sin dependencias de runtime.

> **Estado actual: `v0.1.0` listo para publicar.** 300 fixtures sintéticos con verdad de terreno (`pnpm report:accuracy`: 100% territorial/asentamiento/vía/unidad), API completa y 4 comandos del CLI en streaming. **Los códigos postales se emiten como `null` en `v0.1.0`** (`CATALOG_METADATA.postalCodesIncluded === false`) hasta validar la tabla oficial de Correos de El Salvador en `v0.2.0`.

## Estructura

```text
data/
  raw/            Fuentes oficiales vendorizadas + JSON crudos + SOURCES.md
  generated/      catalog.compiled.ts (generado por scripts/build-catalog.ts)
packages/
  core/           Paquete npm `dir-sv` (0 dependencias de runtime)
  cli/            Paquete npm `dir-sv-cli` (bin `dir-sv`)
scripts/
  build-catalog.ts        Valida 14/44/262 y compila el catálogo
  check-size.ts           Presupuesto de bundle (<= 20 KB gzip ideal, <= 30 KB techo)
  extract-mh-catalog.py   Extracción mecánica del xlsx oficial del MH
fixtures/         Dataset de oro 100 % sintético + test de privacidad
dir-sv-spec.md    Especificación técnica (v1.1.0)
```

## Comandos

```bash
pnpm install
pnpm catalog:build     # regenera data/generated/catalog.compiled.ts
pnpm catalog:verify    # valida catálogo y verifica que el compilado esté al día
pnpm typecheck
pnpm test
pnpm build             # build ESM + CJS + tipos de core y CLI
pnpm size              # presupuesto de bundle
pnpm verify            # todo lo anterior en secuencia
```

## Uso

```ts
import { parseSvAddress, toMhAddress, migrateLegacyTerritory } from "dir-sv";

const r = parseSvAddress("Colonia Escalón, Casa #14-B, San Salvador");
// r.territory -> { department: { code: "06", ... }, municipality: { code: "23", ... }, district: { legacyMhCode: "14", ... }, postalCode: null, ... }
// r.mhDte     -> { departamento: "06", municipio: "23", complemento: "Colonia Escalón, Casa #14-B, San Salvador" }

migrateLegacyTerritory({ departamento: "13", municipio: "19" });
// -> municipality44: { code: "28", name: "Morazán Sur" }, district: { legacyMhCode: "19", name: "San Francisco Gotera" }
```

`MhDteAddress` conserva 3 campos (`departamento`, `municipio`, `complemento`) y los esquemas DTE del MH declaran `additionalProperties: false`; el soporte de `distrito` (CAT-008) será opt-in por versión de esquema. El distrito resuelto ya está disponible en `territory.district`.

## CLI

```bash
node packages/cli/dist/bin.js parse "Colonia Escalón, Casa #14-B, San Salvador" --dte
node packages/cli/dist/bin.js lookup 3201
node packages/cli/dist/bin.js migrate clientes.csv --col direccion --dept-col depto --muni-col muni \
  --out clientes-enriquecidos.csv --review-out revision.csv --min-confidence 0.75 --strict
node packages/cli/dist/bin.js validate dte.csv --strict
```

`migrate` y `validate` procesan CSV, JSON y NDJSON por streaming con backpressure. Memoria medida en 500,000 filas: RSS estable ~94–102 MB, pico ~120 MiB, heapUsed 10–25 MB (objetivo del spec: `< 150 MB` RSS constante; ver §8 de la especificación).

## Fuentes del catálogo

Ver [`data/raw/SOURCES.md`](data/raw/SOURCES.md). Resumen:

- **CAT-008 / CAT-012 / CAT-013**: xlsx oficial del Ministerio de Hacienda, versión 1.1 (modificado 2026-06-29), descargado de `factura.gob.sv`.
- **Reestructuración 44 municipios / 262 distritos**: Decreto Legislativo No. 762, Ley Especial para la Reestructuración Municipal (D.O. N° 110, Tomo 439, 14/06/2023; vigente 01/05/2024).
- **Códigos postales**: no incluidos en `v0.1.0` (`postalCode: null`, `postalCodesIncluded: false`); pendiente de la tabla oficial de Correos de El Salvador para `v0.2.0`.
