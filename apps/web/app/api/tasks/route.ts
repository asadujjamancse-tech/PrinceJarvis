/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Tasks CRUD API — personal task management for Jarvis
 * MODULE: Tasks API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - GET    /api/tasks          — list all non-cancelled tasks
 * - POST   /api/tasks          — create a new task
 * - PUT    /api/tasks          — update an existing task (status, priority, etc.)
 * - DELETE /api/tasks?id=…    — delete a task permanently
 *
 * Notes:
 * - Task.tags is a native String[] in the PostgreSQL schema — no JSON round-trips.
 * - Status and priority values are validated against fixed enums.
 *
 * Dependencies:
 * - lib/db (Prisma)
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
// Utility Imports
// =====================================================
import { validateString, validateOptionalString, coerceStringArray } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

// =====================================================
// Constants
// =====================================================

const VALID_STATUSES = ["pending", "in_progress", "done", "cancelled"] as const;
const VALID_PRIORITIES = ["low", "medium", "high"] as const;
type TaskStatus = typeof VALID_STATUSES[number];
type TaskPriority = typeof VALID_PRIORITIES[number];

const DEFAULT_PAGE_SIZE = 20;

// =====================================================
// Route handlers
// =====================================================

/**
 * GET /api/tasks?page=1&limit=20&status=pending
 * Returns paginated non-cancelled tasks, ordered by priority then creation date.
 */
function parseTags(raw: string): string[] {
  try { return JSON.parse(raw) as string[]; } catch { return []; }
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? String(DEFAULT_PAGE_SIZE), 10)));
  const statusFilter = searchParams.get("status") ?? undefined;

  const where = {
    status: statusFilter
      ? (VALID_STATUSES.includes(statusFilter as TaskStatus) ? statusFilter : undefined)
      : { not: "cancelled" as const },
  };

  try {
    const [total, tasks] = await Promise.all([
      prisma.task.count({ where }),
      prisma.task.findMany({
        where,
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    return Response.json({
      data: tasks.map((t) => ({ ...t, tags: parseTags(t.tags) })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error("tasks-api:GET", "Failed to fetch tasks", { error: String(err) });
    return Response.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

/**
 * POST /api/tasks
 * Body: { title, description?, status?, priority?, dueDate?, tags? }
 * Creates and returns a new task.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let title: string;
  let description: string | undefined;

  try {
    title = validateString(body.title, "title", 500);
    description = validateOptionalString(body.description, "description", 5_000);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Validation error" },
      { status: 400 },
    );
  }

  const status: TaskStatus = VALID_STATUSES.includes(body.status as TaskStatus)
    ? (body.status as TaskStatus)
    : "pending";

  const priority: TaskPriority = VALID_PRIORITIES.includes(body.priority as TaskPriority)
    ? (body.priority as TaskPriority)
    : "medium";

  const tags = coerceStringArray(body.tags);

  let dueDate: Date | undefined;
  if (body.dueDate) {
    const parsed = new Date(body.dueDate as string);
    if (!isNaN(parsed.getTime())) dueDate = parsed;
  }

  try {
    const task = await prisma.task.create({
      data: { title, description, status, priority, dueDate, tags: JSON.stringify(tags) },
    });
    return Response.json({ ...task, tags: parseTags(task.tags) }, { status: 201 });
  } catch (err) {
    logger.error("tasks-api:POST", "Create failed", { error: String(err) });
    return Response.json({ error: "Failed to create task" }, { status: 500 });
  }
}

/**
 * PUT /api/tasks
 * Body: { id, title?, description?, status?, priority?, dueDate?, tags? }
 * Updates and returns the modified task.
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

  const { id, ...data } = body;

  if (!id || typeof id !== "string") {
    return Response.json({ error: "id is required" }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};

  try {
    if (data.title !== undefined) {
      updateData.title = validateString(data.title, "title", 500);
    }
    if (data.description !== undefined) {
      updateData.description = validateOptionalString(data.description, "description", 5_000);
    }
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Validation error" },
      { status: 400 },
    );
  }

  if (data.status !== undefined) {
    if (!VALID_STATUSES.includes(data.status as TaskStatus)) {
      return Response.json(
        { error: `status must be one of: ${VALID_STATUSES.join(", ")}` },
        { status: 400 },
      );
    }
    updateData.status = data.status;
  }

  if (data.priority !== undefined) {
    if (!VALID_PRIORITIES.includes(data.priority as TaskPriority)) {
      return Response.json(
        { error: `priority must be one of: ${VALID_PRIORITIES.join(", ")}` },
        { status: 400 },
      );
    }
    updateData.priority = data.priority;
  }

  if (data.tags !== undefined) {
    updateData.tags = JSON.stringify(coerceStringArray(data.tags));
  }

  if (data.dueDate !== undefined) {
    if (data.dueDate === null || data.dueDate === "") {
      updateData.dueDate = null;
    } else {
      const parsed = new Date(data.dueDate as string);
      if (!isNaN(parsed.getTime())) updateData.dueDate = parsed;
    }
  }

  try {
    const task = await prisma.task.update({
      where: { id },
      data: updateData,
    });
    return Response.json({ ...task, tags: parseTags(task.tags) });
  } catch (err) {
    logger.error("tasks-api:PUT", "Update failed", { id, error: String(err) });
    return Response.json({ error: "Task not found or update failed" }, { status: 404 });
  }
}

/**
 * DELETE /api/tasks?id=<taskId>
 * Permanently deletes the specified task.
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return Response.json({ error: "id query parameter is required" }, { status: 400 });
  }

  try {
    await prisma.task.delete({ where: { id } });
    logger.audit("tasks-api:DELETE", "Task deleted", { id });
    return Response.json({ success: true });
  } catch (err) {
    logger.error("tasks-api:DELETE", "Delete failed", { id, error: String(err) });
    return Response.json({ error: "Task not found" }, { status: 404 });
  }
}
