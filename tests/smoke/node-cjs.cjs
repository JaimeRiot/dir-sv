// Smoke test: require() del build CJS de `dir-sv` en Node.
const { parseSvAddress, toMhAddress, validateMhAddress, CATALOG_METADATA } = require("../../packages/core/dist/index.cjs");

const input = "Colonia Escalón, Casa #14-B, San Salvador";
const parsed = parseSvAddress(input);
if (parsed.territory?.district?.name !== "San Salvador") throw new Error("distrito inesperado");
const res = toMhAddress(input);
if (!res.ok || !validateMhAddress(res.value).valid) throw new Error("DTE inválido");
if (CATALOG_METADATA.counts.districts !== 262) throw new Error("conteo de distritos inesperado");
console.log("node-cjs ok");
