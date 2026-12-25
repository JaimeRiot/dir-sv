import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { parse } from "csv-parse";

export type Row = Record<string, string>;

function toRow(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  let needsCopy = false;
  for (const item of Object.values(record)) {
    if (typeof item !== "string") {
      needsCopy = true;
      break;
    }
  }
  if (!needsCopy) return record as Row;
  const out: Row = {};
  for (const [key, item] of Object.entries(record)) {
    out[key] = item === null || item === undefined ? "" : typeof item === "string" ? item : String(item);
  }
  return out;
}

/** Extrae objetos `{...}` de un JSON (único objeto o arreglo) en streaming, con memoria constante por fila. */
async function* streamJsonObjects(filePath: string): AsyncGenerator<Row> {
  let current = "";
  let inString = false;
  let escaped = false;
  let depth = 0;
  let started = false;

  for await (const chunk of createReadStream(filePath, { encoding: "utf8" })) {
    for (const ch of chunk) {
      if (!started) {
        if (ch === "{") {
          started = true;
          depth = 1;
          current = "{";
        }
        continue;
      }
      current += ch;
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          yield toRow(JSON.parse(current));
          current = "";
          started = false;
        }
      }
    }
  }
}

async function* readNdjson(filePath: string): AsyncGenerator<Row> {
  const rl = createInterface({ input: createReadStream(filePath, { encoding: "utf8" }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    yield toRow(JSON.parse(line));
  }
}

async function* readCsv(filePath: string): AsyncGenerator<Row> {
  const parser = createReadStream(filePath, { encoding: "utf8", highWaterMark: 16 * 1024 }).pipe(
    parse({
      columns: true,
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: false,
    }),
  );
  for await (const record of parser) {
    yield toRow(record);
  }
}

export async function* readRows(filePath: string): AsyncGenerator<Row> {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".ndjson") || lower.endsWith(".jsonl")) {
    yield* readNdjson(filePath);
  } else if (lower.endsWith(".json")) {
    yield* streamJsonObjects(filePath);
  } else {
    yield* readCsv(filePath);
  }
}
