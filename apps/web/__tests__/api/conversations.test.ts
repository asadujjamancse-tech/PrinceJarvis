/**
 * =====================================================
 * FILE: conversations.test.ts
 * PURPOSE: Integration tests for conversation archive, search, export, branch,
 *          and research session history.
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET as chatGET, PUT as chatPUT } from "@/app/api/chat/route";
import { GET as exportGET } from "@/app/api/chat/export/route";
import { POST as branchPOST } from "@/app/api/chat/branch/route";
import { GET as sessionsGET } from "@/app/api/research/sessions/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── GET /api/chat — search and archive filter ─────────────────────────────────

describe("GET /api/chat — search and archive filter", () => {
  beforeEach(async () => {
    await testDb.conversation.createMany({
      data: [
        { title: "Planning for 2027", archived: false },
        { title: "My Python project", archived: false },
        { title: "Old tax notes", archived: true },
      ],
    });
  });

  it("returns only non-archived by default", async () => {
    const req = makeRequest("GET", "/api/chat");
    const res = await chatGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number; data: Array<{ archived: boolean }> }>(res);
    expect(data.total).toBe(2);
    expect(data.data.every((c) => !c.archived)).toBe(true);
  });

  it("returns archived when requested", async () => {
    const req = makeRequest("GET", "/api/chat?archived=true");
    const res = await chatGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number; data: Array<{ title: string }> }>(res);
    expect(data.total).toBe(1);
    expect(data.data[0].title).toBe("Old tax notes");
  });

  it("searches by title", async () => {
    const req = makeRequest("GET", "/api/chat?search=Python");
    const res = await chatGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number; data: Array<{ title: string }> }>(res);
    expect(data.total).toBe(1);
    expect(data.data[0].title).toBe("My Python project");
  });
});

// ── PUT /api/chat — archive ───────────────────────────────────────────────────

describe("PUT /api/chat — archive", () => {
  it("archives a conversation", async () => {
    const convo = await testDb.conversation.create({ data: { title: "Test", archived: false } });
    const req = makeRequest("PUT", "/api/chat", { id: convo.id, archived: true });
    const res = await chatPUT(req);
    expect(res.status).toBe(200);
    const updated = await parseJson<{ archived: boolean }>(res);
    expect(updated.archived).toBe(true);
  });

  it("unarchives a conversation", async () => {
    const convo = await testDb.conversation.create({ data: { title: "Test", archived: true } });
    const req = makeRequest("PUT", "/api/chat", { id: convo.id, archived: false });
    const res = await chatPUT(req);
    expect(res.status).toBe(200);
    const updated = await parseJson<{ archived: boolean }>(res);
    expect(updated.archived).toBe(false);
  });

  it("renames and archives in one call", async () => {
    const convo = await testDb.conversation.create({ data: { title: "Old" } });
    const req = makeRequest("PUT", "/api/chat", { id: convo.id, title: "New Name", archived: true });
    const res = await chatPUT(req);
    expect(res.status).toBe(200);
    const updated = await parseJson<{ title: string; archived: boolean }>(res);
    expect(updated.title).toBe("New Name");
    expect(updated.archived).toBe(true);
  });
});

// ── POST /api/chat/branch ─────────────────────────────────────────────────────

describe("POST /api/chat/branch", () => {
  it("creates a branch conversation with messages up to the fork point", async () => {
    const convo = await testDb.conversation.create({
      data: {
        title: "Original",
        messages: {
          create: [
            { role: "user", content: "Hello" },
            { role: "assistant", content: "Hi there" },
            { role: "user", content: "What time is it?" },
          ],
        },
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });

    const forkMsg = convo.messages[1]; // branch after assistant reply

    const req = makeRequest("POST", "/api/chat/branch", {
      conversationId: convo.id,
      messageId: forkMsg.id,
    });
    const res = await branchPOST(req);
    expect(res.status).toBe(201);
    const branch = await parseJson<{
      branchFromId: string;
      branchFromMsgId: string;
      messages: unknown[];
    }>(res);
    expect(branch.branchFromId).toBe(convo.id);
    expect(branch.branchFromMsgId).toBe(forkMsg.id);
    expect(branch.messages).toHaveLength(2); // only first two messages
  });

  it("returns 404 for unknown conversation", async () => {
    const req = makeRequest("POST", "/api/chat/branch", {
      conversationId: "does-not-exist",
      messageId: "also-fake",
    });
    const res = await branchPOST(req);
    expect(res.status).toBe(404);
  });
});

// ── GET /api/chat/export ──────────────────────────────────────────────────────

describe("GET /api/chat/export", () => {
  it("exports a conversation as markdown", async () => {
    const convo = await testDb.conversation.create({
      data: {
        title: "Test Export",
        messages: {
          create: [
            { role: "user", content: "What is AI?" },
            { role: "assistant", content: "AI stands for Artificial Intelligence." },
          ],
        },
      },
    });

    const req = makeRequest("GET", `/api/chat/export?id=${convo.id}&format=markdown`);
    const res = await exportGET(req);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain("# Test Export");
    expect(text).toContain("What is AI?");
    expect(text).toContain("AI stands for Artificial Intelligence.");
  });

  it("exports a conversation as JSON", async () => {
    const convo = await testDb.conversation.create({
      data: {
        title: "JSON Export",
        messages: { create: [{ role: "user", content: "Hello" }] },
      },
    });

    const req = makeRequest("GET", `/api/chat/export?id=${convo.id}&format=json`);
    const res = await exportGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ title: string; messages: unknown[] }>(res);
    expect(data.title).toBe("JSON Export");
    expect(data.messages).toHaveLength(1);
  });
});

// ── GET /api/research/sessions ────────────────────────────────────────────────

describe("GET /api/research/sessions", () => {
  beforeEach(async () => {
    await testDb.researchSession.createMany({
      data: [
        { title: "AI trends 2026", query: "AI trends", report: "Report content" },
        { title: "Climate change", query: "climate", report: "Climate report" },
      ],
    });
  });

  it("lists sessions", async () => {
    const req = makeRequest("GET", "/api/research/sessions");
    const res = await sessionsGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number }>(res);
    expect(data.total).toBe(2);
  });

  it("searches by query", async () => {
    const req = makeRequest("GET", "/api/research/sessions?search=climate");
    const res = await sessionsGET(req);
    expect(res.status).toBe(200);
    const data = await parseJson<{ total: number }>(res);
    expect(data.total).toBe(1);
  });
});
