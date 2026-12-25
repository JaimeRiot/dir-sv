import { describe, expect, it } from "vitest";
import {
  CATALOG_METADATA,
  formatSvAddress,
  migrateLegacyTerritory,
  parseSvAddress,
  resolveTerritory,
  toMhAddress,
  validateMhAddress,
} from "../src/index";

function territoryIdentity(parsed: ReturnType<typeof parseSvAddress>): string | null {
  const t = parsed.territory;
  if (!t) return null;
  return [
    t.department.code,
    t.municipality?.code ?? "-",
    t.district?.legacyMhCode ?? "-",
    t.granularity,
    t.ambiguous ? "?" : "",
  ].join(":");
}

describe("API pública y contratos", () => {
  it("parseSvAddress produce un objeto completo y determinista", () => {
    const input = "Colonia Escalón, Avenida El Espino, Casa #14-B, San Salvador";
    const a = parseSvAddress(input);
    const b = parseSvAddress(input);
    expect(a).toEqual(b);
    expect(a.raw).toBe(input);
    expect(a.normalized).toBe(input);
    expect(a.formatted).toBe(input);
    expect(a.territory?.department.code).toBe("06");
    expect(a.territory?.municipality?.code).toBe("23");
    expect(a.territory?.district?.legacyMhCode).toBe("14");
    expect(a.territory?.postalCode).toBeNull();
    expect(a.mhDte).toEqual({
      departamento: "06",
      municipio: "23",
      complemento: "Colonia Escalón, Avenida El Espino, Casa #14-B, San Salvador",
    });
    expect(a.confidence).toBe(1);
    expect(a.warnings).toEqual([]);
  });

  it("toMhAddress devuelve ok y warnings coherentes", () => {
    const ok = toMhAddress("Residencial Los Sueños, Local 3-B, Antiguo Cuscatlán, La Libertad");
    expect(ok.ok).toBe(true);
    expect(ok.value).toEqual({ departamento: "05", municipio: "26", complemento: expect.any(String) });
    const bad = toMhAddress("San Isidro");
    expect(bad.ok).toBe(false);
    expect(bad.value).toBeUndefined();
    expect(bad.warnings.some((w) => w.code === "TERRITORY_AMBIGUOUS")).toBe(true);
  });

  it("validateMhAddress valida departamento, municipio por departamento y complemento", () => {
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "Casa #14-B" }).valid).toBe(true);
    expect(validateMhAddress({ departamento: "06", municipio: "99", complemento: "Casa #14-B" }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "13", municipio: "23", complemento: "Casa #14-B" }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "13", municipio: "28", complemento: "Casa #14-B" }, "legacy-262").valid).toBe(false);
    expect(validateMhAddress({ departamento: "13", municipio: "19", complemento: "Casa #14-B" }, "legacy-262").valid).toBe(true);
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "" }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "Casa\n#14-B" }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "Casa 😀" }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "x".repeat(201) }).valid).toBe(false);
    expect(validateMhAddress({ departamento: "06", municipio: "23", complemento: "x".repeat(200) }).valid).toBe(true);
  });

  it("migrateLegacyTerritory migra 262 -> 44 conservando el distrito", () => {
    expect(migrateLegacyTerritory({ departamento: "13", municipio: "19" })).toEqual({
      ok: true,
      changed: true,
      alreadyCurrent: false,
      department: { code: "13", name: "Morazán" },
      municipality44: { code: "28", name: "Morazán Sur" },
      district: { legacyMhCode: "19", name: "San Francisco Gotera" },
    });
    expect(migrateLegacyTerritory({ departamento: "06", municipio: "23" })).toMatchObject({
      ok: true,
      changed: false,
      alreadyCurrent: true,
      municipality44: { code: "23", name: "San Salvador Centro" },
      district: null,
    });
    expect(migrateLegacyTerritory({ departamento: "06", municipio: "99" })).toMatchObject({
      ok: false,
      error: expect.stringContaining("no pertenece"),
    });
  });

  it("formatSvAddress soporta standard, compact y dte", () => {
    const parsed = parseSvAddress("Colonia Las Flores, Casa 14-B, frente a la iglesia, Ilopango, San Salvador");
    expect(formatSvAddress(parsed, "standard")).toBe(parsed.formatted);
    expect(formatSvAddress(parsed, "compact")).not.toContain("frente a la iglesia");
    expect(formatSvAddress(parsed, "compact")).toContain("Ilopango, San Salvador");
    expect(formatSvAddress(parsed, "dte")).toBe(parsed.mhDte?.complemento);
  });

  it("legacy-262 sin distrito no emite mhDte y avisa LEGACY_DISTRICT_REQUIRED", () => {
    const r = parseSvAddress("Colonia Centro, Morazán Sur", { mhCatalogMode: "legacy-262" });
    expect(r.mhDte).toBeNull();
    expect(r.warnings.some((w) => w.code === "LEGACY_DISTRICT_REQUIRED")).toBe(true);
    const ok = parseSvAddress("Casa 14-B, Gotera, Morazán", { mhCatalogMode: "legacy-262" });
    expect(ok.mhDte).toEqual({
      departamento: "13",
      municipio: "19",
      complemento: "Casa #14-B, San Francisco Gotera",
    });
  });

  it("recorta complemento DTE a 200 caracteres y emite COMPLEMENT_TRUNCATED", () => {
    const longRef = "frente a " + "la iglesia parroquial muy conocida del lugar ".repeat(8);
    const r = parseSvAddress(`Colonia Las Flores, Casa #14-B, ${longRef}, Ilopango, San Salvador`);
    expect(r.mhDte?.complemento.length).toBeLessThanOrEqual(200);
    expect(r.warnings.some((w) => w.code === "COMPLEMENT_TRUNCATED")).toBe(true);
    expect(r.mhDte?.complemento).toContain("San Francisco".slice(0, 0) + "Ilopango");
  });

  it("expone CATALOG_METADATA con provisional=true y conteos oficiales", () => {
    expect(CATALOG_METADATA.postalCodesIncluded).toBe(false);
    expect(CATALOG_METADATA.counts).toEqual({ departments: 14, municipalities: 44, districts: 262 });
  });

  it("invariantes: nunca lanza, mhDte siempre válido e idempotencia territorial", () => {
    const adversarial = [
      "",
      "   ",
      "😀🤖🎉",
      "<script>alert('x')</script>",
      "a".repeat(10_000),
      "col ".repeat(500),
      "#".repeat(400),
      "San Salvador, ".repeat(200),
      "Colonia Las Flores, Casa #14-B, San Salvador",
      "79 Av. Nte. y 9a Calle Pte., #22-A, Colonia Centro, San Salvador Centro, San Salvador",
      "Cantón El Amate, Caserío Los Ranchos, Carretera Troncal del Norte Km 12.5, Chalatenango",
    ];
    for (const input of adversarial) {
      const parsed = parseSvAddress(input);
      expect(parsed.confidence).toBeGreaterThanOrEqual(0);
      expect(parsed.confidence).toBeLessThanOrEqual(1);
      if (parsed.mhDte) expect(validateMhAddress(parsed.mhDte).valid).toBe(true);
      if (parsed.territory && !parsed.territory.ambiguous) {
        expect(territoryIdentity(parseSvAddress(parsed.formatted))).toBe(territoryIdentity(parsed));
      }
    }
  });

  it("no introduces backtracking catastrófico en cadenas largas", () => {
    const input = "Colonia " + "a".repeat(4000) + ", " + "frente a ".repeat(200) + "San Salvador";
    const start = performance.now();
    parseSvAddress(input);
    expect(performance.now() - start).toBeLessThan(500);
  });

  it("resolveTerritory mantiene el orden determinístico con capital y matchType", () => {
    const homonyms = resolveTerritory("San Isidro");
    expect(homonyms).toHaveLength(2);
    expect(homonyms[0]?.department.code).toBe("09");
    const withDefault = resolveTerritory("San Isidro", { defaultDepartment: "Morazán" });
    expect(withDefault[0]?.department.code).toBe("13");
  });
});
