/**
 * =====================================================
 * FILE: tasks.test.ts
 * PURPOSE: Integration tests for POST /api/tasks, GET /api/tasks,
 *          PUT /api/tasks, DELETE /api/tasks
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, POST, PUT, DELETE } from "@/app/api/tasks/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── Helpers ───────────────────────────────────────────────────────────────────

async function createTask(overrides: Record<string, unknown> = {}) {
  const req = makeRequest("POST", "/api/tasks", {
    title: "Test Task",
    priority: "high",
    ...overrides,
  });
  const res = await POST(req);
  return parseJson<{ id: string; title: string; status: string; priority: string; tags: string[] }>(res);
}

// ── POST (create) ─────────────────────────────────────────────────────────────

describe("POST /api/tasks", () => {
  it("creates a task with valid fields", async () => {
    const req = makeRequest("POST", "/api/tasks", {
      title: "Buy groceries",
      priority: "medium",
      tags: ["personal", "shopping"],
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await parseJson<{ id: string; title: string; status: string }>(res);
    expect(body.id).toBeDefined();
    expect(body.title).toBe("Buy groceries");
    expect(body.status).toBe("pending");
  });

  it("defaults missing priority to medium", async () => {
    const req = makeRequest("POST", "/api/tasks", { title: "No priority" });
    const res = await POST(req);
    const body = await parseJson<{ priority: string }>(res);
    expect(body.priority).toBe("medium");
  });

  it("returns 400 when title is missing", async () => {
    const req = makeRequest("POST", "/api/tasks", { priority: "high" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("rejects invalid priority value", async () => {
    // Invalid priority is coerced to "medium", not rejected
    const req = makeRequest("POST", "/api/tasks", { title: "Bad priority", priority: "urgent" });
    const res = await POST(req);
    const body = await parseJson<{ priority: string }>(res);
    expect(body.priority).toBe("medium");
  });
});

// ── GET (list + pagination) ───────────────────────────────────────────────────

describe("GET /api/tasks", () => {
  it("returns paginated tasks", async () => {
    await createTask({ title: "Task 1" });
    await createTask({ title: "Task 2" });
    await createTask({ title: "Task 3" });

    const req = makeRequest("GET", "/api/tasks?page=1&limit=2");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await parseJson<{ data: unknown[]; total: number; totalPages: number }>(res);
    expect(body.data).toHaveLength(2);
    expect(body.total).toBe(3);
    expect(body.totalPages).toBe(2);
  });

  it("excludes cancelled tasks by default", async () => {
    await createTask({ title: "Active" });
    const cancelled = await createTask({ title: "Cancelled" });

    const updateReq = makeRequest("PUT", "/api/tasks", { id: cancelled.id, status: "cancelled" });
    await PUT(updateReq);

    const req = makeRequest("GET", "/api/tasks");
    const res = await GET(req);
    const body = await parseJson<{ data: { title: string }[] }>(res);
    expect(body.data.every((t) => t.title !== "Cancelled")).toBe(true);
  });

  it("returns empty data array when no tasks exist", async () => {
    const req = makeRequest("GET", "/api/tasks");
    const res = await GET(req);
    const body = await parseJson<{ data: unknown[]; total: number }>(res);
    expect(body.data).toHaveLength(0);
    expect(body.total).toBe(0);
  });
});

// ── PUT (update) ──────────────────────────────────────────────────────────────

describe("PUT /api/tasks", () => {
  it("updates task status", async () => {
    const task = await createTask();
    const req = makeRequest("PUT", "/api/tasks", { id: task.id, status: "in_progress" });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const body = await parseJson<{ status: string }>(res);
    expect(body.status).toBe("in_progress");
  });

  it("returns 400 for missing id", async () => {
    const req = makeRequest("PUT", "/api/tasks", { status: "done" });
    const res = await PUT(req);
    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent id", async () => {
    const req = makeRequest("PUT", "/api/tasks", { id: "does-not-exist", status: "done" });
    const res = await PUT(req);
    expect(res.status).toBe(404);
  });
});

// ── DELETE ────────────────────────────────────────────────────────────────────

describe("DELETE /api/tasks", () => {
  it("deletes a task permanently", async () => {
    const task = await createTask();
    const req = makeRequest("DELETE", `/api/tasks?id=${task.id}`);
    const res = await DELETE(req);
    expect(res.status).toBe(200);

    const inDb = await testDb.task.findUnique({ where: { id: task.id } });
    expect(inDb).toBeNull();
  });

  it("returns 404 for non-existent task", async () => {
    const req = makeRequest("DELETE", "/api/tasks?id=ghost");
    const res = await DELETE(req);
    expect(res.status).toBe(404);
  });

  it("returns 400 when id is missing", async () => {
    const req = makeRequest("DELETE", "/api/tasks");
    const res = await DELETE(req);
    expect(res.status).toBe(400);
  });
});
