import {
  Inbox,
  Wrench,
  Send,
  CheckCircle2,
  XCircle,
  type LucideIcon,
} from "lucide-react"
import type { AssistenciaTicket, AssistenciaTicketStatus } from "./types"

export interface AssistenciaColumn {
  id: AssistenciaTicketStatus
  label: string
  description: string
  tooltip: string
  dotClassName: string
  badgeClassName: string
  icon: LucideIcon
  emptyTitle: string
  emptyDescription: string
}

export const ASSISTENCIA_COLUMNS: AssistenciaColumn[] = [
  {
    id: "estoque",
    label: "Em estoque",
    description: "Aguardando triagem e diagnóstico",
    tooltip: "Aguardando triagem inicial de entrada",
    dotClassName: "bg-slate-500",
    badgeClassName: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/20",
    icon: Inbox,
    emptyTitle: "Nenhum atendimento em estoque",
    emptyDescription: "Novos itens recebidos aparecerão aqui.",
  },
  {
    id: "bancada",
    label: "Na bancada",
    description: "Em diagnóstico ou reparo ativo",
    tooltip: "Técnico atuando no reparo ou testes",
    dotClassName: "bg-amber-500",
    badgeClassName: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    icon: Wrench,
    emptyTitle: "Bancada livre",
    emptyDescription: "Arraste um atendimento para cá para iniciar o reparo.",
  },
  {
    id: "aguardando_envio",
    label: "Aguardando envio",
    description: "Pronto para expedição ou retirada",
    tooltip: "Reparo concluído, aguardando postagem/retirada",
    dotClassName: "bg-blue-500",
    badgeClassName: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
    icon: Send,
    emptyTitle: "Nenhum item para envio",
    emptyDescription: "Itens finalizados para despacho aparecerão aqui.",
  },
  {
    id: "finalizado",
    label: "Finalizado",
    description: "Atendimento concluído com sucesso",
    tooltip: "Entregue ao cliente ou processo concluído",
    dotClassName: "bg-emerald-500",
    badgeClassName: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
    icon: CheckCircle2,
    emptyTitle: "Nenhum finalizado",
    emptyDescription: "Histórico de atendimentos concluídos com êxito.",
  },
  {
    id: "sucata",
    label: "Sucata",
    description: "Sem possibilidade de reparo ou descarte",
    tooltip: "Item condenado, reaproveitamento de peças ou descarte",
    dotClassName: "bg-rose-500",
    badgeClassName: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    icon: XCircle,
    emptyTitle: "Nenhuma sucata registrada",
    emptyDescription: "Itens sem conserto encaminhados para descarte.",
  },
]

export const COLUMN_META_MAP: Record<AssistenciaTicketStatus, AssistenciaColumn> =
  ASSISTENCIA_COLUMNS.reduce((acc, col) => {
    acc[col.id] = col
    return acc
  }, {} as Record<AssistenciaTicketStatus, AssistenciaColumn>)

export const DEFAULT_TAG_PALETTE = [
  "#10b981", // emerald
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#ef4444", // rose
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#64748b", // slate
]

export function isTicketOverdue(ticket: { due_date?: string | null; status: AssistenciaTicketStatus }): boolean {
  if (!ticket.due_date || ticket.status === "finalizado" || ticket.status === "sucata") {
    return false
  }
  const due = new Date(ticket.due_date)
  if (isNaN(due.getTime())) return false
  const now = new Date()
  return due.getTime() < now.getTime()
}

export function formatTicketDate(value?: string | null): string {
  if (!value) return "Sem prazo"
  const date = new Date(value)
  if (isNaN(date.getTime())) return "Data inválida"
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" })
    .format(date)
    .replace(" de ", " ")
}

export function formatTicketDateTime(value?: string | null): string {
  if (!value) return "Sem data"
  const date = new Date(value)
  if (isNaN(date.getTime())) return "Data inválida"
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(" de ", " ")
}

export function toInputDateTime(value?: string | null): string {
  if (!value) return ""
  const date = new Date(value)
  if (isNaN(date.getTime())) return ""
  // Format to YYYY-MM-DDTHH:mm for datetime-local input
  const pad = (n: number) => String(n).padStart(2, "0")
  const yyyy = date.getFullYear()
  const mm = pad(date.getMonth() + 1)
  const dd = pad(date.getDate())
  const hh = pad(date.getHours())
  const min = pad(date.getMinutes())
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`
}
