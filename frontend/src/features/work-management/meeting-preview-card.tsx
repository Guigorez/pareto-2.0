"use client"

import { useState, useMemo } from "react"
import {
  Calendar as CalendarIcon,
  Clock,
  Link2,
  Bell,
  Bot,
  Video,
  Layers,
  ChevronDown,
  ChevronUp,
  Check,
  HelpCircle,
  X,
  Copy,
  ExternalLink,
  MoreVertical,
  Edit2,
  Trash2,
  Share2,
  UserPlus
} from "lucide-react"
import { format, parseISO, isToday, isTomorrow, differenceInMinutes } from "date-fns"
import { ptBR } from "date-fns/locale"
import { toast } from "sonner"

import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { BareButton, Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { StatusBadge } from "@/components/ui/status-badge"
import { Switch } from "@/components/ui/switch"
import { SegmentedControl } from "@/components/ui/segmented-control"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import type { CalendarEntry, CalendarParticipant } from "./calendar-types"

interface MeetingPreviewCardProps {
  entry: CalendarEntry | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit?: (entry: CalendarEntry) => void
  onDelete?: (entryId: string) => void
}

const EMPTY_CALENDAR_ENTRY: CalendarEntry = {
  id: "",
  source: "event",
  title: "",
  start_at: "",
  end_at: "",
  all_day: false,
}

export function MeetingPreviewCard({
  entry,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: MeetingPreviewCardProps) {
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(true)
  const [recording, setRecording] = useState(true)
  const [aiNotetaking, setAiNotetaking] = useState(true)
  const [rsvpStatus, setRsvpStatus] = useState<"yes" | "no" | "maybe">("yes")

  const entryData = entry ?? EMPTY_CALENDAR_ENTRY

  const isTeams = entryData.platform === "microsoft_teams" || entryData.meet_url?.includes("teams")
  const isMeet = entryData.platform === "google_meet" || entryData.meet_url?.includes("meet.google")

  // Relative header time
  const headerTimeText = useMemo(() => {
    try {
      const start = parseISO(entryData.start_at)
      const timeStr = format(start, "HH:mm")
      if (isToday(start)) return "Hoje, " + timeStr
      if (isTomorrow(start)) return "Amanhã, " + timeStr
      return format(start, "dd 'de' MMM", { locale: ptBR }) + ", " + timeStr
    } catch {
      return entryData.start_at
    }
  }, [entryData.start_at])

  // Full date text
  const dateFormatted = useMemo(() => {
    try {
      const start = parseISO(entryData.start_at)
      return format(start, "EEEE, dd MMM yyyy", { locale: ptBR })
    } catch {
      return entryData.start_at
    }
  }, [entryData.start_at])

  // Time & Duration
  const { timeRangeText, durationText } = useMemo(() => {
    try {
      const start = parseISO(entryData.start_at)
      const end = parseISO(entryData.end_at)
      const startStr = format(start, "HH:mm")
      const endStr = format(end, "HH:mm")
      const diffMin = Math.max(0, differenceInMinutes(end, start))

      let dur = diffMin + "m"
      if (diffMin >= 60) {
        const hours = Math.floor(diffMin / 60)
        const mins = diffMin % 60
        dur = mins > 0 ? hours + "h " + mins + "m" : hours + "h"
      }

      return {
        timeRangeText: startStr + " às " + endStr,
        durationText: dur,
        startStr,
        endStr,
      }
    } catch {
      return { timeRangeText: "Horário flexível", durationText: "30m", startStr: "00:00", endStr: "00:00" }
    }
  }, [entryData.start_at, entryData.end_at])

  // Sample or actual participants
  const participants: CalendarParticipant[] = useMemo(() => {
    if (entryData.participants && entryData.participants.length > 0) {
      return entryData.participants
    }
    return [
      { id: "1", name: "Clara Mendes", status: "confirmed" },
      { id: "2", name: "Guilherme Rezende", status: "confirmed" },
      { id: "3", name: "Equipe Pareto", status: "pending" },
    ]
  }, [entryData.participants])

  const handleCopyLink = () => {
    if (entryData.meet_url) {
      navigator.clipboard.writeText(entryData.meet_url)
      toast.success("Link da reunião copiado!")
    } else {
      toast.info("Nenhum link de sala disponível.")
    }
  }

  const handleRsvpChange = (status: "yes" | "no" | "maybe") => {
    setRsvpStatus(status)
    if (status === "yes") toast.success("Presença confirmada no evento!")
    if (status === "no") toast.info("Você recusou este convite.")
    if (status === "maybe") toast.info("Resposta marcada como Talvez.")
  }

  if (!entry) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="w-full sm:max-w-md p-0 overflow-hidden border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#131316] text-foreground rounded-2xl shadow-2xl gap-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{entryData.title}</DialogTitle>
          <DialogDescription>Detalhes da reunião e controle de presença</DialogDescription>
        </DialogHeader>

        {/* 1. TOP HEADER */}
        <div className="p-4 border-b border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-[#131316]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "size-10 rounded-xl flex items-center justify-center shrink-0 border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] transition-colors",
                  isTeams && "border-indigo-500/30 bg-indigo-500/10",
                  isMeet && "border-blue-500/30 bg-blue-500/10",
                )}
              >
                {isTeams ? (
                  <img src="/logos/microsoft-teams.svg" alt="Teams" className="size-5 object-contain" />
                ) : isMeet ? (
                  <img src="/logos/google-meet.svg" alt="Meet" className="size-5 object-contain" />
                ) : (
                  <CalendarIcon className="size-5 text-muted-foreground" />
                )}
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground truncate leading-tight tracking-tight">
                  {entryData.title}
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5 capitalize">
                  {headerTimeText}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center -space-x-2 overflow-hidden py-1">
                {participants.slice(0, 3).map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="inline-flex size-6 items-center justify-center rounded-full ring-2 ring-white dark:ring-[#131316] bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold text-foreground"
                    title={p.name}
                  >
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                ))}
                {participants.length > 3 && (
                  <div className="inline-flex size-6 items-center justify-center rounded-full ring-2 ring-white dark:ring-[#131316] bg-zinc-100 dark:bg-zinc-800 text-[10px] font-semibold font-mono tabular-nums text-muted-foreground">
                    +{participants.length - 3}
                  </div>
                )}
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => onOpenChange(false)}
                className="size-7 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Fechar"
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* 2. METADATA ROWS */}
        <div className="p-4 space-y-2.5 text-xs">
          {/* Row 1: Date */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <CalendarIcon className="size-3.5" />
              <span>Data</span>
            </div>
            <Badge variant="outline" size="default" className="capitalize">
              {dateFormatted}
            </Badge>
          </div>

          {/* Row 2: Time */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Clock className="size-3.5" />
              <span>Horário</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <Badge variant="outline" size="default" className="font-mono">
                {timeRangeText.split(" às ")[0]}
              </Badge>
              <span className="text-muted-foreground text-[10px]">às</span>
              <Badge variant="outline" size="default" className="font-mono">
                {timeRangeText.split(" às ")[1] || "14:00"}
              </Badge>
              <span className="text-muted-foreground text-[11px] font-sans">
                ({durationText})
              </span>
            </div>
          </div>

          {/* Row 3: Link */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Link2 className="size-3.5" />
              <span>Link da Sala</span>
            </div>
            {entryData.meet_url ? (
              <a
                href={entryData.meet_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer group"
              >
                {isTeams ? (
                  <img src="/logos/microsoft-teams.svg" alt="Teams" className="size-3.5" />
                ) : isMeet ? (
                  <img src="/logos/google-meet.svg" alt="Meet" className="size-3.5" />
                ) : (
                  <Video className="size-3.5 text-primary" />
                )}
                <span>{isTeams ? "Microsoft Teams" : isMeet ? "Google Meet" : "Entrar na Chamada"}</span>
                <ExternalLink className="size-3 text-muted-foreground group-hover:text-foreground transition-colors" />
              </a>
            ) : (
              <Badge variant="secondary" size="default">
                Presencial / Sem link
              </Badge>
            )}
          </div>

          {/* Row 4: Notification */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Bell className="size-3.5" />
              <span>Notificação</span>
            </div>
            <Badge variant="outline" size="default">
              30 minutos antes
            </Badge>
          </div>

          {/* Row 5: Recording */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Video className="size-3.5" />
              <span>Gravação</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={recording ? "active" : "inactive"} size="xs">
                {recording ? "On" : "Off"}
              </StatusBadge>
              <Switch
                size="sm"
                checked={recording}
                onCheckedChange={setRecording}
              />
            </div>
          </div>

          {/* Row 6: AI Notetaking */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Bot className="size-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>AI Notetaking</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={aiNotetaking ? "active" : "inactive"} size="xs">
                {aiNotetaking ? "On" : "Off"}
              </StatusBadge>
              <Switch
                size="sm"
                checked={aiNotetaking}
                onCheckedChange={setAiNotetaking}
              />
            </div>
          </div>

          {/* Row 7: Integrations */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Layers className="size-3.5" />
              <span>Integração</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="secondary" size="sm" className="font-mono">
                {isTeams ? "Microsoft 365" : isMeet ? "Google Workspace" : "Pareto Flow"}
              </Badge>
              <BareButton
                type="button"
                className="size-5 rounded-md border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
                title="Adicionar integração"
              >
                +
              </BareButton>
            </div>
          </div>
        </div>

        {/* 3. PARTICIPANTS */}
        <div className="px-4 py-3 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-[#131316] space-y-2">
          <p className="text-xs font-semibold text-foreground tracking-tight">
            Participantes ({participants.length})
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {participants.map((p, idx) => {
              const isConfirmed = p.status === "confirmed"
              return (
                <div
                  key={p.id || idx}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#18181b] pl-1 pr-2 py-0.5 text-xs font-medium text-foreground"
                >
                  <div className="size-4.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-[9px] font-semibold">
                    {p.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-[11px] truncate max-w-[100px]">{p.name}</span>
                  {isConfirmed ? (
                    <Check className="size-3 text-emerald-500 stroke-[2.5]" />
                  ) : (
                    <HelpCircle className="size-3 text-muted-foreground" />
                  )}
                </div>
              )
            })}
            <BareButton
              type="button"
              className="size-6 rounded-full border border-dashed border-zinc-200/80 dark:border-zinc-800/80 hover:border-primary/50 text-muted-foreground hover:text-primary flex items-center justify-center text-xs cursor-pointer transition-colors"
              title="Convidar participante"
            >
              <UserPlus className="size-3" />
            </BareButton>
          </div>
        </div>

        {/* 4. DESCRIPTION ACCORDION */}
        <div className="px-4 py-2.5 border-t border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-[#131316]">
          <BareButton
            type="button"
            onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
            className="flex items-center justify-between w-full text-xs font-semibold text-foreground hover:text-primary cursor-pointer select-none"
          >
            <span>Pauta & Descrição</span>
            {isDescriptionExpanded ? (
              <ChevronUp className="size-3.5 text-muted-foreground" />
            ) : (
              <ChevronDown className="size-3.5 text-muted-foreground" />
            )}
          </BareButton>
          {isDescriptionExpanded && (
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              {entryData.description || "Alinhamento operacional de prioridades, validação de metas e acompanhamento de métricas do Pareto."}
            </p>
          )}
        </div>

        {/* 5. RSVP FOOTER ("Going?") */}
        <div className="p-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50 dark:bg-[#18181b] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">Vai participar?</span>
            <SegmentedControl<"yes" | "no" | "maybe">
              size="xs"
              aria-label="Confirmação de participação"
              value={rsvpStatus}
              onChange={handleRsvpChange}
              items={[
                {
                  id: "yes",
                  label: "Sim",
                  selectedClassName: "text-emerald-700 dark:text-emerald-300",
                  indicatorClassName: "bg-emerald-500/10 dark:bg-emerald-500/15 ring-emerald-500/25 dark:ring-emerald-500/30 shadow-none",
                },
                {
                  id: "no",
                  label: "Não",
                  selectedClassName: "text-rose-700 dark:text-rose-300",
                  indicatorClassName: "bg-rose-500/10 dark:bg-rose-500/15 ring-rose-500/25 dark:ring-rose-500/30 shadow-none",
                },
                {
                  id: "maybe",
                  label: "Talvez",
                  selectedClassName: "text-amber-700 dark:text-amber-300",
                  indicatorClassName: "bg-amber-500/10 dark:bg-amber-500/15 ring-amber-500/25 dark:ring-amber-500/30 shadow-none",
                },
              ]}
            />
          </div>

          <div className="flex items-center gap-1">
            {entryData.meet_url && (
              <Button
                size="sm"
                onClick={() => window.open(entryData.meet_url, "_blank")}
                className="h-8 px-3 text-xs font-semibold gap-1.5 cursor-pointer"
              >
                <Video className="size-3.5" />
                <span>Entrar</span>
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <MoreVertical className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {entryData.meet_url && (
                  <DropdownMenuItem onClick={handleCopyLink}>
                    <Copy className="size-3.5" />
                    <span>Copiar link</span>
                  </DropdownMenuItem>
                )}
                {onEdit && (
                  <DropdownMenuItem onClick={() => { onOpenChange(false); onEdit(entry); }}>
                    <Edit2 className="size-3.5" />
                    <span>Editar evento</span>
                  </DropdownMenuItem>
                )}
                {onDelete && (
                  <>
                    {(entryData.meet_url || onEdit) && <DropdownMenuSeparator />}
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => { onOpenChange(false); onDelete(entryData.id); }}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Excluir evento</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

      </DialogContent>
    </Dialog>
  )
}
