import type { MhDteAddress, ParseOptions, ParsedSvAddress } from "../types";
import { addWarning, type ParseState } from "./state";
import { sanitizeComplement } from "../utils/text";

export interface FormatterResult {
  formatted: string;
  mhDte: MhDteAddress | null;
  truncated: boolean;
}

function streetToText(street: ParsedSvAddress["streets"][number]): string {
  const parts = [street.type, street.name];
  if (street.cardinal) parts.push(street.cardinal);
  if (street.bis) parts.push("Bis");
  if (street.kilometer) parts.push(`Km ${street.kilometer}`);
  return parts.join(" ");
}

function componentParts(state: ParseState): string[] {
  const parts: string[] = [];
  if (state.settlement) {
    parts.push(`${state.settlement.type} ${state.settlement.name}`);
    if (state.settlement.stage) parts.push(state.settlement.stage);
  }
  if (state.subSettlement) parts.push(`${state.subSettlement.type} ${state.subSettlement.name}`);
  if (state.streets.length > 0) parts.push(state.streets.map(streetToText).join(" y "));
  if (state.passage) parts.push(`${state.passage.type} ${state.passage.value}`);
  if (state.polygon) parts.push(state.polygon);
  if (state.unit) {
    parts.push(`${state.unit.type} #${state.unit.value}`);
    if (state.unit.level) parts.push(state.unit.level);
  }
  return parts;
}

function territoryToText(state: ParseState): string[] {
  const t = state.territory;
  if (!t || t.ambiguous) return [];
  const specific = t.district?.name ?? t.municipality?.name;
  if (specific && specific.toLowerCase() === t.department.name.toLowerCase()) {
    return [t.department.name];
  }
  return specific ? [specific, t.department.name] : [t.department.name];
}

function buildComplement(state: ParseState, mode: MhCatalogModeValue): { value: string; truncated: boolean } {
  const parts = componentParts(state);
  if (state.residual) parts.push(state.residual);
  if (state.reference) parts.push(state.reference);
  if (state.territory?.district) parts.push(state.territory.district.name);
  else if (state.territory?.municipality) parts.push(state.territory.municipality.name);
  let value = sanitizeComplement(parts.join(", "));
  let truncated = false;

  if (value.length > 200) {
    truncated = true;
    if (state.reference) {
      value = sanitizeComplement(
        [...componentParts(state), state.residual ?? "", state.territory?.district?.name ?? state.territory?.municipality?.name ?? ""]
          .filter(Boolean)
          .join(", "),
      );
    }
    if (value.length > 200 && state.residual) {
      value = sanitizeComplement(
        [...componentParts(state), state.territory?.district?.name ?? state.territory?.municipality?.name ?? ""].filter(Boolean).join(", "),
      );
    }
    if (value.length > 200) {
      value = value.slice(0, 200).replace(/\s+\S*$/, "").trim();
    }
  }
  if (mode === "legacy-262" && !state.territory?.district) {
    return { value: "", truncated };
  }
  return { value, truncated };
}

type MhCatalogModeValue = NonNullable<ParseOptions["mhCatalogMode"]>;

/** Etapa 5: formato canónico y proyección DTE (3 campos, sin `distrito` por defecto). */
export function formatterStage(state: ParseState, options: ParseOptions = {}, conflict = false): FormatterResult {
  const mode: MhCatalogModeValue = options.mhCatalogMode ?? "current-44";
  const formatted = sanitizeComplement(
    [...componentParts(state), state.residual ?? "", state.reference ?? "", ...territoryToText(state)]
      .filter(Boolean)
      .join(", "),
  );

  const t = state.territory;
  if (!t || t.ambiguous || conflict || t.granularity === "department") {
    if (mode === "legacy-262" && (!t || !t.district)) {
      addWarning(
        state,
        "LEGACY_DISTRICT_REQUIRED",
        "El modo legacy-262 requiere un distrito resuelto; no se emitió mhDte.",
      );
    }
    return { formatted, mhDte: null, truncated: false };
  }

  const municipio = mode === "legacy-262" ? t.district?.legacyMhCode : t.municipality?.code;
  if (!municipio) {
    if (mode === "legacy-262") {
      addWarning(
        state,
        "LEGACY_DISTRICT_REQUIRED",
        "El modo legacy-262 requiere un distrito resuelto; no se emitió mhDte.",
      );
    }
    return { formatted, mhDte: null, truncated: false };
  }

  const { value: complemento, truncated } = buildComplement(state, mode);
  if (truncated) {
    addWarning(state, "COMPLEMENT_TRUNCATED", "El complemento DTE superó 200 caracteres y fue recortado.");
  }
  if (!complemento || complemento.length > 200) {
    return { formatted, mhDte: null, truncated };
  }

  return {
    formatted,
    mhDte: { departamento: t.department.code, municipio, complemento },
    truncated,
  };
}
