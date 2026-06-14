# Prince Jarvis — Phase 1 to Phase 10 Roadmap
**Local-first autonomous AI OS. Built for Prince. Inspired by Iron Man.**

---

## Current State (Baseline)

All 9 pages and API routes exist. Core lib (jarvis.ts, db.ts, tools.ts) is written.
Missing: Zustand stores, React hooks, wired UI, working chat stream, voice, Ollama, browser agent, computer control.

---

## Phase 1 — Working MVP (Week 1–2)
**Goal: The app runs. Chat works. Memory persists. Files accessible.**

### Deliverables
- `stores/chatStore.ts` — conversation list, active conversation, messages
- `stores/settingsStore.ts` — API keys, model preference, user name
- `stores/memoryStore.ts` — memory list + search state
- `hooks/useStream.ts` — SSE EventSource reader with reconnect
- `hooks/useChat.ts` — wraps API, feeds chatStore, handles tool display
- Fix `app/api/chat/route.ts` — correct Anthropic SDK streaming (`.stream()`)
- Fix `lib/agents/tools.ts` — path traversal guard on all file tools
- Wire `app/layout.tsx` → `<AppShell>` with sidebar + header
- Wire `app/page.tsx` → Dashboard (recent chats, task count, memory count)
- Wire `app/chat/page.tsx` → ChatWindow + ConversationList
- Wire `app/memory/page.tsx` → MemoryCard list + search
- Wire `app/files/page.tsx` → FileExplorer + FilePreview (sandboxed to data/)
- Wire `app/tasks/page.tsx` → TaskList with status/priority filter
- Wire `app/settings/page.tsx` → API key input + model selector
- Add `/api/files/upload` multipart endpoint
- Real web_search: DuckDuckGo scrape or Brave Search API
- Auto-inject top-3 memories into every chat turn system prompt

### Done When
> You open the app, see the dashboard, chat with Jarvis, it remembers your name next session, you can browse and upload files, create tasks via chat.

---

## Phase 2 — Voice Interface (Week 3–4)
**Goal: Talk to Jarvis. Jarvis talks back. "Hey Jarvis" wakes it up.**

### Deliverables
- `components/voice/VoiceButton.tsx` — mic toggle with pulse animation
- `components/voice/WaveformVisualizer.tsx` — live audio waveform canvas
- `hooks/useVoice.ts` — MediaRecorder, blob to API, playback
- `app/api/voice/transcribe/route.ts` — OpenAI Whisper STT (multipart audio → text)
- `app/api/voice/speak/route.ts` — OpenAI TTS-1 (text → mp3 stream)
- Wake word detection: browser `SpeechRecognition` API always-on, triggers on "Jarvis"
- Auto-read responses aloud when voice mode is active
- Voice mode toggle in Header (hotkey: `Ctrl+Space`)
- Fallback: macOS `say` command via system TTS if OpenAI key unavailable
- Voice visual indicator in status bar

### Tech
- STT: OpenAI Whisper (`whisper-1`) via `/api/voice/transcribe`
- TTS: OpenAI TTS-1 (`tts-1`, voice: `onyx`) via `/api/voice/speak`
- Wake word: `window.SpeechRecognition` continuous mode, keyword match
- Audio playback: Web Audio API

### Done When
> You say "Hey Jarvis, what tasks do I have today?" — it transcribes, processes, responds in voice.

---

## Phase 3 — Ollama Local Models (Week 5–6)
**Goal: Jarvis runs 100% offline. Cloud APIs become optional.**

### Deliverables
- `lib/model-router.ts` — unified LLM client: routes to Ollama / Claude / OpenAI
- `app/api/ollama/route.ts` — proxy to local Ollama at `localhost:11434`
- `app/api/ollama/models/route.ts` — list installed models
- Ollama streaming support (line-delimited JSON → SSE)
- Settings: model selector with Ollama model list dropdown
- Task routing logic:
  - Heavy reasoning / tool-use → Claude claude-sonnet-4-6 (default)
  - Quick responses / drafts → `llama3.2` or `mistral` via Ollama
  - Code generation → `codellama` or `deepseek-coder` via Ollama
  - Embeddings → `nomic-embed-text` via Ollama (replaces OpenAI embeddings)
- Status bar: show active model + provider (local/cloud)
- Graceful fallback: if Claude API down → Ollama; if Ollama down → error

