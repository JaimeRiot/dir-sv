import type { CardinalDirection, PassageComponent, Settlement, StreetComponent, UnitComponent } from "../types";
import { SETTLEMENT_VARIANTS, type SettlementDictionaryEntry } from "../dictionaries/settlement-types";
import {
  CARDINAL_VARIANTS,
  PASSAGE_VARIANTS,
  POLYGON_VARIANTS,
  STREET_TYPE_ORDER,
  STREET_VARIANTS,
  UNIT_VARIANTS,
} from "../dictionaries/street-types";
import { collapseSpaces, normalizeKey, toTitleCase } from "../utils/text";
import { activeSegmentTexts, addWarning, consumeRange, freeText, type ParseState } from "./state";

const STRUCTURE_BOUNDARY =
  /\b(?:colonia|col|cl|residencial|res|resid|urbanizacion|urb|barrio|bo|canton|cton|caserio|cas|parcelacion|finca|poligono|polig|pol|block|blk|bl|manzana|mz|grupo|zona|pasaje|psje|pje|senda|sda|callejon|casa|csa|lote|local|loc|apartamento|apto|apt|bodega|oficina|edificio|nivel|planta|avenida|ave|av|calle|cll|bulevar|boulevard|blvd|blv|carretera|carret|carr|prolongacion|prolong|prol|alameda|autopista|diagonal|desvio|final|etapa|fase|cp)\.?\b|[#]|(?:\bno\.?\b)|n°/gi;

const UNIT_REGEX =
  /\b(casa|csa|c\.?|lote|local|loc|apto\.?|apt\.?|apartamento|bodega|oficina|edificio)\s*(?:#|no\.?|n°|nº)?\s*(\d+[a-z]?(?:\s*[-/]\s*[a-z0-9]+)?)/gi;
const HASH_UNIT_REGEX = /(?:^|[\s,])(?:#|no\.?|n°|nº)\s*(\d+[a-z]?(?:\s*[-/]\s*[a-z0-9]+)?)/gi;
const LEVEL_REGEX = /\b(nivel|planta)\s+(\d+|baja|alta)\b/gi;

const POLYGON_REGEX =
  /\b(pol[ií]gono|pol[ií]g|pol|block|bloque|blk|bl|manzana|mz|grupo|zona)\.?\s+([a-z0-9]+(?:[- ][a-z0-9]+)?)/gi;
const STAGE_REGEX = /\b(?:etapa|fase)\s+([ivx\d]+)\b|\b([ivx\d]+)(?:da|ra|ª|°)?\s+etapa\b/gi;

const PASSAGE_REGEX = /\b(pasaje|psje|pje\.?|senda|sda\.?|callej[oó]n)(?:\s*#|\s*no\.?|\s*n°|\s*nº|\s+)([^,;|]+)/gi;

const NUMBERED_STREET_REGEX =
  /\b(\d+[a-z]?(?:ª|°)?)\s*(avenida|ave\.?|av\.?|calle|cll\.?|c\.?|bulevar|blvd\.?|blv\.?)\s*(norte|sur|oriente|poniente|nte\.?|pte\.?|ote\.?|n\.?|s\.?|p\.?|o\.?)?/gi;

const NAMED_STREET_REGEX =
  /\b(prolongaci[oó]n|prolong|prol\.?|autopista|carretera|carret|carr\.?|bulevar|boulevard|blvd\.?|blv\.?|avenida|ave\.?|av\.?|alameda|calle|cll\.?|diagonal|desv[ií]o|final)\s+(?:al\s+)?([^,;|]+)/gi;

const SETTLEMENT_REGEX =
  /\b(colonia|col\.?|cl\.?|residencial|res\.?|resid\.?|urbanizaci[oó]n|urb\.?|urbaniz\.?|barrio|bo\.?|b°|bº|reparto|rep\.?|condominio|cond\.?|comunidad|com\.?|lotificaci[oó]n|lot\.?|lotif\.?|cant[oó]n|ct[oó]n\.?|caser[ií]o|cas\.?|parcelaci[oó]n|parcel\.?|finca|zona)\s+([^,;|]+)/gi;

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };

function romanToNumber(value: string): string {
  const lower = value.toLowerCase();
  return lower in ROMAN ? String(ROMAN[lower]) : value;
}

function trimAtStructures(value: string): string {
  // Escanea sobre una copia con los conectores de intersección ("y", "e", "esq.",
  // "esquina", "esquina") sustituidos por relleno de la misma longitud. Así no
  // actúan como límite estructural ni desplazan índices sobre el texto original.
  // La lista de conectores es explícita (no depende de \b con "." final).
  const connectorRegex = /(^|\s)(y|e|esq|esquina)(?=\s|\.|$)/gi;
  const protectedArr: boolean[] = new Array(value.length).fill(false);
  let cm: RegExpExecArray | null;
  while ((cm = connectorRegex.exec(value)) !== null) {
    const start = cm.index + cm[1]!.length;
    for (let i = start; i < start + cm[2]!.length; i += 1) protectedArr[i] = true;
  }
  let proxy = "";
  for (let i = 0; i < value.length; i += 1) proxy += protectedArr[i] ? "_" : value[i];
  STRUCTURE_BOUNDARY.lastIndex = 0;
  let match: RegExpExecArray | null = null;
  let candidate: RegExpExecArray | null;
  while ((candidate = STRUCTURE_BOUNDARY.exec(proxy)) !== null) {
    match = candidate;
    break;
  }
  const cut = match && !protectedArr[match.index] ? value.slice(0, match.index) : value;
  return collapseSpaces(cut.replace(/[,;|.\s-]+$/, ""));
}

function normalizeUnitValue(value: string): string {
  const compact = collapseSpaces(value).replace(/\s*[-/]\s*/g, "-");
  const m = /^(\d+)(?:-)?([a-z])$/i.exec(compact);
  return m ? `${m[1]}-${m[2]!.toUpperCase()}` : compact.toUpperCase();
}

function canonicalCardinal(value: string | undefined): CardinalDirection | null {
  if (!value) return null;
  return CARDINAL_VARIANTS.get(normalizeKey(value)) ?? null;
}

function canonicalStreetType(value: string) {
  const key = normalizeKey(value);
  return STREET_VARIANTS.get(key) ?? null;
}

function canonicalSettlement(value: string): SettlementDictionaryEntry | null {
  const key = normalizeKey(value.replace(/[°º]/g, ""));
  return SETTLEMENT_VARIANTS.get(key) ?? null;
}

function canonicalPassage(value: string): PassageComponent["type"] | null {
  return PASSAGE_VARIANTS.get(normalizeKey(value)) ?? null;
}

function canonicalPolygon(value: string): string | null {
  return POLYGON_VARIANTS.get(normalizeKey(value)) ?? null;
}

function canonicalUnit(value: string): UnitComponent["type"] | null {
  const key = normalizeKey(value);
  return UNIT_VARIANTS.get(key) ?? null;
}

function addStreet(state: ParseState, street: StreetComponent): void {
  const key = `${street.type}|${street.name}|${street.cardinal ?? ""}|${street.bis ? "bis" : ""}|${street.kilometer ?? ""}`;
  if (state.streets.some((s) => `${s.type}|${s.name}|${s.cardinal ?? ""}|${s.bis ? "bis" : ""}|${s.kilometer ?? ""}` === key)) {
    return;
  }
  state.streets.push(street);
}

function parseNamedStreetPiece(piece: string, fallbackType: StreetComponent["type"]): StreetComponent[] {
  let text = collapseSpaces(piece);
  if (!text) return [];
  let kilometer: string | null = null;
  const kmMatch = /\bkm\.?\s*(\d+(?:\.\d+)?)\b/i.exec(text);
  if (kmMatch) {
    kilometer = kmMatch[1]!;
    text = collapseSpaces(text.slice(0, kmMatch.index) + " " + text.slice(kmMatch.index + kmMatch[0].length));
  }
  // "Bis" puede ir antes o después del cardinal ("Avenida 1ª Norte Bis", "Avenida 1ª Bis Norte").
  let bis = false;
  const bisRegex = /\b(bis|bism)\b/gi;
  const bisMatch = bisRegex.exec(text);
  if (bisMatch) {
    bis = true;
    text = collapseSpaces(text.slice(0, bisMatch.index) + " " + text.slice(bisMatch.index + bisMatch[0].length));
  }
  let cardinal: CardinalDirection | null = null;
  const cardinalRegex = /\b(norte|sur|oriente|poniente|nte\.?|pte\.?|ote\.?)\b/gi;
  let cm: RegExpExecArray | null;
  while ((cm = cardinalRegex.exec(text)) !== null) {
    const found = canonicalCardinal(cm[1]);
    if (found) {
      cardinal = found;
      text = collapseSpaces(text.slice(0, cm.index) + " " + text.slice(cm.index + cm[0].length));
      break;
    }
  }
  const cleaned = trimAtStructures(text).replace(/\s+(?:de|del|la|las|los|el|al)$/i, "");
  const name = toTitleCase(cleaned);
  if (!name) return [];
  return [{ type: fallbackType, name, cardinal, bis, kilometer }];
}

/** Etapa 4: extractores especializados en orden de especificidad. */
export function componentsStage(state: ParseState): void {
  let pendingStage: string | null = null;
  let free = freeText(state);

  // 1. Unidad / Inmueble
  UNIT_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = UNIT_REGEX.exec(free)) !== null) {
    const type = canonicalUnit(m[1]!);
    if (!type) continue;
    state.unit = { type, value: normalizeUnitValue(m[2]!) };
    consumeRange(state, m.index, m.index + m[0].length, "components", "unit");
  }
  if (!state.unit) {
    free = freeText(state);
    HASH_UNIT_REGEX.lastIndex = 0;
    while ((m = HASH_UNIT_REGEX.exec(free)) !== null) {
      state.unit = { type: "Casa", value: normalizeUnitValue(m[1]!) };
      consumeRange(state, m.index, m.index + m[0].length, "components", "unit");
      break;
    }
  }
  free = freeText(state);
  LEVEL_REGEX.lastIndex = 0;
  while ((m = LEVEL_REGEX.exec(free)) !== null) {
    const level = `${toTitleCase(m[1]!)} ${toTitleCase(m[2]!)}`;
    if (state.unit) state.unit.level = level;
    consumeRange(state, m.index, m.index + m[0].length, "components", "level");
  }

  // 2. Polígono / Block / Etapa
  free = freeText(state);
  POLYGON_REGEX.lastIndex = 0;
  while ((m = POLYGON_REGEX.exec(free)) !== null) {
    const label = canonicalPolygon(m[1]!);
    const value = collapseSpaces(m[2]!).toUpperCase();
    if (!label || !value) continue;
    state.polygon = `${label} ${value}`;
    consumeRange(state, m.index, m.index + m[0].length, "components", "polygon");
  }
  free = freeText(state);
  STAGE_REGEX.lastIndex = 0;
  while ((m = STAGE_REGEX.exec(free)) !== null) {
    const num = romanToNumber(m[1] ?? m[2] ?? "");
    pendingStage = `Etapa ${num}`;
    consumeRange(state, m.index, m.index + m[0].length, "components", "stage");
  }

  // 3. Pasaje / Senda
  free = freeText(state);
  PASSAGE_REGEX.lastIndex = 0;
  while ((m = PASSAGE_REGEX.exec(free)) !== null) {
    const type = canonicalPassage(m[1]!);
    const value = toTitleCase(trimAtStructures(m[2]!));
    if (!type || !value) continue;
    state.passage = { type, value };
    consumeRange(state, m.index, m.index + m[0].length, "components", "passage");
  }

  // 4. Vías e intersecciones
  free = freeText(state);
  NUMBERED_STREET_REGEX.lastIndex = 0;
  while ((m = NUMBERED_STREET_REGEX.exec(free)) !== null) {
    const type = canonicalStreetType(m[2]!);
    if (!type) continue;
    // "Bis" puede ir antes o después del cardinal (1ª Av. Nte. Bis / 1ª Av. Bis Nte.)
    const after = /^\s*(?:bis\b)?\s*(?:bis\b)?/i.exec(free.slice(m.index + m[0].length));
    const bisMatch = /^(?:\s*bis\b)+/i.exec(free.slice(m.index + m[0].length));
    let cardinalText = m[3];
    let end = m.index + m[0].length;
    let bis = Boolean(bisMatch);
    if (bisMatch) {
      end += bisMatch[0].length;
      const nextCardinal = /^\s*(norte|sur|oriente|poniente|nte\.?|pte\.?|ote\.?)\b/i.exec(free.slice(end));
      if (!cardinalText && nextCardinal) {
        cardinalText = nextCardinal[1];
        end += nextCardinal[0].length;
      }
    }
    addStreet(state, {
      type,
      name: normalizeUnitValue(m[1]!),
      cardinal: canonicalCardinal(cardinalText),
      bis,
      kilometer: null,
    });
    consumeRange(state, m.index, end, "components", "street");
  }

  free = freeText(state);
  NAMED_STREET_REGEX.lastIndex = 0;
  while ((m = NAMED_STREET_REGEX.exec(free)) !== null) {
    const type = canonicalStreetType(m[1]!);
    if (!type) continue;
    // El nombre de la vía puede contener una palabra que la etapa territorial ya
    // consumió (p. ej. "Desvío a Suchitoto" cuando "Suchitoto" es distrito). Para
    // no perderla, se reconstruye el tramo desde el texto normalizado hasta el
    // final del segmento (coma / punto y coma), pero se corta en la primera
    // posición ya enmascarada (p. ej. "... KM 152 ILOBASCO, CABAÑAS" → corta en
    // "ILOBASCO", que territorial ya consumió como distrito).
    const typeEnd = m.index + m[1]!.length;
    const segment = state.segments.find((seg) => m!.index >= seg.start && m!.index < seg.end);
    const segEnd = segment ? segment.end : state.normalized.length;
    let cutEnd = segEnd;
    // Si el tramo ya trae un kilómetro ("... KM 152 ILOBASCO"), el nombre de la vía
    // termina ahí y la palabra enmascarada que sigue es territorio, no parte del nombre.
    const kmInSegment = /\bkm\.?\s*\d+(?:\.\d+)?\b/i.exec(state.normalized.slice(typeEnd, segEnd));
    if (kmInSegment) {
      const kmEnd = typeEnd + kmInSegment.index + kmInSegment[0].length;
      for (let i = kmEnd; i < segEnd; i += 1) {
        if (state.mask[i] === 1) {
          cutEnd = i;
          break;
        }
      }
    }
    const unmaskedRest = state.normalized.slice(typeEnd, cutEnd);
    const rawRest = unmaskedRest.replace(/^\s*/, "").replace(/^\s*(?:al\s+)?/i, "").trimEnd();
    const matchEnd = Math.max(m.index + m[0].length, segEnd);
    // La cadena puede contener una intersección: "Calle A esq. Avenida B".
    // Se divide por conectores ANTES de recortar en límites estructurales,
    // conservando el tipo explícito de cada lado.
    const mixed = /^(.+?)\s+(?:y|e|esq\.?|esquina)\s+(prolongaci[oó]n|prolong|prol\.?|autopista|carretera|carret|carr\.?|bulevar|boulevard|blvd\.?|blv\.?|avenida|ave\.?|av\.?|alameda|calle|cll\.?|diagonal|desv[ií]o|final)\s+([^,;|]+)$/i.exec(rawRest);
    if (mixed) {
      for (const street of parseNamedStreetPiece(trimAtStructures(mixed[1]!), type)) addStreet(state, street);
      const secondType = canonicalStreetType(mixed[2]!);
      if (secondType) {
        for (const street of parseNamedStreetPiece(trimAtStructures(mixed[3]!), secondType)) addStreet(state, street);
      }
    } else {
      const rest = trimAtStructures(rawRest);
      const pieces = rest.split(/\s+(?:y|e|esq\.?|esquina)\s+/i);
      for (const piece of pieces) {
        for (const street of parseNamedStreetPiece(piece, type)) addStreet(state, street);
      }
    }
    consumeRange(state, m.index, matchEnd, "components", "street");
  }

  // Conectores de intersección entre vías ya consumidas
  free = freeText(state);
  const CONNECTOR_REGEX = /\b(?:y|e|esq\.?|esquina)\b/gi;
  while ((m = CONNECTOR_REGEX.exec(free)) !== null) {
    const start = m.index;
    const afterStart = start + m[0].length;
    let consumedBefore = false;
    for (let i = Math.max(0, start - 30); i < start; i += 1) {
      if (state.mask[i] === 1) { consumedBefore = true; break; }
    }
    let consumedAfter = false;
    for (let i = afterStart; i < Math.min(state.normalized.length, afterStart + 30); i += 1) {
      if (state.mask[i] === 1) { consumedAfter = true; break; }
    }
    if (consumedBefore && consumedAfter) {
      consumeRange(state, start, afterStart, "components", "connector");
    }
  }

  // 5. Asentamiento urbano y rural
  free = freeText(state);
  const foundSettlements: Array<{ entry: SettlementDictionaryEntry; name: string; start: number; end: number }> = [];
  SETTLEMENT_REGEX.lastIndex = 0;
  while ((m = SETTLEMENT_REGEX.exec(free)) !== null) {
    const entry = canonicalSettlement(m[1]!);
    const name = toTitleCase(trimAtStructures(m[2]!));
    if (!entry || !name) continue;
    foundSettlements.push({ entry, name, start: m.index, end: m.index + m[0].length });
    consumeRange(state, m.index, m.index + m[0].length, "components", "settlement");
  }
  if (foundSettlements.length > 0) {
    const rural = foundSettlements.filter((s) => s.entry.area === "rural");
    const canton = rural.find((s) => s.entry.canonical === "Cantón");
    const caserio = rural.find((s) => s.entry.canonical === "Caserío");
    const primary = canton ?? foundSettlements[0]!;
    const secondary = canton ? caserio : foundSettlements.find((s) => s !== primary);
    state.settlement = { type: primary.entry.canonical, name: primary.name, stage: pendingStage };
    if (secondary) {
      state.subSettlement = { type: secondary.entry.canonical, name: secondary.name };
    }
  }

  // 6. Residual
  const residual = activeSegmentTexts(state)
    .map((s) => s.text)
    .join(", ")
    .replace(/\s+/g, " ")
    .trim();
  state.residual = residual || null;
  if (residual.length >= 2) {
    addWarning(state, "UNPARSED_RESIDUAL_TEXT", "Parte del texto no se pudo estructurar.", {
      length: residual.length,
    });
  }

  state.steps.push(
    `components: unit=${Boolean(state.unit)} polygon=${Boolean(state.polygon)} streets=${state.streets.length} settlement=${Boolean(state.settlement)}`,
  );
}
