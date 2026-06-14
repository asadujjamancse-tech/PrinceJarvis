/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Research session history — list and delete saved research
 * MODULE: Research API / Sessions
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * GET    /api/research/sessions?page=1&limit=20&search=query
 * DELETE /api/research/sessions?id=<sessionId>
 *
 * Sessions are created by POST /api/research (which streams and then saves).
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const search = searchParams.get("search")?.trim();

  const where = search
    ? { OR: [{ title: { contains: search } }, { query: { contains: search } }] }
    : {};

  const [total, sessions] = await Promise.all([
    prisma.researchSession.count({ where }),
    prisma.researchSession.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        title: true,
        query: true,
        depth: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  return Response.json({ data: sessions, total, page, limit, totalPages: Math.ceil(total / limit) });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  try {
    await prisma.researchSession.delete({ where: { id } });
    return Response.json({ success: true });
  } catch {
    return Response.json({ error: "Session not found" }, { status: 404 });
  }
}
