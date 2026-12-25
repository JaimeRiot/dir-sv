import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IDEAL_GZIP = 20 * 1024;
const HARD_GZIP = 30 * 1024;

const result = await build({
  entryPoints: [path.join(ROOT, "packages", "core", "src", "index.ts")],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "neutral",
  target: "es2020",
  write: false,
  legalComments: "none",
  logLevel: "silent",
});

const output = result.outputFiles[0]!;
const code = output.contents;
const gzip = gzipSync(code, { level: 9 }).length;

const kb = (bytes: number): string => `${(bytes / 1024).toFixed(2)} KB`;
console.log("Presupuesto de bundle de `dir-sv` (core + catálogo, minificado):");
console.log(`  minificado : ${kb(code.byteLength)}`);
console.log(`  gzip       : ${kb(gzip)}  (ideal <= ${kb(IDEAL_GZIP)}, techo duro <= ${kb(HARD_GZIP)})`);

if (gzip > HARD_GZIP) {
  console.error(`✗ Presupuesto excedido: gzip ${kb(gzip)} > techo duro ${kb(HARD_GZIP)}`);
  process.exit(1);
}
if (gzip > IDEAL_GZIP) {
  console.warn(`! Por encima del objetivo ideal (${kb(gzip)} > ${kb(IDEAL_GZIP)}), pero dentro del techo duro.`);
} else {
  console.log("✓ Dentro del objetivo ideal.");
}
