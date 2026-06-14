export const JARVIS_VERSION = "1.0.0";

export const DEFAULT_MODEL = "claude-sonnet-4-6";

export const MODELS = {
  CLAUDE_SONNET: "claude-sonnet-4-6",
  CLAUDE_HAIKU: "claude-haiku-4-5-20251001",
  CLAUDE_OPUS: "claude-opus-4-8",
  GPT_4O: "gpt-4o",
  GPT_4O_MINI: "gpt-4o-mini",
} as const;

export const RESUME_CATEGORIES = [
  { value: "it", label: "IT / Software" },
  { value: "warehouse", label: "Warehouse / Logistics" },
  { value: "tiling", label: "Tiling / Construction" },
  { value: "hospitality", label: "Hospitality" },
  { value: "cleaning", label: "Cleaning" },
  { value: "general", label: "General" },
] as const;

export const JOB_STATUSES = [
  { value: "applied", label: "Applied", color: "blue" },
  { value: "interview", label: "Interview", color: "yellow" },
  { value: "offer", label: "Offer", color: "green" },
  { value: "rejected", label: "Rejected", color: "red" },
  { value: "accepted", label: "Accepted", color: "emerald" },
] as const;

export const SUPPORTED_FILE_TYPES = [
  ".pdf",
  ".docx",
  ".doc",
  ".txt",
  ".md",
  ".csv",
  ".xlsx",
  ".xls",
  ".json",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
];

export const MAX_UPLOAD_SIZE = 50 * 1024 * 1024; // 50MB
