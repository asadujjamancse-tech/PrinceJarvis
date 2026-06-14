/**
 * =====================================================
 * FILE: test-db.ts
 * PURPOSE: Test DB helpers that operate on the shared test PrismaClient.
 * =====================================================
 *
 * The Prisma client is created in vitest.setup.ts and stored on globalThis
 * so that both route handlers (via the @/lib/db mock) and test assertions
 * use exactly the same client / database file.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import * as path from "path";
import * as fs from "fs";

declare global {
  // Set in vitest.setup.ts before any test module loads
  var __testPrisma: PrismaClient;
  var __testDbPath: string;
}

/** The shared Prisma client. Route handlers get the same instance via mock. */
export const testDb: PrismaClient = globalThis.__testPrisma;

/**
 * Push the Prisma schema to the test DB.
 * Call in beforeAll — idempotent, safe to call multiple times.
 */
export async function initDb(): Promise<void> {
  const schemaPath = path.resolve(__dirname, "../../prisma/schema.prisma");
  execSync(
    `npx prisma db push --schema="${schemaPath}" --skip-generate --force-reset`,
    {
      env: { ...process.env },
      stdio: "pipe",
    },
  );
}

/**
 * Delete all rows from mutable tables without dropping the schema.
 * Call in beforeEach to start each test with a clean slate.
 */
export async function resetDb(): Promise<void> {
  await testDb.message.deleteMany();
  await testDb.conversation.deleteMany();
  await testDb.memory.deleteMany();
  await testDb.task.deleteMany();
  await testDb.fileRecord.deleteMany();
  await testDb.resume.deleteMany();
  await testDb.jobApplication.deleteMany();
  await testDb.researchSession.deleteMany();
  await testDb.studyCard.deleteMany();
  await testDb.settings.deleteMany();
}

/**
 * Remove the test DB file. Call in afterAll.
 */
export function cleanupDb(): void {
  const dbPath = globalThis.__testDbPath;
  if (!dbPath) return;
  try { fs.unlinkSync(dbPath); } catch { /* already gone */ }
  try { fs.unlinkSync(`${dbPath}-wal`); } catch { /* ok */ }
  try { fs.unlinkSync(`${dbPath}-shm`); } catch { /* ok */ }
}
