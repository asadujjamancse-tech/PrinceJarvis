/**
 * =====================================================
 * FILE: jobs.test.ts
 * PURPOSE: Integration tests for /api/jobs — resumes, applications,
 *          and cover letter AI generation (Ollama mocked).
 * =====================================================
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from "vitest";
import { GET, POST, PUT, DELETE } from "@/app/api/jobs/route";
import { makeRequest, parseJson } from "@/__tests__/helpers/make-request";
import { testDb, initDb, resetDb, cleanupDb } from "@/__tests__/helpers/test-db";

// ── Mock Ollama for cover letter generation ───────────────────────────────────

vi.mock("@/lib/ollama", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ollama")>("@/lib/ollama");
  return {
    ...actual,
    ollamaComplete: vi.fn().mockResolvedValue(
      "Dear Hiring Manager,\n\nI am excited to apply for the Software Engineer role at Acme Corp...\n\nSincerely,\nPrince"
    ),
    getOllamaModel: vi.fn().mockReturnValue("qwen3:8b"),
  };
});

beforeAll(initDb);
beforeEach(resetDb);
afterAll(async () => { await testDb.$disconnect(); cleanupDb(); });

// ── Helpers ───────────────────────────────────────────────────────────────────

interface Resume {
  id: string;
  name: string;
  category: string;
  content: string;
  isActive: boolean;
}

async function createResume(overrides: Record<string, unknown> = {}): Promise<Resume> {
  const req = makeRequest("POST", "/api/jobs?resource=resume", {
    name: "IT Resume 2024",
    content: "Full-stack developer with 5 years experience...",
    category: "it",
    ...overrides,
  });
  const res = await POST(req);
  return parseJson<Resume>(res);
}

// ── Resume CRUD ───────────────────────────────────────────────────────────────

describe("POST /api/jobs?resource=resume", () => {
  it("creates a resume", async () => {
    const resume = await createResume();
    expect(resume.id).toBeDefined();
    expect(resume.name).toBe("IT Resume 2024");
    expect(resume.category).toBe("it");
    expect(resume.isActive).toBe(true);
  });

  it("defaults unknown category to 'general'", async () => {
    const resume = await createResume({ category: "unknown-industry" });
    expect(resume.category).toBe("general");
  });

  it("returns 400 when name is missing", async () => {
    const req = makeRequest("POST", "/api/jobs?resource=resume", { content: "No name" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/jobs (resumes)", () => {
  it("returns active resumes only", async () => {
    await createResume({ name: "Active Resume" });
    const resumeToDeactivate = await createResume({ name: "Inactive Resume" });

    // Soft-delete by setting isActive = false via DB directly
    await testDb.resume.update({
      where: { id: resumeToDeactivate.id },
      data: { isActive: false },
    });

    const req = makeRequest("GET", "/api/jobs");
    const res = await GET(req);
    const resumes = await parseJson<Resume[]>(res);
    expect(resumes).toHaveLength(1);
    expect(resumes[0].name).toBe("Active Resume");
  });
});

// ── Application CRUD ──────────────────────────────────────────────────────────

describe("POST /api/jobs?resource=application", () => {
  it("creates a job application", async () => {
    const req = makeRequest("POST", "/api/jobs?resource=application", {
      company: "Acme Corp",
      role: "Software Engineer",
      url: "https://acme.com/jobs/123",
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await parseJson<{ id: string; company: string; status: string }>(res);
    expect(body.company).toBe("Acme Corp");
    expect(body.status).toBe("applied");
  });

  it("returns 400 when company is missing", async () => {
    const req = makeRequest("POST", "/api/jobs?resource=application", { role: "Engineer" });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

describe("GET /api/jobs?resource=applications", () => {
  it("returns job applications", async () => {
    await testDb.jobApplication.createMany({
      data: [
        { company: "Acme Corp", role: "SWE", status: "applied" },
        { company: "Globex", role: "DevOps", status: "interview" },
      ],
    });

    const req = makeRequest("GET", "/api/jobs?resource=applications");
    const res = await GET(req);
    const apps = await parseJson<{ company: string }[]>(res);
    expect(apps).toHaveLength(2);
  });
});

// ── Cover letter generation ───────────────────────────────────────────────────

describe("POST /api/jobs?resource=cover-letter", () => {
  it("generates a cover letter using the AI model", async () => {
    const resume = await createResume();

    const req = makeRequest("POST", "/api/jobs?resource=cover-letter", {
      resumeId: resume.id,
      company: "Acme Corp",
      jobTitle: "Software Engineer",
      notes: "Focus on React and TypeScript experience",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);

    const body = await parseJson<{ coverLetter: string }>(res);
    expect(body.coverLetter).toContain("Acme Corp");
  });

  it("returns 400 when resumeId is missing", async () => {
    const req = makeRequest("POST", "/api/jobs?resource=cover-letter", {
      company: "Acme Corp",
      role: "Engineer",
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});

// ── PUT (update application status) ──────────────────────────────────────────

describe("PUT /api/jobs (update application status)", () => {
  it("updates application status to interview", async () => {
    const app = await testDb.jobApplication.create({
      data: { company: "Acme Corp", role: "SWE", status: "applied" },
    });

    const req = makeRequest("PUT", "/api/jobs", {
      id: app.id,
      resource: "application",
      status: "interview",
    });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    const body = await parseJson<{ status: string }>(res);
    expect(body.status).toBe("interview");
  });
});

// ── DELETE ────────────────────────────────────────────────────────────────────

describe("DELETE /api/jobs (soft-delete resume)", () => {
  it("soft-deletes a resume (isActive → false)", async () => {
    const resume = await createResume();

    const req = makeRequest("DELETE", `/api/jobs?id=${resume.id}`);
    const res = await DELETE(req);
    expect(res.status).toBe(200);

    const inDb = await testDb.resume.findUnique({ where: { id: resume.id } });
    expect(inDb?.isActive).toBe(false);
  });
});
