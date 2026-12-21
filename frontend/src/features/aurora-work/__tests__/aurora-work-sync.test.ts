import { describe, expect, it } from "vitest"

import { buildAuroraDemoLibrary } from "../aurora-demo-library"
import {
  auroraStorageKey,
  classifyAuroraFailure,
  createEmptyAuroraStore,
  enqueueAuroraWrite,
  entryRemoteId,
  mergeChannelMessages,
  mergeRemoteChannels,
  mergeRemoteSnapshots,
  mergeRemoteTasks,
  migrateLegacyStore,
  parseAuroraDocumentContent,
  pruneResolvedAuroraIssues,
  readStoredAuroraStore,
  serializeAuroraDocumentContent,
  summarizeAuroraSync,
  writeStoredAuroraStore,
  type AuroraStorage,
} from "../aurora-sync"
import {
  normaliseChannelRemote,
  normaliseDocumentRemote,
  normaliseMessageRemote,
  readReceipt,
  normaliseTaskRemote,
} from "../aurora-remote"
import type {
  AuroraChannel,
  AuroraGraphSnapshot,
  AuroraMessage,
  AuroraPerson,
  AuroraStore,
  AuroraTask,
} from "../types"

const viewer: AuroraPerson = {
  id: "user-1",
  name: "Pessoa Teste",
  shortName: "Pessoa",
  role: "Você",
  initials: "PT",
  color: "#7753d9",
  online: true,
}

function memoryStorage(initial: Record<string, string> = {}): AuroraStorage & {
  data: Map<string, string>
} {
  const data = new Map<string, string>(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    },
  }
}

function channel(overrides: Partial<AuroraChannel> = {}): AuroraChannel {
  return {
    id: "ch-local",
    slug: "local",
    name: "local",
    sector: "Geral",
    description: "",
    kind: "channel",
    memberIds: [viewer.id],
    unreadCount: 0,
    lastActivityAt: "2026-12-14T10:00:00.000Z",
    ...overrides,
  }
}

function message(overrides: Partial<AuroraMessage> = {}): AuroraMessage {
  return {
    id: "msg-local",
    channelId: "ch-local",
    authorId: viewer.id,
    body: "olá",
    createdAt: "2026-12-14T10:00:00.000Z",
    reactions: [],
    replies: [],
    pinned: false,
    mentions: [],
    readBy: [viewer.id],
    ...overrides,
  }
}

function task(overrides: Partial<AuroraTask> = {}): AuroraTask {
  return {
    id: "task-local",
    title: "Tarefa",
    description: "",
    status: "todo",
    priority: "medium",
    assigneeId: viewer.id,
    dueDate: null,
    origin: { kind: "manual", label: "Criada por você" },
    channelId: null,
    messageId: null,
    createdAt: "2026-12-14T10:00:00.000Z",
    updatedAt: "2026-12-14T10:00:00.000Z",
    completedAt: null,
    ...overrides,
  }
}

