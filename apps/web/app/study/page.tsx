"use client";

import { useState } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import { BookOpen, Wand2, Loader2, FileText, Calendar, List } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type StudyMode = "summarize" | "study-plan" | "flashcards" | "quiz" | "explain";

const MODES: { id: StudyMode; label: string; icon: string; desc: string }[] = [
  { id: "summarize", label: "Summarize", icon: "📝", desc: "Summarize a document or topic" },
  { id: "study-plan", label: "Study Plan", icon: "📅", desc: "Create a personalized study plan" },
  { id: "flashcards", label: "Flashcards", icon: "🃏", desc: "Generate flashcards for a topic" },
  { id: "quiz", label: "Quiz Me", icon: "❓", desc: "Create practice quiz questions" },
  { id: "explain", label: "Explain", icon: "💡", desc: "Deep explanation of a concept" },
];

export default function StudyPage() {
  const [mode, setMode] = useState<StudyMode>("summarize");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);

  const generate = async () => {
    if (!input.trim() || loading) return;
    setLoading(true);
    setOutput("");

    try {
      const res = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, input }),
      });

      if (!res.ok || !res.body) {
        setOutput("Error: could not connect to the study assistant. Make sure Ollama is running.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let acc = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const event = JSON.parse(line.slice(6)) as { type: string; delta?: string; error?: string };
            if (event.type === "text_delta" && event.delta) {
              acc += event.delta;
              setOutput(acc);
            } else if (event.type === "error") {
              setOutput(`Error: ${event.error ?? "Unknown error from study assistant."}`);
            }
          } catch {
            // Malformed SSE line — skip
          }
        }
      }
    } catch {
      setOutput("Error generating content. Please check that Ollama is running and the model is loaded.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell>
      <Header title="Study Assistant" subtitle="AI-powered learning and study tools" />
      <div className="flex h-full overflow-hidden">
        {/* Left: Input */}
        <div className="flex flex-col border-r" style={{ width: 380, borderColor: "var(--border)", background: "var(--bg-secondary)" }}>
          <div className="p-5 flex-1 overflow-y-auto">
            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>Study Mode</h3>
            <div className="space-y-2 mb-5">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-left transition-all"
                  style={{
                    background: mode === m.id ? "#f472b615" : "transparent",
                    border: mode === m.id ? "1px solid #f472b630" : "1px solid transparent",
                    color: mode === m.id ? "#f472b6" : "var(--text-muted)",
                  }}
                >
                  <span className="text-lg">{m.icon}</span>
                  <div>
                    <p className="text-sm font-medium">{m.label}</p>
                    <p className="text-xs opacity-70">{m.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            <h3 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
              {mode === "summarize" ? "Paste Content" : "Enter Topic"}
            </h3>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === "summarize"
                  ? "Paste your document, article, or notes here..."
                  : mode === "study-plan"
                  ? "e.g. Computer Networks exam in 3 weeks, covering OSI model, TCP/IP, routing..."
                  : "Enter the topic or concept..."
              }
              rows={8}
              className="w-full px-3 py-3 rounded-xl text-sm outline-none resize-none"
              style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            />

            <button
              onClick={generate}
              disabled={loading || !input.trim()}
              className="mt-4 w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
              style={{ background: "#f472b615", border: "1px solid #f472b630", color: "#f472b6" }}
            >
              {loading ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
              {loading ? "Generating..." : `Generate ${MODES.find((m) => m.id === mode)?.label}`}
            </button>
          </div>
        </div>

        {/* Right: Output */}
        <div className="flex-1 overflow-y-auto p-6">
          {output ? (
            <div>
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-semibold" style={{ color: "#f472b6" }}>
                  {MODES.find((m) => m.id === mode)?.icon} {MODES.find((m) => m.id === mode)?.label}
                </h3>
                <button
                  onClick={() => navigator.clipboard.writeText(output)}
                  className="text-xs px-3 py-1.5 rounded-lg"
                  style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
                >
                  Copy
                </button>
              </div>
              <div className="prose-jarvis text-sm leading-relaxed">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
                {loading && <span className="cursor-blink inline-block w-0.5 h-4 ml-0.5 align-middle" style={{ background: "#f472b6" }} />}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full">
              <BookOpen size={64} className="mb-4 opacity-10" style={{ color: "var(--text-muted)" }} />
              <p className="text-sm font-medium mb-1" style={{ color: "var(--text-muted)" }}>Study Assistant Ready</p>
              <p className="text-xs text-center max-w-xs" style={{ color: "var(--text-muted)" }}>
                Select a mode, enter your content or topic, and I will help you learn faster.
              </p>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
