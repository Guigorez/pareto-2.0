"use client"

import {
  AlertCircle,
  Clock,
  Package,
  Plus,
  Tag,
  Wrench,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { isTicketOverdue } from "./assistencia-config"
import type { AssistenciaTicket } from "./types"

interface AssistenciaHeaderProps {
  tickets: AssistenciaTicket[]
  onOpenCreate: () => void
  onOpenTagManager: () => void
}

export function AssistenciaHeader({
  tickets,
  onOpenCreate,
  onOpenTagManager,
}: AssistenciaHeaderProps) {
  const total = tickets.length
  const onBench = tickets.filter((t) => t.status === "bancada").length
  const overdueCount = tickets.filter((t) => isTicketOverdue(t)).length

  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5 shadow-2xs">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        {/* ── Título e Subtítulo ── */}
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
              Assistência Técnica & RMA
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-700 shadow-2xs dark:text-amber-300">
              <Wrench className="size-3 text-amber-600 dark:text-amber-400" />
              GESTÃO DE GARANTIAS & REPAROS
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Controle de pós-venda, triagem de devoluções, bancada de diagnósticos e expedição de reposição.
          </p>
        </div>

        {/* ── KPIs Rápidos & Botões de Ação ── */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Métricas rápidas */}
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/20 p-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              <Package className="size-3" />
              <strong className="text-foreground">{total}</strong> total
            </span>
            <span className="h-3 w-px bg-border" />
            <span className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              <Wrench className="size-3 text-amber-600" />
              <strong className="text-amber-700 dark:text-amber-400">{onBench}</strong> na bancada
            </span>
            {overdueCount > 0 && (
              <>
                <span className="h-3 w-px bg-border" />
                <span className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-600 dark:text-rose-400">
                  <AlertCircle className="size-3" />
                  {overdueCount} atrasado{overdueCount > 1 ? "s" : ""}
                </span>
              </>
            )}
          </div>

          {/* Botão Etiquetas */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenTagManager}
            className="h-9 gap-1.5 text-xs font-medium cursor-pointer border-border"
          >
            <Tag className="size-3.5 text-muted-foreground" />
            <span>Etiquetas</span>
          </Button>

          {/* Botão Novo Atendimento */}
          <Button
            type="button"
            size="sm"
            onClick={onOpenCreate}
            className="h-9 gap-1.5 text-xs font-semibold cursor-pointer shadow-2xs"
          >
            <Plus className="size-4" />
            <span>Novo Atendimento</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