describe("aurora storage scope", () => {
  it("keys by company and person and refuses a global bucket", () => {
    expect(auroraStorageKey("acme", "user-1")).toBe("pareto.aurora.work.v2:acme:user-1")
    expect(auroraStorageKey("", "user-1")).toBeNull()
    expect(auroraStorageKey("acme", "")).toBeNull()
    expect(auroraStorageKey(null, null)).toBeNull()
  })

  it("starts a fresh company empty and never writes the demo seed", () => {
    const storage = memoryStorage()
    const store = readStoredAuroraStore(storage, "acme", viewer)
    expect(store.channels).toEqual([])
    expect(store.messages).toEqual([])
    expect(store.tasks).toEqual([])
    expect(store.people.map((person) => person.id)).toEqual([viewer.id])
    expect(storage.data.size).toBe(0)
  })

  it("keeps the demo library isolated from the workspace", () => {
    const demo = buildAuroraDemoLibrary(viewer)
    expect(demo.channels.length).toBeGreaterThan(0)
    expect(demo.messages.length).toBeGreaterThan(0)
    const store = readStoredAuroraStore(memoryStorage(), "acme", viewer)
    expect(store.channels).not.toContainEqual(demo.channels[0])
    expect(store.messages).toHaveLength(0)
  })

  it("never shares a bucket between two people in the same company", () => {
    const storage = memoryStorage()
    const mine = createEmptyAuroraStore("acme", viewer)
    mine.messages = [message({ id: "msg-mine" })]
    writeStoredAuroraStore(storage, "acme", viewer.id, mine)

    const colleague = readStoredAuroraStore(storage, "acme", {
      ...viewer,
      id: "user-2",
      name: "Outra Pessoa",
    })
    expect(colleague.messages).toHaveLength(0)
    expect(colleague.people.map((person) => person.id)).toEqual(["user-2"])
  })

  it("refuses to persist without a resolved company", () => {
    const storage = memoryStorage()
    const store = createEmptyAuroraStore("", viewer)
    writeStoredAuroraStore(storage, "", viewer.id, store)
    expect(storage.data.size).toBe(0)
  })
})

describe("v1 migration", () => {
  it("preserves old user rows as local and quarantines example rows", () => {
    const demo = buildAuroraDemoLibrary(viewer)
    const userMessage = message({ id: "msg-user-1", body: "mensagem real" })
    const legacy = {
      version: 1,
      companySlug: "acme",
      dirty: true,
      updatedAt: "2026-12-13T10:00:00.000Z",
      people: demo.people,
      channels: demo.channels,
      messages: [...demo.messages, userMessage],
      documents: demo.documents,
      tasks: demo.tasks,
      events: demo.events,
      snapshots: demo.snapshots,
    }
    const legacyKey = "pareto.aurora.work.v1:acme"
    const raw = JSON.stringify(legacy)
    const storage = memoryStorage({ [legacyKey]: raw })

    const store = readStoredAuroraStore(storage, "acme", viewer)

    expect(store.messages.map((entry) => entry.id)).toEqual(["msg-user-1"])
    expect(store.channels).toEqual([])
    expect(store.tasks).toEqual([])
    expect(store.people.some((person) => person.id === "p-ana")).toBe(false)
    expect(store.messages[0].sync?.status).toBe("local")
    expect(store.legacy?.quarantinedSamples).toBeGreaterThan(0)
    // The v1 bytes stay untouched for recovery.
    expect(storage.data.get(legacyKey)).toBe(raw)
  })

  it("does not migrate another account's v1 bucket", () => {
    const legacy = {
      version: 1,
      people: [{ ...viewer, id: "someone-else", name: "Outra Conta" }],
      messages: [message({ id: "msg-from-other" })],
    }
    const legacyKey = "pareto.aurora.work.v1:acme"
    const raw = JSON.stringify(legacy)
    const storage = memoryStorage({ [legacyKey]: raw })
    const store = readStoredAuroraStore(storage, "acme", viewer)
    expect(store.messages).toHaveLength(0)
    expect(storage.data.get(legacyKey)).toBe(raw)
  })

  it("ignores the old `global` bucket and leaves it preserved", () => {    const globalKey = "pareto.aurora.work.v1:global"
    const raw = JSON.stringify({ version: 1, messages: [message()] })
    const storage = memoryStorage({ [globalKey]: raw })
    const store = readStoredAuroraStore(storage, "acme", viewer)
    expect(store.messages).toHaveLength(0)
    expect(storage.data.get(globalKey)).toBe(raw)
  })

  it("does not overwrite an unreadable v2 payload with a migration", () => {
    const v2Key = "pareto.aurora.work.v2:acme:user-1"
    const storage = memoryStorage({ [v2Key]: "{not json" })
    const store = readStoredAuroraStore(storage, "acme", viewer)
    expect(store.messages).toHaveLength(0)
    expect(storage.data.get(v2Key)).toBe("{not json")
  })
})

