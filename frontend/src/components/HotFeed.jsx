import { useEffect, useRef, useState, useMemo } from "react";
import { motion, useMotionValue, animate } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Link as LinkIcon,
  Flame,
  ArrowUp,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import { streamHotTopics } from "@/lib/api";

/**
 * Hot Now — Landing-page pulse feed.
 *
 * A fixed-height vertical swipe stack shown ABOVE the interest picker.
 * Visually identical to the feed cards so the swipe affordance transfers.
 * Double-tap any card → /directions with the card's `topic` prefilled.
 *
 * Design principles:
 *   Symmetry     — every card shares the exact same footprint / layout.
 *   Repetition   — the same 5 card slots are recycled as you swipe.
 *   Recursion    — hot card → direction → 12-card deep feed (same swipe UX).
 *   Affordance   — the hint pill "Swipe up · Double-tap deeper" is visible
 *                  on the first card so a 5-year-old can drive it.
 */

const ADVANCE_DIST_FRAC = 0.14;
const ADVANCE_VELOCITY = 380;
const SNAP_STIFFNESS = 320;
const SNAP_DAMPING = 34;
const DOUBLE_TAP_MS = 320;

export default function HotFeed() {
  const navigate = useNavigate();
  const [rawCards, setRawCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [expectedTotal, setExpectedTotal] = useState(12);
  const [activeIdx, setActiveIdx] = useState(0);
  const [hasSwiped, setHasSwiped] = useState(false);
  const [containerH, setContainerH] = useState(640);
  const [genToken, setGenToken] = useState(0); // bump to trigger a regenerate
  const containerRef = useRef(null);
  const y = useMotionValue(0);
  const lastTapRef = useRef({ time: 0, timeoutId: null });

  const isRegenerating = loading && genToken > 0 && rawCards.length === 0;

  // Canonical order = blueprint_index (server-defined) so Politics/Pradhan
  // stays position 0 regardless of SSE arrival order.
  const cards = useMemo(
    () =>
      [...rawCards].sort(
        (a, b) => (a.blueprint_index ?? 0) - (b.blueprint_index ?? 0),
      ),
    [rawCards],
  );

  // Progressively load hot cards via SSE — first card unblocks the UI.
  // Re-runs whenever `genToken` changes (Regenerate button).
  useEffect(() => {
    const ac = new AbortController();
    let cancelled = false;
    (async () => {
      try {
        // First run uses cache; regenerates force fresh
        const fresh = genToken > 0;
        for await (const ev of streamHotTopics({ signal: ac.signal, fresh })) {
          if (cancelled) return;
          if (ev.phase === "start") {
            setExpectedTotal(ev.total || 12);
          } else if (ev.phase === "card" && ev.card) {
            setRawCards((cur) => [...cur, ev.card]);
            setLoading(false);
          } else if (ev.phase === "error") {
            setError(true);
            setLoading(false);
          } else if (ev.phase === "done") {
            setLoading(false);
          }
        }
      } catch (e) {
        if (!cancelled && e?.name !== "AbortError") {
          setError(true);
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
      try { ac.abort(); } catch { /* noop */ }
    };
  }, [genToken]);

  const handleRegenerate = () => {
    // Reset UI immediately so the first *new* card is felt as instant.
    setRawCards([]);
    setError(false);
    setLoading(true);
    setActiveIdx(0);
    setHasSwiped(false);
    y.set(0);
    setGenToken((t) => t + 1);
  };

  // Measure container height for framer drag math — re-runs when the
  // real container mounts (after the first card arrives, replacing the
  // loading skeleton) and on viewport resize.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) setContainerH(rect.height);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [cards.length]);

  // Snap y to activeIdx whenever active changes
  useEffect(() => {
    const target = -activeIdx * containerH;
    animate(y, target, { type: "spring", stiffness: SNAP_STIFFNESS, damping: SNAP_DAMPING });
  }, [activeIdx, containerH, y]);

  const advance = (delta) => {
    setHasSwiped(true);
    setActiveIdx((cur) => Math.max(0, Math.min((cards.length || 1) - 1, cur + delta)));
  };

  const goDeep = (card) => {
    if (!card) return;
    navigate("/directions", {
      state: { topic: card.topic || card.headline, hot_meta: { rail: card.rail, category: card.category } },
    });
  };

  const handleDoubleTap = (card) => {
    if (lastTapRef.current.timeoutId) clearTimeout(lastTapRef.current.timeoutId);
    const now = Date.now();
    const dt = now - lastTapRef.current.time;
    lastTapRef.current.time = now;
    if (dt < DOUBLE_TAP_MS) {
      lastTapRef.current.time = 0;
      goDeep(card);
    }
  };

  if (loading && cards.length === 0) {
    return (
      <section className="mx-auto w-full max-w-xl px-5 sm:px-0" data-testid="hot-feed-loading">
        <HotHeader onRegenerate={handleRegenerate} regenerating={isRegenerating} disableRegen />
        <div className="relative mx-auto h-[calc(100dvh-160px)] max-h-[820px] min-h-[500px] w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02]">
          <div className="absolute inset-0 animate-pulse bg-gradient-to-b from-white/[0.03] via-transparent to-white/[0.03]" />
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-8 text-center">
            <div className="mx-auto mb-4 h-3 w-24 animate-pulse rounded-full bg-white/10" />
            <div className="mx-auto mb-3 h-8 w-3/4 animate-pulse rounded-full bg-white/10" />
            <div className="mx-auto h-3 w-5/6 animate-pulse rounded-full bg-white/10" />
            {isRegenerating && (
              <p className="mt-6 font-ui text-[10px] uppercase tracking-[0.28em] text-white/40">
                Fetching a fresh pulse…
              </p>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (error || !cards.length) {
    return (
      <section className="mx-auto w-full max-w-xl px-5 sm:px-0" data-testid="hot-feed-empty">
        <HotHeader onRegenerate={handleRegenerate} regenerating={isRegenerating} />
        <div className="mx-auto flex h-[280px] w-full max-w-md items-center justify-center rounded-3xl border border-white/10 bg-white/[0.02] px-8 text-center">
          <p className="font-editorial text-sm italic text-white/50">
            The Pulse is warming up. Refresh in a minute — or start with your own spark below.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-xl px-5 sm:px-0" data-testid="hot-feed">
      <HotHeader
        activeIdx={activeIdx}
        total={cards.length}
        expected={expectedTotal}
        streaming={loading}
        onRegenerate={handleRegenerate}
        regenerating={isRegenerating}
      />

      <div
        ref={containerRef}
        className="relative mx-auto h-[calc(100dvh-160px)] max-h-[820px] min-h-[500px] w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[#0F0F11] shadow-[0_10px_60px_rgba(0,0,0,0.5)]"
        style={{ touchAction: "pan-y" }}
      >
        <motion.div
          className="absolute inset-x-0 top-0"
          style={{ y, height: cards.length * containerH }}
          drag="y"
          dragConstraints={{ top: -(cards.length - 1) * containerH, bottom: 0 }}
          dragElastic={0.12}
          onDragEnd={(_, info) => {
            const offset = info.offset.y;
            const velocity = info.velocity.y;
            const threshold = containerH * ADVANCE_DIST_FRAC;
            if (offset < -threshold || velocity < -ADVANCE_VELOCITY) {
              advance(1);
            } else if (offset > threshold || velocity > ADVANCE_VELOCITY) {
              advance(-1);
            } else {
              animate(y, -activeIdx * containerH, { type: "spring", stiffness: SNAP_STIFFNESS, damping: SNAP_DAMPING });
            }
          }}
        >
          {cards.map((c, i) => {
            // Only render active +/- 1 for perf
            if (Math.abs(i - activeIdx) > 1) {
              return (
                <div
                  key={c.id}
                  style={{ position: "absolute", top: i * containerH, left: 0, right: 0, height: containerH }}
                />
              );
            }
            return (
              <div
                key={c.id}
                className="overflow-hidden"
                style={{ position: "absolute", top: i * containerH, left: 0, right: 0, height: containerH }}
              >
                <HotCard
                  card={c}
                  idx={i}
                  total={cards.length}
                  showHint={i === activeIdx && !hasSwiped && i === 0}
                  onTap={() => handleDoubleTap(c)}
                  onGoDeep={() => goDeep(c)}
                />
              </div>
            );
          })}
        </motion.div>

        {/* Swipe-up hint on very first card, floats over the card */}
        {!hasSwiped && cards.length > 1 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex flex-col items-center gap-1">
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
              className="flex h-5 w-5 items-center justify-center rounded-full border border-white/25 text-white/60"
            >
              <ArrowUp size={11} />
            </motion.div>
            <p className="font-ui text-[9px] uppercase tracking-[0.28em] text-white/45">
              Swipe up
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function HotHeader({
  activeIdx = 0,
  total = 0,
  expected = 12,
  streaming = false,
  onRegenerate,
  regenerating = false,
  disableRegen = false,
}) {
  const canRegen = typeof onRegenerate === "function" && !disableRegen && !regenerating;
  return (
    <div className="mx-auto mb-4 flex w-full max-w-md items-center justify-between">
      <div className="flex items-center gap-2">
        <motion.span
          animate={{ scale: [1, 1.15, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
          className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-white/[0.03] text-white/90"
        >
          <Flame size={12} weight="fill" />
        </motion.span>
        <div>
          <p className="font-ui text-[10px] uppercase tracking-[0.32em] text-white/60">
            Hot Now · India
          </p>
          <p className="font-ui text-[9px] uppercase tracking-[0.24em] text-white/30">
            Double-tap any card to go deeper
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {total > 0 && streaming && total < expected && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-ui text-[9px] uppercase tracking-[0.22em] text-white/55"
            data-testid="hot-streaming"
          >
            <motion.span
              animate={{ opacity: [0.4, 1, 0.4] }}
              transition={{ repeat: Infinity, duration: 1.2 }}
              className="h-1 w-1 rounded-full bg-white/80"
            />
            Loading {total}/{expected}
          </span>
        )}
        {total > 0 && (
          <span
            className="font-ui text-[10px] uppercase tracking-[0.28em] text-white/45"
            data-testid="hot-progress"
          >
            {String(Math.min(activeIdx + 1, total)).padStart(2, "0")}
            <span className="mx-1 text-white/20">/</span>
            {String(total).padStart(2, "0")}
          </span>
        )}
        {typeof onRegenerate === "function" && (
          <button
            type="button"
            onClick={canRegen ? onRegenerate : undefined}
            disabled={!canRegen}
            data-testid="hot-regenerate-btn"
            aria-label="Regenerate Hot Now cards"
            title="Regenerate — fetch a fresh pulse"
            className={`inline-flex items-center gap-1 rounded-full border border-white/12 px-2 py-1 font-ui text-[9px] uppercase tracking-[0.22em] transition-all no-tap-zoom ${
              canRegen
                ? "bg-white/[0.04] text-white/80 hover:border-white/25 hover:bg-white/[0.08] hover:text-white active:scale-95"
                : "bg-white/[0.02] text-white/35 cursor-wait"
            }`}
          >
            <motion.span
              animate={regenerating ? { rotate: 360 } : { rotate: 0 }}
              transition={
                regenerating
                  ? { repeat: Infinity, duration: 1.1, ease: "linear" }
                  : { duration: 0.2 }
              }
              className="flex items-center justify-center"
            >
              <ArrowsClockwise size={11} weight="bold" />
            </motion.span>
            <span data-testid="hot-regenerate-label">
              {regenerating ? "Refreshing" : "Regenerate"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}

const CATEGORY_ACCENT = {
  Politics: "text-amber-200/85",
  Bollywood: "text-pink-200/85",
  Cricket: "text-emerald-200/85",
  Tech: "text-sky-200/85",
  Drama: "text-fuchsia-200/85",
  Culture: "text-orange-200/85",
};

function HotCard({ card, idx, total, showHint, onTap, onGoDeep }) {
  const accent = CATEGORY_ACCENT[card.category] || "text-white/70";
  return (
    <article
      data-testid={`hot-card-${idx}`}
      onClick={onTap}
      onDoubleClick={onGoDeep}
      className="relative flex h-full w-full flex-col px-6 pb-6 pt-5 sm:px-8"
      style={{ touchAction: "pan-y" }}
    >
      {/* Category + persona row */}
      <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
        <span
          data-testid={`hot-category-${idx}`}
          className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 font-ui text-[9px] font-semibold uppercase tracking-[0.24em] ${accent}`}
        >
          {card.category}
        </span>
        <span
          data-testid={`hot-rail-${idx}`}
          className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 font-ui text-[9px] uppercase tracking-[0.22em] text-white/60"
        >
          <span className="h-1 w-1 rounded-full bg-white/60" />
          {card.rail}
        </span>
        <span className="ml-auto font-ui text-[9px] uppercase tracking-[0.28em] text-white/35">
          {String(idx + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
      </div>

      {/* Headline — larger now that top bar is gone */}
      <h2
        data-testid={`hot-headline-${idx}`}
        className="mt-5 font-editorial text-[26px] leading-[1.14] text-white sm:text-[28px] flex-shrink-0"
      >
        {card.headline}
      </h2>

      {/* Body — clipped inside its own flex slot so long LLM output can't
          bleed into the next card. Bottom-mask fade signals truncation
          without introducing an inner-scroll that would fight the swipe. */}
      <div
        className="mt-5 min-h-0 flex-1 overflow-hidden"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, black calc(100% - 28px), transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, black calc(100% - 28px), transparent 100%)",
        }}
      >
        <p
          data-testid={`hot-text-${idx}`}
          className="font-editorial text-[15px] leading-[1.55] text-white/85 sm:text-[16px]"
        >
          {card.text}
        </p>
      </div>

      {/* Bottom row: source + interest, no CTA button — double-tap does it */}
      <div className="mt-4 flex items-center justify-between gap-3 flex-shrink-0">
        {card.source_url ? (
          <a
            href={card.source_url}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            data-testid={`hot-source-${idx}`}
            className="inline-flex w-fit max-w-[70%] items-center gap-2 truncate rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5 font-ui text-[11px] text-white/60 transition-colors hover:border-white/25 hover:text-white/90"
          >
            <LinkIcon size={12} weight="regular" />
            <span className="truncate">
              {card.source_title
                ? card.source_title.slice(0, 40) + (card.source_title.length > 40 ? "…" : "")
                : "Source"}
            </span>
          </a>
        ) : <span />}
        <span className="font-editorial text-[11px] italic text-white/35 flex-shrink-0">
          {card.interest}
        </span>
      </div>

      {/* First-card affordance overlay */}
      {showHint && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.5 }}
          className="pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full border border-white/15 bg-[#121214]/95 px-3 py-1 font-ui text-[9px] uppercase tracking-[0.24em] text-white/70 backdrop-blur-md"
        >
          Swipe · Double-tap deeper
        </motion.div>
      )}
    </article>
  );
}
