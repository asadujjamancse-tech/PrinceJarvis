import { NextRequest } from "next/server";
import {
  createMemory,
  updateMemory,
  deleteMemory,
} from "@/lib/memory/memory.service";
import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/api-auth";

const VALID_TYPES = ["preference", "project", "person", "goal", "fact", "career"] as const;
type MemoryType = (typeof VALID_TYPES)[number];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get("search")?.trim() || undefined;
  const type = searchParams.get("type")?.trim() || undefined;
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10)));

  const where = {
    AND: [
      ...(type ? [{ type }] : []),
      ...(search
        ? [{ OR: [{ title: { contains: search } }, { content: { contains: search } }] }]
        : []),
      { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    ],
  };

  try {
    const [total, rows] = await Promise.all([
      prisma.memory.count({ where }),
      prisma.memory.findMany({
        where,
        orderBy: [{ importance: "desc" }, { updatedAt: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);
    const data = rows.map((row) => ({
      ...row,
      tags: (() => { try { return JSON.parse(row.tags as string); } catch { return []; } })(),
    }));
    return Response.json({ data, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch {
    return Response.json({ error: "Failed to fetch memories" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const title = (body.title as string | undefined)?.trim();
  const content = (body.content as string | undefined)?.trim();

  if (!title || !content) {
    return Response.json({ error: "title and content are required" }, { status: 400 });
  }

  const rawType = body.type as string | undefined;
  const type: MemoryType = VALID_TYPES.includes(rawType as MemoryType)
    ? (rawType as MemoryType)
    : "fact";

  const importance = Math.min(10, Math.max(1, Number(body.importance ?? 5)));
  const tags = Array.isArray(body.tags) ? (body.tags as string[]) : [];
  const source = (body.source as string | undefined) ?? undefined;

  try {
    const memory = await createMemory({ title, content, type, importance, tags, source });
    return Response.json(memory, { status: 201 });
  } catch (err) {
    return Response.json({ error: "Failed to create memory" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = body.id as string | undefined;
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  try {
    const updated = await updateMemory(id, {
      title: body.title as string | undefined,
      content: body.content as string | undefined,
      type: body.type as string | undefined,
      importance: body.importance !== undefined ? Number(body.importance) : undefined,
      tags: Array.isArray(body.tags) ? (body.tags as string[]) : undefined,
    });
    return Response.json(updated);
  } catch {
    return Response.json({ error: "Memory not found or update failed" }, { status: 404 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) return Response.json({ error: "id is required" }, { status: 400 });

  try {
    await deleteMemory(id);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Memory not found" }, { status: 404 });
  }
}
