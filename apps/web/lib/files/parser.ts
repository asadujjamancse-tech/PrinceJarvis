/**
 * Multi-format file content parser.
 * Supports: PDF, DOCX, TXT, CSV, Markdown, and common text formats.
 * Binary files return a metadata stub.
 */

import * as fs from "fs";
import * as path from "path";

export type FileFormat = "pdf" | "docx" | "csv" | "markdown" | "text" | "binary";

export interface ParsedFile {
  content: string;
  format: FileFormat;
  truncated: boolean;
  size: number;
  pageCount?: number;
  wordCount?: number;
}

const CHAR_LIMIT = 100_000;

const PLAIN_TEXT_EXTS = new Set([
  ".txt", ".ts", ".tsx", ".js", ".jsx", ".py", ".json",
  ".html", ".css", ".sh", ".yaml", ".yml", ".env", ".toml",
  ".xml", ".sql", ".graphql", ".rs", ".go", ".java", ".c", ".cpp",
]);

export async function parseFile(filePath: string): Promise<ParsedFile> {
  const ext = path.extname(filePath).toLowerCase();
  const size = fs.statSync(filePath).size;

  if (ext === ".pdf") {
    return parsePdf(filePath, size);
  }

  if (ext === ".docx" || ext === ".doc") {
    return parseDocx(filePath, size);
  }

  if (ext === ".csv") {
    return parseCsv(filePath, size);
  }

  if (ext === ".md" || ext === ".mdx") {
    const raw = fs.readFileSync(filePath, "utf-8");
    return {
      content: raw.slice(0, CHAR_LIMIT),
      format: "markdown",
      truncated: raw.length > CHAR_LIMIT,
      size,
      wordCount: countWords(raw),
    };
  }

  if (PLAIN_TEXT_EXTS.has(ext)) {
    const raw = fs.readFileSync(filePath, "utf-8");
    return {
      content: raw.slice(0, CHAR_LIMIT),
      format: "text",
      truncated: raw.length > CHAR_LIMIT,
      size,
      wordCount: countWords(raw),
    };
  }

  return {
    content: `[Binary file — ${path.basename(filePath)} · ${formatBytes(size)}]`,
    format: "binary",
    truncated: false,
    size,
  };
}

async function parsePdf(filePath: string, size: number): Promise<ParsedFile> {
  try {
    // pdf-parse uses dynamic require internally — import at call time
    type PdfParseFn = (buf: Buffer) => Promise<{ text: string; numpages: number }>;
    const pdfModule = await import("pdf-parse");
    // pdf-parse may export as default or as the module itself depending on bundler
    const pdfParse = (
      (pdfModule as unknown as { default?: PdfParseFn }).default ?? pdfModule
    ) as PdfParseFn;
    const buffer = fs.readFileSync(filePath);
    const data = await pdfParse(buffer);
    const raw = data.text ?? "";
    return {
      content: raw.slice(0, CHAR_LIMIT),
      format: "pdf",
      truncated: raw.length > CHAR_LIMIT,
      size,
      pageCount: data.numpages,
      wordCount: countWords(raw),
    };
  } catch (err) {
    return {
      content: `[PDF parse error: ${err instanceof Error ? err.message : String(err)}]`,
      format: "pdf",
      truncated: false,
      size,
    };
  }
}

async function parseDocx(filePath: string, size: number): Promise<ParsedFile> {
  try {
    const mammoth = await import("mammoth");
    const buffer = fs.readFileSync(filePath);
    const result = await mammoth.extractRawText({ buffer });
    const raw = result.value ?? "";
    return {
      content: raw.slice(0, CHAR_LIMIT),
      format: "docx",
      truncated: raw.length > CHAR_LIMIT,
      size,
      wordCount: countWords(raw),
    };
  } catch (err) {
    return {
      content: `[DOCX parse error: ${err instanceof Error ? err.message : String(err)}]`,
      format: "docx",
      truncated: false,
      size,
    };
  }
}

function parseCsv(filePath: string, size: number): ParsedFile {
  const raw = fs.readFileSync(filePath, "utf-8");
  const lines = raw.split("\n");
  const preview = lines.slice(0, 500).join("\n");
  return {
    content: preview.slice(0, CHAR_LIMIT),
    format: "csv",
    truncated: lines.length > 500 || raw.length > CHAR_LIMIT,
    size,
    wordCount: lines.length - 1, // row count
  };
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${units[i]}`;
}
