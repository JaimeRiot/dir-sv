import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSvAddress } from "../packages/core/src/index";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = ["urban-amss.json", "urban-interior.json", "rural-cantones.json", "messy-realworld.json"];
const samples = FIXTURES.flatMap((file) =>
  (JSON.parse(fs.readFileSync(path.join(ROOT, "fixtures", file), "utf8")) as Array<{ input: string }>).map(
    (c) => c.input,
  ),
);

const ITERATIONS = 10_000;
const start = performance.now();
for (let i = 0; i < ITERATIONS; i += 1) {
  parseSvAddress(samples[i % samples.length]!);
}
const elapsed = performance.now() - start;
const perSecond = Math.round(ITERATIONS / (elapsed / 1000));
console.log(`parseSvAddress: ${perSecond} dir/seg (${(elapsed / ITERATIONS).toFixed(3)} ms/dir)`);
console.log(`Objetivo: > 2,000 dir/seg y < 0.5 ms/dir`);
if (perSecond < 2_000) {
  console.error("✗ Regresión de rendimiento detectada");
  process.exit(1);
}
console.log("✓ Dentro del objetivo");
