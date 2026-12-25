import { existsSync } from "node:fs";
import { validateMhAddress } from "dir-sv";
import { flagBoolean, flagString, type CliArgs } from "../args";
import { readRows } from "../io/reader";

export async function runValidate(args: CliArgs): Promise<number> {
  const file = args.positional[0];
  if (!file || !existsSync(file)) {
    console.error("Uso: dir-sv validate <archivo.csv|json|ndjson> [--dept-col departamento] [--muni-col municipio] [--comp-col complemento] [--strict]");
    return 1;
  }
  const deptCol = flagString(args.flags, "dept-col") ?? "departamento";
  const muniCol = flagString(args.flags, "muni-col") ?? "municipio";
  const compCol = flagString(args.flags, "comp-col") ?? "complemento";
  const strict = flagBoolean(args.flags, "strict");

  let total = 0;
  let valid = 0;
  let invalid = 0;
  let obsolete262 = 0;
  let longComplementos = 0;
  const samples: string[] = [];

  for await (const row of readRows(file)) {
    total += 1;
    const addr = {
      departamento: row[deptCol] ?? "",
      municipio: row[muniCol] ?? "",
      complemento: row[compCol] ?? "",
    };
    if (addr.complemento.length > 200) longComplementos += 1;
    const result = validateMhAddress(addr, "current-44");
    if (result.valid) {
      valid += 1;
    } else {
      invalid += 1;
      if (validateMhAddress(addr, "legacy-262").valid) obsolete262 += 1;
      if (samples.length < 10) samples.push(`fila ${total}: ${result.errors.join("; ")}`);
    }
  }

  console.log(
    JSON.stringify(
      {
        total,
        valid,
        invalid,
        obsolete262,
        complementosSobre200: longComplementos,
      },
      null,
      2,
    ),
  );
  for (const sample of samples) console.error(sample);
  return strict && invalid > 0 ? 2 : 0;
}
