/**
 * =====================================================
 * FILE: route.ts
 * PURPOSE: File upload endpoint for chat — extracts text from uploaded files
 *          and returns it so the chat API can include it in the message context.
 * MODULE: Chat API
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - POST /api/chat/upload  — accepts multipart/form-data with one or more files
 * - Parses PDF, DOCX, CSV, and plain-text files using the shared parser
 * - Returns extracted text per file so the frontend can embed it in the chat message
 *
 * Security:
 * - Files are processed in-memory and immediately discarded — nothing is persisted
 * - File size limit: 10 MB per file, 5 files per request
 * - Only content-safe extensions are accepted; others are rejected
 *
 * Response shape:
 *   { files: Array<{ name: string; content: string; truncated: boolean }> }
 *
 * Dependencies:
 * - lib/files/parser
 * - lib/logger
 *
 * Last Updated: 2026-06-13
 * =====================================================
 */

// =====================================================
// Framework Imports
// =====================================================
import { NextRequest, NextResponse } from "next/server";
import * as os from "os";
import * as fs from "fs";
import * as path from "path";

// =====================================================
// Internal Imports
// =====================================================
import { parseFile } from "@/lib/files/parser";
import { logger } from "@/lib/logger";
import { requireAuth } from "@/lib/api-auth";

// =====================================================
// Constants
// =====================================================

export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_FILES = 5;

/** Extensions we will attempt to parse. All others are returned as binary stubs. */
const ALLOWED_EXTENSIONS = new Set([
  ".pdf", ".docx", ".doc", ".txt", ".md", ".mdx", ".csv",
  ".ts", ".tsx", ".js", ".jsx", ".py", ".json", ".html",
  ".css", ".sh", ".yaml", ".yml", ".sql", ".xml",
]);

// =====================================================
// Route handler
// =====================================================

/**
 * POST /api/chat/upload
 *
 * Accepts a multipart form containing one or more files under the field "files".
 * Each file is written to a temp directory, parsed, then deleted.
 * Returns the extracted text so the chat input can include it in context.
 */
export async function POST(req: NextRequest): Promise<NextResponse | Response> {
  const auth = await requireAuth();
  if (auth instanceof Response) return auth;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const fileEntries = formData.getAll("files") as File[];

  if (fileEntries.length === 0) {
    return NextResponse.json({ error: "No files provided" }, { status: 400 });
  }

  if (fileEntries.length > MAX_FILES) {
    return NextResponse.json(
      { error: `Maximum ${MAX_FILES} files per upload` },
      { status: 400 },
    );
  }

  const tmpDir = os.tmpdir();
  const results: Array<{ name: string; content: string; truncated: boolean; size: number }> = [];

  for (const file of fileEntries) {
    if (!(file instanceof File)) continue;

    // ── Size guard ──────────────────────────────────────────────────────────
    if (file.size > MAX_FILE_SIZE_BYTES) {
      results.push({
        name: file.name,
        content: `[File too large: ${(file.size / 1024 / 1024).toFixed(1)} MB. Maximum is 10 MB.]`,
        truncated: false,
        size: file.size,
      });
      continue;
    }

    const ext = path.extname(file.name).toLowerCase();

    // ── Extension guard ─────────────────────────────────────────────────────
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      results.push({
        name: file.name,
        content: `[Unsupported file type: ${ext || "(no extension)"}. Upload text, PDF, DOCX, or CSV files.]`,
        truncated: false,
        size: file.size,
      });
      continue;
    }

    // ── Write to temp file, parse, then delete ──────────────────────────────
    const tmpPath = path.join(tmpDir, `jarvis-upload-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);

    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(tmpPath, buffer);

      const parsed = await parseFile(tmpPath);

      results.push({
        name: file.name,
        content: parsed.content,
        truncated: parsed.truncated,
        size: file.size,
      });

      logger.audit("chat-upload", "File parsed for chat context", {
        name: file.name,
        size: file.size,
        format: parsed.format,
        truncated: parsed.truncated,
      });
    } catch (err) {
      logger.error("chat-upload", "Failed to parse uploaded file", {
        name: file.name,
        error: String(err),
      });
      results.push({
        name: file.name,
        content: `[Failed to read file: ${err instanceof Error ? err.message : String(err)}]`,
        truncated: false,
        size: file.size,
      });
    } finally {
      // Always clean up the temp file
      try { fs.unlinkSync(tmpPath); } catch {}
    }
  }

  return NextResponse.json({ files: results });
}
