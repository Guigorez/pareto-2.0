"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { useUserContext } from "@/context/UserContext"
import api, { getApiUrl } from "@/services/api"

import type {
  AuroraCalendarEvent,
  AuroraChannel,
  AuroraDocument,
  AuroraDocumentInput,
  AuroraEntrySync,
  AuroraEventInput,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPendingWrite,
  AuroraPerson,
  AuroraReply,
  AuroraSnapshotDecisionInput,
  AuroraStore,
  AuroraTask,
  AuroraTaskInput,
  AuroraWorkspaceSyncStatus,
} from "./types"
import {
  asBoolean,
  asRecord,
  asString,
  auroraStorageKey,
  classifyAuroraFailure,
  confirmedSync,
  enqueueAuroraWrite,
  entryRemoteId,
  failureLabel,
  isCoalescingAuroraWrite,
  localSync,
  mergeChannelDocuments,
  mergeChannelMessages,
  mergeRemoteChannels,
  mergeRemoteEvents,
  mergeRemoteSnapshots,
  mergeRemoteTasks,
  pendingSync,
  pruneResolvedAuroraIssues,
  pushAuroraIssue,
  readStoredAuroraStore,
  rejectedSync,
  removeAuroraWrite,
  summarizeAuroraSync,
  writeStoredAuroraStore,
  type AuroraRemoteFailure,
  type AuroraStorage,
} from "./aurora-sync"
import {
  auroraChannelPayload,
  auroraDocumentPayload,
  auroraEventPayload,
  auroraMessagePayload,
  auroraSnapshotPayload,
  auroraTaskCreatePayload,
  auroraTaskPatchPayload,
  collectRemote,
  normaliseChannelRemote,
  normaliseDocumentRemote,
  normaliseEventRemote,
  normaliseMessageRemote,
  readReceipt,
  normaliseSnapshotRemote,
  normaliseTaskRemote,
  reactionsFromRemote,
} from "./aurora-remote"

/* -------------------------------------------------------------------------- */
/*  Dates                                                                      */
/* -------------------------------------------------------------------------- */

function pad(value: number) {
  return String(value).padStart(2, "0")
}

export function auroraDateKey(value: string | Date | null | undefined): string {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function auroraTimeKey(value: string | Date | null | undefined): string {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function auroraFormatTime(value: string | Date | null | undefined): string {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date)
}

export function auroraFormatDate(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" },
): string {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("pt-BR", options).format(date)
}

export function auroraTodayKey() {
  return auroraDateKey(new Date())
}

export function auroraIsToday(value: string | Date | null | undefined) {
  const key = auroraDateKey(value)
  return Boolean(key) && key === auroraTodayKey()
}

export function auroraTaskIsLate(task: AuroraTask) {
  if (!task.dueDate || task.status === "done") return false
  return task.dueDate < auroraTodayKey()
}

export function auroraDayHeading(value: string | Date): string {
  const key = auroraDateKey(value)
  const today = auroraTodayKey()
  if (key === today) return "Hoje"
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (key === auroraDateKey(yesterday)) return "Ontem"
  return auroraFormatDate(value, { day: "2-digit", month: "long" })
}

/* -------------------------------------------------------------------------- */
/*  Identity and storage                                                      */
/* -------------------------------------------------------------------------- */

function personInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "EU"
  return `${parts[0][0] ?? ""}${parts.length > 1 ? parts[parts.length - 1][0] ?? "" : ""}`.toUpperCase()
}

function buildViewer(input?: { id?: string | null; name?: string | null }): AuroraPerson {
  const name = (input?.name || "Você").trim() || "Você"
  const shortName = name.split(/\s+/)[0] || name
  return {
    id: input?.id ? String(input.id) : "me",
    name,
    shortName,
    role: "Você",
    initials: personInitials(name),
    color: "#7753d9",
    online: true,
  }
}

function browserStorage(): AuroraStorage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function identityKey(companySlug: string, viewerId: string) {
  if (!companySlug || !viewerId) return ""
  return `${companySlug}:${viewerId}`
}

export function readAuroraStore(companySlug: string, viewer: AuroraPerson): AuroraStore {
  return readStoredAuroraStore(browserStorage(), companySlug, viewer)
}

function cloneStore(store: AuroraStore): AuroraStore {
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(store)
    } catch {
      /* Fall through to the JSON clone for unusual runtimes. */
    }
  }
  return JSON.parse(JSON.stringify(store)) as AuroraStore
}

function storeFingerprint(store: AuroraStore): string {
  return JSON.stringify([
    store.channels,
    store.messages,
    store.documents,
    store.tasks,
    store.events,
    store.snapshots,
    store.outbox,
    store.syncIssues,
    store.channelsDenied ?? false,
    store.lastSyncPartial ?? false,
    store.lastFailureReason ?? null,
  ])
}

/** Last fingerprint written per workspace identity, used for dirty checks. */
const persistedFingerprints = new Map<string, string>()

function writeStore(identity: string, companySlug: string, viewerId: string, store: AuroraStore) {
  writeStoredAuroraStore(browserStorage(), companySlug, viewerId, store)
  if (identity) persistedFingerprints.set(identity, storeFingerprint(store))
}

/* -------------------------------------------------------------------------- */
/*  Remote requests                                                           */
/* -------------------------------------------------------------------------- */

const REMOTE_TIMEOUT_MS = 3_500
const SYNC_COOLDOWN_MS = 30_000
const REALTIME_SYNC_MIN_MS = 10_000
const NETWORK_COOLDOWN_MS = 20_000
const AUTH_COOLDOWN_MS = 60_000

interface SessionReach {
  reachable: boolean
  partial: boolean
  at: number
}

interface SyncOutcome extends SessionReach {
  changed: boolean
}

const sessionReach = new Map<string, SessionReach>()
const blockedUntil = new Map<string, number>()
const lastSyncAttempt = new Map<string, number>()
const syncInFlight = new Map<string, { promise: Promise<SyncOutcome>; scope: SyncScope }>()
const flushInFlight = new Map<string, Promise<void>>()
const syncingIdentities = new Set<string>()

type RemoteResult = { ok: true; data: unknown } | { ok: false; failure: AuroraRemoteFailure }

interface AuroraRuntime {
  identity: string
  companySlug: string
  viewer: AuroraPerson
  queryClient: ReturnType<typeof useQueryClient>
  baseKey: readonly unknown[]
}

async function requestJson(
  runtime: AuroraRuntime,
  method: "get" | "post" | "put" | "patch" | "delete",
  path: string,
  body?: unknown,
): Promise<RemoteResult> {
  try {
    const response = await api.request({
      method,
      url: path,
      data: body,
      timeout: REMOTE_TIMEOUT_MS,
      // Keep the request in the same company as the storage namespace, even if
      // the cookie has not caught up with a company switch yet.
      headers: runtime.companySlug ? { "X-Company-Slug": runtime.companySlug } : undefined,
    })
    return { ok: true, data: response.data }
  } catch (error) {
    return { ok: false, failure: classifyAuroraFailure(error) }
  }
}

function noteBlocked(identity: string, failure: AuroraRemoteFailure) {
  if (!failure.reachable) {
    blockedUntil.set(identity, Date.now() + NETWORK_COOLDOWN_MS)
    return
  }
  if (failure.kind === "unauthorized" || failure.kind === "forbidden") {
    blockedUntil.set(identity, Date.now() + AUTH_COOLDOWN_MS)
  }
}

function applyStoreToCache(
  queryClient: ReturnType<typeof useQueryClient>,
  baseKey: readonly unknown[],
  store: AuroraStore,
) {
  queryClient.setQueryData([...baseKey, "people"], store.people)
  queryClient.setQueryData([...baseKey, "channels"], store.channels)
  queryClient.setQueryData([...baseKey, "messages"], store.messages)
  queryClient.setQueryData([...baseKey, "documents"], store.documents)
  queryClient.setQueryData([...baseKey, "tasks"], store.tasks)
  queryClient.setQueryData([...baseKey, "events"], store.events)
  queryClient.setQueryData([...baseKey, "snapshots"], store.snapshots)
}

function readRuntime(runtime: AuroraRuntime) {
  return readStoredAuroraStore(browserStorage(), runtime.companySlug, runtime.viewer)
}

/** A private copy for code that mutates before persisting. */
function readRuntimeForWrite(runtime: AuroraRuntime) {
  return cloneStore(readRuntime(runtime))
}

/** Persist only when the user-visible content changed. Returns whether it wrote. */
function persistRuntime(runtime: AuroraRuntime, store: AuroraStore): boolean {
  const fingerprint = storeFingerprint(store)
  if (runtime.identity && persistedFingerprints.get(runtime.identity) === fingerprint) {
    return false
  }
  store.updatedAt = new Date().toISOString()
  writeStore(runtime.identity, runtime.companySlug, runtime.viewer.id, store)
  applyStoreToCache(runtime.queryClient, runtime.baseKey, store)
  return true
}

function publishSummary(
  runtime: AuroraRuntime,
  reach?: SessionReach,
  store: AuroraStore = readRuntime(runtime),
) {
  if (!runtime.identity) return
  const current = reach ?? sessionReach.get(runtime.identity)
  // Until the first confirmed read there is no status to publish; the hook
  // reports "checking" instead of guessing online or offline.
  if (!current) return
  const summary = summarizeAuroraSync(store, {
    reachable: current.reachable,
    partial: current.partial,
  })
  runtime.queryClient.setQueryData([...runtime.baseKey, "sync"], {
    ...summary,
    lastSyncedAt: store.lastSyncedAt,
    channelsDenied: store.channelsDenied,
    checked: true,
  })
}

/* -------------------------------------------------------------------------- */
/*  Collection sync                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Targeted collection reads. The initial load and explicit refreshes request
 * every collection and every channel; realtime events only request what the
 * event can have touched, so a message in one channel never triggers 2C+3
 * channel fan-out.
 */
interface SyncScope {
  full: boolean
  channels: boolean
  channelsAll: boolean
  channelRemoteIds: Set<string>
  tasks: boolean
  events: boolean
  snapshots: boolean
}

