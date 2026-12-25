# Especificación Técnica: `dir-sv`

**Versión del documento:** 1.1.0  
**Estado:** resoluciones de diseño de Fase 0 incorporadas (2026-12-24)  
**Licencia objetivo:** MIT  
**Runtime objetivo:** Node.js 20+, Bun, Deno y navegadores modernos (ESM + CJS)

---

## 1. Visión general y alcance

`dir-sv` es una librería open-source y herramienta CLI en TypeScript para **parsear, normalizar, validar y migrar direcciones postales y territoriales de El Salvador** de forma 100% determinística, local y sin dependencias de APIs externas ni modelos de lenguaje.

Resuelve tres problemas recurrentes en software salvadoreño (POS, ERPs, e-commerce, delivery, CRMs y sistemas de facturación electrónica DTE):

1. **Estructuración de texto libre:** Convierte direcciones escritas con convenciones locales (*colonia, pasaje, polígono, senda, cantón, caserío, referencias relativas*) en un objeto JSON tipado.
2. **Migración territorial 262 → 44/262:** Mapea automáticamente registros legados (262 municipios históricos, abreviaturas y coloquialismos) a la división político-administrativa vigente (**14 departamentos, 44 municipios y 262 distritos**).
3. **Compatibilidad directa con el Ministerio de Hacienda (DTE):** Proyecta cualquier dirección al bloque oficial `direccion` (`departamento`, `municipio`, `complemento`) alineado con los catálogos `CAT-012` y `CAT-013`.

### Principios de diseño
* **Cero dependencias de runtime en el núcleo (`core`):** Sin llamadas HTTP, sin binarios nativos y compatible con entornos serverless/edge y navegador.
* **Determinismo e idempotencia:** La misma entrada con las mismas opciones produce siempre la misma salida; parsear una dirección ya formateada por `dir-sv` debe devolver el mismo resultado estructurado.
* **Transparencia ante ambigüedad:** Nunca adivina silenciosamente en casos homónimos (por ejemplo, *San Isidro* sin departamento); devuelve puntuación de confianza, advertencias y candidatos alternativos.
* **Velocidad para procesamiento batch:** Procesamiento en memoria capaz de limpiar cientos de miles de registros en segundos.

### Fuera de alcance (explícito)
* Geocodificación a coordenadas GPS (`lat`/`lng`) o consulta a Google Maps / OpenStreetMap.
* Validación de existencia física de una casa o número de inmueble en catastro.
* Direcciones internacionales fuera de El Salvador (solo se contempla detección básica para marcar `isForeign: true` o código `00` si se habilita).

---

## 2. Arquitectura y estructura del repositorio

Se plantea un repositorio único con publicación modular vía `package.json` `exports` (o monorepo ligero con `pnpm` si el CLI requiere dependencias propias como parsers de CSV). La estructura recomendada mantiene el núcleo totalmente aislado del CLI:

```text
dir-sv/
├── data/
│   ├── raw/
│   │   ├── SOURCES.md                  # Procedencia, versión, fecha y hash de cada fuente
│   │   ├── sources/                    # Archivos oficiales vendorizados (xlsx MH, ley DL-762, schemas)
│   │   ├── mh-cat-008-distritos.json   # CAT-008 (262 distritos, incluye fila 00)
│   │   ├── mh-cat-012-departamentos.json
│   │   ├── mh-cat-013-municipios.json
│   │   ├── reestructuracion-44-262.json
│   │   ├── codigos-postales-sv.json
│   │   └── aliases-coloquiales.json
│   └── generated/
│       └── catalog.compiled.ts        # Índice compacto/columnar generado en build
├── packages/
│   ├── core/
│   │   ├── src/
│   │   │   ├── index.ts               # Exports públicos principales
│   │   │   ├── types.ts               # Contratos TypeScript
│   │   │   ├── pipeline/
│   │   │   │   ├── normalize.ts       # Etapa 1: limpieza y normalización
│   │   │   │   ├── territory.ts       # Etapa 2: detección territorial y desambiguación
│   │   │   │   ├── reference.ts       # Etapa 3: extracción de puntos de referencia
│   │   │   │   ├── components.ts      # Etapa 4: asentamiento, vía, polígono, casa
│   │   │   │   ├── formatter.ts       # Etapa 5: formateo canónico y salida DTE
│   │   │   │   └── confidence.ts      # Cálculo de score y warnings
│   │   │   ├── dictionaries/
│   │   │   │   ├── abbreviations.ts   # Mapa contextual de abreviaturas SV
│   │   │   │   ├── settlement-types.ts
│   │   │   │   ├── street-types.ts
│   │   │   │   └── reference-cues.ts
│   │   │   ├── mh/
│   │   │   │   ├── dte-mapper.ts      # Conversión y validación DTE
│   │   │   │   └── legacy-migrator.ts # Migración códigos 262 -> 44
│   │   │   └── utils/
│   │   │       ├── fuzzy.ts           # Distancia Damerau-Levenshtein acotada
│   │   │       └── text.ts            # Remoción de diacríticos y tokenización
│   │   └── tests/
│   └── cli/
│       ├── src/
│       │   ├── bin.ts                 # Entrypoint `dir-sv`
│       │   ├── commands/
│       │   │   ├── parse.ts
│       │   │   ├── migrate.ts         # Streaming CSV / JSON / NDJSON
│       │   │   ├── validate.ts
│       │   │   └── lookup.ts
│       │   └── io/
│       └── tests/
├── fixtures/
│   ├── urban-amss.json                # Área Metropolitana de San Salvador
│   ├── urban-interior.json            # Cabeceras departamentales y ciudades
│   ├── rural-cantones.json            # Cantones, caseríos, carreteras, km
│   ├── messy-realworld.json           # Errores tipográficos, WhatsApp, OCR
│   ├── ambiguous-homonyms.json        # Distritos homónimos y bordes
│   └── fixtures-privacy.test.ts       # Falla el CI si hay teléfonos, DUI, correos o @handles
├── scripts/
│   ├── build-catalog.ts               # Valida fuentes raw y compila índice
│   ├── check-size.ts                  # Presupuesto de bundle (minificado + gzip)
│   └── extract-mh-catalog.py          # Extracción mecánica xlsx oficial -> JSON crudo
└── package.json
```

