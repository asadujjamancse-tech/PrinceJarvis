"use client";

/**
 * useVoice — push-to-talk hook wiring AudioRecorder → Whisper STT → transcript
 *
 * State machine:
 *   idle → recording → transcribing → ready → idle
 *                   ↘ (cancel) → idle
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioRecorder } from "@/lib/voice/audio-recorder";
import { StreamingAudioPlayer } from "@/lib/voice/audio-player";

export type VoiceStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "transcribing"
  | "ready"
  | "speaking"
  | "error";

export interface UseVoiceOptions {
  /** Called with the final transcript when it's ready. */
  onTranscript?: (text: string) => void;
  /** If true, the spacebar triggers push-to-talk globally. */
  spacebarPTT?: boolean;
}

export interface UseVoiceReturn {
  status: VoiceStatus;
  transcript: string;
  error: string | null;
  voiceMode: boolean;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  cancelRecording: () => void;
  speak: (text: string) => Promise<void>;
  stopSpeaking: () => void;
  toggleVoiceMode: () => void;
  clearTranscript: () => void;
}

export function useVoice(options: UseVoiceOptions = {}): UseVoiceReturn {
  const { onTranscript, spacebarPTT = true } = options;

  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [voiceMode, setVoiceMode] = useState(false);

  const recorderRef = useRef<AudioRecorder>(new AudioRecorder());
  const playerRef = useRef<StreamingAudioPlayer>(new StreamingAudioPlayer());
  const spaceHeld = useRef(false);

  // ── Push-to-talk via spacebar ─────────────────────────────────────────────

  useEffect(() => {
    if (!spacebarPTT) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Only trigger when focus is NOT on a text input / textarea
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement).isContentEditable) return;
      if (e.code !== "Space" || spaceHeld.current) return;
      e.preventDefault();
      spaceHeld.current = true;
      startRecording();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space" || !spaceHeld.current) return;
      spaceHeld.current = false;
      stopRecording();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spacebarPTT]);

  // ── Recording ─────────────────────────────────────────────────────────────

  const startRecording = useCallback(async () => {
    if (status === "recording" || status === "transcribing") return;
    setError(null);
    setTranscript("");
    setStatus("requesting");
    try {
      await recorderRef.current.start();
      setStatus("recording");
    } catch (err) {
      setError("Microphone access denied");
      setStatus("error");
    }
  }, [status]);

  const stopRecording = useCallback(async () => {
    if (!recorderRef.current.isRecording) return;
    setStatus("transcribing");

    let blob: Blob;
    try {
      blob = await recorderRef.current.stop();
    } catch {
      setError("Recording failed");
      setStatus("error");
      return;
    }

    if (blob.size < 500) {
      // Too short — likely silence
      setStatus("idle");
      return;
    }

    // ── Send to Whisper ─────────────────────────────────────────────────────
    const form = new FormData();
    form.append("audio", blob, "recording.webm");

    try {
      const res = await fetch("/api/voice/transcribe", { method: "POST", body: form });
      if (!res.ok || !res.body) {
        throw new Error("Transcription failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        // SSE lines: "data: <text>\n\n"
        for (const line of chunk.split("\n")) {
          if (!line.startsWith("data: ")) continue;
          const text = line.slice(6).trim();
          if (text === "[DONE]") continue;
          accumulated += (accumulated ? " " : "") + text;
          setTranscript(accumulated);
        }
      }

      setStatus("ready");
      if (accumulated) onTranscript?.(accumulated);
    } catch (err) {
      setError("Transcription error");
      setStatus("error");
    }
  }, [onTranscript]);

  const cancelRecording = useCallback(() => {
    recorderRef.current.cancel();
    setStatus("idle");
    setTranscript("");
  }, []);

  // ── TTS ───────────────────────────────────────────────────────────────────

  const speak = useCallback(async (text: string) => {
    if (!text.trim()) return;
    setStatus("speaking");
    try {
      await playerRef.current.speak(text);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setError("TTS playback error");
        setStatus("error");
        return;
      }
    }
    setStatus("idle");
  }, []);

  const stopSpeaking = useCallback(() => {
    playerRef.current.stop();
    if (status === "speaking") setStatus("idle");
  }, [status]);

  const toggleVoiceMode = useCallback(() => setVoiceMode((v) => !v), []);
  const clearTranscript = useCallback(() => setTranscript(""), []);

  return {
    status,
    transcript,
    error,
    voiceMode,
    startRecording,
    stopRecording,
    cancelRecording,
    speak,
    stopSpeaking,
    toggleVoiceMode,
    clearTranscript,
  };
}
