import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSvAddress, validateMhAddress } from "../packages/core/src/index";
import type { ParsedSvAddress, ParseOptions } from "../packages/core/src/types";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES_DIR = path.join(ROOT, "fixtures");
const REPORT_DIR = path.join(ROOT, "reports");

type Category = "territorial" | "asentamiento" | "via" | "unidad" | "global";

interface GoldenCase {
  id: string;
  input: string;
  options?: ParseOptions;
  expected: Record<string, unknown>;
}

interface CheckResult {
  ok: boolean;
  detail?: string;
}

const FILES: Array<[string, string]> = [
  ["urban-amss.json", "AMSS"],
  ["urban-interior.json", "Interior"],
  ["rural-cantones.json", "Rural"],
  ["messy-realworld.json", "Difícil"],
  ["ambiguous-homonyms.json", "Homónimos"],
];

function subsetMatch(actual: unknown, expected: Record<string, unknown>): boolean {
  if (!actual || typeof actual !== "object") return false;
  const obj = actual as Record<string, unknown>;
  return Object.entries(expected).every(([k, v]) => obj[k] === v);
}

function evaluate(input: string, expected: Record<string, unknown>, options?: ParseOptions): Record<Category, CheckResult> {
  const parsed: ParsedSvAddress = parseSvAddress(input, options);
  const t = parsed.territory;
  const errors: string[] = [];

  const check = (label: string, actual: unknown, want: unknown): void => {
    if (JSON.stringify(actual) !== JSON.stringify(want)) {
      errors.push(`${label}: esperado ${JSON.stringify(want)}, obtenido ${JSON.stringify(actual)}`);
    }
  };

  // territorial
  if (expected.departmentCode !== undefined) check("depto", t?.department.code, expected.departmentCode);
  if (expected.municipalityCode !== undefined) check("muni", t?.municipality?.code, expected.municipalityCode);
  if (expected.districtCode !== undefined) check("distrito", t?.district?.legacyMhCode, expected.districtCode);
  if (expected.postalCode !== undefined) check("cp", t?.postalCode, expected.postalCode);
  if (expected.ambiguous !== undefined) check("ambiguo", t?.ambiguous, expected.ambiguous);
  if (expected.matchType !== undefined) check("matchType", t?.matchType, expected.matchType);
  if (expected.candidateCount !== undefined) check("candidatos", parsed.territoryCandidates.length, expected.candidateCount);
  if (expected.mhDte === null) check("mhDte", parsed.mhDte, null);
  if (expected.maxConfidence !== undefined && parsed.confidence > (expected.maxConfidence as number)) {
    errors.push(`confidence: esperado <= ${expected.maxConfidence}, obtenido ${parsed.confidence}`);
  }
  if (expected.warning !== undefined && !parsed.warnings.some((w) => w.code === expected.warning)) {
    errors.push(`warning: esperado ${expected.warning}, obtenidos ${parsed.warnings.map((w) => w.code).join("|")}`);
  }
  if (parsed.mhDte && !validateMhAddress(parsed.mhDte).valid) errors.push("mhDte: no pasa validateMhAddress");
  const territorial: CheckResult = { ok: !errors.some((e) => /^(depto|muni|distrito|cp|ambiguo|matchType|candidatos|mhDte|confidence|warning|mhDte:)/.test(e)), detail: errors.join("; ") };

  // asentamiento — solo se evalúa cuando el fixture declara el campo (misma
  // semántica de subconjunto que fixtures/golden.test.ts).
  const sErrors: string[] = [];
  if (expected.settlement !== undefined) {
    if (expected.settlement === null) {
      if (parsed.settlement) sErrors.push(`settlement: esperado null, obtenido ${JSON.stringify(parsed.settlement)}`);
    } else if (!subsetMatch(parsed.settlement, expected.settlement as Record<string, unknown>)) {
      sErrors.push(`settlement: esperado ${JSON.stringify(expected.settlement)}, obtenido ${JSON.stringify(parsed.settlement)}`);
    }
  }
  if (expected.subSettlement !== undefined) {
    if (expected.subSettlement === null) {
      if (parsed.subSettlement) sErrors.push(`subSettlement: esperado null, obtenido ${JSON.stringify(parsed.subSettlement)}`);
    } else if (!subsetMatch(parsed.subSettlement, expected.subSettlement as Record<string, unknown>)) {
      sErrors.push(`subSettlement: esperado ${JSON.stringify(expected.subSettlement)}, obtenido ${JSON.stringify(parsed.subSettlement)}`);
    }
  }
  if (expected.stage !== undefined) {
    if (parsed.settlement?.stage !== expected.stage) {
      sErrors.push(`stage: esperado ${expected.stage}, obtenido ${parsed.settlement?.stage}`);
    }
  }
  const asentamiento: CheckResult = { ok: sErrors.length === 0, detail: sErrors.join("; ") };

  // vía — solo se evalúa cuando el fixture declara streets/streetCount/kilometer.
  const vErrors: string[] = [];
  if (expected.streets !== undefined) {
    const want = expected.streets as Array<Record<string, unknown>>;
    if (parsed.streets.length !== want.length || !want.every((s, i) => subsetMatch(parsed.streets[i], s))) {
      vErrors.push(`streets: esperado ${JSON.stringify(want)}, obtenido ${JSON.stringify(parsed.streets)}`);
    }
  } else if (expected.streetCount !== undefined) {
    if (parsed.streets.length !== expected.streetCount) {
      vErrors.push(`streetCount: esperado ${expected.streetCount}, obtenido ${parsed.streets.length}`);
    }
  }
  if (expected.kilometer !== undefined && !parsed.streets.some((s) => s.kilometer === expected.kilometer)) {
    vErrors.push(`kilometer: esperado ${expected.kilometer}, obtenido ${JSON.stringify(parsed.streets.map((s) => s.kilometer))}`);
  }
  const via: CheckResult = { ok: vErrors.length === 0, detail: vErrors.join("; ") };

  // unidad / casa
  const uErrors: string[] = [];
  if (expected.unit !== undefined && expected.unit !== null) {
    if (!subsetMatch(parsed.unit, expected.unit as Record<string, unknown>)) {
      uErrors.push(`unit: esperado ${JSON.stringify(expected.unit)}, obtenido ${JSON.stringify(parsed.unit)}`);
    }
  } else if (expected.unit === null && parsed.unit) {
    uErrors.push(`unit: esperado null, obtenido ${JSON.stringify(parsed.unit)}`);
  }
  const unidad: CheckResult = { ok: uErrors.length === 0, detail: uErrors.join("; ") };

  // global (todo lo anterior + resto de campos declarados)
  const restErrors: string[] = [];
  for (const key of ["polygon", "passage", "reference", "residual", "areaType"] as const) {
    if (expected[key] !== undefined) check(key, parsed[key], expected[key]);
  }
  const globalErrors = [...errors, ...sErrors, ...vErrors, ...uErrors, ...restErrors];
  const globalResult: CheckResult = { ok: globalErrors.length === 0, detail: globalErrors.join("; ") };

  return { territorial, asentamiento, via, unidad, global: globalResult };
}

