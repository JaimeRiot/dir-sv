import { describe, expect, it } from "vitest";
import { parseSvAddress } from "../src/index";

describe("etapas 3 y 4: referencia y componentes", () => {
  it("normaliza unidad/almacén y sufijos alfanuméricos", () => {
    expect(parseSvAddress("Casa #14-B, San Salvador").unit).toEqual({ type: "Casa", value: "14-B", level: undefined });
    expect(parseSvAddress("C. 14b, San Salvador").unit?.value).toBe("14-B");
    expect(parseSvAddress("#22-A, San Salvador").unit).toMatchObject({ type: "Casa", value: "22-A" });
    expect(parseSvAddress("No. 5, San Salvador").unit?.value).toBe("5");
    expect(parseSvAddress("N° 12, San Salvador").unit?.value).toBe("12");
    expect(parseSvAddress("Lote 8, San Salvador").unit).toMatchObject({ type: "Lote", value: "8" });
    expect(parseSvAddress("Local 3-B, San Salvador").unit).toMatchObject({ type: "Local", value: "3-B" });
    expect(parseSvAddress("Apto. 204, San Salvador").unit).toMatchObject({ type: "Apartamento", value: "204" });
    expect(parseSvAddress("Apt 4B, San Salvador").unit?.value).toBe("4-B");
    expect(parseSvAddress("Bodega 2, San Salvador").unit).toMatchObject({ type: "Bodega", value: "2" });
    expect(parseSvAddress("Apto. 204, Nivel 2, San Salvador").unit?.level).toBe("Nivel 2");
  });

  it("extrae polígono, block, manzana, grupo, zona y etapas", () => {
    expect(parseSvAddress("Pol. G, San Salvador").polygon).toBe("Polígono G");
    expect(parseSvAddress("Polígono 14, San Salvador").polygon).toBe("Polígono 14");
    expect(parseSvAddress("Pol. A-2, San Salvador").polygon).toBe("Polígono A-2");
    expect(parseSvAddress("Block C, San Salvador").polygon).toBe("Block C");
    expect(parseSvAddress("Bl. 5, San Salvador").polygon).toBe("Block 5");
    expect(parseSvAddress("Blk D, San Salvador").polygon).toBe("Block D");
    expect(parseSvAddress("Manzana 3, San Salvador").polygon).toBe("Manzana 3");
    expect(parseSvAddress("Mz. B, San Salvador").polygon).toBe("Manzana B");
    expect(parseSvAddress("Grupo 12, San Salvador").polygon).toBe("Grupo 12");
    expect(parseSvAddress("Zona 4, San Salvador").polygon).toBe("Zona 4");
    expect(parseSvAddress("Colonia Las Flores, Etapa II, San Salvador").settlement?.stage).toBe("Etapa 2");
    expect(parseSvAddress("Colonia Las Flores, 2da Etapa, San Salvador").settlement?.stage).toBe("Etapa 2");
    expect(parseSvAddress("Colonia Las Flores, Fase 1, San Salvador").settlement?.stage).toBe("Etapa 1");
  });

  it("extrae pasajes y sendas", () => {
    expect(parseSvAddress("Pje. Los Pinos, San Salvador").passage).toEqual({ type: "Pasaje", value: "Los Pinos" });
    expect(parseSvAddress("Pasaje 4, San Salvador").passage).toEqual({ type: "Pasaje", value: "4" });
    expect(parseSvAddress("Senda 4, San Salvador").passage).toEqual({ type: "Senda", value: "4" });
    expect(parseSvAddress("Sda. 12, San Salvador").passage).toEqual({ type: "Senda", value: "12" });
    expect(parseSvAddress("Callejón El Amate, San Salvador").passage).toEqual({ type: "Callejón", value: "El Amate" });
  });

  it("extrae vías cardinales numeradas, Bis e intersecciones", () => {
    const r = parseSvAddress("79 Av. Nte. y 9a Calle Pte., #22-A, Colonia Centro, San Salvador Centro, San Salvador");
    expect(r.streets).toHaveLength(2);
    expect(r.streets[0]).toMatchObject({ type: "Avenida", name: "79", cardinal: "Norte" });
    expect(r.streets[1]).toMatchObject({ type: "Calle", name: "9ª", cardinal: "Poniente" });
    expect(r.residual).toBeNull();
    expect(parseSvAddress("1a Av. Norte Bis, San Salvador").streets[0]).toMatchObject({
      type: "Avenida",
      cardinal: "Norte",
      bis: true,
    });
    expect(parseSvAddress("4ª Cll. Ote., San Salvador").streets[0]).toMatchObject({
      type: "Calle",
      name: "4ª",
      cardinal: "Oriente",
    });
  });

  it("extrae vías nombradas y carreteras con kilometraje", () => {
    expect(parseSvAddress("Blvd. Los Próceres, San Salvador").streets[0]).toMatchObject({
      type: "Bulevar",
      name: "Los Próceres",
    });
    expect(parseSvAddress("Alameda Juan Pablo II, San Salvador").streets[0]).toMatchObject({
      type: "Alameda",
      name: "Juan Pablo II",
    });
    expect(parseSvAddress("Prolongación Masferrer Norte, San Salvador").streets[0]).toMatchObject({
      type: "Prolongación",
      name: "Masferrer",
      cardinal: "Norte",
    });
    const km = parseSvAddress("Carretera Troncal del Norte Km 12.5, Chalatenango");
    expect(km.streets[0]).toMatchObject({ type: "Carretera", name: "Troncal", cardinal: "Norte", kilometer: "12.5" });
  });

  it("extrae asentamientos urbanos, rurales y subasentamientos", () => {
    const urban = parseSvAddress("Col. Escalón, Residencial Las Palmas, San Salvador");
    expect(urban.areaType).toBe("urban");
    expect(urban.settlement).toMatchObject({ type: "Colonia", name: "Escalón" });
    expect(urban.subSettlement).toMatchObject({ type: "Residencial", name: "Las Palmas" });

    const rural = parseSvAddress("Cantón El Amate, Caserío Los Ranchos, Sensuntepeque, Cabañas");
    expect(rural.areaType).toBe("rural");
    expect(rural.settlement).toMatchObject({ type: "Cantón", name: "El Amate" });
    expect(rural.subSettlement).toMatchObject({ type: "Caserío", name: "Los Ranchos" });

    expect(parseSvAddress("B° San José, Santa Ana").settlement?.type).toBe("Barrio");
    expect(parseSvAddress("Ctón. El Rosario, Morazán").settlement?.type).toBe("Cantón");
    expect(parseSvAddress("Cas. La Laguna, Chalatenango").settlement?.type).toBe("Caserío");
  });

  it("conserva texto residual y emite advertencia", () => {
    const r = parseSvAddress("Colonia Las Flores, Casa 14-B, datos raros 123, San Salvador");
    expect(r.residual).toContain("datos raros 123");
    expect(r.warnings.some((w) => w.code === "UNPARSED_RESIDUAL_TEXT")).toBe(true);
  });

  it("registra spans de depuración solo cuando debug=true", () => {
    const input = "Colonia Escalón, Casa #14-B, San Salvador";
    expect(parseSvAddress(input).debug).toBeUndefined();
    const debug = parseSvAddress(input, { debug: true }).debug;
    expect(debug?.spans.some((s) => s.stage === "components" && s.field === "unit")).toBe(true);
    expect(debug?.steps.length).toBeGreaterThan(0);
  });
});
