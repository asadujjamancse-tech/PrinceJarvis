"use client";

import { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import { Globe, Search, Loader2, Copy, Download, ChevronDown, ChevronRight } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function ResearchPage() {
  const [query, setQuery] = useState("");
  const [depth, setDepth] = useState<"standard" | "deep">("standard");
  const [report, setReport] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [status, setStatus] = useState("");
  const [thinking, setThinking] = useState("");
  const [showThinking, setShowThinking] = useState(false);

  const research = async () => {
    if (!query.trim() || streaming) return;
    setReport("");
    setThinking("");
    setShowThinking(false);
    setStreaming(true);
    setStatus("Starting research…");

    try {
      const res = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, depth }),
      });

      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";
      let thinkAcc = "";

      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6));
            if (event.type === "text_delta") {
              acc += event.delta;
              setReport(acc);
            } else if (event.type === "thinking") {
              thinkAcc += event.delta;
              setThinking(thinkAcc);
            } else if (event.type === "status") {
              setStatus(event.message ?? "");
            } else if (event.type === "tool_start") {
              setStatus(`Searching: ${event.tool?.input?.query ?? event.tool?.name ?? "…"}`);
            } else if (event.type === "tool_result") {
              setStatus(`Results received`);
            } else if (event.type === "done") {
              setStatus("Research complete");
            } else if (event.type === "error") {
              setStatus(`Error: ${event.error}`);
            }
          } catch {}
        }
      }
    } catch {
      setStatus("Research failed. Check your connection or API key in Settings.");
    } finally {
      setStreaming(false);
    }
  };

  return (
    <AppShell>
      <Header title="Research Agent" subtitle="Multi-source web research and report generation" />

      <div className="flex-1 overflow-y-auto p-6">
        {/* Search bar */}
        <div
          className="rounded-2xl p-5 mb-6"
          style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}
        >
          <div className="flex gap-3 mb-3">
            <div className="flex-1 relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && research()}
                placeholder="What would you like me to research?"
                className="w-full pl-10 pr-4 py-3 rounded-xl text-sm outline-none"
                style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
              />
            </div>
            <select
              value={depth}
              onChange={(e) => setDepth(e.target.value as "standard" | "deep")}
              className="px-3 py-3 rounded-xl text-sm outline-none"
              style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            >
              <option value="standard">Standard</option>
              <option value="deep">Deep Research</option>
            </select>
            <button
              onClick={research}
              disabled={streaming || !query.trim()}
              className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
              style={{ background: "#a78bfa15", border: "1px solid #a78bfa30", color: "#a78bfa" }}
            >
              {streaming ? <Loader2 size={14} className="animate-spin" /> : <Globe size={14} />}
              {streaming ? "Researching..." : "Research"}
            </button>
          </div>

          {status && (
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
              {streaming && <Loader2 size={10} className="animate-spin" style={{ color: "#a78bfa" }} />}
              {status}
            </div>
          )}

          {/* Quick topics */}
          {!report && !streaming && (
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                "Latest AI developments 2025",
                "Remote software jobs in Australia",
                "Python vs TypeScript for backend development",
                "Best productivity tools for developers",
                "Cryptocurrency market analysis",
              ].map((topic) => (
                <button
                  key={topic}
                  onClick={() => setQuery(topic)}
                  className="text-xs px-3 py-1.5 rounded-full transition-all hover:opacity-80"
                  style={{ background: "#a78bfa15", border: "1px solid #a78bfa30", color: "#a78bfa" }}
                >
                  {topic}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Thinking block — collapsible, only shown when model reasoned */}
        {thinking && (
          <div className="rounded-2xl mb-4 overflow-hidden" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-soft)" }}>
            <button
              onClick={() => setShowThinking((v) => !v)}
              className="flex items-center gap-2 w-full px-4 py-3 text-xs font-medium transition-opacity hover:opacity-70"
              style={{ color: "var(--text-muted)" }}
            >
              {showThinking ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              Model reasoning ({Math.round(thinking.length / 4)} tokens)
            </button>
            {showThinking && (
              <div
                className="px-4 pb-4 text-xs font-mono whitespace-pre-wrap opacity-70"
                style={{ color: "var(--text-secondary)", borderTop: "1px solid var(--border-soft)", paddingTop: "12px" }}
              >
                {thinking}
              </div>
            )}
          </div>
        )}

        {/* Report */}
        {(report || streaming) && (
          <div className="rounded-2xl p-6" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
            {report && (
              <div className="flex justify-between items-center mb-5">
                <h2 className="font-semibold" style={{ color: "#a78bfa" }}>Research Report</h2>
                <div className="flex gap-2">
                  <button
                    onClick={() => navigator.clipboard.writeText(report)}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
                  >
                    <Copy size={12} /> Copy
                  </button>
                  <button
                    onClick={() => {
                      const blob = new Blob([report], { type: "text/markdown" });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = `research-${Date.now()}.md`;
                      a.click();
                    }}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg"
                    style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
                  >
                    <Download size={12} /> Export
                  </button>
                </div>
              </div>
            )}

            <div className="prose-jarvis text-sm">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown>
              {streaming && (
                <span className="cursor-blink inline-block w-0.5 h-4 ml-0.5 align-middle" style={{ background: "#a78bfa" }} />
              )}
            </div>
          </div>
        )}

        {!report && !streaming && (
          <div className="flex flex-col items-center justify-center py-16">
            <Globe size={64} className="mb-4 opacity-10" style={{ color: "var(--text-muted)" }} />
            <p className="text-sm font-medium mb-1" style={{ color: "var(--text-muted)" }}>Jarvis Research Agent</p>
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Ask me to research anything — I will synthesize information into a comprehensive report.
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
