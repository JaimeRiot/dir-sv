import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse as parseCsv } from "csv-parse/sync";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parseArgs } from "../src/args";
import { runLookup } from "../src/commands/lookup";
import { runMigrate } from "../src/commands/migrate";
import { runParse } from "../src/commands/parse";
import { runValidate } from "../src/commands/validate";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "dir-sv-cli-"));
let logSpy: ReturnType<typeof vi.spyOn>;
let errSpy: ReturnType<typeof vi.spyOn>;

function stdout(): string {
  return logSpy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
}

beforeAll(() => {
  logSpy = vi.spyOn(console, "log").mockImplementation(() => undefined);
  errSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

beforeEach(() => {
  logSpy.mockClear();
  errSpy.mockClear();
});

afterAll(() => {
  logSpy.mockRestore();
  errSpy.mockRestore();
  fs.rmSync(TMP, { recursive: true, force: true });
});

describe("CLI: parse y lookup", () => {
  it("parse --dte imprime el bloque de 3 campos", () => {
    expect(runParse(parseArgs(["parse", "Colonia Escalón, Casa #14-B, San Salvador", "--dte"]))).toBe(0);
    expect(JSON.parse(stdout())).toEqual({
      departamento: "06",
      municipio: "23",
      complemento: "Colonia Escalón, Casa #14-B, San Salvador",
    });
  });

  it("parse --json --pretty y --default-dept desambigúan homónimos", () => {
    expect(runParse(parseArgs(["parse", "San Isidro", "--json", "--pretty", "--default-dept", "Morazán"]))).toBe(0);
    const parsed = JSON.parse(stdout());
    expect(parsed.territory.department.code).toBe("13");
    expect(parsed.territory.district.name).toBe("San Isidro");
    expect(parsed.territory.ambiguous).toBe(false);
  });

  it("parse sin argumentos devuelve exit 1", () => {
    expect(runParse(parseArgs(["parse"]))).toBe(1);
  });

  it("lookup por nombre, homónimo y sin resultados (CP aún no resuelto en v0.1.0)", () => {
    // v0.1.0: postalCode es null en todo el catálogo; lookup por CP no resuelve.
    expect(runLookup(parseArgs(["lookup", "3201"]))).toBe(1);
    logSpy.mockClear();
    expect(runLookup(parseArgs(["lookup", "San Francisco Gotera"]))).toBe(0);
    expect(stdout()).toContain("San Francisco Gotera");
    logSpy.mockClear();
    expect(runLookup(parseArgs(["lookup", "San Isidro", "--json"]))).toBe(0);
    expect(JSON.parse(stdout())).toHaveLength(2);
    expect(runLookup(parseArgs(["lookup", "lugar inexistente"]))).toBe(1);
  });
});

describe("CLI: migrate", () => {
  const csv = path.join(TMP, "input.csv");
  const out = path.join(TMP, "out.csv");
  const review = path.join(TMP, "review.csv");

  beforeAll(() => {
    fs.writeFileSync(
      csv,
      [
        "id,direccion,departamento,municipio",
        '1,"Colonia Escalón, Casa #14-B, San Salvador",,',
        '2,"Calle Los Próceres, Gotera, Morazán",13,19',
        '3,"San Isidro",,',
        '4,"Pol. A-2, Casa #9\nMejicanos, San Salvador",,',
      ].join("\n"),
      "utf8",
    );
  });

  it("enriquece CSV con columnas sv_* y separa filas ambiguas en --review-out", async () => {
    const code = await runMigrate(
      parseArgs([
        "migrate", csv, "--col", "direccion", "--dept-col", "departamento",
        "--muni-col", "municipio", "--out", out, "--review-out", review, "--strict",
      ]),
    );
    expect(code).toBe(2);
    const records = parseCsv(fs.readFileSync(out, "utf8"), { columns: true }) as Array<Record<string, string>>;
    expect(Object.keys(records[0]!)).toContain("sv_complemento_dte");
    expect(records).toHaveLength(4);
    expect(records[3]?.direccion).toContain("Pol. A-2, Casa #9");
    const reviewRecords = parseCsv(fs.readFileSync(review, "utf8"), { columns: true }) as Array<Record<string, string>>;
    expect(reviewRecords).toHaveLength(1);
    expect(reviewRecords[0]?.id).toBe("3");
    // La fila ambigua no debe inventar código territorial
    expect(reviewRecords[0]?.sv_depto_cod).toBe("");
    expect(reviewRecords[0]?.sv_muni44_cod).toBe("");
    expect(reviewRecords[0]?.sv_confidence).toBe("0.30");
  });

  it("soporta NDJSON y JSON arreglo en streaming", async () => {
    const ndjson = path.join(TMP, "input.ndjson");
    const json = path.join(TMP, "input.json");
    const rows = [
      { id: 1, direccion: "Residencial Los Sueños, Antiguo Cuscatlán, La Libertad" },
      { id: 2, direccion: "Casa #7, Santa Tecla, La Libertad" },
    ];
    fs.writeFileSync(ndjson, rows.map((r) => JSON.stringify(r)).join("\n"), "utf8");
    fs.writeFileSync(json, JSON.stringify(rows, null, 2), "utf8");
    const outNd = path.join(TMP, "out.ndjson");
    const outJson = path.join(TMP, "out-json.csv");
    expect(await runMigrate(parseArgs(["migrate", ndjson, "--col", "direccion", "--out", outNd]))).toBe(0);
    expect(await runMigrate(parseArgs(["migrate", json, "--col", "direccion", "--out", outJson]))).toBe(0);
    expect(fs.readFileSync(outNd, "utf8").trim().split("\n")).toHaveLength(2);
    expect(fs.readFileSync(outJson, "utf8").trim().split("\n")).toHaveLength(3);
  });

  it("rechaza --min-confidence fuera de rango y --mode inválido", async () => {
    expect(await runMigrate(parseArgs(["migrate", csv, "--min-confidence", "2"]))).toBe(1);
    expect(await runMigrate(parseArgs(["migrate", csv, "--mode", "otro"]))).toBe(1);
    expect(await runMigrate(parseArgs(["migrate", path.join(TMP, "no-existe.csv")]))).toBe(1);
  });
});

describe("CLI: validate", () => {
  const csv = path.join(TMP, "dte.csv");

  beforeAll(() => {
    fs.writeFileSync(
      csv,
      [
        "departamento,municipio,complemento",
        "06,23,Casa #14-B",
        "13,19,San Francisco Gotera",
        "06,99,Casa #3",
        `05,26,${"x".repeat(201)}`,
      ].join("\n"),
      "utf8",
    );
  });

  it("audita registros válidos, códigos 262 obsoletos y complementos largos", async () => {
    expect(await runValidate(parseArgs(["validate", csv]))).toBe(0);
    const stats = JSON.parse(stdout());
    expect(stats).toEqual({
      total: 4,
      valid: 1,
      invalid: 3,
      obsolete262: 1,
      complementosSobre200: 1,
    });
  });

  it("--strict devuelve exit 2 si hay inválidos y admite columnas configurables", async () => {
    expect(await runValidate(parseArgs(["validate", csv, "--strict"]))).toBe(2);
    const custom = path.join(TMP, "custom.json");
    fs.writeFileSync(custom, JSON.stringify([{ d: "06", m: "23", c: "Casa #14-B" }]), "utf8");
    expect(
      await runValidate(parseArgs(["validate", custom, "--dept-col", "d", "--muni-col", "m", "--comp-col", "c", "--strict"])),
    ).toBe(0);
  });
});
