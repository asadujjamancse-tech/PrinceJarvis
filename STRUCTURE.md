# Prince Jarvis — Complete Project Structure
**Stack: Next.js 16 · TypeScript · Tailwind CSS 4 · PostgreSQL · Prisma · Anthropic · OpenAI · Ollama**

Legend: `[E]` = already exists · `[B]` = to be built · `[U]` = exists but needs update

---

## Root

```
AI-assistant/
├── apps/
│   └── web/                          Main Next.js 16 application
├── packages/
│   ├── shared/                       Shared TypeScript types + constants
│   └── db/                           Shared Prisma client (unused in MVP; web/ has its own)
├── data/
│   ├── uploads/                      Sandboxed user file uploads (git-ignored)
│   ├── resumes/                      Uploaded resume files (git-ignored)
│   ├── exports/                      Generated reports (git-ignored)
│   └── db/                           Legacy SQLite file (replaced by PostgreSQL)
├── docker-compose.yml                [B] PostgreSQL + pgAdmin local dev containers
├── .env.example                      [B] Template for all required env vars
├── .gitignore                        [E]
├── package.json                      [E] npm workspace root
├── start.sh                          [E] Dev startup script
├── MVP.md                            [E] Approved MVP scope + 7-day roadmap
├── BLUEPRINT.md                      [E] Full system blueprint
├── STRUCTURE.md                      [E] This file
└── README.md                         [E]
```

---

## apps/web/ — Next.js 16 Application

### app/ — App Router

```
app/
├── layout.tsx                        [U] Root HTML shell; loads fonts, ThemeProvider, SessionProvider
├── globals.css                       [U] Iron Man dark theme CSS variables + Tailwind base
├── error.tsx                         [B] Global error boundary (React error boundary)
├── loading.tsx                       [B] Global loading skeleton
├── not-found.tsx                     [B] 404 page
│
├── (auth)/                           Route group — unauthenticated pages (no AppShell)
│   ├── layout.tsx                    [B] Centered card layout for auth pages
│   └── login/
│       └── page.tsx                  [B] Login form (email + password via NextAuth credentials)
│
├── (dashboard)/                      Route group — authenticated pages (with AppShell)
│   ├── layout.tsx                    [B] Wraps children in AppShell; redirects if unauthenticated
│   ├── page.tsx                      [U] Dashboard: stats cards + recent conversations + quick actions
│   ├── chat/
│   │   ├── page.tsx                  [U] New chat view; redirects to /chat/[id] on first message
│   │   └── [id]/
│   │       └── page.tsx              [B] Existing conversation view; loads messages by ID
│   ├── memory/
│   │   └── page.tsx                  [U] Memory browser: list, semantic search, create, delete
│   ├── files/
│   │   ├── page.tsx                  [U] File explorer root (data/uploads/)
│   │   └── [...path]/
│   │       └── page.tsx              [B] File explorer at nested path; renders FilePreview
│   ├── tasks/
│   │   └── page.tsx                  [U] Task manager: list by priority/status; inline edit
│   ├── browser/
│   │   └── page.tsx                  [B] Browser agent UI: search form + results + screenshot
│   ├── jobs/
│   │   ├── page.tsx                  [U] Job applications list + resume manager
│   │   └── [id]/
│   │       └── page.tsx              [B] Single job application detail
│   ├── research/
│   │   └── page.tsx                  [U] Research agent: multi-source search + report generation
│   ├── study/
│   │   └── page.tsx                  [U] Study assistant: flashcards + quiz + notes
│   └── settings/
│       ├── page.tsx                  [U] Settings root; redirects to /settings/general
│       ├── general/
│       │   └── page.tsx              [B] Username, timezone, display preferences
│       ├── api-keys/
│       │   └── page.tsx              [B] ANTHROPIC_API_KEY, OPENAI_API_KEY, AI provider selector
│       ├── appearance/
│       │   └── page.tsx              [B] Theme (dark/light), accent color, font size
│       └── memory/
│           └── page.tsx              [B] Memory settings: retention days, auto-extract toggle
│
└── api/                              All API routes (Next.js Route Handlers)
    ├── auth/
    │   └── [...nextauth]/
    │       └── route.ts              [B] NextAuth.js v5 handler (GET + POST)
    ├── chat/
    │   ├── route.ts                  [U] POST: streaming SSE chat; GET: list conversations
    │   └── [id]/
    │       └── route.ts              [E] GET conversation; DELETE conversation; PUT title
    ├── memory/
    │   ├── route.ts                  [E] GET list/search; POST create
    │   ├── [id]/
    │   │   └── route.ts              [B] PUT update; DELETE memory
    │   └── search/
    │       └── route.ts              [B] POST semantic vector search
    ├── files/
    │   ├── route.ts                  [U] GET directory listing or file read; POST write; DELETE
    │   └── upload/
    │       └── route.ts              [B] POST multipart upload; returns saved path
    ├── browser/
    │   └── route.ts                  [B] POST: action=search|navigate|extract via Playwright
    ├── tasks/
    │   ├── route.ts                  [E] GET list; POST create
    │   └── [id]/
    │       └── route.ts              [B] PUT update status/priority; DELETE task
    ├── jobs/
    │   ├── resumes/
    │   │   └── route.ts              [E] GET list; POST create/upload
    │   ├── applications/
    │   │   ├── route.ts              [E] GET list; POST create
    │   │   └── [id]/
    │   │       └── route.ts          [B] PUT update status; DELETE
    │   └── cover-letter/
    │       └── route.ts              [E] POST generate with Claude (stub → real)
    ├── research/
    │   └── route.ts                  [E] POST multi-source search; GET history
    ├── voice/
    │   ├── transcribe/
    │   │   └── route.ts              [B] POST: audio blob → Whisper → text
    │   └── speak/
    │       └── route.ts              [B] POST: text → OpenAI TTS-1 → audio stream
    ├── settings/
    │   └── route.ts                  [E] GET key; PUT key/value; bulk GET all
    ├── embeddings/
    │   └── route.ts                  [B] POST: text → OpenAI text-embedding-3-small → float[]
    └── health/
        └── route.ts                  [B] GET: DB ping + AI provider status
```

