"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { 
  Sparkles, 
  ChevronDown, 
  Package, 
  RefreshCw, 
  TrendingUp, 
  BarChart3, 
  Layers, 
  History,
  ArrowUpRight,
  Plus,
  Boxes,
  GripVertical,
  Eye,
  SlidersHorizontal,
  Search,
  Command,
  Wallet,
  Building,
  Store,
  ChevronRight
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent, UnderlineTabs } from "@/components/ui/tabs";
import { NumberTicker } from "@/components/ui/number-ticker";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { PageShell } from "@/components/layout/page/PageShell";
import { PageHeader } from "@/components/layout/page/PageHeader";
import { cn } from "@/lib/utils";

export default function AnimacoesSandboxPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmenuOpen, setIsSubmenuOpen] = useState(true);
  const [activeUnderlineTab, setActiveUnderlineTab] = useState("visao-geral");
  const [faturamento, setFaturamento] = useState(482190);
  const [pedidos, setPedidos] = useState(3421);
  const [margem, setMargem] = useState(38.4);

  // Propostas de Ataques (8, 9, 10, 11)
  const [useBlurBackdrop, setUseBlurBackdrop] = useState(false);
  const [saldoBancario, setSaldoBancario] = useState(325800);
  const [aReceber, setAReceber] = useState(148200);
  const [aPagar, setAPagar] = useState(89450);
  const [valorEstoque, setValorEstoque] = useState(840200);

  // Propostas de Novos Ataques (12, 13, 14, 15)
  const [segmentedPeriod, setSegmentedPeriod] = useState("7d");
  const [expandedRowId, setExpandedRowId] = useState<string | null>("sku-1");
  const [activeCommandIdx, setActiveCommandIdx] = useState(0);
  const [selectedBank, setSelectedBank] = useState<"consolidado" | "itau" | "santander" | "bradesco">("consolidado");

  return (
    <PageShell>
      <PageHeader
        title="Laboratório de Animações"
        subtitle="Visualização e teste isolado das animações e micro-interações do sistema"
      />

      <div className="space-y-8 max-w-5xl mx-auto pb-12">
        
        {/* ── 1. SKELETON SHIMMER ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-border/60 pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                1. Skeleton com Efeito Shimmer (Novo vs Antigo)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Feixe de luz dinâmico em gradiente linear deslizando suavemente pela superfície.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsLoading(!isLoading)}
              className="h-8 gap-2 text-xs"
            >
              <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")} />
              <span>{isLoading ? "Alternar para Dados Reais" : "Alternar para Carregando"}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Antes: Pulse comum */}
            <div className="border border-border/80 rounded-lg p-4 bg-muted/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Antes (Pulse Básico)
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                  estático
                </span>
              </div>
              <div className="space-y-2.5">
                <div className="h-4 w-3/4 rounded bg-accent animate-pulse" />
                <div className="h-8 w-full rounded-md bg-accent animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-accent animate-pulse" />
              </div>
            </div>

            {/* Agora: Shimmer novo */}
            <div className="border border-emerald-500/30 rounded-lg p-4 bg-muted/10 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Agora (Shimmer Dinâmico)
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-mono font-bold">
                  com feixe de luz
                </span>
              </div>
              <div className="space-y-2.5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          </div>

          {/* Demonstração em Card de KPI Real */}
          <div className="pt-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Demonstração em Grid de KPIs
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { title: "Faturamento Total", val: "R$ 482.190,00", sub: "vs. R$ 412.000 (mês anterior)" },
                { title: "Pedidos Faturados", val: "3.421 ped.", sub: "Média: 114 ped./dia" },
                { title: "Margem de Contribuição", val: "38,4%", sub: "+2.1 p.p. vs meta" },
              ].map((kpi, i) => (
                <div key={i} className="bg-card border border-border rounded-lg p-4 shadow-2xs space-y-2">
                  <div className="flex justify-between items-center">
                    {isLoading ? (
                      <Skeleton className="h-3.5 w-24" />
                    ) : (
                      <span className="text-xs font-medium text-muted-foreground">{kpi.title}</span>
                    )}
                    {isLoading ? (
                      <Skeleton className="h-4 w-12 rounded-full" />
                    ) : (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                        +12.4%
                      </span>
                    )}
                  </div>
                  {isLoading ? (
                    <Skeleton className="h-7 w-36 my-1" />
                  ) : (
                    <div className="text-xl font-bold font-display tabular-nums">{kpi.val}</div>
                  )}
                  {isLoading ? (
                    <Skeleton className="h-3 w-44" />
                  ) : (
                    <p className="text-[11px] font-mono text-muted-foreground">{kpi.sub}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── 2. SIDEBAR SUBMENU ACCORDION ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              2. Acordeão de Submenu da Sidebar (CSS Grid 0fr ➔ 1fr)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Expansão fluida de altura sem salto seco e sem travamento de layout.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 p-4 bg-muted/10 rounded-lg border border-border/60">
            <div className="w-full sm:w-64 bg-card border border-border rounded-xl p-3 shadow-sm">
              <button
                type="button"
                onClick={() => setIsSubmenuOpen(!isSubmenuOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-muted/40 hover:bg-muted text-foreground transition-colors cursor-pointer text-xs font-semibold"
              >
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-blue-500" />
                  <span>Módulo de Compras</span>
                </div>
                <ChevronDown
                  className={cn(
                    "w-3.5 h-3.5 text-muted-foreground transition-transform duration-250 ease-out",
                    isSubmenuOpen ? "rotate-180" : "rotate-0"
                  )}
                />
              </button>

              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
                  isSubmenuOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
                )}
              >
                <div className="overflow-hidden">
                  <ul
                    className={cn(
                      "mt-1 flex flex-col gap-0.5 ml-4 pl-3 border-l border-border/60 py-1 text-xs transition-transform duration-250 ease-out",
                      isSubmenuOpen ? "translate-y-0" : "-translate-y-1.5"
                    )}
                  >
                    <li className="px-2 py-1 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                      Planejamento de Demanda
                    </li>
                    <li className="px-2 py-1 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                      Pesquisa & Importação
                    </li>
                    <li className="px-2 py-1 rounded hover:bg-muted/60 text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                      Catálogo de Produtos
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="text-xs space-y-1.5 flex-1">
              <div className="font-bold text-foreground">Como funciona a mecânica:</div>
              <p className="text-muted-foreground leading-relaxed">
                Ao clicar, o contêiner alterna entre <code className="font-mono bg-muted px-1 rounded">grid-rows-[0fr]</code> e <code className="font-mono bg-muted px-1 rounded">grid-rows-[1fr]</code> com <code className="font-mono bg-muted px-1 rounded">duration-200 ease-out</code>. A GPU interpola a transição de altura sem precisar calcular pixels estáticos em JavaScript.
              </p>
            </div>
          </div>
        </section>

        {/* ── 3. SPIN SLOW ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              3. Token Animate-Spin-Slow (8s Linear Infinite)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Utilizado para ícones de assistência preditiva e inteligência de IA sem agressividade visual.
            </p>
          </div>

          <div className="flex items-center gap-4 p-4 bg-muted/10 rounded-lg border border-border/60">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-amber-500 animate-spin-slow" />
            </div>
            <div className="text-xs space-y-1">
              <div className="font-bold text-foreground">Sparkles de IA com Rotação Hipnótica</div>
              <p className="text-muted-foreground text-[11px] leading-relaxed">
                Em vez do giro rápido de 1 segundo do <code className="font-mono bg-muted px-1 rounded">animate-spin</code> (que indica espera/carregamento bloqueante), o <code className="font-mono bg-muted px-1 rounded">animate-spin-slow</code> de 8 segundos transmite vida e inteligência contínua em segundo plano.
              </p>
            </div>
          </div>
        </section>

        {/* ── 4. TRANSIÇÃO SUAVE DE ABAS (TABS) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              4. Transição Suave de Abas (TabsContent Fade)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Ao trocar de aba, o conteúdo esmaece suavemente em 200ms em vez de dar uma piscada dura.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60">
            <Tabs defaultValue="visao-geral" className="w-full">
              <TabsList variant="pills" className="mb-4">
                <TabsTrigger value="visao-geral">Visão Geral</TabsTrigger>
                <TabsTrigger value="kanban">Quadro Kanban</TabsTrigger>
                <TabsTrigger value="metricas">Métricas Avançadas</TabsTrigger>
              </TabsList>

              <TabsContent value="visao-geral" className="p-4 rounded-lg border border-border bg-card shadow-2xs">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-1">Aba: Visão Geral</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Conteúdo da primeira aba entrando com <code className="font-mono bg-muted px-1 rounded">animate-in fade-in-50 duration-200</code>. Repare como a transição é limpa e sem travamento.
                </p>
              </TabsContent>

              <TabsContent value="kanban" className="p-4 rounded-lg border border-border bg-card shadow-2xs">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-1">Aba: Quadro Kanban</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Conteúdo da segunda aba alternado organicamente. A troca de visões agora parece uma transição de aplicativo nativo.
                </p>
              </TabsContent>

              <TabsContent value="metricas" className="p-4 rounded-lg border border-border bg-card shadow-2xs">
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-1">Aba: Métricas Avançadas</h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Terceira aba com renderização vetorial suave. Zero flashes em branco ou saltos de layout.
                </p>
              </TabsContent>
            </Tabs>
          </div>
        </section>

        {/* ── 5. FEEDBACK TÁTIL (CLIQUE FÍSICO) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-violet-500" />
              5. Micro-interação Tátil (Active Scale)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Clique e segure para sentir a compressão elástica física de botões e cards.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-muted/10 rounded-lg border border-border/60">
            {/* Botões com active:scale-[0.98] */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-foreground">Botões Interativos (active:scale-[0.98])</div>
              <div className="flex flex-wrap gap-2">
                <Button variant="default">Primário</Button>
                <Button variant="secondary">Secundário</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="destructive">Destrutivo</Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Dá a resposta sensorial imediata de que a ação foi registrada pelo navegador.
              </p>
            </div>

            {/* KpiCard com active:scale-[0.99] */}
            <div className="space-y-3">
              <div className="text-xs font-bold text-foreground">Card Clicável (active:scale-[0.99])</div>
              <KpiCard
                title="Card com Drilldown"
                value="R$ 128.450"
                subtitle="Clique e segure para sentir a micro-pressão"
                onClick={() => {}}
                badge={<span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600">clique</span>}
              />
            </div>
          </div>
        </section>

        {/* ── 6. UNDERLINE TABS COM LINHA DESLIZANTE (FRAMER MOTION) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-500" />
              6. Abas com Indicador Deslizante Fluido (Framer Motion Spring)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Ao alternar as abas, a linha inferior desliza continuamente de uma para outra com física elástica natural.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60 space-y-4">
            <UnderlineTabs
              activeTab={activeUnderlineTab}
              onTabChange={setActiveUnderlineTab}
              tabs={[
                { id: "visao-geral", label: "Visão Geral", icon: TrendingUp, count: 12 },
                { id: "planejamento", label: "Planejamento de Compras", icon: BarChart3 },
                { id: "catalogo", label: "Catálogo & SKUs", icon: Layers, count: 148 },
                { id: "historico", label: "Histórico & Auditoria", icon: History },
              ]}
              actions={
                <span className="text-[11px] font-mono text-muted-foreground bg-muted px-2 py-1 rounded">
                  Aba ativa: <strong className="text-foreground">{activeUnderlineTab}</strong>
                </span>
              }
            />

            <div className="p-4 rounded-lg border border-border bg-card shadow-2xs text-xs animate-in fade-in-50 duration-200">
              <div className="font-semibold text-foreground flex items-center gap-1.5 mb-1">
                <ArrowUpRight className="w-4 h-4 text-primary" />
                Painel selecionado: <span className="capitalize">{activeUnderlineTab.replace("-", " ")}</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Observe como a barra azul abaixo do texto não pisca nem desaparece: ela viaja na horizontal através do <code className="font-mono bg-muted px-1 rounded">layoutId</code> do Framer Motion, gerando a sensação premium de um software desktop/Linear.
              </p>
            </div>
          </div>
        </section>

        {/* ── 7. NUMBER TICKER & KPICARDS REATIVOS ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-border/60 pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                7. NumberTicker — Contadores 60fps & KPIs Reativos
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Transição suave de números inteiros e decimais por requestAnimationFrame (sem re-renders do React).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="default"
                onClick={() => {
                  setFaturamento((f) => f + 24850);
                  setPedidos((p) => p + 142);
                  setMargem((m) => +(m + 0.4).toFixed(1));
                }}
                className="h-8 gap-1 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Simular Vendas (+R$ 24k)</span>
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setFaturamento(482190);
                  setPedidos(3421);
                  setMargem(38.4);
                }}
                className="h-8 text-xs"
              >
                Resetar
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              KpiCards com Animação Numérica Nativa
            </h3>

            <KpiGrid cols={3}>
              <KpiCard
                title="Faturamento Bruto"
                value=""
                numericValue={faturamento}
                prefix="R$ "
                duration={650}
                subtitle="vs. R$ 412.000 mês anterior"
                badge={
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                    +17.0%
                  </span>
                }
              />

              <KpiCard
                title="Volume de Pedidos"
                value=""
                numericValue={pedidos}
                suffix=" un."
                duration={550}
                subtitle="Média: 114 pedidos/dia"
                badge={
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 border border-blue-500/20">
                    ativo
                  </span>
                }
              />

              <KpiCard
                title="Margem de Contribuição"
                value=""
                numericValue={margem}
                decimals={1}
                suffix="%"
                duration={700}
                subtitle="+2.1 p.p. vs meta prevista"
                badge={
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-600 border border-violet-500/20">
                    saudável
                  </span>
                }
              />
            </KpiGrid>

            {/* Demonstração isolada de NumberTicker com tipografia de destaque */}
            <div className="p-4 bg-muted/10 rounded-lg border border-border/60 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-bold text-foreground">Componente Isolado NumberTicker</div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Interpolação direta no DOM com curva <code className="font-mono bg-muted px-1 rounded">easeOutQuart</code>. Respeita automaticamente <code className="font-mono bg-muted px-1 rounded">prefers-reduced-motion</code>.
                </p>
              </div>

              <div className="flex items-center gap-6 shrink-0 bg-card p-3 rounded-lg border border-border">
                <div className="text-center">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Valor Bruto</div>
                  <NumberTicker
                    value={faturamento}
                    prefix="R$ "
                    className="text-lg font-bold text-primary"
                  />
                </div>
                <div className="w-px h-8 bg-border" />
                <div className="text-center">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Taxa Decimal</div>
                  <NumberTicker
                    value={margem}
                    decimals={1}
                    suffix="%"
                    className="text-lg font-bold text-emerald-600 dark:text-emerald-400"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════════════════ */}
        {/* ── BANNER DE PROPOSTAS: PRÓXIMOS 4 ATAQUES EM AVALIAÇÃO ── */}
        {/* ══════════════════════════════════════════════════════════════════ */}
        <div className="pt-6 border-t-2 border-dashed border-border/80">
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
              Em Avaliação
            </span>
            <h3 className="text-base font-bold text-foreground font-display">
              Laboratório dos Próximos 4 Ataques de Animação
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Interaja com as propostas abaixo para testar o ganho visual antes de levarmos para as telas finais do sistema.
          </p>
        </div>

        {/* ── 8. ATAQUE 1: GLASS & DEPTH (BACKDROP BLUR) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-border/60 pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                8. Ataque 1: Glass & Depth — Backdrop Blur em Modais
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Desfoca suavemente o fundo atrás do modal em vez de apenas escurecer plano.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant={useBlurBackdrop ? "default" : "outline"}
                onClick={() => setUseBlurBackdrop(!useBlurBackdrop)}
                className="h-8 text-xs gap-1.5"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Modo: {useBlurBackdrop ? "Frosted Glass (Blur Ativo)" : "Fundo Plano (Sem Blur)"}</span>
              </Button>
            </div>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60 space-y-3">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Abra o modal abaixo e repare como o conteúdo ao fundo se transforma em vidro fosco (como no macOS/Linear) quando o blur está ativo:
            </p>

            <Dialog>
              <DialogTrigger asChild>
                <Button variant="default" className="gap-2">
                  <Eye className="w-4 h-4" />
                  <span>Abrir Modal com Backdrop {useBlurBackdrop ? "Blur" : "Plano"}</span>
                </Button>
              </DialogTrigger>
              <DialogContent overlayClassName={useBlurBackdrop ? "backdrop-blur-xs bg-black/40" : "bg-black/50"}>
                <DialogHeader>
                  <DialogTitle className="text-base font-bold font-display flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-sky-500" />
                    Visualização do Modal com {useBlurBackdrop ? "Backdrop Blur" : "Fundo Escuro Plano"}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground">
                    {useBlurBackdrop 
                      ? "O fundo atrás deste diálogo está suavemente desfocado (backdrop-blur-xs). As cores do dashboard se tornam uma textura translúcida natural."
                      : "Modo clássico: apenas uma cortina escura de 50% de opacidade sem nenhum desfoque óptico."}
                  </DialogDescription>
                </DialogHeader>

                <div className="py-3 space-y-2 border-y border-border/60 my-1 text-xs">
                  <div className="flex justify-between py-1">
                    <span className="text-muted-foreground">Efeito aplicado:</span>
                    <strong className="font-mono">{useBlurBackdrop ? "backdrop-blur-xs bg-black/40" : "bg-black/50 plano"}</strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-muted-foreground">Sensação percebida:</span>
                    <span>{useBlurBackdrop ? "Profundidade & Camadas (Moderno)" : "Tradicional"}</span>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </section>

        {/* ── 9. ATAQUE 2: LIVE PULSE (STATUSDOT) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              9. Ataque 2: Live Pulse — Indicadores de Status Vivos (StatusDot)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Halo pulsante contido e anel de respiração para indicar atividade em tempo real.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Antes: Bolinhas estáticas */}
            <div className="border border-border rounded-lg p-4 bg-muted/10 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Antes (Bolinhas 100% Estáticas)
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center gap-2 p-2 rounded-md bg-card border border-border">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-muted-foreground">Operação Em Trânsito (Marítimo)</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-md bg-card border border-border">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <span className="text-muted-foreground">Sincronização com Mercado Livre</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-md bg-card border border-border">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  <span className="text-muted-foreground">Alerta: Estoque Crítico (Ruptura em 4 dias)</span>
                </div>
              </div>
            </div>

            {/* Agora: StatusDot com anel pulsante */}
            <div className="border border-emerald-500/30 rounded-lg p-4 bg-muted/10 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Proposta (Live Pulse com Halo Ativo)
              </div>
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center gap-2.5 p-2 rounded-md bg-card border border-emerald-500/20 shadow-2xs">
                  <StatusDot variant="online" ping size="md" />
                  <span className="font-medium text-foreground">Operação Em Trânsito (Marítimo)</span>
                  <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-bold">ao vivo</span>
                </div>
                <div className="flex items-center gap-2.5 p-2 rounded-md bg-card border border-blue-500/20 shadow-2xs">
                  <StatusDot variant="syncing" ping size="md" />
                  <span className="font-medium text-foreground">Sincronização com Mercado Livre</span>
                  <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 font-bold">sync</span>
                </div>
                <div className="flex items-center gap-2.5 p-2 rounded-md bg-card border border-rose-500/20 shadow-2xs">
                  <StatusDot variant="critical" ping size="md" />
                  <span className="font-medium text-rose-600 dark:text-rose-400 font-semibold">Alerta: Estoque Crítico (Ruptura em 4 dias)</span>
                  <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 font-bold">urgente</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 10. ATAQUE 3: EXPANSÃO DE KPIS (FINANCEIRO & ESTOQUE) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3 border-b border-border/60 pb-3">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-violet-500" />
                10. Ataque 3: Expansão de KPIs — Simulador Financeiro & Inventário
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Contagem contínua a 60fps conectada aos módulos de Tesouraria e Valor de Estoque.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="default"
                onClick={() => {
                  setSaldoBancario((s) => s + 68400);
                  setAReceber((r) => Math.max(0, r - 68400));
                }}
                className="h-8 text-xs gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Liquidar Duplicatas (+R$ 68k)</span>
              </Button>

              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setValorEstoque((e) => e + 145000);
                }}
                className="h-8 text-xs gap-1"
              >
                <Boxes className="w-3.5 h-3.5" />
                <span>Entrada de Container (+R$ 145k)</span>
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSaldoBancario(325800);
                  setAReceber(148200);
                  setAPagar(89450);
                  setValorEstoque(840200);
                }}
                className="h-8 text-xs"
              >
                Resetar
              </Button>
            </div>
          </div>

          <KpiGrid cols={4}>
            <KpiCard
              title="Saldo em Contas"
              value=""
              numericValue={saldoBancario}
              prefix="R$ "
              decimals={2}
              duration={650}
              subtitle="Disponível para custeio"
              badge={<span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600">líquido</span>}
            />
            <KpiCard
              title="Títulos a Receber"
              value=""
              numericValue={aReceber}
              prefix="R$ "
              decimals={2}
              duration={600}
              subtitle="Previsão próximos 30d"
              badge={<span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600">a receber</span>}
            />
            <KpiCard
              title="Contas a Pagar"
              value=""
              numericValue={aPagar}
              prefix="R$ "
              decimals={2}
              duration={550}
              subtitle="Fornecedores & DI"
              badge={<span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600">em aberto</span>}
            />
            <KpiCard
              title="Valor Total em Estoque"
              value=""
              numericValue={valorEstoque}
              prefix="R$ "
              decimals={2}
              duration={700}
              subtitle="142 SKUs ativos no CD"
              badge={<span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-600">custo médio</span>}
            />
          </KpiGrid>
        </section>

        {/* ── 11. ATAQUE 4: TACTILE DRAG (KANBAN MICRO-TILT) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-500" />
              11. Ataque 4: Tactile Drag — Kanban com Micro-inclinação & Flutuação
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Clique e arraste os cards abaixo: repare na leve rotação de 1.5°, escala e sombra de elevação elástica.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Coluna A Fazer */}
              <div className="bg-card/70 border border-border rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider pb-1">
                  <span>A Fazer (Clique e Arraste)</span>
                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded">2 tarefas</span>
                </div>

                <div className="space-y-2">
                  {[
                    { id: "1", title: "Ajustar alíquota ICMS do Container 04", tag: "Fiscal", color: "text-amber-600 bg-amber-500/10" },
                    { id: "2", title: "Conferir packlist Ningbo Haus (48 SKUs)", tag: "Compras", color: "text-blue-600 bg-blue-500/10" }
                  ].map((card) => (
                    <motion.div
                      key={card.id}
                      drag
                      dragConstraints={{ left: -10, right: 10, top: -10, bottom: 10 }}
                      dragElastic={0.2}
                      whileHover={{ scale: 1.01 }}
                      whileDrag={{
                        scale: 1.03,
                        rotate: 1.5,
                        boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.15), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
                        zIndex: 50,
                        cursor: "grabbing"
                      }}
                      className="p-3 rounded-lg border border-border bg-card shadow-xs cursor-grab select-none transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-foreground leading-snug">{card.title}</span>
                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[10px]">
                        <span className={cn("px-1.5 py-0.5 rounded font-mono font-bold", card.color)}>{card.tag}</span>
                        <span className="text-muted-foreground font-mono">Arraste-me</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Coluna Concluído */}
              <div className="bg-card/70 border border-border rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider pb-1">
                  <span>Concluído</span>
                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded">1 tarefa</span>
                </div>

                <div className="space-y-2">
                  <motion.div
                    drag
                    dragConstraints={{ left: -10, right: 10, top: -10, bottom: 10 }}
                    dragElastic={0.2}
                    whileHover={{ scale: 1.01 }}
                    whileDrag={{
                      scale: 1.03,
                      rotate: -1.5,
                      boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.15), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
                      zIndex: 50,
                      cursor: "grabbing"
                    }}
                    className="p-3 rounded-lg border border-border bg-card shadow-xs cursor-grab select-none transition-colors opacity-85"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-foreground line-through text-muted-foreground leading-snug">
                        Fechar câmbio Banco Rendimento
                      </span>
                      <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[10px]">
                      <span className="px-1.5 py-0.5 rounded font-mono font-bold text-emerald-600 bg-emerald-500/10">Financeiro</span>
                      <span className="text-emerald-600 font-mono">Finalizado</span>
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 12. ATAQUE NOVO 1: PÍLULA DESLIZANTE EM FILTROS SEGMENTADOS ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              12. Ataque 1: Pílula Deslizante nos Filtros Segmentados (Período / Canais)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Clique entre os períodos abaixo: repare na pílula física que desliza de forma contínua entre os botões, sem salto seco.
            </p>
          </div>

          <div className="space-y-4 p-4 bg-muted/10 rounded-lg border border-border/60">
            {/* Comparativo Antes vs Depois */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Antes: Corte seco */}
              <div className="p-3 bg-card border border-border/70 rounded-xl space-y-2.5">
                <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <span>Antes: Troca de Cor Estática</span>
                  <span className="font-mono text-[10px] bg-muted px-1.5 py-0.5 rounded">Corte Seco</span>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-muted/50 border border-border/60 gap-1 flex-wrap">
                  {[
                    { id: "hoje", label: "Hoje" },
                    { id: "7d", label: "7 Dias" },
                    { id: "15d", label: "15 Dias" },
                    { id: "30d", label: "30 Dias" },
                    { id: "mes", label: "Este Mês" },
                  ].map((btn) => (
                    <button
                      key={btn.id}
                      onClick={() => setSegmentedPeriod(btn.id)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors",
                        segmentedPeriod === btn.id
                          ? "bg-card text-foreground font-semibold shadow-xs border border-border/60"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Agora: Pílula Deslizante */}
              <div className="p-3 bg-card border border-blue-500/30 rounded-xl space-y-2.5">
                <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <span>Agora: Pílula Magnética Flutuante</span>
                  <span className="font-mono text-[10px] bg-blue-500/10 text-blue-600 px-1.5 py-0.5 rounded font-bold">Física Háptica</span>
                </div>
                <div className="inline-flex p-1 rounded-xl bg-muted/50 border border-border/60 gap-1 flex-wrap relative">
                  {[
                    { id: "hoje", label: "Hoje" },
                    { id: "7d", label: "7 Dias" },
                    { id: "15d", label: "15 Dias" },
                    { id: "30d", label: "30 Dias" },
                    { id: "mes", label: "Este Mês" },
                  ].map((btn) => {
                    const isSelected = segmentedPeriod === btn.id;
                    return (
                      <button
                        key={btn.id}
                        onClick={() => setSegmentedPeriod(btn.id)}
                        className={cn(
                          "relative px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors z-10",
                          isSelected ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {isSelected && (
                          <motion.div
                            layoutId="segmented-pill-demo"
                            className="absolute inset-0 bg-card rounded-lg shadow-xs border border-border/80 -z-10"
                            transition={{ type: "spring", stiffness: 500, damping: 35 }}
                          />
                        )}
                        <span>{btn.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 13. ATAQUE NOVO 2: EXPANSÃO SUAVE DE LINHAS EM TABELAS (DRILLDOWN DE PRODUTOS / CANAIS) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-purple-500" />
              13. Ataque 2: Expansão Suave de Sub-linhas nas Tabelas (Drilldown de Canais)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Clique em qualquer linha da tabela para ver o desdobramento por marketplace. A gaveta interna desce em bloco contínuo em 180ms.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60">
            <div className="border border-border rounded-xl bg-card overflow-hidden shadow-2xs">
              <div className="grid grid-cols-12 px-4 py-2.5 bg-muted/30 border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span className="col-span-6">Produto / SKU</span>
                <span className="col-span-2 text-right">Preço Médio</span>
                <span className="col-span-2 text-right">Pedidos</span>
                <span className="col-span-2 text-right">Faturamento</span>
              </div>

              {[
                {
                  id: "sku-1",
                  title: "Bandeja Retangular Bamboo Classic",
                  sku: "BAM-REC-01",
                  price: "R$ 79,90",
                  orders: 684,
                  revenue: "R$ 54.651,60",
                  channels: [
                    { name: "Mercado Livre", icon: Store, orders: 394, revenue: "R$ 31.480,60", share: "57.6%" },
                    { name: "Shopee", icon: Store, orders: 202, revenue: "R$ 16.139,80", share: "29.5%" },
                    { name: "Amazon Brasil", icon: Store, orders: 88, revenue: "R$ 7.031,20", share: "12.9%" },
                  ]
                },
                {
                  id: "sku-2",
                  title: "Organizador Giratório Acrílico Diamond",
                  sku: "ORG-GIR-99",
                  price: "R$ 119,00",
                  orders: 412,
                  revenue: "R$ 49.028,00",
                  channels: [
                    { name: "Mercado Livre", icon: Store, orders: 245, revenue: "R$ 29.155,00", share: "59.4%" },
                    { name: "Amazon Brasil", icon: Store, orders: 112, revenue: "R$ 13.328,00", share: "27.2%" },
                    { name: "Shopee", icon: Store, orders: 55, revenue: "R$ 6.545,00", share: "13.4%" },
                  ]
                }
              ].map((row) => {
                const isExpanded = expandedRowId === row.id;
                return (
                  <div key={row.id} className="border-b border-border/60 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => setExpandedRowId(isExpanded ? null : row.id)}
                      className={cn(
                        "w-full grid grid-cols-12 px-4 py-3 text-xs items-center text-left transition-colors cursor-pointer",
                        isExpanded ? "bg-muted/30" : "hover:bg-muted/15"
                      )}
                    >
                      <div className="col-span-6 flex items-center gap-2.5 min-w-0 pr-2">
                        <ChevronDown className={cn("w-3.5 h-3.5 text-muted-foreground shrink-0 transition-transform duration-200 ease-out", isExpanded ? "rotate-180" : "rotate-0")} />
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate">{row.title}</div>
                          <div className="font-mono text-[10px] text-muted-foreground">{row.sku}</div>
                        </div>
                      </div>
                      <span className="col-span-2 text-right font-mono text-muted-foreground">{row.price}</span>
                      <span className="col-span-2 text-right font-mono text-muted-foreground">{row.orders}</span>
                      <span className="col-span-2 text-right font-semibold font-mono text-foreground">{row.revenue}</span>
                    </button>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{
                            height: "auto",
                            opacity: 1,
                            transition: {
                              height: { duration: 0.2, ease: [0.16, 1, 0.3, 1] },
                              opacity: { duration: 0.15, ease: "easeOut" }
                            }
                          }}
                          exit={{
                            height: 0,
                            opacity: 0,
                            transition: {
                              height: { duration: 0.16, ease: [0.16, 1, 0.3, 1] },
                              opacity: { duration: 0.1, ease: "easeIn" }
                            }
                          }}
                          className="overflow-hidden bg-muted/15 border-t border-border/40"
                        >
                          <motion.div
                            initial={{ y: -6, opacity: 0 }}
                            animate={{ y: 0, opacity: 1, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } }}
                            exit={{ y: -4, opacity: 0, transition: { duration: 0.12 } }}
                            className="p-3 pl-10 pr-4 space-y-2"
                          >
                            <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                              Distribuição por Canal de Venda
                            </div>
                            <div className="space-y-1">
                              {row.channels.map((ch, idx) => (
                                <div key={idx} className="flex items-center justify-between text-xs py-1 px-2.5 rounded-md bg-card/60 border border-border/50">
                                  <div className="flex items-center gap-2">
                                    <ch.icon className="w-3.5 h-3.5 text-primary" />
                                    <span className="font-medium text-foreground">{ch.name}</span>
                                  </div>
                                  <div className="flex items-center gap-6 font-mono text-[11px]">
                                    <span className="text-muted-foreground">{ch.orders} pedidos</span>
                                    <span className="font-semibold text-foreground">{ch.revenue}</span>
                                    <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-bold">{ch.share}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── 14. ATAQUE NOVO 3: CURSOR MAGNÉTICO NA PALETA DE COMANDO (⌘K) ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              14. Ataque 3: Cursor Magnético na Paleta de Comando (⌘K)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Passe o mouse ou use os botões de navegação: o cursor azul flutua continuamente entre os itens, igual ao Raycast / Spotlight.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60 flex flex-col items-center">
            <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-xl p-2 space-y-2">
              {/* Input Fake */}
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border/60">
                <Search className="w-4 h-4 text-muted-foreground shrink-0" />
                <span className="text-xs text-muted-foreground flex-1 font-sans">Buscar ação, módulo ou relatório...</span>
                <kbd className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono text-muted-foreground">ESC</kbd>
              </div>

              {/* Lista com Seleção Magnética */}
              <div className="space-y-0.5 relative py-1">
                {[
                  { title: "Ir para Dashboard de Vendas", sub: "Módulo Comercial", shortcut: "G V" },
                  { title: "Novo Pedido de Importação", sub: "Módulo de Compras", shortcut: "N P" },
                  { title: "Conciliar Extrato Mercado Livre", sub: "Financeiro / Marketplaces", shortcut: "C M" },
                  { title: "Auditoria de Ações do Sistema", sub: "Administração", shortcut: "G A" },
                ].map((item, idx) => {
                  const isSelected = activeCommandIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onMouseEnter={() => setActiveCommandIdx(idx)}
                      onClick={() => setActiveCommandIdx(idx)}
                      className={cn(
                        "relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left cursor-pointer transition-colors z-10",
                        isSelected ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="command-cursor-demo"
                          className="absolute inset-0 bg-primary/12 dark:bg-primary/20 rounded-xl border border-primary/20 -z-10"
                          transition={{ type: "spring", stiffness: 480, damping: 36 }}
                        />
                      )}
                      <div className="min-w-0 flex items-center gap-2">
                        <Command className={cn("w-3.5 h-3.5 shrink-0", isSelected ? "text-primary" : "text-muted-foreground/60")} />
                        <div>
                          <div className="truncate font-medium">{item.title}</div>
                          <div className="text-[10px] text-muted-foreground truncate">{item.sub}</div>
                        </div>
                      </div>
                      <kbd className={cn("px-1.5 py-0.5 rounded text-[10px] font-mono", isSelected ? "bg-primary/20 text-primary font-bold" : "bg-muted text-muted-foreground")}>
                        {item.shortcut}
                      </kbd>
                    </button>
                  );
                })}
              </div>

              {/* Controles de Navegação */}
              <div className="flex justify-between items-center px-2 pt-2 border-t border-border/40 text-[11px] text-muted-foreground">
                <span>Clique ou passe o mouse em qualquer item</span>
                <div className="flex gap-1.5">
                  <Button size="xs" variant="outline" onClick={() => setActiveCommandIdx((prev) => (prev > 0 ? prev - 1 : 3))}>
                    ↑ Anterior
                  </Button>
                  <Button size="xs" variant="outline" onClick={() => setActiveCommandIdx((prev) => (prev < 3 ? prev + 1 : 0))}>
                    ↓ Próximo
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 15. ATAQUE NOVO 4: ROLLUP NUMÉRICO NOS PAINÉIS FINANCEIRO E S&OP ── */}
        <section className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
          <div className="border-b border-border/60 pb-3">
            <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              15. Ataque 4: Rollup Numérico nos Painéis Financeiro & S&OP
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Alterne entre as contas bancárias abaixo: observe os dígitos de caixa e tesouraria rolarem suavemente em 350ms em vez de piscar seco.
            </p>
          </div>

          <div className="p-4 bg-muted/10 rounded-lg border border-border/60 space-y-4">
            {/* Seletor de Banco */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex gap-1 p-1 bg-card border border-border rounded-xl">
                {[
                  { id: "consolidado", label: "Consolidado Geral" },
                  { id: "itau", label: "Itaú Unibanco" },
                  { id: "santander", label: "Santander C/C" },
                  { id: "bradesco", label: "Bradesco PJ" },
                ].map((banco) => (
                  <button
                    key={banco.id}
                    onClick={() => setSelectedBank(banco.id as any)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                      selectedBank === banco.id
                        ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    )}
                  >
                    {banco.label}
                  </button>
                ))}
              </div>

              <Button
                size="sm"
                variant="outline"
                className="text-xs h-8 gap-1.5"
                onClick={() => {
                  // Simula movimentação de liquidação
                  setSaldoBancario((prev) => prev + (Math.random() > 0.5 ? 24500 : -18200));
                  setAReceber((prev) => prev + (Math.random() > 0.5 ? 12000 : -15000));
                }}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Simular Liquidação de Caixa</span>
              </Button>
            </div>

            {/* Cards de Métricas de Caixa com Rollup */}
            {(() => {
              const bankData = {
                consolidado: { saldo: saldoBancario, aReceber: aReceber, aPagar: aPagar, cobertura: 3.8 },
                itau: { saldo: 184500, aReceber: 92300, aPagar: 45100, cobertura: 4.1 },
                santander: { saldo: 98100, aReceber: 38400, aPagar: 28900, cobertura: 3.4 },
                bradesco: { saldo: 43200, aReceber: 17500, aPagar: 15450, cobertura: 2.8 },
              }[selectedBank];

              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
                      <span>Saldo Disponível</span>
                      <Wallet className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="text-xl font-bold font-display tabular-nums text-foreground">
                      <NumberTicker value={bankData.saldo} prefix="R$ " decimals={2} duration={400} />
                    </div>
                    <div className="text-[10px] text-emerald-600 font-mono font-medium">● Conciliado D-0</div>
                  </div>

                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
                      <span>A Receber (30D)</span>
                      <TrendingUp className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="text-xl font-bold font-display tabular-nums text-foreground">
                      <NumberTicker value={bankData.aReceber} prefix="R$ " decimals={2} duration={400} />
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">Marketplaces & Boletos</div>
                  </div>

                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
                      <span>Contas a Pagar</span>
                      <History className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="text-xl font-bold font-display tabular-nums text-foreground">
                      <NumberTicker value={bankData.aPagar} prefix="R$ " decimals={2} duration={400} />
                    </div>
                    <div className="text-[10px] text-amber-600 font-mono">Fornecedores & Fretes</div>
                  </div>

                  <div className="bg-card border border-border rounded-xl p-4 shadow-2xs space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground text-xs font-medium">
                      <span>Índice de Cobertura</span>
                      <Building className="w-4 h-4 text-purple-500" />
                    </div>
                    <div className="text-xl font-bold font-display tabular-nums text-foreground">
                      <NumberTicker value={bankData.cobertura} suffix=" meses" decimals={1} duration={400} />
                    </div>
                    <div className="text-[10px] text-purple-600 font-mono">Segurança operacional</div>
                  </div>
                </div>
              );
            })()}
          </div>
        </section>

      </div>
    </PageShell>
  );
}
