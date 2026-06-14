/**
 * =====================================================
 * FILE: vitest.setup.ts
 * PURPOSE: Global test setup — one shared test DB, mocked auth, mocked Prisma
 * =====================================================
 *
 * Architecture:
 * - Creates a single PrismaClient pointing at a per-process SQLite file
 * - Mocks @/lib/db so ALL route handlers use the same test client
 * - Stores the client on globalThis so test-db.ts helpers can access it
 * - Mocks next-auth so requireAuth() returns an authenticated session by default
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import * as path from "path";
import * as os from "os";

// ── Test database ─────────────────────────────────────────────────────────────

const TEST_DB_PATH = path.join(os.tmpdir(), `jarvis-test-${process.pid}.db`);
const TEST_DB_URL = `file:${TEST_DB_PATH}`;

process.env.DATABASE_URL = TEST_DB_URL;
process.env.NEXTAUTH_SECRET = "test-secret-for-vitest";
process.env.NEXTAUTH_URL = "http://localhost:3000";
process.env.OLLAMA_ENDPOINT = "http://localhost:11434";
process.env.OLLAMA_MODEL = "qwen3:8b";

// Single Prisma client shared by route handlers (via mock) and test helpers
const testPrisma = new PrismaClient({
  datasources: { db: { url: TEST_DB_URL } },
});

// Expose to test helpers via globalThis (avoids circular imports)
globalThis.__testPrisma = testPrisma;
globalThis.__testDbPath = TEST_DB_PATH;

// ── Mock @/lib/db ─────────────────────────────────────────────────────────────
// Route handlers import { prisma } from "@/lib/db". This mock makes them use
// the same test Prisma client instead of the production one.

vi.mock("@/lib/db", () => ({ prisma: testPrisma }));

// ── Mock next-auth ────────────────────────────────────────────────────────────
// Default: authenticated. Tests can override with:
//   vi.mocked(auth).mockResolvedValueOnce(null as any)

const mockSession = {
  user: { id: "test-user-id", email: "prince@test.com", name: "Prince" },
  expires: new Date(Date.now() + 86_400_000).toISOString(),
};

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(mockSession),
  handlers: {},
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
