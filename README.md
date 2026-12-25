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

## Cómo funciona el proyecto

`dir-sv` es un **pipeline determinístico de 5 etapas** sobre una cadena de texto: no hay modelos de lenguaje ni heurísticas opacas; cada etapa recibe un estado, consume los fragmentos que reconoce (tracking de *spans*) y devuelve el estado enriquecido. El territorio se ancla al catálogo oficial del MH (`CAT-012` / `CAT-013` / `CAT-008`) y la salida es un objeto TypeScript + un bloque listo para un DTE.

```mermaid
flowchart TD
    E1["1 normalize"] --> E2["2 territory"]
    E2 --> E3["3 reference"]
    E3 --> E4["4 components"]
    E4 --> E5["5 formatter + confidence"]

    IN["Dirección en texto libre"] --> E1
    E5 --> OUT["ParsedSvAddress"]
    OUT --> RT["MhDteAddress"]
    CLI["dir-sv-cli"] --> IN
    CLI --> RT
    E2 -.-> CAT[("Catálogo MH V 1.1")]
    CAT -.-> CLI

    style IN fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style OUT fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style RT fill:#ffedd5,stroke:#ea580c,color:#1e293b
    style CAT fill:#dcfce7,stroke:#16a34a,color:#1e293b
    style CLI fill:#f3e8ff,stroke:#9333ea,color:#1e293b
    classDef stage fill:#e8eefc,stroke:#3b82f6,color:#0f172a
    class E1,E2,E3,E4,E5 stage
```

**Lectura del diagrama**

| Color | Significado |
|---|---|
| Azul | Etapas puras del pipeline (`packages/core/src/pipeline/`). Ninguna etapa usa red ni modelos externos; la misma entrada produce siempre la misma salida. |
| Verde | Catálogo sellado. Se compila en build a `data/generated/catalog.compiled.ts` (14/44/262 + alias) y viaja dentro del bundle. |
| Naranja | Proyección DTE: `toMhAddress()` y `dir-sv parse --dte` devuelven `{ departamento, municipio, complemento }` listo para firmar. |
| Morado | CLI `dir-sv-cli` (bin `dir-sv`): `parse`, `lookup`, `migrate`, `validate`. `migrate`/`validate` usan streaming con backpressure. |

**Input de ejemplo:** `"Frente a la iglesia, Colonia Escalón, 79 Av. Norte, Casa #14-B, San Salvador"`

- `normalize` → NFC, espacios colapsados, `"79 Av. Norte"` conservado.
- `territory` → escaneo de derecha a izquierda: `San Salvador` → depto `06`, municipio `23`, distrito `14`.
- `reference` → extrae `"Frente a la iglesia"` y lo quita del buffer de componentes.
- `components` → `settlement: Colonia Escalón`, `streets: [Avenida 79 Norte]`, `unit: Casa 14-B`.
- `formatter` → `formatted` canónico, `mhDte` DTE y `confidence = 1.00`.

### Ejemplo con el resultado real

```ts
import { parseSvAddress } from "dir-sv";

const r = parseSvAddress("Frente a la iglesia, Colonia Escalón, 79 Av. Norte, Casa #14-B, San Salvador");
```

| Campo | Valor |
|---|---|
| `formatted` | `Colonia Escalón, Avenida 79 Norte, Casa #14-B, Frente a la iglesia, San Salvador` |
| `settlement` | `{ type: "Colonia", name: "Escalón" }` |
| `streets[0]` | `{ type: "Avenida", name: "79", cardinal: "Norte", bis: false, kilometer: null }` |
| `unit` | `{ type: "Casa", value: "14-B" }` |
| `reference` | `Frente a la iglesia` |
| `territory` | `San Salvador` → `San Salvador Centro` (CAT-013 `23`) → `San Salvador` (CAT-008 `14`), depto `06`, `matchType: "exact"` |
| `mhDte` | `{ departamento: "06", municipio: "23", complemento: "…" }` |
| `confidence` | `1` · `areaType: "urban"` · `warnings: []` |

### Uso por la librería y por el CLI

```mermaid
flowchart TD
    subgraph LIB["Librería dir-sv"]
        A1["parseSvAddress(addr)"] --> A2["ParsedSvAddress"]
        A3["toMhAddress(addr)"] --> A4["MhDteAddress"]
        A5["migrateLegacyTerritory({depto, muni})"] --> A6["municipio44 + distrito"]
        A7["validateMhAddress(mhDte)"] --> A8["{ valid, errors }"]
    end

    subgraph CLI["CLI dir-sv-cli"]
        B1["parse"] --> A1
        B2["migrate"] --> A3
        B3["validate"] --> A7
        B4["lookup"] --> A6
    end

    style A2 fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style A4 fill:#ffedd5,stroke:#ea580c,color:#1e293b
    style A6 fill:#dcfce7,stroke:#16a34a,color:#1e293b
    style A8 fill:#dbeafe,stroke:#2563eb,color:#1e293b
```

### Ciclo de vida del catálogo (de dónde salen los códigos)

```mermaid
flowchart TD
    SRC["Fuente oficial MH\nxlsx V 1.1"] --> RAW["data/raw/\nCAT-012 · CAT-013 · CAT-008"]
    RAW --> BUILD["pnpm catalog:build"]
    BUILD --> GEN["data/generated/\ncatalog.compiled.ts"]
    GEN --> VERIFY["pnpm catalog:verify\nvalida 14 / 44 / 262"]
    VERIFY --> BUNDLE["Bundle dir-sv\n~15 KB gzip"]
    BUNDLE --> API["parseSvAddress · migrateLegacyTerritory\nresolveTerritory · lookup"]
    DRIFT["Deriva V1.0 → V1.1\nCAT-013: 10 = CABAÑAS ESTE\n11 = CABAÑAS OESTE"] -.-> RAW
    style SRC fill:#f1f5f9,stroke:#475569,color:#1e293b
    style DRIFT fill:#fee2e2,stroke:#dc2626,color:#1e293b
    style BUNDLE fill:#dbeafe,stroke:#2563eb,color:#1e293b
```

Los códigos nunca se escriben a mano: los `JSON` de `data/raw/` se extraen mecánicamente del xlsx oficial y el compilado se regenera con `pnpm catalog:build`. Cualquier cambio de versión del MH se registra en `CHANGELOG.md` y `data/raw/SOURCES.md` antes de tocar el catálogo.

## Fuentes del catálogo

Ver [`data/raw/SOURCES.md`](data/raw/SOURCES.md). Resumen:

- **CAT-008 / CAT-012 / CAT-013**: xlsx oficial del Ministerio de Hacienda, versión 1.1 (modificado 2026-06-29), descargado de `factura.gob.sv`.
- **Reestructuración 44 municipios / 262 distritos**: Decreto Legislativo No. 762, Ley Especial para la Reestructuración Municipal (D.O. N° 110, Tomo 439, 14/06/2023; vigente 01/05/2024).
- **Códigos postales**: no incluidos en `v0.1.0` (`postalCode: null`, `postalCodesIncluded: false`); pendiente de la tabla oficial de Correos de El Salvador para `v0.2.0`.