---

## 3. Modelo de datos y contratos TypeScript

### 3.1 Tipos de entrada y opciones

```ts
export type MhCatalogMode = "current-44" | "legacy-262";

export interface ParseOptions {
  /** Pista opcional para desambiguar distritos homónimos (código MH "01"-"14" o nombre). */
  defaultDepartment?: string;
  /** Pista opcional de municipio o distrito si el sistema ya lo captura aparte. */
  defaultDistrict?: string;
  /** Versión del catálogo MH CAT-013 a emitir en `mhDte`. Por defecto: "current-44". */
  mhCatalogMode?: MhCatalogMode;
  /** Umbral máximo de distancia de edición para fuzzy matching territorial (0 a 2). Por defecto: 1. */
  maxFuzzyDistance?: 0 | 1 | 2;
  /** Si es true, incluye el detalle de tokens intermedios para depuración. */
  debug?: boolean;
}
```

### 3.2 Objeto de salida principal (`ParsedSvAddress`)

```ts
export type SettlementType =
  | "Colonia"
  | "Residencial"
  | "Urbanización"
  | "Barrio"
  | "Reparto"
  | "Condominio"
  | "Comunidad"
  | "Lotificación"
  | "Cantón"
  | "Caserío"
  | "Parcelación"
  | "Finca"
  | "Zona";

export type StreetType =
  | "Calle"
  | "Avenida"
  | "Bulevar"
  | "Alameda"
  | "Carretera"
  | "Autopista"
  | "Prolongación"
  | "Diagonal"
  | "Final"
  | "Desvío";

export type CardinalDirection = "Norte" | "Sur" | "Oriente" | "Poniente";

export interface Settlement {
  type: SettlementType;
  name: string;
  stage?: string | null; // Ej. "Etapa 2", "II Etapa", "Fase 1"
}

export interface StreetComponent {
  type: StreetType;
  name: string;
  cardinal?: CardinalDirection | null;
  bis?: boolean;
  kilometer?: string | null; // Ej. "12.5" en "Carretera Troncal del Norte Km 12.5"
}

export interface PassageComponent {
  type: "Pasaje" | "Senda" | "Callejón" | "Avenida Interna";
  value: string;
}

export interface UnitComponent {
  type: "Casa" | "Lote" | "Local" | "Apartamento" | "Bodega" | "Oficina" | "Edificio";
  value: string;
  level?: string | null; // Ej. "Nivel 2", "Planta Baja"
}

export interface TerritoryMatch {
  department: {
    code: string;       // MH CAT-012: "01".."14"
    name: string;       // Ej. "Morazán"
  };
  municipality: {
    code: string;       // MH CAT-013 vigente (44 municipios), único dentro del departamento
    name: string;       // Ej. "Morazán Sur"
  } | null;
  district: {
    legacyMhCode: string; // MH CAT-008 / CAT-013 histórico (262), único dentro del departamento
    name: string;         // Ej. "San Francisco Gotera"
  } | null;
  postalCode: string | null; // v0.1.0: siempre null (sin tabla oficial de Correos)
  matchType: "exact" | "alias" | "fuzzy" | "inferred-from-hint";
  ambiguous: boolean;
  /** Nivel de resolución alcanzado. En v0.1.0 postalCode siempre es null. */
  granularity: "district" | "municipality" | "department";
}

export interface MhDteAddress {
  departamento: string;  // 2 dígitos CAT-012
  municipio: string;     // 2 dígitos CAT-013 según mhCatalogMode
  complemento: string;   // 1..200 caracteres saneados
}

// CONFIRMADO EN FUENTE OFICIAL (Fase 0): los JSON Schema vigentes exigen `distrito` (CAT-008),
// pero `direccion` declara additionalProperties: false. No se agrega por defecto a MhDteAddress
// para no romper esquemas de 3 campos; se habilitará de forma explícita y opt-in por versión de
// esquema. Mientras tanto, el distrito vive en `territory.district`.

export type WarningCode =
  | "TERRITORY_NOT_FOUND"
  | "TERRITORY_AMBIGUOUS"
  | "TERRITORY_FUZZY_MATCH"
  | "COMPLEMENT_TRUNCATED"
  | "MISSING_HOUSE_OR_UNIT"
  | "UNPARSED_RESIDUAL_TEXT"
  | "CONFLICTING_DEPARTMENT_AND_DISTRICT"
  | "LEGACY_DISTRICT_REQUIRED"; // mhCatalogMode "legacy-262" sin distrito resuelto

export interface ParseWarning {
  code: WarningCode;
  message: string;
  meta?: Record<string, string | number>;
}

export interface DebugSpan {
  stage: string;
  field: string;
  start: number;
  end: number;
  text: string;
}

export interface DebugFuzzyEvaluation {
  token: string;
  candidate: string;
  distance: number;
}

export interface DebugInfo {
  spans: DebugSpan[];
  steps: string[];
  fuzzyEvaluations?: DebugFuzzyEvaluation[];
}

export interface ParsedSvAddress {
  raw: string;
  normalized: string;
  formatted: string;
  areaType: "urban" | "rural" | "unknown";

  settlement: Settlement | null;
  subSettlement: Settlement | null; // Ej. Cantón + Caserío, o Urbanización + Residencial
  streets: StreetComponent[];       // Permite intersecciones: "79 Av. Nte. y 9a Cll. Pte."
  polygon: string | null;           // Polígono / Block / Manzana / Grupo
  passage: PassageComponent | null;
  unit: UnitComponent | null;
  reference: string | null;
  residual: string | null;          // Texto que no encajó en ningún extractor

  territory: TerritoryMatch | null;
  territoryCandidates: TerritoryMatch[];
  mhDte: MhDteAddress | null;

  confidence: number;               // 0.00 a 1.00
  warnings: ParseWarning[];
  /** Solo presente si options.debug === true. */
  debug?: DebugInfo;
}

export interface LegacyMigrationResult {
  ok: boolean;
  changed: boolean;
  alreadyCurrent: boolean;
  department: { code: string; name: string } | null;
  municipality44: { code: string; name: string } | null;
  district: { legacyMhCode: string; name: string } | null;
  error?: string;
}

export interface CatalogMetadata {
  version: string;
  mhCat012Version: string;
  mhCat013Version: string;
  updatedAt: string; // YYYY-MM-DD
  counts: { departments: 14; municipalities: 44; districts: 262 };
  postalCodesIncluded: false; // v0.1.0
  sources: Array<{ name: string; url: string; retrievedAt: string }>;
}
```