function createSyncScope(): SyncScope {
  return {
    full: false,
    channels: false,
    channelsAll: false,
    channelRemoteIds: new Set(),
    tasks: false,
    events: false,
    snapshots: false,
  }
}

function fullSyncScope(): SyncScope {
  return {
    full: true,
    channels: true,
    channelsAll: true,
    channelRemoteIds: new Set(),
    tasks: true,
    events: true,
    snapshots: true,
  }
}

function hasSyncScope(scope: SyncScope): boolean {
  return (
    scope.full ||
    scope.channels ||
    scope.channelRemoteIds.size > 0 ||
    scope.tasks ||
    scope.events ||
    scope.snapshots
  )
}

function mergeSyncScope(target: SyncScope, incoming: SyncScope): void {
  if (incoming.full) {
    Object.assign(target, fullSyncScope())
    return
  }
  if (target.full) return
  target.channels = target.channels || incoming.channels
  target.channelsAll = target.channelsAll || incoming.channelsAll
  for (const id of incoming.channelRemoteIds) target.channelRemoteIds.add(id)
  target.tasks = target.tasks || incoming.tasks
  target.events = target.events || incoming.events
  target.snapshots = target.snapshots || incoming.snapshots
}

/**
 * Reads the current surface company by company. A collection only replaces
 * local rows when its own request succeeded; an empty successful answer is real
 * emptiness, while a failed answer keeps local rows and never reports live.
 */
async function syncCollections(
  runtime: AuroraRuntime,
  scope: SyncScope = fullSyncScope(),
  force = false,
): Promise<SyncOutcome> {
  const key = runtime.identity
  const inFlight = syncInFlight.get(key)
  if (inFlight) {
    if (scope.full && !inFlight.scope.full) {
      // A targeted read must not swallow the initial full load.
      return inFlight.promise.then(() => syncCollections(runtime, scope, force))
    }
    return inFlight.promise
  }
  const promise = runSyncCollections(runtime, scope, force).finally(() => {
    if (syncInFlight.get(key)?.promise === promise) syncInFlight.delete(key)
  })
  syncInFlight.set(key, { promise, scope })
  return promise
}

function unchangedOutcome(identity: string): SyncOutcome {
  const reach = sessionReach.get(identity)
  return {
    reachable: reach?.reachable ?? false,
    partial: reach?.partial ?? false,
    at: reach?.at ?? 0,
    changed: false,
  }
}

async function runSyncCollections(
  runtime: AuroraRuntime,
  scope: SyncScope,
  force: boolean,
): Promise<SyncOutcome> {
  const identity = runtime.identity
  const now = Date.now()
  const attempted = lastSyncAttempt.get(identity) ?? 0
  const blocked = (blockedUntil.get(identity) ?? 0) > now
  if (blocked) return unchangedOutcome(identity)
  if (scope.full) {
    const cooldown = force ? REALTIME_SYNC_MIN_MS : SYNC_COOLDOWN_MS
    if (now - attempted < cooldown) return unchangedOutcome(identity)
  }
  // A write in flight and a collection read must not overlap, otherwise the
  // read could persist a snapshot that predates the confirmed write.
  if (flushInFlight.has(identity)) return unchangedOutcome(identity)
  if (scope.full) lastSyncAttempt.set(identity, now)
  syncingIdentities.add(identity)

  try {
    let channelsResult: RemoteResult | null = null
    if (scope.channels) {
      channelsResult = await requestJson(runtime, "get", "/aurora/channels")
      if (!channelsResult.ok) {
        noteBlocked(identity, channelsResult.failure)
        const failed = readRuntimeForWrite(runtime)
        if (["forbidden", "unauthorized"].includes(channelsResult.failure.kind)) failed.channelsDenied = true
        failed.lastFailureAt = new Date().toISOString()
        failed.lastFailureReason = failureLabel(channelsResult.failure)
        const changed = persistRuntime(runtime, failed)
        const outcome: SyncOutcome = { reachable: false, partial: false, at: now, changed }
        sessionReach.set(identity, { reachable: false, partial: false, at: now })
        return outcome
      }
      blockedUntil.delete(identity)
    }

    const remoteChannels = channelsResult ? collectRemote(channelsResult.data, normaliseChannelRemote) : []
    const allRemoteIds = remoteChannels
      .map((channel) => entryRemoteId(channel))
      .filter((remoteId): remoteId is string => Boolean(remoteId))
    let remoteTargets: string[] = []
    if (scope.channels) {
      if (scope.channelsAll) {
        remoteTargets = allRemoteIds
      } else if (scope.channelRemoteIds.size > 0) {
        remoteTargets = allRemoteIds.filter((remoteId) => scope.channelRemoteIds.has(remoteId))
      }
    }

    const [tasksResult, eventsResult, snapshotsResult, slices] = await Promise.all([
      scope.tasks
        ? requestJson(runtime, "get", "/aurora/tasks?limit=500")
        : Promise.resolve<RemoteResult | null>(null),
      scope.events
        ? requestJson(runtime, "get", "/aurora/events")
        : Promise.resolve<RemoteResult | null>(null),
      scope.snapshots
        ? requestJson(runtime, "get", "/aurora/chart-snapshots?limit=200")
        : Promise.resolve<RemoteResult | null>(null),
      remoteTargets.length > 0
        ? Promise.all(
            remoteTargets.map(async (remoteId) => {
              const [messagesResult, docsResult] = await Promise.all([
                requestJson(
                  runtime,
                  "get",
                  `/aurora/channels/${encodeURIComponent(remoteId)}/messages?limit=200`,
                ),
                requestJson(runtime, "get", `/aurora/channels/${encodeURIComponent(remoteId)}/docs`),
              ])
              return { remoteId, messagesResult, docsResult }
            }),
          )
        : Promise.resolve<Array<{ remoteId: string; messagesResult: RemoteResult; docsResult: RemoteResult }>>([]),
    ])

    // Re-read after the network so optimistic writes made meanwhile survive.
    const latest = readRuntime(runtime)
    let channels = latest.channels
    let remoteIdToLocalId: Map<string, string>
    if (channelsResult && channelsResult.ok) {
      const channelMerge = mergeRemoteChannels(latest.channels, remoteChannels)
      channels = channelMerge.channels
      remoteIdToLocalId = channelMerge.remoteIdToLocalId
    } else {
      remoteIdToLocalId = new Map()
      for (const channel of channels) {
        const remoteId = entryRemoteId(channel)
        if (remoteId) remoteIdToLocalId.set(remoteId, channel.id)
      }
    }
    const channelIds = new Set(channels.map((channel) => channel.id))
    const channelById = new Map(channels.map((channel) => [channel.id, channel]))
    const failures: AuroraRemoteFailure[] = []
    let partial = false
    let messages = latest.messages
    let documents = latest.documents

    for (const slice of slices) {
      const channelId = remoteIdToLocalId.get(slice.remoteId) ?? slice.remoteId
      if (slice.messagesResult.ok) {
        const unreadIds = new Set<string>()
        const remote = collectRemote(slice.messagesResult.data, (item, index) => {
          const message = normaliseMessageRemote(item, index, remoteIdToLocalId, runtime.viewer)
          if (item.is_read === false && !message.readBy.includes(runtime.viewer.id)) unreadIds.add(message.id)
          return message
        })
        const channel = channelById.get(channelId)
        const cursor = channel?.pendingReadId
        if (channel && cursor) {
          const pending = remote.filter(item => Number(entryRemoteId(item)) <= cursor && !item.readBy.includes(runtime.viewer.id))
          if (pending.length) {
            channel.unreadCount = Math.max(0, channel.unreadCount - pending.length)
            for (const item of pending) item.readBy.push(runtime.viewer.id)
            const receipt = readReceipt(slice.remoteId, cursor)
            void requestJson(runtime, "post", receipt.path, receipt.body)
          } else if (remote.some(item => Number(entryRemoteId(item)) === cursor && item.readBy.includes(runtime.viewer.id))) {
            delete channel.pendingReadId
          }
        }
        for (const message of remote) {
          if (message.readBy.includes(runtime.viewer.id)) unreadIds.delete(message.id)
        }
        messages = mergeChannelMessages(messages, remote, channelId).map(item =>
          item.channelId === channelId && unreadIds.has(entryRemoteId(item) ?? item.id) && item.readBy.includes(runtime.viewer.id)
            ? { ...item, readBy: item.readBy.filter(id => id !== runtime.viewer.id) }
            : item,
        )
      } else {
        partial = true
        if (["forbidden", "unauthorized"].includes(slice.messagesResult.failure.kind)) channelIds.delete(channelId)
        failures.push(slice.messagesResult.failure)
        if (!slice.messagesResult.failure.reachable) noteBlocked(identity, slice.messagesResult.failure)
      }
      if (slice.docsResult.ok) {
        const remote = collectRemote(slice.docsResult.data, (item, index) =>
          normaliseDocumentRemote(item, index, remoteIdToLocalId),
        )
        documents = mergeChannelDocuments(documents, remote, channelId)
      } else {
        partial = true
        failures.push(slice.docsResult.failure)
        if (!slice.docsResult.failure.reachable) noteBlocked(identity, slice.docsResult.failure)
      }
    }

    let tasks = latest.tasks
    if (scope.tasks && tasksResult) {
      if (tasksResult.ok) {
        const remote = collectRemote(tasksResult.data, (item, index) =>
          normaliseTaskRemote(item, index, {
            people: latest.people,
            channels,
            messages,
          }),
        )
        tasks = mergeRemoteTasks(latest.tasks, remote)
      } else {
        partial = true
        failures.push(tasksResult.failure)
        if (!tasksResult.failure.reachable) noteBlocked(identity, tasksResult.failure)
      }
    }

    let events = latest.events
    if (scope.events && eventsResult) {
      if (eventsResult.ok) {
        const remote = collectRemote(eventsResult.data, normaliseEventRemote)
        events = mergeRemoteEvents(latest.events, remote)
      } else {
        partial = true
        failures.push(eventsResult.failure)
        if (!eventsResult.failure.reachable) noteBlocked(identity, eventsResult.failure)
      }
    }

    let snapshots = latest.snapshots
    if (scope.snapshots && snapshotsResult) {
      if (snapshotsResult.ok) {
        const remote = collectRemote(snapshotsResult.data, (item, index) =>
          normaliseSnapshotRemote(
            item,
            index,
            { people: latest.people, channels },
            remoteIdToLocalId,
          ),
        )
        snapshots = mergeRemoteSnapshots(latest.snapshots, remote)
      } else {
        partial = true
        failures.push(snapshotsResult.failure)
        if (!snapshotsResult.failure.reachable) noteBlocked(identity, snapshotsResult.failure)
      }
    }

    // A channel removed server-side must not keep its messages or docs visible.
    messages = messages.filter((message) => channelIds.has(message.channelId))
    documents = documents.filter((document) => channelIds.has(document.channelId))

    const syncedAt = new Date().toISOString()
    const next: AuroraStore = {
      ...latest,
      channelsDenied: false,
      channels: channels.filter(channel => channelIds.has(channel.id)),
      messages,
      documents,
      tasks,
      events,
      snapshots,
      lastSyncedAt: partial ? latest.lastSyncedAt : syncedAt,
      lastFailureAt: partial ? syncedAt : null,
      lastFailureReason: partial
        ? failures[0]
          ? failureLabel(failures[0])
          : "Algumas coleções não responderam."
        : null,
      lastSyncPartial: partial,
    }
    pruneResolvedAuroraIssues(next)
    const changed = persistRuntime(runtime, next)
    const reach: SessionReach = { reachable: true, partial, at: now }
    sessionReach.set(identity, reach)
    return { ...reach, changed }
  } finally {
    syncingIdentities.delete(identity)
  }
}