describe("remote merging", () => {
  it("removes confirmed channels missing from the server but keeps pending ones", () => {
    const confirmed = channel({ id: "ch-remote", slug: "remoto", sync: { status: "confirmed", remoteId: "10" } })
    const pending = channel({ id: "ch-pending", slug: "novo", sync: { status: "pending" } })
    const result = mergeRemoteChannels([confirmed, pending], [])
    expect(result.channels.map((entry) => entry.id)).toEqual(["ch-pending"])
  })

  it("adopts a remote channel by slug without changing the local id", () => {
    const local = channel({ id: "ch-geral", slug: "geral", sync: { status: "pending" } })
    const remote = channel({
      id: "77",
      slug: "geral",
      name: "Geral",
      unreadCount: 7,
      sync: { status: "confirmed", remoteId: "77" },
    })
    const result = mergeRemoteChannels([local], [remote])
    expect(result.channels).toHaveLength(1)
    expect(result.channels[0].unreadCount).toBe(7)
    expect(result.channels[0].id).toBe("ch-geral")
    expect(result.channels[0].sync?.status).toBe("confirmed")
    expect(result.channels[0].sync?.remoteId).toBe("77")
    expect(result.remoteIdToLocalId.get("77")).toBe("ch-geral")
  })

  it("does not keep an old local example when the server answers empty", () => {
    const confirmed = message({
      id: "msg-remote",
      sync: { status: "confirmed", remoteId: "42" },
    })
    expect(mergeChannelMessages([confirmed], [], "ch-local")).toEqual([])
  })

  it("keeps pending local intent and records the conflict instead of duplicating", () => {
    const local = message({
      id: "msg-local",
      body: "rascunho local",
      pinned: false,
      sync: { status: "pending", remoteId: "42" },
    })
    const remote = message({
      id: "42",
      body: "versão do servidor",
      pinned: true,
      sync: { status: "confirmed", remoteId: "42" },
    })
    const merged = mergeChannelMessages([local], [remote], "ch-local")
    expect(merged).toHaveLength(1)
    expect(merged[0].id).toBe("msg-local")
    expect(merged[0].body).toBe("rascunho local")
    expect(merged[0].pinned).toBe(false)
    expect(merged[0].sync?.status).toBe("pending")
    expect(merged[0].sync?.remoteId).toBe("42")
    expect(merged[0].sync?.conflictAt).toBeTruthy()
  })

  it("adopts a server row instead of duplicating an ambiguous offline create", () => {
    const pending = message({
      id: "msg-offline",
      body: "enviada sem confirmação",
      authorId: viewer.id,
      sync: { status: "pending" },
    })
    const remote = message({
      id: "42",
      body: "enviada sem confirmação",
      authorId: viewer.id,
      sync: { status: "confirmed", remoteId: "42" },
    })
    const merged = mergeChannelMessages([pending], [remote], "ch-local")
    expect(merged).toHaveLength(1)
    expect(merged[0].id).toBe("msg-offline")
    expect(merged[0].sync).toMatchObject({ status: "confirmed", remoteId: "42" })
  })

  it("keeps a confirmed message that still carries an unsynced reply", () => {
    const parent = message({
      id: "msg-parent",
      sync: { status: "confirmed", remoteId: "42" },
      replies: [
        {
          id: "rep-local",
          messageId: "msg-parent",
          authorId: viewer.id,
          body: "resposta pendente",
          createdAt: "2026-12-14T10:05:00.000Z",
          mentions: [],
          readBy: [viewer.id],
          sync: { status: "pending" },
        },
      ],
    })
    const merged = mergeChannelMessages([parent], [], "ch-local")
    expect(merged).toHaveLength(1)
    expect(merged[0].replies).toHaveLength(1)
    expect(merged[0].replies[0].sync?.status).toBe("pending")
  })

  it.each(["Aurora", "", "Criada por você"])("keeps the manual area for fallback label %s", (label) => {
    const local = task({ origin: { kind: "manual", label: "Comercial" } })
    const remote = task({ origin: { kind: "manual", label }, title: "Atualizada" })
    expect(mergeRemoteTasks([local], [remote])[0]).toMatchObject({
      title: remote.title,
      origin: local.origin,
    })
  })

  it("respects explicit remote areas and channel origins", () => {
    const local = task({ origin: { kind: "manual", label: "Comercial" } })
    for (const remote of [
      task({ origin: { kind: "manual", label: "Trabalho" } }),
      task({ origin: { kind: "channel", label: "Aurora", channelId: "ch-1" } }),
    ]) {
      expect(mergeRemoteTasks([local], [remote])[0].origin).toEqual(remote.origin)
    }
  })

  it("drops confirmed tasks that the server no longer lists", () => {
    const confirmed = task({ id: "task-remote", sync: { status: "confirmed", remoteId: "9" } })
    const pending = task({ id: "task-local", sync: { status: "pending" } })
    const merged = mergeRemoteTasks([confirmed, pending], [])
    expect(merged.map((entry) => entry.id)).toEqual(["task-local"])
  })

  it("adopts a server task instead of duplicating an ambiguous create", () => {
    const pending = task({
      id: "task-offline",
      title: "Comprar insumo",
      status: "todo",
      assigneeId: viewer.id,
      sync: { status: "pending" },
    })
    const remote = task({
      id: "9",
      title: "Comprar insumo",
      status: "todo",
      assigneeId: viewer.id,
      assigneeName: viewer.name,
      sync: { status: "confirmed", remoteId: "9" },
    })
    const merged = mergeRemoteTasks([pending], [remote])
    expect(merged).toHaveLength(1)
    expect(merged[0].id).toBe("task-offline")
    expect(merged[0].sync).toMatchObject({ status: "confirmed", remoteId: "9" })
  })

  it("prunes an issue once the server confirms the entity", () => {    const store = createEmptyAuroraStore("acme", viewer)
    store.messages = mergeChannelMessages(
      [
        message({
          id: "msg-local",
          sync: { status: "rejected", remoteId: "42", error: "recusada" },
        }),
      ],
      [message({ id: "42", sync: { status: "confirmed", remoteId: "42" } })],
      "ch-local",
    )
    store.syncIssues = [
      {
        id: "issue-1",
        kind: "message.create",
        entityId: "msg-local",
        message: "recusada",
        at: "2026-12-14T10:00:00.000Z",
      },
    ]
    pruneResolvedAuroraIssues(store)
    expect(store.syncIssues).toHaveLength(0)
  })

  it("keeps a local decision that the API cannot store", () => {
    const snapshot: AuroraGraphSnapshot = {
      id: "snap-local",
      channelId: "ch-local",
      title: "Reunião",
      context: "Recorte",
      capturedAt: "2026-12-14T10:00:00.000Z",
      metrics: [],
      decision: "Aprovar o frete",
      ownerId: viewer.id,
      dueDate: null,
      decidedAt: "2026-12-14T11:00:00.000Z",
      sync: {
        status: "local",
        remoteId: "31",
        error: "Decisão salva neste dispositivo.",
      },
    }
    const remote: AuroraGraphSnapshot = {
      ...snapshot,
      decision: null,
      ownerId: null,
      decidedAt: null,
      sync: { status: "confirmed", remoteId: "31" },
    }
    const merged = mergeRemoteSnapshots([snapshot], [remote])
    expect(merged).toHaveLength(1)
    expect(merged[0].decision).toBe("Aprovar o frete")
    expect(merged[0].sync?.status).toBe("local")
    expect(merged[0].sync?.remoteId).toBe("31")
  })
})

