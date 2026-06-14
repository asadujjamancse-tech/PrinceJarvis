"use client";

/**
 * Image Generation — /images
 *
 * txt2img via Pollinations AI (free, no API key required).
 * Left panel: generation controls  |  Right: result + gallery
 */

import { useState, useEffect, useRef, useCallback } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import {
  Image as ImageIcon, Wand2, Download, Trash2,
  RefreshCw, Sliders, Copy, Edit3, RotateCcw,
  StopCircle, CheckCircle, AlertCircle, Sparkles,
} from "lucide-react";
import { IMAGE_MODELS } from "@/lib/imageGen/models";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GenParams {
  prompt:    string;
  negPrompt: string;
  steps:     number;
  cfgScale:  number;
  width:     number;
  height:    number;
  seed:      number;
  model:     string;
  sampler:   string;
}

interface GeneratedImage {
  id:        string;
  prompt:    string;
  negPrompt: string;
  model:     string | null;
  sampler:   string | null;
  steps:     number;
  cfgScale:  number;
  width:     number;
  height:    number;
  seed:      number | null;
  mode:      string;
  denoise:   number | null;
  createdAt: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SIZES = [256, 384, 512, 640, 768, 896, 1024];

const SAMPLERS = ["k_euler_a", "k_euler", "k_dpm_2", "k_dpm_2_a", "k_dpmpp_2m", "DDIM"];

const DEFAULT_PARAMS: GenParams = {
  prompt:    "",
  negPrompt: "blurry, low quality, watermark, text, ugly, deformed",
  steps:     20,
  cfgScale:  7,
  width:     512,
  height:    512,
  seed:      -1,
  model:     "stable_diffusion",
  sampler:   "k_euler_a",
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ImagesPage() {
  const [params, setParams]           = useState<GenParams>(DEFAULT_PARAMS);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress]       = useState(0);
  const [currentImage, setCurrentImage] = useState<GeneratedImage | null>(null);
  const [gallery, setGallery]         = useState<GeneratedImage[]>([]);
  const [galleryTotal, setGalleryTotal] = useState(0);
  const [status, setStatus]           = useState<{ type: "error" | "success"; msg: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const progressTimerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressStartRef  = useRef<number>(0);
  const abortRef          = useRef<AbortController | null>(null);

  useEffect(() => { loadGallery(); }, []);

  // ── Gallery ───────────────────────────────────────────────────────────────

  const loadGallery = async (page = 1) => {
    const r = await fetch(`/api/images?page=${page}&limit=20`).catch(() => null);
    if (!r?.ok) return;
    const d = await r.json();
    setGallery((prev) => page === 1 ? d.images : [...prev, ...d.images]);
    setGalleryTotal(d.total);
  };

  // ── Param helper ──────────────────────────────────────────────────────────

  const set = useCallback(<K extends keyof GenParams>(key: K, val: GenParams[K]) => {
    setParams((p) => ({ ...p, [key]: val }));
  }, []);

  // ── Progress simulation ───────────────────────────────────────────────────

  const startProgress = () => {
    setProgress(0);
    progressStartRef.current = Date.now();
    if (progressTimerRef.current) clearInterval(progressTimerRef.current);

    progressTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - progressStartRef.current;
      const ratio   = Math.min(elapsed / 25_000, 1); // ramp over 25s
      const value   = 0.92 * (1 - Math.pow(1 - ratio, 3)); // ease-out
      setProgress(value);
    }, 200);
  };

