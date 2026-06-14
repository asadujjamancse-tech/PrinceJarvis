"use client";

/**
 * =====================================================
 * FILE: ToolCallBlock.tsx
 * PURPOSE: Renders a single agent tool call with expandable details.
 *          web_search results are displayed as rich source cards.
 * MODULE: Chat UI
 * AUTHOR: Prince Jarvis
 * =====================================================
 */

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Wrench,
  CheckCircle,
  Loader2,
  Globe,
  ExternalLink,
} from "lucide-react";

// =====================================================
// Types
// =====================================================

interface ToolCallBlockProps {
  tool: {
    id: string;
    name: string;
    input: unknown;
    result?: string;
  };
}

interface SearchResult {
  title: string;
  url: string;
  snippet: string;
}

interface SearchResponse {
  provider: string;
  query: string;
  results: SearchResult[];
  text: string;
}

// =====================================================
// Constants
// =====================================================

const TOOL_LABELS: Record<string, string> = {
  read_file:            "Reading file",
  write_file:           "Writing file",
  list_directory:       "Listing directory",
  search_files:         "Searching files",
  web_search:           "Searching the web",
  save_memory:          "Saving memory",
  search_memory:        "Searching memory",
  update_memory:        "Updating memory",
  create_task:          "Creating task",
  update_task:          "Updating task",
  complete_task:        "Completing task",
  list_tasks:           "Listing tasks",
  get_system_info:      "Getting system info",
  generate_cover_letter: "Generating cover letter",
  analyze_job_match:    "Analysing job match",
  create_flashcard:     "Creating flashcard",
  list_flashcards:      "Listing flashcards",
  browser_navigate:     "Navigating browser",
  browser_extract:      "Extracting page content",
};

// =====================================================
// Sub-components
// =====================================================

/** Tries to parse a provider badge colour from the provider name. */
function providerBadge(provider: string): string {
  if (provider.toLowerCase().includes("brave"))   return "#fb923c";
  if (provider.toLowerCase().includes("tavily"))  return "#a78bfa";
  if (provider.toLowerCase().includes("duckduck") || provider.toLowerCase().includes("ddg"))
    return "#38bdf8";
  return "var(--accent)";
}