/* -------------------------------------------------------------------------- */
/*  Outbox flush                                                              */
/* -------------------------------------------------------------------------- */

interface ReadyWrite {
  state: "ready"
  method: "post" | "put" | "patch" | "delete"
  path: string
  body?: unknown
}

interface PreparedWrite {
  state: "ready" | "wait" | "drop"
  request?: ReadyWrite
  local?: boolean
  error?: string
}

function channelRemoteId(store: AuroraStore, channelId: string | null | undefined): string | null {
  if (!channelId) return null
  const channel = store.channels.find((candidate) => candidate.id === channelId)
  return channel ? entryRemoteId(channel) : null
}

function hasQueuedWrite(store: AuroraStore, kind: string, entityId: string) {
  return store.outbox.some((write) => write.kind === kind && write.entityId === entityId)
}

function channelDeliverable(store: AuroraStore, channelId: string | null | undefined) {
  if (!channelId) return false
  const channel = store.channels.find((candidate) => candidate.id === channelId)
  if (!channel || channel.kind !== "channel") return false
  return Boolean(channelRemoteId(store, channelId)) || hasQueuedWrite(store, "channel.create", channelId)
}

function assigneeNameFor(store: AuroraStore, task: AuroraTask): string | null {
  const person = task.assigneeId
    ? store.people.find((candidate) => candidate.id === task.assigneeId)
    : undefined
  return person?.name ?? task.assigneeName ?? null
}

function prepareWrite(store: AuroraStore, write: AuroraPendingWrite): PreparedWrite {
  switch (write.kind) {
    case "channel.create": {
      const channel = store.channels.find((candidate) => candidate.id === write.entityId)
      if (!channel) return { state: "drop" }
      if (entryRemoteId(channel)) return { state: "drop" }
      return {
        state: "ready",
        request: { state: "ready", method: "post", path: "/aurora/channels", body: auroraChannelPayload(channel) },
      }
    }
    case "message.create": {
      const parent = write.parentId
        ? store.messages.find((message) => message.id === write.parentId)
        : null
      const reply = parent ? parent.replies.find((candidate) => candidate.id === write.entityId) : null
      const message = parent ? reply : store.messages.find((candidate) => candidate.id === write.entityId)
      if (!message) return { state: "drop" }
      if (message.sync?.status === "confirmed" && entryRemoteId(message)) return { state: "drop" }
      const channelId = parent ? parent.channelId : (message as AuroraMessage).channelId
      if (!channelDeliverable(store, channelId)) return { state: "drop", local: true }
      const remoteChannel = channelRemoteId(store, channelId)
      if (!remoteChannel) return { state: "wait" }
      let parentRemote: string | null = null
      if (parent) {
        parentRemote = entryRemoteId(parent)
        if (!parentRemote) {
          if (hasQueuedWrite(store, "message.create", parent.id)) return { state: "wait" }
          return { state: "drop", local: true }
        }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "post",
          path: `/aurora/channels/${encodeURIComponent(remoteChannel)}/messages`,
          body: auroraMessagePayload(message.body, parentRemote),
        },
      }
    }
    case "message.pin": {
      const message = store.messages.find((candidate) => candidate.id === write.entityId)
      if (!message) return { state: "drop" }
      const remote = entryRemoteId(message)
      if (!remote) {
        if (hasQueuedWrite(store, "message.create", message.id)) return { state: "wait" }
        return { state: "drop", local: true }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "patch",
          path: `/aurora/messages/${encodeURIComponent(remote)}/pin`,
          body: { pinned: message.pinned },
        },
      }
    }
    case "message.reaction": {
      const emoji = asString(write.payload.emoji)
      if (!emoji) return { state: "drop" }
      const message = store.messages.find((candidate) => candidate.id === write.entityId)
      if (!message) return { state: "drop" }
      const remote = entryRemoteId(message)
      if (!remote) {
        if (hasQueuedWrite(store, "message.create", message.id)) return { state: "wait" }
        return { state: "drop", local: true }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "post",
          path: `/aurora/messages/${encodeURIComponent(remote)}/reactions`,
          body: { emoji },
        },
      }
    }
    case "doc.upsert": {
      const document = store.documents.find((candidate) => candidate.id === write.entityId)
      if (!document) return { state: "drop" }
      if (!channelDeliverable(store, document.channelId)) return { state: "drop", local: true }
      const remoteChannel = channelRemoteId(store, document.channelId)
      if (!remoteChannel) return { state: "wait" }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "put",
          path: `/aurora/channels/${encodeURIComponent(remoteChannel)}/docs`,
          body: auroraDocumentPayload(document),
        },
      }
    }
    case "task.create": {
      const task = store.tasks.find((candidate) => candidate.id === write.entityId)
      if (!task) return { state: "drop" }
      if (entryRemoteId(task)) return { state: "drop" }
      const message = task.messageId
        ? store.messages.find((candidate) => candidate.id === task.messageId)
        : null
      // Wait for the source to reach the server so the origin is not lost.
      if (
        task.messageId &&
        message &&
        !entryRemoteId(message) &&
        hasQueuedWrite(store, "message.create", message.id)
      ) {
        return { state: "wait" }
      }
      if (
        task.channelId &&
        !channelRemoteId(store, task.channelId) &&
        hasQueuedWrite(store, "channel.create", task.channelId)
      ) {
        return { state: "wait" }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "post",
          path: "/aurora/tasks",
          body: auroraTaskCreatePayload(task, {
            assigneeName: assigneeNameFor(store, task),
            messageRemoteId: message ? entryRemoteId(message) : null,
            channelRemoteId: channelRemoteId(store, task.channelId),
          }),
        },
      }
    }
    case "task.update": {
      const task = store.tasks.find((candidate) => candidate.id === write.entityId)
      if (!task) return { state: "drop" }
      const remote = entryRemoteId(task)
      if (!remote) {
        if (hasQueuedWrite(store, "task.create", task.id)) return { state: "wait" }
        return { state: "drop", local: true }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "patch",
          path: `/aurora/tasks/${encodeURIComponent(remote)}`,
          body: auroraTaskPatchPayload(task, assigneeNameFor(store, task)),
        },
      }
    }
    case "task.delete": {
      const remote = asString(write.payload.remoteId)
      if (!remote) return { state: "drop" }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "delete",
          path: `/aurora/tasks/${encodeURIComponent(remote)}`,
        },
      }
    }
    case "event.create": {
      const event = store.events.find((candidate) => candidate.id === write.entityId)
      if (!event) return { state: "drop" }
      if (entryRemoteId(event)) return { state: "drop" }
      return {
        state: "ready",
        request: { state: "ready", method: "post", path: "/aurora/events", body: auroraEventPayload(event) },
      }
    }
    case "event.update": {
      const event = store.events.find((candidate) => candidate.id === write.entityId)
      if (!event) return { state: "drop" }
      const remote = entryRemoteId(event)
      if (!remote) {
        if (hasQueuedWrite(store, "event.create", event.id)) return { state: "wait" }
        return { state: "drop", local: true }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "patch",
          path: `/aurora/events/${encodeURIComponent(remote)}`,
          body: auroraEventPayload(event),
        },
      }
    }
    case "event.delete": {
      const remote = asString(write.payload.remoteId)
      if (!remote) return { state: "drop" }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "delete",
          path: `/aurora/events/${encodeURIComponent(remote)}`,
        },
      }
    }
    case "snapshot.create": {
      const snapshot = store.snapshots.find((candidate) => candidate.id === write.entityId)
      if (!snapshot) return { state: "drop" }
      if (entryRemoteId(snapshot)) return { state: "drop" }
      if (
        snapshot.channelId &&
        !channelRemoteId(store, snapshot.channelId) &&
        hasQueuedWrite(store, "channel.create", snapshot.channelId)
      ) {
        return { state: "wait" }
      }
      return {
        state: "ready",
        request: {
          state: "ready",
          method: "post",
          path: "/aurora/chart-snapshots",
          body: auroraSnapshotPayload(snapshot, channelRemoteId(store, snapshot.channelId)),
        },
      }
    }
    default:
      return { state: "drop" }
  }
}