### Ollama Models to Install
```bash
ollama pull llama3.2          # general chat
ollama pull mistral           # fast reasoning  
ollama pull codellama         # code tasks
ollama pull nomic-embed-text  # embeddings
ollama pull llava             # vision (Phase 5)
```

### Done When
> You disconnect from the internet. Jarvis still runs full conversations using Llama 3.2 locally. Embeddings work offline.

---

## Phase 4 — Browser Agent (Week 7–8)
**Goal: Jarvis browses the web autonomously, extracts content, fills forms.**

### Deliverables
- `lib/agents/browser.agent.ts` — stateful Playwright browser manager
- `app/api/browser/route.ts` — full browser action handler
- Actions implemented:
  - `search` — DuckDuckGo/Google, returns structured results
  - `navigate` — visit URL, extract readable content (Readability.js)
  - `extract` — scrape specific elements by CSS selector
  - `screenshot` — capture page as base64 PNG
  - `fill` — fill and submit forms (with approval gate)
  - `click` — click elements by selector or text
- Tool additions to Claude: `browser_search`, `browser_navigate`, `browser_extract`, `browser_screenshot`
- Research page wired: multi-source search → compile report
- Safety controls:
  - 30-second timeout per action
  - Screenshot logged to AuditLog on every navigation
  - Form submit requires explicit user approval
  - Blocklist: banking domains, auth pages
- Browser session persists for 5 minutes, then closes

### Done When
> "Jarvis, research the best Python libraries for PDF parsing and give me a comparison table." — Jarvis opens browser, visits 5 sources, compiles a report.

---

## Phase 5 — Computer Control (Week 9–11)
**Goal: Jarvis controls the Mac. Sees the screen. Launches apps. Automates workflows.**

### Deliverables
- `packages/computer/` — standalone Node.js package wrapping macOS automation
- Screenshot capture: macOS `screencapture` + vision via `llava` (Ollama) or Claude Vision
- App launcher: `open -a AppName` via shell
- Window manager: AppleScript for focus, resize, close
- Clipboard: read/write via `pbpaste` / `pbcopy`
- System notifications: `osascript` notification dialogs
- Keyboard/mouse control: `robotjs` (npm) or `nut.js`
- New tools in Claude registry:
  - `take_screenshot` — capture screen, optionally analyze with vision
  - `launch_app` — open any macOS app
  - `type_text` — type text into focused window
  - `press_key` — send keyboard shortcuts
  - `read_clipboard` — get clipboard content
  - `write_clipboard` — set clipboard content
  - `run_applescript` — execute AppleScript (with approval)
  - `run_shell` — execute shell command (sandboxed, with approval)
- Global hotkey daemon: background process listens for `Cmd+Shift+J`, shows Jarvis overlay
- Approval system: all destructive computer actions show modal confirmation

### Architecture
```
Jarvis (browser) → /api/computer → Node.js subprocess → macOS APIs
```

### Security Model
- Whitelist of allowed shell commands
- AppleScript restricted to non-sensitive operations
- Every action logged to AuditLog with screenshot proof
- User can deny any pending action in real-time

### Done When
> "Jarvis, take a screenshot, tell me what app is open, then open Spotify and play something." — works end-to-end without touching the keyboard.

---

## Phase 6 — Multi-Agent Architecture (Week 12–14)
**Goal: Jarvis spawns specialized sub-agents and coordinates them in parallel.**

### Deliverables
- `lib/orchestrator.ts` — agent coordinator: decomposes tasks, dispatches, aggregates
- Specialized agents (each with own system prompt + tool subset):
  - `ResearchAgent` — web search + source compilation
  - `FileAgent` — file read/write/organize/summarize
  - `BrowserAgent` — navigation + extraction
  - `ComputerAgent` — screen + keyboard + app control
  - `MemoryAgent` — store/retrieve/curate long-term memory
  - `CodeAgent` — code analysis, generation, git operations
  - `VoiceAgent` — transcription + speech coordination
  - `PlannerAgent` — task decomposition + scheduling
- Agent communication protocol: structured JSON messages with task ID
- Parallel execution: multiple agents can run simultaneously
- Agent status UI: live panel showing what each agent is doing
- Agent result aggregation: PlannerAgent synthesizes sub-agent results
- Conversation context: each sub-agent gets relevant memory injected
- Handoff: agents can spawn child agents for sub-tasks

