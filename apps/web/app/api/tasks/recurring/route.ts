/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Process recurring tasks — generate next occurrences when due
 * MODULE: Tasks API / Recurring
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * POST /api/tasks/recurring
 * Scans all tasks with a recurrence field that are "done" and past their
 * next-occurrence date. For each, creates a fresh copy with the next due date.
 *
 * Recurrence rules:
 *   daily   → dueDate + 1 day
 *   weekly  → dueDate + 7 days
 *   monthly → dueDate + 1 month
 *
 * This endpoint is designed to be called:
 *   - On app startup (start.sh / layout.tsx server component)
 *   - Manually from the Tasks page
 *   - Via a cron job if desired
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

function nextOccurrence(dueDate: Date | null, recurrence: string): Date {
  const base = dueDate ?? new Date();
  const next = new Date(base);
  switch (recurrence) {
    case "daily":   next.setDate(next.getDate() + 1); break;
    case "weekly":  next.setDate(next.getDate() + 7); break;
    case "monthly": next.setMonth(next.getMonth() + 1); break;
  }
  return next;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const now = new Date();

  // Find recurring tasks that are done and whose next occurrence is due
  const recurringDone = await prisma.task.findMany({
    where: {
      recurrence: { not: null },
      status: "done",
      OR: [
        { dueDate: { lte: now } },
        { dueDate: null },
      ],
    },
  });

  const created: string[] = [];

  for (const task of recurringDone) {
    if (!task.recurrence) continue;

    const nextDue = nextOccurrence(task.dueDate, task.recurrence);

    // Check if a pending copy already exists (avoid duplicating)
    const existing = await prisma.task.findFirst({
      where: {
        title: task.title,
        recurrence: task.recurrence,
        status: { in: ["pending", "in_progress"] },
        parentTaskId: task.id,
      },
    });

    if (existing) continue;

    const newTask = await prisma.task.create({
      data: {
        title: task.title,
        description: task.description,
        priority: task.priority,
        tags: task.tags,
        recurrence: task.recurrence,
        projectTag: task.projectTag,
        parentTaskId: task.id,
        dueDate: nextDue,
        status: "pending",
      },
    });

    created.push(newTask.id);
    logger.info("tasks:recurring", "Created recurring task", {
      title: newTask.title,
      recurrence: newTask.recurrence,
      nextDue: nextDue.toISOString(),
    });
  }

  return Response.json({
    processed: recurringDone.length,
    created: created.length,
    taskIds: created,
  });
}

/** GET — list all recurring tasks (active only) */
export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const tasks = await prisma.task.findMany({
    where: {
      recurrence: { not: null },
      status: { in: ["pending", "in_progress"] },
    },
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
  });

  return Response.json({ data: tasks });
}
