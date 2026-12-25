import { createWriteStream, type WriteStream } from "node:fs";
import type { Row } from "./reader";

export function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export interface RowWriter {
  writeHeader(columns: string[]): Promise<void>;
  writeRow(row: Row, columns?: string[]): Promise<void>;
  close(): Promise<void>;
}

async function writeChunk(stream: NodeJS.WritableStream, chunk: string): Promise<void> {
  if (!stream.write(chunk)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = (): void => {
        stream.off("error", onError);
        resolve();
      };
      const onError = (err: Error): void => {
        stream.off("drain", onDrain);
        reject(err);
      };
      stream.once("drain", onDrain);
      stream.once("error", onError);
    });
  }
}

export function createRowWriter(destination?: string, format?: "csv" | "ndjson"): RowWriter {
  const kind = format ?? (destination?.toLowerCase().endsWith(".ndjson") ? "ndjson" : "csv");
  const stream: NodeJS.WritableStream = destination
    ? createWriteStream(destination, { encoding: "utf8" })
    : process.stdout;
  let headerWritten = false;
  let headerColumns: string[] = [];

  return {
    async writeHeader(columns: string[]): Promise<void> {
      headerColumns = columns;
      if (headerWritten) return;
      headerWritten = true;
      if (kind === "csv") {
        await writeChunk(stream, columns.map(csvCell).join(",") + "\n");
      }
    },
    async writeRow(row: Row, columns?: string[]): Promise<void> {
      const cols = columns ?? headerColumns;
      if (kind === "ndjson") {
        const obj: Record<string, string> = {};
        for (const col of cols) obj[col] = row[col] ?? "";
        await writeChunk(stream, JSON.stringify(obj) + "\n");
        return;
      }
      if (!headerWritten) {
        await this.writeHeader(cols.length > 0 ? cols : Object.keys(row));
      }
      await writeChunk(stream, cols.map((col) => csvCell(row[col] ?? "")).join(",") + "\n");
    },
    async close(): Promise<void> {
      if (stream === process.stdout) return;
      await new Promise<void>((resolve, reject) => {
        (stream as WriteStream).end((err?: Error | null) => (err ? reject(err) : resolve()));
      });
    },
  };
}
