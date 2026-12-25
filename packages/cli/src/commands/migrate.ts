import { existsSync } from "node:fs";
import { migrateLegacyTerritory, parseSvAddress, type MhCatalogMode } from "dir-sv";
import { flagBoolean, flagString, type CliArgs } from "../args";
import { readRows, type Row } from "../io/reader";
import { createRowWriter } from "../io/writer";

const NEW_COLUMNS = [
  "sv_depto_cod",
  "sv_muni44_cod",
  "sv_distrito",
  "sv_cp",
  "sv_complemento_dte",
  "sv_confidence",
];

const REVIEW_WARNINGS = new Set([
  "CONFLICTING_DEPARTMENT_AND_DISTRICT",
  "TERRITORY_NOT_FOUND",
  "LEGACY_DISTRICT_REQUIRED",
]);

export async function runMigrate(args: CliArgs): Promise<number> {
  const file = args.positional[0];
  if (!file || !existsSync(file)) {
    console.error(`Uso: dir-sv migrate <archivo.csv|json|ndjson> [--col <nombre>] [--out <archivo>] ...`);
    return 1;
  }
  const col = flagString(args.flags, "col") ?? "direccion";
  const deptCol = flagString(args.flags, "dept-col");
  const muniCol = flagString(args.flags, "muni-col");
  const outFile = flagString(args.flags, "out");
  const reviewFile = flagString(args.flags, "review-out");
  const minConfidenceRaw = flagString(args.flags, "min-confidence") ?? "0.75";
  const minConfidence = Number(minConfidenceRaw);
  const mode = flagString(args.flags, "mode") ?? "current-44";
  const strict = flagBoolean(args.flags, "strict");

  if (!Number.isFinite(minConfidence) || minConfidence < 0 || minConfidence > 1) {
    console.error(`--min-confidence debe estar entre 0 y 1 (recibido: ${minConfidenceRaw})`);
    return 1;
  }
  if (mode !== "current-44" && mode !== "legacy-262") {
    console.error(`--mode debe ser current-44 o legacy-262 (recibido: ${mode})`);
    return 1;
  }

  const outWriter = createRowWriter(outFile);
  const reviewWriter = reviewFile ? createRowWriter(reviewFile) : null;
  let headers: string[] = [];
  let headerWritten = false;
  let total = 0;
  let review = 0;

  try {
    for await (const row of readRows(file)) {
      total += 1;
      if (!headerWritten) {
        headers = [...Object.keys(row).filter((k) => !NEW_COLUMNS.includes(k)), ...NEW_COLUMNS];
        await outWriter.writeHeader(headers);
        if (reviewWriter) await reviewWriter.writeHeader(headers);
        headerWritten = true;
      }

      const address = row[col] ?? "";
      const deptHint = deptCol ? row[deptCol] : undefined;
      const muniHint = muniCol ? row[muniCol] : undefined;
      const migration = deptHint && muniHint ? migrateLegacyTerritory({ departamento: deptHint, municipio: muniHint }) : null;
      const parsed = parseSvAddress(address, {
        defaultDepartment: migration?.ok ? migration.department?.code : deptHint,
        mhCatalogMode: mode as MhCatalogMode,
      });

      const t = parsed.territory;
      const usable = t && !t.ambiguous ? t : null;
      const fallbackUsed = !usable && Boolean(migration?.ok);
      const deptCode = usable?.department.code ?? (fallbackUsed ? migration?.department?.code : undefined) ?? "";
      const muni44Code =
        (usable?.district
          ? migrateLegacyTerritory({ departamento: usable.department.code, municipio: usable.district.legacyMhCode }).municipality44?.code
          : usable?.municipality?.code) ??
        (fallbackUsed ? migration?.municipality44?.code : undefined) ??
        "";
      const confidence = fallbackUsed ? Math.min(parsed.confidence, 0.74) : parsed.confidence;
      const needsReview =
        confidence < minConfidence ||
        t?.ambiguous === true ||
        parsed.warnings.some((w) => REVIEW_WARNINGS.has(w.code));

      const enriched: Row = {
        ...row,
        sv_depto_cod: deptCode,
        sv_muni44_cod: muni44Code,
        sv_distrito: usable?.district?.name ?? (fallbackUsed ? migration?.district?.name : undefined) ?? "",
        sv_cp: usable?.postalCode ?? "",
        sv_complemento_dte: usable ? parsed.mhDte?.complemento ?? "" : "",
        sv_confidence: confidence.toFixed(2),
      };
      await outWriter.writeRow(enriched, headers);
      if (process.env.DIR_SV_DEBUG_MEM && total % 100_000 === 0) {
        const m = process.memoryUsage();
        console.error(
          `mem @${total}: rss=${Math.round(m.rss / 1048576)}MB heapUsed=${Math.round(m.heapUsed / 1048576)}MB heapTotal=${Math.round(m.heapTotal / 1048576)}MB ext=${Math.round(m.external / 1048576)}MB arr=${Math.round(m.arrayBuffers / 1048576)}MB`,
        );
      }
      if (reviewWriter && needsReview) {
        await reviewWriter.writeRow(enriched, headers);
        review += 1;
      }
    }
    if (!headerWritten) {
      headers = NEW_COLUMNS;
      await outWriter.writeHeader(headers);
      if (reviewWriter) await reviewWriter.writeHeader(headers);
    }
  } finally {
    await outWriter.close();
    if (reviewWriter) await reviewWriter.close();
  }

  console.error(`migrate: ${total} fila(s), ${review} para revisión (umbral ${minConfidence.toFixed(2)})`);
  return strict && review > 0 ? 2 : 0;
}
