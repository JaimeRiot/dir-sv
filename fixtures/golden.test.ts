import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseSvAddress, validateMhAddress } from "../packages/core/src/index";
import type { ParseOptions } from "../packages/core/src/types";

interface GoldenCase {
  id: string;
  input: string;
  options?: ParseOptions;
  expected: {
    departmentCode?: string;
    municipalityCode?: string;
    districtCode?: string;
    postalCode?: string | null;
    ambiguous?: boolean;
    matchType?: string;
    candidateCount?: number;
    mhDte?: null;
    maxConfidence?: number;
    warning?: string;
    settlement?: { type: string; name: string };
    subSettlement?: { type: string; name: string };
    unit?: { type: string; value: string; level?: string };
    polygon?: string;
    passage?: { type: string; value: string };
    reference?: string;
    residual?: string | null;
    stage?: string;
    kilometer?: string;
    streetCount?: number;
    areaType?: string;
  };
}

const FIXTURES_DIR = path.dirname(fileURLToPath(import.meta.url));
const FILES = [
  "urban-amss.json",
  "urban-interior.json",
  "rural-cantones.json",
  "messy-realworld.json",
  "ambiguous-homonyms.json",
];

const cases: GoldenCase[] = FILES.flatMap((file) =>
  JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as GoldenCase[],
);

describe("dataset de oro sintético", () => {
  it("contiene 300 casos sintéticos con distribución de la especificación", () => {
    expect(cases).toHaveLength(300);
    expect(new Set(cases.map((c) => c.id)).size).toBe(300);
    const counts = FILES.map((file) =>
      (JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as unknown[]).length,
    );
    expect(counts).toEqual([105, 75, 60, 35, 25]);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(300);
  });

  for (const item of cases) {
    it(item.id, () => {
      const parsed = parseSvAddress(item.input, item.options);
      const e = item.expected;
      if (e.departmentCode !== undefined) expect(parsed.territory?.department.code).toBe(e.departmentCode);
      if (e.municipalityCode !== undefined) expect(parsed.territory?.municipality?.code).toBe(e.municipalityCode);
      if (e.districtCode !== undefined) expect(parsed.territory?.district?.legacyMhCode).toBe(e.districtCode);
      if (e.postalCode !== undefined) expect(parsed.territory?.postalCode).toBe(e.postalCode);
      if (e.ambiguous !== undefined) expect(parsed.territory?.ambiguous).toBe(e.ambiguous);
      if (e.matchType !== undefined) expect(parsed.territory?.matchType).toBe(e.matchType);
      if (e.candidateCount !== undefined) expect(parsed.territoryCandidates).toHaveLength(e.candidateCount);
      if (e.mhDte === null) expect(parsed.mhDte).toBeNull();
      if (e.maxConfidence !== undefined) expect(parsed.confidence).toBeLessThanOrEqual(e.maxConfidence);
      if (e.warning !== undefined) expect(parsed.warnings.some((w) => w.code === e.warning)).toBe(true);
      if (e.settlement !== undefined) expect(parsed.settlement).toMatchObject(e.settlement);
      if (e.subSettlement !== undefined) expect(parsed.subSettlement).toMatchObject(e.subSettlement);
      if (e.unit !== undefined) expect(parsed.unit).toMatchObject(e.unit);
      if (e.polygon !== undefined) expect(parsed.polygon).toBe(e.polygon);
      if (e.passage !== undefined) expect(parsed.passage).toMatchObject(e.passage);
      if (e.reference !== undefined) expect(parsed.reference).toBe(e.reference);
      if (e.residual !== undefined) expect(parsed.residual).toBe(e.residual);
      if (e.stage !== undefined) expect(parsed.settlement?.stage).toBe(e.stage);
      if (e.kilometer !== undefined) expect(parsed.streets.some((s) => s.kilometer === e.kilometer)).toBe(true);
      if (e.streetCount !== undefined) expect(parsed.streets).toHaveLength(e.streetCount);
      if (e.areaType !== undefined) expect(parsed.areaType).toBe(e.areaType);
      if (parsed.mhDte) expect(validateMhAddress(parsed.mhDte).valid).toBe(true);
    });
  }
});
