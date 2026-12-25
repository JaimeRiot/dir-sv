import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = path.join(ROOT, "data", "raw");
const OUT_FILE = path.join(ROOT, "data", "generated", "catalog.compiled.ts");
const CHECK = process.argv.includes("--check");

interface RawCatalogEntry {
  code: string;
  name: string;
}

interface RawCatalogFile {
  catalog: string;
  name: string;
  version: string;
  sourceUrl: string;
  retrievedAt: string;
  entries: RawCatalogEntry[];
}

interface RawDistrict {
  code: string;
  name: string;
  cat008Name: string;
  id: string;
  isDepartmentCapital: boolean;
}

interface RawMunicipality {
  code: string;
  name: string;
  slug: string;
  districts: RawDistrict[];
}

interface RawDepartment {
  code: string;
  name: string;
  slug: string;
  cabeceraDepartamental: string;
  capitalDistrictId: string;
  municipalities: RawMunicipality[];
}

interface RawReestructuracion {
  source: string;
  sourceUrl: string;
  retrievedAt: string;
  departments: RawDepartment[];
}

interface RawAliasEntry {
  alias: string;
  districtId: string;
  requiresContext: boolean;
}

interface RawAliasFile {
  version: string;
  entries: RawAliasEntry[];
}

interface CatalogMetadata {
  version: string;
  mhCat012Version: string;
  mhCat013Version: string;
  updatedAt: string;
  counts: { departments: 14; municipalities: 44; districts: 262 };
  /** false en v0.1.0: postalCode es null hasta validar la tabla oficial de Correos en v0.2.0. */
  postalCodesIncluded: false;
  sources: Array<{ name: string; url: string; retrievedAt: string }>;
}

function readJson<T>(file: string): T {
  const full = path.join(RAW_DIR, file);
  return JSON.parse(fs.readFileSync(full, "utf8")) as T;
}

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

