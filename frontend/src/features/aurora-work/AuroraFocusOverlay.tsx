"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Maximize2, Pause, Play, RotateCcw, Timer } from "lucide-react"

import { AuroraBrand } from "@/components/aurora/AuroraBrand"
import { cn } from "@/lib/utils"

import { FocusPortNightScene } from "./AuroraWorkVisuals"
import { useAuroraFocusSession, useAuroraFocusTimer } from "./focus-session-store"
import styles from "./AuroraFocusOverlay.module.css"

const DIAL_TICK_COUNT = 64
const DIAL_ANIMATION_MS = 520
const OVERLAY_EXIT_MS = 240

const DIAL_TICKS = Array.from({ length: DIAL_TICK_COUNT }, (_, index) => {
  const angle = (index / DIAL_TICK_COUNT) * Math.PI * 2 - Math.PI / 2
  const major = index % 8 === 0
  const outer = 90
  const inner = major ? 77 : 82
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  return {
    x1: Number((100 + cos * outer).toFixed(2)),
    y1: Number((100 + sin * outer).toFixed(2)),
    x2: Number((100 + cos * inner).toFixed(2)),
    y2: Number((100 + sin * inner).toFixed(2)),
    major,
  }
})

function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
}

function FocusPillTime() {
  const { formattedTime } = useAuroraFocusTimer()
  return (
    <span className="font-mono text-[13px] font-medium tabular-nums text-[#fff5e6]">
      {formattedTime}
    </span>
  )
}

function FocusDial({
  durationSeconds,
  isRunning,
  isCompleted,
}: {
  durationSeconds: number
  isRunning: boolean
  isCompleted: boolean
}) {
  const { remainingSeconds } = useAuroraFocusTimer()
  const target = isCompleted
    ? 1
    : durationSeconds > 0
      ? clampFraction(1 - remainingSeconds / durationSeconds)
      : 0

  const reduced = prefersReducedMotion()
  const [fraction, setFraction] = useState(target)
  const fractionRef = useRef(fraction)
  const frameRef = useRef<number | null>(null)

  useEffect(() => {
    const from = fractionRef.current
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }

    if (reduced || Math.abs(target - from) < 0.0001) {
      fractionRef.current = target
      return
    }

    const start = performance.now()
    const step = (now: number) => {
      const elapsed = Math.min(1, (now - start) / DIAL_ANIMATION_MS)
      if (elapsed >= 1) {
        fractionRef.current = target
        setFraction(target)
        frameRef.current = null
        return
      }
      // Saída orgânica do GoalDial: cubic ease-out.
      const eased = 1 - Math.pow(1 - elapsed, 3)
      const next = from + (target - from) * eased
      fractionRef.current = next
      setFraction(next)
      frameRef.current = requestAnimationFrame(step)
    }

    frameRef.current = requestAnimationFrame(step)

    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = null
      }
    }
  }, [reduced, target])

  const displayedFraction = reduced ? target : fraction
  const litCount = Math.round(displayedFraction * DIAL_TICK_COUNT)

  return (
    <svg
      className={cn(
        styles.dial,
        isRunning && styles.dialRunning,
        !isRunning && !isCompleted && styles.dialPaused,
        isCompleted && styles.dialCompleted,
      )}
      viewBox="0 0 200 200"
      aria-hidden="true"
    >
      <circle className={styles.dialTrack} cx="100" cy="100" r="68" />
      {DIAL_TICKS.map((tick, index) => {
        const lit = index < litCount
        const head = lit && index === litCount - 1
        return (
          <line
            key={index}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            className={cn(
              styles.dialTick,
              tick.major && styles.dialTickMajor,
              lit && styles.dialTickLit,
              head && styles.dialTickHead,
            )}
          />
        )
      })}
    </svg>
  )
}

function FocusCountdown({
  durationSeconds,
  isRunning,
  isCompleted,
}: {
  durationSeconds: number
  isRunning: boolean
  isCompleted: boolean
}) {
  const { formattedTime } = useAuroraFocusTimer()
  const isPaused = !isRunning && !isCompleted

  return (
    <div className={styles.timerStage}>
      <FocusDial
        durationSeconds={durationSeconds}
        isRunning={isRunning}
        isCompleted={isCompleted}
      />
      <div
        className={cn(
          "text-7xl font-light tracking-tight tabular-nums sm:text-8xl",
          styles.countdown,
          isRunning && styles.countdownRunning,
          isPaused && styles.countdownPaused,
          isCompleted && styles.countdownCompleted,
        )}
        aria-live="off"
      >
        {formattedTime}
      </div>
    </div>
  )
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    tag === "BUTTON" ||
    tag === "A" ||
    Boolean(target.closest("button, a, input, textarea, select, [contenteditable='true']"))
  )
}

