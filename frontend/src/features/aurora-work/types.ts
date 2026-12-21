export type AuroraChannelKind = "channel" | "dm"

export type AuroraTaskStatus = "todo" | "doing" | "waiting" | "done"

export type AuroraTaskPriority = "low" | "medium" | "high" | "urgent"

export type AuroraTaskOriginKind =
  | "channel"
  | "alert"
  | "import"
  | "finance"
  | "calendar"
  | "manual"

export type AuroraDocumentKind = "checklist" | "receipt_notebook" | "meeting_notes" | "free"

/**
 * Per-item confirmation. `local` means the item only exists on this device and
 * no server record is expected (demo-free local work, legacy import, DMs).
 * `pending` means a write is queued or in flight. `confirmed` carries the id
 * issued by the server. `rejected` means the server answered with a refusal.
 */
export type AuroraEntrySyncStatus = "local" | "pending" | "confirmed" | "rejected"

export interface AuroraEntrySync {
  status: AuroraEntrySyncStatus
  /** Server-issued identifier, never invented locally. */
  remoteId?: string | null
  error?: string | null
  updatedAt?: string | null
  pendingSince?: string | null
  /** Set when a local pending change met a newer server version. */
  conflictAt?: string | null
}

export type AuroraWorkspaceSyncStatus =
  | "idle"
  | "checking"
  | "local"
  | "offline"
  | "partial"
  | "pending"
  | "rejected"
  | "synced"

export type AuroraCalendarEventKind = "team" | "shipment" | "campaign" | "decision"

export interface AuroraPerson {
  avatarUrl?: string
  id: string
  name: string
  shortName: string
  role: string
  initials: string
  color: string
  online: boolean
}

export interface AuroraChannel {
  id: string
  slug: string
  name: string
  sector: string
  description: string
  kind: AuroraChannelKind
  memberIds: string[]
  unreadCount: number
  pendingReadId?: number
  lastActivityAt: string
  sync?: AuroraEntrySync
}

export interface AuroraReaction {
  emoji: string
  userIds: string[]
}

export interface AuroraReply {
  id: string
  messageId: string
  authorId: string
  authorName?: string | null
  body: string
  createdAt: string
  mentions: string[]
  readBy: string[]
  sync?: AuroraEntrySync
}

export interface AuroraMessage {
  id: string
  channelId: string
  authorId: string
  authorName?: string | null
  body: string
  createdAt: string
  editedAt?: string | null
  reactions: AuroraReaction[]
  replies: AuroraReply[]
  pinned: boolean
  mentions: string[]
  readBy: string[]
  taskId?: string | null
  kind?: "message" | "system"
  sync?: AuroraEntrySync
}

export interface AuroraChecklistItem {
  id: string
  text: string
  done: boolean
  doneBy?: string | null
}

export interface AuroraDocument {
  id: string
  channelId: string
  title: string
  kind: AuroraDocumentKind
  body: string
  checklist: AuroraChecklistItem[]
  updatedAt: string
  updatedBy: string
  version: number
  sync?: AuroraEntrySync
}

export interface AuroraTaskOrigin {
  kind: AuroraTaskOriginKind
  label: string
  channelId?: string | null
  messageId?: string | null
  href?: string | null
}

export interface AuroraTask {
  id: string
  title: string
  description: string
  status: AuroraTaskStatus
  priority: AuroraTaskPriority
  assigneeId: string | null
  assigneeName?: string | null
  dueDate: string | null
  /** Local-time clock (`HH:mm`) chosen in the task composer. */
  dueTime?: string | null
  areaLabel?: string | null
  steps?: string[]
  checked?: number[]
  origin: AuroraTaskOrigin
  channelId?: string | null
  messageId?: string | null
  createdAt: string
  updatedAt: string
  completedAt?: string | null
  sync?: AuroraEntrySync
}

export interface AuroraCalendarEvent {
  id: string
  title: string
  description: string
  kind: AuroraCalendarEventKind
  startAt: string
  endAt: string
  allDay: boolean
  location: string
  ownerId: string | null
  /** Local participant ids chosen in the appointment composer; the API stores no invitee list. */
  participantIds?: string[]
  createdAt: string
  updatedAt: string
  sync?: AuroraEntrySync
}

export interface AuroraGraphMetric {
  label: string
  before: string
  now: string
  unit?: string
  tone?: "positive" | "negative" | "neutral"
}

export interface AuroraGraphSnapshot {
  id: string
  channelId: string
  title: string
  context: string
  capturedAt: string
  metrics: AuroraGraphMetric[]
  decision: string | null
  ownerId: string | null
  ownerName?: string | null
  dueDate: string | null
  decidedAt: string | null
  sync?: AuroraEntrySync
}

export type AuroraWriteKind =
  | "channel.create"
  | "message.create"
  | "message.pin"
  | "message.reaction"
  | "doc.upsert"
  | "task.create"
  | "task.update"
  | "task.delete"
  | "event.create"
  | "event.update"
  | "event.delete"
  | "snapshot.create"

/** A write that has not been confirmed by the server yet. */
export interface AuroraPendingWrite {
  id: string
  kind: AuroraWriteKind
  entityId: string
  /** Local parent id when the entity is a reply. */
  parentId?: string | null
  createdAt: string
  attempts: number
  lastAttemptAt?: string | null
  lastError?: string | null
  payload: Record<string, unknown>
}

export interface AuroraSyncIssue {
  id: string
  kind: AuroraWriteKind | "sync"
  entityId: string
  message: string
  at: string
}

/** What the v1 migration kept, and how many examples it refused to import. */
export interface AuroraLegacyImport {
  sourceKey: string
  importedAt: string
  quarantinedSamples: number
}

export interface AuroraStore {
  channelsDenied?: boolean
  version: 2
  companySlug: string
  viewerId: string
  updatedAt: string
  lastSyncedAt: string | null
  lastFailureAt: string | null
  lastFailureReason: string | null
  lastSyncPartial: boolean
  people: AuroraPerson[]
  channels: AuroraChannel[]
  messages: AuroraMessage[]
  documents: AuroraDocument[]
  tasks: AuroraTask[]
  events: AuroraCalendarEvent[]
  snapshots: AuroraGraphSnapshot[]
  outbox: AuroraPendingWrite[]
  syncIssues: AuroraSyncIssue[]
  legacy: AuroraLegacyImport | null
}

export interface AuroraTaskInput {
  title: string
  status?: AuroraTaskStatus
  priority?: AuroraTaskPriority
  assigneeId?: string | null
  dueDate?: string | null
  dueTime?: string | null
  areaLabel?: string | null
  steps?: string[]
  checked?: number[]
  description?: string
  origin?: AuroraTaskOrigin
  channelId?: string | null
  messageId?: string | null
}

export interface AuroraEventInput {
  title: string
  kind: AuroraCalendarEventKind
  startAt: string
  endAt: string
  allDay?: boolean
  location?: string
  description?: string
  ownerId?: string | null
  participantIds?: string[]
}

export interface AuroraDocumentInput {
  channelId: string
  title: string
  kind: AuroraDocumentKind
}

export interface AuroraSnapshotDecisionInput {
  decision: string
  ownerId: string | null
  dueDate: string | null
}