function fail(errors: string[]): never {
  console.error(`\n✗ Catálogo inválido (${errors.length} error(es)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

function main(): void {
  const cat012 = readJson<RawCatalogFile>("mh-cat-012-departamentos.json");
  const cat013 = readJson<RawCatalogFile>("mh-cat-013-municipios.json");
  const cat008 = readJson<RawCatalogFile>("mh-cat-008-distritos.json");
  const reest = readJson<RawReestructuracion>("reestructuracion-44-262.json");
  const aliases = readJson<RawAliasFile>("aliases-coloquiales.json");

  const errors: string[] = [];

  const foreign = (c: RawCatalogFile): RawCatalogEntry | undefined =>
    c.entries.find((e) => e.code === "00");
  for (const [label, c] of [
    ["CAT-012", cat012],
    ["CAT-013", cat013],
    ["CAT-008", cat008],
  ] as const) {
    if (!foreign(c)) errors.push(`${label}: falta la fila especial 00 (Otro / Para extranjeros)`);
  }

  const deptsRaw = cat012.entries.filter((e) => e.code !== "00");
  const munisRaw = cat013.entries.filter((e) => e.code !== "00");
  const distsRaw = cat008.entries.filter((e) => e.code !== "00");

  if (deptsRaw.length !== 14) errors.push(`CAT-012: se esperaban 14 departamentos, hay ${deptsRaw.length}`);
  if (munisRaw.length !== 44) errors.push(`CAT-013: se esperaban 44 municipios, hay ${munisRaw.length}`);
  if (distsRaw.length !== 262) errors.push(`CAT-008: se esperaban 262 distritos, hay ${distsRaw.length}`);

  const expectedDeptCodes = Array.from({ length: 14 }, (_, i) => String(i + 1).padStart(2, "0"));
  const actualDeptCodes = deptsRaw.map((d) => d.code);
  if (actualDeptCodes.join(",") !== expectedDeptCodes.join(",")) {
    errors.push(`CAT-012: códigos esperados ${expectedDeptCodes.join(",")}; recibidos ${actualDeptCodes.join(",")}`);
  }
  if (new Set(deptsRaw.map((d) => norm(d.name))).size !== deptsRaw.length) {
    errors.push("CAT-012: nombres de departamento duplicados");
  }

  // --- structure of the reorganization mapping ---
  const depts = [...reest.departments].sort((a, b) => a.code.localeCompare(b.code));
  if (depts.length !== 14) errors.push(`reestructuracion: se esperaban 14 departamentos, hay ${depts.length}`);

  const allDistrictIds = new Set<string>();
  const allMuniKeys = new Set<string>();
  const districtIndexById = new Map<string, { dept: RawDepartment; muni: RawMunicipality; dist: RawDistrict }>();
  let totalMunis = 0;
  let totalDists = 0;
  let capitalCount = 0;

  for (const dept of depts) {
    const officialDept = deptsRaw.find((d) => d.code === dept.code);
    if (!officialDept) {
      errors.push(`departamento ${dept.code}: no existe en CAT-012`);
      continue;
    }
    if (norm(officialDept.name) !== norm(dept.name)) {
      errors.push(`departamento ${dept.code}: nombre "${dept.name}" no coincide con CAT-012 "${officialDept.name}"`);
    }

    const deptDistricts: RawDistrict[] = [];
    for (const muni of dept.municipalities) {
      totalMunis += 1;
      const muniKey = `${dept.code}:${muni.code}`;
      if (allMuniKeys.has(muniKey)) errors.push(`municipio duplicado ${muniKey}`);
      allMuniKeys.add(muniKey);
      for (const dist of muni.districts) {
        totalDists += 1;
        if (allDistrictIds.has(dist.id)) errors.push(`id de distrito duplicado: ${dist.id}`);
        allDistrictIds.add(dist.id);
        if (dist.isDepartmentCapital) capitalCount += 1;
        deptDistricts.push(dist);
        districtIndexById.set(dist.id, { dept, muni, dist });
      }
    }
    deptDistricts.sort((a, b) => a.code.localeCompare(b.code));
    const legacyCount = deptDistricts.length;
    const newCount = dept.municipalities.length;

    // CAT-008 slice for this department
    const expectedDistCodes = Array.from({ length: legacyCount }, (_, i) => String(i + 1).padStart(2, "0"));
    const cat008ByCode = new Map(distsRaw.map((d) => [d.code, d]));

    // The official CAT-008 block is ordered by department (same order as CAT-012)
    // and by code 01..N inside each department. We slice it using the law counts.
    const distOffset = depts
      .filter((d) => d.code < dept.code)
      .reduce((acc, d) => acc + d.municipalities.reduce((n, m) => n + m.districts.length, 0), 0);
    const slice8 = distsRaw.slice(distOffset, distOffset + legacyCount);
    if (slice8.map((d) => d.code).join(",") !== expectedDistCodes.join(",")) {
      errors.push(
        `CAT-008 (${dept.name}): códigos esperados ${expectedDistCodes[0]}..${expectedDistCodes.at(-1)}; recibidos ${slice8.map((d) => d.code).join(",")}`,
      );
    }
    const slice8ByCode = new Map(slice8.map((d) => [d.code, d]));
    for (const dist of deptDistricts) {
      const official = slice8ByCode.get(dist.code) ?? cat008ByCode.get(dist.code);
      if (!official) {
        errors.push(`CAT-008 (${dept.name}): no existe código ${dist.code} para "${dist.name}"`);
        continue;
      }
      if (official.name.trim() !== dist.cat008Name.trim()) {
        errors.push(
          `CAT-008 (${dept.name}): código ${dist.code} dice "${official.name}" y el mapeo dice "${dist.cat008Name}"`,
        );
      }
    }

    // CAT-013 slice for this department: codes continue after the legacy count
    const expectedMuniCodes = Array.from({ length: newCount }, (_, i) =>
      String(legacyCount + 1 + i).padStart(2, "0"),
    );
    const muniOffset = depts
      .filter((d) => d.code < dept.code)
      .reduce((acc, d) => acc + d.municipalities.length, 0);
    const slice13 = munisRaw.slice(muniOffset, muniOffset + newCount);
    if (slice13.map((m) => m.code).join(",") !== expectedMuniCodes.join(",")) {
      errors.push(
        `CAT-013 (${dept.name}): códigos esperados ${expectedMuniCodes.join(",")}; recibidos ${slice13.map((m) => m.code).join(",")}`,
      );
    }
    dept.municipalities.forEach((muni, index) => {
      const official = slice13[index];
      if (!official) {
        errors.push(`CAT-013 (${dept.name}): falta municipio ${muni.code} ${muni.name}`);
        return;
      }
      if (norm(official.name) !== norm(muni.name)) {
        errors.push(`CAT-013 (${dept.name}): "${muni.name}" no coincide con "${official.name}"`);
      }
      const minCode = legacyCount + 1;
      const maxCode = legacyCount + newCount;
      const numeric = Number(muni.code);
      if (numeric < minCode || numeric > maxCode) {
        errors.push(`CAT-013 (${dept.name}): código ${muni.code} fuera de rango ${minCode}..${maxCode}`);
      }
    });

    // cabecera departamental
    if (!dept.municipalities.some((m) => norm(m.name) === norm(dept.cabeceraDepartamental))) {
      errors.push(
        `departamento ${dept.name}: cabeceraDepartamental "${dept.cabeceraDepartamental}" no coincide con ningún municipio`,
      );
    }

    // capital
    const capitalDistricts = deptDistricts.filter((d) => d.isDepartmentCapital);
    if (capitalDistricts.length !== 1) {
      errors.push(`departamento ${dept.name}: se esperaba exactamente 1 capital, hay ${capitalDistricts.length}`);
    } else if (capitalDistricts[0]!.id !== dept.capitalDistrictId) {
      errors.push(`departamento ${dept.name}: capitalDistrictId no coincide con isDepartmentCapital`);
    }
  }

  if (totalMunis !== 44) errors.push(`reestructuracion: se esperaban 44 municipios, hay ${totalMunis}`);
  if (totalDists !== 262) errors.push(`reestructuracion: se esperaban 262 distritos, hay ${totalDists}`);
  if (capitalCount !== 14) errors.push(`reestructuracion: se esperaban 14 capitales departamentales, hay ${capitalCount}`);

  // --- aliases ---
  const aliasKeys = new Set<string>();
  const aliasRows: Array<[string, number, 0 | 1]> = [];
  const districtIdsOrdered: string[] = [];
  const deptsCompiled: Array<[string, string]> = [];
  const munisCompiled: Array<[string, string, number]> = [];
  const distsCompiled: Array<[string, string, number, number, string | null, string, 0 | 1]> = [];

  depts.forEach((dept, deptIndex) => {
    deptsCompiled.push([dept.code, dept.name]);
    const deptDistricts = dept.municipalities
      .flatMap((muni) => muni.districts.map((dist) => ({ muni, dist })))
      .sort((a, b) => a.dist.code.localeCompare(b.dist.code));
    const muniBase = munisCompiled.length;
    dept.municipalities.forEach((muni) => {
      munisCompiled.push([muni.code, muni.name, deptIndex]);
    });
    for (const { muni, dist } of deptDistricts) {
      const muniIndex = muniBase + dept.municipalities.findIndex((m) => m.code === muni.code);
      const postalCode: string | null = null; // v0.1.0: sin tabla oficial de Correos
      districtIdsOrdered.push(dist.id);
      distsCompiled.push([
        dist.code,
        dist.name,
        deptIndex,
        muniIndex,
        postalCode,
        dist.cat008Name,
        dist.isDepartmentCapital ? 1 : 0,
      ]);
    }
  });

  for (const entry of aliases.entries) {
    const key = norm(entry.alias).toLowerCase();
    if (!key) {
      errors.push("alias vacío");
      continue;
    }
    if (aliasKeys.has(key)) errors.push(`alias duplicado: "${entry.alias}"`);
    aliasKeys.add(key);
    const idx = districtIdsOrdered.indexOf(entry.districtId);
    if (idx < 0) {
      errors.push(`alias "${entry.alias}": districtId desconocido "${entry.districtId}"`);
      continue;
    }
    aliasRows.push([key, idx, entry.requiresContext ? 1 : 0]);
  }

  if (errors.length > 0) fail(errors);

  const metadata: CatalogMetadata = {
    version: "1.1.0",
    mhCat012Version: cat012.version,
    mhCat013Version: cat013.version,
    updatedAt: cat012.retrievedAt,
    counts: { departments: 14, municipalities: 44, districts: 262 },
    postalCodesIncluded: false,
    sources: [
      {
        name: "Ministerio de Hacienda — Catálogos DTE V 1.1 (CAT-008, CAT-012, CAT-013)",
        url: cat012.sourceUrl,
        retrievedAt: cat012.retrievedAt,
      },
      {
        name: "Asamblea Legislativa — Decreto Legislativo No. 762, Ley Especial para la Reestructuración Municipal",
        url: reest.sourceUrl,
        retrievedAt: reest.retrievedAt,
      },
    ],
  };

  const lines: string[] = [];
  lines.push("// AUTO-GENERATED FILE — DO NOT EDIT.");
  lines.push("// Generated by scripts/build-catalog.ts from data/raw/*.json");
  lines.push("// Official source: MH CAT-008/CAT-012/CAT-013 V 1.1 (modified 2026-06-29) + Decreto Legislativo 762.");
  lines.push("");
  lines.push(`export const CATALOG_METADATA = ${JSON.stringify(metadata, null, 2)} as const;`);
  lines.push("");
  lines.push("/** [code, name] — department index = code - 1 */");
  lines.push("export const DEPARTMENTS: readonly (readonly [string, string])[] = [");
  for (const row of deptsCompiled) lines.push(`  ${JSON.stringify(row)},`);
  lines.push("];");
  lines.push("");
  lines.push("/** [code, name, deptIndex] */");
  lines.push("export const MUNICIPALITIES: readonly (readonly [string, string, number])[] = [");
  for (const row of munisCompiled) lines.push(`  ${JSON.stringify(row)},`);
  lines.push("];");
  lines.push("");
  lines.push("/** [code, name, deptIndex, muniIndex, postalCode, cat008Name, isDepartmentCapital] */");
  lines.push(
    "export const DISTRICTS: readonly (readonly [string, string, number, number, string | null, string, 0 | 1])[] = [",
  );
  for (const row of distsCompiled) lines.push(`  ${JSON.stringify(row)},`);
  lines.push("];");
  lines.push("");
  lines.push("/** [alias, districtIndex, requiresContext] */");
  lines.push("export const ALIASES: readonly (readonly [string, number, 0 | 1])[] = [");
  for (const row of aliasRows) lines.push(`  ${JSON.stringify(row)},`);
  lines.push("];");
  lines.push("");

  const content = lines.join("\n");

  if (CHECK) {
    const current = fs.existsSync(OUT_FILE) ? fs.readFileSync(OUT_FILE, "utf8") : "";
    if (current !== content) {
      console.error("✗ data/generated/catalog.compiled.ts está desactualizado. Ejecuta `pnpm catalog:build`.");
      process.exit(1);
    }
    console.log(
      `✓ Catálogo verificado: 14 departamentos, 44 municipios, 262 distritos, ${aliasRows.length} alias; postalCode=null (v0.1.0).`,
    );
    return;
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, content, "utf8");
  console.log(
    `✓ data/generated/catalog.compiled.ts generado: 14 departamentos, 44 municipios, 262 distritos, ${aliasRows.length} alias; postalCode=null (v0.1.0).`,
  );
}

main();
