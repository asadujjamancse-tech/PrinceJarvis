"use client";

/**
 * File Agent — full-featured file manager with:
 * - Multi-format preview (PDF, DOCX, TXT, CSV, Markdown)
 * - Inline editing for text/markdown/CSV files
 * - Approval dialogs for destructive operations (delete, move)
 * - Content + filename search
 * - Path-safe operations via /api/files
 */

import { useState, useEffect, useCallback, useRef } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import {
  File, Folder, FolderOpen, Home, ArrowLeft, RefreshCw,
  ChevronRight, Search, Plus, FolderPlus, Pencil, Trash2,
  Move, Save, X, AlertTriangle, FileText, Eye, EyeOff,
  Download, Copy, Check,
} from "lucide-react";
import { formatBytes, getFileIcon } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FileEntry {
  name: string;
  path: string;
  type: "file" | "directory";
  extension?: string;
  size: number;
  modifiedAt: string;
}

interface DirectoryListing {
  path: string;
  parent: string;
  files: FileEntry[];
}

interface OpenFile {
  path: string;
  content: string;
  format: "pdf" | "docx" | "csv" | "markdown" | "text" | "binary";
  truncated: boolean;
  size: number;
  pageCount?: number;
  wordCount?: number;
}

interface SearchMatch {
  path: string;
  name: string;
  matchType: "name" | "content";
  excerpt?: string;
  line?: number;
}

type ModalType =
  | { type: "none" }
  | { type: "delete"; entry: FileEntry }
  | { type: "move"; entry: FileEntry }
  | { type: "newFile" }
  | { type: "newFolder" };

// ─── Helpers ─────────────────────────────────────────────────────────────────

const DEFAULT_HOME = "/Users/princerafa2025";

const EDITABLE_FORMATS = new Set(["text", "markdown", "csv"]);

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-AU", { day: "2-digit", month: "short", year: "numeric" });
}

// ─── Confirm Modal ────────────────────────────────────────────────────────────

