export type MessageRole = "user" | "assistant" | "system" | "tool";

export type AgentMode =
  | "chat"
  | "research"
  | "code"
  | "files"
  | "jobs"
  | "study"
  | "browser";

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  toolCalls?: ToolCall[];
  toolResults?: ToolResult[];
  model?: string;
  tokens?: number;
  createdAt: Date;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResult {
  toolCallId: string;
  content: string;
  isError?: boolean;
}

export interface StreamEvent {
  type:
    | "text_delta"
    | "tool_start"
    | "tool_result"
    | "message_start"
    | "message_end"
    | "error";
  delta?: string;
  tool?: ToolCall;
  result?: ToolResult;
  messageId?: string;
  tokens?: number;
  error?: string;
}

export interface MemoryEntry {
  id: string;
  type: "preference" | "project" | "person" | "goal" | "fact" | "career";
  title: string;
  content: string;
  tags: string[];
  importance: number;
  createdAt: Date;
}

export interface Resume {
  id: string;
  name: string;
  category:
    | "it"
    | "warehouse"
    | "tiling"
    | "hospitality"
    | "cleaning"
    | "general";
  content: string;
  filePath?: string;
  isActive: boolean;
}

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  status: "applied" | "interview" | "rejected" | "offer" | "accepted";
  url?: string;
  salary?: string;
  notes?: string;
  resumeId?: string;
  coverLetter?: string;
  appliedAt: Date;
}

export interface FileInfo {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  extension?: string;
  modifiedAt?: Date;
}

export interface ResearchResult {
  title: string;
  url: string;
  snippet: string;
  content?: string;
}

export interface VoiceSettings {
  enabled: boolean;
  wakeWord: string;
  voice: string;
  speed: number;
}

export interface AppSettings {
  anthropicApiKey: string;
  openaiApiKey: string;
  elevenlabsApiKey?: string;
  defaultModel: string;
  localModel?: string;
  voice: VoiceSettings;
  userName: string;
  theme: "dark" | "light";
}