function locateWriteTarget(
  store: AuroraStore,
  write: AuroraPendingWrite,
): { sync?: AuroraEntrySync } | undefined {
  switch (write.kind) {
    case "channel.create":
      return store.channels.find((candidate) => candidate.id === write.entityId)
    case "message.create": {
      if (write.parentId) {
        const parent = store.messages.find((message) => message.id === write.parentId)
        return parent?.replies.find((reply) => reply.id === write.entityId)
      }
      return store.messages.find((message) => message.id === write.entityId)
    }
    case "message.pin":
    case "message.reaction":
      return store.messages.find((message) => message.id === write.entityId)
    case "doc.upsert":
      return store.documents.find((document) => document.id === write.entityId)
    case "task.create":
    case "task.update":
      return store.tasks.find((task) => task.id === write.entityId)
    case "event.create":
    case "event.update":
      return store.events.find((event) => event.id === write.entityId)
    case "snapshot.create":
      return store.snapshots.find((snapshot) => snapshot.id === write.entityId)
    default:
      return undefined
  }
}

function responseRemoteId(data: unknown): string {
  const record = asRecord(data)
  return asString(record?.id)
}

const IDLESS_WRITES = new Set(["task.delete", "event.delete"])

function confirmWrite(runtime: AuroraRuntime, write: AuroraPendingWrite, data: unknown) {
  const store = readRuntimeForWrite(runtime)
  const remoteId = responseRemoteId(data)
  const record = asRecord(data)

  switch (write.kind) {
    case "channel.create": {
      const channel = store.channels.find((candidate) => candidate.id === write.entityId)
      if (channel) channel.sync = confirmedSync(remoteId, channel.sync)
      break
    }
    case "message.create": {
      if (write.parentId) {
        const parent = store.messages.find((message) => message.id === write.parentId)
        const reply = parent?.replies.find((candidate) => candidate.id === write.entityId)
        if (reply) reply.sync = confirmedSync(remoteId, reply.sync)
      } else {
        const message = store.messages.find((candidate) => candidate.id === write.entityId)
        if (message) message.sync = confirmedSync(remoteId, message.sync)
      }
      break
    }
    case "message.pin": {
      const message = store.messages.find((candidate) => candidate.id === write.entityId)
      if (message) {
        message.pinned = asBoolean(record?.pinned, message.pinned)
        message.sync = confirmedSync(remoteId, message.sync)
      }
      break
    }
    case "message.reaction": {
      const message = store.messages.find((candidate) => candidate.id === write.entityId)
      if (message) {
        if (Array.isArray(record?.reactions)) message.reactions = reactionsFromRemote(record?.reactions)
        message.sync = confirmedSync(remoteId, message.sync)
      }
      break
    }
    case "doc.upsert": {
      const document = store.documents.find((candidate) => candidate.id === write.entityId)
      if (document) document.sync = confirmedSync(remoteId, document.sync)
      break
    }
    case "task.create":
    case "task.update": {
      const task = store.tasks.find((candidate) => candidate.id === write.entityId)
      if (task) {
        task.sync = confirmedSync(remoteId, task.sync)
        const updatedAt = asString(record?.updated_at)
        if (updatedAt) task.updatedAt = updatedAt
      }
      break
    }
    case "event.create":
    case "event.update": {
      const event = store.events.find((candidate) => candidate.id === write.entityId)
      if (event) event.sync = confirmedSync(remoteId, event.sync)
      break
    }
    case "snapshot.create": {
      const snapshot = store.snapshots.find((candidate) => candidate.id === write.entityId)
      if (snapshot) {
        // A decision added while the create was in flight is not part of the
        // server row (the response has an empty decision_note), so it stays
        // local instead of being silently dropped by the next read.
        const keepLocal = Boolean(snapshot.decision) && !asString(record?.decision_note)
        snapshot.sync = keepLocal
          ? {
              ...(snapshot.sync ?? localSync()),
              status: "local",
              remoteId,
              updatedAt: new Date().toISOString(),
              error: "Decisão salva neste dispositivo: a API Aurora atual não atualiza recortes.",
            }
          : confirmedSync(remoteId, snapshot.sync)
      }
      break
    }
    default:
      break
  }

  removeAuroraWrite(store, write.id)
  const target = locateWriteTarget(store, write)
  const unresolvedLocal = target?.sync?.status === "local" && Boolean(target.sync.error)
  if (!unresolvedLocal) {
    store.syncIssues = store.syncIssues.filter((issue) => issue.entityId !== write.entityId)
  }
  if (store.outbox.some((queued) => queued.entityId === write.entityId)) {
    const queuedTarget = locateWriteTarget(store, write)
    if (queuedTarget) queuedTarget.sync = pendingSync(queuedTarget.sync)
  }
  persistRuntime(runtime, store)
}

function dropWriteLocal(runtime: AuroraRuntime, write: AuroraPendingWrite) {
  const store = readRuntimeForWrite(runtime)
  const target = locateWriteTarget(store, write)
  if (target) {
    target.sync = {
      ...(target.sync ?? localSync()),
      status: "local",
      updatedAt: new Date().toISOString(),
    }
  }
  removeAuroraWrite(store, write.id)
  persistRuntime(runtime, store)
}

function rejectWrite(runtime: AuroraRuntime, write: AuroraPendingWrite, failure: AuroraRemoteFailure) {
  const store = readRuntimeForWrite(runtime)
  const message = failureLabel(failure)
  if (write.kind === "task.delete") {
    const snapshot = asRecord(write.payload.snapshot)
    if (snapshot) {
      store.tasks.unshift({
        ...(snapshot as unknown as AuroraTask),
        sync: rejectedSync(message),
      })
    }
  } else if (write.kind === "event.delete") {
    const snapshot = asRecord(write.payload.snapshot)
    if (snapshot) {
      store.events.unshift({
        ...(snapshot as unknown as AuroraCalendarEvent),
        sync: rejectedSync(message),
      })
    }
  } else {
    const target = locateWriteTarget(store, write)
    if (target) target.sync = rejectedSync(message, target.sync)
  }
  removeAuroraWrite(store, write.id)
  pushAuroraIssue(store, { kind: write.kind, entityId: write.entityId, message })
  persistRuntime(runtime, store)
}

function failWrite(runtime: AuroraRuntime, write: AuroraPendingWrite, failure: AuroraRemoteFailure): boolean {
  // The reaction route toggles on the server, so replaying it after an
  // ambiguous failure could invert the state. Settle it as unconfirmed and let
  // the next successful read adopt the server's reactions.
  if (write.kind === "message.reaction") {
    rejectWrite(runtime, write, {
      ...failure,
      message: failure.message
        ? `Reação não confirmada: ${failure.message}`
        : "Reação não confirmada pelo servidor.",
    })
    return false
  }
  if (failure.rejected) {
    rejectWrite(runtime, write, failure)
    return false
  }
  const store = readRuntimeForWrite(runtime)
  const queued = store.outbox.find((candidate) => candidate.id === write.id)
  const message = failureLabel(failure)
  if (queued) {
    queued.attempts += 1
    queued.lastAttemptAt = new Date().toISOString()
    queued.lastError = message
  }
  store.lastFailureAt = new Date().toISOString()
  store.lastFailureReason = message
  if (!failure.reachable) {
    sessionReach.set(runtime.identity, { reachable: false, partial: false, at: Date.now() })
  }
  noteBlocked(runtime.identity, failure)
  persistRuntime(runtime, store)
  return true
}

async function flushAuroraOutbox(runtime: AuroraRuntime): Promise<void> {
  const key = runtime.identity
  if (!key) return
  const existing = flushInFlight.get(key)
  if (existing) return existing
  const promise = runFlushAuroraOutbox(runtime).finally(() => {
    if (flushInFlight.get(key) === promise) flushInFlight.delete(key)
  })
  flushInFlight.set(key, promise)
  return promise
}

async function runFlushAuroraOutbox(runtime: AuroraRuntime): Promise<void> {
  // A collection read in flight must settle before writes resume.
  if (syncingIdentities.has(runtime.identity)) return
  for (let step = 0; step < 25; step += 1) {
    if ((blockedUntil.get(runtime.identity) ?? 0) > Date.now()) return
    const store = readRuntime(runtime)
    if (!store.outbox.length) return

    let chosen: { write: AuroraPendingWrite; request: ReadyWrite } | null = null
    let dropped = false
    scan: for (const write of [...store.outbox]) {
      const prepared = prepareWrite(store, write)
      if (prepared.state === "ready" && prepared.request) {
        chosen = { write, request: prepared.request }
        break
      }
      if (prepared.state === "drop") {
        if (prepared.local) {
          dropWriteLocal(runtime, write)
        } else {
          const stale = readRuntimeForWrite(runtime)
          removeAuroraWrite(stale, write.id)
          pushAuroraIssue(stale, {
            kind: write.kind,
            entityId: write.entityId,
            message: prepared.error ?? "Alteração sem destino no servidor Aurora.",
          })
          persistRuntime(runtime, stale)
        }
        dropped = true
        break scan
      }
    }
    if (dropped) continue
    if (!chosen) return

    const result = await requestJson(runtime, chosen.request.method, chosen.request.path, chosen.request.body)
    if (result.ok) {
      // A coalesced write may have changed while the request was in flight.
      // Re-send the newer intent instead of settling an outdated one.
      if (isCoalescingAuroraWrite(chosen.write.kind)) {
        const latest = readRuntimeForWrite(runtime)
        const prepared = prepareWrite(latest, chosen.write)
        if (
          prepared.state === "ready" &&
          prepared.request &&
          JSON.stringify(prepared.request.body) !== JSON.stringify(chosen.request.body)
        ) {
          const queued = latest.outbox.find((candidate) => candidate.id === chosen?.write.id)
          if (queued) {
            queued.lastAttemptAt = new Date().toISOString()
            queued.lastError = null
          }
          persistRuntime(runtime, latest)
          continue
        }
      }
      if (!IDLESS_WRITES.has(chosen.write.kind) && !responseRemoteId(result.data)) {
        const pending = readRuntimeForWrite(runtime)
        const queued = pending.outbox.find((candidate) => candidate.id === chosen?.write.id)
        if (queued) {
          queued.attempts += 1
          queued.lastError = "Resposta sem o ID do servidor; alteração mantida como pendente."
          queued.lastAttemptAt = new Date().toISOString()
        }
        persistRuntime(runtime, pending)
        return
      }
      confirmWrite(runtime, chosen.write, result.data)
      continue
    }
    if (failWrite(runtime, chosen.write, result.failure)) return
  }
}