### 3.3 Esquema del catálogo territorial (`data/raw`)

El catálogo compilado mantiene una relación explícita entre la división histórica y la vigente para evitar colisiones en `CAT-013` (donde el Ministerio de Hacienda mantuvo los códigos legados `01..N` por departamento y agregó los 44 municipios vigentes a continuación del último código legado de cada departamento):

```ts
export interface DistrictRecord {
  id: string;                     // Slug estable, ej. "morazan/san-francisco-gotera"
  name: string;                   // Nombre completo oficial (ley DL-762): "San Francisco Gotera"
  cat008Name: string;             // Abreviatura oficial del CAT-008: "SAN FCO GOTERA"
  departmentCode: string;         // "13"
  municipalityCode44: string;     // Código CAT-013 vigente (2 dígitos, único solo dentro del departamento)
  legacyMunicipalityCode: string; // Código CAT-008 / CAT-013 histórico (2 dígitos, único dentro del departamento)
  postalCode: string | null;      // v0.1.0: null hasta validar la tabla oficial de Correos en v0.2.0
  aliases: string[];              // Ej. ["gotera", "sf gotera", "sn fco gotera"]
  isDepartmentCapital: boolean;
}

export interface DepartmentRecord {
  code: string;                   // "01".."14"
  name: string;
  municipalities: MunicipalityRecord[];
}

export interface MunicipalityRecord {
  code: string;                   // "01".."N" por departamento (CAT-013)
  name: string;
  districts: DistrictRecord[];
}
```

> **Regla de integridad del catálogo:** Los códigos numéricos de `CAT-012` y `CAT-013` nunca se escriben a mano dentro de la lógica del parser. Se ingieren desde los JSON oficiales del Ministerio de Hacienda en `data/raw/` y pasan por un script de validación (`scripts/build-catalog.ts`) que verifica exactamente 14 departamentos, 44 municipios vigentes y 262 distritos sin huérfanos ni duplicados.

---

## 4. Pipeline determinístico de parsing

El procesamiento ocurre en cinco etapas secuenciales puras. Cada etapa recibe el estado anterior y devuelve un estado enriquecido más los fragmentos consumidos (tracking de spans) para no perder ni duplicar texto.

### Etapa 1: Preprocesamiento y normalización (`normalize.ts`)
1. Conversión Unicode `NFC` y limpieza de caracteres invisibles (`\u200B`, `\u00A0`, saltos de línea convertidos a comas).
2. Unificación de separadores múltiples (`,,`, `  `, `;`, `|`) preservando signos semánticos (`#`, `-`, `/`, `.`).
3. Conservación de una copia `raw` intacta y creación de una vista `searchable` (minúsculas, sin tildes) para matching rápido.
4. Normalización de numerales ordinales salvadoreños: `1a`, `1ra`, `1°`, `1ª` → `1ª`; `2da` → `2ª`; `3ra` → `3ª`; `9a` → `9ª`.

### Etapa 2: Extracción y resolución territorial (`territory.ts`)
1. **Escaneo priorizado de derecha a izquierda:** En El Salvador, el territorio suele aparecer al final (*"..., Ilopango, San Salvador"* o *"..., Gotera, Morazán"*). Escanear primero los últimos segmentos separados por coma evita falsos positivos con calles que llevan nombres de departamentos o distritos (por ejemplo, *"Calle San Antonio Abad"*, *"Colonia Santa Lucía"*, *"Avenida Cuscatlán"*, *"Bulevar La Libertad"*).
2. **Protección contra falsos positivos por prefijo:** Si un token territorial está precedido inmediatamente por un indicador de vía o asentamiento (`Col.`, `Res.`, `Av.`, `Cll.`, `Blvd.`, `Pje.`, `Parque`), no se consume como territorio salvo que reaparezca al final o no haya otro candidato.
3. **Resolución por jerarquía:**
   * Coincidencia exacta de par `(distrito, departamento)` o `(municipio44, departamento)` → confianza máxima.
   * Coincidencia por alias coloquial (`"Gotera"`, `"Sta. Tecla"`, `"Soya"`, `"S.M."`, `"S.S."`, `"S.A."`, `"Mejicanos"`, `"Antiguo"`, `"Ilobasco"`) o código postal salvadoreño de 4 dígitos (`CP 1101`, `3201`, etc.).
   * Coincidencia de distrito único a nivel nacional (ej. `Jocoro`, `Ilopango`, `Apopa`, `Metapán`) → infiere automáticamente municipio vigente y departamento.
   * **Desambiguación de homónimos:** Si el distrito existe en más de un departamento (ej. `San Isidro` en Cabañas y Morazán; `Guadalupe`, `San Antonio`, `San Rafael`, `El Rosario`, `San José`, `San Francisco`, `Mercedes`), se intenta resolver usando:
     1. Otro token territorial presente en la cadena.
     2. Código postal si existe.
     3. `options.defaultDepartment`.
     4. Si persiste la ambigüedad, se marca `ambiguous: true`, se agrega warning `TERRITORY_AMBIGUOUS` y se llena `territoryCandidates`.
   * **Orden determinístico de `territoryCandidates` (homónimos):**
     1. Coincidencia con `options.defaultDepartment` (si se provee).
     2. `isDepartmentCapital === true` primero.
     3. Tipo de match: `exact` > `alias` > `fuzzy` > `inferred-from-hint`.
     4. Orden estable por `departmentCode` (`"01"` a `"14"`) y luego nombre alfabético del distrito.
   * **Detección de conflictos:** Si el texto dice `"Ilopango, La Libertad"`, se reporta `CONFLICTING_DEPARTMENT_AND_DISTRICT` en `warnings` en lugar de ignorarlo en silencio.
   * **Resolución parcial y códigos postales:** Si solo se resuelve municipio o departamento, `granularity` es `"municipality"` o `"department"` y `municipality` puede ser `null` (solo en `"department"`). En `v0.1.0` **no se incluye tabla de códigos postales**: `postalCode` es siempre `null`, `CATALOG_METADATA.postalCodesIncluded === false`; los tokens `CP 3201` / `3201` presentes en el texto se consumen sin resolverlos ni inventarlos. La resolución de CP a nivel de distrito queda para `v0.2.0`.
