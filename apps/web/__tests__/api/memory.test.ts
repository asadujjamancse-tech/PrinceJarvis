/**
 * =====================================================
 * FILE: memory.test.ts
 * PURPOSE: Integration tests for /api/memory CRUD + pagination
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, POST, PUT, DELETE } from "@/app/api/memory/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── Helpers ───────────────────────────────────────────────────────────────────

interface MemoryRecord {
  id: string;
  title: string;
  content: string;
  type: string;
  importance: number;
}

async function createMemory(overrides: Record<string, unknown> = {}): Promise<MemoryRecord> {
  const req = makeRequest("POST", "/api/memory", {
    title: "Test Memory",
    content: "Some fact about Prince",
    type: "fact",
    ...overrides,
  });
  const res = await POST(req);
  return parseJson<MemoryRecord>(res);
}

// ── POST ──────────────────────────────────────────────────────────────────────

describe("POST /api/memory", () => {
  it("creates a memory with valid fields", async () => {
    const req = makeRequest("POST", "/api/memory", {
      title: "Favourite food",
      content: "Prince loves chicken biryani",
      type: "preference",
      importance: 8,
      tags: ["food", "personal"],
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await parseJson<MemoryRecord>(res);
    expect(body.id).toBeDefined();
    expect(body.title).toBe("Favourite food");
    expect(body.type).toBe("preference");
    expect(body.importance).toBe(8);
  });

  it("defaults unknown type to 'fact'", async () => {
    const req = makeRequest("POST", "/api/memory", {
      title: "Something",
      content: "Content",
      type: "invalid-type",
    });
    const res = await POST(req);
    const body = await parseJson<MemoryRecord>(res);
    expect(body.type).toBe("fact");
  });

  it("returns 400 when title is missing", async () => {
    const req = makeRequest("POST", "/api/memory", { content: "No title" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when content is missing", async () => {
    const req = makeRequest("POST", "/api/memory", { title: "No content" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

// ── GET (list + pagination) ───────────────────────────────────────────────────

describe("GET /api/memory", () => {
  it("returns paginated memories", async () => {
    await createMemory({ title: "Memory 1" });
    await createMemory({ title: "Memory 2" });
    await createMemory({ title: "Memory 3" });

    const req = makeRequest("GET", "/api/memory?page=1&limit=2");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await parseJson<{ data: unknown[]; total: number; totalPages: number }>(res);
    expect(body.data).toHaveLength(2);
    expect(body.total).toBe(3);
    expect(body.totalPages).toBe(2);
  });

  it("returns second page correctly", async () => {
    await createMemory({ title: "Memory 1" });
    await createMemory({ title: "Memory 2" });
    await createMemory({ title: "Memory 3" });

    const req = makeRequest("GET", "/api/memory?page=2&limit=2");
    const res = await GET(req);
    const body = await parseJson<{ data: MemoryRecord[] }>(res);
    expect(body.data).toHaveLength(1);
  });

  it("returns empty data when no memories exist", async () => {
    const req = makeRequest("GET", "/api/memory");
    const res = await GET(req);
    const body = await parseJson<{ data: unknown[]; total: number }>(res);
    expect(body.data).toHaveLength(0);
    expect(body.total).toBe(0);
  });
});

// ── PUT ───────────────────────────────────────────────────────────────────────

describe("PUT /api/memory", () => {
  it("updates a memory title and importance", async () => {
    const mem = await createMemory();
    const req = makeRequest("PUT", "/api/memory", {
      id: mem.id,
      title: "Updated Title",
      importance: 9,
    });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const body = await parseJson<MemoryRecord>(res);
    expect(body.title).toBe("Updated Title");
    expect(body.importance).toBe(9);
  });

  it("returns 400 when id is missing", async () => {
    const req = makeRequest("PUT", "/api/memory", { title: "No id" });
    const res = await PUT(req);
    expect(res.status).toBe(400);
  });
});

// ── DELETE ────────────────────────────────────────────────────────────────────

describe("DELETE /api/memory", () => {
  it("deletes a memory", async () => {
    const mem = await createMemory();
    const req = makeRequest("DELETE", `/api/memory?id=${mem.id}`);
    const res = await DELETE(req);
    expect(res.status).toBe(200);

    const inDb = await testDb.memory.findUnique({ where: { id: mem.id } });
    expect(inDb).toBeNull();
  });

  it("returns 400 when id is missing", async () => {
    const req = makeRequest("DELETE", "/api/memory");
    const res = await DELETE(req);
    expect(res.status).toBe(400);
  });
});
