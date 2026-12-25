#!/usr/bin/env node
import { CATALOG_METADATA } from "dir-sv";
import { parseArgs } from "./args";
import { runLookup } from "./commands/lookup";
import { runMigrate } from "./commands/migrate";
import { runParse } from "./commands/parse";
import { runValidate } from "./commands/validate";

const HELP = `dir-sv — Direcciones postales y territoriales de El Salvador (catálogo ${CATALOG_METADATA.version})

Comandos:
  parse "<dirección>"       Parsea, normaliza y proyecta una dirección
    --json                  Imprime el objeto ParsedSvAddress
    --dte                   Imprime solo el bloque mhDte
    --default-dept <cód>    Pista de departamento para homónimos
    --mode <current-44|legacy-262>
    --pretty                JSON con indentación

  migrate <archivo>         Enriquece CSV/JSON/NDJSON por streaming
    --col <nombre>          Columna con la dirección (default: direccion)
    --dept-col <nombre>     Columna de departamento legado
    --muni-col <nombre>     Columna de municipio legado
    --out <archivo>         Archivo enriquecido (default: stdout)
    --review-out <archivo>  Filas para revisión humana
    --min-confidence <0..1> Umbral de aceptación (default: 0.75)
    --mode <current-44|legacy-262>
    --strict                Exit 2 si hay filas bajo umbral

  validate <archivo>        Audita bloques direccion DTE existentes
    --dept-col <nombre>     (default: departamento)
    --muni-col <nombre>     (default: municipio)
    --comp-col <nombre>     (default: complemento)
    --strict                Exit 2 si hay registros inválidos

  lookup <consulta>         Busca departamento, municipio, distrito y CP
    --json                  Salida JSON

Exit codes: 0 = ok, 1 = argumentos/I/O, 2 = validación fallida (--strict)
`;

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.flags.help || args.flags.h || !args.command) {
    console.log(HELP);
    process.exit(args.command ? 0 : 1);
  }
  if (args.flags.version || args.flags.v) {
    console.log(`dir-sv CLI 0.0.0 (catálogo ${CATALOG_METADATA.version})`);
    process.exit(0);
  }

  let code = 1;
  try {
    switch (args.command) {
      case "parse":
        code = runParse(args);
        break;
      case "lookup":
        code = runLookup(args);
        break;
      case "migrate":
        code = await runMigrate(args);
        break;
      case "validate":
        code = await runValidate(args);
        break;
      default:
        console.error(`Comando desconocido: ${args.command}`);
        console.error(HELP);
        code = 1;
    }
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    code = 1;
  }
  process.exit(code);
}

void main();
