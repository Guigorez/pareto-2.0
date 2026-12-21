import { buildAuroraDemoLibrary } from "./aurora-demo-library"
import type {
  AuroraCalendarEvent,
  AuroraChannel,
  AuroraChecklistItem,
  AuroraDocument,
  AuroraEntrySync,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPendingWrite,
  AuroraPerson,
  AuroraReply,
  AuroraStore,
  AuroraSyncIssue,
  AuroraTask,
  AuroraWorkspaceSyncStatus,
  AuroraWriteKind,
} from "./types"

/* -------------------------------------------------------------------------- */
/*  Versioning and storage keys                                               */
/* -------------------------------------------------------------------------- */

export const AURORA_STORE_VERSION = 2 as const
const STORAGE_PREFIX = "pareto.aurora.work.v2"
/** The v1 prefix is read once for migration and never written again. */
const LEGACY_PREFIX = "pareto.aurora.work.v1"

export interface AuroraStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * A store is scoped by company *and* person. There is no `global` bucket: an
 * unknown company or viewer yields no key, so nothing can leak between them.
 */
export function auroraStorageKey(
  companySlug: string | null | undefined,
  viewerId: string | null | undefined,
): string | null {
  const company = (companySlug ?? "").trim()
  const viewer = (viewerId ?? "").trim()
  if (!company || !viewer) return null
  return `${STORAGE_PREFIX}:${company}:${viewer}`
}

export function auroraLegacyStorageKey(companySlug: string | null | undefined): string | null {
  const company = (companySlug ?? "").trim()
  if (!company) return null
  return `${LEGACY_PREFIX}:${company}`
}

/* -------------------------------------------------------------------------- */
/*  Coercion                                                                  */
/* -------------------------------------------------------------------------- */

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  const record = asRecord(value)
  if (!record) return []
  for (const key of ["items", "data", "results", "records", "rows"]) {
    const candidate = record[key]
    if (Array.isArray(candidate)) return candidate
  }
  return []
}

export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value
  if (typeof value === "number") return String(value)
  return fallback
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value === "string") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

export function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value
  if (value === "true" || value === 1) return true
  if (value === "false" || value === 0) return false
  return fallback
}

export function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => {
      const record = asRecord(item)
      return record ? asString(record.id ?? record.user_id ?? record.name) : asString(item)
    })
    .filter(Boolean)
}

export function pick(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key]
  }
  return undefined
}

