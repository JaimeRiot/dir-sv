import type {
  DebugFuzzyEvaluation,
  DebugSpan,
  ParseWarning,
  PassageComponent,
  Settlement,
  StreetComponent,
  TerritoryMatch,
  UnitComponent,
} from "../types";
import { normalizeRaw, splitSegments, type TextSegment } from "../utils/text";

export interface ParseState {
  raw: string;
  normalized: string;
  segments: TextSegment[];
  mask: Uint8Array;
  debugSpans: DebugSpan[];
  steps: string[];
  fuzzyEvaluations: DebugFuzzyEvaluation[];
  warnings: ParseWarning[];
  territory: TerritoryMatch | null;
  territoryCandidates: TerritoryMatch[];
  reference: string | null;
  settlement: Settlement | null;
  subSettlement: Settlement | null;
  streets: StreetComponent[];
  polygon: string | null;
  passage: PassageComponent | null;
  unit: UnitComponent | null;
  residual: string | null;
}

export function createState(raw: string): ParseState {
  const normalized = normalizeRaw(raw);
  return {
    raw,
    normalized,
    segments: splitSegments(normalized),
    mask: new Uint8Array(normalized.length),
    debugSpans: [],
    steps: [],
    fuzzyEvaluations: [],
    warnings: [],
    territory: null,
    territoryCandidates: [],
    reference: null,
    settlement: null,
    subSettlement: null,
    streets: [],
    polygon: null,
    passage: null,
    unit: null,
    residual: null,
  };
}

/** Copia de `normalized` con los rangos consumidos reemplazados por espacios (mantiene offsets). */
export function freeText(state: ParseState): string {
  let out = "";
  for (let i = 0; i < state.normalized.length; i += 1) {
    out += state.mask[i] === 1 ? " " : state.normalized[i];
  }
  return out;
}

export function consumeRange(
  state: ParseState,
  start: number,
  end: number,
  stage: string,
  field: string,
): void {
  for (let i = Math.max(0, start); i < Math.min(state.normalized.length, end); i += 1) {
    state.mask[i] = 1;
  }
  const text = state.normalized.slice(start, end).trim();
  if (text) state.debugSpans.push({ stage, field, start, end, text });
}

export function addWarning(
  state: ParseState,
  code: ParseWarning["code"],
  message: string,
  meta?: ParseWarning["meta"],
): void {
  state.warnings.push(meta ? { code, message, meta } : { code, message });
}

export function activeSegmentTexts(state: ParseState): Array<{ segment: TextSegment; text: string; offset: number }> {
  const free = freeText(state);
  return state.segments
    .map((segment) => ({
      segment,
      text: free.slice(segment.start, segment.end).replace(/\s+/g, " ").trim(),
      offset: segment.start,
    }))
    .filter((entry) => entry.text.length > 0);
}

export type {
  DebugFuzzyEvaluation,
  DebugSpan,
  ParseWarning,
  PassageComponent,
  Settlement,
  StreetComponent,
  TerritoryMatch,
  UnitComponent,
};