### Orchestration Flow
```
User: "Research remote Python jobs, update my resume, draft 3 cover letters"
  │
  ▼
PlannerAgent decomposes into 3 parallel tasks:
  ├── ResearchAgent → scrapes job listings
  ├── FileAgent → reads current resume
  └── MemoryAgent → retrieves career goals
  │
  ▼
PlannerAgent synthesizes → spawns CodeAgent for resume edit
  │
  ▼
3× sequential: BrowserAgent fills job applications
```

### Done When
> One command triggers 4+ agents working in parallel. You watch them complete tasks in the agent status panel.

---

## Phase 7 — Semantic Memory (Week 15–17)
**Goal: Jarvis has a real long-term memory that understands meaning, not just keywords.**

### Deliverables
- `packages/memory/` — standalone vector memory package
- LanceDB embedded vector store at `data/vectors/`
- `lib/embeddings.ts` — embedding generation:
  - Local: `nomic-embed-text` via Ollama
  - Cloud fallback: OpenAI `text-embedding-3-small`
- Memory pipeline:
  1. After every conversation turn → extract facts/preferences/goals via Claude
  2. Embed each memory → store in LanceDB
  3. Before every turn → semantic search top-5 relevant memories
  4. Inject into system prompt as context
- Memory types: `preference`, `fact`, `goal`, `project`, `person`, `event`
- Memory importance scoring (1-10) with decay over time
- Memory deduplication: merge similar memories automatically
- Memory UI: semantic search, cluster view, timeline view, importance editor
- Memory export: JSON dump of all memories
- Forgetting: user can mark memories to expire after N days

### Memory Injection Format
```
[RELEVANT MEMORIES]
• Prince prefers TypeScript over JavaScript (importance: 9)
• Current job search: IT/software roles in Brisbane (importance: 8)
• Prince's MacBook Pro M3 has 36GB RAM, prefers local AI (importance: 7)
```

### Done When
> You mention your coffee preference once. Three weeks later in a new conversation, Jarvis references it without being asked.

---

## Phase 8 — Task Planning & Autonomous Execution (Week 18–21)
**Goal: Give Jarvis a goal. It plans, executes, verifies, and reports — without hand-holding.**

### Deliverables
- `lib/planner.ts` — goal → step decomposition using LLM chain-of-thought
- `lib/executor.ts` — step execution with retry + error recovery
- `lib/verifier.ts` — checks output against expected criteria
- `app/api/automation/route.ts` — long-running task management
- Task types:
  - `one-shot` — single tool call
  - `sequential` — ordered steps, each depends on last
  - `parallel` — independent steps run simultaneously
  - `conditional` — branch based on intermediate results
  - `scheduled` — run at a specific time or interval
- Background execution: tasks run even if browser tab is closed
- Real-time progress: SSE stream shows step-by-step progress
- Task recovery: failed steps retry up to 3× with adjusted approach
- Approval gates: tasks pause for user confirmation at flagged steps
- Goal tracking UI: Kanban board of active plans with step status
- Scheduling: cron-like scheduler (`data/schedules.json`)

### Example Autonomous Task
```
Goal: "Every Monday at 9am, check for new Python developer jobs in Brisbane,
       filter to $80k+, save the top 3 to my jobs list, and notify me."

Plan:
  Step 1: browser_search("Python developer jobs Brisbane site:seek.com.au")
  Step 2: browser_extract(each result URL) → parse salary, role, company
  Step 3: filter(salary >= 80000)
  Step 4: create_task(top 3 results) for each
  Step 5: send_notification("Found 3 new jobs")
```

### Done When
> You set a recurring goal. Monday morning, Jarvis runs it automatically and shows you results.

---

## Phase 9 — Self-Improvement Logs (Week 22–25)
**Goal: Jarvis learns from its mistakes, tracks its quality, and improves over time.**

### Deliverables
- `lib/self-log.ts` — decision + outcome logging
- `app/api/self-log/route.ts` — CRUD for improvement log
- `app/self-log/page.tsx` — improvement log viewer

#### What Gets Logged
- Every tool call: input, output, latency, success/failure
- Every task plan: steps proposed vs. steps actually executed
- Every user correction: "no, don't do that" → saves as behavioral rule
- Every conversation rating (thumbs up/down)
- Response quality metrics: token count, latency, tool calls used

#### Behavioral Rules Engine
- `data/rules.json` — persistent behavioral rules extracted from feedback
- Example rules auto-generated:
  - "User prefers bullet points over paragraphs for lists"
  - "When reading code files, always show line numbers"
  - "Never suggest deleting files without showing what will be deleted first"
- Rules injected into system prompt for every conversation
- Rules editor UI: view, edit, delete, add rules manually