/* -------------------------------------------------------------------------- */
/*  Realtime (server-sent events)                                             */
/* -------------------------------------------------------------------------- */

export type AuroraRealtimeStatus = "connected" | "reconnecting" | "offline"

export interface AuroraRealtimeEvent {
  kind: string
  company_id?: number | string | null
  channel_id?: number | string | null
  entity_id?: string | number | null
  timestamp?: string
}

interface AuroraRealtimeOptions {
  enabled?: boolean
  invalidateKey?: readonly unknown[]
  onEvent?: (event: AuroraRealtimeEvent) => void
}

const REALTIME_RETRY_BASE_MS = 1_000
const REALTIME_RETRY_MAX_MS = 20_000

type ClerkWindow = Window & {
  Clerk?: { session?: { getToken?: () => Promise<string | null> } }
}

async function realtimeToken(): Promise<string | null> {
  if (typeof window === "undefined") return null
  try {
    const token = await (window as ClerkWindow).Clerk?.session?.getToken?.()
    return token || null
  } catch {
    return null
  }
}

/** Mirrors the axios interceptor so the stream resolves the same company. */
function companySlugHeader(): Record<string, string> {
  if (typeof document === "undefined") return {}
  const prefix = "pareto_company_slug="
  const entry = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
  if (!entry) return {}
  const slug = decodeURIComponent(entry.slice(prefix.length))
  return slug ? { "X-Company-Slug": slug } : {}
}

/** Splits complete SSE frames off the read buffer, keeping the partial tail. */
function drainSseFrames(buffer: string): { frames: string[]; rest: string } {
  const parts = buffer.split(/\r?\n\r?\n/)
  const rest = parts.pop() ?? ""
  return { frames: parts, rest }
}

function sseFrameData(frame: string): string {
  return frame
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""))
    .join("\n")
}

/* -------------------------------------------------------------------------- */
/*  Realtime sync coordinator                                                  */
/* -------------------------------------------------------------------------- */

function scopeForRealtimeEvent(event: AuroraRealtimeEvent): SyncScope {
  const kind = event.kind
  if (kind === "stream.lagged") return fullSyncScope()
  const scope = createSyncScope()
  const channelId =
    event.channel_id === undefined || event.channel_id === null ? "" : String(event.channel_id)
  if (kind === "channel.created") {
    scope.channels = true
    if (channelId) scope.channelRemoteIds.add(channelId)
    return scope
  }
  if (kind.startsWith("message.") || kind === "doc.updated") {
    scope.channels = true
    if (channelId) scope.channelRemoteIds.add(channelId)
    else scope.channelsAll = true
    return scope
  }
  if (kind.startsWith("task.")) {
    scope.tasks = true
    return scope
  }
  if (kind.startsWith("event.")) {
    scope.events = true
    return scope
  }
  if (kind.startsWith("snapshot.")) {
    scope.snapshots = true
    return scope
  }
  return fullSyncScope()
}

const REALTIME_SYNC_DEBOUNCE_MS = 1_500
const REALTIME_SYNC_MIN_INTERVAL_MS = 3_000

interface RealtimeSyncState {
  runtime: AuroraRuntime
  scope: SyncScope
  timer: ReturnType<typeof setTimeout> | null
  running: boolean
  lastRunAt: number
}

const realtimeSyncStates = new Map<string, RealtimeSyncState>()

function scheduleRealtimeFlush(identity: string, delay: number) {
  const state = realtimeSyncStates.get(identity)
  if (!state) return
  if (state.timer) clearTimeout(state.timer)
  state.timer = setTimeout(() => {
    state.timer = null
    void flushRealtimeWorkspaceSync(identity)
  }, delay)
}

async function runWorkspaceSync(runtime: AuroraRuntime, scope: SyncScope) {
  const outcome = await syncCollections(runtime, scope)
  const reach: SessionReach = { reachable: outcome.reachable, partial: outcome.partial, at: outcome.at }
  sessionReach.set(runtime.identity, reach)
  publishSummary(runtime, reach)
  await flushAuroraOutbox(runtime)
  publishSummary(runtime, reach)
  if (outcome.changed) {
    void runtime.queryClient.invalidateQueries({ queryKey: runtime.baseKey })
  }
}

async function flushRealtimeWorkspaceSync(identity: string) {
  const state = realtimeSyncStates.get(identity)
  if (!state) return
  if (state.running || syncInFlight.has(identity)) {
    scheduleRealtimeFlush(identity, 500)
    return
  }
  if (!hasSyncScope(state.scope)) return
  const scope = state.scope
  state.scope = createSyncScope()
  state.running = true
  state.lastRunAt = Date.now()
  try {
    await runWorkspaceSync(state.runtime, scope)
  } finally {
    state.running = false
    if (hasSyncScope(state.scope) && !state.timer) {
      scheduleRealtimeFlush(identity, 200)
    }
  }
}

function scheduleRealtimeWorkspaceSync(runtime: AuroraRuntime, event: AuroraRealtimeEvent) {
  const identity = runtime.identity
  if (!identity) return
  let state = realtimeSyncStates.get(identity)
  if (!state) {
    state = {
      runtime,
      scope: createSyncScope(),
      timer: null,
      running: false,
      lastRunAt: 0,
    }
    realtimeSyncStates.set(identity, state)
  }
  state.runtime = runtime
  mergeSyncScope(state.scope, scopeForRealtimeEvent(event))
  if (state.running || syncInFlight.has(identity)) {
    scheduleRealtimeFlush(identity, 500)
    return
  }
  const now = Date.now()
  const waitForInterval = state.lastRunAt
    ? state.lastRunAt + REALTIME_SYNC_MIN_INTERVAL_MS - now
    : 0
  scheduleRealtimeFlush(identity, Math.max(REALTIME_SYNC_DEBOUNCE_MS, waitForInterval))
}

/* -------------------------------------------------------------------------- */
/*  Shared SSE connection (ref-counted per company)                           */
/* -------------------------------------------------------------------------- */

interface RealtimeHubListener {
  onEvent: (event: AuroraRealtimeEvent) => void
  onStatus: (status: AuroraRealtimeStatus) => void
}

interface RealtimeHubEntry {
  companyKey: string
  listeners: Set<RealtimeHubListener>
  status: AuroraRealtimeStatus
  stop: (() => void) | null
}

const realtimeHub = new Map<string, RealtimeHubEntry>()

function setRealtimeHubStatus(entry: RealtimeHubEntry, status: AuroraRealtimeStatus) {
  if (entry.status === status) return
  entry.status = status
  for (const listener of [...entry.listeners]) listener.onStatus(status)
}

function connectRealtimeHubEntry(entry: RealtimeHubEntry) {
  let disposed = false
  let controller: AbortController | null = null
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let attempt = 0
  const companyKey = entry.companyKey
  const numericCompany = /^\d+$/.test(companyKey)

  const handlePayload = (raw: string) => {
    let event: AuroraRealtimeEvent
    try {
      event = JSON.parse(raw) as AuroraRealtimeEvent
    } catch {
      return
    }
    if (!event || typeof event !== "object" || typeof event.kind !== "string") return
    // The server already scopes the stream; this guards a misrouted frame so a
    // foreign company can never invalidate this workspace.
    const eventCompany =
      event.company_id === undefined || event.company_id === null ? "" : String(event.company_id)
    if (numericCompany && eventCompany && eventCompany !== companyKey) return
    for (const listener of [...entry.listeners]) listener.onEvent(event)
  }

  const scheduleRetry = () => {
    if (disposed) return
    setRealtimeHubStatus(entry, "reconnecting")
    const delay = Math.min(
      REALTIME_RETRY_MAX_MS,
      REALTIME_RETRY_BASE_MS * 2 ** Math.min(attempt, 5),
    )
    attempt += 1
    retryTimer = setTimeout(() => {
      retryTimer = null
      void connect()
    }, delay + Math.floor(Math.random() * 250))
  }

  const connect = async (): Promise<void> => {
    if (disposed) return
    const token = await realtimeToken()
    if (disposed) return
    controller = new AbortController()
    try {
      const response = await fetch(`${getApiUrl()}/aurora/stream`, {
        method: "GET",
        headers: {
          Accept: "text/event-stream",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...companySlugHeader(),
        },
        credentials: "include",
        cache: "no-store",
        signal: controller.signal,
      })
      if (!response.ok || !response.body) {
        throw new Error(`aurora stream failed with ${response.status}`)
      }
      attempt = 0
      setRealtimeHubStatus(entry, "connected")
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      while (!disposed) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const { frames, rest } = drainSseFrames(buffer)
        buffer = rest
        for (const frame of frames) {
          const data = sseFrameData(frame)
          if (data) handlePayload(data)
        }
      }
      void reader.cancel().catch(() => undefined)
      if (!disposed) scheduleRetry()
    } catch (error) {
      if (disposed || (error instanceof DOMException && error.name === "AbortError")) return
      scheduleRetry()
    }
  }

  entry.stop = () => {
    disposed = true
    controller?.abort()
    if (retryTimer) clearTimeout(retryTimer)
    retryTimer = null
  }
  void connect()
}

function subscribeRealtimeHub(companyKey: string, listener: RealtimeHubListener): () => void {
  let entry = realtimeHub.get(companyKey)
  if (!entry) {
    entry = { companyKey, listeners: new Set(), status: "offline", stop: null }
    realtimeHub.set(companyKey, entry)
  }
  entry.listeners.add(listener)
  listener.onStatus(entry.status)
  if (!entry.stop) connectRealtimeHubEntry(entry)
  return () => {
    const current = realtimeHub.get(companyKey)
    if (!current) return
    current.listeners.delete(listener)
    if (current.listeners.size === 0) {
      current.stop?.()
      current.stop = null
      realtimeHub.delete(companyKey)
    }
  }
}

