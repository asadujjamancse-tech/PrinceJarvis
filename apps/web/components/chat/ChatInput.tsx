"use client";

import { useState, useRef, useCallback } from "react";
import { Send, Paperclip, Mic, Square, FileText, Image, Languages, AudioLines } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatInputProps {
  onSend: (message: string, files?: File[]) => void;
  onStop?: () => void;
  isStreaming?: boolean;
  disabled?: boolean;
  placeholder?: string;
}

const QUICK_ACTIONS = [
  { icon: FileText,    label: "Chat Files",   description: "Attach & discuss files"  },
  { icon: Image,       label: "Images",        description: "Send or generate images" },
  { icon: Languages,   label: "Translate",     description: "Translate any text"      },
  { icon: AudioLines,  label: "Audio Chat",    description: "Voice conversation"      },
];

export default function ChatInput({
  onSend, onStop, isStreaming, disabled,
  placeholder = "Ask Jarvis anything…",
}: ChatInputProps) {
  const [input, setInput]   = useState("");
  const [files, setFiles]   = useState<File[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef     = useRef<HTMLInputElement>(null);

  const adjustHeight = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
  };

  const handleSend = useCallback(() => {
    if (!input.trim() && files.length === 0) return;
    onSend(input.trim(), files);
    setInput("");
    setFiles([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  }, [input, files, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) onStop?.();
      else handleSend();
    }
  };

  const canSend = !isStreaming && (input.trim().length > 0 || files.length > 0);

  return (
    <div className="px-4 py-3 flex flex-col gap-3">
      {/* Quick action chips — only show when empty */}
      {!input && !isStreaming && files.length === 0 && (
        <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-hide">
          {QUICK_ACTIONS.map(({ icon: Icon, label }) => (
            <button key={label} className="quick-chip flex-shrink-0">
              <Icon size={18} style={{ color: "var(--accent)" }} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Attached files */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <div
              key={i}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-[10px]"
              style={{
                background: "var(--bg-tertiary)",
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              <FileText size={12} style={{ color: "var(--accent)" }} />
              <span className="max-w-[120px] truncate">{f.name}</span>
              <button
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="ml-1 opacity-60 hover:opacity-100"
                style={{ color: "var(--text-muted)" }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input row */}
      <div
        className="flex items-end gap-2 rounded-[18px] px-3 py-2.5 chat-input transition-all"
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          boxShadow: "var(--shadow-sm)",
        }}
      >
        {/* Hidden file input */}
        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => setFiles([...files, ...Array.from(e.target.files || [])])}
        />

        {/* Attach */}
        <button
          onClick={() => fileRef.current?.click()}
          title="Attach files"
          className="flex-shrink-0 p-1.5 rounded-[10px] transition-all hover:opacity-80"
          style={{ color: "var(--text-muted)" }}
        >
          <Paperclip size={17} strokeWidth={1.8} />
        </button>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => { setInput(e.target.value); adjustHeight(); }}
          onKeyDown={handleKeyDown}
          placeholder={isStreaming ? "Generating…" : placeholder}
          rows={1}
          disabled={disabled || isStreaming}
          className="flex-1 bg-transparent resize-none outline-none text-sm leading-relaxed py-1"
          style={{ color: "var(--text-primary)", caretColor: "var(--accent)" }}
        />

        {/* Voice */}
        <button
          title="Voice input"
          className="flex-shrink-0 p-1.5 rounded-[10px] transition-all hover:opacity-80"
          style={{ color: "var(--text-muted)" }}
        >
          <Mic size={17} strokeWidth={1.8} />
        </button>

        {/* Send / Stop */}
        <button
          onClick={isStreaming ? onStop : handleSend}
          disabled={!isStreaming && !canSend}
          title={isStreaming ? "Stop generation" : "Send"}
          className={cn(
            "flex-shrink-0 w-8 h-8 rounded-[10px] flex items-center justify-center transition-all",
            (isStreaming || canSend) ? "hover:opacity-80 active:scale-95" : "opacity-30 cursor-not-allowed"
          )}
          style={
            isStreaming
              ? { background: "rgba(244,63,94,0.15)", border: "1px solid rgba(244,63,94,0.3)", color: "var(--accent-red)" }
              : {
                  background: canSend
                    ? "linear-gradient(135deg, var(--accent), var(--accent-2))"
                    : "var(--bg-tertiary)",
                  color: canSend ? "#fff" : "var(--text-muted)",
                  boxShadow: canSend ? "0 2px 8px var(--accent-glow)" : "none",
                }
          }
        >
          {isStreaming ? <Square size={13} strokeWidth={2.5} /> : <Send size={13} strokeWidth={2.5} />}
        </button>
      </div>

      {/* Hint */}
      <p className="text-center" style={{ color: "var(--text-muted)", fontSize: "0.65rem" }}>
        <kbd
          className="px-1.5 py-0.5 rounded-md text-xs"
          style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
        >
          Enter
        </kbd>
        {" "}to send{"  ·  "}
        <kbd
          className="px-1.5 py-0.5 rounded-md text-xs"
          style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}
        >
          Shift+Enter
        </kbd>
        {" "}for new line
      </p>
    </div>
  );
}
