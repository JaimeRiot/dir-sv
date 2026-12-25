import type { TerritoryMatch } from "../types";
import type { ParseState } from "./state";

/** Etapa 5: cálculo determinístico de confidence (clamp 0..1, techo 0.65 si ambiguo). */
export function computeConfidence(
  state: ParseState,
  territory: TerritoryMatch | null,
  truncated: boolean,
  conflict: boolean,
): number {
  let score = 0;

  if (territory) {
    if (territory.ambiguous) score += 0.15;
    else if (territory.matchType === "fuzzy") score += 0.28;
    else score += 0.4;
  }

  if (state.settlement || state.streets.length > 0) score += 0.25;

  if (
    state.unit ||
    state.passage ||
    state.polygon ||
    state.streets.some((street) => Boolean(street.kilometer))
  ) {
    score += 0.2;
  }

  const residualLength = state.residual?.length ?? 0;
  const usefulLength = state.normalized.length;
  if (residualLength === 0 || (usefulLength > 0 && residualLength / usefulLength < 0.1)) {
    score += 0.15;
  }

  if (conflict) score -= 0.35;
  if (truncated) score -= 0.05;
  if (territory?.ambiguous) score = Math.min(score, 0.65);

  return Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
}
