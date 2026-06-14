# Prince Jarvis — Personal AI Operating System
## Complete Implementation Blueprint

---

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    PRINCE JARVIS                             │
├─────────────────────────────────────────────────────────────┤
│  FRONTEND (Next.js 14 App Router + TypeScript + Tailwind)   │
│  ┌────────┐ ┌───────┐ ┌───────┐ ┌──────┐ ┌──────────────┐ │
│  │  Chat  │ │ Files │ │ Jobs  │ │Study │ │   Research   │ │
│  └────────┘ └───────┘ └───────┘ └──────┘ └──────────────┘ │
│  ┌────────┐ ┌───────┐ ┌───────────────────────────────────┐ │
│  │ Voice  │ │Memory │ │       Dashboard / Settings        │ │
│  └────────┘ └───────┘ └───────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────┤
│  API LAYER (Next.js API Routes + Express WebSocket Server)  │
│  ┌─────────────────────────────────────────────────────────┐│
│  │  /api/chat  /api/memory  /api/files  /api/browser       ││
│  │  /api/jobs  /api/study   /api/voice  /api/research      ││
│  └─────────────────────────────────────────────────────────┘│
├─────────────────────────────────────────────────────────────┤
│  AGENT LAYER                                                 │
│  ┌──────────┐ ┌─────────┐ ┌────────┐ ┌────────┐ ┌───────┐ │
│  │  Chat    │ │ Browser │ │  File  │ │  Job   │ │ Study │ │
│  │  Agent   │ │  Agent  │ │  Agent │ │  Agent │ │ Agent │ │
│  └──────────┘ └─────────┘ └────────┘ └────────┘ └───────┘ │
│  ┌──────────┐ ┌─────────┐ ┌────────────────────────────┐   │
│  │ Research │ │  Code   │ │        Voice Agent         │   │
│  │  Agent   │ │  Agent  │ └────────────────────────────┘   │
│  └──────────┘ └─────────┘                                   │
├─────────────────────────────────────────────────────────────┤
│  AI PROVIDER LAYER                                           │
│  ┌──────────────┐ ┌────────────┐ ┌────────────────────────┐│
│  │  Anthropic   │ │  OpenAI    │ │  Ollama (Local Models) ││
│  │  Claude 4.x  │ │  GPT-4o    │ │  llama3 / mistral      ││
│  └──────────────┘ └────────────┘ └────────────────────────┘│
├─────────────────────────────────────────────────────────────┤
│  MEMORY & STORAGE LAYER                                      │
│  ┌──────────────┐ ┌────────────────┐ ┌────────────────────┐│
│  │  SQLite DB   │ │  Vector Store  │ │  File System Store ││
│  │  (Prisma)    │ │  (LanceDB)     │ │  (Local FS)        ││
│  └──────────────┘ └────────────────┘ └────────────────────┘│
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Folder Structure