export function readJson(raw: string | null): unknown {
  if (!raw) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

function nowIso() {
  return new Date().toISOString()
}

/* -------------------------------------------------------------------------- */
/*  Sync metadata                                                             */
/* -------------------------------------------------------------------------- */

const SYNC_STATUSES: AuroraEntrySync["status"][] = ["local", "pending", "confirmed", "rejected"]

export function localSync(): AuroraEntrySync {
  return { status: "local", updatedAt: nowIso() }
}

export function pendingSync(previous?: AuroraEntrySync): AuroraEntrySync {
  const unchanged = previous?.status === "pending" && previous.error == null
  return {
    ...previous,
    status: "pending",
    error: null,
    pendingSince: previous?.pendingSince ?? nowIso(),
    updatedAt: unchanged && previous.updatedAt ? previous.updatedAt : nowIso(),
  }
}

export function confirmedSync(remoteId: string, previous?: AuroraEntrySync): AuroraEntrySync {
  const unchanged =
    previous?.status === "confirmed" &&
    previous.remoteId === remoteId &&
    previous.error == null &&
    previous.pendingSince == null
  return {
    ...previous,
    status: "confirmed",
    remoteId,
    error: null,
    pendingSince: null,
    updatedAt: unchanged && previous.updatedAt ? previous.updatedAt : nowIso(),
  }
}

export function rejectedSync(error: string, previous?: AuroraEntrySync): AuroraEntrySync {
  return {
    ...previous,
    status: "rejected",
    error,
    updatedAt: nowIso(),
  }
}

export function isAuroraEntryPending(entry: { sync?: AuroraEntrySync }): boolean {
  return entry.sync?.status === "pending"
}

export function isAuroraEntryLocalOnly(entry: { sync?: AuroraEntrySync }): boolean {
  return entry.sync?.status !== "confirmed"
}

/**
 * Server id of an entity. Only a real `remoteId` counts; a numeric local id is
 * accepted as a fallback because remote-only rows keep the server id.
 */
export function entryRemoteId(entry: { id: string; sync?: AuroraEntrySync }): string | null {
  const remote = entry.sync?.remoteId?.trim()
  if (remote) return remote
  return /^\d+$/.test(entry.id) ? entry.id : null
}

function normaliseStoredSync(value: unknown): AuroraEntrySync | undefined {
  const record = asRecord(value)
  if (!record) return undefined
  const status = asString(record.status) as AuroraEntrySync["status"]
  if (!SYNC_STATUSES.includes(status)) return undefined
  return {
    status,
    remoteId: asString(record.remoteId) || null,
    error: asString(record.error) || null,
    updatedAt: asString(record.updatedAt) || null,
    pendingSince: asString(record.pendingSince) || null,
    conflictAt: asString(record.conflictAt) || null,
  }
}

export function normaliseEntry<T extends { sync?: AuroraEntrySync }>(value: unknown): T | null {
  const record = asRecord(value)
  if (!record) return null
  const id = asString(record.id)
  if (!id) return null
  return { ...(record as unknown as T), sync: normaliseStoredSync(record.sync) }
}

function normaliseEntryArray<T extends { sync?: AuroraEntrySync }>(value: unknown): T[] {
  if (!Array.isArray(value)) return []
  const items: T[] = []
  for (const entry of value) {
    const normalised = normaliseEntry<T>(entry)
    if (normalised) items.push(normalised)
  }
  return items
}

function normalisePersonArray(value: unknown): AuroraPerson[] {
  if (!Array.isArray(value)) return []
  const people: AuroraPerson[] = []
  for (const entry of value) {
    const record = asRecord(entry)
    const id = asString(record?.id)
    if (!record || !id) continue
    people.push(record as unknown as AuroraPerson)
  }
  return people
}

function normaliseOutbox(value: unknown): AuroraPendingWrite[] {
  if (!Array.isArray(value)) return []
  const writes: AuroraPendingWrite[] = []
  for (const entry of value) {
    const record = asRecord(entry)
    const id = asString(record?.id)
    const kind = asString(record?.kind) as AuroraWriteKind
    const entityId = asString(record?.entityId)
    if (!record || !id || !kind || !entityId) continue
    writes.push({
      id,
      kind,
      entityId,
      parentId: asString(record.parentId) || null,
      createdAt: asString(record.createdAt) || nowIso(),
      attempts: asNumber(record.attempts),
      lastAttemptAt: asString(record.lastAttemptAt) || null,
      lastError: asString(record.lastError) || null,
      payload: asRecord(record.payload) ?? {},
    })
  }
  return writes
}

function normaliseIssues(value: unknown): AuroraSyncIssue[] {
  if (!Array.isArray(value)) return []
  const issues: AuroraSyncIssue[] = []
  for (const entry of value) {
    const record = asRecord(entry)
    if (!record) continue
    const id = asString(record.id)
    if (!id) continue
    issues.push({
      id,
      kind: asString(record.kind) as AuroraSyncIssue["kind"],
      entityId: asString(record.entityId),
      message: asString(record.message),
      at: asString(record.at) || nowIso(),
    })
  }
  return issues
}

function normaliseLegacyMeta(value: unknown): AuroraStore["legacy"] {
  const record = asRecord(value)
  if (!record) return null
  return {
    sourceKey: asString(record.sourceKey),
    importedAt: asString(record.importedAt) || nowIso(),
    quarantinedSamples: asNumber(record.quarantinedSamples),
  }
}

/* -------------------------------------------------------------------------- */
/*  Store lifecycle                                                           */
/* -------------------------------------------------------------------------- */

export function createEmptyAuroraStore(companySlug: string, viewer: AuroraPerson): AuroraStore {
  return {
    version: AURORA_STORE_VERSION,
    companySlug,
    viewerId: viewer.id,
    updatedAt: nowIso(),
    lastSyncedAt: null,
    lastFailureAt: null,
    lastFailureReason: null,
    lastSyncPartial: false,
    people: [viewer],
    channels: [],
    messages: [],
    documents: [],
    tasks: [],
    events: [],
    snapshots: [],
    outbox: [],
    syncIssues: [],
    legacy: null,
  }
}

function samePerson(a: AuroraPerson, b: AuroraPerson) {
  return a.id === b.id && a.name === b.name && a.shortName === b.shortName && a.initials === b.initials
}

export function ensureViewer(store: AuroraStore, viewer: AuroraPerson): AuroraStore {
  const people = [...store.people]
  const index = people.findIndex((person) => person.id === viewer.id)
  if (index === -1) {
    people.push(viewer)
  } else if (!samePerson(people[index], viewer)) {
    const previous = people[index]
    people[index] = { ...previous, ...viewer, role: previous.role === "Você" ? viewer.role : previous.role }
  }
  return { ...store, people }
}

export function normaliseStoredStore(
  candidate: unknown,
  companySlug: string,
  viewer: AuroraPerson,
): AuroraStore | null {
  const record = asRecord(candidate)
  if (!record) return null
  if (record.version !== AURORA_STORE_VERSION) return null
  return ensureViewer(
    {
      version: AURORA_STORE_VERSION,
      companySlug,
      viewerId: viewer.id,
      updatedAt: asString(record.updatedAt) || nowIso(),
      lastSyncedAt: asString(record.lastSyncedAt) || null,
      lastFailureAt: asString(record.lastFailureAt) || null,
      channelsDenied: record.channelsDenied === true,
      lastFailureReason: asString(record.lastFailureReason) || null,
      lastSyncPartial: asBoolean(record.lastSyncPartial, false),
      people: normalisePersonArray(record.people),
      channels: normaliseEntryArray<AuroraChannel>(record.channels),
      messages: normaliseEntryArray<AuroraMessage>(record.messages).map((message) => ({
        ...message,
        replies: normaliseEntryArray<AuroraReply>(message.replies),
      })),
      documents: normaliseEntryArray<AuroraDocument>(record.documents),
      tasks: normaliseEntryArray<AuroraTask>(record.tasks),
      events: normaliseEntryArray<AuroraCalendarEvent>(record.events),
      snapshots: normaliseEntryArray<AuroraGraphSnapshot>(record.snapshots),
      outbox: normaliseOutbox(record.outbox),
      syncIssues: normaliseIssues(record.syncIssues),
      legacy: normaliseLegacyMeta(record.legacy),
    },
    viewer,
  )
}

/* -------------------------------------------------------------------------- */
/*  Sample isolation and v1 migration                                         */
/* -------------------------------------------------------------------------- */

let sampleIdsCache: Set<string> | null = null

/**
 * Ids that belong to the isolated demo library. They are used only to refuse
 * importing a v1 store's example rows as if they were company data.
 */
export function auroraSampleIds(): Set<string> {
  if (sampleIdsCache) return sampleIdsCache
  const viewer: AuroraPerson = {
    id: "__aurora_sample_viewer__",
    name: "Amostra",
    shortName: "Amostra",
    role: "Você",
    initials: "AM",
    color: "#7753d9",
    online: false,
  }
  const demo = buildAuroraDemoLibrary(viewer)
  const ids = new Set<string>()
  for (const person of demo.people) ids.add(person.id)
  for (const channel of demo.channels) ids.add(channel.id)
  for (const message of demo.messages) {
    ids.add(message.id)
    for (const reply of message.replies) ids.add(reply.id)
  }
  for (const document of demo.documents) {
    ids.add(document.id)
    for (const item of document.checklist) ids.add(item.id)
  }
  for (const task of demo.tasks) ids.add(task.id)
  for (const event of demo.events) ids.add(event.id)
  for (const snapshot of demo.snapshots) ids.add(snapshot.id)
  sampleIdsCache = ids
  return ids
}

function localEntry<T extends { sync?: AuroraEntrySync }>(entry: T): T {
  return { ...entry, sync: localSync() }
}

/**
 * Imports user content from a v1 store into the v2 shape. Example rows (the
 * former seed) are counted and refused; the v1 key itself is never modified, so
 * the original bytes stay available and nothing is silently merged with the
 * server. Imported user rows are marked `local`, never `confirmed`.
 */
export function migrateLegacyStore(
  candidate: unknown,
  companySlug: string,
  viewer: AuroraPerson,
  sourceKey: string,
): { store: AuroraStore; quarantined: number } | null {
  const record = asRecord(candidate)
  if (!record || record.version !== 1) return null
  const legacyPeople = normalisePersonArray(record.people)
  // v1 buckets were company-scoped, not person-scoped. Only migrate when the
  // stored viewer is this person, so another account on the same machine never
  // inherits local data. Otherwise the v1 bytes stay untouched.
  if (!legacyPeople.some((person) => person.id === viewer.id)) return null
  const samples = auroraSampleIds()
  let quarantined = 0

  const keep = <T extends { id: string; sync?: AuroraEntrySync }>(value: unknown): T[] => {
    if (!Array.isArray(value)) return []
    const kept: T[] = []
    for (const entry of value) {
      const normalised = normaliseEntry<T>(entry)
      if (!normalised) continue
      if (samples.has(normalised.id)) {
        quarantined += 1
        continue
      }
      kept.push(localEntry(normalised))
    }
    return kept
  }

  const messagesRaw: AuroraMessage[] = []
  if (Array.isArray(record.messages)) {
    for (const entry of record.messages) {
      const normalised = normaliseEntry<AuroraMessage>(entry)
      if (!normalised) continue
      if (samples.has(normalised.id)) {
        quarantined += 1
        continue
      }
      const replies: AuroraReply[] = []
      for (const reply of normalised.replies ?? []) {
        const normalisedReply = normaliseEntry<AuroraReply>(reply)
        if (!normalisedReply) continue
        if (samples.has(normalisedReply.id)) {
          quarantined += 1
          continue
        }
        replies.push(localEntry(normalisedReply))
      }
      messagesRaw.push({ ...localEntry(normalised), replies })
    }
  }

  const store: AuroraStore = ensureViewer(
    {
      version: AURORA_STORE_VERSION,
      companySlug,
      viewerId: viewer.id,
      updatedAt: asString(record.updatedAt) || nowIso(),
      lastSyncedAt: null,
      lastFailureAt: null,
      lastFailureReason: null,
      lastSyncPartial: false,
      people: legacyPeople.filter((person) => !samples.has(person.id)),
      channels: keep<AuroraChannel>(record.channels),
      messages: messagesRaw,
      documents: keep<AuroraDocument>(record.documents),
      tasks: keep<AuroraTask>(record.tasks),
      events: keep<AuroraCalendarEvent>(record.events),
      snapshots: keep<AuroraGraphSnapshot>(record.snapshots),
      outbox: [],
      syncIssues: [],
      legacy: {
        sourceKey,
        importedAt: nowIso(),
        quarantinedSamples: quarantined,
      },
    },
    viewer,
  )

  return { store, quarantined }
}

function safeGet(storage: AuroraStorage, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

interface StoredStoreCacheEntry {
  raw: string
  store: AuroraStore
}

/**
 * Every workspace hook (page, header, sidebar) reads the same company bucket.
 * Cache the parsed store by raw payload so N queries on the same raw string do
 * not run N full JSON.parse + normalise passes. Writers replace the cached
 * entry, so callers that mutate must clone before persisting.
 */
const storedStoreCache = new WeakMap<AuroraStorage, Map<string, StoredStoreCacheEntry>>()

function storeCacheFor(storage: AuroraStorage): Map<string, StoredStoreCacheEntry> {
  let cache = storedStoreCache.get(storage)
  if (!cache) {
    cache = new Map()
    storedStoreCache.set(storage, cache)
  }
  return cache
}

export function readStoredAuroraStore(
  storage: AuroraStorage | null,
  companySlug: string,
  viewer: AuroraPerson,
): AuroraStore {
  const empty = createEmptyAuroraStore(companySlug, viewer)
  const key = auroraStorageKey(companySlug, viewer.id)
  if (!storage || !key) return empty

  const cache = storeCacheFor(storage)
  const raw = safeGet(storage, key)
  if (raw !== null) {
    const cached = cache.get(key)
    if (cached && cached.raw === raw) return cached.store
    const stored = normaliseStoredStore(readJson(raw), companySlug, viewer)
    // An unreadable or future version is preserved untouched; never overwrite it
    // with a migration or an empty payload.
    if (stored) {
      cache.set(key, { raw, store: stored })
      return stored
    }
    return empty
  }
  cache.delete(key)

  const legacyKey = auroraLegacyStorageKey(companySlug)
  const legacyRaw = legacyKey ? safeGet(storage, legacyKey) : null
  if (legacyKey && legacyRaw !== null) {
    const migrated = migrateLegacyStore(readJson(legacyRaw), companySlug, viewer, legacyKey)
    if (migrated) {
      writeStoredAuroraStore(storage, companySlug, viewer.id, migrated.store)
      return migrated.store
    }
  }

  return empty
}

export function writeStoredAuroraStore(
  storage: AuroraStorage | null,
  companySlug: string,
  viewerId: string,
  store: AuroraStore,
): void {
  const key = auroraStorageKey(companySlug, viewerId)
  if (!storage || !key) return
  try {
    const raw = JSON.stringify(store)
    storage.setItem(key, raw)
    storeCacheFor(storage).set(key, { raw, store })
  } catch {
    /* Storage full or unavailable: in-memory usage still works for this query. */
  }
}

/* -------------------------------------------------------------------------- */
/*  Merging remote truth with local intent                                    */
/* -------------------------------------------------------------------------- */

function unionIds(left: string[], right: string[]): string[] {
  const result = [...left]
  for (const id of right) if (!result.includes(id)) result.push(id)
  return result
}

function sameRemoteEntry(
  local: { id: string; sync?: AuroraEntrySync },
  remote: { id: string; sync?: AuroraEntrySync },
): boolean {
  const localRemote = local.sync?.remoteId
  const remoteRemote = remote.sync?.remoteId
  if (localRemote && remoteRemote) return localRemote === remoteRemote
  return local.id === remote.id
}

export interface AuroraEntityMerge<T> {
  same: (local: T, remote: T) => boolean
  reconcile: (local: T, remote: T) => T
  /** Overrides which local rows survive when the server no longer lists them. */
  retainLocal?: (local: T) => boolean
  /**
   * Recognises a pending local create whose server row arrived without a
   * confirmed id (for example a retried POST whose response was lost).
   */
  adopt?: (local: T, remote: T) => boolean
}

function mergeRemoteEntities<T extends { id: string; sync?: AuroraEntrySync }>(
  local: T[],
  remote: T[],
  merge: AuroraEntityMerge<T>,
): T[] {
  const retain = merge.retainLocal ?? isAuroraEntryLocalOnly
  const result: T[] = []
  const used = new Set<T>()

  const adoptCounts = new Map<T, number>()
  if (merge.adopt) {
    const unmatchedRemote = remote.filter(
      (incoming) => !local.some((candidate) => merge.same(candidate, incoming)),
    )
    for (const incoming of unmatchedRemote) {
      for (const candidate of local) {
        if (
          isAuroraEntryPending(candidate) &&
          !entryRemoteId(candidate) &&
          merge.adopt(candidate, incoming)
        ) {
          adoptCounts.set(candidate, (adoptCounts.get(candidate) ?? 0) + 1)
        }
      }
    }
  }

  for (const incoming of remote) {
    let match = local.find((candidate) => !used.has(candidate) && merge.same(candidate, incoming))
    if (!match && merge.adopt) {
      const candidates = local.filter(
        (candidate) =>
          !used.has(candidate) &&
          isAuroraEntryPending(candidate) &&
          !entryRemoteId(candidate) &&
          adoptCounts.get(candidate) === 1 &&
          merge.adopt?.(candidate, incoming),
      )
      if (candidates.length === 1) match = candidates[0]
    }
    if (match) {
      used.add(match)
      const adopted = match.sync?.status === "pending" && !entryRemoteId(match)
        ? { ...match, sync: { ...match.sync, status: "confirmed" as const } }
        : match
      result.push(merge.reconcile(adopted, incoming))
    } else {
      result.push(incoming)
    }
  }
  for (const item of local) {
    if (!used.has(item) && retain(item)) result.push(item)
  }
  return result
}

export interface ChannelMergeResult {
  channels: AuroraChannel[]
  remoteIdToLocalId: Map<string, string>
}

export function mergeRemoteChannels(
  local: AuroraChannel[],
  remote: AuroraChannel[],
): ChannelMergeResult {
  const remoteIds = new Set(remote.map((channel) => channel.sync?.remoteId ?? channel.id))
  const kept = local.filter(
    (channel) =>
      channel.sync?.status !== "confirmed" ||
      !channel.sync.remoteId ||
      remoteIds.has(channel.sync.remoteId),
  )
  const result = [...kept]
  const remoteIdToLocalId = new Map<string, string>()
  const claimed = new Set<number>()

  for (const incoming of remote) {
    const remoteId = incoming.sync?.remoteId ?? incoming.id
    let index = result.findIndex(
      (candidate, candidateIndex) =>
        !claimed.has(candidateIndex) &&
        ((candidate.sync?.remoteId && candidate.sync.remoteId === remoteId) ||
          (candidate.kind === "channel" && candidate.slug === incoming.slug)),
    )
    if (index !== -1 && result[index].kind !== "channel") index = -1
    if (index === -1) {
      const created: AuroraChannel = {
        ...incoming,
        id: incoming.id,
        sync: confirmedSync(remoteId, incoming.sync),
      }
      result.push(created)
      claimed.add(result.length - 1)
      remoteIdToLocalId.set(remoteId, created.id)
      continue
    }
    const existing = result[index]
    result[index] = {
      ...existing,
      unreadCount: incoming.unreadCount,
      slug: incoming.slug,
      name: incoming.name,
      sector: incoming.sector,
      description: incoming.description,
      lastActivityAt: incoming.lastActivityAt || existing.lastActivityAt,
      sync: confirmedSync(remoteId, existing.sync),
    }
    claimed.add(index)
    remoteIdToLocalId.set(remoteId, existing.id)
  }

  return { channels: result, remoteIdToLocalId }
}

function reconcileMessage(local: AuroraMessage, remote: AuroraMessage): AuroraMessage {
  const pending = isAuroraEntryPending(local)
  const remoteId = remote.sync?.remoteId ?? remote.id
  const base: AuroraMessage = {
    ...remote,
    id: local.id,
    channelId: local.channelId,
    authorName: remote.authorName ?? local.authorName,
    readBy: unionIds(local.readBy, remote.readBy),
    mentions: unionIds(local.mentions, remote.mentions),
    replies: mergeReplies(local.replies, remote.replies),
    taskId: local.taskId ?? remote.taskId,
    sync: confirmedSync(remoteId, local.sync),
  }
  if (!pending) return base
  const diverged =
    local.body !== remote.body ||
    local.pinned !== remote.pinned ||
    JSON.stringify(local.reactions) !== JSON.stringify(remote.reactions)
  return {
    ...base,
    body: local.body,
    authorId: local.authorId,
    createdAt: local.createdAt,
    pinned: local.pinned,
    reactions: local.reactions,
    sync: {
      ...pendingSync(local.sync),
      remoteId,
      conflictAt: diverged ? nowIso() : local.sync?.conflictAt ?? null,
    },
  }
}

function replyKey(reply: AuroraReply): string {
  return reply.sync?.remoteId || reply.id
}

function mergeReplies(local: AuroraReply[], remote: AuroraReply[]): AuroraReply[] {
  const result = remote.map((reply) => ({ ...reply }))
  for (const reply of local) {
    const index = result.findIndex(
      (candidate) => replyKey(candidate) === replyKey(reply) || candidate.id === reply.id,
    )
    if (index === -1) {
      result.push(reply)
      continue
    }
    const remoteReply = result[index]
    const remoteSync = remoteReply.sync
    const sync =
      remoteSync && reply.sync && remoteSync.status === reply.sync.status && remoteSync.remoteId === reply.sync.remoteId
        ? { ...remoteSync, updatedAt: reply.sync.updatedAt ?? remoteSync.updatedAt }
        : remoteSync ?? reply.sync
    result[index] = {
      ...remoteReply,
      id: reply.id,
      readBy: unionIds(reply.readBy, remoteReply.readBy),
      mentions: unionIds(reply.mentions, remoteReply.mentions),
      sync,
    }
  }
  return result
}

export function mergeChannelMessages(
  local: AuroraMessage[],
  remote: AuroraMessage[],
  channelId: string,
): AuroraMessage[] {
  const outside = local.filter((message) => message.channelId !== channelId)
  const inside = local.filter((message) => message.channelId === channelId)
  const merged = mergeRemoteEntities(inside, remote, {
    same: (left, right) => sameRemoteEntry(left, right),
    reconcile: (left, right) => reconcileMessage({ ...left, channelId }, right),
    // A confirmed message is still needed locally while it carries a reply that
    // has not reached the server yet.
    retainLocal: (message) =>
      isAuroraEntryLocalOnly(message) || message.replies.some(isAuroraEntryLocalOnly),
    adopt: (left, right) => left.authorId === right.authorId && left.body === right.body,
  })
  return [...outside, ...merged]
}

function reconcileDocument(local: AuroraDocument, remote: AuroraDocument): AuroraDocument {
  const remoteId = remote.sync?.remoteId ?? remote.id
  const pending = isAuroraEntryPending(local)
  const base: AuroraDocument = {
    ...remote,
    id: local.id,
    kind: local.kind,
    version: Math.max(local.version, remote.version),
    sync: confirmedSync(remoteId, local.sync),
  }
  if (!pending) return base
  const diverged =
    local.title !== remote.title ||
    local.body !== remote.body ||
    JSON.stringify(local.checklist) !== JSON.stringify(remote.checklist)
  return {
    ...local,
    sync: {
      ...pendingSync(local.sync),
      remoteId,
      conflictAt: diverged ? nowIso() : local.sync?.conflictAt ?? null,
    },
  }
}

export function mergeChannelDocuments(
  local: AuroraDocument[],
  remote: AuroraDocument[],
  channelId: string,
): AuroraDocument[] {
  const outside = local.filter((document) => document.channelId !== channelId)
  const inside = local.filter((document) => document.channelId === channelId)
  const merged = mergeRemoteEntities(inside, remote, {
    same: (left, right) => sameRemoteEntry(left, right),
    reconcile: (left, right) => reconcileDocument({ ...left, channelId }, right),
    adopt: (left, right) =>
      left.title === right.title &&
      serializeAuroraDocumentContent(left.body, left.checklist) ===
        serializeAuroraDocumentContent(right.body, right.checklist),
  })
  return [...outside, ...merged]
}

export function reconcileRemoteEntity<T extends { id: string; sync?: AuroraEntrySync }>(
  local: T,
  remote: T,
): T {
  const remoteId = remote.sync?.remoteId ?? remote.id
  if (!isAuroraEntryPending(local)) {
    return { ...remote, id: local.id, sync: confirmedSync(remoteId, local.sync) }
  }
  return {
    ...local,
    sync: {
      ...pendingSync(local.sync),
      remoteId: local.sync?.remoteId ?? remoteId,
      conflictAt: nowIso(),
    },
  }
}

export function reconcileCalendarEvent(
  local: AuroraCalendarEvent,
  remote: AuroraCalendarEvent,
): AuroraCalendarEvent {
  const merged = reconcileRemoteEntity(local, remote)
  const participantIds = local.participantIds ?? remote.participantIds
  return {
    ...merged,
    location: remote.location || local.location,
    ...(participantIds ? { participantIds: [...participantIds] } : {}),
  }
}

/**
 * The API cannot store a snapshot decision yet. A decision saved on this device
 * therefore survives a refresh but keeps the snapshot marked local instead of
 * being silently replaced by the server's empty decision.
 */
export function reconcileSnapshot(
  local: AuroraGraphSnapshot,
  remote: AuroraGraphSnapshot,
): AuroraGraphSnapshot {
  const merged = reconcileRemoteEntity(local, remote)
  if (local.sync?.status === "local" && local.decision && !remote.decision) {
    return {
      ...merged,
      decision: local.decision,
      ownerId: local.ownerId,
      dueDate: local.dueDate,
      decidedAt: local.decidedAt,
      sync: {
        ...merged.sync,
        status: "local",
        error: local.sync.error ?? null,
      },
    }
  }
  return merged
}

/**
 * Preserve device-only details until the server has a saved version.
 */
export function reconcileTask(local: AuroraTask, remote: AuroraTask): AuroraTask {
  const merged = reconcileRemoteEntity(local, remote)
  const next: AuroraTask = { ...merged }
  if (isAuroraEntryPending(local)) return merged
  // Manual tasks carry their area in the label. The remote adapter defaults to "Aurora".
  if (
    remote.areaLabel === undefined &&
    local.origin.kind === "manual" &&
    local.origin.label.trim() &&
    remote.origin.kind === "manual" &&
    ["", "Aurora", "Criada por você"].includes(remote.origin.label.trim())
  ) {
    next.origin = { ...merged.origin, label: local.origin.label }
  }
  // Older responses omit these fields. Explicit null and empty arrays clear them.
  if (remote.areaLabel === undefined) next.areaLabel = local.areaLabel
  if (remote.dueTime === undefined) next.dueTime = local.dueTime
  if (remote.steps === undefined) next.steps = local.steps
  if (remote.checked === undefined) {
    next.checked = local.checked?.filter((index) => next.steps?.[index] === local.steps?.[index])
  }
  return next
}

export function mergeRemoteTasks(local: AuroraTask[], remote: AuroraTask[]): AuroraTask[] {
  return mergeRemoteEntities(local, remote, {
    same: sameRemoteEntry,
    reconcile: reconcileTask,
    adopt: (left, right) => {
      const sameAssignee =
        left.assigneeId && right.assigneeId
          ? left.assigneeId === right.assigneeId
          : (left.assigneeName ?? null) === (right.assigneeName ?? null)
      return (
        left.title === right.title &&
        left.description === right.description &&
        sameAssignee &&
        left.status === right.status &&
        (left.dueDate ?? null) === (right.dueDate ?? null) &&
        (right.dueTime === undefined || (left.dueTime ?? null) === right.dueTime)
      )
    },
  })
}

export function mergeRemoteEvents(
  local: AuroraCalendarEvent[],
  remote: AuroraCalendarEvent[],
): AuroraCalendarEvent[] {
  return mergeRemoteEntities(local, remote, {
    same: sameRemoteEntry,
    reconcile: reconcileCalendarEvent,
    adopt: (left, right) =>
      left.title === right.title &&
      left.startAt === right.startAt &&
      left.endAt === right.endAt &&
      left.kind === right.kind,
  })
}

export function mergeRemoteSnapshots(
  local: AuroraGraphSnapshot[],
  remote: AuroraGraphSnapshot[],
): AuroraGraphSnapshot[] {
  return mergeRemoteEntities(local, remote, {
    same: sameRemoteEntry,
    reconcile: reconcileSnapshot,
    adopt: (left, right) =>
      left.title === right.title &&
      left.channelId === right.channelId &&
      JSON.stringify(left.metrics) === JSON.stringify(right.metrics),
  })
}

/* -------------------------------------------------------------------------- */
/*  Outbox                                                                    */
/* -------------------------------------------------------------------------- */

const COALESCING_WRITES: ReadonlySet<AuroraWriteKind> = new Set<AuroraWriteKind>([
  "doc.upsert",
  "message.pin",
  "task.update",
  "event.update",
])

export function isCoalescingAuroraWrite(kind: AuroraWriteKind): boolean {
  return COALESCING_WRITES.has(kind)
}

let writeCounter = 0

function newWriteId() {
  writeCounter += 1
  return `write-${Date.now().toString(36)}-${writeCounter}`
}

export function enqueueAuroraWrite(
  store: AuroraStore,
  write: Omit<AuroraPendingWrite, "id" | "createdAt" | "attempts">,
): AuroraPendingWrite {
  if (COALESCING_WRITES.has(write.kind)) {
    const existing = store.outbox.find(
      (candidate) => candidate.kind === write.kind && candidate.entityId === write.entityId,
    )
    if (existing) {
      existing.attempts = 0
      existing.lastError = null
      existing.lastAttemptAt = null
      return existing
    }
  }
  const queued: AuroraPendingWrite = {
    ...write,
    id: newWriteId(),
    createdAt: nowIso(),
    attempts: 0,
  }
  store.outbox.push(queued)
  return queued
}

export function removeAuroraWrite(store: AuroraStore, writeId: string): void {
  store.outbox = store.outbox.filter((write) => write.id !== writeId)
}

export function pushAuroraIssue(
  store: AuroraStore,
  issue: Omit<AuroraSyncIssue, "id" | "at">,
): void {
  store.syncIssues = [
    { ...issue, id: newWriteId(), at: nowIso() },
    ...store.syncIssues,
  ].slice(0, 20)
}

/**
 * Drops issues whose entity is already confirmed by the server, so a single
 * refusal does not pin the workspace to "attention" forever.
 */
export function pruneResolvedAuroraIssues(store: AuroraStore): void {
  const located = new Map<string, { sync?: AuroraEntrySync }>()
  for (const entry of [
    ...store.channels,
    ...store.documents,
    ...store.tasks,
    ...store.events,
    ...store.snapshots,
    ...store.messages,
    ...store.messages.flatMap((message) => message.replies),
  ]) {
    located.set(entry.id, entry)
  }
  store.syncIssues = store.syncIssues.filter((issue) => {
    const target = located.get(issue.entityId)
    if (!target) return false
    return (
      target.sync?.status === "rejected" ||
      (target.sync?.status === "local" && Boolean(target.sync.error))
    )
  })
}

function countRejectedEntries(store: AuroraStore): number {
  const ids = new Set(store.syncIssues.map((issue) => issue.entityId))
  const rejected = (entry: { sync?: AuroraEntrySync }) => entry.sync?.status === "rejected"
  for (const entry of store.channels) if (rejected(entry)) ids.add(entry.id)
  for (const entry of store.documents) if (rejected(entry)) ids.add(entry.id)
  for (const entry of store.tasks) if (rejected(entry)) ids.add(entry.id)
  for (const entry of store.events) if (rejected(entry)) ids.add(entry.id)
  for (const entry of store.snapshots) if (rejected(entry)) ids.add(entry.id)
  for (const message of store.messages) {
    if (rejected(message)) ids.add(message.id)
    for (const reply of message.replies) if (rejected(reply)) ids.add(reply.id)
  }
  return ids.size
}

export interface AuroraSyncSummary {
  status: AuroraWorkspaceSyncStatus
  pending: number
  rejected: number
}

/**
 * A badge may only read "synced" when the server confirmed this session's read
 * and nothing local is still pending or rejected.
 */
export function summarizeAuroraSync(
  store: AuroraStore,
  options: { reachable: boolean; partial?: boolean },
): AuroraSyncSummary {
  const pending = store.outbox.length
  const rejected = countRejectedEntries(store)
  if (!options.reachable) return { status: "offline", pending, rejected }
  // A refused item is not "offline": the server answered. It is surfaced as an
  // unconfirmed change, with the exact count available in `rejected`.
  if (rejected > 0) return { status: "pending", pending, rejected }
  if (pending > 0) return { status: "pending", pending, rejected }
  if (options.partial || store.lastSyncPartial) return { status: "partial", pending, rejected }
  return { status: "synced", pending, rejected }
}

export function countAuroraPendingWrites(store: AuroraStore): number {
  return store.outbox.length
}

export function countAuroraRejectedItems(store: AuroraStore): number {
  return countRejectedEntries(store)
}

/* -------------------------------------------------------------------------- */
/*  Document checklist <-> markdown                                           */
/* -------------------------------------------------------------------------- */

const CHECKLIST_LINE = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/

function textHash(value: string): string {
  let hash = 5381
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0
  }
  return Math.abs(hash).toString(36)
}

/**
 * The Rust doc table stores a single `content_md` column, not structured
 * checklist rows. Checklist items therefore travel as markdown task lines and
 * come back as items, instead of the frontend waiting for a field that is never
 * returned.
 */
export function parseAuroraDocumentContent(content: string): {
  body: string
  checklist: AuroraChecklistItem[]
} {
  const bodyLines: string[] = []
  const checklist: AuroraChecklistItem[] = []
  const lines = content.split(/\r?\n/)
  for (const line of lines) {
    const match = CHECKLIST_LINE.exec(line)
    if (!match) {
      bodyLines.push(line)
      continue
    }
    const text = match[2].trim()
    if (!text) continue
    checklist.push({
      id: `md-${checklist.length}-${textHash(text)}`,
      text,
      done: match[1].toLowerCase() === "x",
      doneBy: null,
    })
  }
  return { body: bodyLines.join("\n").replace(/\n+$/, ""), checklist }
}

export function serializeAuroraDocumentContent(
  body: string,
  checklist: AuroraChecklistItem[],
): string {
  const segments: string[] = []
  const cleanBody = body.trimEnd()
  if (cleanBody) segments.push(cleanBody)
  if (checklist.length) {
    segments.push(checklist.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`).join("\n"))
  }
  return segments.join("\n\n")
}

/* -------------------------------------------------------------------------- */
/*  Remote failure classification                                             */
/* -------------------------------------------------------------------------- */

export type AuroraRemoteFailureKind =
  | "offline"
  | "timeout"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rejected"
  | "server"
  | "unknown"

export interface AuroraRemoteFailure {
  kind: AuroraRemoteFailureKind
  status?: number
  message?: string
  /** True when the server answered, even with a refusal. */
  reachable: boolean
  /** True when retrying later can plausibly succeed. */
  retryable: boolean
  /** True when the request should be dropped from the outbox as refused. */
  rejected: boolean
}

function failureDetail(data: unknown): string | undefined {
  const record = asRecord(data)
  const detail = record ? asString(record.detail) : ""
  return detail || undefined
}

/**
 * Classifies an axios/network error without importing axios. Only a real HTTP
 * answer counts as reachable; an aborted promise or a mock that never touched
 * the network must stay offline.
 */
export function classifyAuroraFailure(error: unknown): AuroraRemoteFailure {
  const candidate = asRecord(error) as
    | { response?: { status?: number; data?: unknown }; code?: string; message?: string }
    | null
  const response = candidate?.response
  const status = typeof response?.status === "number" ? response.status : undefined
  const code = asString(candidate?.code)
  const message = asString(candidate?.message) || undefined
  const detail = failureDetail(response?.data)

  if (status === undefined) {
    if (["ECONNABORTED", "ETIMEDOUT", "ESOCKETTIMEDOUT"].includes(code)) {
      return { kind: "timeout", message: detail ?? message, reachable: false, retryable: true, rejected: false }
    }
    return {
      kind: "offline",
      message: detail ?? message ?? "Sem resposta da API Aurora.",
      reachable: false,
      retryable: true,
      rejected: false,
    }
  }
  if (status === 401) {
    return { kind: "unauthorized", status, message: detail ?? "Sessão não autorizada.", reachable: true, retryable: true, rejected: false }
  }
  if (status === 403) {
    return { kind: "forbidden", status, message: detail ?? "Sem permissão para esta ação.", reachable: true, retryable: true, rejected: false }
  }
  if (status === 404) {
    return { kind: "not_found", status, message: detail ?? "Recurso não encontrado no servidor.", reachable: true, retryable: false, rejected: true }
  }
  if (status === 408 || status === 425 || status === 429) {
    return { kind: "rejected", status, message: detail ?? "Servidor ocupado; tente novamente.", reachable: true, retryable: true, rejected: false }
  }
  if (status >= 500) {
    return { kind: "server", status, message: detail ?? "A API Aurora falhou.", reachable: true, retryable: true, rejected: false }
  }
  if (status >= 400) {
    return { kind: "rejected", status, message: detail ?? `Requisição recusada (${status}).`, reachable: true, retryable: false, rejected: true }
  }
  return { kind: "unknown", status, message: detail ?? message, reachable: true, retryable: false, rejected: true }
}

export function failureLabel(failure: AuroraRemoteFailure): string {
  return failure.message || failure.kind
}
