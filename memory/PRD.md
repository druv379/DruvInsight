# Explore Insights — PRD

## What
Mobile-first TikTok-style AI insight discovery app. React (CRA + Craco) + FastAPI + MongoDB.
Two entry vectors from the Landing page:
1. **Hot Now · India** — a swipeable pulse feed of the day's viral moments across politics,
   Bollywood, cricket, tech, internet drama and youth culture. Curated for 20–30-year-old
   urban Indians. Double-tap / "Go deeper" on any card launches the normal Directions →
   12-card research flow with that story pre-seeded.
2. **Pick a spark / Type a topic** — the existing interest-onboarding and topic-input flows,
   now sitting *below* the Hot Now feed.

Recursion at the heart of the UX: hot-card → directions → 12-card deep feed all use the
same vertical-swipe gesture and the same dark-editorial card language.

## Stack
- Frontend: React 19, Tailwind, framer-motion, react-router v7, sonner, @phosphor-icons/react
- Backend: FastAPI, Motor (Mongo), Tavily search, emergentintegrations (OpenAI gpt-5.4, TTS/STT)

## Env keys used
- MONGO_URL, DB_NAME=insight_swipe
- EMERGENT_LLM_KEY
- TAVILY_API_KEY (rotated to `tvly-dev-1CI0o3-…`)

## Session 3 fixes — Hot Now Landing feed (upgraded)
1. **12 hot cards, not 6.** Two blueprints per broad theme:
   Politics · Geopolitics · Bollywood · Box Office · Cricket · IPL/BCCI ·
   Startups · AI & Big Tech · Reddit/X · Instagram/Reels · Culture · Music —
   each with its own hand-crafted persona rail.
2. **No empty slots — 3-tier fallback per blueprint:**
   (a) primary Tavily news search → LLM synth
   (b) fallback broader query (news, then general) → LLM synth
   (c) last-resort LLM-only card from the persona's core knowledge.
   Only returns null if the LLM is completely down.
3. **SSE streaming** — new `GET /api/insights/hot/stream` fans out all 12
   blueprints in parallel and emits each card as its blueprint finishes
   (`{phase:'card', card:{…}}`). Batched `/insights/hot` still available.
   20-minute in-memory cache; if hit, cache flushes through the stream
   in one burst.
4. **`HotFeed.jsx` now consumes the SSE** — first card unblocks the UI,
   subsequent 11 stream in progressively with a "Loading N/12" chip.
5. **"Hot" pill in header** — new `HotHeaderPill.jsx`. Compact (28px, icon
   only on narrow screens), sits in the top bar on Feed, Directions, Saved
   and MyInterests. Navigates to `/?hot=1` which triggers Landing to
   smooth-scroll to the Hot Now section on mount.
6. **`Landing.jsx`** — reads `?hot=1` and scroll-into-view's the section
   so returning users hit the pulse deck instantly.

## Session 2 fixes (still active)
- 1 rail per interest, hand-curated PERSONA_LIBRARY (28+ archetypes).
- Anti-mix directive on every rail's insight synthesis.
- Persona pill on every card.
- Chat streams inline in InsightSheet (bubble UX).
- Tavily quota-exceeded surfaces actionable error.

## Status
- All services running. Landing page renders Hot Now feed on load; swipe works; Go deeper
  correctly launches Directions with pre-seeded topic; existing flows untouched.

## Backlog
- Pull-to-refresh on the Hot Now stack for hourly re-curation.
- Server-Sent Events on `/insights/hot` so cards stream in as each blueprint finishes.
- Per-persona subtle colour tint on cards (already accented per category in Hot Now).
- Snapshot / share-as-image via html-to-image for a viral loop.
