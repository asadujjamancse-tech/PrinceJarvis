"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Zap, Brain, ChevronDown, ChevronRight, ListChecks } from "lucide-react";

interface PlanStep {
  step: number;
  action: string;
  tool?: string;
}

interface StreamingMessageProps {
  content: string;
  thinkingContent?: string;
  planSteps?: PlanStep[];
  streamStartTime?: number | null;
}

export default function StreamingMessage({
  content, thinkingContent, planSteps, streamStartTime,
}: StreamingMessageProps) {
  const [thinkingExpanded, setThinkingExpanded] = useState(false);
  const [planExpanded,     setPlanExpanded]     = useState(true);
  const [tokensPerSec,     setTokensPerSec]     = useState(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isThinking = !content && !!thinkingContent;

  // Generation speed — update every 500 ms
  useEffect(() => {
    if (!streamStartTime) { setTokensPerSec(0); return; }
    const compute = () => {
      const elapsedSec = (Date.now() - streamStartTime) / 1000;
      if (elapsedSec < 0.5) return;
      setTokensPerSec(Math.round((content.length / 4) / elapsedSec));
    };
    compute();
    tickRef.current = setInterval(compute, 500);
    return () => { if (tickRef.current) clearInterval(tickRef.current); };
  }, [streamStartTime, content]);

  return (
    <div className="flex gap-3 animate-fade-in px-2">
      {/* Avatar */}
      <div className="flex-shrink-0 mt-0.5">
        <div
          className="w-8 h-8 rounded-[10px] flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
            boxShadow: "0 2px 8px var(--accent-glow)",
          }}
        >
          {isThinking
            ? <Brain size={14} color="#fff" strokeWidth={2} className="animate-pulse" />
            : <Zap   size={14} color="#fff" strokeWidth={2.5} className="animate-pulse" />
          }
        </div>
      </div>

      <div className="flex flex-col gap-2 max-w-[82%]">
        {/* Sender label */}
        <p className="text-xs font-semibold px-1" style={{ color: "var(--text-muted)" }}>Jarvis</p>

        {/* Plan steps */}
        {planSteps && planSteps.length > 1 && (
          <div
            className="rounded-[16px] px-3.5 py-2.5"
            style={{ background: "var(--accent-soft)", border: "1px solid var(--accent-glow)" }}
          >
            <button
              onClick={() => setPlanExpanded((v) => !v)}
              className="flex items-center gap-2 text-xs w-full mb-1.5 font-semibold"
              style={{ color: "var(--accent)" }}
            >
              {planExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              <ListChecks size={12} />
              Plan · {planSteps.length} steps
            </button>
            {planExpanded && (
              <ol className="space-y-1.5">
                {planSteps.map((s) => (
                  <li key={s.step} className="text-xs flex gap-2" style={{ color: "var(--text-secondary)" }}>
                    <span className="font-mono font-bold" style={{ color: "var(--accent)", minWidth: "1rem" }}>{s.step}.</span>
                    <span>
                      {s.action}
                      {s.tool && <span style={{ color: "var(--text-muted)" }}> ({s.tool})</span>}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Thinking toggle */}
        {thinkingContent && (
          <button
            onClick={() => setThinkingExpanded((v) => !v)}
            className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-[10px] w-fit font-medium transition-all hover:opacity-80"
            style={{
              background: "var(--bg-tertiary)",
              color: "var(--text-muted)",
              border: "1px solid var(--border)",
            }}
          >
            {thinkingExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            <Brain size={11} />
            {isThinking ? "Thinking…" : "Thought process"}
          </button>
        )}

        {thinkingExpanded && thinkingContent && (
          <div
            className="rounded-[16px] px-4 py-3 text-xs leading-relaxed font-mono max-h-52 overflow-y-auto"
            style={{
              background: "var(--bg-tertiary)",
              color: "var(--text-muted)",
              border: "1px solid var(--border)",
            }}
          >
            {thinkingContent}
          </div>
        )}

        {/* Main bubble */}
        <div
          className="rounded-[4px_18px_18px_18px] px-4 py-3 text-sm leading-relaxed"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            color: "var(--text-primary)",
            boxShadow: "var(--shadow-sm)",
          }}
        >
          {content ? (
            <div className="prose-jarvis">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
              <span
                className="cursor-blink inline-block w-0.5 h-4 ml-0.5 align-middle rounded-full"
                style={{ background: "var(--accent)" }}
              />
            </div>
          ) : (
            /* Typing indicator dots */
            <div className="flex gap-1.5 items-center py-0.5">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: "var(--accent)",
                    animation: `bounce-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
                  }}
                />
              ))}
              <span className="text-xs ml-2" style={{ color: "var(--text-muted)" }}>
                {thinkingContent ? "Thinking…" : "Connecting to Jarvis…"}
              </span>
            </div>
          )}
        </div>

        {/* Generation speed badge */}
        {content && tokensPerSec > 0 && (
          <span
            className="self-end text-xs font-mono px-2.5 py-0.5 rounded-full"
            style={{
              background: "var(--accent-soft)",
              border: "1px solid var(--accent-glow)",
              color: "var(--accent)",
              opacity: 0.8,
            }}
          >
            ~{tokensPerSec} tok/s
          </span>
        )}
      </div>
    </div>
  );
}
