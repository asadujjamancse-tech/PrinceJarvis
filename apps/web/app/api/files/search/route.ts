/**
 * File search API — /api/files/search
 *
 * GET ?dir=<path>&q=<query>[&content=true][&ext=pdf,md,...]
 *
 * Returns up to 40 matches across file names and (optionally) file contents.
 */

import { NextRequest, NextResponse } from "next/server";
import { agentSearchFiles } from "@/lib/files/fileAgent";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const dir = searchParams.get("dir") ?? process.env.HOME ?? "/Users";
  const query = searchParams.get("q") ?? "";
  const searchContent = searchParams.get("content") !== "false";
  const extParam = searchParams.get("ext");
  const extensions = extParam ? extParam.split(",").map((e) => e.trim()).filter(Boolean) : undefined;

  if (!query.trim()) {
    return NextResponse.json({ results: [], query });
  }

  try {
    const results = await agentSearchFiles(dir, query, { searchContent, extensions });
    return NextResponse.json({ results, query, dir });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("Access denied") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
