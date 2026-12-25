import { REFERENCE_CUE_REGEX } from "../dictionaries/reference-cues";
import { consumeRange, freeText, type ParseState } from "./state";

/** Etapa 3: extrae puntos de referencia antes de los componentes estructurales. */
export function referenceStage(state: ParseState): void {
  const free = freeText(state);
  REFERENCE_CUE_REGEX.lastIndex = 0;
  const match = REFERENCE_CUE_REGEX.exec(free);
  if (!match) return;

  const start = match.index;
  let end = start + match[0].length;
  while (end < state.normalized.length && state.mask[end] !== 1) {
    if (state.normalized[end] === ",") {
      const lookahead = state.normalized.slice(end + 1, end + 120);
      let hasTerritoryAhead = false;
      for (let i = 0; i < lookahead.length; i += 1) {
        if (state.mask[end + 1 + i] === 1) {
          hasTerritoryAhead = true;
          break;
        }
      }
      if (hasTerritoryAhead) break;
    }
    end += 1;
  }

  const reference = state.normalized.slice(start, end).replace(/\s+/g, " ").trim();
  if (!reference) return;
  state.reference = reference;
  consumeRange(state, start, end, "reference", "reference");
  state.steps.push("reference: extraída");
}