describe("sync summary", () => {
  it("never reports synced without a confirmed server read", () => {
    const store = createEmptyAuroraStore("acme", viewer)
    expect(summarizeAuroraSync(store, { reachable: false }).status).toBe("offline")
    expect(summarizeAuroraSync(store, { reachable: true }).status).toBe("synced")
  })

  it("separates pending, rejected and partial states", () => {
    const pending = createEmptyAuroraStore("acme", viewer)
    enqueueAuroraWrite(pending, { kind: "task.create", entityId: "task-local", payload: {} })
    expect(summarizeAuroraSync(pending, { reachable: true })).toMatchObject({
      status: "pending",
      pending: 1,
    })

    const rejected = createEmptyAuroraStore("acme", viewer)
    rejected.tasks = [task({ sync: { status: "rejected", error: "recusada" } })]
    expect(summarizeAuroraSync(rejected, { reachable: true })).toMatchObject({
      status: "pending",
      rejected: 1,
    })

    const partial = createEmptyAuroraStore("acme", viewer)
    expect(summarizeAuroraSync(partial, { reachable: true, partial: true }).status).toBe("partial")
  })
})

describe("outbox", () => {
  it("coalesces repeated pins and document saves but not reactions", () => {
    const store = createEmptyAuroraStore("acme", viewer)
    enqueueAuroraWrite(store, { kind: "message.pin", entityId: "msg-local", payload: {} })
    enqueueAuroraWrite(store, { kind: "message.pin", entityId: "msg-local", payload: {} })
    enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: "doc-local", payload: {} })
    enqueueAuroraWrite(store, { kind: "doc.upsert", entityId: "doc-local", payload: {} })
    enqueueAuroraWrite(store, {
      kind: "message.reaction",
      entityId: "msg-local",
      payload: { emoji: "👍" },
    })
    enqueueAuroraWrite(store, {
      kind: "message.reaction",
      entityId: "msg-local",
      payload: { emoji: "👍" },
    })
    expect(store.outbox).toHaveLength(4)
    expect(store.outbox.filter((write) => write.kind === "message.reaction")).toHaveLength(2)
  })

  it("persists and restores queued writes with the store", () => {
    const storage = memoryStorage()
    const store = createEmptyAuroraStore("acme", viewer)
    enqueueAuroraWrite(store, { kind: "task.create", entityId: "task-local", payload: {} })
    writeStoredAuroraStore(storage, "acme", viewer.id, store)
    const restored = readStoredAuroraStore(storage, "acme", viewer)
    expect(restored.outbox).toHaveLength(1)
    expect(restored.outbox[0].entityId).toBe("task-local")
  })
})