/** Renders a single source card. */
function SourceCard({ result, index }: { result: SearchResult; index: number }) {
  const hasUrl = result.url.startsWith("http");

  return (
    <div
      className="rounded-lg border p-2.5 text-xs"
      style={{ borderColor: "var(--border)", background: "var(--bg-secondary)" }}
    >
      <div className="flex items-start gap-2">
        <span
          className="mt-0.5 font-mono font-bold text-[10px] flex-shrink-0 w-4 text-center"
          style={{ color: "var(--text-muted)" }}
        >
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          {hasUrl ? (
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold leading-snug hover:underline flex items-center gap-1 group"
              style={{ color: "var(--accent)" }}
            >
              <span className="truncate">{result.title}</span>
              <ExternalLink
                size={10}
                className="flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
              />
            </a>
          ) : (
            <p className="font-semibold leading-snug" style={{ color: "var(--accent)" }}>
              {result.title}
            </p>
          )}
          {hasUrl && (
            <p
              className="text-[10px] truncate mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {result.url}
            </p>
          )}
          {result.snippet && (
            <p className="mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {result.snippet}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Renders the expanded content for a web_search result. */
function WebSearchResults({ result }: { result: string }) {
  let parsed: SearchResponse | null = null;
  try {
    parsed = JSON.parse(result) as SearchResponse;
  } catch {
    // Not JSON — fall back to raw text display
  }

  if (!parsed || parsed.results.length === 0) {
    return (
      <pre
        className="overflow-x-auto rounded p-2 text-xs whitespace-pre-wrap break-words"
        style={{ background: "var(--bg-tertiary)", color: "#34d399" }}
      >
        {result.slice(0, 1200)}
        {result.length > 1200 && "\n… (truncated)"}
      </pre>
    );
  }

  const badge = providerBadge(parsed.provider);

  return (
    <div className="space-y-2">
      {/* Provider + query header */}
      <div className="flex items-center gap-2 flex-wrap">
        <Globe size={11} style={{ color: badge }} />
        <span
          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
          style={{ background: `${badge}20`, color: badge, border: `1px solid ${badge}40` }}
        >
          {parsed.provider}
        </span>
        <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
          {parsed.results.length} result{parsed.results.length !== 1 ? "s" : ""} for
        </span>
        <span className="text-[10px] italic" style={{ color: "var(--text-secondary)" }}>
          &ldquo;{parsed.query}&rdquo;
        </span>
      </div>

      {/* Source cards */}
      <div className="space-y-1.5">
        {parsed.results.map((r, i) => (
          <SourceCard key={i} result={r} index={i} />
        ))}
      </div>
    </div>
  );
}

// =====================================================
// Main component
// =====================================================

export default function ToolCallBlock({ tool }: ToolCallBlockProps) {
  const [expanded, setExpanded] = useState(false);
  const isDone     = tool.result !== undefined;
  const isSearch   = tool.name === "web_search";
  const label      = TOOL_LABELS[tool.name] ?? tool.name.replace(/_/g, " ");

  // For web_search, show query in the collapsed label
  let query = "";
  if (isSearch && tool.input && typeof tool.input === "object") {
    query = (tool.input as Record<string, unknown>).query as string ?? "";
  }

  return (
    <div
      className="my-1 rounded-lg border text-xs overflow-hidden"
      style={{
        borderColor: isDone ? "#00d4ff30" : "#ffd70030",
        background:  isDone ? "#00d4ff08" : "#ffd70008",
      }}
    >
      {/* Collapsed header — always clickable */}
      <button
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        {isDone ? (
          <CheckCircle size={13} style={{ color: "#00d4ff", flexShrink: 0 }} />
        ) : (
          <Loader2 size={13} className="animate-spin" style={{ color: "#ffd700", flexShrink: 0 }} />
        )}
        {isSearch ? (
          <Globe size={12} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
        ) : (
          <Wrench size={12} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
        )}
        <span className="flex-1 font-medium capitalize truncate" style={{ color: "var(--text-primary)" }}>
          {label}
          {query && (
            <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>
              {" "}— <em>{query}</em>
            </span>
          )}
        </span>
        {expanded ? (
          <ChevronDown size={12} style={{ color: "var(--text-muted)" }} />
        ) : (
          <ChevronRight size={12} style={{ color: "var(--text-muted)" }} />
        )}
      </button>

      {/* Expanded body */}
      {expanded && (
        <div className="border-t px-3 py-2.5 space-y-2.5" style={{ borderColor: "var(--border)" }}>
          {/* Input section (hidden for web_search — query already in header) */}
          {!isSearch && !!tool.input && (
            <div>
              <p
                className="mb-1 font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)", fontSize: "10px" }}
              >
                Input
              </p>
              <pre
                className="overflow-x-auto rounded p-2 text-xs"
                style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)" }}
              >
                {JSON.stringify(tool.input, null, 2)}
              </pre>
            </div>
          )}

          {/* Result section */}
          {tool.result && (
            <div>
              <p
                className="mb-1.5 font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)", fontSize: "10px" }}
              >
                {isSearch ? "Sources" : "Result"}
              </p>
              {isSearch ? (
                <WebSearchResults result={tool.result} />
              ) : (
                <pre
                  className="overflow-x-auto rounded p-2 text-xs whitespace-pre-wrap break-words"
                  style={{ background: "var(--bg-tertiary)", color: "#34d399" }}
                >
                  {tool.result.slice(0, 800)}
                  {tool.result.length > 800 && "\n… (truncated)"}
                </pre>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