---

### components/

```
components/
│
├── ui/                               shadcn/ui primitives (all generated via CLI)
│   ├── button.tsx                    [B]
│   ├── input.tsx                     [B]
│   ├── textarea.tsx                  [B]
│   ├── badge.tsx                     [B]
│   ├── card.tsx                      [B]
│   ├── dialog.tsx                    [B]
│   ├── dropdown-menu.tsx             [B]
│   ├── scroll-area.tsx               [B]
│   ├── select.tsx                    [B]
│   ├── separator.tsx                 [B]
│   ├── skeleton.tsx                  [B]
│   ├── toast.tsx                     [B]
│   ├── toaster.tsx                   [B]
│   ├── tooltip.tsx                   [B]
│   ├── tabs.tsx                      [B]
│   ├── label.tsx                     [B]
│   ├── switch.tsx                    [B]
│   ├── slider.tsx                    [B]
│   ├── progress.tsx                  [B]
│   ├── avatar.tsx                    [B]
│   └── index.ts                      [B] Re-exports all ui components
│
├── layout/
│   ├── AppShell.tsx                  [E] Sidebar + Header + main content area wrapper
│   ├── Sidebar.tsx                   [U] Nav links + collapse toggle + badge counts
│   ├── Header.tsx                    [U] Page title + voice button + user avatar/menu
│   └── StatusBar.tsx                 [B] Bottom bar: AI model, memory count, connection status
│
├── chat/
│   ├── ChatWindow.tsx                [U] Message list + auto-scroll + empty state
│   ├── MessageBubble.tsx             [E] User/assistant/tool message renderer with markdown
│   ├── ChatInput.tsx                 [E] Textarea + send + attach + voice button
│   ├── StreamingMessage.tsx          [E] Animated streaming text with cursor
│   ├── ConversationList.tsx          [E] Sidebar conversation history list
│   └── ToolCallBlock.tsx             [B] Collapsible tool name + input + output display
│
├── memory/
│   ├── MemoryCard.tsx                [B] Single memory: type badge + title + content + actions
│   ├── MemorySearch.tsx              [B] Search input + type filter + result list
│   └── MemoryForm.tsx                [B] Create/edit memory modal form
│
├── files/
│   ├── FileExplorer.tsx              [B] Directory tree + file list with icons
│   ├── FilePreview.tsx               [B] Render: text / markdown / JSON / image / PDF placeholder
│   └── FileUpload.tsx                [B] Drag-and-drop upload zone with progress bar
│
├── tasks/
│   ├── TaskList.tsx                  [B] Grouped list: pending → in-progress → done
│   ├── TaskCard.tsx                  [B] Inline status/priority toggle + title + due date
│   └── TaskForm.tsx                  [B] Create/edit task modal
│
├── browser/
│   ├── BrowserResults.tsx            [B] Search result cards or extracted page text
│   └── BrowserScreenshot.tsx         [B] Base64 screenshot image with zoom
│
├── jobs/
│   ├── ResumeSelector.tsx            [B] Resume list + active toggle + upload
│   ├── JobCard.tsx                   [B] Company + role + status badge + actions
│   └── ApplicationTracker.tsx        [B] Kanban-style status board
│
├── voice/
│   ├── VoiceButton.tsx               [B] Record button with waveform animation
│   └── WaveformVisualizer.tsx        [B] Canvas-based audio waveform during recording
│
├── dashboard/
│   ├── StatsCards.tsx                [B] Conversation count + memory count + task count
│   ├── QuickActions.tsx              [B] New chat + add task + add memory shortcut buttons
│   └── ActivityFeed.tsx              [B] Recent: conversations + tasks + memories
│
└── shared/
    ├── LoadingSpinner.tsx             [B] Centered spinner with optional label
    ├── ErrorBoundary.tsx              [B] React class error boundary wrapper
    ├── EmptyState.tsx                 [B] Icon + title + description + optional CTA
    ├── ConfirmDialog.tsx              [B] "Are you sure?" modal with cancel/confirm
    └── PageHeader.tsx                 [B] Page title + subtitle + right-side action slot
```