describe("document checklist bridge", () => {
  it("round-trips checklist items through markdown", () => {
    const content = "Ata da reunião\n\n- [x] Aprovar frete\n- [ ] Revisar cotação"
    const parsed = parseAuroraDocumentContent(content)
    expect(parsed.body).toBe("Ata da reunião")
    expect(parsed.checklist.map((item) => [item.text, item.done])).toEqual([
      ["Aprovar frete", true],
      ["Revisar cotação", false],
    ])
    const serialized = serializeAuroraDocumentContent(parsed.body, parsed.checklist)
    const reparsed = parseAuroraDocumentContent(serialized)
    expect(reparsed.checklist.map((item) => [item.text, item.done])).toEqual(
      parsed.checklist.map((item) => [item.text, item.done]),
    )
  })

  it("reads structured items from a remote doc content_md", () => {
    const document = normaliseDocumentRemote(
      {
        id: 5,
        channel_id: 7,
        title: "Checklist EMB-118",
        content_md: "Conferência\n- [x] Lacre\n- [ ] Frete",
      },
      0,
      new Map([["7", "ch-local"]]),
    )
    expect(document.channelId).toBe("ch-local")
    expect(document.sync).toMatchObject({ status: "confirmed", remoteId: "5" })
    expect(document.checklist.map((item) => item.text)).toEqual(["Lacre", "Frete"])
  })
})

