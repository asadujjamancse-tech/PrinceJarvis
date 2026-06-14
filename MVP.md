# Prince Jarvis — MVP Engineering Spec
**Solo developer, 1-week build. All decisions are final.**

---

## What We Cut (and Why)

| Cut | Reason |
|-----|--------|
| Voice (Whisper/TTS/wake word) | 3-day integration risk, not core to value |
| Job assistant UI | Placeholder tools, zero real value right now |
| Study assistant | Not in top-5 priorities |
| Research page | Chat + web_search covers 90% of the need |
| Code agent / execution | Security surface too large for solo MVP |
| LanceDB / vector embeddings | SQL keyword search ships in hours, vectors in weeks |
| Separate `apps/server/` | Next.js API routes are sufficient |
| Turborepo migration | npm workspaces already working — don't touch |
| Ollama / local models | Nice-to-have, not blocking |
| Browser pool (3 instances) | Single Playwright instance is fine |
| Report export / audit log UI | Backend table exists; UI deferred |
| Resume upload / cover letter UI | API stub exists; UI deferred |

---

## Final Architecture

```
Browser  →  Next.js App (localhost:3000)
               │
               ├── App Router pages (React)
               ├── API Routes (Node.js, same process)
               │     ├── /api/chat       — Streaming SSE via Anthropic SDK
               │     ├── /api/memory     — CRUD + keyword search
               │     ├── /api/files      — Read/write/list (sandboxed to data/)
               │     ├── /api/browser    — Playwright single-instance
               │     └── /api/tasks      — CRUD
               │
               ├── lib/jarvis.ts         — Anthropic client + system prompt
               ├── lib/db.ts             — Prisma + SQLite
               └── lib/agents/tools.ts   — All Claude tool definitions

SQLite (jarvis.db)  ←  Prisma ORM  ←  API routes
File system (data/) ←  Sandboxed file agent
Playwright          ←  Browser agent (spawned per request, destroyed after)
```

**No separate backend. No vector DB. No message queue. No external services except Anthropic API.**

---

## Folder Structure

```
AI-assistant/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── layout.tsx               ← wrap with AppShell (MISSING — Day 1)
│       │   ├── page.tsx                 ← Dashboard (replace Next.js default — Day 1)
│       │   ├── chat/
│       │   │   └── page.tsx             ← Chat interface (wire up — Day 2)
│       │   ├── memory/
│       │   │   └── page.tsx             ← Memory list + search (build — Day 3)
│       │   ├── files/
│       │   │   └── page.tsx             ← File explorer (build — Day 4)
│       │   ├── tasks/
│       │   │   └── page.tsx             ← Task manager (build — Day 6)
│       │   ├── settings/
│       │   │   └── page.tsx             ← API key config (build — Day 7)
│       │   └── api/
│       │       ├── chat/
│       │       │   ├── route.ts         ← FIX streaming bug (Day 1)
│       │       │   └── [id]/route.ts    ← exists
│       │       ├── memory/route.ts      ← exists, verify
│       │       ├── files/route.ts       ← FIX path traversal (Day 1)
│       │       ├── browser/route.ts     ← BUILD (Day 5)
│       │       └── tasks/route.ts       ← exists, verify
│       │
│       ├── components/
│       │   ├── layout/
│       │   │   ├── AppShell.tsx         ← exists
│       │   │   ├── Sidebar.tsx          ← exists
│       │   │   └── Header.tsx           ← exists
│       │   ├── chat/
│       │   │   ├── ChatWindow.tsx       ← BUILD (Day 2)
│       │   │   ├── MessageBubble.tsx    ← exists
│       │   │   ├── ChatInput.tsx        ← exists
│       │   │   ├── StreamingMessage.tsx ← exists
│       │   │   └── ConversationList.tsx ← exists
│       │   ├── memory/
│       │   │   ├── MemoryCard.tsx       ← BUILD (Day 3)
│       │   │   └── MemorySearch.tsx     ← BUILD (Day 3)
│       │   ├── files/
│       │   │   ├── FileExplorer.tsx     ← BUILD (Day 4)
│       │   │   └── FilePreview.tsx      ← BUILD (Day 4)
│       │   └── tasks/
│       │       ├── TaskList.tsx         ← BUILD (Day 6)
│       │       └── TaskCard.tsx         ← BUILD (Day 6)
│       │
│       ├── stores/
│       │   ├── chatStore.ts             ← BUILD (Day 1)
│       │   ├── memoryStore.ts           ← BUILD (Day 3)
│       │   └── settingsStore.ts         ← BUILD (Day 1)
│       │
│       ├── hooks/
│       │   ├── useStream.ts             ← BUILD (Day 2) — SSE reader
│       │   └── useChat.ts              ← BUILD (Day 2) — wraps useStream
│       │
│       ├── lib/
│       │   ├── jarvis.ts               ← exists
│       │   ├── db.ts                   ← exists
│       │   ├── agents/tools.ts         ← FIX (Day 1) — security + web_search
│       │   └── utils.ts                ← exists
│       │
│       ├── prisma/schema.prisma        ← exists (keep as-is)
│       └── data/                       ← sandboxed file storage root
│           ├── db/jarvis.db
│           └── uploads/
│
├── packages/
│   ├── shared/src/types.ts             ← exists
│   └── db/                             ← exists but unused; web/ uses its own prisma
│
└── MVP.md                              ← this file
```

