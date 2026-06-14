/**
 * =====================================================
 * FILE: vitest.config.ts
 * PURPOSE: Vitest configuration for Prince Jarvis API integration tests
 * =====================================================
 *
 * Environment: node (not jsdom) — tests target route handlers, not UI
 * Path alias: @/ → apps/web/ (matches tsconfig paths)
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["app/api/**/*.ts", "lib/**/*.ts"],
      exclude: ["lib/db.ts", "lib/auth.ts"],
    },
    testTimeout: 15_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
