"use client"

import { Suspense, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, useReducedMotion } from "framer-motion"

import type { AuroraTask } from "@/features/aurora-work/types"
import { AURORA_EASE, AuroraPageTransition } from "@/components/aurora/AuroraMotion"

import { buildTarefasHref, readTarefasParams, type TarefasTab } from "./tarefas-url"

function TabLoading() {
  return (
    <div className="mx-auto flex h-[420px] w-full max-w-[1400px] items-center justify-center px-6 py-8 text-xs text-muted-foreground">
      <span className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
        Carregando…
      </span>
    </div>
  )
}

const AuroraInbox = dynamic(
  () => import("@/features/aurora-work/AuroraInbox").then((module) => module.AuroraInbox),
  { ssr: false, loading: TabLoading },
)

const AuroraTasksWorkspace = dynamic(
  () =>
    import("@/features/aurora-work/AuroraTasksWorkspace").then(
      (module) => module.AuroraTasksWorkspace,
    ),
  { ssr: false, loading: TabLoading },
)

const CollaborationHub = dynamic(
  () =>
    import("@/features/aurora-work/CollaborationHub").then(
      (module) => module.CollaborationHub,
    ),
  { ssr: false, loading: TabLoading },
)

function TarefasContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const reducedMotion = useReducedMotion()
  const { tab, canal, mensagem, taskId } = readTarefasParams(searchParams)

  function replaceUrl(next: {
    tab: TarefasTab
    canal?: string | null
    mensagem?: string | null
    taskId?: string | null
  }) {
    router.replace(buildTarefasHref(next), { scroll: false })
  }

  function openChannel(channelSlug: string, messageId?: string | null) {
    router.push(
      buildTarefasHref({
        tab: "colaboracao",
        canal: channelSlug,
        mensagem: messageId ?? null,
      }),
    )
  }

  function taskOriginHref(task: AuroraTask, channelSlug: string | null): string | null {
    if (task.origin.href?.startsWith("/")) return task.origin.href
    if (task.origin.kind !== "channel" || !channelSlug) return null
    return buildTarefasHref({
      tab: "colaboracao",
      canal: channelSlug,
      mensagem: task.origin.messageId ?? task.messageId ?? null,
    })
  }

  let content: ReactNode

  if (tab === "tarefas") {
    content = (
      <AuroraTasksWorkspace
        initialTaskId={taskId}
        originHref={taskOriginHref}
        onOpenChannel={openChannel}
      />
    )
  } else if (tab === "entrada") {
    content = <AuroraInbox onOpenChannel={openChannel} />
  } else {
    content = (
      <div className="@container h-full min-h-0 w-full" data-aurora-full-bleed="true">
        <CollaborationHub
          initialChannelSlug={canal ?? "geral"}
          initialMessageId={mensagem}
          onChannelChange={(channelSlug) =>
            replaceUrl({ tab, canal: channelSlug, mensagem: null, taskId })
          }
          onThreadChange={(messageId, channelSlug) =>
            replaceUrl({
              tab,
              canal: channelSlug ?? canal ?? "geral",
              mensagem: messageId,
              taskId,
            })
          }
        />
      </div>
    )
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <AuroraPageTransition
        key={tab}
        className="min-h-0 w-full"
        transition={{
          duration: reducedMotion ? 0 : 0.2,
          ease: AURORA_EASE,
        }}
      >
        {content}
      </AuroraPageTransition>
    </AnimatePresence>
  )
}

export default function TarefasPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1400px] px-6 py-8 text-xs text-muted-foreground">
          <span className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
            Abrindo tarefas…
          </span>
        </div>
      }
    >
      <TarefasContent />
    </Suspense>
  )
}