export function AuroraFocusOverlay() {
  const {
    session,
    isFullscreen,
    isCompleted,
    togglePause,
    resetTimer,
    completeFocus,
    minimizeFocus,
    reopenFullscreen,
    endFocus,
  } = useAuroraFocusSession()

  const overlayRef = useRef<HTMLDivElement>(null)
  const exitTimeoutRef = useRef<number | null>(null)
  const [isLeaving, setIsLeaving] = useState(false)
  const activeTaskId = session?.taskId ?? null

  useEffect(() => {
    if (!isFullscreen || !activeTaskId) return
    overlayRef.current?.focus({ preventScroll: true })
  }, [isFullscreen, activeTaskId])

  useEffect(() => {
    return () => {
      if (exitTimeoutRef.current !== null) {
        window.clearTimeout(exitTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!isFullscreen || !session) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (isLeaving) return

      if (event.key === "Escape") {
        event.preventDefault()
        minimizeFocus()
        return
      }

      if (event.code === "Space" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (isInteractiveTarget(event.target)) return
        event.preventDefault()
        togglePause()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isFullscreen, session, isLeaving, minimizeFocus, togglePause])

  if (!session) {
    return null
  }

  const requestClose = (action: () => void) => {
    if (isLeaving) return
    if (prefersReducedMotion()) {
      action()
      return
    }
    setIsLeaving(true)
    exitTimeoutRef.current = window.setTimeout(() => {
      exitTimeoutRef.current = null
      setIsLeaving(false)
      action()
    }, OVERLAY_EXIT_MS)
  }

  if (!isFullscreen) {
    return (
      <aside
        aria-label="Sessão de foco minimizada"
        className={cn(
          "fixed bottom-5 right-5 z-[90] flex max-w-[calc(100vw-2.5rem)] items-center gap-2 rounded-full py-1.5 pl-3 pr-2 text-xs",
          styles.floatingPill,
        )}
      >
        <button
          type="button"
          onClick={reopenFullscreen}
          className="flex min-w-0 items-center gap-2 rounded-full py-0.5 text-left transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]"
          aria-label={`Expandir modo foco: ${session.title}`}
        >
          <Timer
            className={cn(
              "size-3.5 shrink-0",
              session.isRunning ? "text-[#fbe3b5]" : "text-[#d6c2ec]/80",
              session.isRunning && styles.pillIconLive,
            )}
            aria-hidden="true"
          />
          <FocusPillTime />
          <span className="text-white/35" aria-hidden="true">
            ·
          </span>
          <span className="max-w-[160px] truncate text-[12.5px] font-medium text-white/90 sm:max-w-[230px]">
            {session.title}
          </span>
        </button>

        <button
          type="button"
          onClick={togglePause}
          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[#fff5e6] transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]"
          aria-label={session.isRunning ? "Pausar foco" : "Retomar foco"}
          title={session.isRunning ? "Pausar" : "Retomar"}
        >
          {session.isRunning ? (
            <Pause className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5 fill-current" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={reopenFullscreen}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-[#fbe3b5] px-2.5 text-[11.5px] font-semibold text-[#282338] transition-colors hover:bg-[#fff0d6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]"
        >
          <Maximize2 className="size-3" aria-hidden="true" />
          <span>Expandir</span>
        </button>
      </aside>
    )
  }

  const statusLabel = isCompleted
    ? "Tempo concluído"
    : session.isRunning
      ? "Em foco"
      : "Pausa"

  return (
    <div
      ref={overlayRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Modo Foco: ${session.title}`}
      className={cn(
        "fixed inset-0 z-[100] flex flex-col",
        styles.overlay,
        isLeaving && styles.overlayLeaving,
      )}
    >
      <header
        className={cn(
          "relative z-10 flex h-[50px] shrink-0 items-center gap-4 px-4 sm:px-5",
          styles.topbar,
        )}
      >
        <button
          type="button"
          onClick={minimizeFocus}
          className="inline-flex items-center gap-2 rounded-md px-1.5 py-1 text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]"
          aria-label="Aurora — Voltar ao trabalho"
        >
          <AuroraBrand product="aurora" variant="short" surface="dark" height={23} />
        </button>

        <span className="h-4 w-px bg-white/15" aria-hidden="true" />

        <button
          type="button"
          onClick={minimizeFocus}
          className="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-[13px] font-medium text-[#aaa4ba] transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>Voltar ao trabalho</span>
        </button>
      </header>

      <div className={styles.sceneWrap}>
        <div className={styles.backdropLayer} aria-hidden="true">
          <FocusPortNightScene />
        </div>
        <div className={styles.vignette} aria-hidden="true" />

        <main className={styles.hero}>
          <div className={cn(styles.eyebrow, session.isRunning && styles.eyebrowLive)}>
            <Timer
              className={cn("size-[17px]", session.isRunning && styles.eyebrowIconLive)}
              aria-hidden="true"
            />
            <span>{statusLabel} · {session.areaLabel}</span>
          </div>

          <FocusCountdown
            durationSeconds={session.durationSeconds}
            isRunning={session.isRunning}
            isCompleted={isCompleted}
          />

          <h1
            className={cn(
              "font-serif text-2xl text-white/95 sm:text-3xl",
              styles.taskTitle,
            )}
          >
            {session.title}
          </h1>

          <div className={styles.controls}>
            <button
              type="button"
              onClick={resetTimer}
              className={cn(
                styles.roundButton,
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]",
              )}
              aria-label="Reiniciar contador"
              title="Reiniciar"
            >
              <RotateCcw className={cn("size-[18px]", styles.resetIcon)} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={togglePause}
              className={cn(
                styles.primaryPill,
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff5e6]",
              )}
            >
              {session.isRunning ? (
                <>
                  <Pause className="size-4" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="size-4 fill-current" aria-hidden="true" />
                  <span>{isCompleted ? "Reiniciar" : "Retomar"}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => requestClose(completeFocus)}
              className={cn(
                styles.roundButton,
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]",
              )}
              aria-label="Concluir tarefa"
              title="Concluir tarefa"
            >
              <Check className="size-5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => requestClose(endFocus)}
            className={cn(
              styles.endButton,
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbe3b5]",
            )}
          >
            Encerrar foco
          </button>
        </main>
      </div>
    </div>
  )
}
