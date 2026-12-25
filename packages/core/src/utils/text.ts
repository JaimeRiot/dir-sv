const INVISIBLE = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;
const CONTROL_AND_EMOJI = /[\u0000-\u001F\u007F]|\p{Extended_Pictographic}/gu;
const PREPOSITIONS = new Set(["a", "al", "de", "del", "la", "las", "los", "el", "y", "e", "en", "por", "para"]);

export function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Clave de búsqueda estable: sin diacríticos, minúsculas, sin puntuación débil. */
export function normalizeKey(value: string): string {
  return collapseSpaces(
    stripDiacritics(value)
      .toLowerCase()
      .replace(/[.,;:°ªº'"`´()\[\]/\\]/g, " ")
      .replace(/\s+/g, " "),
  ).trim();
}

/** Normalización de la etapa 1 (NFC, separadores, ordinales, invisibles). */
export function normalizeRaw(value: string): string {
  let text = value.normalize("NFC").replace(INVISIBLE, "");
  text = text.replace(/[\r\n\t]+/g, ", ");
  text = text.replace(/[;|]+/g, ", ");
  text = text.replace(/,{2,}/g, ", ");
  text = text.replace(/\s{2,}/g, " ");
  text = text.replace(/\b(\d+)(?:ra|da|a|°|ª)(?=\s|[.,;]|$)/gi, "$1ª");
  return collapseSpaces(text);
}

export interface TextSegment {
  text: string;
  key: string;
  start: number;
  end: number;
}

export function splitSegments(normalized: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let start = 0;
  for (let i = 0; i <= normalized.length; i += 1) {
    if (i === normalized.length || normalized[i] === ",") {
      const raw = normalized.slice(start, i);
      const trimmed = raw.trim();
      if (trimmed.length > 0) {
        const offset = raw.indexOf(trimmed);
        const segStart = start + (offset >= 0 ? offset : 0);
        segments.push({
          text: trimmed,
          key: normalizeKey(trimmed),
          start: segStart,
          end: segStart + trimmed.length,
        });
      }
      start = i + 1;
    }
  }
  return segments;
}

/** Title Case respetando preposiciones y siglas comunes. */
export function toTitleCase(value: string): string {
  const parts = collapseSpaces(value).split(" ");
  return parts
    .map((word, index) => {
      const upper = word.toUpperCase();
      if (/^(?:KM|CP|NTE|PTE|OTE|SUR|N|S|E|O|BIS|II|III|IV|VI|VII|VIII|IX|XI|XII|TE|STA|SN|FCO|BLVD|AV|CLL|PJE)$/.test(upper)) {
        return upper;
      }
      if (index > 0 && PREPOSITIONS.has(word.toLowerCase())) return word.toLowerCase();
      return word.slice(0, 1).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/** Saneamiento del complemento DTE: UTF-8 plano, una línea, 1..200, sin emojis ni controles. */
export function sanitizeComplement(value: string): string {
  return collapseSpaces(value.replace(CONTROL_AND_EMOJI, " ")).trim();
}