```
prince-jarvis/
├── apps/
│   ├── web/                          # Next.js 14 frontend
│   │   ├── app/
│   │   │   ├── (dashboard)/
│   │   │   │   ├── page.tsx          # Dashboard home
│   │   │   │   ├── chat/
│   │   │   │   │   └── page.tsx      # Chat interface
│   │   │   │   ├── files/
│   │   │   │   │   └── page.tsx      # File manager
│   │   │   │   ├── jobs/
│   │   │   │   │   └── page.tsx      # Job assistant
│   │   │   │   ├── study/
│   │   │   │   │   └── page.tsx      # Study assistant
│   │   │   │   ├── research/
│   │   │   │   │   └── page.tsx      # Research agent
│   │   │   │   ├── memory/
│   │   │   │   │   └── page.tsx      # Memory viewer
│   │   │   │   ├── tasks/
│   │   │   │   │   └── page.tsx      # Task manager
│   │   │   │   └── settings/
│   │   │   │       └── page.tsx      # Settings
│   │   │   ├── api/
│   │   │   │   ├── chat/
│   │   │   │   │   └── route.ts      # Streaming chat
│   │   │   │   ├── memory/
│   │   │   │   │   └── route.ts      # Memory CRUD
│   │   │   │   ├── files/
│   │   │   │   │   └── route.ts      # File operations
│   │   │   │   ├── browser/
│   │   │   │   │   └── route.ts      # Browser automation
│   │   │   │   ├── voice/
│   │   │   │   │   └── route.ts      # STT/TTS
│   │   │   │   ├── jobs/
│   │   │   │   │   └── route.ts      # Job assistant
│   │   │   │   ├── research/
│   │   │   │   │   └── route.ts      # Research
│   │   │   │   └── upload/
│   │   │   │       └── route.ts      # File upload
│   │   │   ├── layout.tsx
│   │   │   └── globals.css
│   │   ├── components/
│   │   │   ├── ui/                   # shadcn/ui components
│   │   │   ├── chat/
│   │   │   │   ├── ChatWindow.tsx
│   │   │   │   ├── MessageBubble.tsx
│   │   │   │   ├── ChatInput.tsx
│   │   │   │   ├── StreamingMessage.tsx
│   │   │   │   └── ConversationList.tsx
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Header.tsx
│   │   │   │   └── StatusBar.tsx
│   │   │   ├── voice/
│   │   │   │   ├── VoiceButton.tsx
│   │   │   │   └── WaveformVisualizer.tsx
│   │   │   ├── files/
│   │   │   │   ├── FileExplorer.tsx
│   │   │   │   └── FilePreview.tsx
│   │   │   ├── jobs/
│   │   │   │   ├── ResumeSelector.tsx
│   │   │   │   ├── JobCard.tsx
│   │   │   │   └── ApplicationTracker.tsx
│   │   │   ├── memory/
│   │   │   │   ├── MemoryCard.tsx
│   │   │   │   └── MemorySearch.tsx
│   │   │   └── dashboard/
│   │   │       ├── QuickActions.tsx
│   │   │       └── ActivityFeed.tsx
│   │   ├── hooks/
│   │   │   ├── useChat.ts
│   │   │   ├── useVoice.ts
│   │   │   ├── useMemory.ts
│   │   │   └── useStream.ts
│   │   ├── lib/
│   │   │   ├── api.ts               # API client helpers
│   │   │   └── utils.ts
│   │   ├── stores/
│   │   │   ├── chatStore.ts         # Zustand stores
│   │   │   ├── memoryStore.ts
│   │   │   └── settingsStore.ts
│   │   ├── types/
│   │   │   └── index.ts
│   │   ├── public/
│   │   ├── next.config.ts
│   │   ├── tailwind.config.ts
│   │   └── package.json
│   │
│   └── server/                       # Standalone backend (optional)
│       ├── src/
│       │   ├── agents/
│       │   ├── memory/
│       │   └── browser/
│       └── package.json
│
├── packages/
│   ├── agents/                       # Shared agent logic
│   │   ├── src/
│   │   │   ├── chat.agent.ts
│   │   │   ├── browser.agent.ts
│   │   │   ├── file.agent.ts
│   │   │   ├── job.agent.ts
│   │   │   ├── study.agent.ts
│   │   │   ├── research.agent.ts
│   │   │   ├── code.agent.ts
│   │   │   └── voice.agent.ts
│   │   └── package.json
│   │
│   ├── memory/                       # Memory system
│   │   ├── src/
│   │   │   ├── vector.store.ts       # LanceDB vector operations
│   │   │   ├── memory.service.ts     # Memory CRUD + search
│   │   │   └── embeddings.ts         # Embedding generation
│   │   └── package.json
│   │
│   ├── db/                           # Database layer
│   │   ├── prisma/
│   │   │   └── schema.prisma
│   │   ├── src/
│   │   │   └── client.ts
│   │   └── package.json
│   │
│   └── shared/                       # Shared types + utils
│       ├── src/
│       │   ├── types.ts
│       │   └── constants.ts
│       └── package.json
│
├── data/                             # Local data storage
│   ├── db/                           # SQLite database file
│   ├── vectors/                      # LanceDB vector store
│   ├── uploads/                      # Uploaded files
│   ├── resumes/                      # Resume storage
│   └── exports/                      # Generated reports
│
├── .env.local
├── package.json                      # Root workspace
├── turbo.json                        # Turborepo config
└── BLUEPRINT.md
```

