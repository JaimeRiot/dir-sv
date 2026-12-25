import type { ParseOptions, ParsedSvAddress } from "../types";
import { computeConfidence } from "./confidence";
import { componentsStage } from "./components";
import { formatterStage } from "./formatter";
import { normalizeStage } from "./normalize";
import { referenceStage } from "./reference";
import { territoryStage } from "./territory";

const RURAL_TYPES = new Set(["Cantón", "Caserío", "Parcelación", "Finca"]);

/** Pipeline determinístico completo de parsing de direcciones de El Salvador. */
export function parseSvAddress(input: string, options: ParseOptions = {}): ParsedSvAddress {
  const safeInput = typeof input === "string" ? input : "";
  const state = normalizeStage(safeInput);
  const resolved = territoryStage(state, options);
  state.territory = resolved.territory;
  state.territoryCandidates = resolved.candidates;
  referenceStage(state);
  componentsStage(state);
  const formatted = formatterStage(state, options, resolved.conflict);
  const confidence = computeConfidence(state, state.territory, formatted.truncated, resolved.conflict);

  const types = [state.settlement?.type, state.subSettlement?.type].filter(Boolean) as string[];
  const areaType: ParsedSvAddress["areaType"] = types.some((t) => RURAL_TYPES.has(t))
    ? "rural"
    : types.length > 0
      ? "urban"
      : "unknown";

  const parsed: ParsedSvAddress = {
    raw: state.raw,
    normalized: state.normalized,
    formatted: formatted.formatted,
    areaType,
    settlement: state.settlement,
    subSettlement: state.subSettlement,
    streets: state.streets,
    polygon: state.polygon,
    passage: state.passage,
    unit: state.unit,
    reference: state.reference,
    residual: state.residual,
    territory: state.territory,
    territoryCandidates: state.territoryCandidates,
    mhDte: formatted.mhDte,
    confidence,
    warnings: state.warnings,
  };

  if (options.debug) {
    parsed.debug = {
      spans: state.debugSpans,
      steps: state.steps,
      ...(state.fuzzyEvaluations.length > 0 ? { fuzzyEvaluations: state.fuzzyEvaluations } : {}),
    };
  }

  return parsed;
}