/**
 * Consumes `/api/v1/aurora/stream` (SSE) through one shared, ref-counted
 * connection per company. The page, header and sidebar subscribe to the same
 * stream instead of opening duplicate connections. Reconnects with capped
 * exponential backoff and aborts cleanly on unmount. `EventSource` cannot send
 * the bearer token, hence the streaming `fetch`.
 */
export function useAuroraRealtimeStream(
  companyId: string | number | null | undefined,
  options: AuroraRealtimeOptions = {},
): { status: AuroraRealtimeStatus; lastEvent: AuroraRealtimeEvent | null } {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuroraRealtimeStatus>("offline")
  const { enabled = true, invalidateKey, onEvent } = options
  const onEventRef = useRef(onEvent)
  const invalidateKeyRef = useRef(invalidateKey)
  useEffect(() => {
    onEventRef.current = onEvent
    invalidateKeyRef.current = invalidateKey
  }, [invalidateKey, onEvent])
  const companyKey = companyId === null || companyId === undefined ? "" : String(companyId)

  useEffect(() => {
    if (!enabled || !companyKey || !isBrowser()) return

    const unsubscribe = subscribeRealtimeHub(companyKey, {
      onEvent: (event) => {
        if (onEventRef.current) {
          onEventRef.current(event)
          return
        }
        // Legacy callers without an onEvent callback still get cache invalidation.
        void queryClient.invalidateQueries({
          queryKey: invalidateKeyRef.current ?? ["aurora-work"],
        })
      },
      onStatus: (next) => setStatus(next),
    })

    return unsubscribe
  }, [companyKey, enabled, queryClient])

  const effectiveStatus: AuroraRealtimeStatus =
    enabled && companyKey && isBrowser() ? status : "offline"
  return { status: effectiveStatus, lastEvent: null }
}

/* -------------------------------------------------------------------------- */
/*  Hook                                                                      */
/* -------------------------------------------------------------------------- */

export interface AuroraWorkspace {
  companySlug: string
  viewer: AuroraPerson
  isLive: boolean
  isLoading: boolean
  realtimeStatus: AuroraRealtimeStatus
  syncStatus: AuroraWorkspaceSyncStatus
  pendingWrites: number
  rejectedItems: number
  lastSyncedAt: string | null
  people: AuroraPerson[]
  channels: AuroraChannel[]
  messages: AuroraMessage[]
  documents: AuroraDocument[]
  tasks: AuroraTask[]
  events: AuroraCalendarEvent[]
  snapshots: AuroraGraphSnapshot[]
  actions: {
    createChannel: (input: { name: string; sector: string; description?: string }) => AuroraChannel | null
    sendMessage: (channelId: string, body: string, parentMessageId?: string | null) => AuroraMessage | AuroraReply | null
    toggleReaction: (messageId: string, emoji: string) => void
    togglePin: (messageId: string) => void
    markChannelRead: (channelId: string) => void
    markMentionRead: (messageId: string) => void
    createDocument: (input: AuroraDocumentInput) => AuroraDocument | null
    updateDocument: (documentId: string, patch: Partial<Pick<AuroraDocument, "title" | "body" | "checklist" | "kind">>) => void
    addChecklistItem: (documentId: string, text: string) => void
    toggleChecklistItem: (documentId: string, itemId: string) => void
    createTask: (input: AuroraTaskInput) => AuroraTask | null
    createTaskFromMessage: (messageId: string, overrides?: Partial<AuroraTaskInput>) => AuroraTask | null
    updateTask: (taskId: string, patch: Partial<AuroraTask>) => void
    deleteTask: (taskId: string) => void
    createEvent: (input: AuroraEventInput) => AuroraCalendarEvent | null
    updateEvent: (eventId: string, input: AuroraEventInput) => void
    deleteEvent: (eventId: string) => void
    createSnapshot: (channelId: string, title: string) => AuroraGraphSnapshot | null
    registerDecision: (snapshotId: string, input: AuroraSnapshotDecisionInput) => void
  }
}

function isBrowser() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined"
}

function personForMentions(people: AuroraPerson[], body: string, viewer: AuroraPerson): string[] {
  const mentioned = new Set<string>()
  for (const person of people) {
    const full = `@${person.name}`
    const short = `@${person.shortName}`
    if (body.includes(full) || body.includes(short)) mentioned.add(person.id)
  }
  if (body.includes("@você") || body.includes("@voce")) mentioned.add(viewer.id)
  return [...mentioned]
}

let idCounter = 0

