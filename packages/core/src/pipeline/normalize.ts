import { createState, type ParseState } from "./state";

/** Etapa 1: preprocesamiento y normalización (sin consumir texto todavía). */
export function normalizeStage(raw: string): ParseState {
  const state = createState(raw);
  state.steps.push(`normalize: ${state.segments.length} segmento(s)`);
  return state;
}
