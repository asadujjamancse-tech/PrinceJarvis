"use client";

import { Wifi, Cpu } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import VoiceButton from "@/components/voice/VoiceButton";
import VoiceOverlay from "@/components/voice/VoiceOverlay";
import { useVoice } from "@/hooks/useVoice";

interface HeaderProps {
  title: string;
  subtitle?: string;
  /** Called when push-to-talk produces a transcript to insert into the chat input */
  onTranscript?: (text: string) => void;
}

export default function Header({ title, subtitle, onTranscript }: HeaderProps) {
  const [time, setTime]   = useState("");
  const [model, setModel] = useState("qwen3:8b");

  const voice = useVoice({
    onTranscript: useCallback((t: string) => onTranscript?.(t), [onTranscript]),
    spacebarPTT: true,
  });

  useEffect(() => {
    const tick = () =>
      setTime(new Date().toLocaleTimeString("en-AU", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data: Record<string, string>) => {
        if (data.OLLAMA_MODEL) setModel(data.OLLAMA_MODEL);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      <header
        className="flex items-center justify-between px-5 py-3 flex-shrink-0"
        style={{
          background: "var(--bg-secondary)",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div>
          <h1 className="text-sm font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Model badge */}
          <div
            className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full font-mono"
            style={{
              background: "var(--accent-soft)",
              border: "1px solid var(--accent-glow)",
              color: "var(--accent)",
            }}
          >
            <Cpu size={11} strokeWidth={2} />
            {model}
          </div>

          {/* Clock */}
          <span className="text-xs font-mono" style={{ color: "var(--text-muted)" }}>{time}</span>

          {/* Online indicator */}
          <div className="flex items-center gap-1" style={{ color: "var(--accent-green)" }}>
            <Wifi size={13} strokeWidth={2} />
            <span className="text-xs font-medium">online</span>
          </div>

          {/* Push-to-talk voice button — controlled by the single useVoice instance above */}
          <VoiceButton
            status={voice.status}
            transcript={voice.transcript}
            onPointerStart={voice.startRecording}
            onPointerEnd={voice.stopRecording}
            onCancel={voice.cancelRecording}
          />
        </div>
      </header>

      {/* Full-screen recording overlay (portals over everything) */}
      <VoiceOverlay
        status={voice.status}
        transcript={voice.transcript}
        onCancel={voice.cancelRecording}
      />
    </>
  );
}