4. **Fuzzy matching acotado:** Si no hay coincidencia exacta y `maxFuzzyDistance` es mayor que 0, se aplica Damerau-Levenshtein solo en tokens de al menos 5 caracteres (evita falsos positivos en palabras cortas) y únicamente en los segmentos finales.
   * `maxFuzzyDistance` por defecto es `1`.
   * Si el usuario activa `2`, la distancia 2 se permite **solo en tokens de 8 o más caracteres**; los tokens de 5 a 7 caracteres quedan limitados a distancia 1.
   * Si hay empate de distancia mínima entre dos candidatos, se marca `ambiguous: true` automáticamente y se emite `TERRITORY_AMBIGUOUS`.

### Etapa 3: Extracción de puntos de referencia (`reference.ts`)
Se ejecuta antes de parsear viviendas y calles secundarias para impedir que una referencia (*"frente a Calle Principal de Col. Las Flores"*) sobreescriba la dirección real del inmueble.

* Detecta disparadores salvadoreños en orden de longitud:
  * `frente a`, `frente al`, `enfrente de`, `contiguo a`, `contiguo al`, `a la par de`, `al costado norte/sur/oriente/poniente de`, `costado de`, `atrás de`, `detrás de`, `arriba de`, `abajo de`, `antes de llegar a`, `pasando`, `a media cuadra de`, `a [N] cuadras al [cardinal] de`, `a [N] metros de`, `por el/la`, `cerca de`, `esquina opuesta a`, `ref:`, `referencia:`.
* Todo el segmento desde el disparador hasta la siguiente frontera territorial (o fin de cadena) se extrae a `reference` y se remueve del buffer activo de componentes estructurales.

### Etapa 4: Extracción de componentes estructurales (`components.ts`)
Sobre el buffer restante se ejecutan extractores especializados en orden de especificidad:

1. **Unidad / Inmueble (`unit`):**
   * Patrones: `Casa #14-B`, `C. 14B`, `#22-A`, `No. 5`, `N° 12`, `Lote 8`, `Local 3-B`, `Apto. 204`, `Apt 4B`, `Bodega 2`, `Nivel 2` / `2do Nivel`.
   * Normalización de sufijos alfanuméricos: `14b`, `14 B`, `#14-b` → `14-B`.
2. **Polígono / Block / Etapa (`polygon`):**
   * Patrones: `Pol. G`, `Polígono 14`, `Pol. A-2`, `Block C`, `Bl. 5`, `Blk D`, `Manzana 3`, `Mz. B`, `Grupo 12`, `Zona 4`.
   * Etapas (`Etapa II`, `2da Etapa`, `Fase 1`) se vinculan a `settlement.stage`.
3. **Pasaje / Senda (`passage`):**
   * Patrones: `Pje. Los Pinos`, `Pasaje 4`, `Pje #3 Norte`, `Senda 4`, `Sda. 12`, `Callejón El Amate`.
4. **Vías e intersecciones (`streets`):**
   * Patrones de nomenclatura vial salvadoreña:
     * Cardinales numeradas: `79 Av. Nte.`, `9a Calle Poniente`, `4ª Cll. Ote.`, `25 Av. Sur`, `1a Av. Norte Bis`.
     * Vías nombradas: `Blvd. Los Próceres`, `Alameda Juan Pablo II`, `Calle El Mirador`, `Prolongación Masferrer Norte`.
     * Carreteras con kilometraje: `Carretera Panamericana Km 14.5`, `Carr. al Puerto de La Libertad Km 18`, `Carretera Ruta Militar Km 152`.
   * Soporte de intersecciones con conectores `y`, `e`, `esq.`, `esquina`, `entre ... y ...` para llenar múltiples entradas en `streets[]`.
5. **Asentamiento urbano y rural (`settlement` y `subSettlement`):**
   * Urbanos: `Col.`, `Res.`, `Urb.`, `Bo.` / `B°`, `Rep.`, `Cond.`, `Com.`, `Lot.`.
   * Rurales: `Cantón` (`Ctón.`), `Caserío` (`Cas.`), `Parcelación`, `Finca`.
   * Cuando coexisten un `Cantón` y un `Caserío` (muy común en zonas rurales de oriente, norte y occidente), `settlement` almacena el `Cantón` y `subSettlement` el `Caserío`, marcando `areaType: "rural"`.
6. **Texto residual (`residual`):**
   * Cualquier fragmento no reconocido se conserva en `residual` (y genera warning `UNPARSED_RESIDUAL_TEXT`) para garantizar que nunca se pierda información al construir el `complemento` del DTE.

