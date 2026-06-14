/**
 * Single Image API — /api/images/[id]
 *
 * GET    → fetch image record
 * DELETE → delete record + file from disk
 */

import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { requireAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  const image = await prisma.generatedImage.findUnique({ where: { id } });
  if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return NextResponse.json(image);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  const image = await prisma.generatedImage.findUnique({ where: { id } });
  if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Remove file from disk (best-effort)
  try {
    if (fs.existsSync(image.filePath)) fs.unlinkSync(image.filePath);
  } catch {
    // file may have been manually deleted — proceed with DB cleanup
  }

  await prisma.generatedImage.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