  const finishProgress = () => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setProgress(1);
  };

  // ── Generation ────────────────────────────────────────────────────────────

  const generate = async () => {
    if (isGenerating) return;
    if (!params.prompt.trim()) {
      setStatus({ type: "error", msg: "Prompt is required" });
      return;
    }

    setStatus(null);
    setIsGenerating(true);
    startProgress();

    abortRef.current = new AbortController();

    try {
      const r = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt:    params.prompt,
          negPrompt: params.negPrompt,
          steps:     params.steps,
          cfgScale:  params.cfgScale,
          width:     params.width,
          height:    params.height,
          seed:      params.seed,
          model:     params.model,
          sampler:   params.sampler,
        }),
        signal: abortRef.current.signal,
      });

      const data = await r.json();

      if (!r.ok) {
        setStatus({ type: "error", msg: data.error ?? "Generation failed" });
      } else {
        setCurrentImage(data.image);
        setStatus({ type: "success", msg: "Image generated!" });
        loadGallery();
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        setStatus({ type: "error", msg: err instanceof Error ? err.message : "Network error" });
      }
    } finally {
      finishProgress();
      setIsGenerating(false);
      abortRef.current = null;
    }
  };

  const cancelGeneration = () => {
    abortRef.current?.abort();
    if (progressTimerRef.current) clearInterval(progressTimerRef.current);
    setIsGenerating(false);
    setProgress(0);
    setStatus({ type: "error", msg: "Generation cancelled" });
  };

  // ── Gallery actions ───────────────────────────────────────────────────────

  const deleteImage = async (id: string) => {
    const r = await fetch(`/api/images/${id}`, { method: "DELETE" });
    if (r.ok) {
      setGallery((prev) => prev.filter((img) => img.id !== id));
      if (currentImage?.id === id) setCurrentImage(null);
      setDeleteConfirm(null);
    }
  };

  const loadIntoEditor = (img: GeneratedImage) => {
    setParams((p) => ({
      ...p,
      prompt:    img.prompt,
      negPrompt: img.negPrompt,
      steps:     img.steps,
      cfgScale:  img.cfgScale,
      width:     img.width,
      height:    img.height,
      seed:      img.seed ?? -1,
      model:     img.model ?? p.model,
      sampler:   img.sampler ?? p.sampler,
    }));
    setCurrentImage(img);
  };

  const downloadImage = (id: string) => {
    const a = document.createElement("a");
    a.href = `/api/images/${id}/file`;
    a.download = `jarvis-${id}.jpg`;
    a.click();
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  const resultUrl = currentImage ? `/api/images/${currentImage.id}/file` : null;

  return (
    <AppShell>
      <Header
        title="Image Generation"
        subtitle="Powered by Stable Horde — free community GPUs, no account required"
      />

      <div className="flex-1 flex min-h-0 overflow-hidden">

        {/* ── Left: Controls ─────────────────────────────────────────── */}
        <aside
          className="flex-shrink-0 flex flex-col overflow-y-auto p-4 gap-4"
          style={{ width: 320, background: "var(--bg-secondary)", borderRight: "1px solid var(--border)" }}
        >
          {/* Model picker */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Model
            </label>
            <select
              value={params.model}
              onChange={(e) => set("model", e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            >
              {IMAGE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>

          {/* Sampler */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Sampler
            </label>
            <select
              value={params.sampler}
              onChange={(e) => set("sampler", e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            >
              {SAMPLERS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* Prompt */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Prompt
            </label>
            <textarea
              value={params.prompt}
              onChange={(e) => set("prompt", e.target.value)}
              placeholder="A stunning portrait of…"
              rows={4}
              onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); }}
              className="w-full rounded-lg px-3 py-2 text-sm resize-none"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>⌘+Enter to generate</p>
          </div>

          {/* Negative prompt */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Negative Prompt
            </label>
            <textarea
              value={params.negPrompt}
              onChange={(e) => set("negPrompt", e.target.value)}
              rows={2}
              className="w-full rounded-lg px-3 py-2 text-sm resize-none"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
            />
          </div>

          {/* Width / Height */}
          <div className="grid grid-cols-2 gap-2">
            {(["width", "height"] as const).map((dim) => (
              <div key={dim}>
                <label className="block text-xs font-medium mb-1 capitalize" style={{ color: "var(--text-muted)" }}>
                  {dim}
                </label>
                <select
                  value={params[dim]}
                  onChange={(e) => set(dim, Number(e.target.value))}
                  className="w-full rounded-lg px-2 py-1.5 text-sm"
                  style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
                >
                  {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            ))}
          </div>

          {/* Seed */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Seed (-1 = random)
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                value={params.seed}
                onChange={(e) => set("seed", parseInt(e.target.value) || -1)}
                className="flex-1 rounded-lg px-3 py-1.5 text-sm"
                style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-primary)" }}
              />
              <button
                onClick={() => set("seed", -1)}
                title="Randomize"
                className="px-2 rounded-lg"
                style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          {/* Steps */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              Steps: {params.steps}
            </label>
            <input type="range" min={10} max={50} step={1} value={params.steps}
              onChange={(e) => set("steps", parseInt(e.target.value))}
              className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
              style={{ accentColor: "var(--accent)" }}
            />
          </div>

          {/* CFG Scale */}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: "var(--text-muted)" }}>
              CFG Scale: {params.cfgScale}
            </label>
            <input type="range" min={1} max={20} step={0.5} value={params.cfgScale}
              onChange={(e) => set("cfgScale", parseFloat(e.target.value))}
              className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
              style={{ accentColor: "var(--accent)" }}
            />
          </div>

          {/* Generate / Cancel button */}
          <button
            onClick={isGenerating ? cancelGeneration : generate}
            className="w-full py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-all"
            style={{
              background: isGenerating
                ? "#f43f5e20"
                : "linear-gradient(135deg, var(--accent), var(--accent-2, var(--accent)))",
              border: isGenerating ? "1px solid #f43f5e40" : "none",
              color: isGenerating ? "#f43f5e" : "#fff",
            }}
          >
            {isGenerating ? (
              <><StopCircle size={16} /> Cancel</>
            ) : (
              <><Wand2 size={16} /> Generate</>
            )}
          </button>

          {/* Status */}
          {status && (
            <div
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs"
              style={{
                background: status.type === "error" ? "#f43f5e15" : "#34d39915",
                border:     `1px solid ${status.type === "error" ? "#f43f5e40" : "#34d39940"}`,
                color:      status.type === "error" ? "#f43f5e"   : "#34d399",
              }}
            >
              {status.type === "error" ? <AlertCircle size={13} /> : <CheckCircle size={13} />}
              {status.msg}
            </div>
          )}

          {/* Free badge */}
          <div
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs"
            style={{ background: "var(--accent-soft)", border: "1px solid var(--accent-glow)", color: "var(--accent)" }}
          >
            <Sparkles size={12} />
            Free · No API key · Stable Horde community GPUs
          </div>
        </aside>

        {/* ── Right: Result + Gallery ─────────────────────────────────── */}
        <main className="flex-1 flex flex-col min-h-0 overflow-y-auto p-6 gap-6">

          {/* Progress + current result */}
          <div
            className="rounded-2xl overflow-hidden flex-shrink-0"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}
          >
            {/* Progress bar */}
            {isGenerating && (
              <div className="px-5 pt-4 pb-2">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium flex items-center gap-2" style={{ color: "var(--accent)" }}>
                    <RefreshCw size={12} className="animate-spin" />
                    Generating image…
                  </span>
                  <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {Math.round(progress * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-elevated)" }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.round(progress * 100)}%`,
                      background: "linear-gradient(90deg, var(--accent), var(--accent-2, var(--accent)))",
                    }}
                  />
                </div>
              </div>
            )}

            {/* Image display */}
            <div
              className="flex items-center justify-center"
              style={{ minHeight: 300, background: "var(--bg-primary)", borderTop: isGenerating ? "1px solid var(--border)" : undefined }}
            >
              {isGenerating ? (
                <div className="flex flex-col items-center gap-3" style={{ color: "var(--text-muted)" }}>
                  <div
                    className="w-12 h-12 rounded-full animate-pulse"
                    style={{ background: "var(--accent-soft)", border: "2px solid var(--accent-glow)" }}
                  />
                  <span className="text-sm">Generating with {IMAGE_MODELS.find(m => m.id === params.model)?.name ?? params.model}…</span>
                  <span className="text-xs opacity-60">Usually 15–60 seconds via community GPUs</span>
                </div>
              ) : resultUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resultUrl}
                  alt={currentImage?.prompt}
                  className="max-w-full max-h-[60vh] object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-3" style={{ color: "var(--text-muted)" }}>
                  <ImageIcon size={40} strokeWidth={1} />
                  <span className="text-sm">Your generated image will appear here</span>
                </div>
              )}
            </div>

            {/* Image actions + metadata */}
            {currentImage && !isGenerating && (
              <div className="px-5 py-4 flex items-start gap-4 flex-wrap">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>
                    {currentImage.prompt}
                  </p>
                  <p className="text-xs mt-1 flex gap-3 flex-wrap" style={{ color: "var(--text-muted)" }}>
                    <span>{currentImage.width}×{currentImage.height}</span>
                    {currentImage.model && <span>{currentImage.model}</span>}
                    {currentImage.seed !== null && <span>Seed {currentImage.seed}</span>}
                  </p>
                </div>
                <div className="flex gap-2 flex-shrink-0">
                  <ActionBtn title="Copy prompt" icon={<Copy size={14} />} onClick={() => navigator.clipboard.writeText(currentImage.prompt)} />
                  <ActionBtn title="Load params" icon={<Sliders size={14} />} onClick={() => loadIntoEditor(currentImage)} />
                  <ActionBtn title="Download"    icon={<Download size={14} />} onClick={() => downloadImage(currentImage.id)} />
                  <ActionBtn title="Delete" icon={<Trash2 size={14} />} danger onClick={() => setDeleteConfirm(currentImage.id)} />
                </div>
              </div>
            )}
          </div>

          {/* Gallery */}
          {gallery.length > 0 && (
            <div>
              <h3
                className="text-xs font-semibold uppercase tracking-wider mb-3 flex items-center gap-2"
                style={{ color: "var(--text-muted)" }}
              >
                <ImageIcon size={12} />
                Gallery ({galleryTotal} images)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                {gallery.map((img) => (
                  <GalleryCard
                    key={img.id}
                    image={img}
                    active={currentImage?.id === img.id}
                    onSelect={() => setCurrentImage(img)}
                    onDelete={() => setDeleteConfirm(img.id)}
                    onLoadParams={() => loadIntoEditor(img)}
                    onDownload={() => downloadImage(img.id)}
                  />
                ))}
              </div>
              {gallery.length < galleryTotal && (
                <button
                  onClick={() => loadGallery(Math.ceil(gallery.length / 20) + 1)}
                  className="mt-4 w-full py-2 rounded-xl text-sm"
                  style={{ background: "var(--bg-elevated)", color: "var(--text-muted)", border: "1px solid var(--border)" }}
                >
                  Load more
                </button>
              )}
            </div>
          )}

          {gallery.length === 0 && !isGenerating && (
            <div
              className="flex-1 flex flex-col items-center justify-center rounded-2xl py-16"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
            >
              <Wand2 size={36} strokeWidth={1} className="mb-3" />
              <p className="text-sm">Write a prompt and click Generate to start</p>
              <p className="text-xs mt-1 opacity-60">Try: "a futuristic city at night, cyberpunk, neon lights"</p>
            </div>
          )}
        </main>
      </div>

      {/* Delete confirmation modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.7)" }}
          onClick={() => setDeleteConfirm(null)}
        >
          <div
            className="rounded-2xl p-6 w-80"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-4">
              <Trash2 size={18} style={{ color: "#f43f5e" }} />
              <h3 className="font-semibold" style={{ color: "var(--text-primary)" }}>Delete image?</h3>
            </div>
            <p className="text-sm mb-5" style={{ color: "var(--text-muted)" }}>
              This removes the image file and record permanently.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-2 rounded-xl text-sm"
                style={{ background: "var(--bg-elevated)", color: "var(--text-secondary)", border: "1px solid var(--border)" }}
              >
                Cancel
              </button>
              <button
                onClick={() => deleteImage(deleteConfirm)}
                className="flex-1 py-2 rounded-xl text-sm font-medium"
                style={{ background: "#f43f5e20", color: "#f43f5e", border: "1px solid #f43f5e40" }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function ActionBtn({ title, icon, onClick, danger = false }: {
  title:   string;
  icon:    React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="p-2 rounded-lg transition-colors"
      style={{
        background: danger ? "#f43f5e15" : "var(--bg-elevated)",
        color:      danger ? "#f43f5e"   : "var(--text-muted)",
        border:     `1px solid ${danger ? "#f43f5e30" : "var(--border)"}`,
      }}
    >
      {icon}
    </button>
  );
}

function GalleryCard({ image, active, onSelect, onDelete, onLoadParams, onDownload }: {
  image:        GeneratedImage;
  active:       boolean;
  onSelect:     () => void;
  onDelete:     () => void;
  onLoadParams: () => void;
  onDownload:   () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="relative rounded-xl overflow-hidden cursor-pointer"
      style={{
        aspectRatio: "1",
        border:      active ? "2px solid var(--accent)" : "1px solid var(--border)",
        background:  "var(--bg-elevated)",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onSelect}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/images/${image.id}/file`}
        alt={image.prompt}
        className="w-full h-full object-cover"
        loading="lazy"
      />

      {hovered && (
        <div className="absolute inset-0 flex flex-col justify-between p-2" style={{ background: "rgba(0,0,0,0.75)" }}>
          <p className="text-xs leading-tight line-clamp-2" style={{ color: "#fff" }}>{image.prompt}</p>
          <div className="flex gap-1 justify-end">
            <MiniBtn title="Load params" icon={<Edit3 size={11} />}   onClick={(e) => { e.stopPropagation(); onLoadParams(); }} />
            <MiniBtn title="Download"    icon={<Download size={11} />} onClick={(e) => { e.stopPropagation(); onDownload(); }} />
            <MiniBtn title="Delete"      icon={<Trash2 size={11} />}   danger onClick={(e) => { e.stopPropagation(); onDelete(); }} />
          </div>
        </div>
      )}

      {image.model && (
        <div
          className="absolute top-1 left-1 text-xs px-1.5 py-0.5 rounded"
          style={{ background: "var(--accent)", color: "#fff", fontSize: 9 }}
        >
          {image.model}
        </div>
      )}
    </div>
  );
}

function MiniBtn({ title, icon, onClick, danger = false }: {
  title:   string;
  icon:    React.ReactNode;
  onClick: (e: React.MouseEvent) => void;
  danger?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      className="p-1 rounded"
      style={{ background: danger ? "#f43f5e30" : "rgba(255,255,255,0.15)", color: danger ? "#f43f5e" : "#fff" }}
    >
      {icon}
    </button>
  );
}