---

## 3. Database Schema (SQLite via Prisma)

```prisma
// packages/db/prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = "file:../../../data/db/jarvis.db"
}

model Conversation {
  id        String    @id @default(cuid())
  title     String
  mode      String    @default("chat") // chat|research|code|job|study
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
  messages  Message[]
  metadata  String?   // JSON
}

model Message {
  id             String       @id @default(cuid())
  conversationId String
  role           String       // user|assistant|system|tool
  content        String
  toolCalls      String?      // JSON array of tool calls
  toolResults    String?      // JSON array of tool results
  tokens         Int?
  model          String?
  createdAt      DateTime     @default(now())
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
}

model Memory {
  id          String   @id @default(cuid())
  type        String   // preference|project|person|goal|fact
  title       String
  content     String
  tags        String   // JSON array
  vectorId    String?  // LanceDB vector ID
  importance  Int      @default(5) // 1-10
  source      String?  // conversation ID or manual
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  expiresAt   DateTime?
}

model Resume {
  id          String   @id @default(cuid())
  name        String   // "IT Resume", "Warehouse Resume" etc
  category    String   // it|warehouse|tiling|hospitality|cleaning
  content     String   // Parsed text content
  filePath    String?  // Path to original file
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model JobApplication {
  id           String   @id @default(cuid())
  company      String
  role         String
  status       String   @default("applied") // applied|interview|rejected|offer|accepted
  url          String?
  salary       String?
  notes        String?
  resumeId     String?
  coverLetter  String?
  appliedAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

model Task {
  id          String    @id @default(cuid())
  title       String
  description String?
  status      String    @default("pending") // pending|in-progress|done|cancelled
  priority    String    @default("medium")  // low|medium|high
  dueDate     DateTime?
  tags        String    // JSON array
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

model FileRecord {
  id          String   @id @default(cuid())
  name        String
  path        String   @unique
  type        String   // pdf|docx|txt|csv|xlsx|md|image
  size        Int
  summary     String?  // AI-generated summary
  tags        String   // JSON array
  vectorId    String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model AuditLog {
  id        String   @id @default(cuid())
  action    String   // file.delete|browser.navigate|code.execute etc
  details   String   // JSON
  approved  Boolean  @default(false)
  createdAt DateTime @default(now())
}

model Settings {
  key       String @id
  value     String
  updatedAt DateTime @updatedAt
}
```

---

## 4. API Design

### Chat API
```
POST /api/chat          — Send message, returns streaming SSE
GET  /api/chat          — List conversations
GET  /api/chat/[id]     — Get conversation with messages
DELETE /api/chat/[id]   — Delete conversation
PUT  /api/chat/[id]     — Update conversation title
```

### Memory API
```
GET    /api/memory           — List memories (with search)
POST   /api/memory           — Create memory
PUT    /api/memory/[id]      — Update memory
DELETE /api/memory/[id]      — Delete memory
POST   /api/memory/search    — Semantic search
```

### Files API
```
GET    /api/files            — List files/directories
POST   /api/files/read       — Read file content
POST   /api/files/write      — Write/create file
POST   /api/files/move       — Move/rename file
DELETE /api/files            — Delete file (requires approval)
POST   /api/files/search     — Search files by content
POST   /api/upload           — Upload file
```

### Browser API
```
POST /api/browser/navigate   — Open URL
POST /api/browser/search     — Web search
POST /api/browser/extract    — Extract page content
POST /api/browser/screenshot — Take screenshot
POST /api/browser/fill       — Fill form
```

### Voice API
```
POST /api/voice/transcribe   — Whisper STT
POST /api/voice/speak        — TTS generation
GET  /api/voice/stream       — Stream audio
```

