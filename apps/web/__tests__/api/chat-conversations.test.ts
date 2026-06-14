/**
 * =====================================================
 * FILE: chat-conversations.test.ts
 * PURPOSE: Integration tests for conversation CRUD in /api/chat
 *          (GET list + pagination, PUT rename, DELETE).
 *
 * NOTE: The POST /api/chat (streaming) is tested separately in
 *       chat-streaming.test.ts because it requires Ollama to be mocked.
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, PUT, DELETE } from "@/app/api/chat/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── Helpers ───────────────────────────────────────────────────────────────────

async function seedConversation(title = "Chat about AI") {
  return testDb.conversation.create({
    data: { title, mode: "chat" },
  });
}

// ── GET (list + pagination) ───────────────────────────────────────────────────

describe("GET /api/chat (conversation list)", () => {
  it("returns empty list when no conversations exist", async () => {
    const req = makeRequest("GET", "/api/chat");
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await parseJson<{ data: unknown[]; total: number }>(res);
    expect(body.data).toHaveLength(0);
    expect(body.total).toBe(0);
  });

  it("returns paginated conversations", async () => {
    await seedConversation("Chat 1");
    await seedConversation("Chat 2");
    await seedConversation("Chat 3");

    const req = makeRequest("GET", "/api/chat?page=1&limit=2");
    const res = await GET(req);
    const body = await parseJson<{ data: unknown[]; total: number; totalPages: number }>(res);
    expect(body.data).toHaveLength(2);
    expect(body.total).toBe(3);
    expect(body.totalPages).toBe(2);
  });

  it("returns page 2 of conversations", async () => {
    for (let i = 1; i <= 5; i++) await seedConversation(`Chat ${i}`);

    const req = makeRequest("GET", "/api/chat?page=2&limit=3");
    const res = await GET(req);
    const body = await parseJson<{ data: unknown[]; page: number }>(res);
    expect(body.data).toHaveLength(2);
    expect(body.page).toBe(2);
  });
});

// ── PUT (rename) ──────────────────────────────────────────────────────────────

describe("PUT /api/chat (rename)", () => {
  it("renames a conversation", async () => {
    const conv = await seedConversation("Old Title");
    const req = makeRequest("PUT", "/api/chat", { id: conv.id, title: "New Title" });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const body = await parseJson<{ title: string }>(res);
    expect(body.title).toBe("New Title");
  });

  it("returns 400 when id is missing", async () => {
    const req = makeRequest("PUT", "/api/chat", { title: "Title without id" });
    const res = await PUT(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when title is missing", async () => {
    const conv = await seedConversation();
    const req = makeRequest("PUT", "/api/chat", { id: conv.id });
    const res = await PUT(req);
    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent conversation", async () => {
    const req = makeRequest("PUT", "/api/chat", { id: "ghost-id", title: "Title" });
    const res = await PUT(req);
    expect(res.status).toBe(404);
  });
});

// ── DELETE ────────────────────────────────────────────────────────────────────

describe("DELETE /api/chat", () => {
  it("deletes a conversation and its messages", async () => {
    const conv = await seedConversation();
    await testDb.message.create({
      data: { conversationId: conv.id, role: "user", content: "Hello" },
    });

    const req = makeRequest("DELETE", `/api/chat?id=${conv.id}`);
    const res = await DELETE(req);
    expect(res.status).toBe(200);

    const inDb = await testDb.conversation.findUnique({ where: { id: conv.id } });
    expect(inDb).toBeNull();
    const messages = await testDb.message.findMany({ where: { conversationId: conv.id } });
    expect(messages).toHaveLength(0);
  });

  it("returns 400 when id is missing", async () => {
    const req = makeRequest("DELETE", "/api/chat");
    const res = await DELETE(req);
    expect(res.status).toBe(400);
  });

  it("returns 404 for non-existent conversation", async () => {
    const req = makeRequest("DELETE", "/api/chat?id=ghost");
    const res = await DELETE(req);
    expect(res.status).toBe(404);
  });
});