function ConfirmModal({
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.7)" }}>
      <div
        className="w-full max-w-sm rounded-xl p-6 shadow-2xl"
        style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
      >
        <div className="flex items-start gap-3 mb-4">
          <AlertTriangle size={20} className="flex-shrink-0 mt-0.5" style={{ color: danger ? "#ff4d4d" : "#f59e0b" }} />
          <div>
            <h3 className="font-semibold text-sm mb-1" style={{ color: "var(--text-primary)" }}>{title}</h3>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{message}</p>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs rounded-lg transition-opacity hover:opacity-70"
            style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 text-xs rounded-lg font-medium transition-opacity hover:opacity-80"
            style={{ background: danger ? "#ff4d4d" : "#00d4ff", color: danger ? "#fff" : "#000" }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Input Modal ──────────────────────────────────────────────────────────────

function InputModal({
  title,
  placeholder,
  defaultValue = "",
  confirmLabel = "Create",
  onConfirm,
  onCancel,
}: {
  title: string;
  placeholder: string;
  defaultValue?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.7)" }}>
      <div
        className="w-full max-w-sm rounded-xl p-6 shadow-2xl"
        style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
      >
        <h3 className="font-semibold text-sm mb-4" style={{ color: "var(--text-primary)" }}>{title}</h3>
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && value.trim()) onConfirm(value.trim());
            if (e.key === "Escape") onCancel();
          }}
          placeholder={placeholder}
          className="w-full px-3 py-2 rounded-lg text-sm font-mono outline-none mb-4"
          style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "#00d4ff" }}
        />
        <div className="flex gap-2 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-xs rounded-lg hover:opacity-70"
            style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}
          >
            Cancel
          </button>
          <button
            onClick={() => value.trim() && onConfirm(value.trim())}
            disabled={!value.trim()}
            className="px-4 py-2 text-xs rounded-lg font-medium disabled:opacity-40 hover:opacity-80"
            style={{ background: "#00d4ff", color: "#000" }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CSV Table Viewer ─────────────────────────────────────────────────────────

function CsvViewer({ content }: { content: string }) {
  const rows = content.split("\n").filter(Boolean).map((r) => r.split(","));
  const [headers, ...dataRows] = rows;

  return (
    <div className="overflow-auto">
      <table className="w-full text-xs font-mono">
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)" }}>
            {(headers ?? []).map((h, i) => (
              <th key={i} className="px-3 py-2 text-left whitespace-nowrap" style={{ color: "#00d4ff" }}>
                {h.replace(/^"|"$/g, "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dataRows.slice(0, 200).map((row, ri) => (
            <tr key={ri} style={{ borderBottom: "1px solid var(--border-subtle, #1a1a2e)" }}>
              {row.map((cell, ci) => (
                <td key={ci} className="px-3 py-1.5 whitespace-nowrap" style={{ color: "var(--text-primary)" }}>
                  {cell.replace(/^"|"$/g, "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {dataRows.length > 200 && (
        <p className="text-xs p-3" style={{ color: "var(--text-muted)" }}>
          Showing 200 of {dataRows.length} rows
        </p>
      )}
    </div>
  );
}

// ─── File Viewer / Editor ─────────────────────────────────────────────────────

function FileViewer({
  file,
  onClose,
  onSave,
}: {
  file: OpenFile;
  onClose: () => void;
  onSave: (path: string, content: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(file.content);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const canEdit = EDITABLE_FORMATS.has(file.format);
  const filename = file.path.split("/").pop() ?? "";

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(file.path, draft);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPath = () => {
    navigator.clipboard.writeText(file.path);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div
        className="flex items-center gap-2 px-4 py-2.5 border-b flex-shrink-0"
        style={{ borderColor: "var(--border)" }}
      >
        <span className="text-base">{getFileIcon(file.format === "binary" ? "" : (file.path.split(".").pop() ?? ""))}</span>
        <span className="flex-1 text-sm font-mono truncate" style={{ color: "var(--text-primary)" }}>
          {filename}
        </span>

        <div className="flex items-center gap-1 flex-shrink-0">
          {file.pageCount && (
            <span className="text-xs px-2 py-0.5 rounded" style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}>
              {file.pageCount}p
            </span>
          )}
          {file.wordCount && (
            <span className="text-xs px-2 py-0.5 rounded" style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}>
              {file.wordCount.toLocaleString()}w
            </span>
          )}
          {file.truncated && (
            <span className="text-xs px-2 py-0.5 rounded" style={{ background: "#f59e0b20", color: "#f59e0b" }}>
              truncated
            </span>
          )}

          <button onClick={handleCopyPath} title="Copy path" className="p-1.5 rounded hover:opacity-70" style={{ color: "var(--text-muted)" }}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>

          {canEdit && !editing && (
            <button
              onClick={() => setEditing(true)}
              title="Edit"
              className="p-1.5 rounded hover:opacity-70"
              style={{ color: "#00d4ff" }}
            >
              <Pencil size={14} />
            </button>
          )}

          {editing && (
            <>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1 px-3 py-1 rounded text-xs font-medium disabled:opacity-50 hover:opacity-80"
                style={{ background: "#00d4ff", color: "#000" }}
              >
                <Save size={12} />
                {saving ? "Saving…" : "Save"}
              </button>
              <button
                onClick={() => { setEditing(false); setDraft(file.content); }}
                className="p-1.5 rounded hover:opacity-70"
                style={{ color: "var(--text-muted)" }}
              >
                <X size={14} />
              </button>
            </>
          )}

          <button onClick={onClose} className="p-1.5 rounded hover:opacity-70" style={{ color: "var(--text-muted)" }}>
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {editing ? (
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full h-full p-4 text-xs font-mono outline-none resize-none"
            style={{
              background: "var(--bg-primary)",
              color: "var(--text-primary)",
              minHeight: "100%",
            }}
          />
        ) : file.format === "csv" ? (
          <CsvViewer content={file.content} />
        ) : file.format === "binary" ? (
          <div className="flex flex-col items-center justify-center h-full gap-3" style={{ color: "var(--text-muted)" }}>
            <FileText size={40} className="opacity-20" />
            <p className="text-sm">{file.content}</p>
          </div>
        ) : (
          <pre
            className="p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap break-words"
            style={{ color: "var(--text-primary)" }}
          >
            {file.content}
          </pre>
        )}
      </div>
    </div>
  );
}

// ─── Search Panel ─────────────────────────────────────────────────────────────

function SearchPanel({
  currentDir,
  onNavigate,
  onOpenFile,
  onClose,
}: {
  currentDir: string;
  onNavigate: (path: string) => void;
  onOpenFile: (path: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchContent, setSearchContent] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const runSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return; }
    setLoading(true);
    try {
      const params = new URLSearchParams({ dir: currentDir, q, content: String(searchContent) });
      const res = await fetch(`/api/files/search?${params}`);
      const data = await res.json();
      if (!data.error) setResults(data.results ?? []);
    } catch {}
    finally { setLoading(false); }
  }, [currentDir, searchContent]);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const q = e.target.value;
    setQuery(q);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runSearch(q), 350);
  };

  return (
    <div
      className="flex flex-col h-full border-r"
      style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}
    >
      <div className="p-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="flex items-center gap-2 mb-2">
          <Search size={14} style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            value={query}
            onChange={handleInput}
            placeholder="Search files…"
            className="flex-1 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
          <button onClick={onClose} className="hover:opacity-70" style={{ color: "var(--text-muted)" }}>
            <X size={14} />
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--text-muted)" }}>
          <input
            type="checkbox"
            checked={searchContent}
            onChange={(e) => setSearchContent(e.target.checked)}
            className="accent-cyan-400"
          />
          Search file contents
        </label>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="p-4 text-xs text-center" style={{ color: "var(--text-muted)" }}>Searching…</div>
        )}
        {!loading && results.length === 0 && query && (
          <div className="p-4 text-xs text-center" style={{ color: "var(--text-muted)" }}>No matches found</div>
        )}
        {results.map((r, i) => (
          <button
            key={i}
            onClick={() => r.matchType === "name" && r.path.endsWith("/")
              ? onNavigate(r.path)
              : onOpenFile(r.path)
            }
            className="w-full flex flex-col gap-0.5 px-3 py-2.5 text-left hover:opacity-70 transition-opacity border-b"
            style={{ borderColor: "var(--border-subtle, #1a1a2e)" }}
          >
            <div className="flex items-center gap-2">
              <span className="text-xs">{getFileIcon(r.name.split(".").pop() ?? "")}</span>
              <span className="text-xs font-medium truncate flex-1" style={{ color: "var(--text-primary)" }}>
                {r.name}
              </span>
              <span
                className="text-[10px] px-1.5 py-0.5 rounded flex-shrink-0"
                style={{
                  background: r.matchType === "content" ? "#00d4ff15" : "#7c3aed20",
                  color: r.matchType === "content" ? "#00d4ff" : "#a78bfa",
                }}
              >
                {r.matchType}
              </span>
            </div>
            <p className="text-[10px] font-mono truncate" style={{ color: "var(--text-muted)" }}>
              {r.path}
            </p>
            {r.excerpt && (
              <p className="text-[10px] italic truncate" style={{ color: "var(--text-muted)" }}>
                {r.line && <span style={{ color: "#f59e0b" }}>L{r.line}: </span>}
                {r.excerpt}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function FilesPage() {
  const [dirData, setDirData] = useState<DirectoryListing | null>(null);
  const [openFile, setOpenFile] = useState<OpenFile | null>(null);
  const [loading, setLoading] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [pathInput, setPathInput] = useState(DEFAULT_HOME);
  const [modal, setModal] = useState<ModalType>({ type: "none" });
  const [showSearch, setShowSearch] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);
  const [moveTarget, setMoveTarget] = useState("");

  // ── API calls ────────────────────────────────────────────────────────────

  const navigate = useCallback(async (dir: string) => {
    setLoading(true);
    setError(null);
    setOpenFile(null);
    try {
      const params = new URLSearchParams({ path: dir, hidden: String(showHidden) });
      const res = await fetch(`/api/files?${params}`);
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      setDirData(data);
      setPathInput(data.path);
    } catch {
      setError("Failed to load directory");
    } finally {
      setLoading(false);
    }
  }, [showHidden]);

  const openFileFn = useCallback(async (filePath: string) => {
    setFileLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/files?file=${encodeURIComponent(filePath)}`);
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      setOpenFile(data);
    } catch {
      setError("Failed to read file");
    } finally {
      setFileLoading(false);
    }
  }, []);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3000);
  };

  const apiPost = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error);
    return data;
  };

  // ── Initial load ─────────────────────────────────────────────────────────

  useEffect(() => { navigate(DEFAULT_HOME); }, []);

  // ── Actions ──────────────────────────────────────────────────────────────

  const handleDelete = async (entry: FileEntry) => {
    try {
      await apiPost({ action: "delete", path: entry.path });
      showToast(`Deleted: ${entry.name}`);
      if (openFile?.path === entry.path) setOpenFile(null);
      dirData && navigate(dirData.path);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", false);
    } finally {
      setModal({ type: "none" });
    }
  };

  const handleMove = async (entry: FileEntry, destination: string) => {
    try {
      await apiPost({ action: "move", path: entry.path, newPath: destination });
      showToast(`Moved to: ${destination}`);
      if (openFile?.path === entry.path) setOpenFile(null);
      dirData && navigate(dirData.path);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Move failed", false);
    } finally {
      setModal({ type: "none" });
    }
  };

  const handleCreateFile = async (name: string) => {
    const base = dirData?.path ?? DEFAULT_HOME;
    const filePath = `${base}/${name}`;
    try {
      await apiPost({ action: "create", path: filePath, content: "" });
      showToast(`Created: ${name}`);
      dirData && navigate(dirData.path);
      await openFileFn(filePath);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Create failed", false);
    } finally {
      setModal({ type: "none" });
    }
  };

  const handleCreateFolder = async (name: string) => {
    const base = dirData?.path ?? DEFAULT_HOME;
    try {
      await apiPost({ action: "mkdir", path: `${base}/${name}` });
      showToast(`Folder created: ${name}`);
      dirData && navigate(dirData.path);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Create failed", false);
    } finally {
      setModal({ type: "none" });
    }
  };

  const handleSave = async (filePath: string, content: string) => {
    await apiPost({ action: "edit", path: filePath, content });
    showToast("Saved");
    dirData && navigate(dirData.path);
  };

  const pathParts = (dirData?.path ?? "").split("/").filter(Boolean);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <AppShell>
      <Header title="File Agent" subtitle="Read · Create · Edit · Move · Delete · Search" />

      <div className="flex flex-1 overflow-hidden relative">

        {/* ── Left panel: directory OR search ─────────────────────────── */}
        <div className="flex flex-col border-r flex-shrink-0" style={{ width: 340, borderColor: "var(--border)" }}>

          {showSearch ? (
            <SearchPanel
              currentDir={dirData?.path ?? DEFAULT_HOME}
              onNavigate={navigate}
              onOpenFile={openFileFn}
              onClose={() => setShowSearch(false)}
            />
          ) : (
            <>
              {/* Nav bar */}
              <div className="p-2 border-b space-y-2" style={{ borderColor: "var(--border)" }}>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => dirData && navigate(dirData.parent)}
                    disabled={!dirData || dirData.path === dirData.parent}
                    title="Go up"
                    className="p-1.5 rounded hover:opacity-70 disabled:opacity-30"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <ArrowLeft size={15} />
                  </button>
                  <button
                    onClick={() => navigate(DEFAULT_HOME)}
                    title="Home"
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Home size={15} />
                  </button>
                  <button
                    onClick={() => dirData && navigate(dirData.path)}
                    title="Refresh"
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <RefreshCw size={15} />
                  </button>

                  <div className="flex-1" />

                  <button
                    onClick={() => setShowSearch(true)}
                    title="Search"
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Search size={15} />
                  </button>
                  <button
                    onClick={() => { const next = !showHidden; setShowHidden(next); navigate(dirData?.path ?? DEFAULT_HOME); }}
                    title={showHidden ? "Hide dotfiles" : "Show dotfiles"}
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: showHidden ? "#00d4ff" : "var(--text-muted)" }}
                  >
                    {showHidden ? <Eye size={15} /> : <EyeOff size={15} />}
                  </button>
                  <button
                    onClick={() => setModal({ type: "newFile" })}
                    title="New file"
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    onClick={() => setModal({ type: "newFolder" })}
                    title="New folder"
                    className="p-1.5 rounded hover:opacity-70"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <FolderPlus size={15} />
                  </button>
                </div>

                {/* Path input */}
                <input
                  value={pathInput}
                  onChange={(e) => setPathInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && navigate(pathInput)}
                  className="w-full px-2 py-1.5 rounded text-xs font-mono outline-none"
                  style={{
                    background: "var(--bg-tertiary)",
                    border: "1px solid var(--border)",
                    color: "#00d4ff",
                  }}
                />

                {/* Breadcrumb */}
                <div className="flex items-center gap-0.5 text-[10px] overflow-x-auto scrollbar-hide">
                  <button onClick={() => navigate("/")} className="flex-shrink-0 hover:opacity-70" style={{ color: "var(--text-muted)" }}>
                    <Home size={9} />
                  </button>
                  {pathParts.map((part, i) => {
                    const fullPath = "/" + pathParts.slice(0, i + 1).join("/");
                    return (
                      <span key={fullPath} className="flex items-center gap-0.5 flex-shrink-0">
                        <ChevronRight size={9} style={{ color: "var(--text-muted)" }} />
                        <button
                          onClick={() => navigate(fullPath)}
                          className="hover:opacity-70 whitespace-nowrap"
                          style={{ color: i === pathParts.length - 1 ? "#00d4ff" : "var(--text-muted)" }}
                        >
                          {part}
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* File list */}
              <div className="flex-1 overflow-y-auto py-1">
                {error && (
                  <div className="mx-3 my-2 p-3 rounded-lg text-xs" style={{ background: "#ff4d4d15", color: "#ff4d4d" }}>
                    {error}
                  </div>
                )}
                {loading ? (
                  <div className="flex justify-center py-8 text-xs" style={{ color: "var(--text-muted)" }}>
                    Loading…
                  </div>
                ) : (
                  dirData?.files.map((entry) => (
                    <FileRow
                      key={entry.path}
                      entry={entry}
                      isSelected={openFile?.path === entry.path}
                      onOpen={() =>
                        entry.type === "directory" ? navigate(entry.path) : openFileFn(entry.path)
                      }
                      onDelete={() => setModal({ type: "delete", entry })}
                      onMove={() => { setMoveTarget(""); setModal({ type: "move", entry }); }}
                    />
                  ))
                )}
                {!loading && dirData?.files.length === 0 && (
                  <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                    Empty directory
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* ── Right panel: file viewer / editor ───────────────────────── */}
        <div className="flex-1 flex flex-col overflow-hidden" style={{ background: "var(--bg-primary)" }}>
          {fileLoading ? (
            <div className="flex items-center justify-center flex-1 text-xs" style={{ color: "var(--text-muted)" }}>
              Loading file…
            </div>
          ) : openFile ? (
            <FileViewer
              file={openFile}
              onClose={() => setOpenFile(null)}
              onSave={handleSave}
            />
          ) : (
            <EmptyState onSearch={() => setShowSearch(true)} onCreate={() => setModal({ type: "newFile" })} />
          )}
        </div>
      </div>

      {/* ── Modals ─────────────────────────────────────────────────────────── */}

      {modal.type === "delete" && (
        <ConfirmModal
          title={`Delete "${modal.entry.name}"?`}
          message={
            modal.entry.type === "directory"
              ? `This will permanently delete the folder and ALL its contents. This cannot be undone.`
              : `This file will be permanently deleted. This cannot be undone.`
          }
          confirmLabel="Delete"
          danger
          onConfirm={() => handleDelete(modal.entry)}
          onCancel={() => setModal({ type: "none" })}
        />
      )}

      {modal.type === "move" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.7)" }}>
          <div
            className="w-full max-w-md rounded-xl p-6 shadow-2xl"
            style={{ background: "var(--bg-secondary)", border: "1px solid var(--border)" }}
          >
            <div className="flex items-start gap-3 mb-4">
              <Move size={18} style={{ color: "#00d4ff" }} className="mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="font-semibold text-sm mb-1" style={{ color: "var(--text-primary)" }}>
                  Move "{modal.entry.name}"
                </h3>
                <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                  Enter the full destination path.
                </p>
                <input
                  value={moveTarget}
                  onChange={(e) => setMoveTarget(e.target.value)}
                  placeholder={`${dirData?.path ?? DEFAULT_HOME}/${modal.entry.name}`}
                  autoFocus
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono outline-none"
                  style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "#00d4ff" }}
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setModal({ type: "none" })}
                className="px-4 py-2 text-xs rounded-lg hover:opacity-70"
                style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}
              >
                Cancel
              </button>
              <button
                onClick={() => moveTarget.trim() && handleMove(modal.entry, moveTarget.trim())}
                disabled={!moveTarget.trim()}
                className="px-4 py-2 text-xs rounded-lg font-medium disabled:opacity-40 hover:opacity-80"
                style={{ background: "#00d4ff", color: "#000" }}
              >
                Move
              </button>
            </div>
          </div>
        </div>
      )}

      {modal.type === "newFile" && (
        <InputModal
          title="New File"
          placeholder="filename.md"
          confirmLabel="Create"
          onConfirm={handleCreateFile}
          onCancel={() => setModal({ type: "none" })}
        />
      )}

      {modal.type === "newFolder" && (
        <InputModal
          title="New Folder"
          placeholder="folder-name"
          confirmLabel="Create"
          onConfirm={handleCreateFolder}
          onCancel={() => setModal({ type: "none" })}
        />
      )}

      {/* ── Toast ─────────────────────────────────────────────────────────── */}
      {toast && (
        <div
          className="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg"
          style={{
            background: toast.ok ? "#00d4ff15" : "#ff4d4d15",
            border: `1px solid ${toast.ok ? "#00d4ff40" : "#ff4d4d40"}`,
            color: toast.ok ? "#00d4ff" : "#ff4d4d",
          }}
        >
          {toast.msg}
        </div>
      )}
    </AppShell>
  );
}

// ─── FileRow component ────────────────────────────────────────────────────────

function FileRow({
  entry,
  isSelected,
  onOpen,
  onDelete,
  onMove,
}: {
  entry: FileEntry;
  isSelected: boolean;
  onOpen: () => void;
  onDelete: () => void;
  onMove: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 group transition-all"
      style={{
        background: isSelected ? "#00d4ff08" : "transparent",
        borderLeft: isSelected ? "2px solid #00d4ff" : "2px solid transparent",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        onClick={onOpen}
        className="flex items-center gap-2 flex-1 min-w-0 text-left"
      >
        <span className="text-sm flex-shrink-0">
          {entry.type === "directory" ? "📁" : getFileIcon(entry.extension ?? "")}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-xs truncate" style={{ color: "var(--text-primary)" }}>{entry.name}</p>
          <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {entry.type === "file" ? formatBytes(entry.size) : "folder"} · {formatDate(entry.modifiedAt)}
          </p>
        </div>
        {entry.type === "directory" && (
          <ChevronRight size={12} className="flex-shrink-0" style={{ color: "var(--text-muted)" }} />
        )}
      </button>

      {/* Contextual actions — show on hover */}
      {hovered && (
        <div className="flex items-center gap-0.5 flex-shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); onMove(); }}
            title="Move"
            className="p-1 rounded hover:opacity-70"
            style={{ color: "var(--text-muted)" }}
          >
            <Move size={11} />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            title="Delete"
            className="p-1 rounded hover:opacity-70"
            style={{ color: "#ff4d4d" }}
          >
            <Trash2 size={11} />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ onSearch, onCreate }: { onSearch: () => void; onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-4" style={{ color: "var(--text-muted)" }}>
      <FolderOpen size={52} className="opacity-10" />
      <p className="text-sm">Select a file to preview or edit</p>
      <div className="flex gap-2">
        <button
          onClick={onSearch}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs hover:opacity-80"
          style={{ background: "var(--bg-tertiary)", color: "var(--text-muted)" }}
        >
          <Search size={12} /> Search files
        </button>
        <button
          onClick={onCreate}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs hover:opacity-80"
          style={{ background: "#00d4ff15", color: "#00d4ff" }}
        >
          <Plus size={12} /> New file
        </button>
      </div>
    </div>
  );
}
