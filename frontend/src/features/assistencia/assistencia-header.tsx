"use client"

import { Plus, Tag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader, KpiCard, KpiGrid } from "@/components/layout/page"
import { TagBadge } from "@/components/ui/tag-badge"
import { isTicketOverdue } from "./assistencia-config"
import type { AssistenciaTicket } from "./types"

interface AssistenciaHeaderProps {
  tickets: AssistenciaTicket[]
  onOpenCreate: () => void
  onOpenTagManager: () => void
}

export function AssistenciaHeader({ tickets, onOpenCreate, onOpenTagManager }: AssistenciaHeaderProps) {
  const onBench = tickets.filter((ticket) => ticket.status === "bancada").length
  const overdue = tickets.filter(isTicketOverdue).length

  return (
    <div>
      <PageHeader
        title="Assistência Técnica & RMA"
        actions={<>
          <Button variant="outline" size="action" onClick={onOpenTagManager}>
            <Tag className="size-3.5" /> Etiquetas
          </Button>
          <Button size="action" onClick={onOpenCreate}>
            <Plus className="size-3.5" /> Novo Atendimento
          </Button>
        </>}
      />
      <KpiGrid cols={3} className="mb-0 sm:mb-0 grid-cols-2 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
        <KpiCard title="Atendimentos" value={tickets.length} subtitle="Total registrado na assistência" />
        <KpiCard title="Na bancada" value={onBench} subtitle="Atendimentos em diagnóstico e reparo" />
        <KpiCard title="Atrasados" value={overdue} subtitle="Atendimentos fora do prazo"
          badge={overdue > 0 ? <TagBadge color="#e11d48">Atenção</TagBadge> : undefined} />
      </KpiGrid>
    </div>
  )
}
