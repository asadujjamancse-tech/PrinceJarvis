/**
 * =====================================================
 * FILE: auth-guard.test.ts
 * PURPOSE: Verify that all API routes return 401 when called without
 *          an authenticated session.
 *
 * This is the regression test for Priority 1 — every route must reject
 * unauthenticated callers rather than returning data or streaming.
 * =====================================================
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { auth } from "@/lib/auth";
import { makeRequest } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// Override the default authenticated mock for this entire test file
function mockUnauthenticated() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vi.mocked(auth).mockResolvedValueOnce(null as any);
}

// ── Route handlers under test ─────────────────────────────────────────────────

import { GET as chatGET, POST as chatPOST, DELETE as chatDELETE } from "@/app/api/chat/route";
import { GET as memGET, POST as memPOST } from "@/app/api/memory/route";
import { GET as tasksGET, POST as tasksPOST } from "@/app/api/tasks/route";
import { GET as settingsGET, POST as settingsPOST } from "@/app/api/settings/route";
import { GET as filesGET, POST as filesPOST } from "@/app/api/files/route";
import { POST as studyPOST } from "@/app/api/study/route";
import { POST as researchPOST } from "@/app/api/research/route";
import { GET as jobsGET } from "@/app/api/jobs/route";

describe("Auth guard — 401 for unauthenticated requests", () => {
  it("GET /api/chat returns 401", async () => {
    mockUnauthenticated();
    const res = await chatGET(makeRequest("GET", "/api/chat"));
    expect(res.status).toBe(401);
  });

  it("POST /api/chat returns 401", async () => {
    mockUnauthenticated();
    const res = await chatPOST(makeRequest("POST", "/api/chat", { message: "hi" }));
    expect(res.status).toBe(401);
  });

  it("DELETE /api/chat returns 401", async () => {
    mockUnauthenticated();
    const res = await chatDELETE(makeRequest("DELETE", "/api/chat?id=test"));
    expect(res.status).toBe(401);
  });

  it("GET /api/memory returns 401", async () => {
    mockUnauthenticated();
    const res = await memGET(makeRequest("GET", "/api/memory"));
    expect(res.status).toBe(401);
  });

  it("POST /api/memory returns 401", async () => {
    mockUnauthenticated();
    const res = await memPOST(makeRequest("POST", "/api/memory", { title: "t", content: "c" }));
    expect(res.status).toBe(401);
  });

  it("GET /api/tasks returns 401", async () => {
    mockUnauthenticated();
    const res = await tasksGET(makeRequest("GET", "/api/tasks"));
    expect(res.status).toBe(401);
  });

  it("POST /api/tasks returns 401", async () => {
    mockUnauthenticated();
    const res = await tasksPOST(makeRequest("POST", "/api/tasks", { title: "task" }));
    expect(res.status).toBe(401);
  });

  it("GET /api/settings returns 401", async () => {
    mockUnauthenticated();
    const res = await settingsGET();
    expect(res.status).toBe(401);
  });

  it("POST /api/settings returns 401", async () => {
    mockUnauthenticated();
    const res = await settingsPOST(makeRequest("POST", "/api/settings", {}));
    expect(res.status).toBe(401);
  });

  it("GET /api/files returns 401", async () => {
    mockUnauthenticated();
    const res = await filesGET(makeRequest("GET", "/api/files"));
    expect(res.status).toBe(401);
  });

  it("POST /api/files returns 401", async () => {
    mockUnauthenticated();
    const res = await filesPOST(makeRequest("POST", "/api/files", { action: "create", path: "/tmp/x", content: "" }));
    expect(res.status).toBe(401);
  });

  it("POST /api/study returns 401", async () => {
    mockUnauthenticated();
    const res = await studyPOST(makeRequest("POST", "/api/study", { mode: "summarize", input: "test" }));
    expect(res.status).toBe(401);
  });

  it("POST /api/research returns 401", async () => {
    mockUnauthenticated();
    const res = await researchPOST(makeRequest("POST", "/api/research", { query: "test" }));
    expect(res.status).toBe(401);
  });

  it("GET /api/jobs returns 401", async () => {
    mockUnauthenticated();
    const res = await jobsGET(makeRequest("GET", "/api/jobs"));
    expect(res.status).toBe(401);
  });
});
