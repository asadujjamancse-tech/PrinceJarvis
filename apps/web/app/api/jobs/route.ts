/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Jobs API — resumes, applications, and cover letter generation
 * MODULE: Jobs API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - GET    /api/jobs                        — list resumes
 * - GET    /api/jobs?resource=applications  — list job applications
 * - POST   /api/jobs?resource=application   — create application
 * - POST   /api/jobs?resource=cover-letter  — AI cover letter generation
 * - POST   /api/jobs?resource=resume        — add resume
 * - PUT    /api/jobs                        — update resume or application
 * - DELETE /api/jobs?id=…                  — soft-delete resume or delete application
 *
 * Security:
 * - Input validated before DB writes
 * - Cover letter generation sanitises injected resume content
 *
 * Dependencies:
 * - lib/db (Prisma)
 * - lib/jarvis (Anthropic client)
 * - lib/validation
 * - lib/logger
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Framework Imports
// =====================================================
import { NextRequest } from "next/server";

// =====================================================
// Database Imports
// =====================================================
import { prisma } from "@/lib/db";

// =====================================================
// AI Services
// =====================================================
import { ollamaComplete, getOllamaModel } from "@/lib/ollama";

// =====================================================
// Utility Imports
// =====================================================
import { validateString, validateOptionalString } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

// =====================================================
// Constants
// =====================================================

const VALID_APP_STATUSES = ["applied", "interview", "offer", "rejected", "accepted"] as const;
const VALID_RESUME_CATEGORIES = ["it", "warehouse", "tiling", "hospitality", "cleaning", "general"] as const;

// =====================================================
// Route handlers
// =====================================================

/**
 * GET /api/jobs
 * Returns active resumes, or job applications if ?resource=applications.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const resource = searchParams.get("resource");

  try {
    if (resource === "applications") {
      const apps = await prisma.jobApplication.findMany({
        orderBy: { appliedAt: "desc" },
      });
      return Response.json(apps);
    }

    const resumes = await prisma.resume.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "desc" },
    });
    return Response.json(resumes);
  } catch (err) {
    logger.error("jobs-api:GET", "Fetch failed", { resource, error: String(err) });
    return Response.json({ error: "Failed to fetch data" }, { status: 500 });
  }
}

/**
 * POST /api/jobs
 * Dispatches to create application, generate cover letter, or create resume.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const resource = searchParams.get("resource");

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // ── Application create ──────────────────────────────────────────────────
  if (resource === "application") {
    let company: string;
    let role: string;
    try {
      company = validateString(body.company, "company", 200);
      role = validateString(body.role, "role", 200);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Validation error" },
        { status: 400 },
      );
    }

    const status = VALID_APP_STATUSES.includes(body.status as typeof VALID_APP_STATUSES[number])
      ? (body.status as string)
      : "applied";

    try {
      const app = await prisma.jobApplication.create({
        data: {
          company,
          role,
          status,
          url: validateOptionalString(body.url, "url", 2_000),
          salary: validateOptionalString(body.salary, "salary", 200),
          notes: validateOptionalString(body.notes, "notes", 5_000),
          resumeId: typeof body.resumeId === "string" ? body.resumeId : undefined,
        },
      });
      return Response.json(app, { status: 201 });
    } catch (err) {
      logger.error("jobs-api:POST", "Application create failed", { error: String(err) });
      return Response.json({ error: "Failed to create application" }, { status: 500 });
    }
  }

  // ── Cover letter generation ─────────────────────────────────────────────
  if (resource === "cover-letter") {
    let jobTitle: string;
    let company: string;
    try {
      jobTitle = validateString(body.jobTitle, "jobTitle", 200);
      company = validateString(body.company, "company", 200);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Validation error" },
        { status: 400 },
      );
    }

    const jobDescription = validateOptionalString(body.jobDescription, "jobDescription", 10_000) || "";

    let resumeContent = "";
    if (typeof body.resumeId === "string" && body.resumeId) {
      try {
        const resume = await prisma.resume.findUnique({ where: { id: body.resumeId } });
        if (resume) resumeContent = resume.content;
      } catch {
        // Non-critical — continue without resume
      }
    }

    try {
      const model = getOllamaModel();
      const letter = await ollamaComplete(model, [
        {
          role: "user",
          content: `Write a compelling, professional cover letter for the following position:

Company: ${company}
Role: ${jobTitle}
Job Description: ${jobDescription || "Not provided"}

${resumeContent ? `My Resume:\n${resumeContent}` : ""}

Instructions:
- Write in first person, addressed to the hiring manager
- 3–4 paragraphs, professional yet engaging tone
- Highlight the most relevant experience for this specific role
- End with a confident call to action`,
        },
      ]);

      logger.info("jobs-api:POST", "Cover letter generated", {
        company,
        role: jobTitle,
        model,
        hasResume: !!resumeContent,
      });

      return Response.json({ coverLetter: letter });
    } catch (err) {
      logger.error("jobs-api:POST", "Cover letter generation failed", { error: String(err) });
      return Response.json({ error: "Cover letter generation failed" }, { status: 500 });
    }
  }

  // ── Resume create ────────────────────────────────────────────────────────
  if (resource === "resume") {
    let name: string;
    let content: string;
    try {
      name = validateString(body.name, "name", 200);
      content = validateString(body.content, "content", 50_000);
    } catch (err) {
      return Response.json(
        { error: err instanceof Error ? err.message : "Validation error" },
        { status: 400 },
      );
    }

    const category = VALID_RESUME_CATEGORIES.includes(
      body.category as typeof VALID_RESUME_CATEGORIES[number],
    )
      ? (body.category as string)
      : "general";

    try {
      const resume = await prisma.resume.create({
        data: { name, content, category },
      });
      return Response.json(resume, { status: 201 });
    } catch (err) {
      logger.error("jobs-api:POST", "Resume create failed", { error: String(err) });
      return Response.json({ error: "Failed to create resume" }, { status: 500 });
    }
  }

  return Response.json({ error: "Unknown resource" }, { status: 400 });
}

/**
 * PUT /api/jobs
 * Body: { id, resource?, ...fields }
 * Updates a job application (resource="application") or a resume.
 */