---

### hooks/

```
hooks/
├── useChat.ts                        [B] Manages active conversation, sends messages, reads SSE stream
├── useStream.ts                      [B] Low-level EventSource reader; yields text/tool/done events
├── useMemory.ts                      [B] Fetch memories, create, delete, trigger semantic search
├── useVoice.ts                       [B] MediaRecorder → blob → /api/voice/transcribe → text
├── useTasks.ts                       [B] CRUD for tasks; optimistic updates
├── useFiles.ts                       [B] List directory, read file, upload, delete
└── useAuth.ts                        [B] Thin wrapper around next-auth useSession
```

---

### stores/

```
stores/
├── chatStore.ts                      [B] conversations[], activeConversationId, messages[], streaming state
├── memoryStore.ts                    [B] memories[], searchQuery, searchResults
├── taskStore.ts                      [B] tasks[], filters (status/priority), optimistic queue
└── settingsStore.ts                  [B] aiProvider, model, apiKeys (masked), theme preference
```

---

### lib/

```
lib/
│
├── ai/
│   ├── anthropic.ts                  [U] Anthropic SDK singleton; exports client + default model
│   ├── openai.ts                     [B] OpenAI SDK singleton; exports client
│   ├── ollama.ts                     [B] Ollama JS client; exports generate() + list()
│   ├── providers.ts                  [B] Provider factory: reads Settings.aiProvider, returns active client
│   └── embeddings.ts                 [B] generateEmbedding(text): number[] via OpenAI text-embedding-3-small
│
├── agents/
│   ├── tools.ts                      [U] All 12 Claude tool definitions (fixed path traversal + real web_search)
│   ├── chat.agent.ts                 [B] Agentic loop: inject memories → stream → extract new memories
│   ├── browser.agent.ts              [B] Playwright actions: search, navigate, extract, screenshot
│   ├── file.agent.ts                 [B] Sandboxed file ops: read, write, list, search, upload
│   └── memory.agent.ts               [B] Post-conversation memory extraction via Claude
│
├── memory/
│   ├── memory.service.ts             [B] CRUD + keyword search (MVP); wraps Prisma Memory model
│   ├── embeddings.store.ts           [B] Store + retrieve pgvector embeddings from PostgreSQL
│   └── retrieval.ts                  [B] Semantic search: embed query → cosine similarity → top-k
│
├── db.ts                             [E] Prisma client singleton (update to PostgreSQL URL)
├── auth.ts                           [B] NextAuth v5 config: credentials provider + JWT callbacks
├── browser.ts                        [B] Playwright singleton browser instance manager
├── jarvis.ts                         [U] SYSTEM_PROMPT + Anthropic client (refactor to use lib/ai/)
├── utils.ts                          [E] cn(), formatDate(), truncate(), sanitizePath()
└── validations.ts                    [B] Zod schemas for all API request bodies
```

