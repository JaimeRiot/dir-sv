import { parseSvAddress, toMhAddress, type MhCatalogMode, type ParseOptions } from "dir-sv";
import { flagBoolean, flagString, type CliArgs } from "../args";

export function runParse(args: CliArgs): number {
  const input = args.positional.join(" ").trim();
  if (!input) {
    console.error('Uso: dir-sv parse "<dirección>" [--json] [--dte] [--default-dept <código|nombre>] [--pretty]');
    return 1;
  }
  const mode = flagString(args.flags, "mode");
  const options: ParseOptions = {
    defaultDepartment: flagString(args.flags, "default-dept"),
    ...(mode === "current-44" || mode === "legacy-262" ? { mhCatalogMode: mode as MhCatalogMode } : {}),
  };
  const pretty = flagBoolean(args.flags, "pretty");

  if (flagBoolean(args.flags, "dte")) {
    const result = toMhAddress(input, options);
    console.log(
      JSON.stringify(result.ok ? result.value : { ok: false, warnings: result.warnings }, null, pretty ? 2 : undefined),
    );
    return 0;
  }
  if (flagBoolean(args.flags, "json") || pretty) {
    console.log(JSON.stringify(parseSvAddress(input, options), null, pretty ? 2 : undefined));
    return 0;
  }
  console.log(parseSvAddress(input, options).formatted);
  return 0;
}