### Jobs API
```
GET    /api/jobs/resumes          — List resumes
POST   /api/jobs/resumes          — Upload/create resume
GET    /api/jobs/applications     — List applications
POST   /api/jobs/applications     — Add application
PUT    /api/jobs/applications/[id] — Update status
POST   /api/jobs/cover-letter     — Generate cover letter
POST   /api/jobs/match            — Match job to resumes
```

### Research API
```
POST /api/research/search    — Multi-source search
POST /api/research/report    — Generate report
GET  /api/research/history   — Research history
```

---

## 5. Agent Architecture

### Base Agent Pattern
Each agent follows the tool-use pattern with Claude:

```typescript
interface Agent {
  name: string
  description: string
  tools: Tool[]
  systemPrompt: string
  execute(input: AgentInput): AsyncGenerator<AgentEvent>
}
```

### Tool Registry
```typescript
// File Agent Tools
tools.fileRead     — Read file content
tools.fileWrite    — Write to file
tools.fileList     — List directory
tools.fileSearch   — Search file content
tools.fileMove     — Move/rename
tools.fileDelete   — Delete (requires approval)

// Browser Agent Tools
tools.browserNavigate  — Navigate to URL
tools.browserSearch    — Google/Bing search
tools.browserExtract   — Extract page text
tools.browserClick     — Click element
tools.browserFill      — Fill input
tools.browserScroll    — Scroll page
tools.browserScreenshot — Capture screenshot

// Memory Agent Tools
tools.memoryStore   — Save memory
tools.memorySearch  — Semantic search memories
tools.memoryUpdate  — Update memory
tools.memoryDelete  — Delete memory

// Code Agent Tools
tools.codeRun       — Execute code (sandboxed)
tools.codeAnalyze   — Analyze codebase
tools.codeSearch    — Search code patterns
tools.gitStatus     — Git status
tools.gitLog        — Git log
```

---

## 6. Memory Architecture

### Three-Layer Memory
```
Layer 1: Working Memory (in-session)
  — Current conversation context
  — Active task state
  — Tool execution results

Layer 2: Episodic Memory (SQLite + LanceDB)
  — Past conversations
  — File summaries
  — Research history
  — Searchable by semantic similarity

Layer 3: Semantic Memory (LanceDB vectors)
  — User preferences
  — Long-term facts
  — Project knowledge
  — Career goals
  — Study material
```

### Memory Flow
```
User Input
    │
    ▼
Memory Retrieval (semantic search top-5)
    │
    ▼
Context Assembly (system prompt + memories + history)
    │
    ▼
AI Response Generation
    │
    ▼
Memory Extraction (identify new facts to store)
    │
    ▼
Memory Storage (SQLite + vector embedding)
```

---

## 7. Browser Automation Architecture

```typescript
// Playwright browser pool
BrowserPool {
  max: 3 instances
  idle_timeout: 5 minutes
  
  actions: {
    navigate(url)      → page content + screenshot
    search(query)      → search results array
    extract(url, spec) → structured data
    fill(url, fields)  → form submission result
  }
  
  safety: {
    blocklist: [banking, personal-data-sites]
    require_approval: [form-submit, file-download]
    screenshot_on_action: true
    audit_log: all actions
  }
}
```

---

## 8. Voice Architecture

```
Input:  Microphone → MediaRecorder → Blob → /api/voice/transcribe
        → Whisper API → Text → Chat Pipeline

Output: AI Text → /api/voice/speak → OpenAI TTS / ElevenLabs
        → Audio Buffer → Web Audio API → Speaker

Wake Word: "Jarvis" (via browser SpeechRecognition API, always-on)
```

---

## 9. UI Design System

