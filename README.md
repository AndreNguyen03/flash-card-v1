# FlashLearn

A personal flashcard and spaced repetition app for long-term knowledge retention.  
Runs natively on **Windows, macOS, Linux** (desktop) and **Android, iOS** (mobile) with real-time sync via Supabase.

---

## Features

| Feature | Description |
|---|---|
| Topic Management | Create, edit, delete topics (Spring Boot, Kafka, SQL, etc.) |
| Flashcard Management | Create, edit, delete flashcards with question / answer |
| Study Mode | Question → Reveal Answer → Self-rate (Again / Hard / Good / Easy) |
| Mixed Review | Shuffle cards from multiple topics to reduce order memorization |
| Weak Cards | Focus on cards with high error rates |
| Due Cards | Only show cards scheduled for review today (default mode) |
| Spaced Repetition | Simple scheduling — Again 10 min, Hard 1 day, Good 3 days, Easy 7 days |
| Statistics Dashboard | Streaks, due count, weak count, reviews today |
| Desktop Overlay | Always-on-top glass window with global hotkeys (Alt+Q / Alt+A) |
| Real-time Sync | Changes on desktop appear on mobile within seconds, and vice versa |
| Import / Export | Full JSON backup and restore |
| Dark / Light Mode | System-aware theme |

---

## Tech Stack

