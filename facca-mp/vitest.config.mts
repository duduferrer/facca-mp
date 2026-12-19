import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/globalSetup.ts"],
    setupFiles: ["./tests/setup.ts"],
    // Os testes usam o mesmo banco de teste, então rodam um arquivo por vez
    fileParallelism: false,
    include: ["tests/**/*.test.ts"],
  },
});
