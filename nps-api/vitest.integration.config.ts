import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/integration/**/*.integration.test.ts"],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // um container Postgres por arquivo; arquivos em sequência poupam memória
    fileParallelism: false,
  },
});
