"use client"

import { useSyncExternalStore } from "react"
import type { ActiveFocus } from "@/features/work-management/my-day-types"

export interface AuroraFocusSessionInput {
  taskId: string | number
  title: string
  areaLabel?: string
  durationMinutes?: number
  onComplete?: () => void | Promise<void>
  source?: "local" | "backend"
  initialElapsedSeconds?: number
}

export interface AuroraFocusSession {
  taskId: string
  title: string
  areaLabel: string
  durationSeconds: number
  baseRemainingSeconds: number
  startedAtMs: number | null
  isRunning: boolean
  source: "local" | "backend"
  onComplete?: () => void | Promise<void>
}

export interface AuroraFocusSnapshot {
  session: AuroraFocusSession | null
  isFullscreen: boolean
  remainingSeconds: number
  formattedTime: string
}

export interface AuroraFocusSessionSnapshot {
  session: AuroraFocusSession | null
  isFullscreen: boolean
}

export interface AuroraFocusTimerSnapshot {
  remainingSeconds: number
  formattedTime: string
  hasSession: boolean
}

const DEFAULT_DURATION_MINUTES = 25
const DEFAULT_AREA_LABEL = "Meu dia"

export function formatFocusTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds))
  const minutes = Math.floor(clamped / 60)
  const seconds = clamped % 60
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

function computeRemainingSeconds(session: AuroraFocusSession | null, nowMs: number): number {
  if (!session) return 0
  if (session.startedAtMs === null) {
    return Math.max(0, session.baseRemainingSeconds)
  }
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - session.startedAtMs) / 1000))
  return Math.max(0, session.baseRemainingSeconds - elapsedSeconds)
}

interface InternalState {
  session: AuroraFocusSession | null
  isFullscreen: boolean
}

let state: InternalState = {
  session: null,
  isFullscreen: false,
}

const SERVER_SNAPSHOT: AuroraFocusSnapshot = {
  session: null,
  isFullscreen: false,
  remainingSeconds: 0,
  formattedTime: "00:00",
}

const SERVER_SESSION_SNAPSHOT: AuroraFocusSessionSnapshot = {
  session: null,
  isFullscreen: false,
}

const SERVER_TIMER_SNAPSHOT: AuroraFocusTimerSnapshot = {
  remainingSeconds: 0,
  formattedTime: "00:00",
  hasSession: false,
}

let currentSnapshot: AuroraFocusSnapshot = SERVER_SNAPSHOT
let currentSessionSnapshot: AuroraFocusSessionSnapshot = SERVER_SESSION_SNAPSHOT
let currentTimerSnapshot: AuroraFocusTimerSnapshot = SERVER_TIMER_SNAPSHOT
const listeners = new Set<() => void>()
const sessionListeners = new Set<() => void>()
const timerListeners = new Set<() => void>()
let tickIntervalId: number | null = null
let visibilityListenerAttached = false

function buildSessionSnapshot(): AuroraFocusSessionSnapshot {
  return {
    session: state.session,
    isFullscreen: state.isFullscreen && state.session !== null,
  }
}

function buildTimerSnapshot(nowMs = Date.now()): AuroraFocusTimerSnapshot {
  const remaining = computeRemainingSeconds(state.session, nowMs)
  return {
    remainingSeconds: remaining,
    formattedTime: formatFocusTime(remaining),
    hasSession: state.session !== null,
  }
}

function buildSnapshot(nowMs = Date.now()): AuroraFocusSnapshot {
  const timer = buildTimerSnapshot(nowMs)
  return {
    session: state.session,
    isFullscreen: state.isFullscreen && state.session !== null,
    remainingSeconds: timer.remainingSeconds,
    formattedTime: timer.formattedTime,
  }
}

function emit(): void {
  const nowMs = Date.now()
  currentSnapshot = buildSnapshot(nowMs)
  currentSessionSnapshot = buildSessionSnapshot()
  currentTimerSnapshot = buildTimerSnapshot(nowMs)
  syncTicker()
  listeners.forEach((listener) => listener())
  sessionListeners.forEach((listener) => listener())
  timerListeners.forEach((listener) => listener())
}

function handleTick(): void {
  if (!state.session || state.session.startedAtMs === null) {
    syncTicker()
    return
  }

  const nowMs = Date.now()
  const remaining = computeRemainingSeconds(state.session, nowMs)

  if (remaining <= 0) {
    state = {
      ...state,
      session: {
        ...state.session,
        baseRemainingSeconds: 0,
        startedAtMs: null,
        isRunning: false,
      },
    }
    emit()
    return
  }

  if (remaining !== currentSnapshot.remainingSeconds) {
    currentSnapshot = buildSnapshot(nowMs)
    currentTimerSnapshot = buildTimerSnapshot(nowMs)
    listeners.forEach((listener) => listener())
    timerListeners.forEach((listener) => listener())
  }
}