---

### types/

```
types/
├── index.ts                          [U] Re-exports all types
├── api.ts                            [B] API request/response shapes
└── ai.ts                             [B] AgentEvent, ToolCall, StreamChunk, Provider types
```

---

### prisma/

```
prisma/
├── schema.prisma                     [U] Full schema (PostgreSQL provider + pgvector extension)
├── seed.ts                           [B] Seed default Settings rows (aiProvider, model, etc.)
└── migrations/                       Auto-generated by prisma migrate dev
```

---

### Config files

```
apps/web/
├── .env.local                        [U] All secrets (git-ignored)
├── .env.example                      [B] Template with all required keys
├── next.config.ts                    [E] Server external packages (playwright, pdf-parse, etc.)
├── tailwind.config.ts                [E] Custom Iron Man theme tokens
├── tsconfig.json                     [E] Strict TypeScript config
├── postcss.config.mjs                [E] Tailwind CSS 4 PostCSS plugin
└── eslint.config.mjs                 [E]
```

---

### public/

```
public/
├── favicon.ico                       [E] Replace with Jarvis arc reactor icon
├── jarvis-logo.svg                   [B] Jarvis wordmark / arc reactor SVG
└── (Next.js placeholder SVGs)        [E] Can be deleted
```

---

## packages/

```
packages/
│
├── shared/
│   ├── src/
│   │   ├── types.ts                  [E] Shared interfaces (Message, Memory, Task, etc.)
│   │   ├── constants.ts              [E] MEMORY_TYPES, TASK_STATUSES, AI_PROVIDERS, etc.
│   │   └── index.ts                  [E] Re-exports
│   ├── tsconfig.json                 [E]
│   └── package.json                  [E]
│
└── db/
    ├── prisma/
    │   └── schema.prisma             [E] Mirror of apps/web/prisma/schema.prisma
    ├── src/
    │   └── client.ts                 [E] Prisma client for shared use
    ├── tsconfig.json                 [E]
    └── package.json                  [E]
```

---

## docker-compose.yml (root)

```yaml
# PostgreSQL 16 + pgvector + pgAdmin
services:
  postgres:   port 5432, volume: postgres_data
  pgadmin:    port 5050 (optional dev UI)
```

---

## Database Schema (PostgreSQL + pgvector)