### Color Palette (Dark Mode - Iron Man inspired)
```css
--bg-primary:   #0a0a0f    /* Near black */
--bg-secondary: #0f0f1a    /* Dark navy */
--bg-tertiary:  #1a1a2e    /* Panel dark */
--bg-card:      #16213e    /* Card surface */
--accent-blue:  #00d4ff    /* Arc reactor blue */
--accent-gold:  #ffd700    /* Jarvis gold */
--accent-red:   #ff3d3d    /* Alert red */
--text-primary: #e8e8f0    /* Main text */
--text-muted:   #6b7280    /* Muted text */
--border:       #1e293b    /* Borders */
--glow:         #00d4ff40  /* Blue glow */
```

### Key UI Components
- Sidebar: Icon-only collapsed / labeled expanded
- Chat: Full-width message stream with streaming cursor
- Header: Jarvis logo + current mode + voice button
- Status bar: AI model indicator + memory count + connection
- Quick Actions: floating action buttons per page

---

## 10. MVP Roadmap (Phase 1 - Core)

### Week 1: Foundation
- [ ] Monorepo setup (Turborepo)
- [ ] Next.js app with layout + sidebar
- [ ] SQLite + Prisma schema + migrations
- [ ] Settings page (API keys)
- [ ] Basic chat with Claude streaming

### Week 2: Intelligence
- [ ] Tool use / function calling
- [ ] Memory system (store + search)
- [ ] File agent (read/write/search)
- [ ] Conversation history

### Week 3: Agents
- [ ] Browser agent (Playwright)
- [ ] Research agent
- [ ] Job assistant + resume management
- [ ] Voice (STT + TTS)

### Week 4: Polish
- [ ] Study assistant
- [ ] Code agent
- [ ] Dashboard with activity feed
- [ ] Audit log UI
- [ ] Export / reports

---

## 11. Step-by-Step Build Plan

```
Step 1:  Init monorepo + Next.js app
Step 2:  Install all dependencies
Step 3:  Build layout (sidebar + header + dark theme)
Step 4:  Build chat UI components
Step 5:  Set up Prisma + SQLite schema
Step 6:  Implement /api/chat with Claude streaming
Step 7:  Connect chat UI to API (useStream hook)
Step 8:  Implement conversation history
Step 9:  Build memory service (LanceDB)
Step 10: Wire memory into chat pipeline
Step 11: Build file agent + file explorer UI
Step 12: Build browser agent (Playwright)
Step 13: Build research agent
Step 14: Build job assistant (resume upload, cover letter gen)
Step 15: Build voice (Whisper STT + OpenAI TTS)
Step 16: Build study assistant
Step 17: Build code agent
Step 18: Dashboard + activity feed
Step 19: Settings page (API keys, preferences)
Step 20: Audit log + permission system
```

---

## 12. Production Deployment

### Option A: Local Desktop App (Recommended for privacy)
```bash
# Build Next.js as standalone
next build --standalone

# Wrap with Electron or Tauri for desktop app
# OR serve locally on localhost:3000
```

### Option B: Cloud Deployment
```
Vercel (Frontend)  +  Railway/Render (Backend)  +  Supabase (DB)
```

### Environment Variables
```env
ANTHROPIC_API_KEY=
OPENAI_API_KEY=
ELEVENLABS_API_KEY=   # optional, for premium TTS
DATABASE_URL=file:./data/db/jarvis.db
VECTOR_STORE_PATH=./data/vectors
UPLOAD_DIR=./data/uploads
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Tech Decisions (Rationale)

| Decision | Choice | Why |
|---|---|---|
| DB | SQLite (dev) → PostgreSQL (prod) | Zero setup, upgrade path |
| Vector | LanceDB | Embedded, no server, fast |
| Frontend | Next.js 14 App Router | API routes + RSC + streaming |
| AI | Claude primary + OpenAI fallback | Best reasoning + image |
| Voice STT | OpenAI Whisper | Best accuracy |
| Voice TTS | OpenAI TTS-1 | Fast, cheap, good quality |
| State | Zustand | Simple, no boilerplate |
| Components | shadcn/ui | Composable, unstyled base |
| Browser | Playwright | Most capable automation |
| Monorepo | Turborepo | Fast builds, shared packages |
