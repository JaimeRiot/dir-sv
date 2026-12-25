import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const FIXTURES_DIR = path.dirname(fileURLToPath(import.meta.url));

interface Detector {
  name: string;
  pattern: RegExp;
}

const DETECTORS: Detector[] = [
  { name: "teléfono SV", pattern: /(?:\+?503[\s.-]?)?\b[267]\d{3}[\s.-]?\d{4}\b/ },
  { name: "DUI", pattern: /\b\d{8}-\d\b/ },
  { name: "correo electrónico", pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { name: "@handle", pattern: /(?:^|[\s(])@[A-Za-z0-9_]{2,}/ },
];

function detect(text: string): string[] {
  return DETECTORS.filter((d) => d.pattern.test(text)).map((d) => d.name);
}

function collectStrings(value: unknown, out: string[]): void {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      out.push(key);
      collectStrings(item, out);
    }
  }
}

function listFixtureFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const result: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...listFixtureFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      result.push(full);
    }
  }
  return result;
}

describe("fixtures-privacy", () => {
  it("los detectores reconocen datos personales y no marcan direcciones normales", () => {
    expect(detect("llamar al +503 7123-4567")).toContain("teléfono SV");
    expect(detect("tel. 2234 5678")).toContain("teléfono SV");
    expect(detect("DUI 01234567-8")).toContain("DUI");
    expect(detect("correo: alguien@example.com")).toContain("correo electrónico");
    expect(detect("instagram: @usuario_sv")).toContain("@handle");

    const safe =
      "Colonia Las Flores, Pasaje Los Pinos #4, Casa 14-B, San Salvador Centro, San Salvador";
    expect(detect(safe)).toEqual([]);
    expect(detect("Cantón El Amate, Caserío Los Ranchos, Carretera Troncal del Norte Km 12.5")).toEqual([]);
  });

  it("ningún fixture JSON contiene teléfonos SV, DUIs, correos ni @handles", () => {
    const files = listFixtureFiles(FIXTURES_DIR);
    const violations: Array<{ file: string; detector: string; sample: string }> = [];

    for (const file of files) {
      const data: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
      const strings: string[] = [];
      collectStrings(data, strings);
      for (const text of strings) {
        for (const detector of detect(text)) {
          violations.push({
            file: path.relative(FIXTURES_DIR, file),
            detector,
            sample: text.slice(0, 80),
          });
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
