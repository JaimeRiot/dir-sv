import type { SettlementType } from "../types";

export interface SettlementDictionaryEntry {
  canonical: SettlementType;
  area: "urban" | "rural";
  variants: readonly string[];
}

export const SETTLEMENT_DICTIONARY: readonly SettlementDictionaryEntry[] = [
  { canonical: "Colonia", area: "urban", variants: ["colonia", "col", "cl"] },
  { canonical: "Residencial", area: "urban", variants: ["residencial", "res", "resid"] },
  { canonical: "Urbanización", area: "urban", variants: ["urbanizacion", "urb", "urbaniz"] },
  { canonical: "Barrio", area: "urban", variants: ["barrio", "bo", "b"] },

  { canonical: "Reparto", area: "urban", variants: ["reparto", "rep"] },
  { canonical: "Condominio", area: "urban", variants: ["condominio", "cond"] },
  { canonical: "Comunidad", area: "urban", variants: ["comunidad", "com"] },
  { canonical: "Lotificación", area: "urban", variants: ["lotificacion", "lot", "lotif"] },
  { canonical: "Zona", area: "urban", variants: ["zona"] },
  { canonical: "Cantón", area: "rural", variants: ["canton", "cton", "ctón"] },
  { canonical: "Caserío", area: "rural", variants: ["caserio", "cas"] },
  { canonical: "Parcelación", area: "rural", variants: ["parcelacion", "parcel"] },
  { canonical: "Finca", area: "rural", variants: ["finca"] },
];

export const SETTLEMENT_VARIANTS: ReadonlyMap<string, SettlementDictionaryEntry> = (() => {
  const map = new Map<string, SettlementDictionaryEntry>();
  for (const entry of SETTLEMENT_DICTIONARY) {
    for (const variant of entry.variants) map.set(variant, entry);
  }
  return map;
})();
