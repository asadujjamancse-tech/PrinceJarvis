import { create } from "zustand";

export interface Memory {
  id: string;
  type: string;
  title: string;
  content: string;
  tags: string[];
  importance: number;
  source: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string | null;
}

interface MemoryState {
  memories: Memory[];
  searchQuery: string;
  selectedType: string;
  isLoading: boolean;

  setMemories: (memories: Memory[]) => void;
  addMemory: (memory: Memory) => void;
  removeMemory: (id: string) => void;
  updateMemory: (id: string, updates: Partial<Memory>) => void;
  setSearchQuery: (query: string) => void;
  setSelectedType: (type: string) => void;
  setLoading: (loading: boolean) => void;
}

export const useMemoryStore = create<MemoryState>((set) => ({
  memories: [],
  searchQuery: "",
  selectedType: "",
  isLoading: false,

  setMemories: (memories) => set({ memories }),

  addMemory: (memory) =>
    set((s) => ({ memories: [memory, ...s.memories] })),

  removeMemory: (id) =>
    set((s) => ({ memories: s.memories.filter((m) => m.id !== id) })),

  updateMemory: (id, updates) =>
    set((s) => ({
      memories: s.memories.map((m) => (m.id === id ? { ...m, ...updates } : m)),
    })),

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSelectedType: (selectedType) => set({ selectedType }),
  setLoading: (isLoading) => set({ isLoading }),
}));