describe("remote normalisers", () => {
  it("marks a channel confirmed with the server id", () => {
    const remote = normaliseChannelRemote({ id: 12, slug: "geral", name: "Geral" }, 0)
    expect(remote.sync?.status).toBe("confirmed")
    expect(entryRemoteId(remote)).toBe("12")
  })

  it("maps a message channel id to the local channel id", () => {
    const remote = normaliseMessageRemote(
      { id: 42, channel_id: 12, author_id: "u2", author_name: "Ana", body: "oi" },
      0,
      new Map([["12", "ch-local"]]),
    )
    expect(remote.channelId).toBe("ch-local")
    expect(remote.sync?.remoteId).toBe("42")
    expect(remote.readBy).toEqual([])
  })

  it("maps blocked to waiting and rebuilds the origin from a message", () => {
    const sourceMessage = message({
      id: "msg-local",
      channelId: "ch-local",
      sync: { status: "confirmed", remoteId: "42" },
    })
    const remote = normaliseTaskRemote(
      {
        id: 9,
        title: "Tarefa do canal",
        status: "blocked",
        source_type: "message",
        source_id: "42",
      },
      0,
      {
        people: [viewer],
        channels: [channel()],
        messages: [sourceMessage],
      },
    )
    expect(remote.status).toBe("waiting")
    expect(remote.origin.kind).toBe("channel")
    expect(remote.channelId).toBe("ch-local")
    expect(remote.messageId).toBe("msg-local")
  })
})

describe("failure classification", () => {
  it("keeps a caught promise without an HTTP answer offline", () => {
    const failure = classifyAuroraFailure(new Error("Network Error"))
    expect(failure.kind).toBe("offline")
    expect(failure.reachable).toBe(false)
    expect(failure.retryable).toBe(true)
  })

  it("reports timeouts separately", () => {
    const failure = classifyAuroraFailure({ code: "ECONNABORTED" })
    expect(failure.kind).toBe("timeout")
    expect(failure.reachable).toBe(false)
  })

  it("classifies refusals and server errors", () => {
    const http = (status: number) => ({ response: { status, data: { detail: "detalhe" } } })
    expect(classifyAuroraFailure(http(401))).toMatchObject({ kind: "unauthorized", reachable: true })
    expect(classifyAuroraFailure(http(404))).toMatchObject({ kind: "not_found", rejected: true })
    expect(classifyAuroraFailure(http(422))).toMatchObject({ kind: "rejected", rejected: true })
    expect(classifyAuroraFailure(http(503))).toMatchObject({ kind: "server", retryable: true })
  })
})

describe("legacy migration function contract", () => {
  it("returns null for a store that is not v1", () => {
    expect(migrateLegacyStore({ version: 2 }, "acme", viewer, "key")).toBeNull()
  })

  it("keeps a store object it can persist", () => {
    const storage = memoryStorage()
    const store: AuroraStore = createEmptyAuroraStore("acme", viewer)
    writeStoredAuroraStore(storage, "acme", viewer.id, store)
    const restored = readStoredAuroraStore(storage, "acme", viewer)
    expect(restored.version).toBe(2)
    expect(restored.companySlug).toBe("acme")
    expect(restored.viewerId).toBe(viewer.id)
  })
})

it("maps read receipts and matches complete viewer mentions", () => {
  const person = { ...viewer, name: "Ana Lima", shortName: "Ana" }
  const row = { id: 42, author_id: "other", channel_id: 7, body: "@ana!", is_read: false }
  const parse = (item: typeof row) => normaliseMessageRemote(item, 0, new Map(), person)
  expect(parse(row)).toMatchObject({ mentions: [viewer.id], readBy: [] })
  expect(parse({ ...row, body: "@Anabela", is_read: true })).toMatchObject({ mentions: [], readBy: [viewer.id] })
  expect(readReceipt("7", 42)).toEqual({ path: "/aurora/channels/7/read", body: { message_id: 42 } })
})