### Etapa 5: Ensamblaje, proyección DTE y scoring (`formatter.ts`, `confidence.ts`)
* **Formato canónico (`formatted`):** Reconstruye la dirección en orden estándar legible y en Title Case respetando siglas (`Km`, `Norte`, números romanos `II`, `III`) y preposiciones (`de`, `del`, `la`, `las`, `los`, `el`, `y`).
* **Proyección DTE (`mhDte`):**
  * Solo se genera si `territory` fue resuelto sin conflicto crítico.
  * `departamento`: código `CAT-012` de 2 dígitos.
  * `municipio`: código `CAT-013` de 2 dígitos según `mhCatalogMode` (`current-44` por defecto).
  * **`legacy-262` sin distrito resuelto:** `mhDte` es `null` y se emite el warning `LEGACY_DISTRICT_REQUIRED`. Nunca se adivina el código legado.
  * `complemento`: incluye los componentes estructurados + `residual` + `reference` + nombre del distrito (cuando aplica en el esquema de 44 municipios, para que el reparto no pierda la localidad exacta).
  * **Saneamiento de `complemento`:** UTF-8 plano en una sola línea, sin `\r`, `\n`, tabuladores ni caracteres de control `0x00–0x1F`, sin emojis; espacios colapsados; `trim()`; longitud `1..200`.
  * Si supera los 200 caracteres del esquema oficial de Hacienda, recorta primero texto superfluo de `reference`, manteniendo intactos asentamiento, polígono, pasaje, casa y distrito, y emite `COMPLEMENT_TRUNCATED`.
* **Cálculo de `confidence` (0.00 a 1.00):**

| Factor | Peso máximo | Condición |
|---|---|---|
| Resolución territorial exacta | +0.40 | Exacta o alias verificado (+0.28 si fue fuzzy; +0.15 si es ambigua) |
| Asentamiento o vía principal identificada | +0.25 | Al menos `settlement` o `streets.length` mayor o igual a 1 |
| Identificador específico de ubicación | +0.20 | Presencia de `unit`, `passage`, `polygon` o `kilometer` |
| Limpieza de parseo (sin residual relevante) | +0.15 | `residual` vacío o menor al 10% del texto útil |
| Penalizaciones | -0.10 a -0.35 | Conflicto depto/distrito (-0.35), truncamiento DTE (-0.05) |

  * **Ambigüedad (resolución Fase 0):** no se acumula penalización extra. Si `territory.ambiguous === true`, el factor territorial aporta `+0.15` (en lugar de `+0.40`) y se elimina el `-0.20` que figuraba en borradores previos.
  * **Techo duro:** si `territory.ambiguous === true`, `confidence` se limita a un máximo de `0.65` (siempre por debajo del umbral por defecto `0.75` de `--min-confidence`).
  * El resultado final siempre hace `clamp(0, 1)`.
  * `validateMhAddress(res.mhDte, mode).valid === true` siempre que `res.mhDte !== null`.

---

## 5. Diccionario lingüístico salvadoreño (reglas base)

| Categoría | Variantes de entrada reconocidas | Forma canónica |
|---|---|---|
| Asentamientos | `col`, `col.`, `cl.`, `colonia` | `Colonia` |
| Asentamientos | `res`, `res.`, `resid`, `residencial` | `Residencial` |
| Asentamientos | `urb`, `urb.`, `urbaniz`, `urbanizacion` | `Urbanización` |
| Asentamientos | `bo`, `bo.`, `b°`, `bº`, `barrio` | `Barrio` |
| Asentamientos | `cton`, `cton.`, `ctón`, `canton` | `Cantón` |
| Asentamientos | `cas`, `cas.`, `caserio` | `Caserío` |
| Asentamientos | `lot`, `lot.`, `lotif`, `lotificacion` | `Lotificación` |
| Asentamientos | `cond`, `cond.`, `condominio` | `Condominio` |
| Asentamientos | `rep`, `rep.`, `reparto` | `Reparto` |
| Vías | `cll`, `cll.`, `c.`, `calle` | `Calle` |
| Vías | `av`, `av.`, `ave`, `ave.`, `avenida` | `Avenida` |
| Vías | `blvd`, `blvd.`, `blv`, `bulevar`, `boulevard` | `Bulevar` |
| Vías | `carr`, `carr.`, `carret`, `carretera`, `ca-1`, `rn-18` | `Carretera` |
| Vías | `prol`, `prol.`, `prolong`, `prolongacion` | `Prolongación` |
| Cardinales | `nte`, `nte.`, `n.` / `pte`, `pte.`, `p.` / `ote`, `ote.`, `o.` | `Norte` / `Poniente` / `Oriente` |
| Subdivisiones | `pol`, `pol.`, `polig`, `poligono` / `bl`, `blk`, `block` | `Polígono` / `Block` |
| Subdivisiones | `pje`, `pje.`, `psje`, `pasaje` / `sda`, `sda.`, `senda` | `Pasaje` / `Senda` |
| Inmuebles | `casa`, `csa`, `#`, `no.`, `n°` / `apto`, `apt` / `loc` | `Casa` / `Apartamento` / `Local` |
| Abreviaturas depto. | `s.s.`, `ss` / `s.m.`, `sm` / `s.a.`, `sa` / `l.l.` / `s.v.` | `San Salvador` / `San Miguel` / `Santa Ana` / `La Libertad` / `San Vicente` |
| Coloquialismos | `gotera`, `soya`, `sta tecla`, `sta ana`, `san fco gotera`, `puerto`, `antiguo`, `cojute`, `zaca`, `sensunte`, `ilobasco` | Distritos oficiales correspondientes (con validación de contexto para términos cortos como `puerto`) |

---

## 6. API Pública (`dir-sv`)

```ts
import {
  parseSvAddress,
  toMhAddress,
  migrateLegacyTerritory,
  resolveTerritory,
  formatSvAddress,
  validateMhAddress,
} from "dir-sv";
```

### Funciones principales

