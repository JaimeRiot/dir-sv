import { CATALOG, resolveTerritory } from "dir-sv";
import { flagBoolean, type CliArgs } from "../args";

interface LookupRow {
  departamento: string;
  municipio: string;
  distrito: string;
  codigoPostal: string;
}

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function runLookup(args: CliArgs): number {
  const query = args.positional.join(" ").trim();
  if (!query) {
    console.error('Uso: dir-sv lookup "<consulta>" [--json]');
    return 1;
  }
  const key = norm(query);
  const rows: LookupRow[] = [];
  const seen = new Set<string>();

  const push = (row: LookupRow): void => {
    const id = `${row.departamento}|${row.municipio}|${row.distrito}|${row.codigoPostal}`;
    if (!seen.has(id)) {
      seen.add(id);
      rows.push(row);
    }
  };

  for (const match of resolveTerritory(query)) {
    push({
      departamento: `${match.department.code} ${match.department.name}`,
      municipio: match.municipality ? `${match.municipality.code} ${match.municipality.name}` : "",
      distrito: match.district ? `${match.district.legacyMhCode} ${match.district.name}` : "",
      codigoPostal: match.postalCode ?? "",
    });
  }

  if (/^\d{1,2}$/.test(key)) {
    const code = key.padStart(2, "0");
    const dept = CATALOG.departments.find((d) => d[0] === code);
    if (dept) push({ departamento: `${dept[0]} ${dept[1]}`, municipio: "", distrito: "", codigoPostal: "" });
  }

  if (rows.length === 0) {
    for (const dept of CATALOG.departments) {
      if (norm(dept[1]) === key) {
        push({ departamento: `${dept[0]} ${dept[1]}`, municipio: "", distrito: "", codigoPostal: "" });
      }
    }
    for (const [code, name, deptIndex] of CATALOG.municipalities) {
      if (norm(name).includes(key)) {
        const dept = CATALOG.departments[deptIndex]!;
        push({ departamento: `${dept[0]} ${dept[1]}`, municipio: `${code} ${name}`, distrito: "", codigoPostal: "" });
      }
    }
    for (const [code, name, deptIndex, muniIndex, postalCode] of CATALOG.districts) {
      if (norm(name).includes(key)) {
        const dept = CATALOG.departments[deptIndex]!;
        const muni = CATALOG.municipalities[muniIndex]!;
        push({
          departamento: `${dept[0]} ${dept[1]}`,
          municipio: `${muni[0]} ${muni[1]}`,
          distrito: `${code} ${name}`,
          codigoPostal: postalCode ?? "",
        });
      }
    }
  }

  if (rows.length === 0) {
    console.error(`Sin resultados para "${query}"`);
    return 1;
  }
  if (flagBoolean(args.flags, "json")) {
    console.log(JSON.stringify(rows, null, 2));
    return 0;
  }
  for (const row of rows) {
    console.log([row.departamento, row.municipio, row.distrito, row.codigoPostal].filter(Boolean).join(" | "));
  }
  return 0;
}
