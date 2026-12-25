import { describe, expect, it } from "vitest";
import { CATALOG, CATALOG_METADATA } from "../src/index";

const { departments, municipalities, districts, aliases } = CATALOG;

function deptIndexByCode(code: string): number {
  const index = departments.findIndex((d) => d[0] === code);
  if (index < 0) throw new Error(`departamento inexistente: ${code}`);
  return index;
}

function findMunicipality(deptCode: string, muniCode: string) {
  const deptIndex = deptIndexByCode(deptCode);
  return municipalities.find((m) => m[2] === deptIndex && m[0] === muniCode);
}

function findDistrict(deptCode: string, name: string) {
  const deptIndex = deptIndexByCode(deptCode);
  return districts.find((d) => d[2] === deptIndex && d[1] === name);
}

describe("catálogo territorial compilado", () => {
  it("expone los metadatos y conteos oficiales", () => {
    expect(CATALOG_METADATA.counts).toEqual({ departments: 14, municipalities: 44, districts: 262 });
    expect(CATALOG_METADATA.version).toBe("1.1.0");
    expect(CATALOG_METADATA.mhCat012Version).toBe("1.1");
    expect(CATALOG_METADATA.mhCat013Version).toBe("1.1");
    expect(CATALOG_METADATA.updatedAt).toBe("2026-12-24");
    expect(CATALOG_METADATA.postalCodesIncluded).toBe(false);
    expect(CATALOG_METADATA.sources.length).toBe(2);
    expect(CATALOG_METADATA.sources[0]?.url).toContain("factura.gob.sv");
    expect(CATALOG_METADATA.sources[1]?.url).toContain("asamblea.gob.sv");
  });

  it("tiene 14 departamentos con códigos 01..14", () => {
    expect(departments).toHaveLength(14);
    expect(departments.map((d) => d[0])).toEqual(
      Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, "0")),
    );
    expect(new Set(departments.map((d) => d[1])).size).toBe(14);
  });

  it("tiene 44 municipios con códigos únicos dentro de cada departamento y contiguos tras el último legado", () => {
    expect(municipalities).toHaveLength(44);
    const seen = new Set<string>();
    for (const [code, name, deptIndex] of municipalities) {
      expect(name.length).toBeGreaterThan(0);
      expect(deptIndex).toBeGreaterThanOrEqual(0);
      expect(deptIndex).toBeLessThan(14);
      const key = `${deptIndex}:${code}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
    for (let deptIndex = 0; deptIndex < departments.length; deptIndex += 1) {
      const deptCode = departments[deptIndex]![0];
      const legacyCount = districts.filter((d) => d[2] === deptIndex).length;
      const codes = municipalities
        .filter((m) => m[2] === deptIndex)
        .map((m) => Number(m[0]))
        .sort((a, b) => a - b);
      expect(codes[0]).toBe(legacyCount + 1);
      expect(codes).toEqual(Array.from({ length: codes.length }, (_, i) => legacyCount + 1 + i));
      expect(deptCode.length).toBe(2);
    }
  });

  it("tiene 262 distritos válidos con códigos 01..N por departamento y postalCode=null en v0.1.0", () => {
    expect(districts).toHaveLength(262);
    const seenIds = new Set<string>();
    for (let deptIndex = 0; deptIndex < departments.length; deptIndex += 1) {
      const deptDistricts = districts.filter((d) => d[2] === deptIndex);
      expect(deptDistricts.map((d) => d[0])).toEqual(
        Array.from({ length: deptDistricts.length }, (_, i) => String(i + 1).padStart(2, "0")),
      );
    }
    for (const [code, name, deptIndex, muniIndex, postalCode, cat008Name] of districts) {
      expect(name.length).toBeGreaterThan(0);
      expect(cat008Name.length).toBeGreaterThan(0);
      expect(code).toMatch(/^\d{2}$/);
      expect(postalCode).toBeNull();
      const muni = municipalities[muniIndex];
      expect(muni).toBeDefined();
      expect(muni![2]).toBe(deptIndex);
      const key = `${deptIndex}:${code}`;
      expect(seenIds.has(key)).toBe(false);
      seenIds.add(key);
    }
  });

  it("marca exactamente 14 capitales departamentales, una por departamento", () => {
    const capitals = districts.filter((d) => d[6] === 1);
    expect(capitals).toHaveLength(14);
    for (let deptIndex = 0; deptIndex < 14; deptIndex += 1) {
      expect(capitals.filter((d) => d[2] === deptIndex)).toHaveLength(1);
    }
  });

  it("mapea correctamente casos de referencia", () => {
    // Morazán: San Francisco Gotera (legado 19) -> Morazán Sur (28)
    expect(findMunicipality("13", "28")?.[1]).toBe("Morazán Sur");
    const gotera = findDistrict("13", "San Francisco Gotera");
    expect(gotera).toBeDefined();
    expect(gotera![0]).toBe("19");
    expect(gotera![4]).toBeNull();
    expect(gotera![5]).toBe("SAN FCO GOTERA");
    expect(gotera![6]).toBe(1);
    expect(municipalities[gotera![3]]?.[0]).toBe("28");

    // San Salvador: distrito 14 -> San Salvador Centro (23)
    const ss = findDistrict("06", "San Salvador");
    expect(ss?.[0]).toBe("14");
    expect(ss?.[4]).toBeNull();
    expect(municipalities[ss![3]]?.[1]).toBe("San Salvador Centro");
    expect(municipalities[ss![3]]?.[0]).toBe("23");

    // La Libertad: Santa Tecla (legado 11) -> La Libertad Sur (28)
    const tecla = findDistrict("05", "Santa Tecla");
    expect(tecla?.[0]).toBe("11");
    expect(tecla?.[4]).toBeNull();
    expect(municipalities[tecla![3]]?.[1]).toBe("La Libertad Sur");
    expect(municipalities[tecla![3]]?.[0]).toBe("28");

    // Cabañas: la V1.1 vigente trae ESTE=10, OESTE=11 (en la V1.0 estaban intercambiados)
    expect(findMunicipality("09", "10")?.[1]).toBe("Cabañas Este");
    expect(findMunicipality("09", "11")?.[1]).toBe("Cabañas Oeste");
    const sensunte = findDistrict("09", "Sensuntepeque");
    expect(sensunte?.[6]).toBe(1);
    expect(municipalities[sensunte![3]]?.[0]).toBe("10");
  });

  it("no incluye códigos postales en v0.1.0 (todos null)", () => {
    expect(districts.every((d) => d[4] === null)).toBe(true);
  });

  it("resuelve alias coloquiales a distritos existentes", () => {
    expect(aliases.length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const [alias, districtIndex, requiresContext] of aliases) {
      expect(alias).toBe(alias.toLowerCase());
      expect(seen.has(alias)).toBe(false);
      seen.add(alias);
      const district = districts[districtIndex];
      expect(district).toBeDefined();
      expect(requiresContext === 0 || requiresContext === 1).toBe(true);
    }
    const goteraAlias = aliases.find(([alias]) => alias === "gotera");
    expect(goteraAlias).toBeDefined();
    expect(districts[goteraAlias![1]]?.[1]).toBe("San Francisco Gotera");
    const antiguo = aliases.find(([alias]) => alias === "antiguo");
    expect(antiguo?.[2]).toBe(1);
  });
});
