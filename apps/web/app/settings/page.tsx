/**
 * Settings page — configure Jarvis at runtime.
 *
 * Settings are persisted to the database via /api/settings and hot-reloaded
 * into the server process (OLLAMA_ENDPOINT, OLLAMA_MODEL, SEARCH_API_KEY).
 * The Zustand settingsStore is also updated so in-memory state stays in sync
 * without requiring a page refresh.
 *
 * Sections:
 *   - AI Provider  — Ollama endpoint + model selection
 *   - Profile      — Name, location
 *   - Browser & Search — Brave Search API key
 */

"use client";

import { useState, useEffect } from "react";
import AppShell from "@/components/layout/AppShell";
import Header from "@/components/layout/Header";
import { useSettingsStore } from "@/stores/settingsStore";
import { Settings, Eye, EyeOff, Save, CheckCircle2, AlertTriangle } from "lucide-react";

// ─── Field definitions ────────────────────────────────────────────────────────

interface Field {
  key: string;
  label: string;
  placeholder: string;
  isSecret?: boolean;
  description?: string;
  section: string;
  options?: readonly string[];
}

const FIELDS: Field[] = [
  {
    section: "AI Provider",
    key: "OLLAMA_ENDPOINT",
    label: "Ollama Endpoint",
    placeholder: "http://localhost:11434",
    description: "Ollama server URL. Start locally with: ollama serve",
  },
  {
    section: "AI Provider",
    key: "OLLAMA_MODEL",
    label: "Model",
    placeholder: "qwen3:8b",
    description: "Active model. Pull with: ollama pull <model-name>",
    options: ["qwen3:8b", "llama3.1:8b", "deepseek-r1:8b"],
  },
  {
    section: "Profile",
    key: "USER_NAME",
    label: "Your Name",
    placeholder: "Prince",
    description: "How Jarvis addresses you.",
  },
  {
    section: "Profile",
    key: "LOCATION",
    label: "Location",
    placeholder: "Australia",
    description: "Used for location-aware features like job searches.",
  },
  {
    section: "Browser & Search",
    key: "BRAVE_SEARCH_API_KEY",
    label: "Brave Search API Key",
    placeholder: "BSA...",
    isSecret: true,
    description: "Optional. Enables real web search in chat. Get at api.search.brave.com",
  },
];

// ─── Page component ───────────────────────────────────────────────────────────

export default function SettingsPage() {
  const settingsStore = useSettingsStore();

  const [values, setValues] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Load current settings from the database on mount
  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      const res = await fetch("/api/settings");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Record<string, string> = await res.json();
      setValues(data);
    } catch (err) {
      setSaveError(`Failed to load settings: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const save = async () => {
    setSaving(true);
    setSaved(false);
    setSaveError(null);

    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }

      // Sync the in-memory Zustand store so the Header and any other
      // consumer reflects the new model without a full page reload.
      if (values.OLLAMA_MODEL && !values.OLLAMA_MODEL.includes("•")) {
        settingsStore.setAiModel(values.OLLAMA_MODEL);
      }

      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save settings. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const sections = [...new Set(FIELDS.map((f) => f.section))];

  return (
    <AppShell>
      <Header title="Settings" subtitle="Configure Jarvis to your preferences" />

      <div className="flex-1 overflow-y-auto p-6">
        {/* Save error banner */}
        {saveError && (
          <div
            className="mb-6 flex items-start gap-3 rounded-xl px-4 py-3 text-sm"
            style={{ background: "#ff3d3d15", border: "1px solid #ff3d3d40", color: "#ff3d3d" }}
          >
            <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
            <span className="flex-1">{saveError}</span>
            <button onClick={() => setSaveError(null)} className="flex-shrink-0 hover:opacity-70">
              ×
            </button>
          </div>
        )}

        {sections.map((section) => (
          <div key={section} className="mb-8">
            <h2
              className="text-sm font-semibold mb-4 flex items-center gap-2"
              style={{ color: "var(--text-muted)" }}
            >
              <Settings size={14} />
              {section.toUpperCase()}
            </h2>

            <div className="space-y-4">
              {FIELDS.filter((f) => f.section === section).map((field) => (
                <div
                  key={field.key}
                  className="rounded-xl p-5"
                  style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}
                >
                  <div className="flex justify-between mb-1">
                    <label
                      className="text-sm font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {field.label}
                    </label>
                    {values[field.key] &&
                      !values[field.key].includes("•") &&
                      !field.options && (
                        <span className="flex items-center gap-1 text-xs" style={{ color: "#34d399" }}>
                          <CheckCircle2 size={12} /> Configured
                        </span>
                      )}
                  </div>
                  {field.description && (
                    <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                      {field.description}
                    </p>
                  )}
                  <div className="relative">
                    {field.options ? (
                      <select
                        value={values[field.key] || field.options[0]}
                        onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                        className="w-full px-4 py-3 rounded-lg text-sm outline-none appearance-none cursor-pointer"
                        style={{
                          background: "var(--bg-tertiary)",
                          border: "1px solid var(--border)",
                          color: "var(--text-primary)",
                        }}
                      >
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>{opt}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.isSecret && !visible[field.key] ? "password" : "text"}
                        value={values[field.key] || ""}
                        onChange={(e) => setValues({ ...values, [field.key]: e.target.value })}
                        placeholder={field.placeholder}
                        className="w-full px-4 py-3 rounded-lg text-sm outline-none pr-10"
                        style={{
                          background: "var(--bg-tertiary)",
                          border: "1px solid var(--border)",
                          color: "var(--text-primary)",
                          fontFamily: field.isSecret ? "monospace" : "inherit",
                        }}
                      />
                    )}
                    {field.isSecret && !field.options && (
                      <button
                        onClick={() => setVisible({ ...visible, [field.key]: !visible[field.key] })}
                        className="absolute right-3 top-1/2 -translate-y-1/2"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {visible[field.key] ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* About */}
        <div className="rounded-xl p-5 mb-8" style={{ background: "var(--bg-card)", border: "1px solid var(--border)" }}>
          <h2 className="text-sm font-semibold mb-4 uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            About Prince Jarvis
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            {[
              { label: "Version", value: "1.0.0" },
              { label: "AI Engine", value: "Ollama (Local)" },
              { label: "Database", value: "SQLite" },
              { label: "User", value: "Prince" },
            ].map(({ label, value }) => (
              <div key={label} className="flex justify-between">
                <span style={{ color: "var(--text-muted)" }}>{label}</span>
                <span style={{ color: "var(--text-primary)" }}>{value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Save */}
        <div className="flex justify-end">
          <button
            onClick={save}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
            style={{
              background: saved ? "#34d39920" : "#00d4ff15",
              border: `1px solid ${saved ? "#34d39940" : "#00d4ff30"}`,
              color: saved ? "#34d399" : "#00d4ff",
            }}
          >
            {saved ? <CheckCircle2 size={16} /> : <Save size={16} />}
            {saving ? "Saving…" : saved ? "Saved!" : "Save Settings"}
          </button>
        </div>
      </div>
    </AppShell>
  );
}