### Desktop
| Layer | Technology |
|---|---|
| Framework | [Tauri 2](https://tauri.app/) |
| UI | React 19 + TypeScript |
| Styling | Tailwind CSS 3 |
| Routing | React Router v6 |
| State | Zustand |
| Bundler | Vite 6 |

### Mobile
| Layer | Technology |
|---|---|
| Framework | [Expo](https://expo.dev/) SDK 52 |
| UI | React Native 0.76 + TypeScript |
| Styling | NativeWind 4 (Tailwind for React Native) |
| Routing | Expo Router 4 (file-based) |
| State | Zustand |

### Backend
| Layer | Technology |
|---|---|
| Auth | Supabase Auth (email + password) |
| Database | Supabase PostgreSQL |
| Real-time | Supabase Realtime |
| Security | Row Level Security (RLS) on all tables |

### Shared Packages
| Package | Purpose |
|---|---|
| `@flashlearn/shared-types` | TypeScript types — User, Topic, Flashcard, Database schema |
| `@flashlearn/shared-utils` | Scheduling logic, Supabase client factory |

---

## Monorepo Structure

```
flash-card-v1/
├── apps/
│   ├── desktop/                  Tauri + React app
│   │   ├── src/
│   │   │   ├── api/              Supabase query functions
│   │   │   ├── lib/              Supabase client instance
│   │   │   ├── pages/            Route-level page components
│   │   │   ├── routes/           React Router route definitions
│   │   │   └── store/            Zustand global state
│   │   └── src-tauri/            Rust / Tauri configuration
│   │       ├── capabilities/     Permission declarations
│   │       ├── src/              Rust entry points
│   │       ├── Cargo.toml
│   │       └── tauri.conf.json
│   └── mobile/                   Expo app
│       ├── app/                  Expo Router file-based routes
│       │   ├── (tabs)/           Bottom tab screens
│       │   └── _layout.tsx       Root layout
│       └── src/
│           ├── lib/              Supabase client instance
│           ├── store/            Zustand global state
│           └── types/            Ambient type declarations
├── packages/
│   ├── shared-types/             Domain models + Supabase Database type
│   └── shared-utils/             Scheduling algorithm + Supabase factory
├── .env.example                  Root env vars reference
├── eslint.config.mjs             ESLint 9 flat config
├── .prettierrc                   Prettier config
├── tsconfig.base.json            Base TypeScript strict config
└── pnpm-workspace.yaml           pnpm workspace + build allowlist
```

---

## Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 20 | [nodejs.org](https://nodejs.org) |
| pnpm | ≥ 11 | `npm install -g pnpm` |
| Rust + Cargo | stable | [rustup.rs](https://rustup.rs) — required for desktop only |
| MSVC Build Tools | — | Windows only — [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) |
| Supabase account | — | [supabase.com](https://supabase.com) — free tier is enough |

---

## Setup

### 1. Clone and install dependencies

```bash
git clone <repo-url> flash-card-v1
cd flash-card-v1
pnpm install
```

### 2. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a new project.
2. In your project dashboard: **Settings → API**
3. Copy **Project URL** and **anon / public key**.

### 3. Configure environment variables

**Desktop** — create `apps/desktop/.env`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

**Mobile** — create `apps/mobile/.env`:
```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

### 4. Run database migrations

Apply the SQL schema in your Supabase project via **SQL Editor** (migrations will be provided in the Database phase).

---

## Runbook

### Start the desktop app (Vite UI only — no native window)

Use this during UI development — fast HMR, no Rust compile needed.

```bash
pnpm --filter @flashlearn/desktop dev:vite
```

Opens at **http://localhost:1420**

---

### Start the desktop app (full Tauri native window)

Compiles Rust + starts Vite dev server + opens a native window.  
First run is slow (~2–5 min) while Cargo downloads and compiles dependencies.

```bash
pnpm dev:desktop
```

---

### Start the mobile app

```bash
pnpm dev:mobile
```

Metro bundler starts at **http://localhost:8081**.

Then open on a device or emulator:

| Target | Command |
|---|---|
| Expo Go (phone) | Scan the QR code shown in the terminal |
| Android emulator | Press `a` in the Metro terminal |
| iOS simulator | Press `i` in the Metro terminal (macOS only) |
| Web browser | Press `w` in the Metro terminal |

---

### Type checking

```bash
# All packages at once
pnpm typecheck

# Single package
pnpm --filter @flashlearn/desktop typecheck
pnpm --filter @flashlearn/mobile typecheck
```

---

### Lint

```bash
# All packages at once
pnpm lint

# Single package
pnpm --filter @flashlearn/desktop lint
pnpm --filter @flashlearn/mobile lint
```

---

### Format

```bash
pnpm format
```

---

### Build desktop for production

Produces a native installer (`.exe` on Windows, `.dmg` on macOS, `.AppImage` on Linux).

```bash
pnpm build:desktop
```

Output: `apps/desktop/src-tauri/target/release/bundle/`

---

### Build mobile for production

```bash
# Export static web bundle
pnpm build:mobile

# Or use EAS Build for native binaries (requires Expo account)
npx eas build --platform android
npx eas build --platform ios
```

---

## Environment Variables Reference

| Variable | App | Description |
|---|---|---|
| `VITE_SUPABASE_URL` | Desktop | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Desktop | Supabase anon/public key |
| `EXPO_PUBLIC_SUPABASE_URL` | Mobile | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Mobile | Supabase anon/public key |

> The anon key is safe to expose in client apps — Row Level Security ensures users can only access their own data.

---

## Spaced Repetition Algorithm

| Rating | Next Review | Review Level |
|---|---|---|
| **Again** | +10 minutes | reset to 0 |
| **Hard** | +1 day | 1 |
| **Good** | +3 days | 2 |
| **Easy** | +7 days | 3 |

A card is **due** when `next_review_at <= now()`.  
A card is **weak** when `wrong_count / (correct_count + wrong_count) > 30%`.

---

## Key Engineering Rules

- All user data is isolated via Supabase RLS — users can never see each other's data.
- Conflict resolution uses **last-write-wins** (`updated_at` is the source of truth).
- Soft deletes via `deleted_at` — no hard deletes on user data.
- All timestamps are UTC.
- No full dataset loads — all queries are paginated and filtered at the database level.

---

## Development Workflow

1. Pick a phase from the PRD.
2. Implement only what is defined in that phase.
3. Run `pnpm typecheck` and `pnpm lint` — both must pass.
4. Complete the manual test checklist for the phase.
5. Document architecture decisions and known limitations.
6. Get phase accepted before starting the next one.
