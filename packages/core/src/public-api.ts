import type { ParseOptions, ParsedSvAddress, TerritoryMatch } from "./types";
import { sanitizeComplement } from "./utils/text";
import { parseSvAddress } from "./pipeline/parse";

export function resolveTerritory(
  query: string,
  options: Pick<ParseOptions, "defaultDepartment" | "maxFuzzyDistance"> = {},
): TerritoryMatch[] {
  const parsed = parseSvAddress(query, options);
  return parsed.territoryCandidates.length > 0
    ? parsed.territoryCandidates
    : parsed.territory
      ? [parsed.territory]
      : [];
}

export function formatSvAddress(
  parsed: ParsedSvAddress,
  style: "standard" | "compact" | "dte" = "standard",
): string {
  if (style === "dte") return parsed.mhDte?.complemento ?? parsed.formatted;
  if (style === "standard") return parsed.formatted;

  const parts: string[] = [];
  if (parsed.settlement) parts.push(`${parsed.settlement.type} ${parsed.settlement.name}`);
  if (parsed.subSettlement) parts.push(`${parsed.subSettlement.type} ${parsed.subSettlement.name}`);
  for (const street of parsed.streets) {
    const pieces = [street.type, street.name];
    if (street.cardinal) pieces.push(street.cardinal);
    if (street.bis) pieces.push("Bis");
    if (street.kilometer) pieces.push(`Km ${street.kilometer}`);
    parts.push(pieces.join(" "));
  }
  if (parsed.passage) parts.push(`${parsed.passage.type} ${parsed.passage.value}`);
  if (parsed.polygon) parts.push(parsed.polygon);
  if (parsed.unit) parts.push(`${parsed.unit.type} #${parsed.unit.value}`);
  if (parsed.territory) {
    if (parsed.territory.district) parts.push(parsed.territory.district.name);
    if (parsed.territory.municipality) parts.push(parsed.territory.municipality.name);
    parts.push(parsed.territory.department.name);
  }
  return sanitizeComplement(parts.join(", "));
}
