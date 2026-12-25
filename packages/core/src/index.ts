export type * from "./types";
export { CATALOG } from "./catalog";
export { CATALOG_METADATA, DEPARTMENTS, MUNICIPALITIES, DISTRICTS, ALIASES } from "../../../data/generated/catalog.compiled";
export { parseSvAddress } from "./pipeline/parse";
export { formatSvAddress, resolveTerritory } from "./public-api";
export { toMhAddress, validateMhAddress } from "./mh/dte-mapper";
export type { ToMhAddressResult, ValidateMhAddressResult } from "./mh/dte-mapper";
export { migrateLegacyTerritory } from "./mh/legacy-migrator";
export type { LegacyTerritoryInput } from "./mh/legacy-migrator";
