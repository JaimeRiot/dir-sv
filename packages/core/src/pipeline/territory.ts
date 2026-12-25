import type { ParseOptions, TerritoryMatch } from "../types";
import { CATALOG_INDEX, type IndexedDistrict } from "../catalog-index";
import { DEPARTMENT_ABBREVIATIONS, TERRITORY_PREFIX_GUARD } from "../dictionaries/abbreviations";
import { damerauLevenshtein, maxAllowedDistance } from "../utils/fuzzy";
import { normalizeKey } from "../utils/text";
import { addWarning, consumeRange, freeText, type ParseState } from "./state";

type MatchType = TerritoryMatch["matchType"];

interface TokenSpan {
  key: string;
  start: number;
  end: number;
}

interface TerritoryHit {
  kind: "district" | "municipality" | "department" | "postal";
  indices: number[];
  matchType: MatchType;
  start: number;
  end: number;
  key: string;
  requiresContext?: boolean;
}

const MATCH_RANK: Record<MatchType, number> = {
  exact: 0,
  alias: 1,
  fuzzy: 2,
  "inferred-from-hint": 3,
};

function tokenSpans(text: string, baseOffset: number): TokenSpan[] {
  const spans: TokenSpan[] = [];
  const regex = /[^\s,;|]+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const key = normalizeKey(match[0]);
    if (key) spans.push({ key, start: baseOffset + match.index, end: baseOffset + match.index + match[0].length });
  }
  return spans;
}

function lookupDistrict(key: string): { indices: number[]; matchType: MatchType } | null {
  const exact = CATALOG_INDEX.districtByKey.get(key);
  if (exact) return { indices: [...exact], matchType: "exact" };
  const cat008 = CATALOG_INDEX.districtByCat008Key.get(key);
  if (cat008) return { indices: [...cat008], matchType: "alias" };
  const alias = CATALOG_INDEX.aliasByKey.get(key);
  if (alias) return { indices: [...alias], matchType: "alias" };
  return null;
}

function lookupDepartment(key: string): number[] | null {
  const byKey = CATALOG_INDEX.deptByKey.get(key);
  if (byKey) return [...byKey];
  const byAbbr = CATALOG_INDEX.deptByAbbr.get(key.replace(/\s+/g, " "));
  if (byAbbr) {
    const dept = CATALOG_INDEX.deptByCode.get(byAbbr);
    return dept ? [dept.index] : null;
  }
  return null;
}

function phraseHit(
  phrase: string,
  start: number,
  end: number,
): { kind: "district" | "municipality" | "department"; indices: number[]; matchType: MatchType } | null {
  const district = lookupDistrict(phrase);
  if (district) {
    return { kind: "district", indices: district.indices, matchType: district.matchType };
  }
  const muni = CATALOG_INDEX.muniByKey.get(phrase);
  if (muni) return { kind: "municipality", indices: [...muni], matchType: "exact" };
  const dept = lookupDepartment(phrase);
  if (dept) return { kind: "department", indices: dept, matchType: "exact" };
  return null;
}

function makeMatch(
  district: IndexedDistrict,
  matchType: MatchType,
  ambiguous: boolean,
): TerritoryMatch {
  const dept = CATALOG_INDEX.departments[district.deptIndex]!;
  const muni = CATALOG_INDEX.municipalities[district.muniIndex]!;
  return {
    department: { code: dept.code, name: dept.name },
    municipality: { code: muni.code, name: muni.name },
    district: { legacyMhCode: district.code, name: district.name },
    postalCode: district.postalCode,
    matchType,
    ambiguous,
    granularity: "district",
  };
}

function compareCandidates(
  a: { district: IndexedDistrict; matchType: MatchType },
  b: { district: IndexedDistrict; matchType: MatchType },
  defaultDeptCode: string | undefined,
): number {
  const aDefault = defaultDeptCode && CATALOG_INDEX.departments[a.district.deptIndex]?.code === defaultDeptCode ? 0 : 1;
  const bDefault = defaultDeptCode && CATALOG_INDEX.departments[b.district.deptIndex]?.code === defaultDeptCode ? 0 : 1;
  if (aDefault !== bDefault) return aDefault - bDefault;
  if (a.district.isCapital !== b.district.isCapital) return a.district.isCapital ? -1 : 1;
  if (MATCH_RANK[a.matchType] !== MATCH_RANK[b.matchType]) {
    return MATCH_RANK[a.matchType] - MATCH_RANK[b.matchType];
  }
  const codeA = CATALOG_INDEX.departments[a.district.deptIndex]!.code;
  const codeB = CATALOG_INDEX.departments[b.district.deptIndex]!.code;
  if (codeA !== codeB) return codeA < codeB ? -1 : 1;
  return a.district.key < b.district.key ? -1 : a.district.key > b.district.key ? 1 : 0;
}

