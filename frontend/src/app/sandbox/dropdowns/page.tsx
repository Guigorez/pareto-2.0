"use client";

import React, { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSearchInput,
  DropdownMenuActionHeader,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuPortal,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Check,
  Mail,
  Video,
  Lock,
  Scissors,
  Copy,
  Files,
  Trash2,
  Info,
  CornerDownLeft,
  X,
  Sparkles,
  Tag,
  CreditCard,
  RotateCcw,
  CheckCircle2,
  MoreHorizontal,
  Calendar,
  ChevronDown,
  History,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TagBadge } from "@/components/ui/tag-badge";

const MOCK_COLORS = [
  { id: "blue", bg: "bg-blue-600 dark:bg-blue-500", active: true },
  { id: "light-blue", bg: "bg-sky-400 dark:bg-sky-300", active: false },
  { id: "sage", bg: "bg-emerald-300 dark:bg-emerald-400", active: false },
  { id: "green", bg: "bg-emerald-600 dark:bg-emerald-500", active: false },
];

export default function DropdownSandboxPage() {
  // State for Mockup 1 (Search input)
  const [searchQuery1, setSearchQuery1] = useState("");
  const [selectedRsvp1, setSelectedRsvp1] = useState<"yes" | "no" | "maybe">("yes");

  // State for Mockup 2 (Input with return key)
  const [inputText2, setInputText2] = useState("Change event color");

  // State for Mockup 3 (Color swatches)
  const [selectedColor3, setSelectedColor3] = useState("blue");

  // State for Period / Week Selector
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(3);
  const weekOptions = [
    { label: "-3 sem", range: "17/08/2026 – 23/08/2026", isCurrent: false },
    { label: "-2 sem", range: "24/08/2026 – 30/08/2026", isCurrent: false },
    { label: "Passada", range: "31/08/2026 – 06/09/2026", isCurrent: false },
    { label: "Atual", range: "07/09/2026 – 13/09/2026", isCurrent: true },
    { label: "+1 sem", range: "14/09/2026 – 20/09/2026", isCurrent: false },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground p-6 sm:p-10 flex flex-col gap-8 max-w-6xl mx-auto">
      {/* ── Cabeçalho ── */}
      <div className="pb-6 border-b border-border">
        <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
          <Sparkles className="size-4" />
          <span>Pareto 3.0 UI Systems</span>
          <span>•</span>
          <span className="text-muted-foreground">Novo Padrão de Dropdown</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight font-display text-foreground">
          Showcase: Menu de Contexto e Dropdown Moderno
        </h1>
        <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
          Implementação fiel dos 3 estados do mockup de referência, adaptados 100% aos tokens semânticos, raios concêntricos, Geist Sans/Mono e atalhos do Pareto.
        </p>
      </div>

      {/* ── SEÇÃO 1: Os 3 Estados do Mockup de Referência (Renderizados lado a lado) ── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-foreground">1. Réplica Visual dos 3 Estados de Referência</h2>
            <p className="text-xs text-muted-foreground">Exibição estática/interativa idêntica à imagem enviada.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* ── CARD 1: Estado A (Ask anything / Search) ── */}
          <div className="flex flex-col items-center">
            <span className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-blue-500" />
              Estado 1: Busca & Pergunta
            </span>
            <div className="w-full max-w-[270px] bg-popover/95 backdrop-blur-md border border-border/80 text-popover-foreground rounded-2xl shadow-2xl shadow-black/8 dark:shadow-black/40 p-1.5 flex flex-col">
              <DropdownMenuSearchInput
                placeholder="Ask anything..."
                value={searchQuery1}
                onChange={(e) => setSearchQuery1(e.target.value)}
                autoFocus={false}
              />

              <div className="flex flex-col gap-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedRsvp1("yes")}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors text-left cursor-pointer",
                    selectedRsvp1 === "yes"
                      ? "bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 font-semibold"
                      : "text-foreground/90 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Check className="size-3.5 text-blue-600 dark:text-blue-400 stroke-[2.25]" />
                    <span>Yes</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘Y</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRsvp1("no")}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors text-left cursor-pointer pl-8",
                    selectedRsvp1 === "no"
                      ? "bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 font-semibold"
                      : "text-foreground/90 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <span>No</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘N</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRsvp1("maybe")}
                  className={cn(
                    "flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors text-left cursor-pointer pl-8",
                    selectedRsvp1 === "maybe"
                      ? "bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400 font-semibold"
                      : "text-foreground/90 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <span>Maybe</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘M</span>
                </button>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 hover:bg-muted/70 transition-colors text-left cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Mail className="size-3.5 text-muted-foreground/80" />
                    <span>Email participant</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘E</span>
                </button>
                <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 hover:bg-muted/70 transition-colors text-left cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Video className="size-3.5 text-muted-foreground/80" />
                    <span>Join Google Meet</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘J</span>
                </button>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-muted-foreground/50 select-none">
                <div className="flex items-center gap-2">
                  <Lock className="size-3.5 text-muted-foreground/50" />
                  <span>Lock event</span>
                </div>
                <Info className="size-3.5 text-muted-foreground/40" />
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 hover:bg-muted/70 transition-colors text-left cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Scissors className="size-3.5 text-muted-foreground/80" />
                    <span>Cut</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘X</span>
                </button>
                <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 hover:bg-muted/70 transition-colors text-left cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Copy className="size-3.5 text-muted-foreground/80" />
                    <span>Copy</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘C</span>
                </button>
                <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 hover:bg-muted/70 transition-colors text-left cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Files className="size-3.5 text-muted-foreground/80" />
                    <span>Duplicate</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘D</span>
                </button>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <button type="button" className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 dark:hover:bg-rose-500/20 transition-colors text-left cursor-pointer">
                <div className="flex items-center gap-2">
                  <Trash2 className="size-3.5" />
                  <span>Delete</span>
                </div>
                <span className="text-[10px] font-mono text-rose-500/70 tracking-tight">⌫</span>
              </button>
            </div>
          </div>

          {/* ── CARD 2: Estado B (Digitação Ativa com tecla ↵) ── */}
          <div className="flex flex-col items-center">
            <span className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-500" />
              Estado 2: Edição Inline (Return ↵)
            </span>
            <div className="w-full max-w-[270px] bg-popover/95 backdrop-blur-md border border-border/80 text-popover-foreground rounded-2xl shadow-2xl shadow-black/8 dark:shadow-black/40 p-1.5 flex flex-col">
              <DropdownMenuSearchInput
                value={inputText2}
                onChange={(e) => setInputText2(e.target.value)}
                action={
                  <span className="text-[10px] font-mono text-muted-foreground/60 border border-border/70 rounded px-1 py-0.5 flex items-center">
                    <CornerDownLeft className="size-2.5" />
                  </span>
                }
                autoFocus={false}
              />

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <div className="flex items-center gap-2">
                    <Check className="size-3.5 text-blue-600 dark:text-blue-400 stroke-[2.25]" />
                    <span>Yes</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘Y</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 pl-8">
                  <span>No</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘N</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 pl-8">
                  <span>Maybe</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘M</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Mail className="size-3.5 text-muted-foreground/80" />
                    <span>Email participant</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘E</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Video className="size-3.5 text-muted-foreground/80" />
                    <span>Join Google Meet</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘J</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-muted-foreground/50 select-none">
                <div className="flex items-center gap-2">
                  <Lock className="size-3.5 text-muted-foreground/50" />
                  <span>Lock event</span>
                </div>
                <Info className="size-3.5 text-muted-foreground/40" />
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Scissors className="size-3.5 text-muted-foreground/80" />
                    <span>Cut</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘X</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Copy className="size-3.5 text-muted-foreground/80" />
                    <span>Copy</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘C</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Files className="size-3.5 text-muted-foreground/80" />
                    <span>Duplicate</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘D</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-rose-600 dark:text-rose-400">
                <div className="flex items-center gap-2">
                  <Trash2 className="size-3.5" />
                  <span>Delete</span>
                </div>
                <span className="text-[10px] font-mono text-rose-500/70 tracking-tight">⌫</span>
              </div>
            </div>
          </div>

          {/* ── CARD 3: Estado C (Paleta de Cores com ✕ | 🟦 🟦 🟩 🟩) ── */}
          <div className="flex flex-col items-center">
            <span className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-violet-500" />
              Estado 3: Paleta de Cores
            </span>
            <div className="w-full max-w-[270px] bg-popover/95 backdrop-blur-md border border-border/80 text-popover-foreground rounded-2xl shadow-2xl shadow-black/8 dark:shadow-black/40 p-1.5 flex flex-col">
              <DropdownMenuActionHeader>
                <button type="button" className="text-muted-foreground hover:text-foreground cursor-pointer">
                  <X className="size-3.5" />
                </button>
                <div className="h-3.5 w-px bg-border/70 mx-1" />
                <div className="flex items-center gap-1.5 ml-auto">
                  {MOCK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedColor3(c.id)}
                      className={cn(
                        "size-4 rounded-sm flex items-center justify-center transition-all cursor-pointer",
                        c.bg,
                        selectedColor3 === c.id ? "ring-2 ring-primary ring-offset-1 scale-105" : "hover:opacity-80"
                      )}
                    >
                      {selectedColor3 === c.id && <Check className="size-2.5 text-white stroke-[3]" />}
                    </button>
                  ))}
                </div>
              </DropdownMenuActionHeader>

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-semibold bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
                  <div className="flex items-center gap-2">
                    <Check className="size-3.5 text-blue-600 dark:text-blue-400 stroke-[2.25]" />
                    <span>Yes</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘Y</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 pl-8">
                  <span>No</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘N</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90 pl-8">
                  <span>Maybe</span>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘M</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Mail className="size-3.5 text-muted-foreground/80" />
                    <span>Email participant</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘E</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Video className="size-3.5 text-muted-foreground/80" />
                    <span>Join Google Meet</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘J</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-muted-foreground/50 select-none">
                <div className="flex items-center gap-2">
                  <Lock className="size-3.5 text-muted-foreground/50" />
                  <span>Lock event</span>
                </div>
                <Info className="size-3.5 text-muted-foreground/40" />
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Scissors className="size-3.5 text-muted-foreground/80" />
                    <span>Cut</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘X</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Copy className="size-3.5 text-muted-foreground/80" />
                    <span>Copy</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘C</span>
                </div>
                <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-foreground/90">
                  <div className="flex items-center gap-2">
                    <Files className="size-3.5 text-muted-foreground/80" />
                    <span>Duplicate</span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground/60 tracking-tight">⌘D</span>
                </div>
              </div>

              <div className="h-px bg-border/60 -mx-1.5 my-1.5" />

              <div className="flex items-center justify-between w-full px-2.5 py-1.5 rounded-lg text-[13px] font-medium text-rose-600 dark:text-rose-400">
                <div className="flex items-center gap-2">
                  <Trash2 className="size-3.5" />
                  <span>Delete</span>
                </div>
                <span className="text-[10px] font-mono text-rose-500/70 tracking-tight">⌫</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SEÇÃO 2: Demonstração Interativa com Gatilho Radix Real ── */}
      <div className="p-6 rounded-2xl border border-border bg-card shadow-xs mt-4">
        <h2 className="text-base font-bold text-foreground mb-1">2. Teste Interativo com Gatilhos Reais</h2>
        <p className="text-xs text-muted-foreground mb-6">
          Clique nos botões abaixo para ver os dropdowns abrindo dinamicamente como overlays reais com suporte a foco, navegação por teclado e animações.
        </p>

        <div className="flex flex-wrap items-center gap-4">
          {/* Dropdown 1: Menu de Ações de Linha Financeira */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 cursor-pointer shadow-xs">
                <MoreHorizontal className="size-4" />
                <span>Menu de Ações (Financeiro)</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-64">
              <DropdownMenuSearchInput placeholder="Buscar ação no lançamento..." autoFocus />
              
              <DropdownMenuItem onClick={() => {}} className="gap-2">
                <CheckCircle2 className="size-4 text-emerald-600" />
                <span>Marcar como Liquidado</span>
                <DropdownMenuShortcut>⌘L</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => {}} className="gap-2">
                <RotateCcw className="size-4 text-amber-600" />
                <span>Estornar para Pendente</span>
                <DropdownMenuShortcut>⌘E</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem onClick={() => {}} className="gap-2">
                <CreditCard className="size-4 text-primary" />
                <span>Ver Detalhes do Pagamento</span>
                <DropdownMenuShortcut>⌘D</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem onClick={() => {}} className="gap-2">
                <Copy className="size-4" />
                <span>Duplicar Lançamento</span>
                <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem variant="destructive" onClick={() => {}} className="gap-2">
                <Trash2 className="size-4" />
                <span>Excluir Lançamento</span>
                <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Dropdown 2: Seletor Rápido de Status */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="gap-2 cursor-pointer shadow-xs">
                <Tag className="size-4 text-blue-600" />
                <span>Seletor de Decisão ADS</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuActionHeader>
                <span className="font-semibold text-muted-foreground">Decisão ADS</span>
                <div className="flex items-center gap-1">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  <span className="size-2.5 rounded-full bg-blue-500" />
                  <span className="size-2.5 rounded-full bg-purple-500" />
                  <span className="size-2.5 rounded-full bg-rose-500" />
                </div>
              </DropdownMenuActionHeader>

              <DropdownMenuItem selected className="gap-2">
                <Check className="size-3.5 text-foreground stroke-[2.5]" />
                <TagBadge color="#10b981" className="px-2">Escalar</TagBadge>
                <DropdownMenuShortcut>⌘1</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem className="gap-2">
                <span className="w-3.5" />
                <TagBadge color="#3b82f6" className="px-2">Aumentar</TagBadge>
                <DropdownMenuShortcut>⌘2</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem className="gap-2">
                <span className="w-3.5" />
                <TagBadge color="#8b5cf6" className="px-2">Manter</TagBadge>
                <DropdownMenuShortcut>⌘3</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuItem className="gap-2">
                <span className="w-3.5" />
                <TagBadge color="#f43f5e" className="px-2">Pausar</TagBadge>
                <DropdownMenuShortcut>⌘4</DropdownMenuShortcut>
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem variant="destructive" className="gap-2">
                <Trash2 className="size-4" />
                <span>Remover Decisão</span>
                <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Dropdown 3: Seletor de Semanas / Período (Ads Astryx) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className={cn(
                  "gap-2 cursor-pointer shadow-xs font-mono text-xs tabular-nums",
                  weekOptions[selectedWeekIndex].isCurrent
                    ? "border-border text-foreground hover:bg-muted/40"
                    : "bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200 hover:bg-amber-500/15"
                )}
              >
                <Calendar className="size-4 text-muted-foreground shrink-0" />
                <span className="font-semibold">{weekOptions[selectedWeekIndex].range}</span>
                {weekOptions[selectedWeekIndex].isCurrent ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-sans font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Atual
                  </span>
                ) : (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-sans font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                    Histórico
                  </span>
                )}
                <ChevronDown className="size-3.5 text-muted-foreground ml-0.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[320px] p-1.5">
              <DropdownMenuActionHeader className="px-2 py-1.5 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground flex items-center justify-between border-b border-border/60 mb-1">
                <span className="flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-primary" />
                  Período de Análise
                </span>
                {!weekOptions[selectedWeekIndex].isCurrent && (
                  <button
                    type="button"
                    onClick={() => setSelectedWeekIndex(3)}
                    className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer normal-case tracking-normal"
                  >
                    <RotateCcw className="size-3" />
                    Ir para Atual
                  </button>
                )}
              </DropdownMenuActionHeader>

              <div className="space-y-0.5">
                {weekOptions.map((opt, idx) => {
                  const isSelected = selectedWeekIndex === idx;
                  return (
                    <DropdownMenuItem
                      key={idx}
                      onClick={() => setSelectedWeekIndex(idx)}
                      data-selected={isSelected}
                      className={cn(
                        "flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors font-mono text-xs tabular-nums",
                        isSelected
                          ? "bg-muted text-foreground font-semibold"
                          : "text-foreground hover:bg-muted/50"
                      )}
                    >
                      <span className="font-medium text-foreground tracking-tight">
                        {opt.range}
                      </span>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={cn(
                            "inline-flex items-center justify-center text-[10px] font-sans font-medium px-1.5 py-0.5 rounded",
                            opt.isCurrent
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                              : "bg-muted text-muted-foreground border border-border/60"
                          )}
                        >
                          {opt.label}
                        </span>
                      </div>
                    </DropdownMenuItem>
                  );
                })}
              </div>

              <DropdownMenuSeparator className="my-1.5" />

              <DropdownMenuSub>
                <DropdownMenuSubTrigger className="gap-2 text-xs py-2 px-2.5 font-sans">
                  <History className="size-3.5 text-muted-foreground shrink-0" />
                  <span className="flex-1 text-left font-medium">Histórico Completo</span>
                </DropdownMenuSubTrigger>
                <DropdownMenuPortal>
                  <DropdownMenuSubContent className="w-40 p-1">
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className="text-xs py-1.5 font-mono">
                        2026
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent className="w-56 p-1">
                          <DropdownMenuItem onClick={() => {}} className="text-xs font-mono">
                            03/08/2026 – 09/08/2026
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => {}} className="text-xs font-mono">
                            27/07/2026 – 02/08/2026
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => {}} className="text-xs font-mono">
                            20/07/2026 – 26/07/2026
                          </DropdownMenuItem>
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger className="text-xs py-1.5 font-mono">
                        2025
                      </DropdownMenuSubTrigger>
                      <DropdownMenuPortal>
                        <DropdownMenuSubContent className="w-56 p-1">
                          <DropdownMenuItem onClick={() => {}} className="text-xs font-mono">
                            22/12/2025 – 28/12/2025
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => {}} className="text-xs font-mono">
                            15/12/2025 – 21/12/2025
                          </DropdownMenuItem>
                        </DropdownMenuSubContent>
                      </DropdownMenuPortal>
                    </DropdownMenuSub>
                  </DropdownMenuSubContent>
                </DropdownMenuPortal>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
