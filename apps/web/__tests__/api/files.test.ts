/**
 * =====================================================
 * FILE: files.test.ts
 * PURPOSE: Integration tests for /api/files — directory listing,
 *          file read, create, edit, delete, mkdir, move.
 *
 * All filesystem operations use the system temp directory so no user
 * files are touched during tests.
 * =====================================================
 */

import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { GET, POST } from "@/app/api/files/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

// Use /tmp directly — fileAgent sandbox allows /tmp but not macOS's /var/folders tmpdir
const SCRATCH_DIR = `/tmp/jarvis-files-test-${process.pid}`;

beforeAll(async () => {
  await initDb();
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
});

beforeEach(resetDb);

afterEach(() => {
  // Clean contents but keep the scratch dir itself
  for (const entry of fs.readdirSync(SCRATCH_DIR)) {
    fs.rmSync(path.join(SCRATCH_DIR, entry), { recursive: true, force: true });
  }
});

afterAll(async () => {
  await testDb.$disconnect();
  cleanupDb();
  fs.rmSync(SCRATCH_DIR, { recursive: true, force: true });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function scratchPath(name: string) {
  return path.join(SCRATCH_DIR, name);
}

// ── Directory listing ─────────────────────────────────────────────────────────

describe("GET /api/files?path=<dir>", () => {
  it("lists files in a directory", async () => {
    fs.writeFileSync(scratchPath("hello.txt"), "hello");
    fs.writeFileSync(scratchPath("world.md"), "# World");

    const req = makeRequest("GET", `/api/files?path=${encodeURIComponent(SCRATCH_DIR)}`);
    const res = await GET(req);
    expect(res.status).toBe(200);

    const body = await parseJson<{ files: { name: string }[] }>(res);
    const names = body.files.map((e) => e.name);
    expect(names).toContain("hello.txt");
    expect(names).toContain("world.md");
  });
});

// ── File create ───────────────────────────────────────────────────────────────

describe("POST /api/files (action=create)", () => {
  it("creates a text file with the given content", async () => {
    const filePath = scratchPath("new-file.txt");
    const req = makeRequest("POST", "/api/files", {
      action: "create",
      path: filePath,
      content: "Hello from Jarvis",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);

    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.readFileSync(filePath, "utf-8")).toBe("Hello from Jarvis");
  });

  it("returns 403 for path traversal attempts", async () => {
    const req = makeRequest("POST", "/api/files", {
      action: "create",
      path: "/etc/passwd",
      content: "hack",
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });
});

// ── File edit ─────────────────────────────────────────────────────────────────

describe("POST /api/files (action=edit)", () => {
  it("overwrites file content", async () => {
    const filePath = scratchPath("editable.txt");
    fs.writeFileSync(filePath, "original");

    const req = makeRequest("POST", "/api/files", {
      action: "edit",
      path: filePath,
      content: "updated content",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(fs.readFileSync(filePath, "utf-8")).toBe("updated content");
  });
});

// ── File delete ───────────────────────────────────────────────────────────────

describe("POST /api/files (action=delete)", () => {
  it("deletes a file", async () => {
    const filePath = scratchPath("to-delete.txt");
    fs.writeFileSync(filePath, "temp");

    const req = makeRequest("POST", "/api/files", { action: "delete", path: filePath });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it("returns 404 for non-existent file", async () => {
    const req = makeRequest("POST", "/api/files", {
      action: "delete",
      path: scratchPath("ghost.txt"),
    });
    const res = await POST(req);
    expect(res.status).toBe(404);
  });
});

// ── mkdir ─────────────────────────────────────────────────────────────────────

describe("POST /api/files (action=mkdir)", () => {
  it("creates a directory", async () => {
    const dirPath = scratchPath("new-dir");
    const req = makeRequest("POST", "/api/files", { action: "mkdir", path: dirPath });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(fs.existsSync(dirPath)).toBe(true);
    expect(fs.statSync(dirPath).isDirectory()).toBe(true);
  });
});

// ── move ──────────────────────────────────────────────────────────────────────

describe("POST /api/files (action=move)", () => {
  it("moves a file to a new path", async () => {
    const src = scratchPath("source.txt");
    const dst = scratchPath("destination.txt");
    fs.writeFileSync(src, "content");

    const req = makeRequest("POST", "/api/files", { action: "move", path: src, newPath: dst });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(fs.existsSync(src)).toBe(false);
    expect(fs.existsSync(dst)).toBe(true);
  });
});

// ── Error cases ───────────────────────────────────────────────────────────────

describe("POST /api/files — error handling", () => {
  it("returns 400 for unknown action", async () => {
    const req = makeRequest("POST", "/api/files", {
      action: "explode",
      path: scratchPath("anything.txt"),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("returns 400 when path is missing", async () => {
    const req = makeRequest("POST", "/api/files", { action: "create", content: "stuff" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
