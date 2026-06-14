/**
 * =====================================================
 * FILE: settings.test.ts
 * PURPOSE: Integration tests for GET/POST /api/settings
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, POST } from "@/app/api/settings/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

describe("POST /api/settings", () => {
  it("upserts a setting key-value pair", async () => {
    const req = makeRequest("POST", "/api/settings", { OLLAMA_MODEL: "llama3.1:8b" });
    const res = await POST(req);
    expect(res.status).toBe(200);

    const inDb = await testDb.settings.findUnique({ where: { key: "OLLAMA_MODEL" } });
    expect(inDb?.value).toBe("llama3.1:8b");
  });

  it("overwrites an existing setting", async () => {
    await testDb.settings.create({ data: { key: "OLLAMA_MODEL", value: "old-model" } });

    const req = makeRequest("POST", "/api/settings", { OLLAMA_MODEL: "qwen3:8b" });
    await POST(req);

    const inDb = await testDb.settings.findUnique({ where: { key: "OLLAMA_MODEL" } });
    expect(inDb?.value).toBe("qwen3:8b");
  });

  it("skips masked values (does not overwrite secret with bullets)", async () => {
    await testDb.settings.create({ data: { key: "BRAVE_SEARCH_API_KEY", value: "real-key-12345" } });

    const req = makeRequest("POST", "/api/settings", {
      BRAVE_SEARCH_API_KEY: "real-key•••••",
    });
    await POST(req);

    const inDb = await testDb.settings.findUnique({ where: { key: "BRAVE_SEARCH_API_KEY" } });
    expect(inDb?.value).toBe("real-key-12345");
  });
});

describe("GET /api/settings", () => {
  it("returns all settings", async () => {
    await testDb.settings.createMany({
      data: [
        { key: "OLLAMA_MODEL", value: "qwen3:8b" },
        { key: "OLLAMA_ENDPOINT", value: "http://localhost:11434" },
      ],
    });

    const res = await GET();
    expect(res.status).toBe(200);
    const body = await parseJson<Record<string, string>>(res);
    expect(body.OLLAMA_MODEL).toBe("qwen3:8b");
    expect(body.OLLAMA_ENDPOINT).toBe("http://localhost:11434");
  });

  it("masks secret key values", async () => {
    await testDb.settings.create({
      data: { key: "BRAVE_SEARCH_API_KEY", value: "secret-api-key-12345" },
    });

    const res = await GET();
    const body = await parseJson<Record<string, string>>(res);
    expect(body.BRAVE_SEARCH_API_KEY).toContain("•");
    expect(body.BRAVE_SEARCH_API_KEY).not.toBe("secret-api-key-12345");
  });

  it("returns empty object when no settings exist", async () => {
    const res = await GET();
    const body = await parseJson<Record<string, string>>(res);
    expect(Object.keys(body)).toHaveLength(0);
  });
});