| Función | Firma resumida | Propósito |
|---|---|---|
| `parseSvAddress` | `(input: string, options?: ParseOptions) => ParsedSvAddress` | Pipeline completo de parsing, normalización, territorio y DTE. |
| `toMhAddress` | `(input: string, options?: ParseOptions) => { ok: boolean; value?: MhDteAddress; warnings: ParseWarning[] }` | Atajo directo para construir el bloque `direccion` listo para firmar un DTE. |
| `migrateLegacyTerritory` | `(input: { departamento: string; municipio: string }) => LegacyMigrationResult` | Convierte un par legado `(CAT-012, CAT-013 antiguo)` o nombres antiguos al nuevo código `CAT-013` (44 municipios) conservando el nombre del distrito original. |
| `resolveTerritory` | `(query: string, options?: Pick<ParseOptions, "defaultDepartment" \| "maxFuzzyDistance">) => TerritoryMatch[]` | Resuelve únicamente territorio a partir de texto libre, abreviatura o código postal (útil para autocompletado y limpieza de columnas separadas). |
| `formatSvAddress` | `(parsed: ParsedSvAddress, style?: "standard" \| "compact" \| "dte") => string` | Renderiza una dirección estructurada en formato legible, compacto para etiquetas de envío o complemento DTE. |
| `validateMhAddress` | `(addr: MhDteAddress, mode?: MhCatalogMode) => { valid: boolean; errors: string[] }` | Valida que el código de departamento exista, que el código de municipio pertenezca a ese departamento en el catálogo seleccionado, que en `legacy-262` exista un distrito resoluble y que `complemento` cumpla longitud, charset y una sola línea. |

`LegacyMigrationResult` y `CatalogMetadata` se definen en §3.2. `migrateLegacyTerritory` devuelve `ok: false` con `error` cuando el par no existe o el municipio no pertenece al departamento; `changed` indica si el código de municipio cambió; `alreadyCurrent` indica que el código recibido ya es el vigente de 44.

### Ejemplo de migración de tabla legada (262 → 44)

```ts
import { migrateLegacyTerritory } from "dir-sv";

const migrated = migrateLegacyTerritory({
  departamento: "13",
  municipio: "19", // Código histórico de San Francisco Gotera en CAT-013 legado
});
// {
//   department: { code: "13", name: "Morazán" },
//   municipality44: { code: "28", name: "Morazán Sur" },
//   district: { legacyCode: "19", name: "San Francisco Gotera" },
//   changed: true
// }
```

---

## 7. Especificación del CLI (`dir-sv`)

Pensado para equipos que necesitan migrar bases de clientes existentes sin escribir scripts desde cero.

### Comandos

1. **`dir-sv parse "<dirección>"`**
   * Flags: `--json`, `--dte`, `--default-dept <codigo|nombre>`, `--pretty`.
   * Imprime en `stdout` el objeto parseado o solo el bloque `mhDte`.
2. **`dir-sv migrate <archivo>`**
   * Soporta `.csv`, `.json` y `.ndjson` por streaming (uso constante de memoria para archivos de más de 500,000 filas).
   * Flags:
     * `--col <nombre>`: columna con la dirección en texto libre.
     * `--dept-col <nombre>` y `--muni-col <nombre>`: columnas legadas opcionales (se usan como pista o migración directa).
     * `--out <archivo>`: archivo enriquecido con columnas `sv_depto_cod`, `sv_muni44_cod`, `sv_distrito`, `sv_cp`, `sv_complemento_dte`, `sv_confidence`.
     * `--review-out <archivo>`: separa automáticamente filas con confianza por debajo del umbral o con advertencias de ambigüedad/conflicto para revisión humana.
     * `--min-confidence <0..1>`: umbral de aceptación automática (por defecto `0.75`).
     * `--mode <current-44|legacy-262>`: versión `CAT-013` de salida.
     * `--strict`: si hay registros inválidos o con confianza menor a `--min-confidence`, termina con código de salida `2` (aunque escriba la salida).
3. **`dir-sv validate <archivo>`**
   * Audita un CSV, JSON o NDJSON de direcciones DTE existentes e imprime estadísticas de registros válidos, códigos obsoletos de 262 municipios y complementos que exceden 200 caracteres.
   * Acepta CSV/NDJSON con columnas configurables o un JSON de objetos con la misma estructura:
     * `--dept-col <nombre>` (por defecto `departamento`)
     * `--muni-col <nombre>` (por defecto `municipio`)
     * `--comp-col <nombre>` (por defecto `complemento`)
   * `--strict`: devuelve código de salida `2` si existe al menos un registro inválido.
4. **`dir-sv lookup <consulta>`**
   * Búsqueda rápida de departamento, municipio (44), distrito (262), códigos MH y código postal desde la terminal.

### Códigos de salida (`exit codes`)
* `0`: Operación exitosa (todos los registros procesados sin errores fatales).
* `1`: Error de argumentos, archivo inexistente o fallo de I/O.
* `2`: Validación fallida en `dir-sv validate` o registros bajo umbral cuando se activa `--strict` (útil en pipelines CI/CD).

---

## 8. Estrategia de catálogo, tamaño de bundle y rendimiento

| Métrica | Objetivo | Cómo se garantiza |
|---|---|---|
| Dependencias runtime (`core`) | `0` | Algoritmos propios de normalización, regex precompiladas y fuzzy matching acotado. |
| Tamaño del bundle (`core` + catálogo) | Ideal `<= 20 KB` gzip; techo duro aceptable `<= 30 KB` gzip (minificado) | Índices normalizados compactos y columnares en `catalog.compiled.ts`, sin repetición de strings de departamentos/municipios; medición en CI con `scripts/check-size.ts` desde Fase 0/1. |
| Latencia por dirección | Menor a 0.5 ms en promedio (más de 2,000 dir/seg en 1 núcleo) | Lookup O(1) en `Map` para coincidencias exactas/alias; fuzzy solo como fallback en segmentos finales. |
| Memoria en CLI `migrate` | `< 150 MB` RSS constante en CSV de 500k filas | Procesamiento línea por línea con Node Streams (`csv-parse` + `createWriteStream` con backpressure; `writeChunk` hace `await` de `drain` y retira los listeners `error`/`drain` al reanudar). Solo se retienen contadores y encabezados: O(1). **Benchmark real (Node 22, macOS, `migrate` sobre CSV de 500,000 filas): RSS estable ~94–102 MB en los puntos de control 100k→500k, pico `maximum resident set size` 125,485,056 B (~120 MiB), heapUsed 10–25 MB.** Sin retención accidental ni aviso `MaxListenersExceededWarning`. |

