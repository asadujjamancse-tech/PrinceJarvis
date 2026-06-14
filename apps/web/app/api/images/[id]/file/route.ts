/**
 * Image File Serve — /api/images/[id]/file
 *
 * GET → stream the generated image file, gated behind session auth.
 */

import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { requireAuth } from "@/lib/api-auth";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { id } = await params;
  const image = await prisma.generatedImage.findUnique({ where: { id } });
  if (!image) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!fs.existsSync(image.filePath)) {
    return NextResponse.json({ error: "File missing from disk" }, { status: 410 });
  }

  const ext = path.extname(image.filePath).slice(1).toLowerCase();
  const mimeMap: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
  };
  const mime = mimeMap[ext] ?? "image/png";

  const buffer = fs.readFileSync(image.filePath);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, max-age=86400",
      "Content-Disposition": `inline; filename="${id}.${ext}"`,
    },
  });
}
