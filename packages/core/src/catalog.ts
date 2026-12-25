import {
  ALIASES,
  CATALOG_METADATA,
  DEPARTMENTS,
  DISTRICTS,
  MUNICIPALITIES,
} from "../../../data/generated/catalog.compiled";

/**
 * Compiled territorial catalog (Fase 0).
 *
 * Tuple layouts:
 * - departments:    [code, name]
 * - municipalities: [code, name, deptIndex]
 * - districts:      [code, name, deptIndex, muniIndex, postalCode, cat008Name, isDepartmentCapital]
 * - aliases:        [alias, districtIndex, requiresContext]
 */
export const CATALOG = {
  metadata: CATALOG_METADATA,
  departments: DEPARTMENTS,
  municipalities: MUNICIPALITIES,
  districts: DISTRICTS,
  aliases: ALIASES,
} as const;
