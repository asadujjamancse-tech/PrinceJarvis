"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Zap, Copy, Check, GitBranch } from "lucide-react";
import { useState } from "react";
import { formatDate } from "@/lib/utils";

interface Message {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string;
  model?: string;
  tokens?: number;
  createdAt: Date | string;
}

interface MessageBubbleProps {
  message: Message;
  onBranch?: (conversationId: string, messageId: string) => void;
}

export default function MessageBubble({ message, onBranch }: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);

  if (message.role === "tool") return null;

  const isUser = message.role === "user";

  const copy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex gap-3 animate-fade-in ${isUser ? "flex-row-reverse" : "flex-row"} px-2`}>
      {/* Avatar */}
      <div className="flex-shrink-0 mt-0.5">
        {isUser ? (
          <div
            className="w-8 h-8 rounded-[10px] flex items-center justify-center text-xs font-bold text-white"
            style={{
              background: "linear-gradient(135deg, var(--accent-warm), var(--accent-red))",
              boxShadow: "0 2px 8px rgba(245,158,66,0.3)",
            }}
          >
            P
          </div>
        ) : (
          <div
            className="w-8 h-8 rounded-[10px] flex items-center justify-center"
            style={{
              background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
              boxShadow: "0 2px 8px var(--accent-glow)",
            }}
          >
            <Zap size={14} color="#fff" strokeWidth={2.5} />
          </div>
        )}
      </div>

      {/* Bubble */}
      <div className={`flex flex-col gap-1.5 max-w-[82%] ${isUser ? "items-end" : "items-start"}`}>
        {/* Sender name */}
        <p className="text-xs font-semibold px-1" style={{ color: "var(--text-muted)" }}>
          {isUser ? "Prince" : "Jarvis"}
        </p>

        <div
          className="group relative rounded-[18px] px-4 py-3 text-sm leading-relaxed"
          style={
            isUser
              ? {
                  background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
                  color: "#fff",
                  borderRadius: "18px 4px 18px 18px",
                  boxShadow: "0 4px 16px var(--accent-glow)",
                }
              : {
                  background: "var(--bg-card)",
                  border: "1px solid var(--border)",
                  color: "var(--text-primary)",
                  borderRadius: "4px 18px 18px 18px",
                  boxShadow: "var(--shadow-sm)",
                }
          }
        >
          {isUser ? (
            <p className="whitespace-pre-wrap font-medium">{message.content}</p>
          ) : (
            <div className="prose-jarvis">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {message.content}
              </ReactMarkdown>
            </div>
          )}

          {/* Hover actions */}
          <div
            className="absolute -top-3 right-2 opacity-0 group-hover:opacity-100 transition-all duration-150 flex gap-1"
          >
            {!isUser && onBranch && (
              <ActionButton
                title="Branch from here"
                onClick={() => onBranch(message.conversationId, message.id)}
              >
                <GitBranch size={11} style={{ color: "var(--accent)" }} />
              </ActionButton>
            )}
            <ActionButton title="Copy" onClick={copy}>
              {copied
                ? <Check size={11} style={{ color: "var(--accent-green)" }} />
                : <Copy size={11} style={{ color: "var(--text-muted)" }} />
              }
            </ActionButton>
          </div>
        </div>

        {/* Meta row */}
        <div className="flex items-center gap-1.5 px-1" style={{ color: "var(--text-muted)" }}>
          <span style={{ fontSize: "0.65rem" }}>{formatDate(message.createdAt)}</span>
          {message.model && (
            <>
              <span style={{ fontSize: "0.65rem" }}>·</span>
              <span
                className="px-1.5 py-0.5 rounded-full font-mono"
                style={{
                  fontSize: "0.6rem",
                  background: "var(--accent-soft)",
                  color: "var(--accent)",
                  border: "1px solid var(--accent-glow)",
                }}
              >
                {message.model}
              </span>
            </>
          )}
          {message.tokens && (
            <>
              <span style={{ fontSize: "0.65rem" }}>·</span>
              <span style={{ fontSize: "0.65rem" }}>{message.tokens} tok</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ActionButton({ children, onClick, title }: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="w-6 h-6 rounded-lg flex items-center justify-center transition-all hover:scale-110"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      {children}
    </button>
  );
}