function resolveDepartmentHint(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const key = normalizeKey(value);
  if (/^\d{1,2}$/.test(key)) return key.padStart(2, "0");
  const byKey = CATALOG_INDEX.deptByKey.get(key);
  if (byKey && byKey.length === 1) return CATALOG_INDEX.departments[byKey[0]!]!.code;
  const byAbbr = DEPARTMENT_ABBREVIATIONS.get(key.replace(/\s+/g, " "));
  return byAbbr;
}

function collectExactHits(state: ParseState, useGuard: boolean): TerritoryHit[] {
  const hits: TerritoryHit[] = [];
  for (let s = state.segments.length - 1; s >= 0; s -= 1) {
    const segment = state.segments[s]!;
    const tokens = tokenSpans(segment.text, segment.start);

    let hitAdded = false;
    const maxLen = Math.min(4, tokens.length);
    for (let len = maxLen; len >= 1 && !hitAdded; len -= 1) {
      for (let start = 0; start + len <= tokens.length && !hitAdded; start += 1) {
        const phrase = tokens.slice(start, start + len).map((t) => t.key).join(" ");
        const charStart = tokens[start]!.start;
        const charEnd = tokens[start + len - 1]!.end;
        const prevKey = start > 0 ? tokens[start - 1]!.key : undefined;
        if (useGuard && prevKey && TERRITORY_PREFIX_GUARD.has(prevKey)) continue;
        const found = phraseHit(phrase, charStart, charEnd);
        if (!found) continue;
        const requiresContext = CATALOG_INDEX.aliasRequiresContext.get(phrase) === true;
        hits.push({
          kind: found.kind,
          indices: found.indices,
          matchType: found.matchType,
          start: charStart,
          end: charEnd,
          key: phrase,
          requiresContext,
        });
        hitAdded = true;
      }
    }

    // Código postal de 4 dígitos (opcionalmente precedido de "CP")
    const postalRegex = /\b(?:cp\.?\s*)?(\d{4})\b/gi;
    const text = state.normalized.slice(segment.start, segment.end);
    let pmatch: RegExpExecArray | null;
    while ((pmatch = postalRegex.exec(text)) !== null) {
      const code = pmatch[1]!;
      const hasCpPrefix = /cp/i.test(pmatch[0]);
      const segmentIsOnlyCode = /^(?:cp\.?\s*)?\d{4}$/i.test(text.trim());
      if (!hasCpPrefix && !segmentIsOnlyCode) continue;
      const indices = CATALOG_INDEX.postalByCode.get(code);
      if (!indices) continue;
      const charStart = segment.start + pmatch.index;
      const charEnd = charStart + pmatch[0].length;
      hits.push({
        kind: "postal",
        indices: [...indices],
        matchType: "alias",
        start: charStart,
        end: charEnd,
        key: code,
      });
    }
  }
  return hits;
}

function collectFuzzyHits(state: ParseState, maxFuzzyDistance: 0 | 1 | 2): TerritoryHit[] {
  const hits: TerritoryHit[] = [];
  const free = freeText(state);
  const tailSegments = state.segments.slice(-4);
  for (let s = tailSegments.length - 1; s >= 0; s -= 1) {
    const segment = tailSegments[s]!;
    const tokens = tokenSpans(free.slice(segment.start, segment.end), segment.start);
    const maxLen = Math.min(3, tokens.length);
    for (let len = maxLen; len >= 1; len -= 1) {
      for (let start = 0; start + len <= tokens.length; start += 1) {
        const phrase = tokens.slice(start, start + len).map((t) => t.key).join(" ");
        const allowed = Math.min(...phrase.split(" ").map((t) => maxAllowedDistance(t, maxFuzzyDistance)));
        if (allowed <= 0) continue;
        let best = allowed + 1;
        let bestIndices: number[] = [];
        for (const dist of CATALOG_INDEX.districts) {
          const d = damerauLevenshtein(phrase, dist.key, allowed);
          if (d <= allowed) {
            state.fuzzyEvaluations.push({ token: phrase, candidate: dist.name, distance: d });
            if (d < best) {
              best = d;
              bestIndices = [dist.index];
            } else if (d === best) {
              bestIndices.push(dist.index);
            }
          }
        }
        if (bestIndices.length > 0) {
          hits.push({
            kind: "district",
            indices: bestIndices,
            matchType: "fuzzy",
            start: tokens[start]!.start,
            end: tokens[start + len - 1]!.end,
            key: phrase,
          });
          return hits;
        }
      }
    }
  }
  return hits;
}

export interface TerritoryResult {
  territory: TerritoryMatch | null;
  candidates: TerritoryMatch[];
  conflict: boolean;
}

