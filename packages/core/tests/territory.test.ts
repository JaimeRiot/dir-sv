import { describe, expect, it } from "vitest";
import { parseSvAddress, resolveTerritory } from "../src/index";

const territoryOf = (input: string, options?: Parameters<typeof parseSvAddress>[1]) =>
  parseSvAddress(input, options).territory;

describe("etapa 2: territorio", () => {
  it("resuelve par exacto distrito + departamento", () => {
    const r = parseSvAddress("Colonia Escalón, Ilopango, San Salvador");
    expect(r.territory?.department).toEqual({ code: "06", name: "San Salvador" });
    expect(r.territory?.municipality).toEqual({ code: "22", name: "San Salvador Este" });
    expect(r.territory?.district).toEqual({ legacyMhCode: "07", name: "Ilopango" });
    expect(r.territory?.postalCode).toBeNull();
    expect(r.territory?.granularity).toBe("district");
    expect(r.territory?.matchType).toBe("exact");
    expect(r.territory?.ambiguous).toBe(false);
  });

  it("resuelve alias coloquiales y abreviaturas de distrito", () => {
    expect(territoryOf("Calle Los Próceres, Gotera, Morazán")?.district?.name).toBe("San Francisco Gotera");
    expect(territoryOf("Soyapango, San Salvador")?.district?.name).toBe("Soyapango");
    expect(territoryOf("Santa Tecla, La Libertad")?.district?.name).toBe("Santa Tecla");
    expect(territoryOf("Cojutepeque, Cuscatlán")?.district?.name).toBe("Cojutepeque");
    expect(territoryOf("Zacatecoluca, La Paz")?.district?.name).toBe("Zacatecoluca");
    expect(territoryOf("Sensuntepeque, Cabañas")?.district?.name).toBe("Sensuntepeque");
    expect(territoryOf("San Fco Gotera, Morazán")?.district?.name).toBe("San Francisco Gotera");
  });

  it("protege contra falsos positivos por prefijo de vía o asentamiento", () => {
    const r = parseSvAddress("Calle San Antonio Abad, Colonia Santa Lucía, Avenida Cuscatlán, San Salvador");
    expect(r.territory?.department.code).toBe("06");
    expect(r.territory?.district?.name).toBe("San Salvador");
    expect(r.streets.some((s) => s.name === "San Antonio Abad")).toBe(true);
    expect(r.settlement?.name).toBe("Santa Lucía");
    expect(r.streets.some((s) => s.name === "Cuscatlán")).toBe(true);
  });

  it("marca homónimos como ambiguos y ordena candidatos de forma determinista", () => {
    const r = parseSvAddress("San Isidro");
    expect(r.territory?.ambiguous).toBe(true);
    expect(r.territoryCandidates).toHaveLength(2);
    expect(r.territoryCandidates.map((c) => c.department.code)).toEqual(["09", "13"]);
    expect(r.mhDte).toBeNull();
    expect(r.confidence).toBeLessThanOrEqual(0.65);
    expect(r.warnings.some((w) => w.code === "TERRITORY_AMBIGUOUS")).toBe(true);
    expect(parseSvAddress("San Isidro").territoryCandidates).toEqual(r.territoryCandidates);
  });

  it("desambigua homónimos con defaultDepartment u otro token territorial", () => {
    expect(territoryOf("San Isidro", { defaultDepartment: "Morazán" })?.department.code).toBe("13");
    expect(territoryOf("San Isidro", { defaultDepartment: "09" })?.department.code).toBe("09");
    const resolved = parseSvAddress("San Isidro, Cabañas");
    expect(resolved.territory?.department.code).toBe("09");
    expect(resolved.territory?.ambiguous).toBe(false);
    expect(resolved.mhDte?.departamento).toBe("09");
  });

  it("reporta conflicto departamento/distrito sin emitir mhDte", () => {
    const r = parseSvAddress("Ilopango, La Libertad");
    expect(r.warnings.some((w) => w.code === "CONFLICTING_DEPARTMENT_AND_DISTRICT")).toBe(true);
    expect(r.territory?.district?.name).toBe("Ilopango");
    expect(r.mhDte).toBeNull();
    expect(r.confidence).toBeLessThanOrEqual(0.25);
  });

  it("tolera códigos postales en el texto sin resolverlos ni inventarlos (v0.1.0)", () => {
    const r = parseSvAddress("CP 3201, San Francisco Gotera");
    expect(r.territory?.district?.name).toBe("San Francisco Gotera");
    expect(r.territory?.postalCode).toBeNull();
    expect(r.residual).toBeNull();
    expect(parseSvAddress("3201").territory).toBeNull();
    expect(territoryOf("Morazán Sur")?.postalCode).toBeNull();
    expect(territoryOf("Morazán")?.postalCode).toBeNull();
  });

  it("soporta resolución parcial con granularity municipality y department", () => {
    const muni = parseSvAddress("Residencial Los Pinos, Morazán Sur");
    expect(muni.territory?.granularity).toBe("municipality");
    expect(muni.territory?.municipality?.code).toBe("28");
    expect(muni.territory?.district).toBeNull();
    expect(muni.territory?.postalCode).toBeNull();
    expect(muni.mhDte).toEqual({ departamento: "13", municipio: "28", complemento: "Residencial Los Pinos, Morazán Sur" });

    const dept = parseSvAddress("Colonia Centro, Morazán");
    expect(dept.territory?.granularity).toBe("department");
    expect(dept.territory?.municipality).toBeNull();
    expect(dept.territory?.district).toBeNull();
    expect(dept.mhDte).toBeNull();
  });

  it("fuzzy matching acotado: distancia 1 por defecto, distancia 2 solo para tokens >= 8", () => {
    const fuzzy = parseSvAddress("Colonia Las Flores, Ilopangoo, San Salvador", { maxFuzzyDistance: 1 });
    expect(fuzzy.territory?.district?.name).toBe("Ilopango");
    expect(fuzzy.territory?.matchType).toBe("fuzzy");
    expect(fuzzy.warnings.some((w) => w.code === "TERRITORY_FUZZY_MATCH")).toBe(true);

    const noFuzzy = parseSvAddress("Goteraa, Morazán", { maxFuzzyDistance: 0 });
    expect(noFuzzy.territory?.department.code).toBe("13");
    expect(noFuzzy.territory?.district).toBeNull();
  });

  it("extrae referencia antes de los componentes sin sobreescribir el territorio", () => {
    const r = parseSvAddress("Colonia Las Flores, Casa 14b, frente a la iglesia de San José, Ilopango, San Salvador");
    expect(r.reference).toBe("frente a la iglesia de San José");
    expect(r.territory?.district?.name).toBe("Ilopango");
    expect(r.settlement?.name).toBe("Las Flores");
    expect(r.unit?.value).toBe("14-B");
  });

  it("reconoce abreviaturas de departamento", () => {
    expect(territoryOf("San Salvador, S.S.")?.department.code).toBe("06");
    expect(territoryOf("San Miguel, S.M.")?.department.code).toBe("12");
    expect(territoryOf("Santa Ana, S.A.")?.department.code).toBe("02");
    expect(territoryOf("Santa Tecla, L.L.")?.department.code).toBe("05");
    expect(territoryOf("San Vicente, S.V.")?.department.code).toBe("10");
  });

  it("resolveTerritory devuelve todos los candidatos homónimos", () => {
    expect(resolveTerritory("San Isidro")).toHaveLength(2);
    expect(resolveTerritory("gotera")[0]?.district?.name).toBe("San Francisco Gotera");
    expect(resolveTerritory("texto sin territorio")).toEqual([]);
  });
});
