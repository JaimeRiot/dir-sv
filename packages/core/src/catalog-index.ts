import { CATALOG } from "./catalog";
import { DEPARTMENT_ABBREVIATIONS } from "./dictionaries/abbreviations";
import { normalizeKey } from "./utils/text";

export interface IndexedDepartment {
  code: string;
  name: string;
  index: number;
  key: string;
}

export interface IndexedMunicipality {
  code: string;
  name: string;
  index: number;
  deptIndex: number;
  key: string;
}

export interface IndexedDistrict {
  code: string;
  name: string;
  index: number;
  deptIndex: number;
  muniIndex: number;
  postalCode: string | null;
  cat008Name: string;
  isCapital: boolean;
  key: string;
  cat008Key: string;
}

export interface CatalogIndex {
  departments: IndexedDepartment[];
  municipalities: IndexedMunicipality[];
  districts: IndexedDistrict[];
  deptByCode: Map<string, IndexedDepartment>;
  deptByKey: Map<string, number[]>;
  muniByKey: Map<string, number[]>;
  districtByKey: Map<string, number[]>;
  districtByCat008Key: Map<string, number[]>;
  aliasByKey: Map<string, number[]>;
  aliasRequiresContext: Map<string, boolean>;
  postalByCode: Map<string, number[]>;
  deptByAbbr: ReadonlyMap<string, string>;
}

function addToMap(map: Map<string, number[]>, key: string, value: number): void {
  const list = map.get(key);
  if (list) {
    if (!list.includes(value)) list.push(value);
  } else {
    map.set(key, [value]);
  }
}

export const CATALOG_INDEX: CatalogIndex = (() => {
  const departments: IndexedDepartment[] = CATALOG.departments.map(([code, name], index) => ({
    code,
    name,
    index,
    key: normalizeKey(name),
  }));
  const municipalities: IndexedMunicipality[] = CATALOG.municipalities.map(
    ([code, name, deptIndex], index) => ({ code, name, index, deptIndex, key: normalizeKey(name) }),
  );
  const districts: IndexedDistrict[] = CATALOG.districts.map(
    ([code, name, deptIndex, muniIndex, postalCode, cat008Name, isCapital], index) => ({
      code,
      name,
      index,
      deptIndex,
      muniIndex,
      postalCode,
      cat008Name,
      isCapital: isCapital === 1,
      key: normalizeKey(name),
      cat008Key: normalizeKey(cat008Name),
    }),
  );

  const deptByCode = new Map(departments.map((d) => [d.code, d]));
  const deptByKey = new Map<string, number[]>();
  for (const dept of departments) addToMap(deptByKey, dept.key, dept.index);

  const muniByKey = new Map<string, number[]>();
  for (const muni of municipalities) addToMap(muniByKey, muni.key, muni.index);

  const districtByKey = new Map<string, number[]>();
  const districtByCat008Key = new Map<string, number[]>();
  for (const dist of districts) {
    addToMap(districtByKey, dist.key, dist.index);
    addToMap(districtByCat008Key, dist.cat008Key, dist.index);
  }

  const aliasByKey = new Map<string, number[]>();
  const aliasRequiresContext = new Map<string, boolean>();
  for (const [alias, districtIndex, requiresContext] of CATALOG.aliases) {
    addToMap(aliasByKey, alias, districtIndex);
    aliasRequiresContext.set(alias, requiresContext === 1);
  }

  const postalByCode = new Map<string, number[]>();
  for (const dist of districts) {
    if (dist.postalCode) addToMap(postalByCode, dist.postalCode, dist.index);
  }

  return {
    departments,
    municipalities,
    districts,
    deptByCode,
    deptByKey,
    muniByKey,
    districtByKey,
    districtByCat008Key,
    aliasByKey,
    aliasRequiresContext,
    postalByCode,
    deptByAbbr: DEPARTMENT_ABBREVIATIONS,
  };
})();