function handleVisibilityChange(): void {
  if (typeof document !== "undefined" && document.visibilityState === "visible") {
    handleTick()
  }
}

function syncTicker(): void {
  if (typeof window === "undefined") return

  const shouldRun =
    (listeners.size > 0 || sessionListeners.size > 0 || timerListeners.size > 0) &&
    state.session !== null &&
    state.session.startedAtMs !== null

  if (shouldRun && tickIntervalId === null) {
    tickIntervalId = window.setInterval(handleTick, 1000)
  } else if (!shouldRun && tickIntervalId !== null) {
    window.clearInterval(tickIntervalId)
    tickIntervalId = null
  }

  if (shouldRun && !visibilityListenerAttached && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange)
    visibilityListenerAttached = true
  } else if (!shouldRun && visibilityListenerAttached && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", handleVisibilityChange)
    visibilityListenerAttached = false
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  syncTicker()
  return () => {
    listeners.delete(listener)
    syncTicker()
  }
}

function getSnapshot(): AuroraFocusSnapshot {
  return currentSnapshot
}

function getServerSnapshot(): AuroraFocusSnapshot {
  return SERVER_SNAPSHOT
}

function subscribeSession(listener: () => void): () => void {
  sessionListeners.add(listener)
  syncTicker()
  return () => {
    sessionListeners.delete(listener)
    syncTicker()
  }
}

function subscribeTimer(listener: () => void): () => void {
  timerListeners.add(listener)
  syncTicker()
  return () => {
    timerListeners.delete(listener)
    syncTicker()
  }
}

function getSessionSnapshot(): AuroraFocusSessionSnapshot {
  return currentSessionSnapshot
}

function getServerSessionSnapshot(): AuroraFocusSessionSnapshot {
  return SERVER_SESSION_SNAPSHOT
}

function getTimerSnapshot(): AuroraFocusTimerSnapshot {
  return currentTimerSnapshot
}

function getServerTimerSnapshot(): AuroraFocusTimerSnapshot {
  return SERVER_TIMER_SNAPSHOT
}

export function startFocusSession(input: AuroraFocusSessionInput): void {
  const normalizedTaskId = String(input.taskId)
  const durationMinutes =
    typeof input.durationMinutes === "number" && Number.isFinite(input.durationMinutes) && input.durationMinutes > 0
      ? input.durationMinutes
      : DEFAULT_DURATION_MINUTES
  const durationSeconds = Math.max(60, Math.round(durationMinutes * 60))
  const areaLabel = input.areaLabel?.trim() || DEFAULT_AREA_LABEL

  // If already focusing the same task, reopen fullscreen without resetting the active clock.
  if (state.session && state.session.taskId === normalizedTaskId) {
    state = {
      session: {
        ...state.session,
        title: input.title || state.session.title,
        areaLabel,
        onComplete: input.onComplete ?? state.session.onComplete,
      },
      isFullscreen: true,
    }
    emit()
    return
  }

  const initialElapsed = Math.max(0, Math.floor(input.initialElapsedSeconds ?? 0))
  const baseRemainingSeconds = Math.max(0, durationSeconds - initialElapsed)
  const isRunning = baseRemainingSeconds > 0

  state = {
    session: {
      taskId: normalizedTaskId,
      title: input.title.trim() || "Tarefa em foco",
      areaLabel,
      durationSeconds,
      baseRemainingSeconds,
      startedAtMs: isRunning ? Date.now() : null,
      isRunning,
      source: input.source ?? "local",
      onComplete: input.onComplete,
    },
    isFullscreen: true,
  }
  emit()
}

export function togglePauseFocus(): void {
  if (!state.session) return

  const nowMs = Date.now()
  if (state.session.startedAtMs !== null) {
    const remaining = computeRemainingSeconds(state.session, nowMs)
    state = {
      ...state,
      session: {
        ...state.session,
        baseRemainingSeconds: remaining,
        startedAtMs: null,
        isRunning: false,
      },
    }
    emit()
    return
  }

  const nextRemaining =
    state.session.baseRemainingSeconds > 0
      ? state.session.baseRemainingSeconds
      : state.session.durationSeconds

  state = {
    ...state,
    session: {
      ...state.session,
      baseRemainingSeconds: nextRemaining,
      startedAtMs: nowMs,
      isRunning: true,
    },
  }
  emit()
}

export function resetFocusTimer(): void {
  if (!state.session) return

  state = {
    ...state,
    session: {
      ...state.session,
      baseRemainingSeconds: state.session.durationSeconds,
      startedAtMs: Date.now(),
      isRunning: true,
    },
  }
  emit()
}

