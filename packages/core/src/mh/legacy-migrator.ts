import type { LegacyMigrationResult } from "../types";
import { CATALOG_INDEX } from "../catalog-index";
import { normalizeKey } from "../utils/text";

export interface LegacyTerritoryInput {
  departamento: string;
  municipio: string;
}

function failure(error: string): LegacyMigrationResult {
  return {
    ok: false,
    changed: false,
    alreadyCurrent: false,
    department: null,
    municipality44: null,
    district: null,
    error,
  };
}

/** Migra un par legado (CAT-012, CAT-013 antiguo / CAT-008) o nombres al municipio vigente de 44. */
export function migrateLegacyTerritory(input: LegacyTerritoryInput): LegacyMigrationResult {
  if (!input || typeof input.departamento !== "string" || typeof input.municipio !== "string") {
    return failure("Se requieren departamento y municipio.");
  }
  const deptKey = normalizeKey(input.departamento);
  const deptByCode = /^\d{1,2}$/.test(deptKey)
    ? CATALOG_INDEX.deptByCode.get(deptKey.padStart(2, "0"))
    : undefined;
  const deptByKey = CATALOG_INDEX.deptByKey.get(deptKey);
  const deptByAbbr = CATALOG_INDEX.deptByAbbr.get(deptKey);
  const dept =
    deptByCode ??
    (deptByKey && deptByKey.length === 1 ? CATALOG_INDEX.departments[deptByKey[0]!] : undefined) ??
    (deptByAbbr ? CATALOG_INDEX.deptByCode.get(deptByAbbr) : undefined);

  if (!dept) return failure(`Departamento "${input.departamento}" no reconocido.`);

  const muniKey = normalizeKey(input.municipio);
  const candidates = CATALOG_INDEX.districts.filter((d) => d.deptIndex === dept.index);
  let district = candidates.find((d) => d.code === muniKey);
  if (!district) district = candidates.find((d) => d.key === muniKey || d.cat008Key === muniKey);
  if (!district) {
    district = candidates.find((d) => (CATALOG_INDEX.aliasByKey.get(muniKey) ?? []).includes(d.index));
  }
  if (!district) {
    // El municipio ya podría ser un código o nombre de los 44 vigentes.
    const muni = CATALOG_INDEX.municipalities.find(
      (m) => m.deptIndex === dept.index && (m.code === muniKey || m.key === muniKey),
    );
    if (muni) {
      return {
        ok: true,
        changed: false,
        alreadyCurrent: true,
        department: { code: dept.code, name: dept.name },
        municipality44: { code: muni.code, name: muni.name },
        district: null,
      };
    }
    return failure(`Municipio "${input.municipio}" no pertenece a ${dept.name}.`);
  }

  const muni44 = CATALOG_INDEX.municipalities[district.muniIndex]!;
  const alreadyCurrent = /^\d{2}$/.test(muniKey)
    ? muniKey === muni44.code
    : muniKey === muni44.key;
  return {
    ok: true,
    changed: !alreadyCurrent,
    alreadyCurrent,
    department: { code: dept.code, name: dept.name },
    municipality44: { code: muni44.code, name: muni44.name },
    district: { legacyMhCode: district.code, name: district.name },
  };
}
