/** Distancia de Damerau-Levenshtein acotada (optimal string alignment), con salida temprana. */
export function damerauLevenshtein(a: string, b: string, maxDistance: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;
  if (maxDistance === 0) return 1;

  let prev2: number[] | null = null;
  let prev1: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);

  for (let i = 1; i <= a.length; i += 1) {
    const curr = new Array<number>(b.length + 1);
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(prev1[j]! + 1, curr[j - 1]! + 1, prev1[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, prev2![j - 2]! + 1);
      }
      curr[j] = value;
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > maxDistance) return maxDistance + 1;
    prev2 = prev1;
    prev1 = curr;
  }
  return prev1[b.length]!;
}

/** Reglas de calificación de fuzzy: tokens >= 5; distancia 2 solo para tokens >= 8. */
export function maxAllowedDistance(token: string, configured: 0 | 1 | 2): number {
  if (configured <= 0 || token.length < 5) return 0;
  return configured === 2 && token.length >= 8 ? 2 : 1;
}