### Actualización de catálogos oficiales
* El paquete incluye un campo exportado `CATALOG_METADATA` con la versión y fecha de corte de `CAT-012` y `CAT-013`.
* Un comando `pnpm catalog:verify` en CI valida consistencia referencial: cada uno de los 262 distritos debe apuntar a un municipio válido dentro de los 44 y a un departamento válido dentro de los 14, y ningún código `CAT-013` vigente puede colisionar con otro dentro del mismo departamento.

---

## 9. Estrategia de pruebas y calidad

### Categorías de pruebas (Vitest)
1. **Pruebas unitarias por etapa:** Cobertura individual de `normalize`, `territory`, `reference`, `components`, `formatter` y `legacy-migrator`.
2. **Dataset de oro comunitario (`fixtures/`):** 150 direcciones en Fase 1 y **300 como gate obligatorio de `v0.1.0`** (meta de 1,000+ en v1.0), **100 % sintéticas y realistas**: patrones reales y nombres públicos de colonias/calles/cantones, con números de casa/polígono inventados y cero datos personales. Distribución:
   * 35% AMSS (San Salvador, Santa Tecla, Antiguo Cuscatlán, Soyapango, Ilopango, Apopa, Mejicanos).
   * 25% ciudades y cabeceras del interior (San Miguel, Santa Ana, Sonsonate, San Francisco Gotera, La Unión, Usulután, Zacatecoluca, Chalatenango, Sensuntepeque).
   * 20% zonas rurales (cantones, caseríos, carreteras, kilómetros, desvíos).
   * 20% casos difíciles (sin comas, todo en mayúsculas, errores de ortografía, referencias largas, direcciones copiadas de WhatsApp y distritos homónimos).
   * **Test de privacidad (`fixtures/fixtures-privacy.test.ts`):** falla el CI si detecta teléfonos salvadoreños, DUIs, correos electrónicos o `@handles` en cualquier fixture.
3. **Pruebas de propiedades (invariantes):**
   * Nunca lanza excepciones no controladas ante strings vacíos, emojis, HTML o textos de 10,000 caracteres.
   * `validateMhAddress(res.mhDte).valid === true` siempre que `res.mhDte !== null`.
   * Idempotencia: `parseSvAddress(res.formatted).territory` igual a `res.territory` y componentes principales equivalentes.
   * Si `territory.ambiguous === true`, `confidence <= 0.65` y `mhDte` no se emite con una elección silenciosa.
   * Orden determinístico de `territoryCandidates` verificable con los mismos insumos.
4. **Calibración de fuzzy:** casos con `maxFuzzyDistance: 2` donde un token de 5–7 caracteres no puede superar distancia 1, tokens de 8+ sí, y empates de distancia mínima producen `ambiguous: true`.
5. **Benchmarks automatizados:** Script en `benchmarks/` que mide direcciones/segundo y evita regresiones de rendimiento (especialmente catastrófico backtracking en regex — todas las expresiones regulares deben ser de tiempo lineal).

### Umbrales de aceptación para lanzar v1.0
* Precisión de resolución territorial mayor o igual al **97%** sobre el dataset de oro (y 100% en detección de ambigüedad real sin falsos positivos silenciosos).
* Precisión de extracción de asentamiento/vía/casa mayor o igual al **92%**.
* Cobertura de código en `core` mayor o igual al **90%**.

---

## 10. Roadmap de desarrollo

> **Estado (2026-12-24):** `v0.1.0` listo para publicar. Catálogo MH sellado con fuentes oficiales (14/44/262 + CAT-008), `postalCode: null` y `postalCodesIncluded: false`, API completa de `dir-sv`, CLI con 4 comandos en streaming, 300 fixtures sintéticos y reporte `pnpm report:accuracy` (100% en territorial/asentamiento/vía/unidad, gates §9 verdes), `pnpm test` 351/351, bundle 15.36 KB gzip, ~28,900 dir/seg, CLI `migrate` con RSS constante ~94–102 MB en 500k filas.

### Fase 1 — MVP (`v0.1.0`, semanas 1–2)
* Ingesta y validación del catálogo completo (14 departamentos, 44 municipios, 262 distritos, códigos MH `CAT-008` / `CAT-012` / `CAT-013`; `postalCode: null` en `v0.1.0`).
* Implementación de `resolveTerritory`, `migrateLegacyTerritory` y `validateMhAddress`.
* Pipeline inicial de `parseSvAddress` cubriendo asentamientos, polígonos, pasajes, casas, referencias básicas y `toMhAddress`.
* 150 fixtures iniciales en Fase 1 (300 como gate de `v0.1.0`) + publicación en npm con tipos TypeScript completos.

### Fase 2 — Cobertura rural, vial y CLI (`v0.5.0`, semanas 3–5)
* Extractor avanzado de nomenclatura vial salvadoreña (intersecciones, cardinales, `Bis`, carreteras y kilómetros) y soporte robusto para cantón/caserío.
* Fuzzy matching optimizado y diccionario ampliado de coloquialismos por zona (occidente, centro, paracentral, oriente).
* Lanzamiento del CLI `dir-sv migrate` con soporte streaming CSV/NDJSON y exportación `--review-out`.
* Ampliación del dataset comunitario a 500+ casos y sitio web estático de prueba (playground interactivo en cliente, 0 backend).

### Fase 3 — Estabilidad y ecosistema (`v1.0.0`, semanas 6–8)
* Auditoría de seguridad contra ReDoS y benchmarks públicos.
* Integraciones ligeras opcionales (ej. esquemas listos para `zod`, adaptador de validación de formularios y guía de integración con librerías DTE existentes).
* Publicación de documentación en español e inglés, guía `CONTRIBUTING.md` con plantilla específica para que cualquier dev salvadoreño envíe PRs con casos borde reales de su zona.

