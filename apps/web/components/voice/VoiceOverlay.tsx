"use client";

/**
 * Full-screen overlay shown while voice recording / transcription is active.
 * Renders animated waveform bars and live transcript.
 */

import { useEffect, useRef } from "react";
import type { VoiceStatus } from "@/hooks/useVoice";

interface VoiceOverlayProps {
  status: VoiceStatus;
  transcript: string;
  onCancel: () => void;
}

const BAR_COUNT = 20;

export default function VoiceOverlay({ status, transcript, onCancel }: VoiceOverlayProps) {
  const visible = status === "recording" || status === "transcribing";
  const barsRef = useRef<HTMLDivElement[]>([]);

  // Animate waveform bars while recording
  useEffect(() => {
    if (status !== "recording") {
      barsRef.current.forEach((b) => b && (b.style.height = "4px"));
      return;
    }

    const animate = () => {
      barsRef.current.forEach((bar) => {
        if (!bar) return;
        const h = 4 + Math.random() * 28;
        bar.style.height = `${h}px`;
      });
    };

    const id = setInterval(animate, 80);
    return () => clearInterval(id);
  }, [status]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6"
      style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }}
    >
      {/* Waveform */}
      <div className="flex items-center gap-1 h-10">
        {Array.from({ length: BAR_COUNT }).map((_, i) => (
          <div
            key={i}
            ref={(el) => { if (el) barsRef.current[i] = el; }}
            className="rounded-full transition-all"
            style={{
              width: "3px",
              height: "4px",
              background: "var(--accent)",
              transitionDuration: "80ms",
            }}
          />
        ))}
      </div>

      {/* Status text */}
      <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        {status === "recording" ? "Listening…" : "Transcribing…"}
      </p>

      {/* Live transcript */}
      {transcript && (
        <p
          className="max-w-md text-center text-sm px-4 py-2 rounded-xl"
          style={{
            background: "var(--bg-secondary)",
            color: "var(--text-secondary)",
            border: "1px solid var(--border)",
          }}
        >
          {transcript}
        </p>
      )}

      {/* Cancel */}
      {status === "recording" && (
        <button
          onClick={onCancel}
          className="text-xs mt-2 opacity-60 hover:opacity-100 transition-opacity"
          style={{ color: "var(--text-muted)" }}
        >
          Press Esc or click to cancel
        </button>
      )}
    </div>
  );
}