```prisma
datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [pgvector(map: "vector")]   // for semantic memory
}

// ── Core ──────────────────────────────────────────────────────────
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  passwordHash  String
  name          String?
  createdAt     DateTime  @default(now())
  sessions      Session[]
}

model Session {
  id        String   @id @default(cuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  user      User     @relation(...)
}

// ── Chat ──────────────────────────────────────────────────────────
model Conversation {
  id        String    @id @default(cuid())
  userId    String
  title     String    @default("New Chat")
  mode      String    @default("chat")
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  messages  Message[]
  metadata  Json?
}

model Message {
  id             String       @id @default(cuid())
  conversationId String
  role           String       // user | assistant | tool
  content        String
  toolCalls      Json?
  toolResults    Json?
  tokens         Int?
  model          String?
  createdAt      DateTime     @default(now())
  conversation   Conversation @relation(...)
}

// ── Memory ────────────────────────────────────────────────────────
model Memory {
  id          String                    @id @default(cuid())
  userId      String
  type        String                    // preference | fact | goal | project | person
  title       String
  content     String
  tags        String[]                  @default([])
  embedding   Unsupported("vector(1536)")?  // OpenAI text-embedding-3-small dims
  importance  Int                       @default(5)
  source      String?
  createdAt   DateTime                  @default(now())
  updatedAt   DateTime                  @updatedAt
  expiresAt   DateTime?
}

// ── Tasks ─────────────────────────────────────────────────────────
model Task {
  id          String    @id @default(cuid())
  userId      String
  title       String
  description String?
  status      String    @default("pending")
  priority    String    @default("medium")
  dueDate     DateTime?
  tags        String[]  @default([])
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

// ── Files ─────────────────────────────────────────────────────────
model FileRecord {
  id        String   @id @default(cuid())
  userId    String
  name      String
  path      String   @unique
  type      String
  size      Int      @default(0)
  summary   String?
  tags      String[] @default([])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

// ── Jobs ──────────────────────────────────────────────────────────
model Resume {
  id        String   @id @default(cuid())
  userId    String
  name      String
  category  String
  content   String
  filePath  String?
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model JobApplication {
  id          String   @id @default(cuid())
  userId      String
  company     String
  role        String
  status      String   @default("applied")
  url         String?
  salary      String?
  notes       String?
  resumeId    String?
  coverLetter String?
  appliedAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

// ── System ────────────────────────────────────────────────────────
model AuditLog {
  id        String   @id @default(cuid())
  userId    String
  action    String
  details   Json     @default("{}")
  approved  Boolean  @default(false)
  createdAt DateTime @default(now())
}

model Settings {
  key       String   @id
  value     String
  updatedAt DateTime @updatedAt
}
```

---

## Dependency List

### apps/web/package.json — Runtime

| Package | Version | Purpose |
|---------|---------|---------|
| `next` | 16.2.9 | App framework |
| `react` | 19.2.4 | UI runtime |
| `react-dom` | 19.2.4 | DOM renderer |
| `typescript` | ^5 | Type checking |
| `tailwindcss` | ^4 | Utility CSS |
| **AI** | | |
| `@anthropic-ai/sdk` | ^0.104.1 | Claude API (already installed) |
| `openai` | ^6.42.0 | GPT-4o + Whisper + TTS + embeddings (already installed) |
| `ollama` | ^0.5.x | Local Ollama models |
| **Auth** | | |
| `next-auth` | ^5.0.0 | Authentication (Auth.js v5) |
| `bcryptjs` | ^2.4.3 | Password hashing |
| `@auth/prisma-adapter` | ^2.x | NextAuth ↔ Prisma adapter |
| **Database** | | |
| `@prisma/client` | ^5.22.0 | ORM client (already installed) |
| `@prisma/extension-accelerate` | optional | Connection pooling |
| **UI** | | |
| `@radix-ui/react-*` | ^2.x | Headless UI primitives (already installed) |
| `class-variance-authority` | ^0.7.1 | Component variants (already installed) |
| `clsx` | ^2.1.1 | Class merging (already installed) |
| `tailwind-merge` | ^3.6.0 | Tailwind dedup (already installed) |
| `lucide-react` | ^1.18.0 | Icons (already installed) |
| `next-themes` | ^0.4.6 | Dark/light mode (already installed) |
| **State** | | |
| `zustand` | ^5.0.14 | Client state (already installed) |
| **Markdown** | | |
| `react-markdown` | ^10.1.0 | Message rendering (already installed) |
| `remark-gfm` | ^4.0.1 | GFM tables/strikethrough (already installed) |
| `rehype-highlight` | ^7.0.2 | Code syntax highlighting (already installed) |
| **File Parsing** | | |
| `pdf-parse` | ^2.4.5 | PDF text extraction (already installed) |
| `mammoth` | ^1.12.0 | DOCX text extraction (already installed) |
| `xlsx` | ^0.18.5 | Spreadsheet parsing (already installed) |
| **Browser** | | |
| `playwright` | ^1.45.x | Browser automation |
| **Validation** | | |
| `zod` | ^3.23.x | Schema validation |
| **Utils** | | |
| `date-fns` | ^3.x | Date formatting |
| `@types/bcryptjs` | dev | bcryptjs types |

