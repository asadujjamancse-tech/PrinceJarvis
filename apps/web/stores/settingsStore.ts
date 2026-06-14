import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SettingsState {
  aiProvider: "ollama" | "openai";
  aiModel: string;
  theme: "dark" | "light";
  sidebarCollapsed: boolean;

  setAiProvider: (provider: "ollama" | "openai") => void;
  setAiModel: (model: string) => void;
  setTheme: (theme: "dark" | "light") => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      aiProvider: "ollama",
      aiModel: "qwen3:8b",
      theme: "dark",
      sidebarCollapsed: false,

      setAiProvider: (aiProvider) => set({ aiProvider }),
      setAiModel: (aiModel) => set({ aiModel }),
      setTheme: (theme) => set({ theme }),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
    }),
    {
      name: "jarvis-settings",
      partialize: (state) => ({
        aiProvider: state.aiProvider,
        aiModel: state.aiModel,
        theme: state.theme,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);
