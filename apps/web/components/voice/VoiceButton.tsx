"use client";

/**
 * Push-to-talk button — controlled component.
 * Receives voice state from the parent's useVoice() instance.
 * Hold to record, release to transcribe.
 */

import { useRef } from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";
import type { VoiceStatus } from "@/hooks/useVoice";

interface VoiceButtonProps {
  status: VoiceStatus;
  transcript: string;
  onPointerStart: () => void;
  onPointerEnd: () => void;
  onCancel: () => void;
  className?: string;
}

const LABELS: Record<VoiceStatus, string> = {
  idle: "Hold to speak (Space)",
  requesting: "Requesting mic…",
  recording: "Recording… release to send",
  transcribing: "Transcribing…",
  ready: "Transcription ready",
  speaking: "Speaking…",
  error: "Voice error",
};

export default function VoiceButton({
  status,
  transcript,
  onPointerStart,
  onPointerEnd,
  onCancel,
  className = "",
}: VoiceButtonProps) {
  const isRecording = status === "recording";
  const isBusy = status === "requesting" || status === "transcribing";
  const isActive = isRecording || isBusy;

  const btnRef = useRef<HTMLButtonElement>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    btnRef.current?.setPointerCapture(e.pointerId);
    onPointerStart();
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    e.preventDefault();
    btnRef.current?.releasePointerCapture(e.pointerId);
    onPointerEnd();
  };

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      <button
        ref={btnRef}
        aria-label={LABELS[status]}
        title={LABELS[status]}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={onCancel}
        onContextMenu={(e) => e.preventDefault()}
        className="relative p-1.5 rounded-[10px] transition-all select-none touch-none"
        style={{
          background: isActive ? "var(--accent-soft)" : "var(--bg-tertiary)",
          border: `1px solid ${isActive ? "var(--accent-glow)" : "var(--border)"}`,
          color: isActive ? "var(--accent)" : "var(--text-muted)",
          cursor: isBusy ? "wait" : "pointer",
        }}
      >
        {isRecording && (
          <span
            className="absolute inset-0 rounded-[10px] animate-ping"
            style={{ background: "var(--accent-soft)" }}
          />
        )}
        <span className="relative z-10">
          {isBusy ? (
            <Loader2 size={15} strokeWidth={2} className="animate-spin" />
          ) : isRecording ? (
            <Mic size={15} strokeWidth={2} />
          ) : (
            <MicOff size={15} strokeWidth={1.8} />
          )}
        </span>
      </button>

      {/* Floating live transcript preview above button */}
      {transcript && (
        <span
          className="absolute bottom-full mb-2 max-w-xs text-xs px-2 py-1 rounded-lg truncate whitespace-nowrap"
          style={{
            background: "var(--bg-secondary)",
            border: "1px solid var(--border)",
            color: "var(--text-secondary)",
          }}
        >
          {transcript}
        </span>
      )}
    </div>
  );
}