### devDependencies (additions)

| Package | Purpose |
|---------|---------|
| `prisma` | ^5.22.0 — Prisma CLI (already installed) |
| `@playwright/test` | Playwright test runner |
| `@types/bcryptjs` | TypeScript types for bcrypt |

---

## Environment Variables (.env.example)

```env
# Database (PostgreSQL)
DATABASE_URL="postgresql://jarvis:jarvis@localhost:5432/jarvis"

# AI Providers
ANTHROPIC_API_KEY=""
OPENAI_API_KEY=""
OLLAMA_BASE_URL="http://localhost:11434"

# Auth
NEXTAUTH_SECRET=""           # openssl rand -base64 32
NEXTAUTH_URL="http://localhost:3000"

# App
NEXT_PUBLIC_APP_URL="http://localhost:3000"
UPLOAD_DIR="./data/uploads"
MAX_FILE_SIZE_MB="10"
```

---

## Build Order (implementation sequence)

```
Phase 1 — Foundation + Auth + Chat
  1.  docker-compose.yml             PostgreSQL container
  2.  prisma/schema.prisma           Switch to PostgreSQL + pgvector
  3.  lib/db.ts                      Prisma singleton
  4.  lib/auth.ts                    NextAuth v5 credentials config
  5.  app/api/auth/[...nextauth]/route.ts
  6.  app/(auth)/layout.tsx
  7.  app/(auth)/login/page.tsx      Login form
  8.  app/layout.tsx                 Root layout with SessionProvider
  9.  app/(dashboard)/layout.tsx     Auth guard + AppShell
  10. app/page.tsx                   Dashboard
  11. stores/chatStore.ts
  12. hooks/useStream.ts
  13. hooks/useChat.ts
  14. app/api/chat/route.ts          Fix streaming bug
  15. components/chat/ChatWindow.tsx
  16. components/chat/ToolCallBlock.tsx
  17. app/(dashboard)/chat/page.tsx
  18. app/(dashboard)/chat/[id]/page.tsx
  19. app/(dashboard)/settings/api-keys/page.tsx
  20. app/api/settings/route.ts

Phase 2 — Memory (semantic search)
  21. lib/ai/embeddings.ts
  22. lib/memory/memory.service.ts
  23. lib/memory/embeddings.store.ts
  24. lib/memory/retrieval.ts
  25. app/api/memory/route.ts (update)
  26. app/api/memory/[id]/route.ts
  27. app/api/memory/search/route.ts
  28. stores/memoryStore.ts
  29. hooks/useMemory.ts
  30. components/memory/*
  31. app/(dashboard)/memory/page.tsx

Phase 3 — Files + Browser + Tasks
  32. lib/agents/file.agent.ts
  33. app/api/files/route.ts (harden)
  34. app/api/files/upload/route.ts
  35. components/files/*
  36. app/(dashboard)/files/page.tsx
  37. lib/browser.ts
  38. lib/agents/browser.agent.ts
  39. app/api/browser/route.ts
  40. components/browser/*
  41. app/(dashboard)/browser/page.tsx
  42. app/api/tasks/[id]/route.ts
  43. stores/taskStore.ts
  44. hooks/useTasks.ts
  45. components/tasks/*
  46. app/(dashboard)/tasks/page.tsx
```
