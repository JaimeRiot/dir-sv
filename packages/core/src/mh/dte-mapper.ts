import type { MhCatalogMode, MhDteAddress, ParseOptions, ParseWarning } from "../types";
import { CATALOG } from "../catalog";
import { sanitizeComplement } from "../utils/text";
import { parseSvAddress } from "../pipeline/parse";

export interface ToMhAddressResult {
  ok: boolean;
  value?: MhDteAddress;
  warnings: ParseWarning[];
}

export interface ValidateMhAddressResult {
  valid: boolean;
  errors: string[];
}

/** Atajo para construir el bloque `direccion` de 3 campos (departamento, municipio, complemento). */
export function toMhAddress(input: string, options?: ParseOptions): ToMhAddressResult {
  const parsed = parseSvAddress(input, options);
  return parsed.mhDte
    ? { ok: true, value: parsed.mhDte, warnings: parsed.warnings }
    : { ok: false, warnings: parsed.warnings };
}

/** Valida coherencia del bloque DTE contra el catálogo oficial seleccionado. */
export function validateMhAddress(
  addr: MhDteAddress,
  mode: MhCatalogMode = "current-44",
): ValidateMhAddressResult {
  const errors: string[] = [];
  if (!addr || typeof addr !== "object") {
    return { valid: false, errors: ["El bloque direccion es nulo o inválido."] };
  }

  const dept = CATALOG.departments.find((d) => d[0] === addr.departamento);
  if (!dept) {
    errors.push(`departamento "${String(addr.departamento)}" no existe en CAT-012.`);
  }
  if (typeof addr.municipio !== "string" || !/^\d{2}$/.test(addr.municipio)) {
    errors.push(`municipio "${String(addr.municipio)}" debe tener 2 dígitos.`);
  } else if (dept) {
    const deptIndex = CATALOG.departments.indexOf(dept);
    const valid =
      mode === "current-44"
        ? CATALOG.municipalities.some((m) => m[0] === addr.municipio && m[2] === deptIndex)
        : CATALOG.districts.some((d) => d[0] === addr.municipio && d[2] === deptIndex);
    if (!valid) {
      errors.push(
        `municipio "${addr.municipio}" no pertenece al departamento "${addr.departamento}" en modo ${mode}.`,
      );
    }
  }

  if (typeof addr.complemento !== "string") {
    errors.push("complemento debe ser una cadena.");
  } else {
    const clean = sanitizeComplement(addr.complemento);
    if (clean.length < 1 || clean.length > 200) {
      errors.push(`complemento debe tener entre 1 y 200 caracteres (tiene ${clean.length}).`);
    }
    if (addr.complemento !== clean) {
      errors.push("complemento debe ser UTF-8 plano, una sola línea, sin emojis ni espacios redundantes.");
    }
  }

  return { valid: errors.length === 0, errors };
}
