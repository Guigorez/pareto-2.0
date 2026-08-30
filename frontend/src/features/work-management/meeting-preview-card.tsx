"use client"

import { useState, useMemo } from "react"
import {
  Calendar as CalendarIcon,
  Clock,
  Link2,
  Bell,
  Video,
  Sparkles,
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
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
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
      <DialogContent className="w-full max-w-[420px] p-0 overflow-hidden border-border bg-card text-foreground rounded-2xl shadow-2xl gap-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{entryData.title}</DialogTitle>
          <DialogDescription>Detalhes da reunião e controle de presença</DialogDescription>
        </DialogHeader>

        {/* 1. TOP HEADER */}
        <div className="p-4 border-b border-border/50 bg-card">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "size-10 rounded-xl flex items-center justify-center shrink-0 shadow-2xs transition-colors",
                  isTeams
                    ? "bg-indigo-600 text-white shadow-indigo-500/20"
                    : isMeet
                    ? "bg-blue-600 text-white shadow-blue-500/20"
                    : "bg-purple-600 text-white shadow-purple-500/20"
                )}
              >
                {isTeams ? (
                  <img src="/logos/microsoft-teams.svg" alt="Teams" className="size-5 brightness-0 invert" />
                ) : isMeet ? (
                  <img src="/logos/google-meet.svg" alt="Meet" className="size-5 brightness-0 invert" />
                ) : (
                  <CalendarIcon className="size-5 text-white" />
                )}
              </div>

              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground truncate leading-tight tracking-tight">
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
                    className="inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-bold text-foreground shadow-2xs ring-1 ring-border/40 uppercase"
                    title={p.name}
                  >
                    {p.name.charAt(0)}
                  </div>
                ))}
                {participants.length > 3 && (
                  <div className="inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[9px] font-bold text-muted-foreground">
                    +{participants.length - 3}
                  </div>
                )}
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => onOpenChange(false)}
                className="size-7 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <ChevronUp className="size-4" />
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
            <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs capitalize font-sans">
              {dateFormatted}
            </div>
          </div>

          {/* Row 2: Time */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Clock className="size-3.5" />
              <span>Horário</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <span className="rounded-lg border border-border/80 bg-muted/30 px-2 py-1 font-semibold text-foreground shadow-2xs">
                {timeRangeText.split(" às ")[0]}
              </span>
              <span className="text-muted-foreground text-[10px]">às</span>
              <span className="rounded-lg border border-border/80 bg-muted/30 px-2 py-1 font-semibold text-foreground shadow-2xs">
                {timeRangeText.split(" às ")[1] || "14:00"}
              </span>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-2.5 py-1 text-xs font-semibold text-foreground shadow-2xs hover:border-primary/50 hover:bg-muted/30 transition-all cursor-pointer group"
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
              <span className="rounded-lg border border-border/80 bg-muted/20 px-2.5 py-1 text-xs text-muted-foreground">
                Presencial / Sem link
              </span>
            )}
          </div>

          {/* Row 4: Notification */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Bell className="size-3.5" />
              <span>Notificação</span>
            </div>
            <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs">
              30 minutos antes
            </div>
          </div>

          {/* Row 5: Recording */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Video className="size-3.5" />
              <span>Gravação</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={cn("text-[11px] font-semibold", recording ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                {recording ? "On" : "Off"}
              </span>
              <Switch
                checked={recording}
                onCheckedChange={setRecording}
                className="scale-85 data-[state=checked]:bg-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Row 6: AI Notetaking */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-muted-foreground font-medium">
              <Sparkles className="size-3.5 text-amber-500" />
              <span>AI Notetaking</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={cn("text-[11px] font-semibold", aiNotetaking ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground")}>
                {aiNotetaking ? "On" : "Off"}
              </span>
              <Switch
                checked={aiNotetaking}
                onCheckedChange={setAiNotetaking}
                className="scale-85 data-[state=checked]:bg-emerald-500 cursor-pointer"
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
              <span className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-muted/40 px-2 py-0.5 text-[11px] font-semibold text-foreground shadow-2xs font-mono">
                {isTeams ? "Microsoft 365" : isMeet ? "Google Workspace" : "Pareto Flow"}
              </span>
              <button
                type="button"
                className="size-5 rounded-md border border-border bg-card hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                title="Adicionar integração"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* 3. PARTICIPANTS */}
        <div className="px-4 py-3 border-t border-border/50 bg-card space-y-2">
          <p className="text-xs font-semibold text-foreground tracking-tight">
            Participantes ({participants.length})
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {participants.map((p, idx) => {
              const isConfirmed = p.status === "confirmed"
              return (
                <div
                  key={p.id || idx}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/30 pl-1 pr-2 py-0.5 text-xs font-medium text-foreground shadow-2xs"
                >
                  <div className="size-4.5 rounded-full bg-primary/15 text-primary flex items-center justify-center text-[9px] font-bold uppercase">
                    {p.name.charAt(0)}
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
            <button
              type="button"
              className="size-6 rounded-full border border-dashed border-border hover:border-primary/50 text-muted-foreground hover:text-primary flex items-center justify-center text-xs cursor-pointer transition-colors shadow-2xs"
              title="Convidar participante"
            >
              <UserPlus className="size-3" />
            </button>
          </div>
        </div>

        {/* 4. DESCRIPTION ACCORDION */}
        <div className="px-4 py-2.5 border-t border-border/50 bg-card">
          <button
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
          </button>
          {isDescriptionExpanded && (
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              {entryData.description || "Alinhamento operacional de prioridades, validação de metas e acompanhamento de métricas do Pareto."}
            </p>
          )}
        </div>

        {/* 5. RSVP FOOTER ("Going?") */}
        <div className="p-3 border-t border-border bg-slate-50/50 dark:bg-muted/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-foreground">Vai participar?</span>
            <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => handleRsvpChange("yes")}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                  rsvpStatus === "yes"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => handleRsvpChange("no")}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                  rsvpStatus === "no"
                    ? "bg-destructive text-destructive-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Não
              </button>
              <button
                type="button"
                onClick={() => handleRsvpChange("maybe")}
                className={cn(
                  "px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                  rsvpStatus === "maybe"
                    ? "bg-amber-500 text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Talvez
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {entryData.meet_url && (
              <Button
                size="sm"
                onClick={() => window.open(entryData.meet_url, "_blank")}
                className={cn(
                  "h-8 px-3 text-xs font-semibold gap-1.5 shadow-2xs cursor-pointer",
                  isTeams
                    ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                    : "bg-primary text-primary-foreground"
                )}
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
              <DropdownMenuContent align="end" className="w-44 text-xs">
                {entryData.meet_url && (
                  <DropdownMenuItem onClick={handleCopyLink} className="gap-2 cursor-pointer">
                    <Copy className="size-3.5 text-muted-foreground" />
                    <span>Copiar link</span>
                  </DropdownMenuItem>
                )}
                {onEdit && (
                  <DropdownMenuItem onClick={() => { onOpenChange(false); onEdit(entry); }} className="gap-2 cursor-pointer">
                    <Edit2 className="size-3.5 text-muted-foreground" />
                    <span>Editar evento</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {onDelete && (
                  <DropdownMenuItem
                    onClick={() => { onOpenChange(false); onDelete(entryData.id); }}
                    className="gap-2 text-destructive focus:text-destructive cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                    <span>Excluir evento</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

      </DialogContent>
    </Dialog>
  )
}
