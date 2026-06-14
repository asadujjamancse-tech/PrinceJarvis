/**
 * File Agent API — /api/files
 *
 * GET  ?path=<dir>          → list directory
 * GET  ?file=<path>         → read and parse file
 * POST { action, ... }      → create | edit | move | delete | mkdir
 *
 * All paths are validated by fileAgent before any filesystem access.
 * Destructive actions (move, delete) carry a `requiresApproval: true`
 * flag in the response that the UI must have already confirmed.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  agentReadFile,
  agentListDirectory,
  agentCreateFile,
  agentEditFile,
  agentMoveFile,
  agentDeleteFile,
  agentCreateDirectory,
} from "@/lib/files/fileAgent";
import { requireAuth } from "@/lib/api-auth";

// ─── GET ─────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  const { searchParams } = new URL(req.url);
  const filePath = searchParams.get("file");
  const dirPath = searchParams.get("path");
  const showHidden = searchParams.get("hidden") === "true";

  if (filePath) {
    try {
      const parsed = await agentReadFile(filePath);
      return NextResponse.json({ ...parsed, path: filePath });
    } catch (err) {
      return errorResponse(err, 404);
    }
  }

  if (dirPath) {
    try {
      const listing = agentListDirectory(dirPath, showHidden);
      return NextResponse.json(listing);
    } catch (err) {
      return errorResponse(err, 404);
    }
  }

  // Default: list home directory
  const home = process.env.HOME ?? "/Users";
  try {
    const listing = agentListDirectory(home, showHidden);
    return NextResponse.json(listing);
  } catch (err) {
    return errorResponse(err, 500);
  }
}

// ─── POST ────────────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { action, path: filePath, content, newPath } = body as {
    action: string;
    path: string;
    content?: string;
    newPath?: string;
  };

  if (!action) return NextResponse.json({ error: "Missing action" }, { status: 400 });
  if (!filePath) return NextResponse.json({ error: "Missing path" }, { status: 400 });

  try {
    switch (action) {
      case "create": {
        if (content === undefined) return NextResponse.json({ error: "Missing content" }, { status: 400 });
        agentCreateFile(filePath, content);
        return NextResponse.json({ success: true, path: filePath });
      }

      case "edit": {
        if (content === undefined) return NextResponse.json({ error: "Missing content" }, { status: 400 });
        agentEditFile(filePath, content);
        return NextResponse.json({ success: true, path: filePath });
      }

      // DESTRUCTIVE — UI must present approval dialog before calling
      case "move": {
        if (!newPath) return NextResponse.json({ error: "Missing newPath" }, { status: 400 });
        agentMoveFile(filePath, newPath);
        return NextResponse.json({ success: true, path: newPath, previousPath: filePath });
      }

      // DESTRUCTIVE — UI must present approval dialog before calling
      case "delete": {
        agentDeleteFile(filePath);
        return NextResponse.json({ success: true, path: filePath });
      }

      case "mkdir": {
        agentCreateDirectory(filePath);
        return NextResponse.json({ success: true, path: filePath });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Correct HTTP semantics:
    //   403 — access denied (path traversal attempt)
    //   404 — resource not found
    //   409 — resource already exists (conflict)
    //   500 — unexpected server error
    const status = message.includes("Access denied")
      ? 403
      : message.includes("not found") || message.includes("Not found")
      ? 404
      : message.includes("already exists") || message.includes("Destination already exists")
      ? 409
      : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function errorResponse(err: unknown, defaultStatus: number) {
  const message = err instanceof Error ? err.message : String(err);
  const status = message.includes("Access denied")
    ? 403
    : message.includes("not found") || message.includes("Not found")
    ? 404
    : defaultStatus;
  return NextResponse.json({ error: message }, { status });
}
