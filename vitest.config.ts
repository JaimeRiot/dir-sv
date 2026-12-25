import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // En desarrollo y tests, `dir-sv` resuelve al código fuente aunque `dist/` no exista
      // (p. ej. en CI antes del build). Coincidencia exacta del nombre del paquete.
      "dir-sv": fileURLToPath(new URL("./packages/core/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["packages/*/tests/**/*.test.ts", "fixtures/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["packages/core/src/**/*.ts"],
      reporter: ["text", "html"],
    },
  },
});
