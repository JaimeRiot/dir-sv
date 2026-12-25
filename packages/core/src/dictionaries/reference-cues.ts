/** Disparadores de referencia en orden de longitud (se compilan en una única regex no ambigua). */
export const REFERENCE_CUES: readonly string[] = [
  "a la par de",
  "al costado norte de",
  "al costado sur de",
  "al costado oriente de",
  "al costado poniente de",
  "antes de llegar a",
  "esquina opuesta a",
  "a media cuadra de",
  "frente al",
  "frente a",
  "enfrente de",
  "contiguo al",
  "contiguo a",
  "costado de",
  "atrás de",
  "atras de",
  "detrás de",
  "detras de",
  "arriba de",
  "abajo de",
  "pasando",
  "por el",
  "por la",
  "cerca de",
  "referencia:",
  "ref:",
];

export const REFERENCE_CUE_REGEX = new RegExp(
  `\\b(?:${[...REFERENCE_CUES].sort((a, b) => b.length - a.length).join("|")})(?=\\s|$)`,
  "gi",
);