**Deleted scopes (do not create):** `apps/server/`, `packages/agents/`, `packages/memory/`

---

## Database Schema (MVP Subset)

The full schema already exists. For MVP, we actively use only these tables:

```prisma
// ACTIVELY USED IN MVP

model Conversation {
  id        String    @id @default(cuid())
  title     String
  mode      String    @default("chat")
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  messages  Message[]
}

model Message {
  id             String       @id @default(cuid())
  conversationId String
  role           String       // user | assistant | tool
  content        String
  toolCalls      String?      // JSON
  toolResults    String?      // JSON
  model          String?
  createdAt      DateTime     @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
}

model Memory {
  id          String   @id @default(cuid())
  type        String   // preference | fact | goal | project | person
  title       String
  content     String
  tags        String   @default("[]")   // JSON array
  importance  Int      @default(5)      // 1–10
  source      String?                   // conversation ID or "manual"
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model Task {
  id          String    @id @default(cuid())
  title       String
  description String?
  status      String    @default("pending")  // pending | in-progress | done | cancelled
  priority    String    @default("medium")   // low | medium | high
  dueDate     DateTime?
  tags        String    @default("[]")
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

model Settings {
  key       String   @id
  value     String
  updatedAt DateTime @updatedAt
}

// DEFERRED (table exists, no UI in MVP)
// Resume, JobApplication, FileRecord, AuditLog
```

**No schema migrations needed — schema.prisma already has all these tables.**

---

## API Contracts (MVP Only)

### Chat — `/api/chat`
```
POST /api/chat
  body: { conversationId?: string, message: string }
  response: text/event-stream (SSE)
  events: { type: "text" | "tool_start" | "tool_end" | "done", data: string }

GET  /api/chat
  response: Conversation[]

GET  /api/chat/[id]
  response: Conversation & { messages: Message[] }

DELETE /api/chat/[id]
  response: { ok: true }
```

### Memory — `/api/memory`
```
GET    /api/memory?q=<search>&type=<type>
  response: Memory[]

POST   /api/memory
  body: { type, title, content, tags?, importance?, source? }
  response: Memory

PUT    /api/memory/[id]
  body: Partial<Memory>
  response: Memory

DELETE /api/memory/[id]
  response: { ok: true }
```

### Files — `/api/files`
```
GET    /api/files?path=<relative>
  response: { type: "dir", entries: DirEntry[] } | { type: "file", content: string }

POST   /api/files
  body: { path: string, content: string }     ← write/create
  response: { ok: true }

DELETE /api/files?path=<relative>
  response: { ok: true }

POST   /api/files/upload
  body: FormData (file)
  response: { path: string }
```
**Security rule:** All paths resolved against `data/uploads/`. Reject any `..` traversal.

### Browser — `/api/browser`
```
POST /api/browser
  body: { action: "search" | "navigate" | "extract", query?: string, url?: string }
  response: { content: string, screenshot?: string (base64) }
```

### Tasks — `/api/tasks`
```
GET    /api/tasks?status=<status>
  response: Task[]

POST   /api/tasks
  body: { title, description?, priority?, dueDate?, tags? }
  response: Task

PUT    /api/tasks/[id]
  body: Partial<Task>
  response: Task

DELETE /api/tasks/[id]
  response: { ok: true }
```

---

## Agent Tool Set (MVP — 8 Tools)

Remove from the tool registry anything that's broken or deferred:

| Tool | Status | Action |
|------|--------|--------|
| `read_file` | exists, security bug | Fix path validation |
| `write_file` | exists, security bug | Fix path validation |
| `list_directory` | exists | Verify |
| `search_files` | exists | Verify |
| `web_search` | stub only | Wire to real search (Brave API or DuckDuckGo scrape) |
| `save_memory` | exists | Verify |
| `search_memory` | exists | Verify |
| `create_task` | exists | Verify |
| `browser_navigate` | missing | Build (Day 5) |
| `browser_extract` | missing | Build (Day 5) |