const CATEGORIES: Category[] = ["territorial", "asentamiento", "via", "unidad", "global"];
const GATES: Partial<Record<Category, number>> = { territorial: 0.97, asentamiento: 0.92, via: 0.92, unidad: 0.92 };

interface Bucket {
  total: number;
  ok: Record<Category, number>;
  failures: Array<{ id: string; category: Category; detail: string }>;
}

function newBucket(): Bucket {
  return { total: 0, ok: { territorial: 0, asentamiento: 0, via: 0, unidad: 0, global: 0 }, failures: [] };
}

function main(): void {
  const buckets = new Map<string, Bucket>([["TOTAL", newBucket()]]);
  const allCases: GoldenCase[] = [];

  for (const [file, label] of FILES) {
    buckets.set(label, newBucket());
    const cases = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as GoldenCase[];
    allCases.push(...cases);
  }

  for (const [file, label] of FILES) {
    const cases = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), "utf8")) as GoldenCase[];
    for (const item of cases) {
      const results = evaluate(item.input, item.expected, item.options);
      for (const bucketName of [label, "TOTAL"]) {
        const b = buckets.get(bucketName)!;
        b.total += 1;
        for (const cat of CATEGORIES) {
          if (results[cat].ok) b.ok[cat] += 1;
          else if (bucketName === "TOTAL" && cat !== "global") {
            b.failures.push({ id: item.id, category: cat, detail: results[cat].detail ?? "" });
          }
        }
      }
    }
  }

  console.log(`Reporte de precisión sobre ${allCases.length} fixtures sintéticos (v0.1.0)\n`);
  const header = ["Categoría", "Casos", ...CATEGORIES.map((c) => c.padStart(13))].join(" | ");
  console.log(header);
  console.log("-".repeat(header.length));
  for (const [label, b] of buckets) {
    const cells = CATEGORIES.map((c) => `${((b.ok[c] / b.total) * 100).toFixed(2)}%`.padStart(13));
    console.log([label.padEnd(10), String(b.total).padStart(5), ...cells].join(" | "));
  }

  const total = buckets.get("TOTAL")!;
  console.log("\nGates §9:");
  let gatesPass = true;
  for (const [cat, threshold] of Object.entries(GATES)) {
    const pct = total.ok[cat as Category] / total.total;
    const pass = pct >= threshold;
    if (!pass) gatesPass = false;
    console.log(`  ${pass ? "✓" : "✗"} ${cat}: ${(pct * 100).toFixed(2)}% >= ${(threshold * 100).toFixed(0)}%`);
  }

  console.log(`\nFallos por categoría (${total.failures.length}):`);
  for (const f of total.failures.slice(0, 40)) {
    console.log(`  - [${f.category}] ${f.id}: ${f.detail}`);
  }
  if (total.failures.length > 40) console.log(`  ... y ${total.failures.length - 40} más`);

  const report = {
    generatedAt: new Date().toISOString().slice(0, 10),
    totalCases: allCases.length,
    counts: Object.fromEntries([...buckets].map(([label, b]) => [label, b.total])),
    accuracy: Object.fromEntries(
      [...buckets].map(([label, b]) => [
        label,
        Object.fromEntries(CATEGORIES.map((c) => [c, Number((b.ok[c] / b.total).toFixed(4))])),
      ]),
    ),
    gates: Object.fromEntries(
      Object.entries(GATES).map(([cat, threshold]) => [cat, { threshold, actual: total.ok[cat as Category] / total.total }]),
    ),
    gatesPass,
    failures: total.failures,
  };
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, "accuracy.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nReporte escrito en reports/accuracy.json`);
  if (!gatesPass) process.exit(1);
}

main();
