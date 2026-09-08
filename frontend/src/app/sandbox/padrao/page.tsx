"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Pill } from "@/components/ui/pill";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { KpiCard, KpiGrid } from "@/components/layout/page/KpiCard";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableSkeleton,
  TableEmpty,
} from "@/components/ui/table";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
  DataTablePagination,
} from "@/components/ui/pagination";
import { DataTableShell } from "@/components/layout/page/DataTableShell";
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Sparkles,
  Split,
  Eye,
  Filter,
  Tag,
  Plus,
  Save,
  Trash2,
  Send,
  DollarSign,
  Package,
  ShoppingCart,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";

type ViewMode = "split" | "after-only" | "before-only";
type ActiveTab =
  | "all"
  | "badges"
  | "alerts"
  | "spinners"
  | "progress"
  | "pills"
  | "buttons"
  | "search"
  | "forms"
  | "kpicards"
  | "emptystates"
  | "cards"
  | "dialogs"
  | "tables"
  | "pagination"
  | "shells"
  | "integrated"
  | "cross-theme";

interface MockOrder {
  id: string;
  customer: string;
  sku: string;
  total: number;
  status: "completed" | "pending" | "failed" | "processing";
  date: string;
}

const MOCK_ORDERS: MockOrder[] = [
  { id: "PED-9801", customer: "Tech Solutions Ltda", sku: "SW-PLS-01", total: 1890.5, status: "completed", date: "Hoje, 14:32" },
  { id: "PED-9802", customer: "Global Logistics Inc", sku: "KB-MCH-02", total: 450.0, status: "processing", date: "Hoje, 13:15" },
  { id: "PED-9803", customer: "Varejo Brasil S.A.", sku: "MS-WRL-03", total: 1280.9, status: "pending", date: "Ontem, 18:40" },
  { id: "PED-9804", customer: "Inova Comércio", sku: "HD-EXT-04", total: 3420.0, status: "completed", date: "06/09/2026" },
  { id: "PED-9805", customer: "Alpha Distribuidora", sku: "CM-4K-05", total: 890.0, status: "failed", date: "05/09/2026" },
  { id: "PED-9806", customer: "Nexus Digital", sku: "HP-ANC-06", total: 720.0, status: "completed", date: "04/09/2026" },
  { id: "PED-9807", customer: "Prime Retail", sku: "HB-USB-07", total: 310.5, status: "processing", date: "04/09/2026" },
  { id: "PED-9808", customer: "Macro Sistemas", sku: "CB-CBL-08", total: 140.0, status: "completed", date: "03/09/2026" },
  { id: "PED-9809", customer: "Soluções Web Ltda", sku: "MP-RGB-09", total: 220.0, status: "pending", date: "02/09/2026" },
  { id: "PED-9810", customer: "Connect Smart", sku: "SP-ALM-10", total: 560.0, status: "completed", date: "01/09/2026" },
];

interface MockSkuItem {
  name: string;
  sku: string;
  stock: number;
  badgeVariant: "danger" | "warning" | "success" | "info";
  badgeText: string;
  dot: boolean;
  pulse: boolean;
}

const MOCK_SKUS: MockSkuItem[] = [
  {
    name: "Smart Watch Pulse Pro V2",
    sku: "SW-PLS-01",
    stock: 0,
    badgeVariant: "danger",
    badgeText: "Ruptura Total",
    dot: true,
    pulse: true,
  },
  {
    name: "Fone Bluetooth Noise Cancel X",
    sku: "FNE-BT-88",
    stock: 8,
    badgeVariant: "warning",
    badgeText: "Estoque Mínimo",
    dot: true,
    pulse: false,
  },
  {
    name: "Carregador Rápido 65W GaN",
    sku: "CHG-GAN-65",
    stock: 450,
    badgeVariant: "success",
    badgeText: "Normal",
    dot: true,
    pulse: false,
  },
  {
    name: "Hub USB-C 8 em 1 Metálico",
    sku: "HUB-8IN1-AL",
    stock: 120,
    badgeVariant: "info",
    badgeText: "Em Trânsito",
    dot: false,
    pulse: false,
  },
];

