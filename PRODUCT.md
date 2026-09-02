# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: static HTML/CSS with Tailwind CDN — landing page is standalone marketing surface, not app code; chosen for fastest delivery, no build step, easy to host.

## Users

Primary: Mọi người — học sinh, sinh viên, developer, người đi làm, bất kỳ ai muốn ghi nhớ kiến thức bền vững. Needs fast, simple creation and daily review with minimal load, forecast to avoid overload.
Context: commuter/short-break review on mobile, deep work creation on desktop, offline-first.

## Product Purpose

FlashLearn is a 100% Free Spaced Repetition Flashcard App (Desktop via Tauri Windows/macOS + Mobile iOS/Android) that makes knowledge stick with smart scheduling, AI-assisted creation, and accurate forecast. Success = user retains more with less daily time, returns daily via streak, perceives product as fast, intelligent, focus-driven.

## Positioning

Unlike Anki/Quizlet (complex or paywalled, no accurate forecast, no dev-focused cross-platform polish), FlashLearn is free forever, no ads/limits, with 7-14 day forecast chart, real-time desktop↔mobile sync, AI Import in seconds, and Focus Mode (Alt+Q overlay) — built developer-friendly.

## Operating Context

Workflows: Create topic → AI Import or manual → Dashboard with Forecast + Heatmap → Study Due/Weak/Mixed → Focus overlay → Sync via QR (mobile).
Environments: Desktop wide screen for creation, mobile thumb-zone for review; offline-first with local SQLite, sync when online.
Rituals: daily review (forecast), streak, weekly heatmap.

## Capabilities and Constraints

Capabilities: Forecast chart 7-14d, cross-platform sync (realtime + QR), AI Import (PDF/DOCX/TXT → flashcards), Focus Mode, Activity Heatmap, Spaced Repetition scheduling, Export/Import JSON.
Constraints: Tauri + Expo stack, must work offline, data in local SQLite, free model (no credit paywall on landing per brief — landing shows "Why Free" not pricing).
Terminology: Topic, Flashcard, Due, Weak, Mixed Review, Forecast, Streak.
Undecided: exact download links (store URLs), legal Terms/Privacy URLs.

## Brand Commitments

Name: FlashLearn (FL mark). Voice: Fast, Intelligent, Developer-friendly, Focus-driven. Style ref: Linear.app / Raycast / Vercel — Clean Modern SaaS, Dark/Light hybrid, Deep Slate #050510/#0F172A, Neon Purple #7B61FF → Cyan #00FFFF gradient. No existing logo asset — use FL gradient mark.

## Evidence on Hand

- Repo: apps/desktop (Vite+React+Tailwind), apps/mobile (Expo), landing.html incumbent (Glassmorphism variant, needs de-AI polish).
- Copy: Master Prompt hero/badge/CTAs/features (6 sections) provided by user, Vietnamese.
- No real testimonials, no store links, no analytics yet — do not fabricate 50k+ as verified fact, treat as marketing claim to keep or replace with honest proof.

## Product Principles

1. Speed over ceremony — every interaction <200ms, keyboard-first.
2. Forecast honesty — show true upcoming load, never hide overload.
3. Free is a promise — all core learning features unlocked, no dark patterns.
4. Craft in details — precise spacing, typography, motion that feels engineered, not AI-generic.

## Accessibility & Inclusion

Target WCAG 2.2 AA: keyboard focus visible, 4.5:1 text contrast on dark, reduced-motion respected, touch targets ≥44pt, Vietnamese/English i18n.
