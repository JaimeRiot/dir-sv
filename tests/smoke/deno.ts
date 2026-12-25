// Smoke test: import del build ESM de `dir-sv` en Deno.
// Uso: deno run --allow-read tests/smoke/deno.ts
import { parseSvAddress, toMhAddress, validateMhAddress, CATALOG_METADATA } from "../../packages/core/dist/index.js";

const input = "Colonia Escalón, Casa #14-B, San Salvador";
const parsed = parseSvAddress(input);
if (parsed.territory?.district?.name !== "San Salvador") throw new Error("distrito inesperado");
if (parsed.unit?.value !== "14-B") throw new Error("unidad inesperada");
const res = toMhAddress(input);
if (!res.ok || !validateMhAddress(res.value).valid) throw new Error("DTE inválido");
if (CATALOG_METADATA.counts.districts !== 262) throw new Error("conteo de distritos inesperado");
if (CATALOG_METADATA.postalCodesIncluded !== false) throw new Error("postalCodesIncluded debe ser false en v0.1.0");
console.log("deno ok");
