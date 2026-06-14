/**
 * File Agent — secure file operations with path traversal protection.
 *
 * All paths are resolved and checked against ALLOWED_ROOTS before any
 * filesystem operation. Destructive operations (delete, move, overwrite)
 * must be confirmed in the UI before calling these functions.
 */

import * as fs from "fs";
import * as path from "path";
import { parseFile, type ParsedFile } from "./parser";

// Callers set this to flag which operations need UI approval
export const DESTRUCTIVE_OPS = new Set<string>(["delete", "move", "overwrite"]);

export interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  extension?: string;
  size: number;
  modifiedAt: string;
}

export interface DirectoryListing {
  path: string;
  parent: string;
  files: FileEntry[];
}

export interface SearchMatch {
  path: string;
  name: string;
  matchType: "name" | "content";
  excerpt?: string;
  line?: number;
}

// Directories that safe to operate within
const ALLOWED_ROOTS: string[] = [
  process.env.HOME ?? "/Users",
  "/tmp",
];

// Directories skipped during recursive search
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", "dist", "__pycache__", ".venv", ".cache"]);

// Extensions eligible for content search
const SEARCHABLE_EXTS = new Set([
  ".txt", ".md", ".mdx", ".csv", ".ts", ".tsx", ".js", ".jsx",
  ".py", ".json", ".html", ".css", ".yaml", ".yml", ".sh", ".sql",
]);

// ─── Path safety ─────────────────────────────────────────────────────────────

function resolveSafe(inputPath: string): string {
  const resolved = path.resolve(inputPath);
  const allowed = ALLOWED_ROOTS.some((root) => resolved.startsWith(path.resolve(root)));
  if (!allowed) {
    throw new Error(`Access denied: "${resolved}" is outside allowed directories.`);
  }
  return resolved;
}

// ─── Operations ──────────────────────────────────────────────────────────────

export async function agentReadFile(filePath: string): Promise<ParsedFile> {
  const resolved = resolveSafe(filePath);
  if (!fs.existsSync(resolved)) throw new Error(`File not found: ${resolved}`);
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) throw new Error(`Path is a directory: ${resolved}`);
  return parseFile(resolved);
}

export function agentListDirectory(dirPath: string, showHidden = false): DirectoryListing {
  const resolved = resolveSafe(dirPath);
  if (!fs.existsSync(resolved)) throw new Error(`Directory not found: ${resolved}`);
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) throw new Error(`Path is not a directory: ${resolved}`);

  const entries = fs.readdirSync(resolved, { withFileTypes: true });

  const files: FileEntry[] = entries
    .filter((e) => showHidden || !e.name.startsWith("."))
    .map((e) => {
      const fullPath = path.join(resolved, e.name);
      const isDir = e.isDirectory();
      let size = 0;
      let modifiedAt = new Date().toISOString();
      try {
        const s = fs.statSync(fullPath);
        size = isDir ? 0 : s.size;
        modifiedAt = s.mtime.toISOString();
      } catch {}
      return {
        name: e.name,
        path: fullPath,
        type: (isDir ? "directory" : "file") as "file" | "directory",
        extension: isDir ? undefined : path.extname(e.name).slice(1).toLowerCase() || undefined,
        size,
        modifiedAt,
      };
    })
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === "directory" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

  return { path: resolved, parent: path.dirname(resolved), files };
}

export function agentCreateFile(filePath: string, content: string): void {
  const resolved = resolveSafe(filePath);
  if (fs.existsSync(resolved)) throw new Error(`File already exists: ${resolved}`);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, content, "utf-8");
}

export function agentEditFile(filePath: string, content: string): void {
  const resolved = resolveSafe(filePath);
  if (!fs.existsSync(resolved)) throw new Error(`File not found: ${resolved}`);
  if (fs.statSync(resolved).isDirectory()) throw new Error(`Cannot edit a directory: ${resolved}`);
  fs.writeFileSync(resolved, content, "utf-8");
}

// DESTRUCTIVE — caller must obtain user approval before calling
export function agentMoveFile(fromPath: string, toPath: string): void {
  const resolvedFrom = resolveSafe(fromPath);
  const resolvedTo = resolveSafe(toPath);
  if (!fs.existsSync(resolvedFrom)) throw new Error(`Source not found: ${resolvedFrom}`);
  if (fs.existsSync(resolvedTo)) throw new Error(`Destination already exists: ${resolvedTo}`);
  fs.mkdirSync(path.dirname(resolvedTo), { recursive: true });
  fs.renameSync(resolvedFrom, resolvedTo);
}

// DESTRUCTIVE — caller must obtain user approval before calling
export function agentDeleteFile(filePath: string): void {
  const resolved = resolveSafe(filePath);
  if (!fs.existsSync(resolved)) throw new Error(`Path not found: ${resolved}`);
  const stat = fs.statSync(resolved);
  if (stat.isDirectory()) {
    fs.rmSync(resolved, { recursive: true, force: true });
  } else {
    fs.unlinkSync(resolved);
  }
}

export function agentCreateDirectory(dirPath: string): void {
  const resolved = resolveSafe(dirPath);
  fs.mkdirSync(resolved, { recursive: true });
}

export async function agentSearchFiles(
  dirPath: string,
  query: string,
  options: {
    searchContent?: boolean;
    maxResults?: number;
    extensions?: string[];
  } = {}
): Promise<SearchMatch[]> {
  const resolved = resolveSafe(dirPath);
  if (!fs.existsSync(resolved)) throw new Error(`Directory not found: ${resolved}`);

  const { searchContent = true, maxResults = 40, extensions } = options;
  const q = query.toLowerCase();
  const extFilter = extensions
    ? new Set(extensions.map((e) => (e.startsWith(".") ? e : `.${e}`)))
    : null;

  const results: SearchMatch[] = [];

  const walk = (dir: string) => {
    if (results.length >= maxResults) return;

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const e of entries) {
      if (results.length >= maxResults) break;
      const fullPath = path.join(dir, e.name);
      const lowerName = e.name.toLowerCase();

      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        if (lowerName.includes(q)) {
          results.push({ path: fullPath, name: e.name, matchType: "name" });
        }
        walk(fullPath);
        continue;
      }

      const ext = path.extname(e.name).toLowerCase();
      if (extFilter && !extFilter.has(ext)) continue;

      if (lowerName.includes(q)) {
        results.push({ path: fullPath, name: e.name, matchType: "name" });
        continue;
      }

      if (searchContent && SEARCHABLE_EXTS.has(ext)) {
        try {
          const text = fs.readFileSync(fullPath, "utf-8");
          const lower = text.toLowerCase();
          const idx = lower.indexOf(q);
          if (idx !== -1) {
            const before = text.slice(0, idx);
            const lineNum = before.split("\n").length;
            const lineStart = before.lastIndexOf("\n") + 1;
            const lineEnd = text.indexOf("\n", idx);
            const excerpt = text
              .slice(lineStart, lineEnd === -1 ? Math.min(idx + 120, text.length) : lineEnd)
              .trim()
              .slice(0, 160);
            results.push({ path: fullPath, name: e.name, matchType: "content", excerpt, line: lineNum });
          }
        } catch {}
      }
    }
  };

  walk(resolved);
  return results;
}