**Remove from MVP tools:** `get_system_info`, `generate_cover_letter` (keep stubs, don't advertise to Claude)

---

## Development Roadmap

### Day 1 — Fix Foundation (Critical Bugs)
**Goal: App runs without errors. Chat sends and receives messages.**

- [ ] Fix `apps/web/app/layout.tsx` — wrap body with `<AppShell>`
- [ ] Replace `apps/web/app/page.tsx` — dashboard with quick-action cards
- [ ] Fix `apps/web/app/api/chat/route.ts` — use `.stream()` properly for SSE
- [ ] Fix `apps/web/lib/agents/tools.ts` — path traversal validation on file tools
- [ ] Build `apps/web/stores/chatStore.ts` — conversations + active conversation ID
- [ ] Build `apps/web/stores/settingsStore.ts` — API key, model preference

**Done when:** You can open the app, see the sidebar, navigate to /chat, send a message, and read a streamed reply.

---

### Day 2 — Chat Complete
**Goal: Full chat experience with history.**

- [ ] Build `hooks/useStream.ts` — EventSource reader with reconnect
- [ ] Build `hooks/useChat.ts` — wraps API calls, feeds chatStore
- [ ] Wire `app/chat/page.tsx` — ChatWindow + ConversationList side by side
- [ ] Conversation title auto-generation (first message substring)
- [ ] Load past conversation when clicking sidebar item
- [ ] Delete conversation
- [ ] Tool call/result display in MessageBubble (collapsible)

**Done when:** You can start a new chat, see history in the sidebar, load an old chat, and see tool calls rendered.

---

### Day 3 — Memory System
**Goal: Jarvis remembers things across conversations.**

- [ ] Build `stores/memoryStore.ts`
- [ ] Build `components/memory/MemoryCard.tsx` + `MemorySearch.tsx`
- [ ] Wire `app/memory/page.tsx` — list, search, create, delete memories
- [ ] Wire `save_memory` + `search_memory` tools into chat pipeline
- [ ] Auto-inject top-3 relevant memories into chat system prompt on each turn
- [ ] Memory creation via chat: "remember that..." triggers tool call

**Done when:** You tell Jarvis your name in chat. Next conversation, Jarvis knows your name without being told.

---

### Day 4 — File Access
**Goal: Jarvis can read, browse, and write files.**

- [ ] Create `data/uploads/` directory as the sandbox root
- [ ] Harden `/api/files` — path resolution, size limits (5MB read, 1MB write)
- [ ] Add `/api/files/upload` multipart endpoint
- [ ] Build `components/files/FileExplorer.tsx` — directory tree
- [ ] Build `components/files/FilePreview.tsx` — text, markdown, JSON viewer
- [ ] Wire `app/files/page.tsx`
- [ ] Chat: "read my resume.pdf" calls `read_file` tool and returns content

**Done when:** You can browse `/data/uploads/`, upload a file, and ask Jarvis to summarize it.

---

### Day 5 — Browser Agent
**Goal: Jarvis can search the web and visit URLs.**

- [ ] Install Playwright: `npx playwright install chromium --with-deps`
- [ ] Build `app/api/browser/route.ts` — launch/use/close single Chromium instance
- [ ] Implement `action: "search"` — DuckDuckGo, returns top-5 results
- [ ] Implement `action: "navigate"` — visit URL, extract `<main>` text content
- [ ] Implement `action: "extract"` — full page text strip
- [ ] Add `browser_search` + `browser_navigate` to Claude tool registry
- [ ] 30-second timeout per browser action

**Done when:** You ask "what's the weather in Brisbane?" and Jarvis browses to find an answer.

---

### Day 6 — Task Manager
**Goal: Jarvis manages your to-do list.**

- [ ] Build `components/tasks/TaskList.tsx` — grouped by priority/status
- [ ] Build `components/tasks/TaskCard.tsx` — inline edit status/priority
- [ ] Wire `app/tasks/page.tsx`
- [ ] Chat: "add task: review CV" → `create_task` tool → appears in /tasks
- [ ] Status update via UI (pending → in-progress → done)
- [ ] Filter by status, sort by priority + due date

**Done when:** You create 3 tasks via chat, go to /tasks, change one to done.

---

### Day 7 — Settings + Polish
**Goal: Stable, coherent product with no broken pages.**

- [ ] Build `app/settings/page.tsx` — ANTHROPIC_API_KEY input, model selector
- [ ] Persist settings via `/api/settings` (Settings table)
- [ ] Wire settings into Jarvis system prompt (inject user name etc.)
- [ ] Dashboard `app/page.tsx` — recent conversations, task count, memory count
- [ ] Sidebar badge counts (task count, memory count)
- [ ] Error boundaries on all pages
- [ ] Test full flow: chat → memory → files → browser → tasks

**Done when:** App is end-to-end functional on all 5 core pages with no console errors.

---

## What Deferred MVP Looks Like (Week 2+)

Once the core 5 features are stable:

- **Voice** — OpenAI Whisper STT + TTS-1. One week after MVP.
- **Job Assistant** — Resume upload + cover letter generation. Resume table is ready.
- **Semantic Memory** — Add LanceDB, embed memories on save, replace keyword search.
- **Research Page** — Multi-source search + report generation.
- **Web UI polish** — Animations, mobile layout, onboarding flow.

---

## Key Constraints

1. **No code runs outside `data/` directory.** File agent is sandboxed. Period.
2. **One Playwright instance at a time.** No concurrent browser actions.
3. **Memory search is keyword-only in MVP.** No `vectorId`, no embeddings, no LanceDB.
4. **No auth, no multi-user.** This is a single-user local tool.
5. **API key stored in DB Settings table.** Never committed to git.
6. **Claude claude-sonnet-4-6 only.** No model switching in MVP.
