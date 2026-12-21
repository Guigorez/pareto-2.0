import {
  asArray,
  asBoolean,
  asNumber,
  asRecord,
  asString,
  asStringArray,
  parseAuroraDocumentContent,
  pick,
  serializeAuroraDocumentContent,
} from "./aurora-sync"
import type {
  AuroraCalendarEvent,
  AuroraChannel,
  AuroraDocument,
  AuroraDocumentKind,
  AuroraEventInput,
  AuroraGraphMetric,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPerson,
  AuroraReaction,
  AuroraTask,
  AuroraTaskOrigin,
  AuroraTaskPriority,
  AuroraTaskStatus,
} from "./types"

/* -------------------------------------------------------------------------- */
/*  Scalar mapping                                                            */
/* -------------------------------------------------------------------------- */

export function statusFrom(value: unknown): AuroraTaskStatus {
  const raw = asString(value).toLowerCase()
  if (raw.includes("progress") || raw === "doing" || raw === "in_progress") return "doing"
  if (raw.includes("wait") || raw.includes("block") || raw.includes("review")) return "waiting"
  if (raw.includes("done") || raw.includes("complete") || raw.includes("conclu")) return "done"
  return "todo"
}

export function priorityFrom(value: unknown): AuroraTaskPriority {
  const raw = asString(value).toLowerCase()
  if (raw.includes("urgent") || raw.includes("crítica") || raw === "critical") return "urgent"
  if (raw.includes("high") || raw.includes("alta")) return "high"
  if (raw.includes("low") || raw.includes("baixa")) return "low"
  return "medium"
}

function eventKindFrom(value: unknown): AuroraCalendarEvent["kind"] {
  const raw = asString(value).toLowerCase()
  if (raw.includes("ship") || raw.includes("import") || raw.includes("embar")) return "shipment"
  if (raw.includes("campaign") || raw.includes("marketing") || raw.includes("campanha")) return "campaign"
  if (raw.includes("decision") || raw.includes("decis")) return "decision"
  return "team"
}

function documentKindFrom(value: unknown): AuroraDocumentKind {
  const raw = asString(value).toLowerCase()
  if (raw.includes("check")) return "checklist"
  if (raw.includes("receipt") || raw.includes("receb")) return "receipt_notebook"
  if (raw.includes("meeting") || raw.includes("ata")) return "meeting_notes"
  return "free"
}

function originKindFrom(value: unknown): AuroraTaskOrigin["kind"] {
  const raw = asString(value).toLowerCase()
  if (raw.includes("alert")) return "alert"
  if (raw.includes("import")) return "import"
  if (raw.includes("financ")) return "finance"
  if (raw.includes("calendar")) return "calendar"
  if (raw.includes("channel") || raw.includes("message")) return "channel"
  return "manual"
}

function remoteSync(id: string) {
  return { status: "confirmed" as const, remoteId: id, updatedAt: new Date().toISOString() }
}

/* -------------------------------------------------------------------------- */
/*  Remote normalisers                                                       */
/* -------------------------------------------------------------------------- */

type Normalizer<T> = (item: Record<string, unknown>, index: number) => T | null

export function collectRemote<T>(payload: unknown, normalizer: Normalizer<T>): T[] {
  const items = asArray(payload)
  if (!items.length) return []
  const normalized: T[] = []
  items.forEach((item, index) => {
    const record = asRecord(item)
    if (!record) return
    try {
      const entity = normalizer(record, index)
      if (entity) normalized.push(entity)
    } catch {
      /* Skip a malformed remote entry instead of breaking the workspace. */
    }
  })
  return normalized
}

