/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: Standalone web search REST endpoint
 * MODULE: Search API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * GET /api/search?q=<query>[&count=<1-10>]
 *
 * Returns SearchResponse JSON:
 *   { provider, query, results: [{ title, url, snippet }], text }
 *
 * Provider waterfall: Tavily → Brave → DuckDuckGo HTML → DDG Instant
 * Requires auth session.
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

// =====================================================
// Framework Imports
// =====================================================
import { NextRequest } from "next/server";

// =====================================================
// Internal Imports
// =====================================================
import { requireAuth } from "@/lib/api-auth";
import { webSearch } from "@/lib/search/web-search";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

// =====================================================
// GET /api/search
// =====================================================

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim();
  const count = Math.min(10, Math.max(1, parseInt(searchParams.get("count") ?? "5", 10)));

  if (!query) {
    return Response.json({ error: "q parameter is required" }, { status: 400 });
  }
  if (query.length > 500) {
    return Response.json({ error: "Query exceeds 500 character limit" }, { status: 400 });
  }

  try {
    logger.info("search-api:GET", "Search request", { query, count });
    const result = await webSearch(query, count);
    logger.info("search-api:GET", "Search complete", {
      provider: result.provider,
      resultCount: result.results.length,
    });
    return Response.json(result);
  } catch (err) {
    logger.error("search-api:GET", "Search failed", { error: String(err) });
    return Response.json({ error: "Search failed" }, { status: 500 });
  }
}
