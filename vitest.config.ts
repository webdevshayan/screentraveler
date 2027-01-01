import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // Integration tests hit real Turso (many sequential round-trips per test).
  test: { include: ["tests/**/*.test.ts"], environment: "node", testTimeout: 60_000 },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
