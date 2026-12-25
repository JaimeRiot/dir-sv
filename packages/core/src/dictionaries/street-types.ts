import type { CardinalDirection, StreetType } from "../types";

export const STREET_VARIANTS: ReadonlyMap<string, StreetType> = new Map([
  ["calle", "Calle"],
  ["c", "Calle"],
  ["cll", "Calle"],
  ["avenida", "Avenida"],
  ["av", "Avenida"],
  ["ave", "Avenida"],
  ["bulevar", "Bulevar"],
  ["boulevard", "Bulevar"],
  ["blvd", "Bulevar"],
  ["blv", "Bulevar"],
  ["alameda", "Alameda"],
  ["carretera", "Carretera"],
  ["carret", "Carretera"],
  ["carr", "Carretera"],
  ["ca-1", "Carretera"],
  ["rn-18", "Carretera"],
  ["autopista", "Autopista"],
  ["prolongacion", "Prolongación"],
  ["prol", "Prolongación"],
  ["prolong", "Prolongación"],
  ["diagonal", "Diagonal"],
  ["final", "Final"],
  ["desvio", "Desvío"],
]);

export const CARDINAL_VARIANTS: ReadonlyMap<string, CardinalDirection> = new Map([
  ["norte", "Norte"],
  ["n", "Norte"],
  ["nte", "Norte"],
  ["sur", "Sur"],
  ["s", "Sur"],
  ["oriente", "Oriente"],
  ["o", "Oriente"],
  ["ote", "Oriente"],
  ["poniente", "Poniente"],
  ["p", "Poniente"],
  ["pte", "Poniente"],
]);

export const PASSAGE_VARIANTS: ReadonlyMap<string, "Pasaje" | "Senda" | "Callejón" | "Avenida Interna"> = new Map([
  ["pasaje", "Pasaje"],
  ["pje", "Pasaje"],
  ["psje", "Pasaje"],
  ["senda", "Senda"],
  ["sda", "Senda"],
  ["callejon", "Callejón"],
  ["avenida interna", "Avenida Interna"],
]);

export const POLYGON_VARIANTS: ReadonlyMap<string, string> = new Map([
  ["poligono", "Polígono"],
  ["polig", "Polígono"],
  ["pol", "Polígono"],
  ["block", "Block"],
  ["bloque", "Block"],
  ["blk", "Block"],
  ["bl", "Block"],
  ["manzana", "Manzana"],
  ["mz", "Manzana"],
  ["grupo", "Grupo"],
  ["zona", "Zona"],
]);

export const UNIT_VARIANTS: ReadonlyMap<string, "Casa" | "Lote" | "Local" | "Apartamento" | "Bodega" | "Oficina" | "Edificio"> = new Map([
  ["casa", "Casa"],
  ["csa", "Casa"],
  ["c", "Casa"],
  ["lote", "Lote"],
  ["local", "Local"],
  ["loc", "Local"],
  ["apartamento", "Apartamento"],
  ["apto", "Apartamento"],
  ["apt", "Apartamento"],
  ["bodega", "Bodega"],
  ["oficina", "Oficina"],
  ["edificio", "Edificio"],
]);

export const STREET_TYPE_ORDER = [
  "prolongacion",
  "autopista",
  "carretera",
  "boulevard",
  "bulevar",
  "avenida",
  "calle",
  "alameda",
  "diagonal",
  "desvio",
  "final",
] as const;
