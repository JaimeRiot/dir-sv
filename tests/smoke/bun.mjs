// Smoke test: import del build ESM de `dir-sv` en Bun.
import { parseSvAddress, toMhAddress, validateMhAddress, CATALOG_METADATA } from "../../packages/core/dist/index.js";

const input = "Colonia Escalón, Casa #14-B, San Salvador";
const parsed = parseSvAddress(input);
if (parsed.territory?.district?.name !== "San Salvador") throw new Error("distrito inesperado");
const res = toMhAddress(input);
if (!res.ok || !validateMhAddress(res.value).valid) throw new Error("DTE inválido");
if (CATALOG_METADATA.counts.districts !== 262) throw new Error("conteo de distritos inesperado");
console.log("bun ok");