---

## 11. Gobernanza open-source

* **Versionado:** SemVer (`MAJOR.MINOR.PATCH`). Cambios en catálogos oficiales del Ministerio de Hacienda que rompan códigos se documentan en `CHANGELOG.md` con notas de migración.
* **Contribuciones de bajo roce:** Los PRs más valiosos serán agregar direcciones reales anonimizadas a `fixtures/` cuando un dev encuentre un caso mal parseado, acompañado de la salida esperada.
* **Política de privacidad en fixtures:** Ningún fixture del repositorio puede contener nombres de personas, teléfonos, DUIs ni direcciones identificables de domicilios particulares sensibles. Todos los fixtures son 100 % sintéticos (nombres públicos de colonias, calles, cantones y distritos; números de casa/polígono inventados) y un test automático (`fixtures/fixtures-privacy.test.ts`) bloquea el CI si aparece un teléfono SV, DUI, correo o `@handle`.

---

## 12. Registro de resoluciones de Fase 0 (2026-12-24)

* **Catálogo MH:** fuente oficial = `data/raw/sources/mh-catalogo-v1.1.xlsx` (V 1.1, modificado 2026-06-29) y `mh-cat-008-distritos.json` / `mh-cat-012-departamentos.json` / `mh-cat-013-municipios.json` extraídos mecánicamente. Cero códigos escritos a mano.
* **Reestructuración 44/262:** fuente oficial = Decreto Legislativo No. 762 (D.O. N° 110, Tomo 439, 14/06/2023; vigente 01/05/2024). El cruce 14/44/262 se validó al 100 % contra el xlsx oficial y queda en `data/raw/reestructuracion-44-262.json`.
* **Códigos postales:** `postalCode: null` en `v0.1.0` (`postalCodesIncluded: false`); se toleran tokens CP sin resolver. Tabla oficial de Correos prevista para `v0.2.0` (ver §13).
* **Contratos:** `LegacyMigrationResult`, `CatalogMetadata`, `DebugInfo` y `TerritoryMatch` parcial (`municipality` nullable + `granularity`) incorporados en §3.2; warning `LEGACY_DISTRICT_REQUIRED` añadido.
* **CLI:** `--strict` en `migrate` y `validate` (exit code `2`); `validate` acepta CSV/JSON/NDJSON con `--dept-col` (`departamento`), `--muni-col` (`municipio`) y `--comp-col` (`complemento`).
* **Charset de `complemento`:** UTF-8 en una línea, sin controles `0x00–0x1F` ni emojis, espacios colapsados, `trim()`, longitud `1..200`.
* **Scoring:** la ambigüedad no acumula penalización; aporta `+0.15` en lugar de `+0.40`, techo duro `0.65` y `clamp(0, 1)`.
* **Orden de candidatos homónimos:** `defaultDepartment` → capital → tipo de match (`exact` > `alias` > `fuzzy` > `inferred-from-hint`) → `departmentCode` y nombre alfabético.
* **Fuzzy:** `maxFuzzyDistance` por defecto `1`; distancia `2` solo para tokens de 8+ caracteres; empate de distancia mínima ⇒ `ambiguous: true`.
* **Presupuesto de bundle:** ideal `<= 20 KB` gzip, techo duro `<= 30 KB` gzip; catálogo columnar y check en CI desde Fase 0.
* **Fixtures:** 150 en Fase 1, 300 como gate de `v0.1.0`, 100 % sintéticos, con test de privacidad.

---

## 13. Resoluciones finales de Fase 0 (2026-12-24)

1. **`distrito` (CAT-008) — confirmado en fuente oficial, NO agregado por defecto:** `CAT-008 Distrito` aparece en el xlsx oficial del MH V 1.1 (fila 56 de `Hoja1`, `https://factura.gob.sv/download/catalogo-actualizado-del-sistema-de-facturacion-version-1-2/?wpdmdl=5353`) y el campo `distrito` dentro de `direccion` aparece en los JSON Schema oficiales (`https://factura.gob.sv/download/3-json-schemas-anexo-al-manual-tecnico-para-la-integracion-tecnologica-del-sistema-de-transmision-contiene-los-json-schemas-por-cada-tipo-de-dte-y-cada-tipo-de-evento-para-su-desarrollo-informatic/?wpdmdl=4399`, p. ej. `svfe-json-schemas/v2/fe-f-v2.json` líneas 198–213 y `v4/fe-ccf-v4.json` líneas 197–212, con `additionalProperties: false`). Ver `data/raw/SOURCES.md` §3. Decisión: `MhDteAddress` conserva 3 campos; el soporte de `distrito` será opt-in por versión de esquema; mientras tanto está en `territory.district`.
2. **Códigos postales de 4 dígitos:** se normalizan a 4 dígitos (`3201`, `1101`), eliminando el cero inicial del espejo (`03201` → `3201`). Solo se revisaría a 5 dígitos si aparece una publicación oficial de Correos de El Salvador que lo exija.
3. **Códigos postales en `v0.1.0`:** dataset espejo eliminado; `postalCode: null` y `CATALOG_METADATA.postalCodesIncluded === false`. Validación de los 262 códigos contra la tabla oficial de Correos prevista para `v0.2.0`.
4. **Deriva del catálogo:** entre la revisión 2025-10-13 y la V 1.1 (2026-06-29) del xlsx oficial, los códigos `CAT-013` de Cabañas Este/Oeste se intercambiaron y se añadió `CAT-008`. Registrar en `CHANGELOG.md`; los consumidores deben fijar versión de catálogo.
5. **Códigos `CAT-013` por departamento:** no son únicos globalmente (p. ej. `14` existe en Ahuachapán y Santa Ana). Cualquier API que reciba solo `municipio` sin `departamento` es ambigua por diseño; `validateMhAddress` y `migrateLegacyTerritory` deben exigir siempre el par `(departamento, municipio)`.