export function completeFocusSession(): void {
  const onComplete = state.session?.onComplete
  state = {
    session: null,
    isFullscreen: false,
  }
  emit()

  if (onComplete) {
    void Promise.resolve()
      .then(() => onComplete())
      .catch(() => {
        // Keep focus completion resilient even if an external callback rejects.
      })
  }
}

export function minimizeFocusSession(): void {
  if (!state.session || !state.isFullscreen) return
  state = {
    ...state,
    isFullscreen: false,
  }
  emit()
}

export function reopenFocusFullscreen(): void {
  if (!state.session || state.isFullscreen) return
  state = {
    ...state,
    isFullscreen: true,
  }
  emit()
}

export function endFocusSession(): void {
  if (!state.session && !state.isFullscreen) return
  state = {
    session: null,
    isFullscreen: false,
  }
  emit()
}

/**
 * Mirrors an existing backend ActiveFocus session into the Aurora focus store
 * without hijacking fullscreen or clobbering an active local Aurora session.
 */
export function syncBackendFocusSession(
  activeSession: ActiveFocus | null | undefined,
  options?: {
    defaultDurationMinutes?: number
    areaLabel?: string
    onComplete?: () => void | Promise<void>
  },
): void {
  if (!activeSession) {
    if (state.session?.source === "backend") {
      endFocusSession()
    }
    return
  }

  // Do not overwrite an explicit local session for another task.
  if (state.session && state.session.source === "local") {
    return
  }

  const taskId = String(activeSession.task_id)
  if (state.session && state.session.source === "backend" && state.session.taskId === taskId) {
    return
  }

  const durationMinutes = options?.defaultDurationMinutes ?? DEFAULT_DURATION_MINUTES
  const durationSeconds = Math.max(60, Math.round(durationMinutes * 60))
  const elapsed = Math.max(0, Math.floor(activeSession.elapsed_seconds ?? 0))
  const remaining = Math.max(0, durationSeconds - elapsed)

  state = {
    session: {
      taskId,
      title: activeSession.task.title,
      areaLabel: options?.areaLabel?.trim() || activeSession.task.tags?.[0] || DEFAULT_AREA_LABEL,
      durationSeconds,
      baseRemainingSeconds: remaining,
      startedAtMs: remaining > 0 ? Date.now() : null,
      isRunning: remaining > 0,
      source: "backend",
      onComplete: options?.onComplete,
    },
    isFullscreen: false,
  }
  emit()
}

export interface UseAuroraFocusResult extends AuroraFocusSnapshot {
  isPaused: boolean
  isCompleted: boolean
  startFocus: (input: AuroraFocusSessionInput) => void
  togglePause: () => void
  resetTimer: () => void
  completeFocus: () => void
  minimizeFocus: () => void
  reopenFullscreen: () => void
  endFocus: () => void
}

export function useAuroraFocus(): UseAuroraFocusResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  return {
    ...snapshot,
    isPaused: Boolean(snapshot.session && !snapshot.session.isRunning && snapshot.remainingSeconds > 0),
    isCompleted: Boolean(snapshot.session && snapshot.remainingSeconds === 0),
    startFocus: startFocusSession,
    togglePause: togglePauseFocus,
    resetTimer: resetFocusTimer,
    completeFocus: completeFocusSession,
    minimizeFocus: minimizeFocusSession,
    reopenFullscreen: reopenFocusFullscreen,
    endFocus: endFocusSession,
  }
}

export interface UseAuroraFocusSessionResult extends AuroraFocusSessionSnapshot {
  isPaused: boolean
  isCompleted: boolean
  startFocus: (input: AuroraFocusSessionInput) => void
  togglePause: () => void
  resetTimer: () => void
  completeFocus: () => void
  minimizeFocus: () => void
  reopenFullscreen: () => void
  endFocus: () => void
}

/**
 * Session metadata and actions only. Ticking the countdown does not re-render
 * consumers of this hook; use `useAuroraFocusTimer` in a small leaf instead.
 */
export function useAuroraFocusSession(): UseAuroraFocusSessionResult {
  const snapshot = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot)
  const session = snapshot.session
  const isCompleted = Boolean(session && !session.isRunning && session.baseRemainingSeconds === 0)

  return {
    ...snapshot,
    isPaused: Boolean(session && !session.isRunning && session.baseRemainingSeconds > 0),
    isCompleted,
    startFocus: startFocusSession,
    togglePause: togglePauseFocus,
    resetTimer: resetFocusTimer,
    completeFocus: completeFocusSession,
    minimizeFocus: minimizeFocusSession,
    reopenFullscreen: reopenFocusFullscreen,
    endFocus: endFocusSession,
  }
}

/** Countdown-only snapshot for isolated timer display leaves. */
export function useAuroraFocusTimer(): AuroraFocusTimerSnapshot {
  return useSyncExternalStore(subscribeTimer, getTimerSnapshot, getServerTimerSnapshot)
}