function newId(prefix: string) {
  idCounter += 1
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${idCounter}-${random}`
}

interface SharedSyncState {
  channelsDenied?: boolean
  status: AuroraWorkspaceSyncStatus
  pending: number
  rejected: number
  lastSyncedAt: string | null
  checked: boolean
}

export function useAuroraWorkspace(): AuroraWorkspace {
  const { activeCompany, activeCompanySlug, currentUser } = useUserContext()
  // No `global` fallback: without a resolved company the workspace stays empty
  // and does not read or write any company bucket.
  const companySlug = (activeCompanySlug ?? "").trim()
  const queryClient = useQueryClient()
  const storage = useMemo(() => browserStorage(), [])

  const viewer = useMemo(
    () =>
      buildViewer({
        id: currentUser?.db_id || currentUser?.id || "me",
        name: currentUser?.nickname || currentUser?.name || "Você",
      }),
    [currentUser?.db_id, currentUser?.id, currentUser?.nickname, currentUser?.name],
  )

  const identity = identityKey(companySlug, viewer.id)
  const baseKey = useMemo(() => ["aurora-work", companySlug, viewer.id] as const, [companySlug, viewer.id])
  const syncKey = useMemo(() => [...baseKey, "sync"] as const, [baseKey])
  const runtime = useMemo<AuroraRuntime>(
    () => ({ identity, companySlug, viewer, queryClient, baseKey }),
    [baseKey, companySlug, identity, queryClient, viewer],
  )

  const read = useCallback(
    () => readStoredAuroraStore(storage, companySlug, viewer),
    [companySlug, storage, viewer],
  )

  const applySummary = useCallback(
    (store: AuroraStore, reach?: SessionReach) => {
      publishSummary(runtime, reach, store)
    },
    [runtime],
  )

  const refresh = useCallback(() => publishSummary(runtime), [runtime])

  const flushOutbox = useCallback(async () => {
    if (!identity) return
    await flushAuroraOutbox(runtime)
    refresh()
  }, [identity, refresh, runtime])

  const commit = useCallback(
    (mutator: (store: AuroraStore) => void): AuroraStore | null => {
      if (!companySlug) return null
      const store = readRuntimeForWrite(runtime)
      mutator(store)
      store.updatedAt = new Date().toISOString()
      writeStore(identity, companySlug, viewer.id, store)
      applyStoreToCache(queryClient, baseKey, store)
      applySummary(store)
      return store
    },
    [applySummary, baseKey, companySlug, identity, queryClient, runtime, viewer.id],
  )

  const peopleQuery = useQuery({ queryKey: [...baseKey, "people"], queryFn: () => read().people, staleTime: Infinity })
  const channelsQuery = useQuery({ queryKey: [...baseKey, "channels"], queryFn: () => read().channels, staleTime: Infinity })
  const messagesQuery = useQuery({ queryKey: [...baseKey, "messages"], queryFn: () => read().messages, staleTime: Infinity })
  const documentsQuery = useQuery({ queryKey: [...baseKey, "documents"], queryFn: () => read().documents, staleTime: Infinity })
  const tasksQuery = useQuery({ queryKey: [...baseKey, "tasks"], queryFn: () => read().tasks, staleTime: Infinity })
  const eventsQuery = useQuery({ queryKey: [...baseKey, "events"], queryFn: () => read().events, staleTime: Infinity })
  const snapshotsQuery = useQuery({ queryKey: [...baseKey, "snapshots"], queryFn: () => read().snapshots, staleTime: Infinity })
  const syncQuery = useQuery<SharedSyncState>({
    queryKey: syncKey,
    queryFn: () => {
      const reach = sessionReach.get(identity)
      const store = read()
      const summary = summarizeAuroraSync(store, {
        reachable: reach?.reachable ?? false,
        partial: reach?.partial ?? false,
      })
      return {
        ...summary,
        lastSyncedAt: store.lastSyncedAt,
        channelsDenied: store.channelsDenied,
        checked: Boolean(reach),
      }
    },
    staleTime: Infinity,
  })

  useEffect(() => {
    if (!identity) return
    let active = true
    void (async () => {
      const outcome = await syncCollections(runtime)
      if (!active) return
      const reach: SessionReach = {
        reachable: outcome.reachable,
        partial: outcome.partial,
        at: outcome.at,
      }
      sessionReach.set(identity, reach)
      publishSummary(runtime, reach)
      await flushAuroraOutbox(runtime)
      if (!active) return
      publishSummary(runtime, reach)
    })()
    return () => {
      active = false
    }
  }, [identity, runtime])

  useEffect(() => {
    const key = auroraStorageKey(companySlug, viewer.id)
    if (!isBrowser() || !key) return
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) {
        persistedFingerprints.delete(identity)
        void queryClient.invalidateQueries({ queryKey: baseKey })
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [baseKey, companySlug, identity, queryClient, viewer.id])

  const onRealtimeEvent = useCallback(
    (event: AuroraRealtimeEvent) => {
      if (!identity) return
      scheduleRealtimeWorkspaceSync(runtime, event)
    },
    [identity, runtime],
  )

  const realtime = useAuroraRealtimeStream(activeCompany?.id ?? (activeCompanySlug || null), {
    invalidateKey: baseKey,
    onEvent: onRealtimeEvent,
  })

  const actions = useMemo<AuroraWorkspace["actions"]>(() => {
    const flush = () => {
      void flushOutbox()
    }

    function localOrPending(deliverable: boolean) {
      return deliverable ? pendingSync() : localSync()
    }

    function markRead(channelId: string, messageId?: string) {
      const current = read()
      if (current.channelsDenied) return
      const channel = current.channels.find(item => item.id === channelId)
      if (!channel) return
      const rows = current.messages.filter(item => item.channelId === channelId)
      const target = messageId ? rows.find(item => item.id === messageId) : undefined
      if (messageId && (!target || target.readBy.includes(viewer.id))) return
      const cursor = target ? Number(entryRemoteId(target)) : Math.max(0, ...rows.map(item => Number(entryRemoteId(item)) || 0))
      const remote = entryRemoteId(channel)
      const deliver = remote && Number.isSafeInteger(cursor) && cursor > 0
      commit(store => {
        const saved = store.channels.find(item => item.id === channelId)
        if (!saved) return
        let count = 0
        for (const item of store.messages) {
          if (item.channelId !== channelId) continue
          const id = Number(entryRemoteId(item))
          if (target && item.id !== target.id && (!deliver || !id || id > cursor)) continue
          if (!item.readBy.includes(viewer.id)) {
            item.readBy.push(viewer.id)
            if (item.authorId !== viewer.id) count++
          }
          for (const reply of item.replies) {
            if (!reply.readBy.includes(viewer.id)) reply.readBy.push(viewer.id)
          }
        }
        saved.unreadCount = target ? Math.max(0, saved.unreadCount - count) : 0
        if (deliver) saved.pendingReadId = Math.max(saved.pendingReadId ?? 0, cursor)
      })
      if (deliver && remote) {
        const receipt = readReceipt(remote, cursor)
        void requestJson(runtime, "post", receipt.path, receipt.body)
      }
    }

    return {
      createChannel({ name, sector, description = "" }) {
        if (!companySlug) return null
        const clean = name.trim().replace(/^#/, "")
        if (!clean) return null
        let created: AuroraChannel | null = null
        commit((store) => {
          const slug =
            clean
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/(^-|-$)/g, "") || `canal-${Date.now()}`
          const channel: AuroraChannel = {
            id: newId("ch"),
            slug,
            name: clean,
            sector: sector.trim() || "Geral",
            description: description.trim(),
            kind: "channel",
            memberIds: [viewer.id],
            unreadCount: 0,
            lastActivityAt: new Date().toISOString(),
            sync: pendingSync(),
          }
          created = channel
          store.channels.push(channel)
          enqueueAuroraWrite(store, { kind: "channel.create", entityId: channel.id, payload: {} })
        })
        flush()
        return created
      },

      sendMessage(channelId, body, parentMessageId = null) {
        if (!companySlug) return null
        const clean = body.trim()
        if (!clean) return null
        const now = new Date().toISOString()
        let created: AuroraMessage | AuroraReply | null = null
        commit((store) => {
          const channel = store.channels.find((candidate) => candidate.id === channelId)
          const deliverable = channelDeliverable(store, channelId)
          const mentions = personForMentions(store.people, clean, viewer)
          const sync = localOrPending(deliverable)

          if (parentMessageId) {
            const parent = store.messages.find((message) => message.id === parentMessageId)
            if (!parent) return
            const parentDeliverable =
              Boolean(entryRemoteId(parent)) || hasQueuedWrite(store, "message.create", parent.id)
            const reply: AuroraReply = {
              id: newId("rep"),
              messageId: parent.id,
              authorId: viewer.id,
              authorName: viewer.name,
              body: clean,
              createdAt: now,
              mentions,
              readBy: [viewer.id],
              sync: deliverable && parentDeliverable ? pendingSync() : localSync(),
            }
            parent.replies.push(reply)
            created = reply
            if (deliverable && parentDeliverable) {
              enqueueAuroraWrite(store, {
                kind: "message.create",
                entityId: reply.id,
                parentId: parent.id,
                payload: { body: clean },
              })
            }
          } else {
            const message: AuroraMessage = {
              id: newId("msg"),
              channelId,
              authorId: viewer.id,
              authorName: viewer.name,
              body: clean,
              createdAt: now,
              reactions: [],
              replies: [],
              pinned: false,
              mentions,
              readBy: [viewer.id],
              taskId: null,
              kind: "message",
              sync,
            }
            store.messages.push(message)
            created = message
            if (deliverable) {
              enqueueAuroraWrite(store, {
                kind: "message.create",
                entityId: message.id,
                payload: { body: clean },
              })
            }
          }
          if (channel) channel.lastActivityAt = now
        })
        flush()
        return created
      },

      toggleReaction(messageId, emoji) {
        commit((store) => {
          const message = store.messages.find((candidate) => candidate.id === messageId)
          if (!message) return
          const existing = message.reactions.find((reaction) => reaction.emoji === emoji)
          if (!existing) {
            message.reactions.push({ emoji, userIds: [viewer.id] })
          } else if (existing.userIds.includes(viewer.id)) {
            existing.userIds = existing.userIds.filter((id) => id !== viewer.id)
            if (!existing.userIds.length) {
              message.reactions = message.reactions.filter((reaction) => reaction.emoji !== emoji)
            }
          } else {
            existing.userIds.push(viewer.id)
          }
          const deliverable =
            Boolean(entryRemoteId(message)) || hasQueuedWrite(store, "message.create", message.id)
          if (deliverable) {
            message.sync = pendingSync(message.sync)
            enqueueAuroraWrite(store, {
              kind: "message.reaction",
              entityId: message.id,
              payload: { emoji },
            })
          } else {
            message.sync = { ...(message.sync ?? localSync()), status: "local", updatedAt: new Date().toISOString() }
          }
        })
        flush()
      },

      togglePin(messageId) {
        commit((store) => {
          const message = store.messages.find((candidate) => candidate.id === messageId)
          if (!message) return
          message.pinned = !message.pinned
          const deliverable =
            Boolean(entryRemoteId(message)) || hasQueuedWrite(store, "message.create", message.id)
          if (deliverable) {
            // The current Rust route is PATCH /aurora/messages/:id/pin.
            message.sync = pendingSync(message.sync)
            enqueueAuroraWrite(store, { kind: "message.pin", entityId: message.id, payload: {} })
          } else {
            message.sync = { ...(message.sync ?? localSync()), status: "local", updatedAt: new Date().toISOString() }
          }
        })
        flush()
      },

      markChannelRead(channelId) {
        markRead(channelId)
      },

      markMentionRead(messageId) {
        const message = read().messages.find(item => item.id === messageId)
        if (message) markRead(message.channelId, messageId)
      },

      createDocument(input) {
        if (!companySlug) return null
        if (!input.title.trim()) return null
        let created: AuroraDocument | null = null
        commit((store) => {
          const deliverable = channelDeliverable(store, input.channelId)
          const document: AuroraDocument = {
            id: newId("doc"),
            channelId: input.channelId,
            title: input.title.trim(),
            kind: input.kind,
            body: "",
            checklist: [],
            updatedAt: new Date().toISOString(),
            updatedBy: viewer.id,
            version: 1,
            sync: localOrPending(deliverable),
          }
          created = document
          store.documents.unshift(document)
          if (deliverable) {
            enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: document.id, payload: {} })
          }
        })
        flush()
        return created
      },

      updateDocument(documentId, patchValue) {
        commit((store) => {
          const document = store.documents.find((candidate) => candidate.id === documentId)
          if (!document) return
          if (patchValue.title !== undefined) document.title = patchValue.title
          if (patchValue.body !== undefined) document.body = patchValue.body
          if (patchValue.checklist !== undefined) document.checklist = patchValue.checklist
          if (patchValue.kind !== undefined) document.kind = patchValue.kind
          document.updatedAt = new Date().toISOString()
          document.updatedBy = viewer.id
          document.version += 1
          const deliverable = channelDeliverable(store, document.channelId)
          document.sync = localOrPending(deliverable)
          if (deliverable) {
            enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: document.id, payload: {} })
          }
        })
        flush()
      },

      addChecklistItem(documentId, text) {
        if (!companySlug) return
        const clean = text.trim()
        if (!clean) return
        commit((store) => {
          const document = store.documents.find((candidate) => candidate.id === documentId)
          if (!document) return
          document.checklist.push({ id: newId("chk"), text: clean, done: false, doneBy: null })
          document.updatedAt = new Date().toISOString()
          document.updatedBy = viewer.id
          document.version += 1
          const deliverable = channelDeliverable(store, document.channelId)
          document.sync = localOrPending(deliverable)
          if (deliverable) {
            enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: document.id, payload: {} })
          }
        })
        flush()
      },

      toggleChecklistItem(documentId, itemId) {
        commit((store) => {
          const document = store.documents.find((candidate) => candidate.id === documentId)
          if (!document) return
          const item = document.checklist.find((candidate) => candidate.id === itemId)
          if (!item) return
          item.done = !item.done
          item.doneBy = item.done ? viewer.id : null
          document.updatedAt = new Date().toISOString()
          document.updatedBy = viewer.id
          document.version += 1
          const deliverable = channelDeliverable(store, document.channelId)
          document.sync = localOrPending(deliverable)
          if (deliverable) {
            enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: document.id, payload: {} })
          }
        })
        flush()
      },

      createTask(input) {
        if (!companySlug) return null
        const title = input.title.trim()
        if (!title) return null
        const now = new Date().toISOString()
        let created: AuroraTask | null = null
        commit((store) => {
          const task: AuroraTask = {
            id: newId("task"),
            title,
            description: input.description?.trim() || "",
            status: input.status ?? "todo",
            priority: input.priority ?? "medium",
            assigneeId: input.assigneeId ?? viewer.id,
            dueDate: input.dueDate || null,
            dueTime: input.dueTime || null,
            areaLabel: input.areaLabel,
            steps: input.steps,
            checked: input.checked,
            origin: input.origin ?? { kind: "manual", label: "Criada por você" },
            channelId: input.channelId ?? null,
            messageId: input.messageId ?? null,
            createdAt: now,
            updatedAt: now,
            completedAt: input.status === "done" ? now : null,
            sync: pendingSync(),
          }
          created = task
          store.tasks.unshift(task)
          enqueueAuroraWrite(store, { kind: "task.create", entityId: task.id, payload: {} })
        })
        flush()
        return created
      },

      createTaskFromMessage(messageId, overrides = {}) {
        if (!companySlug) return null
        let created: AuroraTask | null = null
        commit((store) => {
          const message = store.messages.find((candidate) => candidate.id === messageId)
          if (!message) return
          const channel = store.channels.find((candidate) => candidate.id === message.channelId)
          const author = store.people.find((candidate) => candidate.id === message.authorId)
          const now = new Date().toISOString()
          const title =
            overrides.title?.trim() ||
            message.body.replace(/\s+/g, " ").slice(0, 92).replace(/[.,;:!?]+$/, "")
          const task: AuroraTask = {
            id: newId("task"),
            title,
            description:
              overrides.description ??
              `Criada a partir da mensagem de ${author?.shortName || "um colega"} em #${channel?.name || "canal"}.`,
            status: overrides.status ?? "todo",
            priority: overrides.priority ?? "medium",
            assigneeId: overrides.assigneeId ?? viewer.id,
            dueDate: overrides.dueDate ?? null,
            dueTime: overrides.dueTime ?? null,
            areaLabel: overrides.areaLabel,
            steps: overrides.steps,
            checked: overrides.checked,
            origin: overrides.origin ?? {
              kind: "channel",
              label: `#${channel?.name || "canal"}`,
              channelId: message.channelId,
              messageId: message.id,
            },
            channelId: message.channelId,
            messageId: message.id,
            createdAt: now,
            updatedAt: now,
            completedAt: null,
            sync: pendingSync(),
          }
          created = task
          store.tasks.unshift(task)
          message.taskId = task.id
          enqueueAuroraWrite(store, { kind: "task.create", entityId: task.id, payload: {} })
        })
        flush()
        return created
      },

      updateTask(taskId, patchValue) {
        commit((store) => {
          const task = store.tasks.find((candidate) => candidate.id === taskId)
          if (!task) return
          const next = { ...task, ...patchValue, updatedAt: new Date().toISOString() }
          if (patchValue.origin?.kind === "manual" && patchValue.areaLabel === undefined) {
            next.areaLabel = patchValue.origin.label
          }
          if (patchValue.status === "done" && task.status !== "done") next.completedAt = new Date().toISOString()
          if (patchValue.status && patchValue.status !== "done") next.completedAt = null
          Object.assign(task, next)
          const remote = entryRemoteId(task)
          const queuedCreate = hasQueuedWrite(store, "task.create", task.id)
          if (remote || queuedCreate) {
            task.sync = pendingSync(task.sync)
            enqueueAuroraWrite(store, { kind: "task.update", entityId: task.id, payload: {} })
          } else {
            task.sync = { ...(task.sync ?? localSync()), status: "local", updatedAt: new Date().toISOString() }
          }
        })
        flush()
      },

      deleteTask(taskId) {
        commit((store) => {
          const task = store.tasks.find((candidate) => candidate.id === taskId)
          const remote = task ? entryRemoteId(task) : null
          store.tasks = store.tasks.filter((candidate) => candidate.id !== taskId)
          store.outbox = store.outbox.filter(
            (write) =>
              write.entityId !== taskId ||
              !["task.create", "task.update", "task.delete"].includes(write.kind),
          )
          for (const message of store.messages) {
            if (message.taskId === taskId) message.taskId = null
          }
          if (task && remote) {
            enqueueAuroraWrite(store, {
              kind: "task.delete",
              entityId: task.id,
              payload: { remoteId: remote, snapshot: task },
            })
          }
        })
        flush()
      },

      createEvent(input) {
        if (!companySlug) return null
        if (!input.title.trim()) return null
        const now = new Date().toISOString()
        let created: AuroraCalendarEvent | null = null
        commit((store) => {
          const event: AuroraCalendarEvent = {
            id: newId("evt"),
            title: input.title.trim(),
            description: input.description?.trim() || "",
            kind: input.kind,
            startAt: input.startAt,
            endAt: input.endAt,
            allDay: input.allDay ?? false,
            location: input.location?.trim() || "",
            ownerId: input.ownerId ?? viewer.id,
            participantIds: input.participantIds ? [...input.participantIds] : [],
            createdAt: now,
            updatedAt: now,
            sync: pendingSync(),
          }
          created = event
          store.events.push(event)
          enqueueAuroraWrite(store, { kind: "event.create", entityId: event.id, payload: {} })
        })
        flush()
        return created
      },

      updateEvent(eventId, input) {
        commit((store) => {
          const event = store.events.find((candidate) => candidate.id === eventId)
          if (!event) return
          event.title = input.title.trim()
          event.description = input.description?.trim() || ""
          event.kind = input.kind
          event.startAt = input.startAt
          event.endAt = input.endAt
          event.allDay = input.allDay ?? false
          event.location = input.location?.trim() || ""
          event.ownerId = input.ownerId ?? viewer.id
          if (input.participantIds !== undefined) {
            event.participantIds = input.participantIds ? [...input.participantIds] : []
          }
          event.updatedAt = new Date().toISOString()
          const remote = entryRemoteId(event)
          const queuedCreate = hasQueuedWrite(store, "event.create", event.id)
          if (remote || queuedCreate) {
            event.sync = pendingSync(event.sync)
            enqueueAuroraWrite(store, { kind: "event.update", entityId: event.id, payload: {} })
          } else {
            event.sync = { ...(event.sync ?? localSync()), status: "local", updatedAt: new Date().toISOString() }
          }
        })
        flush()
      },

      deleteEvent(eventId) {
        commit((store) => {
          const event = store.events.find((candidate) => candidate.id === eventId)
          const remote = event ? entryRemoteId(event) : null
          store.events = store.events.filter((candidate) => candidate.id !== eventId)
          store.outbox = store.outbox.filter(
            (write) =>
              write.entityId !== eventId ||
              !["event.create", "event.update", "event.delete"].includes(write.kind),
          )
          if (event && remote) {
            enqueueAuroraWrite(store, {
              kind: "event.delete",
              entityId: event.id,
              payload: { remoteId: remote, snapshot: event },
            })
          }
        })
        flush()
      },

      createSnapshot(channelId, title) {
        if (!companySlug) return null
        const channel = read().channels.find((candidate) => candidate.id === channelId)
        let created: AuroraGraphSnapshot | null = null
        commit((store) => {
          const snapshot: AuroraGraphSnapshot = {
            id: newId("snap"),
            channelId,
            title: title.trim() || `Reunião — #${channel?.name || "canal"}`,
            context: "Recorte criado agora. Compare os valores congelados com os atuais antes de decidir.",
            capturedAt: new Date().toISOString(),
            metrics: [
              { label: "Indicador principal", before: "—", now: "—", tone: "neutral" },
              { label: "Prazo", before: "—", now: "—", tone: "neutral" },
            ],
            decision: null,
            ownerId: null,
            dueDate: null,
            decidedAt: null,
            sync: pendingSync(),
          }
          created = snapshot
          store.snapshots.unshift(snapshot)
          enqueueAuroraWrite(store, { kind: "snapshot.create", entityId: snapshot.id, payload: {} })
        })
        flush()
        return created
      },

      registerDecision(snapshotId, input) {
        const clean = input.decision.trim()
        if (!clean) return
        commit((store) => {
          const snapshot = store.snapshots.find((candidate) => candidate.id === snapshotId)
          if (!snapshot) return
          snapshot.decision = clean
          snapshot.ownerId = input.ownerId
          snapshot.dueDate = input.dueDate
          snapshot.decidedAt = new Date().toISOString()
          const remote = entryRemoteId(snapshot)
          const queuedCreate = store.outbox.some(
            (write) => write.kind === "snapshot.create" && write.entityId === snapshot.id,
          )
          if (!remote && queuedCreate) {
            // The decision travels inside the pending create payload.
            snapshot.sync = pendingSync(snapshot.sync)
            return
          }
          // The current Aurora API has no snapshot update route, so a decision on
          // an existing snapshot cannot be confirmed elsewhere. It is persisted
          // locally and marked as local instead of pretending it synced.
          snapshot.sync = {
            ...(snapshot.sync ?? localSync()),
            status: "local",
            updatedAt: new Date().toISOString(),
            error: "Decisão salva neste dispositivo: a API Aurora atual não atualiza recortes.",
          }
        })
        flush()
      },
    }
  }, [commit, companySlug, flushOutbox, read, runtime, viewer])

  const queries = [peopleQuery, channelsQuery, messagesQuery, documentsQuery, tasksQuery, eventsQuery, snapshotsQuery]
  const resolvedSync = identity && syncQuery.data?.checked ? syncQuery.data : null
  const syncStatus: AuroraWorkspaceSyncStatus = identity
    ? resolvedSync?.status ?? "checking"
    : "local"

  // Profile photos are presentation data. Keep them out of the persisted workspace.
  const photo = currentUser?.avatar?.trim()
  const displayViewer = useMemo(() => photo ? { ...viewer, avatarUrl: photo } : viewer, [photo, viewer])
  const displayPeople = useMemo(() => (peopleQuery.data ?? []).map(person =>
    person.id === viewer.id && photo ? { ...person, avatarUrl: photo } : person
  ), [peopleQuery.data, viewer.id, photo])

  return {
    companySlug,
    viewer: displayViewer,
    isLive: Boolean(identity) && syncStatus === "synced",
    isLoading: queries.some((query) => query.isPending),
    realtimeStatus: realtime.status,
    syncStatus,
    pendingWrites: resolvedSync?.pending ?? 0,
    rejectedItems: resolvedSync?.rejected ?? 0,
    lastSyncedAt: resolvedSync?.lastSyncedAt ?? null,
    people: displayPeople,
    channels: syncQuery.data?.channelsDenied ? [] : channelsQuery.data ?? [],
    messages: syncQuery.data?.channelsDenied ? [] : messagesQuery.data ?? [],
    documents: documentsQuery.data ?? [],
    tasks: tasksQuery.data ?? [],
    events: eventsQuery.data ?? [],
    snapshots: snapshotsQuery.data ?? [],
    actions,
  }
}

export function useAuroraPeopleMap(people: AuroraPerson[]) {
  return useMemo(() => {
    const map = new Map<string, AuroraPerson>()
    for (const person of people) map.set(person.id, person)
    return map
  }, [people])
}