export function normaliseChannelRemote(item: Record<string, unknown>, index: number): AuroraChannel {
  const rawName = asString(pick(item, "name", "title", "display_name"), `canal-${index + 1}`).replace(/^#/, "")
  const slug = asString(pick(item, "slug", "channel_slug"), rawName.toLowerCase().replace(/\s+/g, "-"))
  const id = asString(pick(item, "id", "channel_id", "uuid"), `remote-channel-${index}`)
  return {
    id,
    slug,
    name: rawName,
    sector: asString(pick(item, "sector", "category", "team"), "Geral"),
    description: asString(pick(item, "description", "topic", "purpose")),
    kind: "channel",
    memberIds: [],
    unreadCount: asNumber(pick(item, "unread_count", "unreadCount")),
    lastActivityAt: asString(
      pick(item, "last_message_at", "last_activity_at", "updated_at", "created_at"),
      new Date().toISOString(),
    ),
    sync: remoteSync(id),
  }
}

export function normaliseMessageRemote(
  item: Record<string, unknown>,
  index: number,
  channelIdMap: Map<string, string>,
  viewer?: AuroraPerson,
): AuroraMessage {
  const id = asString(pick(item, "id", "message_id", "uuid"), `remote-message-${index}`)
  const remoteChannelId = asString(pick(item, "channel_id", "channelId", "conversation_id"))
  return {
    id,
    channelId: channelIdMap.get(remoteChannelId) ?? remoteChannelId,
    authorId: asString(pick(item, "author_id", "authorId", "user_id", "sender_id"), "remote"),
    authorName: asString(pick(item, "author_name", "authorName")) || null,
    body: asString(pick(item, "body", "content", "text", "message")),
    createdAt: asString(pick(item, "created_at", "createdAt", "sent_at"), new Date().toISOString()),
    editedAt: asString(pick(item, "edited_at", "editedAt")) || null,
    reactions: reactionsFromRemote(item.reactions),
    // The API lists top-level messages only; threads arrive as their own rows
    // when fetched by parent_id. Local replies are merged separately.
    replies: [],
    pinned: asBoolean(pick(item, "pinned", "is_pinned")),
    mentions: viewer && [viewer.name, viewer.shortName].some(name => {
      if (!name) return false
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      return new RegExp("(?<![\\p{L}\\p{N}_])@" + escaped + "(?![\\p{L}\\p{N}_])", "iu")
        .test(asString(pick(item, "body", "content", "text", "message")))
    }) ? [viewer.id] : [],
    readBy: viewer && (item.is_read === true || String(item.author_id) === viewer.id) ? [viewer.id] : [],
    taskId: null,
    kind: asString(item.kind) === "system" ? "system" : "message",
    sync: remoteSync(id),
  }
}

export function reactionsFromRemote(value: unknown): AuroraReaction[] {
  if (!Array.isArray(value)) return []
  return value.map((reaction) => {
    const record = asRecord(reaction)
    return record
      ? {
          emoji: asString(pick(record, "emoji", "reaction", "name"), "👍"),
          userIds: asStringArray(pick(record, "user_ids", "users", "userIds")),
        }
      : { emoji: asString(reaction, "👍"), userIds: [] }
  })
}

export function normaliseDocumentRemote(
  item: Record<string, unknown>,
  index: number,
  channelIdMap: Map<string, string>,
): AuroraDocument {
  const id = asString(pick(item, "id", "document_id", "uuid"), `remote-document-${index}`)
  const remoteChannelId = asString(pick(item, "channel_id", "channelId"))
  const title = asString(pick(item, "title", "name"), "Documento sem título")
  const content = asString(pick(item, "content_md", "body", "content", "text"))
  const parsed = parseAuroraDocumentContent(content)
  return {
    id,
    channelId: channelIdMap.get(remoteChannelId) ?? remoteChannelId,
    title,
    kind: documentKindFrom(pick(item, "kind", "type", "document_type", title)),
    body: parsed.body,
    checklist: parsed.checklist,
    updatedAt: asString(pick(item, "updated_at", "updatedAt"), new Date().toISOString()),
    updatedBy: asString(pick(item, "updated_by", "updatedBy", "last_editor")),
    version: 1,
    sync: remoteSync(id),
  }
}

export interface TaskNormaliseContext {
  people: AuroraPerson[]
  channels: AuroraChannel[]
  messages: AuroraMessage[]
}

export function normaliseTaskRemote(
  item: Record<string, unknown>,
  index: number,
  context: TaskNormaliseContext,
): AuroraTask {
  const id = asString(pick(item, "id", "task_id", "uuid"), `remote-task-${index}`)
  const originRecord = asRecord(item.origin)
  const sourceType = asString(pick(item, "source_type", "origin_kind"), originRecord ? asString(originRecord.kind) : "")
  const sourceId = asString(pick(item, "source_id", "message_id", "channel_id"))
  const sourceLooksLikeMessage = sourceType.toLowerCase().includes("message")
  const sourceMessage =
    sourceLooksLikeMessage && sourceId
      ? context.messages.find(
          (message) => message.sync?.remoteId === sourceId || message.id === sourceId,
        )
      : undefined
  const explicitChannel = asString(pick(item, "channel_id", "channelId"))
  const explicitChannelMatch = context.channels.find(
    (candidate) => candidate.id === explicitChannel || candidate.sync?.remoteId === explicitChannel,
  )
  const sourceChannel = sourceId
    ? context.channels.find(
        (candidate) => candidate.sync?.remoteId === sourceId || candidate.id === sourceId,
      )
    : undefined
  const channel =
    explicitChannelMatch ??
    (sourceMessage
      ? context.channels.find((candidate) => candidate.id === sourceMessage.channelId)
      : undefined) ??
    sourceChannel
  const assigneeName = asString(pick(item, "assignee_name", "assigneeName")) || null
  const assignee = assigneeName
    ? context.people.find((person) => person.name === assigneeName)
    : undefined
  const originKind = originKindFrom(sourceType || (originRecord ? originRecord.kind : ""))
  const defaultLabel =
    originKind === "channel" && channel
      ? `#${channel.name}`
      : originKind === "import"
        ? "Importação"
        : originKind === "finance"
          ? "Financeiro"
          : originKind === "calendar"
            ? "Calendário"
            : originKind === "alert"
              ? "Alerta"
              : "Aurora"
  const status = statusFrom(pick(item, "status", "state"))
  const completedAt = asString(pick(item, "completed_at", "completedAt")) || null
  // Defaults on pre-migration rows are not explicit clears.
  const saved = item.details_saved !== false
  const remoteSteps = saved && Array.isArray(item.steps) && item.steps.every((step) => typeof step === "string")
    ? item.steps
    : undefined
  const remoteChecked = saved && Array.isArray(item.checked)
    ? item.checked.filter(
        (index): index is number => Number.isInteger(index) && index >= 0 &&
          (!remoteSteps || index < remoteSteps.length),
      )
    : undefined
  const time = !saved ? undefined : "due_time" in item ? item.due_time : item.dueTime
  const area = !saved ? undefined : "area_label" in item ? item.area_label : item.areaLabel
  const areaLabel = typeof area === "string" ? area.trim() || null : area === null ? null : undefined
  return {
    id,
    title: asString(pick(item, "title", "name", "summary"), "Tarefa sem título"),
    description: asString(pick(item, "description", "body", "details")),
    status,
    priority: priorityFrom(pick(item, "priority", "urgency")),
    assigneeId: assignee?.id ?? (asString(pick(item, "assignee_id", "assigneeId", "owner_id", "owner")) || null),
    assigneeName,
    dueDate: (asString(pick(item, "due_date", "dueDate", "due_at", "my_day_date")) || "").slice(0, 10) || null,
    origin: {
      kind: originKind,
      label: originKind === "manual" && areaLabel ? areaLabel : asString(
        originRecord ? pick(originRecord, "label", "name") : pick(item, "origin_label", "source_label"),
        defaultLabel,
      ),
      channelId: channel?.id ?? null,
      messageId: sourceMessage?.id ?? (sourceLooksLikeMessage ? sourceId || null : null),
      href: asString(originRecord ? originRecord.href : undefined) || null,
    },
    channelId: channel?.id ?? null,
    messageId: sourceMessage?.id ?? null,
    createdAt: asString(pick(item, "created_at", "createdAt"), new Date().toISOString()),
    updatedAt: asString(pick(item, "updated_at", "updatedAt"), new Date().toISOString()),
    completedAt: completedAt ?? (status === "done" ? asString(pick(item, "updated_at", "updatedAt")) : null),
    ...(time === null || (typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
      ? { dueTime: time } : {}),
    ...(areaLabel !== undefined ? { areaLabel } : {}),
    ...(remoteSteps ? { steps: remoteSteps } : {}),
    ...(remoteChecked ? { checked: remoteChecked } : {}),
    sync: remoteSync(id),
  }
}

export function normaliseEventRemote(item: Record<string, unknown>, index: number): AuroraCalendarEvent {
  const id = asString(pick(item, "id", "event_id", "uuid"), `remote-event-${index}`)
  const startAt = asString(
    pick(item, "start_at", "startAt", "starts_at", "start_date", "date"),
    new Date().toISOString(),
  )
  const endAt = asString(pick(item, "end_at", "endAt", "ends_at", "end_date"), startAt)
  const rawParticipants = pick(item, "participant_ids", "participantIds")
  const participantIds = Array.isArray(rawParticipants)
    ? rawParticipants.filter((value): value is string => typeof value === "string")
    : null
  return {
    id,
    title: asString(pick(item, "title", "name", "subject"), "Evento sem título"),
    description: asString(pick(item, "description", "body", "notes")),
    kind: eventKindFrom(pick(item, "category", "kind", "type", "event_type")),
    startAt,
    endAt,
    allDay: asBoolean(pick(item, "all_day", "allDay")),
    location: "",
    ownerId: asString(pick(item, "created_by", "owner_id", "ownerId")) || null,
    ...(participantIds ? { participantIds } : {}),
    createdAt: asString(pick(item, "created_at", "createdAt"), new Date().toISOString()),
    updatedAt: asString(pick(item, "updated_at", "updatedAt"), new Date().toISOString()),
    sync: remoteSync(id),
  }
}

export function normaliseSnapshotRemote(
  item: Record<string, unknown>,
  index: number,
  store: { people: AuroraPerson[]; channels: AuroraChannel[] },
  channelIdMap: Map<string, string>,
): AuroraGraphSnapshot {
  const id = asString(pick(item, "id", "snapshot_id", "uuid"), `remote-snapshot-${index}`)
  const frozen = asRecord(pick(item, "frozen_metrics", "frozenMetrics"))
  const metricsRaw = Array.isArray(item.metrics)
    ? item.metrics
    : frozen
      ? Object.entries(frozen).map(([label, value]) => ({ label, value }))
      : []
  const remoteChannelId = asString(pick(item, "channel_id", "channelId"))
  const channelId = channelIdMap.get(remoteChannelId) ?? remoteChannelId
  const channel = store.channels.find((candidate) => candidate.id === channelId)
  const ownerName = asString(pick(item, "owner_name", "ownerName")) || null
  const owner = ownerName ? store.people.find((person) => person.name === ownerName) : undefined
  return {
    id,
    channelId: channelId || channel?.id || store.channels[0]?.id || "",
    title: asString(pick(item, "title", "name"), "Reunião no gráfico"),
    context: asString(pick(item, "context", "description", "chart_type")) || "Recorte trazido da API Aurora.",
    capturedAt: asString(pick(item, "captured_at", "created_at", "createdAt"), new Date().toISOString()),
    metrics: metricsRaw.map((entry, metricIndex): AuroraGraphMetric => {
      const record = asRecord(entry)
      const label = record
        ? asString(pick(record, "label", "name"), `Indicador ${metricIndex + 1}`)
        : asString(entry, `Indicador ${metricIndex + 1}`)
      const rawValue = record ? pick(record, "value", "frozen", "meeting_value") ?? record : entry
      const recordValue = asRecord(rawValue)
      const before = record ? asString(pick(record, "before", "frozen", "meeting_value")) : ""
      const nowValue = record
        ? asString(pick(record, "now", "current", "current_value")) ||
          (recordValue ? asString(pick(recordValue, "now", "current", "value")) : "")
        : asString(rawValue)
      return {
        label,
        before: before || (recordValue ? asString(pick(recordValue, "before", "now", "value")) : asString(rawValue)),
        now: nowValue || "—",
        unit: record ? asString(record.unit) : "",
        tone: (() => {
          const raw = asString(record?.tone ?? record?.direction).toLowerCase()
          if (raw.includes("pos") || raw.includes("up") || raw.includes("good")) return "positive" as const
          if (raw.includes("neg") || raw.includes("down") || raw.includes("bad")) return "negative" as const
          return "neutral" as const
        })(),
      }
    }),
    decision: asString(pick(item, "decision", "decision_note", "decided_action")).trim() || null,
    ownerId: asString(pick(item, "owner_id", "ownerId", "responsible_id")) || owner?.id || null,
    ownerName,
    dueDate: (asString(pick(item, "due_date", "dueDate", "review_date")) || "").slice(0, 10) || null,
    decidedAt:
      asString(pick(item, "decided_at", "decidedAt")) ||
      (asString(pick(item, "decision_note")) ? asString(pick(item, "created_at", "createdAt")) : null),
    sync: remoteSync(id),
  }
}

/* -------------------------------------------------------------------------- */
/*  Request payloads (current Rust contract)                                 */
/* -------------------------------------------------------------------------- */

export function auroraChannelPayload(channel: AuroraChannel) {
  return {
    slug: channel.slug,
    name: channel.name,
    sector: channel.sector,
    description: channel.description,
  }
}

export function auroraMessagePayload(body: string, parentRemoteId?: string | null) {
  return parentRemoteId && /^\d+$/.test(parentRemoteId)
    ? { body, parent_id: Number(parentRemoteId) }
    : { body }
}

export function auroraDocumentPayload(document: AuroraDocument) {
  const remoteId = document.sync?.remoteId
  return {
    ...(remoteId && /^\d+$/.test(remoteId) ? { id: Number(remoteId) } : {}),
    title: document.title,
    content_md: serializeAuroraDocumentContent(document.body, document.checklist),
  }
}

export interface TaskPayloadContext {
  assigneeName: string | null
  messageRemoteId: string | null
  channelRemoteId: string | null
}

export function auroraTaskCreatePayload(task: AuroraTask, context: TaskPayloadContext) {
  const base = auroraTaskPatchPayload(task, context.assigneeName)
  if (context.messageRemoteId && /^\d+$/.test(context.messageRemoteId)) {
    return { ...base, message_id: Number(context.messageRemoteId) }
  }
  if (context.channelRemoteId && /^\d+$/.test(context.channelRemoteId)) {
    return { ...base, source_type: "channel", source_id: context.channelRemoteId }
  }
  return base
}

export function auroraTaskPatchPayload(task: AuroraTask, assigneeName: string | null) {
  return {
    title: task.title,
    description: task.description,
    status: task.status === "waiting" ? "blocked" : task.status,
    priority: task.priority,
    assignee_name: assigneeName,
    due_date: task.dueDate,
    due_time: task.dueTime ?? null,
    area_label: task.areaLabel !== undefined
      ? task.areaLabel
      : task.origin.kind === "manual" ? task.origin.label : null,
    steps: task.steps ?? [],
    checked: task.checked ?? [],
  }
}

export function auroraEventPayload(event: AuroraCalendarEvent | AuroraEventInput) {
  return {
    title: event.title.trim(),
    description: event.description?.trim() || "",
    start_at: event.startAt,
    end_at: event.endAt,
    all_day: event.allDay ?? false,
    category: event.kind,
  }
}

export function auroraSnapshotPayload(
  snapshot: AuroraGraphSnapshot,
  channelRemoteId: string | null,
) {
  return {
    title: snapshot.title,
    channel_id: channelRemoteId && /^\d+$/.test(channelRemoteId) ? Number(channelRemoteId) : null,
    chart_type: "line",
    frozen_metrics: Object.fromEntries(
      snapshot.metrics.map((metric) => [metric.label, { before: metric.before, now: metric.now }]),
    ),
    decision_note: snapshot.decision || "",
    owner_name: snapshot.ownerName || null,
    review_date: snapshot.dueDate,
  }
}

export function readReceipt(channelId: string, messageId: number) {
  return { path: "/aurora/channels/" + encodeURIComponent(channelId) + "/read", body: { message_id: messageId } }
}
