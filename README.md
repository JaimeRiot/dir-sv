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
    IN["Dirección en texto libre<br/>«Frente a la iglesia, Colonia Escalón,<br/>79 Av. Norte, Casa #14-B, San Salvador»"]

    E1["1 · NORMALIZAR<br/>Limpia la cadena: NFC, quita caracteres invisibles,<br/>colapsa espacios y unifica 1ª / 2ª…<br/>Conserva original y crea vista sin tildes"]
    E2["2 · TERRITORIO<br/>Escanea de derecha a izquierda y resuelve<br/>departamento · municipio (44) · distrito (262)<br/>con alias, fuzzy acotado y desambiguación de homónimos"]
    E3["3 · REFERENCIAS<br/>Detecta «frente a», «contiguo a», «a 2 cuadras de»…<br/>y los extrae ANTES de tocar casa o vía<br/>para que la referencia no pise la dirección"]
    E4["4 · COMPONENTES<br/>Extrae asentamiento, vía, pasaje, polígono,<br/>unidad/casa y texto residual<br/>en orden de mayor a menor especificidad"]
    E5["5 · FORMATEAR Y CONFIAR<br/>Reconstruye la dirección canónica, arma el bloque<br/>DTE (departamento, municipio, complemento)<br/>y calcula confidence 0.00–1.00 + warnings"]

    CAT[("Catálogo oficial MH V 1.1<br/>14 departamentos<br/>44 municipios<br/>262 distritos + alias")]
    OUT["ParsedSvAddress<br/>formatted · settlement · streets · unit · reference<br/>territory · mhDte · confidence · warnings"]
    DTE["MhDteAddress<br/>departamento · municipio · complemento<br/>(listo para firmar un DTE)"]
    CLI["dir-sv-cli (bin dir-sv)<br/>parse · lookup · migrate · validate<br/>streaming CSV/JSON/NDJSON"]

    IN --> E1 --> E2 --> E3 --> E4 --> E5 --> OUT --> DTE
    E2 -.->|"consulta catálogo"| CAT
    CLI -->|"lee direcciones"| IN
    CLI -->|"entrega DTE"| DTE
    CAT -.->|"migra códigos 262 → 44 / lookup"| CLI

    style IN fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style OUT fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style DTE fill:#ffedd5,stroke:#ea580c,color:#1e293b
    style CAT fill:#dcfce7,stroke:#16a34a,color:#1e293b
    style CLI fill:#f3e8ff,stroke:#9333ea,color:#1e293b
    classDef stage fill:#e8eefc,stroke:#3b82f6,color:#0f172a
    class E1,E2,E3,E4,E5 stage
```

**Lectura del diagrama**

| Color | Qué representa |
|---|---|
| Azul | Etapas puras del pipeline (`packages/core/src/pipeline/`). Ninguna sale a la red: la misma entrada da siempre la misma salida. |
| Verde | Catálogo sellado en el build (`data/generated/catalog.compiled.ts`); viaja dentro del bundle y no se consulta en runtime. |
| Naranja | Proyección DTE: `toMhAddress()` y `dir-sv parse --dte` devuelven `{ departamento, municipio, complemento }`. |
| Morado | CLI `dir-sv-cli` (bin `dir-sv`); reutiliza exactamente el mismo parser. |

**Recorrido del input de ejemplo:** `"Frente a la iglesia, Colonia Escalón, 79 Av. Norte, Casa #14-B, San Salvador"`

| Etapa | Qué hace con este texto | Resultado |
|---|---|---|
| 1 · normalizar | NFC, espacios colapsados, conserva `79 Av. Norte` | `"frente a la iglesia, colonia escalon, 79 av. norte, casa #14-b, san salvador"` (vista `searchable`) |
| 2 · territorio | Escaneo derecha→izquierda | depto `06` San Salvador · municipio `23` San Salvador Centro · distrito `14` San Salvador (`matchType: "exact"`) |
| 3 · referencia | Extrae `"Frente a la iglesia"` del buffer | `reference: "Frente a la iglesia"` |
| 4 · componentes | Extrae asentamiento, vía y casa | `settlement: Colonia Escalón` · `streets: [Avenida 79 Norte]` · `unit: Casa 14-B` |
| 5 · formatear | Arma salida canónica y DTE | `mhDte: { departamento: "06", municipio: "23", complemento: "…" }` · `confidence: 1` |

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
    subgraph LIB["Librería dir-sv — funciones públicas"]
        A1["parseSvAddress(addr)<br/>Parsea y devuelve la dirección estructurada<br/>+ territorio + DTE + confidence"] --> A2["ParsedSvAddress<br/>Objeto completo ya troceado"]
        A3["toMhAddress(addr)<br/>Atajo que devuelve solo el bloque DTE"] --> A4["MhDteAddress<br/>{ departamento, municipio, complemento }"]
        A5["migrateLegacyTerritory({ depto, muni })<br/>Convierte código legado 262 → municipio 44"] --> A6["municipio44 + distrito<br/>Código nuevo CAT-013 + nombre distrito"]
        A7["validateMhAddress(mhDte)<br/>Valida que el DTE exista y cumpla el esquema"] --> A8["{ valid, errors }<br/>Resultado booleano + explicación"]
    end

    subgraph CLI["CLI dir-sv-cli (bin dir-sv)"]
        B1["parse<br/>Pasa una dirección por el pipeline"] --> A1
        B2["migrate<br/>Lee CSV/JSON/NDJSON y enriquece filas"] --> A3
        B3["validate<br/>Audita códigos y complementos de un archivo"] --> A7
        B4["lookup<br/>Busca depto, muni, distrito o CP desde terminal"] --> A6
    end

    style A2 fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style A4 fill:#ffedd5,stroke:#ea580c,color:#1e293b
    style A6 fill:#dcfce7,stroke:#16a34a,color:#1e293b
    style A8 fill:#dbeafe,stroke:#2563eb,color:#1e293b
```

### Ciclo de vida del catálogo (de dónde salen los códigos)

```mermaid
flowchart TD
    SRC["Fuente oficial del MH<br/>xlsx V 1.1 descargado de factura.gob.sv<br/>CAT-012 · CAT-013 · CAT-008"] --> RAW["data/raw/<br/>JSON crudos extraídos mecánicamente<br/>+ SOURCES.md con hash, fecha y versión"]
    RAW --> BUILD["pnpm catalog:build<br/>Valida 14 deptos / 44 munis / 262 distritos<br/>y recompila el catálogo"]
    BUILD --> GEN["data/generated/<br/>catalog.compiled.ts<br/>(índice compacto que viaja en el bundle)"]
    GEN --> VERIFY["pnpm catalog:verify<br/>Comprueba que el compilado esté al día<br/>y que los conteos sean 14 / 44 / 262"]
    VERIFY --> BUNDLE["Bundle dir-sv<br/>~15 KB gzip · 0 dependencias runtime"]
    BUNDLE --> API["parseSvAddress · migrateLegacyTerritory<br/>resolveTerritory · lookup"]
    DRIFT["Deriva conocida V1.0 → V1.1<br/>CAT-013 intercambió Cabañas Este/Oeste:<br/>ahora 10 = CABAÑAS ESTE · 11 = CABAÑAS OESTE<br/>y se añadió CAT-008"] -.->|"documentada en CHANGELOG y SOURCES"| RAW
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