#### Performance Dashboard
- Agent success rate by task type
- Average response latency per model
- Tool call frequency heatmap
- Memory retrieval hit rate
- Weekly summary report (auto-generated Sunday night)

#### Model Fine-tuning Prep (future)
- All conversations + ratings exported in JSONL format
- Ready for OpenAI fine-tuning or Ollama Modelfile customization
- Curated dataset viewer in settings

### Done When
> Jarvis makes an error, you correct it. The next time it faces the same situation, it applies the rule automatically without being told again.

---

## Phase 10 — Desktop App & Production (Week 26–30)
**Goal: Jarvis is a native Mac app. Instant access. System-level integration. Ships as a product.**

### Deliverables
- **Tauri wrapper**: Next.js app bundled as native macOS `.app`
  - System tray icon with status (thinking / idle / voice)
  - Global hotkey: `Cmd+Shift+J` → overlay window
  - Auto-launch on macOS login
  - Native file picker for uploads
  - Dock icon badge (pending tasks)
- **Offline-first architecture**:
  - All data stays local (`~/Library/Application Support/PrinceJarvis/`)
  - No cloud dependency — Ollama handles everything offline
  - Cloud APIs (Claude, OpenAI) as optional enhancements
- **Auto-updater**: Tauri's built-in updater via GitHub releases
- **Data management**:
  - Full backup: `Export All` → encrypted zip
  - Restore from backup
  - Data wipe with confirmation
- **Onboarding wizard**: first-launch setup for API keys + Ollama check
- **Privacy controls**:
  - Microphone access toggle
  - Screen recording access toggle
  - Network access toggle (disable all cloud APIs)
  - Activity log review + purge
- **Performance**:
  - SQLite WAL mode for concurrent reads
  - Response cache for repeated queries
  - Background model warm-up (Ollama models pre-loaded)

### Distribution
```
GitHub Releases → .dmg (Apple Silicon + Intel universal)
Auto-signed with Apple Developer ID
No App Store — direct download only (local-first philosophy)
```

### Done When
> Fresh Mac. Install .dmg. Open app. Say "Hey Jarvis" within 60 seconds. No internet required.

---

## Phase Summary

| Phase | Capability | Est. Duration | Primary Tech |
|-------|-----------|---------------|--------------|
| 1 | Working MVP — chat, memory, files, tasks | 2 weeks | Next.js, Prisma, Anthropic SDK |
| 2 | Voice — STT, TTS, wake word | 2 weeks | Whisper, TTS-1, Web Speech API |
| 3 | Ollama local models — offline AI | 2 weeks | Ollama, llama3.2, nomic-embed |
| 4 | Browser agent — search, navigate, scrape | 2 weeks | Playwright, Readability.js |
| 5 | Computer control — screen, keyboard, apps | 3 weeks | AppleScript, robotjs, llava |
| 6 | Multi-agent — orchestrator, parallel tasks | 3 weeks | Agent protocol, SSE, Orchestrator |
| 7 | Semantic memory — vector search, recall | 3 weeks | LanceDB, nomic-embed-text |
| 8 | Task planning — autonomous execution | 4 weeks | Planner/Executor/Verifier loop |
| 9 | Self-improvement — rules, metrics, feedback | 4 weeks | Rule engine, JSONL logging |
| 10 | Desktop app — native Mac, offline-first | 5 weeks | Tauri, auto-updater, tray |

**Total estimated: ~30 weeks (7–8 months) from Phase 1 start**

---

## Tech Stack Summary

```
Layer              | Tech
───────────────────┼────────────────────────────────────────
UI                 | Next.js 16, React 19, Tailwind v4, shadcn/ui
State              | Zustand
Database           | SQLite via Prisma (→ PostgreSQL if cloud)
Vector store       | LanceDB (embedded, no server)
AI (cloud)         | Claude claude-sonnet-4-6, OpenAI GPT-4o, Whisper, TTS-1
AI (local)         | Ollama: llama3.2, codellama, mistral, nomic-embed, llava
Browser automation | Playwright (Chromium)
Computer control   | AppleScript, robotjs / nut.js, screencapture
Desktop app        | Tauri (Rust + WebView)
Background jobs    | Node.js worker_threads + cron scheduler
Agent protocol     | JSON message passing over internal API
```

---

## Active Phase

**Currently: Phase 1**
Next task: Wire Zustand stores + hooks, fix chat streaming, connect all pages.

See `MVP.md` for the Day 1–7 execution checklist.
