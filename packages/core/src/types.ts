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
  stage?: string | null;
}

export interface StreetComponent {
  type: StreetType;
  name: string;
  cardinal?: CardinalDirection | null;
  bis?: boolean;
  kilometer?: string | null;
}

export interface PassageComponent {
  type: "Pasaje" | "Senda" | "Callejón" | "Avenida Interna";
  value: string;
}

export interface UnitComponent {
  type: "Casa" | "Lote" | "Local" | "Apartamento" | "Bodega" | "Oficina" | "Edificio";
  value: string;
  level?: string | null;
}

export interface TerritoryMatch {
  department: {
    code: string;
    name: string;
  };
  municipality: {
    code: string;
    name: string;
  } | null;
  district: {
    legacyMhCode: string;
    name: string;
  } | null;
  postalCode: string | null;
  matchType: "exact" | "alias" | "fuzzy" | "inferred-from-hint";
  ambiguous: boolean;
  granularity: "district" | "municipality" | "department";
}

export interface MhDteAddress {
  departamento: string;
  municipio: string;
  complemento: string;
}

export type WarningCode =
  | "TERRITORY_NOT_FOUND"
  | "TERRITORY_AMBIGUOUS"
  | "TERRITORY_FUZZY_MATCH"
  | "COMPLEMENT_TRUNCATED"
  | "MISSING_HOUSE_OR_UNIT"
  | "UNPARSED_RESIDUAL_TEXT"
  | "CONFLICTING_DEPARTMENT_AND_DISTRICT"
  | "LEGACY_DISTRICT_REQUIRED";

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
  subSettlement: Settlement | null;
  streets: StreetComponent[];
  polygon: string | null;
  passage: PassageComponent | null;
  unit: UnitComponent | null;
  reference: string | null;
  residual: string | null;

  territory: TerritoryMatch | null;
  territoryCandidates: TerritoryMatch[];
  mhDte: MhDteAddress | null;

  confidence: number;
  warnings: ParseWarning[];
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
  updatedAt: string;
  counts: { departments: 14; municipalities: 44; districts: 262 };
  /** false en v0.1.0: postalCode es null hasta validar la tabla oficial de Correos en v0.2.0. */
  postalCodesIncluded: false;
  sources: Array<{ name: string; url: string; retrievedAt: string }>;
}

export interface DistrictRecord {
  id: string;
  name: string;
  cat008Name: string;
  departmentCode: string;
  municipalityCode44: string;
  legacyMunicipalityCode: string;
  postalCode: string | null;
  aliases: string[];
  isDepartmentCapital: boolean;
}

export interface DepartmentRecord {
  code: string;
  name: string;
  municipalities: MunicipalityRecord[];
}

export interface MunicipalityRecord {
  code: string;
  name: string;
  districts: DistrictRecord[];
}