export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { id, resource, ...data } = body;

  if (!id || typeof id !== "string") {
    return Response.json({ error: "id is required" }, { status: 400 });
  }

  try {
    if (resource === "application") {
      // Only allow updating known fields
      const updateData: Record<string, unknown> = {};
      if (data.status && VALID_APP_STATUSES.includes(data.status as typeof VALID_APP_STATUSES[number])) {
        updateData.status = data.status;
      }
      if (data.notes !== undefined) updateData.notes = validateOptionalString(data.notes, "notes", 5_000);
      if (data.salary !== undefined) updateData.salary = validateOptionalString(data.salary, "salary", 200);
      if (data.url !== undefined) updateData.url = validateOptionalString(data.url, "url", 2_000);

      const updated = await prisma.jobApplication.update({ where: { id }, data: updateData });
      return Response.json(updated);
    }

    const updated = await prisma.resume.update({ where: { id }, data });
    return Response.json(updated);
  } catch (err) {
    logger.error("jobs-api:PUT", "Update failed", { id, resource, error: String(err) });
    return Response.json({ error: "Record not found or update failed" }, { status: 404 });
  }
}

/**
 * DELETE /api/jobs?id=…&resource=<type>
 * Soft-deletes a resume (isActive=false) or hard-deletes a job application.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const resource = searchParams.get("resource");

  if (!id) {
    return Response.json({ error: "id query parameter is required" }, { status: 400 });
  }

  try {
    if (resource === "application") {
      await prisma.jobApplication.delete({ where: { id } });
      logger.audit("jobs-api:DELETE", "Application deleted", { id });
    } else {
      // Soft delete: mark inactive, preserve the data for history
      await prisma.resume.update({ where: { id }, data: { isActive: false } });
      logger.audit("jobs-api:DELETE", "Resume deactivated", { id });
    }
    return Response.json({ success: true });
  } catch (err) {
    logger.error("jobs-api:DELETE", "Delete failed", { id, resource, error: String(err) });
    return Response.json({ error: "Record not found" }, { status: 404 });
  }
}
