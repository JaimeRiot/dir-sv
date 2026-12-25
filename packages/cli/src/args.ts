export interface CliArgs {
  command: string | undefined;
  positional: string[];
  flags: Record<string, string | boolean>;
}

export function parseArgs(argv: string[]): CliArgs {
  const result: CliArgs = { command: undefined, positional: [], flags: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token.startsWith("--")) {
      const eq = token.indexOf("=");
      if (eq >= 0) {
        result.flags[token.slice(2, eq)] = token.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("-")) {
          result.flags[token.slice(2)] = next;
          i += 1;
        } else {
          result.flags[token.slice(2)] = true;
        }
      }
    } else if (token.startsWith("-") && token.length === 2) {
      result.flags[token.slice(1)] = true;
    } else if (result.command === undefined && !token.startsWith("-")) {
      result.command = token;
    } else {
      result.positional.push(token);
    }
  }
  return result;
}

export function flagString(flags: Record<string, string | boolean>, name: string): string | undefined {
  const value = flags[name];
  return typeof value === "string" ? value : undefined;
}

export function flagBoolean(flags: Record<string, string | boolean>, name: string): boolean {
  return flags[name] === true || flags[name] === "true";
}
