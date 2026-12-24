"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Sparkles } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"

import { CollaborationChannel, type CollaborationConnection, type CollaborationTab } from "./CollaborationChannel"
import type { AuroraMessage } from "./types"
import { useAuroraPeopleMap, useAuroraWorkspace } from "./use-aurora-work"

/* -------------------------------------------------------------------------- */
/*  Shared visual primitives                                                   */
/* -------------------------------------------------------------------------- */

function AuroraMark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm", className)}
      style={{ backgroundImage: "linear-gradient(135deg, #7753d9 0%, #8d6ae4 52%, #118366 100%)" }}
      aria-hidden="true"
    >
      <Sparkles className="size-4" />
    </span>
  )
}

function shortSnippet(value: string, length = 116) {
  const clean = value.replace(/\s+/g, " ").trim()
  return clean.length > length ? `${clean.slice(0, length).trimEnd()}…` : clean
}

/* -------------------------------------------------------------------------- */
/*  Collaboration hub                                                          */
/* -------------------------------------------------------------------------- */

export function CollaborationHub({
  initialChannelSlug = "geral",
  initialMessageId = null,
  onChannelChange,
  onThreadChange,
  className,
}: {
  initialChannelSlug?: string
  initialMessageId?: string | null
  onChannelChange?: (channelSlug: string) => void
  onThreadChange?: (messageId: string | null, channelSlug?: string) => void
  className?: string
}) {
  const workspace = useAuroraWorkspace()
  const { channels, messages, documents, tasks, snapshots, people, viewer, actions, isLive, syncStatus, isLoading } = workspace
  const peopleMap = useAuroraPeopleMap(people)
  const router = useRouter()
  const [channelSelection, setChannelSelection] = useState<{ syncedSlug: string; channelId: string | null }>({
    syncedSlug: initialChannelSlug,
    channelId: null,
  })
  const [tab, setTab] = useState<CollaborationTab>("conversa")
  const [threadSelection, setThreadSelection] = useState<{ syncedId: string | null; messageId: string | null }>({
    syncedId: initialMessageId,
    messageId: initialMessageId,
  })
  const [search, setSearch] = useState("")

  /* O endereço é a fonte da verdade: links de origem mudam a prop, então o
   * estado local se ajusta durante a renderização — sem efeito em cascata. */
  const urlChannel = channels.find((candidate) => candidate.slug === initialChannelSlug)
  if (channelSelection.syncedSlug !== initialChannelSlug) {
    setChannelSelection({ syncedSlug: initialChannelSlug, channelId: urlChannel?.id ?? null })
  } else if (channelSelection.channelId === null && urlChannel) {
    setChannelSelection({ syncedSlug: initialChannelSlug, channelId: urlChannel.id })
  }

  if (threadSelection.syncedId !== initialMessageId) {
    setThreadSelection({ syncedId: initialMessageId, messageId: initialMessageId })
  }

  const selectedChannelId = channelSelection.channelId
  const threadMessageId = threadSelection.messageId
  const initialThreadMessage = initialMessageId ? messages.find((message) => message.id === initialMessageId) ?? null : null

  const channel =
    channels.find((candidate) => candidate.id === selectedChannelId) ??
    urlChannel ??
    (initialThreadMessage ? channels.find((candidate) => candidate.id === initialThreadMessage.channelId) : undefined) ??
    channels[0] ??
    null

  const channelMessages = useMemo(
    () =>
      channel
        ? messages.filter((message) => message.channelId === channel.id).toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
        : [],
    [channel, messages],
  )

  useEffect(() => {
    if (tab !== "conversa" || !channel?.unreadCount || !channelMessages.length) return
    if (!urlChannel && !selectedChannelId && !initialThreadMessage && initialChannelSlug !== "geral") return
    const markVisible = () => {
      if (!document.hidden) actions.markChannelRead(channel.id)
    }
    markVisible()
    document.addEventListener("visibilitychange", markVisible)
    return () => document.removeEventListener("visibilitychange", markVisible)
  }, [actions, channel, channelMessages, initialChannelSlug, initialThreadMessage, selectedChannelId, tab, urlChannel])

  const threadMessage = threadMessageId ? messages.find((message) => message.id === threadMessageId) ?? null : null
  const connection: CollaborationConnection =
    isLive || syncStatus === "synced"
      ? "live"
      : syncStatus === "pending" || syncStatus === "partial"
        ? "pending"
        : "offline"

  function openThread(messageId: string | null) {
    setThreadSelection({ syncedId: initialMessageId, messageId })
    onThreadChange?.(messageId, channel?.slug)
  }

  function prepareChannel(channelId: string) {
    const nextChannel = channels.find((candidate) => candidate.id === channelId)
    setChannelSelection({ syncedSlug: channelSelection.syncedSlug, channelId })
    setThreadSelection({ syncedId: initialMessageId, messageId: null })
    setSearch("")
    setTab("conversa")
    if (nextChannel) onChannelChange?.(nextChannel.slug)
    onThreadChange?.(null)
  }

  function openLinkedTask(taskId: string | null | undefined) {
    router.push(taskId ? `/tarefas?task_id=${encodeURIComponent(taskId)}` : "/tarefas")
  }

  function turnIntoTask(message: AuroraMessage) {
    const created = actions.createTaskFromMessage(message.id)
    if (!created) return
    toast.success("Tarefa criada a partir da mensagem.", {
      description: `“${shortSnippet(created.title, 64)}” já está em Tarefas com a origem #${channel?.name || "canal"}.`,
    })
  }

  function handleCreateChannel(input: { name: string; sector: string }) {
    const created = actions.createChannel(input)
    if (!created) return
    prepareChannel(created.id)
    toast.success(`#${created.name} criado.`)
  }

  if (isLoading && !channel) {
    return (
      <div className={cn("flex h-[640px] items-center justify-center rounded-2xl border border-border bg-card", className)}>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="size-3 animate-spin rounded-full border-2 border-[#7753d9]/30 border-t-[#7753d9] motion-reduce:animate-none" /> Abrindo a Aurora…
        </div>
      </div>
    )
  }

  if (!channel) {
    return (
      <div className={cn("flex h-[480px] flex-col items-center justify-center rounded-2xl border border-border bg-card p-6 text-center", className)}>
        <AuroraMark />
        <h2 className="mt-3 text-sm font-semibold">Sua Aurora está pronta</h2>
        <p className="mt-1 max-w-xs text-xs text-muted-foreground">Crie o primeiro canal para começar a colaboração por setor.</p>
      </div>
    )
  }

  return (
    <CollaborationChannel
      key={channel.id}
      channel={channel}
      channels={channels}
      channelMessages={channelMessages}
      documents={documents}
      tasks={tasks}
      snapshots={snapshots}
      people={people}
      peopleMap={peopleMap}
      viewer={viewer}
      actions={actions}
      connection={connection}
      tab={tab}
      onTabChange={setTab}
      search={search}
      onSearchChange={setSearch}
      threadMessage={threadMessage}
      onOpenThread={openThread}
      onSelectChannel={prepareChannel}
      onCreateChannel={handleCreateChannel}
      onTurnIntoTask={turnIntoTask}
      onOpenLinkedTask={openLinkedTask}
      onOpenTasks={() => openLinkedTask(null)}
      className={className}
    />
  )
}