/**
 * v0.1.0: consume tokens de código postal presentes en el texto sin resolverlos
 * ni inventar CP desde tablas no oficiales (postalCode siempre null).
 */
function consumePostalTokens(state: ParseState): void {
  for (const segment of state.segments) {
    const text = state.normalized.slice(segment.start, segment.end);
    const regex = /\b(?:cp\.?\s*)?(\d{4})\b/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const hasPrefix = /cp/i.test(match[0]);
      const onlyCode = /^(?:cp\.?\s*)?\d{4}$/i.test(text.trim());
      if (!hasPrefix && !onlyCode) continue;
      consumeRange(
        state,
        segment.start + match.index,
        segment.start + match.index + match[0].length,
        "territory",
        "postal-ignored",
      );
    }
  }
}

/** Etapa 2: detección territorial y desambiguación. */
export function territoryStage(state: ParseState, options: ParseOptions = {}): TerritoryResult {
  consumePostalTokens(state);
  let hits = collectExactHits(state, true);
  if (hits.length === 0) hits = collectExactHits(state, false);

  const deptKeySet = new Set(CATALOG_INDEX.departments.map((d) => d.key));
  let fuzzyUsed = false;
  const hasSpecificDistrict = hits.some((h) => h.kind === "district" && !deptKeySet.has(h.key));
  if (!hasSpecificDistrict && !hits.some((h) => h.kind === "municipality")) {
    const maxFuzzy = options.maxFuzzyDistance ?? 1;
    if (maxFuzzy > 0) {
      const fuzzy = collectFuzzyHits(state, maxFuzzy);
      if (fuzzy.length > 0) {
        hits.push(...fuzzy);
        fuzzyUsed = true;
        addWarning(state, "TERRITORY_FUZZY_MATCH", "Territorio resuelto por coincidencia aproximada.");
      }
    }
  }

  const defaultDeptCode = resolveDepartmentHint(options.defaultDepartment);
  const departmentHints = new Set<number>();
  if (defaultDeptCode) {
    const dept = CATALOG_INDEX.deptByCode.get(defaultDeptCode);
    if (dept) departmentHints.add(dept.index);
  }
  const municipalityHints = new Set<number>();
  const postalHints = new Set<number>();
  const districtHits: TerritoryHit[] = [];

  for (const hit of hits) {
    if (hit.kind === "department") {
      for (const idx of hit.indices) departmentHints.add(idx);
    } else if (hit.kind === "municipality") {
      for (const idx of hit.indices) municipalityHints.add(idx);
    } else if (hit.kind === "postal") {
      for (const idx of hit.indices) postalHints.add(idx);
    } else {
      districtHits.push(hit);
    }
  }

  // Deduplicar hits por clave (evita que repeticiones del mismo nombre alteren la resolución).
  const uniqueHits = new Map<string, TerritoryHit>();
  for (const hit of districtHits) {
    const prev = uniqueHits.get(hit.key);
    if (!prev || MATCH_RANK[hit.matchType] < MATCH_RANK[prev.matchType]) uniqueHits.set(hit.key, hit);
  }
  districtHits.length = 0;
  districtHits.push(...uniqueHits.values());

  // Un nombre que es simultáneamente departamento y distrito actúa como pista de departamento
  // cuando coexiste con otro distrito más específico (ej. "Ilopango, San Salvador").
  if (districtHits.length > 1) {
    for (let i = districtHits.length - 1; i >= 0; i -= 1) {
      const hit = districtHits[i]!;
      if (deptKeySet.has(hit.key)) {
        const dept = CATALOG_INDEX.deptByKey.get(hit.key)?.[0];
        if (dept !== undefined) departmentHints.add(dept);
        for (const idx of hit.indices) {
          departmentHints.add(CATALOG_INDEX.districts[idx]!.deptIndex);
        }
        districtHits.splice(i, 1);
      }
    }
  }

  // Alias que exigen contexto no se aceptan sin otra pista territorial.
  const hasOtherContext = departmentHints.size > 0 || municipalityHints.size > 0 || postalHints.size > 0 || districtHits.length > 1;
  for (let i = districtHits.length - 1; i >= 0; i -= 1) {
    if (districtHits[i]!.requiresContext && !hasOtherContext) districtHits.splice(i, 1);
  }

  // Consumir todos los hits territoriales para que las siguientes etapas no los reparseen.
  for (const hit of hits) {
    consumeRange(state, hit.start, hit.end, "territory", hit.kind);
  }

  const candidatesMap = new Map<number, MatchType>();
  for (const hit of districtHits) {
    for (const idx of hit.indices) {
      let district = CATALOG_INDEX.districts[idx]!;
      if (departmentHints.size > 0 && !departmentHints.has(district.deptIndex)) continue;
      if (municipalityHints.size > 0 && !municipalityHints.has(district.muniIndex)) continue;
      if (postalHints.size > 0 && !postalHints.has(idx)) continue;
      const existing = candidatesMap.get(idx);
      if (existing === undefined || MATCH_RANK[hit.matchType] < MATCH_RANK[existing]) {
        candidatesMap.set(idx, hit.matchType);
      }
    }
  }

  const conflict =
    departmentHints.size > 0 &&
    districtHits.length > 0 &&
    candidatesMap.size === 0 &&
    districtHits.some((h) => !h.indices.some((idx) => departmentHints.has(CATALOG_INDEX.districts[idx]!.deptIndex)));

  if (conflict) {
    addWarning(
      state,
      "CONFLICTING_DEPARTMENT_AND_DISTRICT",
      "El departamento y el distrito detectados no coinciden.",
    );
    const fallback = districtHits
      .flatMap((hit) =>
        hit.indices.map((idx) => ({ district: CATALOG_INDEX.districts[idx]!, matchType: hit.matchType })),
      )
      .sort((a, b) => compareCandidates(a, b, defaultDeptCode));
    if (fallback.length > 0) {
      const candidates = fallback.map((c) => makeMatch(c.district, c.matchType, false));
      state.steps.push("territory: conflicto detectado");
      return { territory: candidates[0]!, candidates, conflict };
    }
  }

  const sorted = [...candidatesMap.entries()]
    .map(([idx, matchType]) => ({ district: CATALOG_INDEX.districts[idx]!, matchType }))
    .sort((a, b) => compareCandidates(a, b, defaultDeptCode));

  if (sorted.length > 0) {
    const ambiguous = sorted.length > 1;
    const candidates = sorted.map((c) => makeMatch(c.district, c.matchType, ambiguous));
    if (ambiguous) {
      addWarning(state, "TERRITORY_AMBIGUOUS", "Existen varios distritos homónimos posibles.", {
        candidates: sorted.length,
      });
    }
    state.steps.push(`territory: ${sorted.length} candidato(s), matchType=${sorted[0]!.matchType}`);
    return { territory: candidates[0]!, candidates, conflict };
  }

  // Código postal sin otro distrito: el CP identifica un distrito de forma inequívoca (o ambiguo si se comparte).
  if (districtHits.length === 0 && postalHints.size > 0) {
    const postalSorted = [...postalHints]
      .filter((idx) => departmentHints.size === 0 || departmentHints.has(CATALOG_INDEX.districts[idx]!.deptIndex))
      .map((idx) => ({ district: CATALOG_INDEX.districts[idx]!, matchType: "alias" as MatchType }))
      .sort((a, b) => compareCandidates(a, b, defaultDeptCode));
    if (postalSorted.length > 0) {
      const ambiguous = postalSorted.length > 1;
      const candidates = postalSorted.map((c) => makeMatch(c.district, c.matchType, ambiguous));
      if (ambiguous) {
        addWarning(state, "TERRITORY_AMBIGUOUS", "El código postal corresponde a varios distritos.", {
          candidates: postalSorted.length,
        });
      }
      state.steps.push(`territory: ${postalSorted.length} candidato(s) por CP`);
      return { territory: candidates[0]!, candidates, conflict };
    }
  }

  // Sin distrito: resolver a municipio o departamento
  const muniIndices = [...municipalityHints].sort((a, b) => a - b);
  if (muniIndices.length === 1) {
    const muni = CATALOG_INDEX.municipalities[muniIndices[0]!]!;
    const dept = CATALOG_INDEX.departments[muni.deptIndex]!;
    const match: TerritoryMatch = {
      department: { code: dept.code, name: dept.name },
      municipality: { code: muni.code, name: muni.name },
      district: null,
      postalCode: null,
      matchType: "exact",
      ambiguous: false,
      granularity: "municipality",
    };
    state.steps.push("territory: granularity=municipality");
    return { territory: match, candidates: [match], conflict };
  }

  const deptIndices = [...departmentHints].sort((a, b) => a - b);
  if (deptIndices.length === 1) {
    const dept = CATALOG_INDEX.departments[deptIndices[0]!]!;
    const match: TerritoryMatch = {
      department: { code: dept.code, name: dept.name },
      municipality: null,
      district: null,
      postalCode: null,
      matchType: fuzzyUsed ? "fuzzy" : "exact",
      ambiguous: false,
      granularity: "department",
    };
    state.steps.push("territory: granularity=department");
    return { territory: match, candidates: [match], conflict };
  }

  addWarning(state, "TERRITORY_NOT_FOUND", "No se pudo resolver el territorio.");
  state.steps.push("territory: sin resolución");
  return { territory: null, candidates: [], conflict };
}