export default function PadraoDesignSystemSandbox() {
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [activeTab, setActiveTab] = useState<ActiveTab>("all");
  const [isRefreshingMock, setIsRefreshingMock] = useState(false);
  const [selectedPill, setSelectedPill] = useState<string>("todos");
  const [demoProgress, setDemoProgress] = useState(74);

  // Phase 2 Interactive States
  const [isButtonLoadingDemo, setIsButtonLoadingDemo] = useState(false);
  const [mockSearchValue, setMockSearchValue] = useState("Smart Watch");
  const [isSearchLoadingDemo, setIsSearchLoadingDemo] = useState(false);
  const [mockLegacySearch, setMockLegacySearch] = useState("Smart Watch");
  const [formHasError, setFormHasError] = useState(false);
  const [formInputVal, setFormInputVal] = useState("Fornecedor Principal Foxconn");

  // Phase 3 Interactive States
  const [isKpiLoadingDemo, setIsKpiLoadingDemo] = useState(false);
  const [isDemoDialogOpen, setIsDemoDialogOpen] = useState(false);
  const [isDialogSubmitting, setIsDialogSubmitting] = useState(false);

  // Phase 4 Interactive States
  const [tableLoadingDemo, setTableLoadingDemo] = useState(false);
  const [tableEmptyDemo, setTableEmptyDemo] = useState(false);
  const [tableDemoPage, setTableDemoPage] = useState(1);
  const [tableDemoPageSize, setTableDemoPageSize] = useState(4);

  const simulateTableReload = () => {
    setTableLoadingDemo(true);
    setTimeout(() => {
      setTableLoadingDemo(false);
    }, 1200);
  };

  const simulateRefresh = () => {
    setIsRefreshingMock(true);
    setTimeout(() => {
      setIsRefreshingMock(false);
      setDemoProgress((prev) => (prev >= 90 ? 45 : prev + 15));
    }, 900);
  };

  const simulateButtonAction = () => {
    setIsButtonLoadingDemo(true);
    setTimeout(() => {
      setIsButtonLoadingDemo(false);
    }, 1500);
  };

  const simulateKpiToggle = () => {
    setIsKpiLoadingDemo(true);
    setTimeout(() => {
      setIsKpiLoadingDemo(false);
    }, 1400);
  };

  const handleSearchChange = (val: string) => {
    setMockSearchValue(val);
    setIsSearchLoadingDemo(true);
    setTimeout(() => {
      setIsSearchLoadingDemo(false);
    }, 500);
  };

  const handleDialogSubmit = () => {
    setIsDialogSubmitting(true);
    setTimeout(() => {
      setIsDialogSubmitting(false);
      setIsDemoDialogOpen(false);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors p-4 sm:p-8 max-w-7xl mx-auto space-y-10">
      {/* Top Banner / Hero */}
      <div className="border border-border/80 bg-card rounded-2xl p-6 sm:p-8 shadow-xs relative overflow-hidden">
        <div className="absolute -right-16 -top-16 size-64 bg-primary/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="success" size="xs" dot pulse>
                Fases 1–5 Concluídas ✓
              </Badge>
              <span className="text-xs font-mono text-muted-foreground">
                Pareto Design System 3.0
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Laboratório de Padronização — Antes vs. Depois
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Auditoria visual exaustiva e migração para tokens semânticos globais.
              Esta página demonstra a substituição de classes inline, estilos hardcoded e componentes isolados pelos novos padrões unificados.
            </p>
          </div>

          {/* View Mode Controls */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-muted/50 rounded-xl border border-border shrink-0">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer",
                viewMode === "split"
                  ? "bg-card text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Split className="size-3.5" />
              Lado a Lado (Diff)
            </button>
            <button
              type="button"
              onClick={() => setViewMode("after-only")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer",
                viewMode === "after-only"
                  ? "bg-card text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Sparkles className="size-3.5 text-primary" />
              Apenas Atual (Novo)
            </button>
            <button
              type="button"
              onClick={() => setViewMode("before-only")}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer",
                viewMode === "before-only"
                  ? "bg-card text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Eye className="size-3.5 text-rose-500" />
              Apenas Legado (Antes)
            </button>
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-6 border-t border-border/60">
          <span className="text-xs font-medium text-muted-foreground mr-1 flex items-center gap-1">
            <Filter className="size-3" /> Filtrar:
          </span>
          {[
            { id: "all", label: "Todos os Componentes" },
            { id: "badges", label: "1. Badges & Tags" },
            { id: "alerts", label: "2. Alertas & Banners" },
            { id: "spinners", label: "3. Spinners & Loaders" },
            { id: "progress", label: "4. Barras de Progresso" },
            { id: "pills", label: "5. Filtros Pill" },
            { id: "buttons", label: "6. Botões (Fase 2)" },
            { id: "search", label: "7. SearchInput (Fase 2)" },
            { id: "forms", label: "8. Inputs & Forms (Fase 2)" },
            { id: "kpicards", label: "9. KpiCard (Fase 3)" },
            { id: "emptystates", label: "10. EmptyState (Fase 3)" },
            { id: "cards", label: "11. Cards (Fase 3)" },
            { id: "dialogs", label: "12. Modais (Fase 3)" },
            { id: "tables", label: "13. Tabelas & Skeletons (Fase 4)" },
            { id: "pagination", label: "14. Paginação (Fase 4)" },
            { id: "shells", label: "15. DataTableShell (Fase 4)" },
            { id: "integrated", label: "16. Cenário Integrado" },
            { id: "cross-theme", label: "17. Cross-Theme Fase 5 ✓" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={cn(
                "px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer",
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "bg-muted/30 text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 1. BADGES SECTION */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "badges") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  1
                </span>
                Badges & Indicadores de Status
              </h2>
              <p className="text-xs text-muted-foreground">
                Substituição de spans manuais com cores hexadecimais duras e bordas arbitrárias por variantes semânticas com suporte nativo a ponto indicador (dot) e pulso animado.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/badge
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Legado / Inline / Hardcoded)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Spans com CSS avulso
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-foreground">Status Operacional em Tabelas:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono text-rose-600 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded">
                        Qtd: 0 (Ruptura)
                      </span>
                      <span className="text-xs font-mono text-amber-600 bg-amber-100 dark:bg-amber-950/60 px-2 py-0.5 rounded">
                        Qtd: 4 (Estoque Baixo)
                      </span>
                      <span className="text-xs font-mono text-emerald-600 bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 rounded">
                        Qtd: 120 (Normal)
                      </span>
                      <span className="text-xs font-mono text-blue-600 bg-blue-100 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                        Em Trânsito
                      </span>
                      <span className="text-xs font-mono text-gray-600 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded">
                        Inativo
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-dashed border-rose-500/20">
                    <p className="text-xs font-medium text-foreground">Tags com inline styles e bordas fixas:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        style={{
                          backgroundColor: "#FEE2E2",
                          color: "#991B1B",
                          borderColor: "#FCA5A5",
                        }}
                        className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border"
                      >
                        ● Falha Crítica
                      </span>
                      <span
                        style={{
                          backgroundColor: "#FEF3C7",
                          color: "#92400E",
                          borderColor: "#FCD34D",
                        }}
                        className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border"
                      >
                        Pendente Validação
                      </span>
                      <span
                        style={{
                          backgroundColor: "#D1FAE5",
                          color: "#065F46",
                          borderColor: "#6EE7B7",
                        }}
                        className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border"
                      >
                        Sincronizado
                      </span>
                    </div>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Quebra no tema dark e sépia (contraste inacessível), ausência de tokens semânticos, estilos duplicados em 18 arquivos.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      Depois (Design System 3.0 Padronizado)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    &lt;Badge variant=&quot;...&quot; dot /&gt;
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-foreground">Status Semântico com Dot e Pulso:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="danger" dot pulse>
                        Qtd: 0 (Ruptura)
                      </Badge>
                      <Badge variant="warning" dot>
                        Qtd: 4 (Estoque Baixo)
                      </Badge>
                      <Badge variant="success" dot>
                        Qtd: 120 (Normal)
                      </Badge>
                      <Badge variant="info">
                        Em Trânsito
                      </Badge>
                      <Badge variant="neutral">
                        Inativo
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-dashed border-emerald-500/20">
                    <p className="text-xs font-medium text-foreground">Tamanhos e Variantes Semânticas:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="destructive" size="sm" dot>
                        Falha Crítica
                      </Badge>
                      <Badge variant="warning" size="sm">
                        Pendente Validação
                      </Badge>
                      <Badge variant="success" size="sm" dot>
                        Sincronizado
                      </Badge>
                      <Badge variant="outline" size="xs">
                        SKU: BR-9941
                      </Badge>
                      <Badge variant="default" size="xs">
                        CANAL ML
                      </Badge>
                    </div>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Tokens 100% responsivos ao tema (Light, Dark, Sepia), tipografia fluida, suporte acessível a leitores de tela e micro-tamanhos (&apos;xs&apos;, &apos;sm&apos;, &apos;default&apos;).
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 2. ALERTS SECTION */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "alerts") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  2
                </span>
                Alertas, Avisos de Sistema & Stale Data
              </h2>
              <p className="text-xs text-muted-foreground">
                Centralização de mensagens de alerta, avisos de dados desatualizados (stale) e falhas parciais em um componente único &lt;Alert&gt; com variante compacta para cards.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/alert
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Divs manuais em Home, Compras, etc.)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Hardcoded classes
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg text-xs text-amber-800 dark:text-amber-300">
                    <span>Falha ao atualizar dados de faturamento. Exibindo dados de cache.</span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-medium underline hover:no-underline cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Recarregar
                    </button>
                  </div>

                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                    <p className="font-semibold">Erro de conexão</p>
                    <p className="text-[11px] mt-0.5">Não foi possível consultar a API do Bling ERP no momento.</p>
                  </div>

                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-xs text-green-800">
                    Pedido de compra #8492 despachado com sucesso.
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem ícone semântico, espaçamento assimétrico, quebra visual no modo escuro e código de botão de ação duplicado repetidamente.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<Alert variant=\"...\" size=\"compact\">)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Padronizado com Tokens
                  </span>
                </div>

                <div className="space-y-3">
                  <Alert variant="warning" size="compact">
                    <div className="flex items-center justify-between gap-2 w-full">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>Falha ao atualizar dados de faturamento. Exibindo dados de cache.</span>
                      </div>
                      <button
                        type="button"
                        onClick={simulateRefresh}
                        className="inline-flex items-center gap-1 font-medium underline hover:no-underline cursor-pointer shrink-0"
                      >
                        <RefreshCw className={cn("h-3 w-3", isRefreshingMock && "animate-spin")} />
                        Recarregar
                      </button>
                    </div>
                  </Alert>

                  <Alert variant="destructive" size="compact">
                    <AlertCircle className="size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                    <div>
                      <AlertTitle className="text-xs font-semibold">Erro de conexão com Bling ERP</AlertTitle>
                      <AlertDescription className="text-[11px]">
                        Tentativas excedidas (HTTP 504). Sincronização agendada para daqui a 5 min.
                      </AlertDescription>
                    </div>
                  </Alert>

                  <Alert variant="success" size="compact">
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>Pedido de compra #8492 despachado e rastreio gerado com sucesso.</span>
                  </Alert>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Suporte a <code className="font-mono text-[11px]">size=&quot;compact&quot;</code> para caber em cards sem estourar altura, alinhamento automático de ícones SVG e conformidade estrita com WCAG AA.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 3. SPINNERS SECTION */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "spinners") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  3
                </span>
                Spinners & Indicadores de Carregamento
              </h2>
              <p className="text-xs text-muted-foreground">
                Substituição de instâncias avulsas de <code className="font-mono text-primary text-[11px]">&lt;Loader2 className=&quot;h-X w-X animate-spin&quot;&gt;</code> sem suporte a leitor de tela por um componente global padronizado em 6 escalas.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/spinner
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Loader2 avulso no JSX)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Inacessível & Desordenado
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
                    <span className="text-xs text-muted-foreground">Carregamento inline:</span>
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />
                      Consultando banco de dados...
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
                    <span className="text-xs text-muted-foreground">Em botão de ação:</span>
                    <button
                      type="button"
                      disabled
                      className="px-3 py-1.5 bg-zinc-800 text-white text-xs rounded inline-flex items-center gap-2 opacity-70"
                    >
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      Salvando lote
                    </button>
                  </div>

                  <div className="flex items-center justify-around p-4 bg-muted/20 rounded-lg">
                    <RefreshCw className="h-3 w-3 animate-spin text-zinc-500" />
                    <RefreshCw className="h-4 w-4 animate-spin text-zinc-500" />
                    <RefreshCw className="h-6 w-6 animate-spin text-zinc-500" />
                    <RefreshCw className="h-8 w-8 animate-spin text-zinc-500" />
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem <code className="text-rose-500">role=&quot;status&quot;</code>, sem <code className="text-rose-500">aria-label</code>, leitores de tela não avisam o usuário de que uma operação assíncrona está em andamento.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<Spinner size=\"...\" variant=\"...\" />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Acessível & Unificado
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-card border border-border rounded-lg shadow-2xs">
                    <span className="text-xs text-muted-foreground">Carregamento inline:</span>
                    <span className="flex items-center gap-1.5 text-xs text-foreground">
                      <Spinner size="xs" color="primary" />
                      Consultando banco de dados...
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-card border border-border rounded-lg shadow-2xs">
                    <span className="text-xs text-muted-foreground">Em botão de ação:</span>
                    <Button size="sm" disabled className="gap-2">
                      <Spinner size="sm" variant="inverted" />
                      Salvando lote
                    </Button>
                  </div>

                  <div className="flex items-center justify-around p-4 bg-card border border-border rounded-lg shadow-2xs">
                    <div className="text-center space-y-1">
                      <Spinner size="xs" color="muted" />
                      <p className="text-[10px] font-mono text-muted-foreground">xs (12px)</p>
                    </div>
                    <div className="text-center space-y-1">
                      <Spinner size="sm" color="primary" />
                      <p className="text-[10px] font-mono text-muted-foreground">sm (14px)</p>
                    </div>
                    <div className="text-center space-y-1">
                      <Spinner size="default" color="success" />
                      <p className="text-[10px] font-mono text-muted-foreground">default (16px)</p>
                    </div>
                    <div className="text-center space-y-1">
                      <Spinner size="md" color="warning" />
                      <p className="text-[10px] font-mono text-muted-foreground">md (20px)</p>
                    </div>
                    <div className="text-center space-y-1">
                      <Spinner size="lg" color="danger" />
                      <p className="text-[10px] font-mono text-muted-foreground">lg (28px)</p>
                    </div>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Acessibilidade completa com <code className="font-mono text-[11px]">role=&quot;status&quot;</code> e <code className="font-mono text-[11px]">aria-label=&quot;Carregando...&quot;</code>, integração nativa com tema e suporte a cores semânticas.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 4. PROGRESS BARS SECTION */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "progress") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  4
                </span>
                Barras Analíticas de Progresso
              </h2>
              <p className="text-xs text-muted-foreground">
                Substituição de divs aninhadas com <code className="font-mono text-primary text-[11px]">style=&#123;&#123; width: &quot;84%&quot; &#125;&#125;</code> por &lt;ProgressBar&gt; padronizado no padrão visual de Vendas (h-1.5 rounded-full).
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/progress-bar
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Barras inline em Financeiro e Vendas)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    style=&#123;&#123; width &#125;&#125; direto
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Meta Faturamento MTD:</span>
                      <span className="font-mono text-muted-foreground">84.2%</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full"
                        style={{ width: "84.2%" }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Capacidade de Estoque CD Sul:</span>
                      <span className="font-mono text-muted-foreground">92.0%</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-amber-500 h-full rounded-full"
                        style={{ width: "92%" }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Margem Operacional Líquida:</span>
                      <span className="font-mono text-muted-foreground">18.5%</span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-rose-500 h-full rounded-full"
                        style={{ width: "18.5%" }}
                      />
                    </div>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem atributos ARIA (invisível para tecnologias assistivas), sem transição animada ao mudar valores, altura e cantos inconsistentes entre páginas.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<ProgressBar value={...} color=\"...\" />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Transição fluida + ARIA
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Meta Faturamento MTD:</span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {demoProgress}% (R$ 842.500)
                      </span>
                    </div>
                    <ProgressBar value={demoProgress} color="primary" />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Capacidade de Estoque CD Sul:</span>
                      <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                        92.0% (Crítico)
                      </span>
                    </div>
                    <ProgressBar value={92} color="amber" />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-foreground">Margem Operacional Líquida:</span>
                      <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                        18.5% (Alerta)
                      </span>
                    </div>
                    <ProgressBar value={18.5} color="rose" />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-muted-foreground">Testar animação interativa:</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDemoProgress((p) => (p >= 95 ? 25 : p + 20))}
                      className="text-xs h-7 gap-1"
                    >
                      <RefreshCw className="size-3" />
                      Alterar Valor
                    </Button>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Medição segura (0 a 100 com clamp), transição CSS suave de 300ms, atributos <code className="font-mono text-[11px]">aria-valuenow</code> automáticos e cores amarradas ao design system de Vendas.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 5. PILLS SECTION */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "pills") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  5
                </span>
                Filtros e Seletores Rápidos (Pill)
              </h2>
              <p className="text-xs text-muted-foreground">
                Expurgo de estilos inline legados (<code className="font-mono text-rose-500 text-[11px]">style=&#123;&#123; color: &apos;#374151&apos;, backgroundColor: &apos;#fff&apos; &#125;&#125;</code>) e listeners manuais de mouse em &lt;Pill&gt;.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/pill
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (pill.tsx legado com inline styles)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Hardcoded inline styles
                  </span>
                </div>

                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Código que existia em <code className="text-xs font-mono">frontend/src/components/ui/pill.tsx</code>:
                  </p>
                  
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        fontSize: "12px",
                        fontWeight: 500,
                        color: "#374151",
                        backgroundColor: "#ffffff",
                        border: "1px solid #d1d5db",
                        borderRadius: "6px",
                        cursor: "pointer",
                      }}
                    >
                      <Tag className="size-3 text-gray-500" />
                      Todos (1.420)
                    </button>
                    <button
                      type="button"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        fontSize: "12px",
                        fontWeight: 500,
                        color: "#374151",
                        backgroundColor: "#ffffff",
                        border: "1px solid #d1d5db",
                        borderRadius: "6px",
                        cursor: "pointer",
                      }}
                    >
                      Mercado Livre
                    </button>
                    <button
                      type="button"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        fontSize: "12px",
                        fontWeight: 500,
                        color: "#374151",
                        backgroundColor: "#ffffff",
                        border: "1px solid #d1d5db",
                        borderRadius: "6px",
                        cursor: "pointer",
                      }}
                    >
                      Amazon FBA
                    </button>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> No Dark Mode e no tema Sépia, o fundo permanecia branco <code className="text-rose-500">#ffffff</code> com texto escuro <code className="text-rose-500">#374151</code> cegando o usuário e destoando do restante do sistema.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      Depois (Pill refatorada com tokens Tailwind)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    100% Theme-aware
                  </span>
                </div>

                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Filtros dinâmicos com suporte nativo a estados de seleção e foco:
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <Pill
                      icon={<Tag className="size-3" />}
                      label="Todos (1.420)"
                      onClick={() => setSelectedPill("todos")}
                      className={cn(
                        selectedPill === "todos" && "bg-primary text-primary-foreground border-primary"
                      )}
                    />
                    <Pill
                      label="Mercado Livre (850)"
                      onClick={() => setSelectedPill("ml")}
                      className={cn(
                        selectedPill === "ml" && "bg-primary text-primary-foreground border-primary"
                      )}
                    />
                    <Pill
                      label="Amazon FBA (420)"
                      onClick={() => setSelectedPill("amazon")}
                      className={cn(
                        selectedPill === "amazon" && "bg-primary text-primary-foreground border-primary"
                      )}
                    />
                    <Pill
                      label="Shopee (150)"
                      onClick={() => setSelectedPill("shopee")}
                      className={cn(
                        selectedPill === "shopee" && "bg-primary text-primary-foreground border-primary"
                      )}
                    />
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Zero estilos inline, perfeita harmonia com Dark/Sepia, classes Tailwind utilitárias limpas e compatibilidade com formulários.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 6. BUTTONS SECTION (FASE 2) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "buttons") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  6
                </span>
                Botões de Ação, Variantes & Estados Assíncronos
              </h2>
              <p className="text-xs text-muted-foreground">
                Substituição de tags &lt;button&gt; manuais por &lt;Button&gt; com variante <code className="font-mono text-primary text-[11px]">soft</code>, suporte integrado a <code className="font-mono text-primary text-[11px]">isLoading</code> e escalonamento preciso.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/button
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (button HTML cru com classes manuais)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Sem loading padronizado
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">Botões com classes e alturas dispersas:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                      >
                        Salvar Lançamento
                      </button>
                      <button
                        type="button"
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-gray-300 text-gray-700 bg-white hover:bg-gray-50 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-dashed border-rose-500/20">
                    <p className="text-xs font-medium text-foreground">Tratamento manual de loading:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-zinc-800 text-white inline-flex items-center gap-1.5 opacity-60 cursor-not-allowed"
                      >
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        Processando lote...
                      </button>
                    </div>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Alturas inconsistentes entre páginas (ex: `min-h-11 sm:h-8` misturado com `h-7.5` ou `h-10`), sem anel de foco `:focus-visible` acessível, e spinners injetados manualmente a cada botão.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<Button variant=\"...\" isLoading={...}>)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Tokens + Spinner Embutido
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">Variantes Semânticas Oficiais:</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button variant="default" size="sm" className="gap-1.5">
                        <Save className="size-3.5" />
                        Salvar Lançamento
                      </Button>
                      <Button variant="soft" size="sm" className="gap-1.5">
                        <Plus className="size-3.5" />
                        Nova Regra (Soft)
                      </Button>
                      <Button variant="outline" size="sm">
                        Cancelar
                      </Button>
                      <Button variant="danger" size="sm" className="gap-1.5">
                        <Trash2 className="size-3.5" />
                        Excluir
                      </Button>
                      <Button variant="ghost" size="sm">
                        Visualizar
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-dashed border-emerald-500/20">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-foreground">
                        Estado de Carregamento Integrado (<code className="font-mono text-primary text-[11px]">isLoading</code>):
                      </p>
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={simulateButtonAction}
                        className="h-6 text-[11px] gap-1"
                      >
                        <RefreshCw className="size-2.5" />
                        Testar Loading
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        isLoading={isButtonLoadingDemo}
                        loadingText="Salvando..."
                      >
                        Salvar Lote
                      </Button>
                      <Button
                        variant="soft"
                        size="sm"
                        isLoading={isButtonLoadingDemo}
                        loadingText="Sincronizando..."
                      >
                        Sincronizar
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        isLoading={isButtonLoadingDemo}
                        loadingText="Removendo..."
                      >
                        Remover
                      </Button>
                    </div>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Zero duplicação de JSX com spinners, acessibilidade com <code className="font-mono text-[11px]">aria-busy</code>, bloqueio de clique automático e variante <code className="font-mono text-[11px]">soft</code> elegante para ações secundárias.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 7. SEARCH INPUT SECTION (FASE 2) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "search") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  7
                </span>
                Campos de Busca Globais (SearchInput)
              </h2>
              <p className="text-xs text-muted-foreground">
                Unificação de mais de 20 implementações manuais de divs relativas com ícones absolutos em um componente padrão &lt;SearchInput&gt; com botão de limpar e spinner de debounce.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/search-input
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Implementação repetida em 14 arquivos)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    20 linhas de JSX por busca
                  </span>
                </div>

                <div className="space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Estrutura com posições absolutas manuais:
                  </p>

                  <div className="relative w-full max-w-sm">
                    <span className="absolute left-3 top-2.5 text-muted-foreground">
                      🔍
                    </span>
                    <input
                      type="text"
                      placeholder="Filtrar lançamentos..."
                      value={mockLegacySearch}
                      onChange={(e) => setMockLegacySearch(e.target.value)}
                      className="h-9 pl-8 pr-7 text-xs bg-card border border-border rounded-lg text-foreground w-full outline-none"
                    />
                    {mockLegacySearch && (
                      <button
                        type="button"
                        onClick={() => setMockLegacySearch("")}
                        className="absolute right-2 top-2 text-muted-foreground hover:text-foreground text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem estado de carregamento assíncrono (o usuário não sabe se o debounce da API ainda está buscando), alinhamentos milimétricos diferentes em cada tela e falta de atalho visual.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<SearchInput sizeVariant=\"...\" onClear={...} />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    1 única linha de JSX
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-foreground">Busca Dinâmica com Debounce e Limpeza:</p>
                    <SearchInput
                      placeholder="Filtrar lançamentos por SKU, valor ou cliente..."
                      value={mockSearchValue}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      onClear={() => setMockSearchValue("")}
                      isLoading={isSearchLoadingDemo}
                      shortcut="Ctrl+K"
                      wrapperClassName="w-full max-w-md"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Experimente digitar no campo acima para ver o spinner de debounce automático.
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-dashed border-emerald-500/20">
                    <p className="text-xs font-medium text-foreground">Escalas de Densidade:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          sizeVariant=&quot;sm&quot; (h-8 para barras de ferramentas)
                        </span>
                        <SearchInput
                          sizeVariant="sm"
                          placeholder="Busca rápida compacta..."
                          defaultValue="SKU-884"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-muted-foreground">
                          sizeVariant=&quot;xs&quot; (h-7 para filtros em tabelas)
                        </span>
                        <SearchInput
                          sizeVariant="xs"
                          placeholder="Filtro micro..."
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Ícone de lupa posicionado com base no tamanho, botão <code className="font-mono text-[11px]">X</code> para limpar com acessibilidade ARIA, badge de atalho (<code className="font-mono text-[11px]">Ctrl+K</code>) e spinner integrado.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 8. FORM CONTROLS & DENSITY (FASE 2) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "forms") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  8
                </span>
                Inputs & Densidade de Formulário
              </h2>
              <p className="text-xs text-muted-foreground">
                Padronização do componente &lt;Input&gt; com variantes de escala (<code className="font-mono text-primary text-[11px]">default</code>, <code className="font-mono text-primary text-[11px]">md</code>, <code className="font-mono text-primary text-[11px]">sm</code>, <code className="font-mono text-primary text-[11px]">xs</code>) e estados semânticos de validação.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/input
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Inputs com alturas arbitrárias)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Inconsistência visual
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-700">Razão Social / Nome:</label>
                    <input
                      type="text"
                      defaultValue="Fornecedor Principal Foxconn"
                      className="w-full px-3 py-2 border border-gray-300 rounded text-sm outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-gray-700">CNPJ / CPF Inválido:</label>
                    <input
                      type="text"
                      defaultValue="00.000.000/0000-00"
                      className="w-full px-3 py-2 border border-red-500 rounded text-sm text-red-600 outline-none"
                    />
                    <p className="text-[11px] text-red-500">Documento inválido ou já cadastrado.</p>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> No tema escuro, a borda <code className="text-rose-500">border-gray-300</code> gera contraste visual agressivo e a cor de texto de erro não respeita a paleta semântica <code className="text-rose-500">destructive</code> do sistema.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<Input sizeVariant=\"...\" />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Tokens Semânticos
                  </span>
                </div>

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground">
                      Razão Social / Nome:
                    </label>
                    <Input
                      sizeVariant="md"
                      value={formInputVal}
                      onChange={(e) => setFormInputVal(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-semibold text-foreground">
                        CNPJ / CPF com Validação Semântica:
                      </label>
                      <button
                        type="button"
                        onClick={() => setFormHasError((v) => !v)}
                        className="text-[11px] text-primary hover:underline cursor-pointer"
                      >
                        {formHasError ? "Remover Erro" : "Simular Erro"}
                      </button>
                    </div>
                    <Input
                      sizeVariant="md"
                      defaultValue="00.000.000/0000-00"
                      aria-invalid={formHasError}
                      className={cn(formHasError && "border-destructive text-destructive")}
                    />
                    {formHasError && (
                      <p className="text-[11px] text-destructive font-medium flex items-center gap-1">
                        <AlertCircle className="size-3" />
                        Documento inválido ou já cadastrado na base fiscal.
                      </p>
                    )}
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Cores de foco com <code className="font-mono text-[11px]">ring-ring/30</code>, estados de erro acessíveis via <code className="font-mono text-[11px]">aria-invalid</code> e 4 tamanhos de densidade perfeitamente integrados ao sistema.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 9. KPI CARDS SECTION (FASE 3) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "kpicards") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  9
                </span>
                Cards de Métricas Executivas (KpiCard)
              </h2>
              <p className="text-xs text-muted-foreground">
                Centralização dos cartões executivos de KPI com suporte nativo a <code className="font-mono text-primary text-[11px]">isLoading</code> (Skeleton harmonioso) e badges automáticos de tendência (<code className="font-mono text-primary text-[11px]">trend</code>).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="xs"
                variant="outline"
                onClick={simulateKpiToggle}
                className="h-6 text-[11px] gap-1"
              >
                <RefreshCw className="size-2.5" />
                Simular Skeleton Loading
              </Button>
              <span className="text-[11px] font-mono text-muted-foreground">
                @/components/layout/page/KpiCard
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Cards com HTML avulso ou sem Skeleton)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Flash de conteúdo branco
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 bg-white border border-gray-200 rounded-lg shadow-xs">
                      <p className="text-xs text-gray-500 font-medium">Receita MTD</p>
                      <p className="text-xl font-bold text-gray-900 mt-1">R$ 842.500,00</p>
                      <span className="text-[10px] text-green-600 font-medium mt-1 block">
                        +14.2% vs mês anterior
                      </span>
                    </div>
                    <div className="p-4 bg-white border border-gray-200 rounded-lg shadow-xs">
                      <p className="text-xs text-gray-500 font-medium">Pedidos Faturados</p>
                      <p className="text-xl font-bold text-gray-900 mt-1">1.428 un</p>
                      <span className="text-[10px] text-red-600 font-medium mt-1 block">
                        -3.1% vs meta
                      </span>
                    </div>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem dark mode adequado, quebra visual durante carregamento (layout shift / CLS) e ícones de tendência codificados manualmente em cada página.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<KpiCard trend={...} isLoading={...} />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Zero CLS + Skeleton Nativo
                  </span>
                </div>

                <div className="space-y-4">
                  <KpiGrid cols={2} className="mb-0">
                    <KpiCard
                      title="Receita MTD"
                      value="R$ 842.500,00"
                      numericValue={842500}
                      prefix="R$ "
                      decimals={2}
                      subtitle="Faturamento consolidado multicanal"
                      icon={<DollarSign className="size-3.5" />}
                      trend={{ value: "+14.2%", direction: "up", label: "vs M-1" }}
                      isLoading={isKpiLoadingDemo}
                    />
                    <KpiCard
                      title="Pedidos Faturados"
                      value="1.428 un"
                      numericValue={1428}
                      suffix=" un"
                      subtitle="Volume processado no período"
                      icon={<ShoppingCart className="size-3.5" />}
                      trend={{ value: "-3.1%", direction: "down", label: "vs meta" }}
                      isLoading={isKpiLoadingDemo}
                    />
                  </KpiGrid>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Prop <code className="font-mono text-[11px]">isLoading</code> integrada evita layout shifts, suporte a <code className="font-mono text-[11px]">NumberTicker</code> para transição suave de números e badge semântico com ícone SVG automático.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 10. EMPTY STATE SECTION (FASE 3) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "emptystates") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  10
                </span>
                Estados Vazios Padronizados (EmptyState)
              </h2>
              <p className="text-xs text-muted-foreground">
                Eliminação de textos crus desordenados em tabelas e seções vazias, centralizando ícone, mensagem orientativa e botão de ação em &lt;EmptyState&gt;.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/empty-state
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* ANTES */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-rose-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-rose-500" />
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                      Antes (Texto cru em td ou div genérica)
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Sem orientação ao usuário
                  </span>
                </div>

                <div className="space-y-4">
                  {/* Exemplo real retirado de compras/planejamento/page.tsx antes da padronização */}
                  <div className="p-8 text-center border border-dashed border-gray-300 rounded-lg">
                    <p className="text-xs text-gray-500 font-medium">Nenhum produto cadastrado neste pedido.</p>
                    <a href="#demo" className="text-xs text-blue-600 hover:underline mt-1 inline-block">
                      + Adicionar Primeiro Produto
                    </a>
                  </div>

                  <div className="bg-muted/40 p-3 rounded-lg text-xs font-mono text-muted-foreground">
                    <span className="text-rose-500 font-bold">Problemas:</span> Sem hierarquia visual, sem ícone representativo, ausência de atributos semânticos para leitores de tela e aparência desleixada.
                  </div>
                </div>
              </div>
            )}

            {/* DEPOIS */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-emerald-500/20">
                  <div className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      {"Depois (<EmptyState icon={...} action={...} />)"}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    Acessível + Call to Action
                  </span>
                </div>

                <div className="space-y-4">
                  <div className="border border-border rounded-xl bg-card">
                    <EmptyState
                      size="sm"
                      icon={<Package />}
                      title="Nenhum produto cadastrado neste pedido"
                      description="Adicione itens do catálogo ou insira novos produtos diretamente na ordem de compra."
                      action={
                        <Button size="sm" variant="soft" className="gap-1.5">
                          <Plus className="size-3.5" />
                          Adicionar Primeiro Produto
                        </Button>
                      }
                    />
                  </div>

                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-lg text-xs text-foreground">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">Benefícios:</span> Círculo de ícone com token semântico, atributos <code className="font-mono text-[11px]">role=&quot;status&quot;</code>, botão de ação padronizado e 3 tamanhos (<code className="font-mono text-[11px]">compact</code> para tabelas, <code className="font-mono text-[11px]">sm</code> para painéis e <code className="font-mono text-[11px]">default</code> para páginas inteiras).
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 11. CARDS & SURFACES SECTION (FASE 3) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "cards") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  11
                </span>
                Superfícies & Contêineres (Card)
              </h2>
              <p className="text-xs text-muted-foreground">
                Padronização do componente &lt;Card&gt; com variantes de elevação e estado interativo (<code className="font-mono text-primary text-[11px]">default</code>, <code className="font-mono text-primary text-[11px]">muted</code>, <code className="font-mono text-primary text-[11px]">interactive</code>).
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/card
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card variant="default">
              <CardHeader>
                <CardTitle className="text-sm">Card Padrão (Default)</CardTitle>
                <CardDescription className="text-xs">Superfície base bg-card com borda fina.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">Ideal para painéis analíticos e tabelas.</p>
              </CardContent>
            </Card>

            <Card variant="muted">
              <CardHeader>
                <CardTitle className="text-sm">Card Sutil (Muted)</CardTitle>
                <CardDescription className="text-xs">Superfície atenuada bg-muted/30.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">Ideal para blocos de contexto ou notas.</p>
              </CardContent>
            </Card>

            <Card variant="interactive">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm">Card Clicável (Interactive)</CardTitle>
                  <Badge variant="success" size="xs">Ativo</Badge>
                </div>
                <CardDescription className="text-xs">Hover com realce de borda e escala suave.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-primary font-medium flex items-center gap-1">
                  Clique para abrir detalhes →
                </p>
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 12. DIALOGS SECTION (FASE 3) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "dialogs") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  12
                </span>
                Modais & Superfícies Flutuantes (Dialog)
              </h2>
              <p className="text-xs text-muted-foreground">
                Padronização do fluxo de modais com cabeçalho semântico, corpo com rolagem segura e rodapé de ações com botão assíncrono.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              @/components/ui/dialog
            </span>
          </div>

          <div className="p-6 border border-border bg-card rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1 text-center sm:text-left">
              <h4 className="text-sm font-semibold text-foreground">
                Demonstração de Modal Padronizado do Pareto 3.0
              </h4>
              <p className="text-xs text-muted-foreground">
                Experimente abrir o modal para testar o backdrop blur, tipografia semântica e rodapé com ação assíncrona.
              </p>
            </div>

            <Button
              variant="default"
              size="sm"
              onClick={() => setIsDemoDialogOpen(true)}
              className="gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className="size-3.5" />
              Abrir Modal de Exemplo
            </Button>
          </div>

          <Dialog open={isDemoDialogOpen} onOpenChange={setIsDemoDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Confirmar Conciliação Bancária</DialogTitle>
                <DialogDescription>
                  Esta ação marcará 14 lançamentos como liquidados e atualizará o saldo da conta corrente Cora.
                </DialogDescription>
              </DialogHeader>

              <div className="py-2 space-y-3">
                <Alert variant="info" size="compact">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs">Total a liquidar: <strong>R$ 38.450,00</strong></span>
                  </div>
                </Alert>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-foreground">Observação do Lote:</label>
                  <Input sizeVariant="sm" defaultValue="Lote automático gerado via API Cora" />
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsDemoDialogOpen(false)}
                  disabled={isDialogSubmitting}
                >
                  Cancelar
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  isLoading={isDialogSubmitting}
                  loadingText="Liquidando..."
                  onClick={handleDialogSubmit}
                >
                  Confirmar Liquidação
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 13. TABELAS & SKELETONS (FASE 4) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "tables") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  13
                </span>
                Tabelas Semânticas, Skeletons & Estados Vazios (Fase 4)
              </h2>
              <p className="text-xs text-muted-foreground">
                Padronização com <code>&lt;Table&gt;</code>, <code>&lt;TableSkeleton&gt;</code> anti-layout-shift e <code>&lt;TableEmpty&gt;</code> orientativo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={simulateTableReload}
                isLoading={tableLoadingDemo}
                loadingText="Carregando..."
                className="text-xs h-7 cursor-pointer"
              >
                <RefreshCw className="size-3 mr-1" />
                Simular Skeleton
              </Button>
              <Button
                variant={tableEmptyDemo ? "default" : "outline"}
                size="sm"
                onClick={() => setTableEmptyDemo(!tableEmptyDemo)}
                className="text-xs h-7 cursor-pointer"
              >
                {tableEmptyDemo ? "Restaurar Dados" : "Simular Vazio"}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LADO A: DEPOIS (PADRONIZADO) */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="success" size="xs">
                      DEPOIS (Padronizado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      &lt;Table&gt; + &lt;TableSkeleton&gt; + &lt;TableEmpty&gt;
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Sem Layout Shift
                  </span>
                </div>

                <div className="rounded-lg border border-border overflow-hidden bg-card">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead className="w-[120px] font-semibold text-foreground">ID Pedido</TableHead>
                        <TableHead className="font-semibold text-foreground">Cliente</TableHead>
                        <TableHead className="font-semibold text-foreground">Status</TableHead>
                        <TableHead className="text-right font-semibold text-foreground">Total (R$)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tableLoadingDemo ? (
                        <TableSkeleton columns={4} rows={3} />
                      ) : tableEmptyDemo ? (
                        <TableEmpty
                          colSpan={4}
                          title="Nenhum pedido localizado"
                          description="Não há transações para os filtros atuais selecionados."
                          action={
                            <Button
                              variant="soft"
                              size="xs"
                              onClick={() => setTableEmptyDemo(false)}
                            >
                              Restaurar Tabela
                            </Button>
                          }
                        />
                      ) : (
                        MOCK_ORDERS.slice(0, 3).map((order) => (
                          <TableRow key={order.id}>
                            <TableCell className="font-mono font-medium text-xs text-primary">
                              {order.id}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="font-medium text-xs text-foreground">{order.customer}</span>
                                <span className="text-[11px] font-mono text-muted-foreground">{order.sku}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  order.status === "completed"
                                    ? "success"
                                    : order.status === "processing"
                                    ? "info"
                                    : order.status === "pending"
                                    ? "warning"
                                    : "danger"
                                }
                                size="xs"
                                dot
                              >
                                {order.status === "completed"
                                  ? "Concluído"
                                  : order.status === "processing"
                                  ? "Em Trânsito"
                                  : order.status === "pending"
                                  ? "Pendente"
                                  : "Falha"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono text-xs font-semibold text-foreground">
                              {order.total.toLocaleString("pt-BR", {
                                style: "currency",
                                currency: "BRL",
                              })}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

                <div className="p-3 bg-card rounded-lg border border-border text-xs space-y-1 text-muted-foreground">
                  <p className="font-medium text-foreground">Vantagens Técnicas:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li>Larguras de coluna preservadas perfeitamente durante loading com shimmer.</li>
                    <li>Tag <code>&lt;TableEmpty&gt;</code> integrada com o <code>&lt;EmptyState&gt;</code> global e botão de recuperação.</li>
                    <li>Zero estilos inline e compatibilidade total com modo claro/escuro.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* LADO B: ANTES (LEGADO) */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4 opacity-80">
                <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="danger" size="xs">
                      ANTES (Legado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      &lt;table className=&quot;w-full text-left text-xs&quot;&gt;
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-rose-500">
                    Layout Shift & Spinner Isolado
                  </span>
                </div>

                <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-950">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400">
                        <th className="p-2 font-semibold">ID</th>
                        <th className="p-2 font-semibold">Cliente</th>
                        <th className="p-2 font-semibold">Status</th>
                        <th className="p-2 text-right font-semibold">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tableLoadingDemo ? (
                        <tr>
                          <td colSpan={4} className="p-8 text-center">
                            <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600 mb-2"></div>
                            <p className="text-xs text-zinc-500">Carregando registros...</p>
                          </td>
                        </tr>
                      ) : tableEmptyDemo ? (
                        <tr>
                          <td colSpan={4} className="p-4 text-center text-zinc-400 italic">
                            Nenhum registro encontrado.
                          </td>
                        </tr>
                      ) : (
                        MOCK_ORDERS.slice(0, 3).map((order) => (
                          <tr key={order.id} className="border-b border-zinc-100 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900">
                            <td className="p-2 font-mono text-blue-600">{order.id}</td>
                            <td className="p-2">{order.customer}</td>
                            <td className="p-2">
                              <span className="px-2 py-0.5 rounded text-[10px] bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">
                                {order.status}
                              </span>
                            </td>
                            <td className="p-2 text-right font-mono">R$ {order.total.toFixed(2)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="p-3 bg-rose-50/50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                  <p className="font-semibold">Problemas Identificados no Legado:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li>Spinner centralizado altera a altura da tabela bruscamente (CLS - Cumulative Layout Shift).</li>
                    <li>Sem acessibilidade semântica (ausência de slots e ARIA status no loading).</li>
                    <li>Estado vazio sem ação de contingência ou orientação de busca.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 14. PAGINAÇÃO UNIVERSAL (FASE 4) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "pagination") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  14
                </span>
                Paginação Universal & Primitivas ARIA (Fase 4)
              </h2>
              <p className="text-xs text-muted-foreground">
                Eliminação de mais de 300 linhas de código duplicado entre <code>PostingList</code>, <code>PurchasesExplorer</code>, <code>AdsTableAstryx</code> e <code>Inventário</code>.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              Acessibilidade WCAG 2.2 AA
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LADO A: DEPOIS (PADRONIZADO) */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-5">
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="success" size="xs">
                      DEPOIS (Padronizado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      &lt;DataTablePagination /&gt;
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    1 linha declarativa
                  </span>
                </div>

                {/* Exemplo 1: Barra Completa de Paginação */}
                <div className="p-4 bg-card rounded-xl border border-border space-y-4">
                  <span className="text-xs font-semibold text-foreground block">
                    1. Barra de Paginação Completa com Seletor de Linhas e Contagem:
                  </span>

                  <DataTablePagination
                    currentPage={tableDemoPage}
                    totalPages={Math.ceil(MOCK_ORDERS.length / tableDemoPageSize)}
                    onPageChange={setTableDemoPage}
                    totalItems={MOCK_ORDERS.length}
                    pageSize={tableDemoPageSize}
                    pageSizeOptions={[2, 4, 6, 10]}
                    onPageSizeChange={(size) => {
                      setTableDemoPageSize(size);
                      setTableDemoPage(1);
                    }}
                    itemLabel="pedidos"
                  />
                </div>

                {/* Exemplo 2: Primitivas shadcn low-level */}
                <div className="p-4 bg-card rounded-xl border border-border space-y-3">
                  <span className="text-xs font-semibold text-foreground block">
                    2. Primitivas Componíveis (&lt;Pagination&gt;, &lt;PaginationLink&gt;, &lt;PaginationEllipsis&gt;):
                  </span>
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          disabled={tableDemoPage <= 1}
                          onClick={() => setTableDemoPage((p) => Math.max(p - 1, 1))}
                        />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationLink isActive={tableDemoPage === 1} onClick={() => setTableDemoPage(1)}>
                          1
                        </PaginationLink>
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationLink isActive={tableDemoPage === 2} onClick={() => setTableDemoPage(2)}>
                          2
                        </PaginationLink>
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationLink isActive={tableDemoPage === 5} onClick={() => setTableDemoPage(5)}>
                          5
                        </PaginationLink>
                      </PaginationItem>
                      <PaginationItem>
                        <PaginationNext
                          disabled={tableDemoPage >= 5}
                          onClick={() => setTableDemoPage((p) => Math.min(p + 1, 5))}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>

                <div className="p-3 bg-card rounded-lg border border-border text-xs space-y-1 text-muted-foreground">
                  <p className="font-medium text-foreground">Ganhos Imediatos:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li>Cálculo de reticências centralizado e 100% testado (sem erros de overflow de páginas).</li>
                    <li>Atributos <code>aria-label=&quot;paginação&quot;</code> e <code>aria-current=&quot;page&quot;</code> nativos.</li>
                    <li>Design responsivo: colapsa graciosamente em telas mobile.</li>
                  </ul>
                </div>
              </div>
            )}

            {/* LADO B: ANTES (LEGADO) */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-5 opacity-80">
                <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="danger" size="xs">
                      ANTES (Legado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      60+ linhas manuais repetidas
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-rose-500">
                    Código Duplicado 4x
                  </span>
                </div>

                <div className="p-4 bg-white dark:bg-zinc-950 rounded-xl border border-zinc-200 dark:border-zinc-800 space-y-4">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 block">
                    Implementação Manual Duplicada em cada Tela:
                  </span>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
                    <div className="flex items-center gap-2">
                      <span>Rows per page</span>
                      <div className="border px-2 py-0.5 rounded text-xs border-zinc-300 bg-zinc-100 dark:bg-zinc-800 dark:border-zinc-700">
                        10
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span>1 - 4 de 10 itens</span>
                      <div className="flex items-center gap-1">
                        <button className="w-7 h-7 flex items-center justify-center border border-zinc-300 dark:border-zinc-700 rounded text-xs">
                          &lt;
                        </button>
                        <button className="w-7 h-7 flex items-center justify-center border border-zinc-400 bg-zinc-200 dark:bg-zinc-800 rounded text-xs font-bold">
                          1
                        </button>
                        <button className="w-7 h-7 flex items-center justify-center rounded text-xs">
                          2
                        </button>
                        <span>...</span>
                        <button className="w-7 h-7 flex items-center justify-center border border-zinc-300 dark:border-zinc-700 rounded text-xs">
                          &gt;
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-rose-50/50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                  <p className="font-semibold">Inconsistências Encontradas no Código Legado:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li>Telas criavam dropdowns manuais com <code>fixed inset-0 z-20</code> para fechar o seletor.</li>
                    <li>Cálculos de reticências variavam (<code>Math.abs(page - cur) &lt;= 1</code> vs <code>totalPages &lt;= 5</code>).</li>
                    <li>Cores como <code>bg-slate-100 dark:bg-zinc-800</code> hardcoded em vez de tokens de tema.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 15. DATA TABLE SHELL (FASE 4) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "shells") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  15
                </span>
                Containers de Tabela Completos (&lt;DataTableShell&gt;) (Fase 4)
              </h2>
              <p className="text-xs text-muted-foreground">
                Container unificado com Toolbar de busca, ações de cabeçalho, loading integrado e paginação acoplada.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              Layout de Produção
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* LADO A: DEPOIS (PADRONIZADO) */}
            {(viewMode === "split" || viewMode === "after-only") && (
              <div className="border border-emerald-500/30 bg-emerald-500/[0.02] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-emerald-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="success" size="xs">
                      DEPOIS (Padronizado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      &lt;DataTableShell&gt; All-in-One
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    100% Tokenizado
                  </span>
                </div>

                <DataTableShell
                  title="Operações Comerciais"
                  subtitle="Controle de faturamento e status de entrega"
                  count={`${MOCK_ORDERS.length} registros`}
                  headerActions={
                    <Button variant="soft" size="xs" className="h-7 gap-1">
                      <Download className="size-3" />
                      Exportar
                    </Button>
                  }
                  toolbar={
                    <div className="flex flex-wrap items-center justify-between w-full gap-3">
                      <SearchInput
                        placeholder="Filtrar por SKU ou cliente..."
                        sizeVariant="sm"
                        className="max-w-xs"
                      />
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5">
                          <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                          Filtros
                        </Button>
                      </div>
                    </div>
                  }
                  isLoading={tableLoadingDemo}
                  loadingCols={4}
                  loadingRows={3}
                  isEmpty={tableEmptyDemo}
                  footer={
                    <DataTablePagination
                      currentPage={tableDemoPage}
                      totalPages={Math.ceil(MOCK_ORDERS.length / tableDemoPageSize)}
                      onPageChange={setTableDemoPage}
                      totalItems={MOCK_ORDERS.length}
                      pageSize={tableDemoPageSize}
                      pageSizeOptions={[2, 4, 8]}
                      onPageSizeChange={(size) => {
                        setTableDemoPageSize(size);
                        setTableDemoPage(1);
                      }}
                      itemLabel="operações"
                    />
                  }
                >
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/20">
                        <TableHead className="font-semibold text-foreground">ID</TableHead>
                        <TableHead className="font-semibold text-foreground">Cliente</TableHead>
                        <TableHead className="font-semibold text-foreground">Status</TableHead>
                        <TableHead className="text-right font-semibold text-foreground">Valor</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {MOCK_ORDERS.slice(
                        (tableDemoPage - 1) * tableDemoPageSize,
                        tableDemoPage * tableDemoPageSize
                      ).map((order) => (
                        <TableRow key={order.id}>
                          <TableCell className="font-mono text-xs font-semibold text-primary">
                            {order.id}
                          </TableCell>
                          <TableCell className="text-xs">{order.customer}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                order.status === "completed"
                                  ? "success"
                                  : order.status === "processing"
                                  ? "info"
                                  : order.status === "pending"
                                  ? "warning"
                                  : "danger"
                              }
                              size="xs"
                              dot
                            >
                              {order.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs font-bold">
                            {order.total.toLocaleString("pt-BR", {
                              style: "currency",
                              currency: "BRL",
                            })}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </DataTableShell>
              </div>
            )}

            {/* LADO B: ANTES (LEGADO) */}
            {(viewMode === "split" || viewMode === "before-only") && (
              <div className="border border-rose-500/30 bg-rose-500/[0.02] rounded-xl p-5 space-y-4 opacity-80">
                <div className="flex items-center justify-between border-b border-rose-500/20 pb-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="danger" size="xs">
                      ANTES (Legado)
                    </Badge>
                    <span className="text-xs font-medium text-foreground">
                      Contêineres com divs manuais
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-rose-500">
                    Bordas e Paddings Conflitantes
                  </span>
                </div>

                <div className="border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden bg-white dark:bg-zinc-950 shadow-sm text-xs">
                  {/* Cabeçalho Manual */}
                  <div className="p-3 bg-zinc-100 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center">
                    <span className="font-bold text-zinc-800 dark:text-zinc-200">Operações Comerciais</span>
                    <span className="text-[10px] bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded">10 itens</span>
                  </div>

                  {/* Toolbar Manual */}
                  <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 flex gap-2">
                    <input
                      type="text"
                      placeholder="Pesquisa manual..."
                      className="border border-zinc-300 dark:border-zinc-700 rounded px-2 py-1 text-xs w-full"
                      readOnly
                    />
                  </div>

                  {/* Tabela Bruta */}
                  <div className="p-3 text-zinc-500">
                    <p className="italic mb-2 text-zinc-400">Tabela sem container de overflow com scroll quebrado em mobile.</p>
                    <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      <div className="py-1.5 flex justify-between">
                        <span>PED-9801 - Tech Solutions</span>
                        <span className="font-bold text-green-600">R$ 1.890,50</span>
                      </div>
                      <div className="py-1.5 flex justify-between">
                        <span>PED-9802 - Global Logistics</span>
                        <span className="font-bold text-blue-600">R$ 450,00</span>
                      </div>
                    </div>
                  </div>

                  {/* Rodapé Manual */}
                  <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 text-[11px] flex justify-between">
                    <span>Página 1 de 3</span>
                    <span>Anterior | Próximo</span>
                  </div>
                </div>

                <div className="p-3 bg-rose-50/50 dark:bg-rose-950/20 rounded-lg border border-rose-200 dark:border-rose-900/40 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                  <p className="font-semibold">Pontos Críticos Corrigidos pelo DataTableShell:</p>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    <li>Contêiner de rolagem horizontal nativo com <code>overflow-x-auto</code>.</li>
                    <li>Prop <code>headerActions</code> posicionada com alinhamento flexível e sem desalinhamento em mobile.</li>
                    <li>Skeletons automáticos de carregamento sem precisar escrever lógica de colunas manualmente.</li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 16. CENÁRIO INTEGRADO COMPLETO (FASES 1, 2, 3 E 4) */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "integrated") && (
        <section className="space-y-4 pt-4 border-t border-border/80">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  16
                </span>
                Cenário Integrado em Tela Real (Cockpit de Gestão Completo)
              </h2>
              <p className="text-xs text-muted-foreground">
                Demonstração prática de todos os componentes unificados da Fase 1, Fase 2 e Fase 3 trabalhando em harmonia visual e acessibilidade estrita.
              </p>
            </div>
            <span className="text-[11px] font-mono text-muted-foreground">
              Simulação de Produção
            </span>
          </div>

          <div className="border border-border bg-card rounded-2xl p-6 shadow-sm space-y-6 max-w-4xl mx-auto">
            {/* Header do Card Integrado */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-border">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-foreground">
                    Painel de Inteligência de Estoque & Vendas MTD
                  </h3>
                  <Badge variant="success" size="xs" dot pulse>
                    Tempo Real
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Amostra hipotética de 1.000 produtos monitorados e faturamento consolidado multicanal.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={simulateRefresh}
                  isLoading={isRefreshingMock}
                  loadingText="Atualizando..."
                  className="text-xs h-8 cursor-pointer"
                >
                  <RefreshCw className="size-3.5" />
                  Sincronizar
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  className="text-xs h-8 gap-1.5 cursor-pointer"
                >
                  <Send className="size-3.5" />
                  Emitir Relatório
                </Button>
              </div>
            </div>

            {/* Barra de Busca Global e Filtro Rápido (Fase 2) */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <SearchInput
                placeholder="Filtrar por SKU, produto ou categoria..."
                value={mockSearchValue}
                onChange={(e) => handleSearchChange(e.target.value)}
                onClear={() => setMockSearchValue("")}
                isLoading={isSearchLoadingDemo}
                shortcut="Ctrl+K"
                wrapperClassName="w-full sm:max-w-md"
              />
              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Badge variant="outline" size="sm">
                  Exibindo {MOCK_SKUS.length} de 1.000 itens
                </Badge>
              </div>
            </div>

            {/* Alerta de aviso compacto */}
            <Alert variant="warning" size="compact">
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Aviso: 2 marketplaces apresentaram latência na última hora. Exibindo snapshot de 16:40.
                  </span>
                </div>
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
                  Cache ativo
                </span>
              </div>
            </Alert>

            {/* Filtros em Pill */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Filtrar Canal:</span>
                <span className="text-xs font-mono text-muted-foreground">
                  Canal ativo: <span className="font-bold text-foreground uppercase">{selectedPill}</span>
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Pill
                  label="Todos os Canais (R$ 842.500)"
                  onClick={() => setSelectedPill("todos")}
                  className={cn(
                    selectedPill === "todos" && "bg-primary text-primary-foreground border-primary"
                  )}
                />
                <Pill
                  label="Mercado Livre (R$ 512.000)"
                  onClick={() => setSelectedPill("ml")}
                  className={cn(
                    selectedPill === "ml" && "bg-primary text-primary-foreground border-primary"
                  )}
                />
                <Pill
                  label="Amazon (R$ 210.500)"
                  onClick={() => setSelectedPill("amazon")}
                  className={cn(
                    selectedPill === "amazon" && "bg-primary text-primary-foreground border-primary"
                  )}
                />
                <Pill
                  label="Shopee (R$ 120.000)"
                  onClick={() => setSelectedPill("shopee")}
                  className={cn(
                    selectedPill === "shopee" && "bg-primary text-primary-foreground border-primary"
                  )}
                />
              </div>
            </div>

            {/* Grid com Barras de Progresso e Métricas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 bg-muted/20 border border-border/70 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">Meta Faturamento</span>
                  <Badge variant="default" size="xs">
                    {demoProgress}%
                  </Badge>
                </div>
                <p className="text-lg font-bold font-mono text-foreground">
                  R$ 842.500 <span className="text-xs text-muted-foreground font-normal">/ R$ 1M</span>
                </p>
                <ProgressBar value={demoProgress} color="primary" />
              </div>

              <div className="p-4 bg-muted/20 border border-border/70 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">Margem Bruta MTD</span>
                  <Badge variant="success" size="xs">
                    64.2%
                  </Badge>
                </div>
                <p className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  +12.4% <span className="text-xs text-muted-foreground font-normal">vs mês anterior</span>
                </p>
                <ProgressBar value={64.2} color="emerald" />
              </div>

              <div className="p-4 bg-muted/20 border border-border/70 rounded-xl space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-muted-foreground">Risco de Ruptura</span>
                  <Badge variant="danger" size="xs" dot pulse>
                    3 SKUs
                  </Badge>
                </div>
                <p className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400">
                  15.0% <span className="text-xs text-muted-foreground font-normal">amostra em risco</span>
                </p>
                <ProgressBar value={15} color="rose" />
              </div>
            </div>

            {/* Tabela Resumo com Badges e Linhas Padronizadas */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-semibold text-foreground">
                Últimos SKUs com Atualização de Nível:
              </span>
              <div className="border border-border rounded-lg overflow-hidden divide-y divide-border">
                {MOCK_SKUS.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 text-xs hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">{item.name}</span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        SKU: {item.sku}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-foreground font-semibold">
                        Qtd: {item.stock}
                      </span>
                      <Badge
                        variant={item.badgeVariant}
                        size="xs"
                        dot={item.dot}
                        pulse={item.pulse}
                      >
                        {item.badgeText}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 17. CROSS-THEME CONSISTENCY — FASE 5 */}
      {/* ------------------------------------------------------------- */}
      {(activeTab === "all" || activeTab === "cross-theme") && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-foreground flex items-center gap-2">
                <span className="size-5 rounded bg-primary/10 text-primary flex items-center justify-center text-xs font-mono font-bold">
                  17
                </span>
                Consistência Cross-Theme — Fase 5
              </h2>
              <p className="text-xs text-muted-foreground">
                Tokens semânticos garantem aparência correta nos 3 temas sem classes duplicadas
                (<code className="font-mono">dark:</code> / <code className="font-mono">sepia:</code>).
                Antes: textos e fundos quebravam no Sepia. Depois: todos os tokens
                respondem ao tema ativo.
              </p>
            </div>
          </div>

          {/* ─── Antes vs Depois ─── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* ANTES */}
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/5 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-rose-500 block" />
                <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wide">Antes — Classes Hardcoded</span>
              </div>

              {/* Card de entrada com cores manuais — simulado como texto inline */}
              <div className="rounded-lg border border-[#e2e8f0] bg-white p-4 space-y-2 shadow-sm">
                <p className="text-xs text-[#64748b] font-mono">Kardex — Extrato de Movimentação</p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-[#0f172a] font-semibold">Entrada (IN)</span>
                  <span className="text-[#0f172a] font-mono">+120 <span className="text-[#94a3b8] text-xs">un</span></span>
                </div>
                <div className="flex justify-between items-center text-xs text-[#64748b]">
                  <span>12/09/2026</span>
                  <span className="bg-[#f8fafc] border border-[#e2e8f0] rounded px-2 py-0.5 text-[#0f172a]">NF-e 99821</span>
                </div>
              </div>
              <div className="text-[10px] font-mono text-rose-600/80 bg-rose-50 border border-rose-100 rounded px-3 py-2 space-y-0.5">
                <p><code>text-slate-900 dark:text-white</code> → quebra no sepia</p>
                <p><code>bg-white dark:bg-[#111]</code> → hardcoded, não adapta</p>
                <p><code>border-slate-200 dark:border-white/5</code> → duplicado por tema</p>
                <p><code>text-slate-500 dark:text-slate-400</code> → 2 variantes manuais</p>
              </div>
            </div>

            {/* DEPOIS */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/5 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 block" />
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Depois — Tokens Semânticos</span>
              </div>

              {/* Card de entrada com tokens — usa o tema ativo real */}
              <div className="rounded-lg border border-border bg-card p-4 space-y-2 shadow-sm">
                <p className="text-xs text-muted-foreground font-mono">Kardex — Extrato de Movimentação</p>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-foreground font-semibold">Entrada (IN)</span>
                  <span className="text-foreground font-mono">+120 <span className="text-muted-foreground text-xs">un</span></span>
                </div>
                <div className="flex justify-between items-center text-xs text-muted-foreground">
                  <span>12/09/2026</span>
                  <span className="bg-muted border border-border rounded px-2 py-0.5 text-foreground">NF-e 99821</span>
                </div>
              </div>
              <div className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-100 dark:border-emerald-500/20 rounded px-3 py-2 space-y-0.5">
                <p><code>text-foreground</code> → funciona em light/dark/sepia</p>
                <p><code>bg-card</code> → adapta ao tema ativo</p>
                <p><code>border-border</code> → token único, sem duplicação</p>
                <p><code>text-muted-foreground</code> → 1 classe, 3 temas</p>
              </div>
            </div>
          </div>

          {/* ─── Painel de Tokens ─── */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <h3 className="text-sm font-semibold text-foreground">Mapa de Substituição — Fase 5</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/40 border-b border-border">
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Classe Hardcoded (Antes)</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Token Semântico (Depois)</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Tema Sepia Antes</th>
                    <th className="text-left px-3 py-2 font-semibold text-muted-foreground">Tema Sepia Depois</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border font-mono">
                  {[
                    { before: "text-slate-900 dark:text-white", after: "text-foreground", sepiaBefore: "#0f172a (errado)", sepiaAfter: "#262320 (correto)" },
                    { before: "text-slate-500 dark:text-slate-400", after: "text-muted-foreground", sepiaBefore: "#64748b (ok)", sepiaAfter: "#6b6560 (correto)" },
                    { before: "bg-white dark:bg-[#111]", after: "bg-card", sepiaBefore: "branco (errado)", sepiaAfter: "#f5f2ea (correto)" },
                    { before: "bg-slate-50 dark:bg-slate-900", after: "bg-muted/40", sepiaBefore: "#f8fafc (ok)", sepiaAfter: "sepia/40 (correto)" },
                    { before: "border-slate-200 dark:border-white/10", after: "border-border", sepiaBefore: "#e2e8f0 (ok)", sepiaAfter: "#d8c9b0 (correto)" },
                    { before: "hover:bg-slate-50 dark:hover:bg-white/5", after: "hover:bg-muted/30", sepiaBefore: "#f8fafc (ok)", sepiaAfter: "sepia/30 (correto)" },
                    { before: "bg-slate-50 dark:bg-[#0a0a0a]", after: "bg-muted/40", sepiaBefore: "#f8fafc (ok)", sepiaAfter: "sepia/40 (correto)" },
                    { before: "divide-slate-100 dark:divide-white/5", after: "divide-border", sepiaBefore: "#f1f5f9 (ok)", sepiaAfter: "#d8c9b0 (correto)" },
                  ].map((row, i) => (
                    <tr key={i} className="hover:bg-muted/20 transition-colors">
                      <td className="px-3 py-2 text-rose-600 dark:text-rose-400">{row.before}</td>
                      <td className="px-3 py-2 text-emerald-700 dark:text-emerald-400 font-semibold">{row.after}</td>
                      <td className="px-3 py-2 text-rose-500/80">{row.sepiaBefore}</td>
                      <td className="px-3 py-2 text-emerald-600 dark:text-emerald-400">{row.sepiaAfter}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ─── Arquivos Corrigidos ─── */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Arquivos Corrigidos — Fase 5</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { file: "src/app/(auth)/layout.tsx", changes: "bg-background, text-foreground, bg-card, border-border" },
                { file: "src/app/vendas/luneta/[period]/page.tsx", changes: "text-foreground, border-border, bg-muted/40" },
                { file: "src/app/vendas/luneta/[period]/weekly/page.tsx", changes: "badge, células, hover states, paginação" },
                { file: "src/app/vendas/luneta/[period]/overview/page.tsx", changes: "cards dark, tabela header, KPIs" },
                { file: "src/app/vendas/inventario/[sku]/page.tsx", changes: "header, galeria, kardex, modais step 1/2/3, DataTablePagination" },
              ].map((item, i) => (
                <div key={i} className="flex gap-2 items-start p-3 bg-muted/20 border border-border rounded-lg">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1 shrink-0" />
                  <div>
                    <p className="font-mono text-xs text-foreground font-semibold">{item.file}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{item.changes}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Footer info */}
      <div className="text-center py-6 border-t border-border text-xs text-muted-foreground space-y-1">
        <p className="font-medium text-foreground">
          Pareto 3.0 Design System Standard — Fases 1–5 Concluídas com Sucesso ✓
        </p>
        <p>
          Base de referência visual: <code className="text-primary font-mono">/vendas</code> e tokens Tailwind v4 semânticos em <code className="text-primary font-mono">globals.css</code>.
        </p>
      </div>
    </div>
  );
}
