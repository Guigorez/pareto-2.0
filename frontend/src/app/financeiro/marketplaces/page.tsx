"use client";

import Link from "next/link";
import React, { useState, useRef, useCallback, useMemo, useEffect } from "react";
import {
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Store,
  Search,
  X,
  ShieldCheck,
  ArrowRight,
  CheckSquare,
  ClipboardCheck,
  Maximize2,
  MessageSquare,
  ChevronRight,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import {
  useUploadMarketplace,
  useMarketplaceSummary,
  useConsolidationPreview,
  useConfirmConsolidation,
} from "@/hooks/use-marketplace";
import type {
  MarketplaceKey,
  MarketplaceSummaryItem,
  MarketplaceUploadResponse,
} from "@/types/marketplace";
import { MARKETPLACE_LABELS } from "@/types/marketplace";
import { SmartMonthPicker } from "@/components/ui/smart-calendar";
import { Spinner } from "@/components/ui/spinner";
import { useMyCapability } from "@/hooks/use-organization";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  SpreadsheetWorkbench,
  type WorkbenchRow,
} from "@/components/aurora/SpreadsheetWorkbench";
import { useSpreadsheetWorkbench } from "@/components/aurora/SpreadsheetWorkbenchContext";
import {
  MARKETPLACE_IMPORT_ACCEPT,
  describeDuplicateMarketplaceFile,
  describeImportRequestError,
  fileExtension,
  formatImportFileSize,
  importFileFingerprint,
  validateMarketplaceImportFile,
  type SentMarketplaceFile,
} from "./import-file";
import styles from "./marketplaces-aurora.module.css";

const currencyFormatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmt = (val: number) => currencyFormatter.format(val);
const safeCurrency = (val: number) => fmt(Math.abs(val) < 0.005 ? 0 : val);

interface ChannelPresentation {
  color: string;
  logo?: string;
  logoBg?: string;
}

const CHANNEL_PRESENTATION: Record<string, ChannelPresentation> = {
  mercado_livre: { color: "#e8c55a", logo: "/logos/mercado-livre.svg", logoBg: "#ffe505" },
  amazon: { color: "#e89c5b", logo: "/logos/amazon.svg", logoBg: "#ffffff" },
  shopee: { color: "#e07668", logo: "/logos/shopee.svg" },
  site: { color: "#a489eb", logo: "/logos/site.svg", logoBg: "var(--aurora-tint)" },
  magalu: { color: "#5cb3c9", logo: "/logos/magalu.svg" },
  tiktok: { color: "#77738a", logo: "/logos/tiktok.svg", logoBg: "#121119" },
  olist: { color: "#7d8fd9" },
  madeira_madeira: { color: "#8bbfa0" },
};

const BASE_CHANNELS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "mercado_livre", label: "Mercado Livre" },
  { key: "amazon", label: "Amazon" },
  { key: "shopee", label: "Shopee" },
  { key: "site", label: "Loja Própria" },
  { key: "magalu", label: "Magalu" },
];

const FALLBACK_CHANNEL_COLOR = "#8a8696";

function TableEmpty({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className={styles.tableEmpty} role="status">
      <span className={styles.tableEmptyIcon} aria-hidden="true">
        {icon}
      </span>
      <div>
        <p className={styles.tableEmptyTitle}>{title}</p>
        <p className={styles.tableEmptyDesc}>{description}</p>
      </div>
    </div>
  );
}

export default function MarketplacePage() {
  const [innerTab, setInnerTab] = useState<"consolidation" | "summary">("consolidation");
  const [pillTab, setPillTab] = useState<"upload" | "matches" | "divergence" | "gap">("upload");

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const selectedMonthNumber = selectedDate.getMonth() + 1;
  const selectedYear = selectedDate.getFullYear();
  const periodLabel = format(selectedDate, "MMM yyyy", { locale: ptBR }).replace(".", "");

  const [lastResult, setLastResult] = useState<MarketplaceUploadResponse | null>(null);
  const [searchTableQuery, setSearchTableQuery] = useState("");

  // Seleção local: o arquivo escolhido só é transmitido em ação explícita.
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sentFile, setSentFile] = useState<SentMarketplaceFile | null>(null);

  // Seleção explícita da conferência (nunca enviar listas vazias por engano)
  const [acceptedMatchIds, setAcceptedMatchIds] = useState<Set<number>>(new Set());
  const [cancelSaleIds, setCancelSaleIds] = useState<Set<number>>(new Set());
  const [lastConfirmResult, setLastConfirmResult] = useState<string | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    isOpen: isWorkbenchOpen,
    bannerCollapsed,
    openWorkbench,
    closeWorkbench,
    toggleBanner,
  } = useSpreadsheetWorkbench();

  // Extrato carregado para conferência: a mesa assume a largura e o banner recolhe.
  const workbenchUploadRef = useRef<number | null>(null);
  useEffect(() => {
    const uploadId = lastResult?.upload_id ?? null;
    if (uploadId === null || uploadId === workbenchUploadRef.current) return;
    workbenchUploadRef.current = uploadId;
    openWorkbench();
  }, [lastResult, openWorkbench]);

  // Sair da tela não pode deixar a mesa aberta nas outras rotas.
  useEffect(() => () => closeWorkbench(), [closeWorkbench]);

  const { mutate: upload, isPending: isUploading } = useUploadMarketplace();
  const { mutate: confirmConsolidation, isPending: isConfirming } = useConfirmConsolidation();
  const { allowed: canManageMarketplace } = useMyCapability("finance.marketplace_manage");
  const { allowed: canConfirmMarketplace } = useMyCapability("finance.marketplace_confirm");

  const { data: previewData } = useConsolidationPreview(lastResult?.upload_id ?? 0, !!lastResult?.upload_id);

  const { data: summaryData } = useMarketplaceSummary({ mes: String(selectedMonthNumber), ano: selectedYear });

  // Canais consolidados do período + canais-base ainda pendentes.
  const channelRows = useMemo(() => {
    const byKey = new Map<string, MarketplaceSummaryItem>();
    for (const item of summaryData ?? []) byKey.set(item.marketplace, item);

    const keys = BASE_CHANNELS.map((channel) => channel.key);
    const keySet = new Set(keys);
    for (const item of summaryData ?? []) {
      if (!keySet.has(item.marketplace)) {
        keySet.add(item.marketplace);
        keys.push(item.marketplace);
      }
    }
    const baseByKey = new Map(BASE_CHANNELS.map((channel) => [channel.key, channel]));

    return keys.map((key) => {
      const summary = byKey.get(key);
      const base = baseByKey.get(key);
      const presentation = CHANNEL_PRESENTATION[key];
      const faturamento = summary?.total_faturamento ?? 0;
      const frete = summary?.total_frete ?? 0;
      const comissoes = summary?.total_comissoes ?? 0;
      const lucro = summary?.total_lucro_liquido ?? 0;
      const taxas = frete + comissoes;
      const conferido = Boolean(
        summary && ((summary.total_records ?? 0) > 0 || (summary.total_uploads ?? 0) > 0),
      );

      return {
        key,
        label:
          base?.label ??
          summary?.marketplace_label ??
          MARKETPLACE_LABELS[key as MarketplaceKey] ??
          key,
        color: presentation?.color ?? FALLBACK_CHANNEL_COLOR,
        logo: presentation?.logo,
        logoBg: presentation?.logoBg,
        conferido,
        faturamento,
        lucro,
        taxas,
        faturamentoLabel: conferido ? safeCurrency(faturamento) : "—",
        lucroLabel: conferido ? safeCurrency(lucro) : "—",
        taxasLabel: conferido ? (taxas > 0.005 ? `-${fmt(taxas)}` : "—") : "—",
      };
    });
  }, [summaryData]);

  const summaryKpis = useMemo(() => {
    const conferidos = channelRows.filter((channel) => channel.conferido);
    const hasData = conferidos.length > 0;
    const vendas = channelRows.reduce(
      (acc, channel) => acc + (channel.conferido ? channel.faturamento : 0),
      0,
    );
    const lucro = channelRows.reduce(
      (acc, channel) => acc + (channel.conferido ? channel.lucro : 0),
      0,
    );

    return {
      channelCount: channelRows.length,
      conferidosCount: conferidos.length,
      hasData,
      vendas,
      lucro,
      margem: vendas > 0 ? (lucro / vendas) * 100 : null,
    };
  }, [channelRows]);

  const channelMix = useMemo(() => {
    const rows = channelRows.filter((channel) => channel.conferido && channel.faturamento > 0);
    const total = rows.reduce((acc, channel) => acc + channel.faturamento, 0);
    return {
      total,
      rows: rows.map((channel) => ({
        ...channel,
        widthPct: total > 0 ? (channel.faturamento / total) * 100 : 0,
        shareLabel: `${total > 0 ? Math.round((channel.faturamento / total) * 100) : 0}%`,
        title: `${channel.label} · ${safeCurrency(channel.faturamento)}`,
      })),
    };
  }, [channelRows]);

  const productStats = useMemo(() => {
    if (!lastResult?.records) return [];

    const groups: Record<string, { faturamento: number; frete: number; comissoes: number; name: string }> = {};
    for (const r of lastResult.records) {
      const key = r.sku || r.product_name || "Desconhecido";
      if (!groups[key]) {
        groups[key] = { faturamento: 0, frete: 0, comissoes: 0, name: r.product_name || r.sku || "Desconhecido" };
      }
      groups[key].faturamento += Number(r.faturamento) || 0;
      groups[key].frete += Number(r.frete) || 0;
      groups[key].comissoes += Number(r.comissoes) || 0;
    }

    return Object.entries(groups)
      .map(([sku, data]) => ({
        sku,
        name: data.name,
        pctComissao: data.faturamento > 0 ? (data.comissoes / data.faturamento) * 100 : 0,
        pctFrete: data.faturamento > 0 ? (data.frete / data.faturamento) * 100 : 0,
        faturamento: data.faturamento,
      }))
      .sort((a, b) => b.faturamento - a.faturamento);
  }, [lastResult]);

  // Escolher o arquivo apenas prepara a importação: nada é gravado no servidor.
  const handleFile = useCallback(
    (file: File) => {
      setLastConfirmResult(null);
      setAcceptedMatchIds(new Set());
      setCancelSaleIds(new Set());

      if (!canManageMarketplace) {
        setStagedFile(null);
        setUploadError(
          "Seu perfil não tem a permissão finance.marketplace_manage; a importação de extratos não está disponível.",
        );
        return;
      }

      const validation = validateMarketplaceImportFile(file);
      if (!validation.valid) {
        setStagedFile(null);
        setUploadError(validation.error ?? "Arquivo não aceito.");
        return;
      }

      setStagedFile(file);
      setUploadError(null);
    },
    [canManageMarketplace],
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const duplicateNotice = useMemo(
    () => describeDuplicateMarketplaceFile(stagedFile, sentFile),
    [stagedFile, sentFile],
  );

  const handleSendStagedFile = () => {
    if (!stagedFile || !canManageMarketplace || isUploading) return;
    const file = stagedFile;
    setUploadError(null);
    upload(
      { marketplace: "auto" as MarketplaceKey, file },
      {
        onSuccess: (result) => {
          setLastResult(result);
          setSentFile({ fingerprint: importFileFingerprint(file), batchId: result.upload_id });
          setStagedFile(null);
          toast.success(
            `Extrato armazenado no servidor (lote ${result.upload_id}). Nenhuma venda foi alterada nesta etapa.`,
          );
        },
        onError: (error) => {
          setUploadError(
            `${describeImportRequestError(error, "Não foi possível enviar o extrato.")} O arquivo continua selecionado para uma nova tentativa.`,
          );
        },
      },
    );
  };

  // ── Seleção explícita (passo 2: conferir e aplicar) ──
  const matchedRecords = useMemo(() => previewData?.matched ?? [], [previewData]);
  const selectableSales = useMemo(() => previewData?.unmatched_sales ?? [], [previewData]);

  const toggleMatch = (saleId: number) => {
    setAcceptedMatchIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const toggleCancelSale = (saleId: number) => {
    setCancelSaleIds((prev) => {
      const next = new Set(prev);
      if (next.has(saleId)) next.delete(saleId);
      else next.add(saleId);
      return next;
    });
  };

  const handleSelectAllMatches = () => {
    setAcceptedMatchIds(new Set(matchedRecords.map((m) => m.sale_id)));
  };

  const handleClearSelection = () => {
    setAcceptedMatchIds(new Set());
    setCancelSaleIds(new Set());
  };

  const handleConsolidate = () => {
    if (!canConfirmMarketplace || !lastResult?.upload_id) return;
    const accepted = Array.from(acceptedMatchIds);
    const cancellations = Array.from(cancelSaleIds);
    if (accepted.length === 0 && cancellations.length === 0) {
      toast.error("Selecione ao menos uma correspondência ou venda para aplicar.");
      return;
    }
    confirmConsolidation(
      { upload_id: lastResult.upload_id, accepted_match_ids: accepted, cancel_sale_ids: cancellations },
      {
        onSuccess: (result) => {
          const summary = `Aplicado: ${result.sales_consolidated} venda(s) conciliada(s), ${result.items_consolidated} item(ns) e ${result.sales_cancelled} cancelamento(s).`;
          const failures =
            result.errors.length > 0
              ? ` O servidor relatou ${result.errors.length} item(ns) não aplicado(s); revise a conferência antes de repetir.`
              : "";
          const noUndo =
            " Esta tela não desfaz o que já foi aplicado: para corrigir, refaça a conferência com o lote.";
          setLastConfirmResult(`${summary}${failures}${noUndo}`);
          toast.success(summary);
          handleClearSelection();
        },
        onError: (error) =>
          toast.error(
            describeImportRequestError(
              error,
              "A aplicação não retornou confirmação. Consulte o lote antes de reenviar.",
            ),
          ),
      },
    );
  };

  // Filtered records for the active upload tab
  const filteredUploadRecords = useMemo(() => {
    if (!lastResult?.records) return [];
    if (!searchTableQuery.trim()) return lastResult.records;
    const q = searchTableQuery.toLowerCase();
    return lastResult.records.filter(
      (r) =>
        (r.product_name || "").toLowerCase().includes(q) ||
        (r.sku || "").toLowerCase().includes(q) ||
        (r.order_id || "").toLowerCase().includes(q),
    );
  }, [lastResult, searchTableQuery]);

  const divergenceRecords = useMemo(() => {
    return (
      previewData?.matched?.filter(
        (m) => Math.abs(m.freight_delta) > 0.05 || m.items?.some((i) => Math.abs(i.commission_delta) > 0.05),
      ) || []
    );
  }, [previewData]);

  const gapUnmatchedRecords = previewData?.unmatched_records || [];
  const gapUnmatchedSales = previewData?.unmatched_sales || [];
  const totalGaps = gapUnmatchedRecords.length + gapUnmatchedSales.length;

  const auditCountLabel =
    pillTab === "upload"
      ? `${filteredUploadRecords.length} registros`
      : pillTab === "matches"
        ? `${matchedRecords.length} correspondências`
        : pillTab === "divergence"
          ? `${divergenceRecords.length} divergências`
          : `${totalGaps} lacunas`;

  // Derivação estática da mesa (valores formatados) separada do estado de seleção.
  const conferenceBase = useMemo(() => {
    const matchedById = new Map<string, (typeof matchedRecords)[number]>(
      matchedRecords.map((match) => [`match-${match.sale_id}`, match] as const),
    );
    const ghostById = new Map<string, (typeof selectableSales)[number]>(
      selectableSales.map((sale) => [`ghost-${sale.sale_id}`, sale] as const),
    );

    const matched = matchedRecords.map((match, index) => {
      const commissionDelta =
        match.items?.reduce((total, item) => total + (item.commission_delta || 0), 0) ?? 0;
      const freightDelta = match.freight_delta || 0;
      const differenceParts: string[] = [];
      if (Math.abs(freightDelta) > 0.05) {
        differenceParts.push(`frete ${freightDelta > 0 ? "+" : ""}${fmt(freightDelta)}`);
      }
      if (Math.abs(commissionDelta) > 0.05) {
        differenceParts.push(`comissão ${commissionDelta > 0 ? "+" : ""}${fmt(commissionDelta)}`);
      }
      const diverges = differenceParts.length > 0;
      return {
        id: `match-${match.sale_id}`,
        saleId: match.sale_id,
        identifier: `Pedido #${match.erp_order_id}`,
        sourceLine: index + 1,
        previousValue: fmt(match.real_freight - freightDelta),
        proposedValue: fmt(match.real_freight),
        difference: diverges ? differenceParts.join(" · ") : null,
        diverges,
      };
    });

    const ghosts = selectableSales.map((sale, index) => ({
      id: `ghost-${sale.sale_id}`,
      saleId: sale.sale_id,
      identifier: `ERP #${sale.erp_order_id}`,
      sourceLine: matchedRecords.length + index + 1,
      previousValue: fmt(sale.total_value),
    }));

    return { matched, ghosts, matchedById, ghostById };
  }, [matchedRecords, selectableSales]);

  // Linhas da mesa: cada correspondência e cada venda fantasma vira uma decisão.
  const conference = useMemo(() => {
    const rows: WorkbenchRow[] = [];

    for (const match of conferenceBase.matched) {
      const selected = acceptedMatchIds.has(match.saleId);
      rows.push({
        id: match.id,
        identifier: match.identifier,
        sourceLine: match.sourceLine,
        previousValue: match.previousValue,
        proposedValue: match.proposedValue,
        difference: match.difference,
        reason: match.diverges
          ? `Frete e/ou comissão divergem entre ERP e extrato${selected ? " · correspondência marcada" : ""}.`
          : selected
            ? "Correspondência marcada para aplicar."
            : "Correspondência aguardando marcação.",
        pending: !selected || match.diverges,
      });
    }

    for (const sale of conferenceBase.ghosts) {
      const selected = cancelSaleIds.has(sale.saleId);
      rows.push({
        id: sale.id,
        identifier: sale.identifier,
        sourceLine: sale.sourceLine,
        previousValue: sale.previousValue,
        proposedValue: selected ? "cancelar venda" : "manter venda",
        difference: null,
        reason: `Venda do ERP sem correspondência no extrato${selected ? " · marcada para cancelamento" : ""}.`,
        pending: !selected,
      });
    }

    return {
      rows,
      matchedById: conferenceBase.matchedById,
      ghostById: conferenceBase.ghostById,
    };
  }, [acceptedMatchIds, cancelSaleIds, conferenceBase]);

  const workbenchSelectionCount = acceptedMatchIds.size + cancelSaleIds.size;
  // Extrato gravado no servidor → prévia carregada → conferência; depois aplicação.
  const workbenchStage = isConfirming
    ? "applying"
    : lastConfirmResult
      ? "applied"
      : previewData
        ? "preview"
        : "server_stored";

  const matchScore = previewData
    ? Math.round(
        ((previewData.matched?.length || 0) /
          Math.max(1, (previewData.matched?.length || 0) + (previewData.unmatched_records?.length || 0))) *
          100,
      )
    : 0;

  const divergenceRate = previewData
    ? Math.round(
        (divergenceRecords.length / Math.max(1, previewData.matched?.length || 1)) * 100,
      )
    : 0;

  return (
    <div className={styles.page} data-aurora-full-bleed="true">
      {/* ── Banner editorial Pareto Aurora ── */}
      <header className={styles.coast}>
        <div className={styles.coastVista} aria-hidden="true">
          <div style={{ backgroundImage: "url(/aurora/paisagens/financeiro-claro.svg)" }} />
          <div style={{ backgroundImage: "url(/aurora/paisagens/financeiro-escuro.svg)" }} />
        </div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <h1>Conciliação</h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=financeiro"
              className={styles.teamButton}
              title="Conversar em #financeiro"
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              <span>financeiro</span>
            </Link>
          </div>

          <div className={styles.coastTools}>
            <SmartMonthPicker
              value={selectedDate}
              onChange={(d) => setSelectedDate(d)}
              appearance="action"
              className={cn(styles.coastButton, styles.coastMonth)}
            />
            <Link href="/vendas" className={styles.coastButton} title="Abrir Vendas">
              <Store className="size-[15px]" aria-hidden="true" />
              <span>Vendas</span>
            </Link>
          </div>
        </div>
      </header>

      <div className={styles.body}>
        {/* ── Abas editoriais ── */}
        <div className={styles.planTabs} role="tablist" aria-label="Seções de conciliação">
          <button
            type="button"
            role="tab"
            id="marketplace-tab-consolidation"
            aria-selected={innerTab === "consolidation"}
            aria-controls="marketplace-panel-consolidation"
            className={cn(styles.planTab, innerTab === "consolidation" && styles.planTabActive)}
            onClick={() => setInnerTab("consolidation")}
          >
            <FileSpreadsheet className="size-4 shrink-0" aria-hidden="true" />
            <span className={styles.tabLabelLong}>Auditoria &amp; Consolidação de Extratos</span>
            <span className={styles.tabLabelShort}>Auditoria</span>
          </button>
          <button
            type="button"
            role="tab"
            id="marketplace-tab-summary"
            aria-selected={innerTab === "summary"}
            aria-controls="marketplace-panel-summary"
            className={cn(styles.planTab, innerTab === "summary" && styles.planTabActive)}
            onClick={() => setInnerTab("summary")}
          >
            <Store className="size-4 shrink-0" aria-hidden="true" />
            <span>Marketplaces</span>
          </button>
        </div>

        <main className={styles.content}>
          {/* ── Aba 2: Conciliação por canal (base setores/financeiro.js) ── */}
          {innerTab === "summary" && (
            <div
              id="marketplace-panel-summary"
              role="tabpanel"
              aria-labelledby="marketplace-tab-summary"
              className={cn(styles.tabPanel, "animate-page-enter")}
            >
              <div className={styles.metricStrip}>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>Receita de vendas</span>
                  <strong className={styles.metricValue}>
                    {summaryKpis.hasData ? safeCurrency(summaryKpis.vendas) : "—"}
                  </strong>
                  <small className={styles.metricNote}>{periodLabel}</small>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>Canais conferidos</span>
                  <strong className={styles.metricValue}>
                    {summaryKpis.conferidosCount} de {summaryKpis.channelCount}
                  </strong>
                  <small className={styles.metricNote}>Com extrato consolidado no período</small>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>Valores informados</span>
                  <strong className={styles.metricValue}>
                    {summaryKpis.hasData ? safeCurrency(summaryKpis.lucro) : "—"}
                  </strong>
                  <small className={styles.metricNote}>Lucro líquido repassado</small>
                </div>
                <div className={styles.metric}>
                  <span className={styles.metricLabel}>Margem média</span>
                  <strong className={styles.metricValue}>
                    {summaryKpis.margem === null
                      ? "—"
                      : `${(Math.abs(summaryKpis.margem) < 0.05 ? 0 : summaryKpis.margem)
                          .toFixed(1)
                          .replace(".", ",")}%`}
                  </strong>
                  <small className={styles.metricNote}>Lucro líquido sobre vendas</small>
                </div>
              </div>

              <div className={styles.sectionHeadRow}>
                <h2 className={styles.matchTitle}>Conciliação por canal</h2>
                <span className={styles.periodTag}>{periodLabel}</span>
              </div>

              <div
                className={styles.mixTrack}
                role="img"
                aria-label="Distribuição das vendas por canal"
              >
                {channelMix.total > 0 ? (
                  channelMix.rows.map((channel) => (
                    <div
                      key={channel.key}
                      className={styles.mixSegment}
                      style={{
                        backgroundColor: channel.color,
                        width: `${channel.widthPct}%`,
                      }}
                      title={channel.title}
                    />
                  ))
                ) : (
                  <div className={styles.mixEmpty} />
                )}
              </div>

              {channelMix.total > 0 && (
                <div className={styles.mixLegend} aria-hidden="true">
                  {channelMix.rows.map((channel) => (
                    <span key={channel.key} className={styles.mixLegendItem}>
                      <i style={{ backgroundColor: channel.color }} />
                      <span>{channel.label}</span>
                      <b>{channel.shareLabel}</b>
                    </span>
                  ))}
                </div>
              )}

              <div className={styles.channelTableScroll}>
                <table className={styles.channelTable} data-view="channels">
                  <thead>
                    <tr>
                      <th scope="col">Canal</th>
                      <th scope="col" className={styles.num}>
                        Vendas
                      </th>
                      <th scope="col" className={styles.num}>
                        Repassado
                      </th>
                      <th scope="col" className={styles.num}>
                        Taxas
                      </th>
                      <th scope="col">Situação</th>
                      <th scope="col" aria-label="Detalhes" />
                    </tr>
                  </thead>
                  <tbody>
                    {channelRows.map((channel) => (
                      <tr key={channel.key}>
                        <td>
                          <span className={styles.channelName}>
                            <span
                              className={styles.channelLogo}
                              style={channel.logoBg ? { backgroundColor: channel.logoBg } : undefined}
                            >
                              {channel.logo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={channel.logo}
                                  alt=""
                                  className={styles.channelLogoImg}
                                  loading="lazy"
                                />
                              ) : (
                                <Store className="size-3.5" aria-hidden="true" />
                              )}
                            </span>
                            <span>{channel.label}</span>
                          </span>
                        </td>
                        <td
                          className={cn(styles.num, styles.mono, styles.cellStrong)}
                          data-label="Vendas"
                        >
                          {channel.faturamentoLabel}
                        </td>
                        <td className={cn(styles.num, styles.mono)} data-label="Repassado">
                          {channel.lucroLabel}
                        </td>
                        <td
                          className={cn(styles.num, styles.mono, styles.coral)}
                          data-label="Taxas"
                        >
                          {channel.taxasLabel}
                        </td>
                        <td>
                          <span
                            className={cn(
                              styles.statusPill,
                              channel.conferido ? styles.statusConferido : styles.statusPendente,
                            )}
                          >
                            {channel.conferido ? "Conferido" : "Pendente"}
                          </span>
                        </td>
                        <td className={styles.rowArrowCell}>
                          <ChevronRight className={styles.rowArrow} aria-hidden="true" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className={styles.matchNote}>
                <Info className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Os valores consideram os extratos consolidados no período selecionado. Canais sem
                  extrato aparecem como pendentes.
                </span>
              </p>
            </div>
          )}

          {/* ── Aba 1: Auditoria & Consolidação de Extratos ── */}
          {innerTab === "consolidation" && (
            <div
              id="marketplace-panel-consolidation"
              role="tabpanel"
              aria-labelledby="marketplace-tab-consolidation"
              className={cn(styles.tabPanel, "animate-page-enter")}
            >
              {/* ── Passo 1 · Enviar extrato (persiste no servidor, não aplica vendas) ── */}
              <section className={styles.section} aria-labelledby="marketplace-step-upload">
                <div className={styles.sectionHead}>
                  <span className={styles.stepBadge} aria-hidden="true">
                    1
                  </span>
                  <div className={styles.sectionCopy}>
                    <h2 id="marketplace-step-upload" className={styles.sectionTitle}>
                      Enviar extrato
                    </h2>
                    <p className={styles.sectionDesc}>
                      O arquivo é lido, validado e salvo no servidor. Nenhuma venda é alterada nesta etapa.
                    </p>
                  </div>
                  <span className={cn(styles.headTag, styles.headTagAccent)}>Não altera vendas</span>
                </div>

                <div className={cn(styles.panel, styles.uploadPanel)}>
                  {/* Upload Drag & Drop Area */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => !isUploading && canManageMarketplace && inputRef.current?.click()}
                    role="button"
                    tabIndex={isUploading || !canManageMarketplace ? -1 : 0}
                    aria-label="Selecionar extrato de marketplace"
                    aria-disabled={isUploading || !canManageMarketplace}
                    onKeyDown={(event) => {
                      if (
                        !isUploading &&
                        canManageMarketplace &&
                        (event.key === "Enter" || event.key === " ")
                      ) {
                        event.preventDefault();
                        inputRef.current?.click();
                      }
                    }}
                    className={cn(
                      styles.dropzone,
                      isDragOver && styles.dropzoneActive,
                      (isUploading || !canManageMarketplace) && styles.dropzoneDisabled,
                    )}
                  >
                    <input
                      ref={inputRef}
                      type="file"
                      accept={MARKETPLACE_IMPORT_ACCEPT}
                      className={styles.fileInput}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFile(file);
                        e.target.value = "";
                      }}
                    />

                    <span className={styles.dropIcon} aria-hidden="true">
                      {isUploading ? (
                        <Spinner size="md" variant="primary" />
                      ) : (
                        <UploadCloud className="size-5" />
                      )}
                    </span>

                    <p className={styles.dropTitle}>
                      {!canManageMarketplace
                        ? "Importação sem permissão"
                        : isUploading
                          ? "Enviando extrato..."
                          : isDragOver
                            ? "Solte o arquivo da planilha"
                            : stagedFile
                              ? "Trocar o arquivo selecionado"
                              : "Selecionar extrato de vendas"}
                    </p>
                    <p className={styles.dropHint}>
                      Escolher o arquivo não envia nada. Formatos: .xlsx, .xls ou .csv.
                    </p>
                  </div>

                  {/* Resultado do Upload Processado */}
                  <div className={styles.uploadResult}>
                    <div className={styles.panelHead}>
                      <div className={styles.panelHeadTitle}>
                        <span
                          className={cn(
                            styles.statusDot,
                            stagedFile
                              ? styles.statusDotWarning
                              : lastResult
                                ? styles.statusDotOnline
                                : styles.statusDotNeutral,
                          )}
                          aria-hidden="true"
                        />
                        <h3>
                          {stagedFile
                            ? "Arquivo selecionado — ainda não enviado"
                            : lastResult
                              ? `Extrato armazenado no servidor · lote ${lastResult.upload_id}`
                              : "Aguardando seleção de extrato..."}
                        </h3>
                      </div>
                      {lastResult && !stagedFile && (
                        <span className={styles.countPill}>{lastResult.total_records} registros</span>
                      )}
                    </div>

                    {stagedFile ? (
                      <div className={styles.uploadBody}>
                        <div className={styles.stagedBox}>
                          <div className={styles.stagedCopy}>
                            <p className={styles.fileName} title={stagedFile.name}>
                              {stagedFile.name}
                            </p>
                            <p className={styles.fileMeta}>
                              {formatImportFileSize(stagedFile.size)} ·{" "}
                              {fileExtension(stagedFile.name).replace(".", "").toUpperCase() ||
                                "formato desconhecido"}{" "}
                              · nada foi enviado ainda
                            </p>
                          </div>
                          <div className={styles.inlineActions}>
                            <button
                              type="button"
                              onClick={handleSendStagedFile}
                              disabled={isUploading || !canManageMarketplace}
                              className={cn(styles.actionPrimary, styles.actionSm)}
                            >
                              {isUploading ? (
                                <Spinner size="xs" variant="inverted" />
                              ) : (
                                <UploadCloud className="size-3.5" aria-hidden="true" />
                              )}
                              {isUploading ? "Enviando..." : "Enviar extrato ao servidor"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setStagedFile(null);
                                setUploadError(null);
                              }}
                              disabled={isUploading}
                              className={cn(styles.actionGhost, styles.actionSm)}
                            >
                              Remover
                            </button>
                          </div>
                        </div>

                        {duplicateNotice && (
                          <p className={cn(styles.notice, styles.noticeWarn)}>
                            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                            <span>{duplicateNotice}</span>
                          </p>
                        )}

                        <p className={styles.uploadHint}>
                          Enviar salva o extrato e cria um lote no servidor. Nenhuma venda é alterada nesta
                          etapa.
                        </p>
                      </div>
                    ) : lastResult ? (
                      <div className={styles.summaryGrid}>
                        <div className={styles.summaryMetric}>
                          <p className={styles.metricLabelSm}>Faturamento</p>
                          <p className={styles.summaryValue}>{safeCurrency(lastResult.total_faturamento)}</p>
                        </div>
                        <div className={styles.summaryMetric}>
                          <p className={styles.metricLabelSm}>Frete</p>
                          <p className={cn(styles.summaryValue, styles.peach)}>
                            {safeCurrency(lastResult.total_frete)}
                          </p>
                        </div>
                        <div className={styles.summaryMetric}>
                          <p className={styles.metricLabelSm}>Comissões</p>
                          <p className={cn(styles.summaryValue, styles.coral)}>
                            {lastResult.total_comissoes > 0.005
                              ? `-${fmt(lastResult.total_comissoes)}`
                              : fmt(0)}
                          </p>
                        </div>
                        <div className={styles.summaryMetric}>
                          <p className={styles.metricLabelSm}>Lucro Líquido</p>
                          <p className={cn(styles.summaryValue, styles.green)}>
                            {safeCurrency(lastResult.total_lucro_liquido)}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className={styles.uploadBody}>
                        <p className={styles.uploadHint}>
                          Selecione um extrato .xlsx, .xls ou .csv. Ele fica apenas preparado nesta tela até
                          você clicar em “Enviar extrato ao servidor”.
                        </p>
                      </div>
                    )}

                    {uploadError && (
                      <div role="alert" className={cn(styles.notice, styles.noticeError, styles.uploadError)}>
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <div className={styles.noticeCopy}>
                          <p className={styles.noticeStrong}>Importação não realizada.</p>
                          <p>{uploadError}</p>
                          <p>Nenhuma venda foi alterada.</p>
                        </div>
                      </div>
                    )}

                    {lastResult && (
                      <div className={styles.panelFoot}>
                        <span className={styles.footMeta} title={lastResult.original_filename}>
                          Lote {lastResult.upload_id} · {lastResult.original_filename}
                        </span>
                        <span className={styles.footStatus}>
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          Armazenado · pronto para conferência
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* ── Passo 2 · Conferir e aplicar seleção ── */}
              {lastResult && (
                <section className={styles.section} aria-labelledby="marketplace-step-confirm">
                  <div className={styles.sectionHead}>
                    <span className={cn(styles.stepBadge, styles.stepBadgeDone)} aria-hidden="true">
                      2
                    </span>
                    <div className={styles.sectionCopy}>
                      <h2 id="marketplace-step-confirm" className={styles.sectionTitle}>
                        Conferir e aplicar seleção
                      </h2>
                      <p className={styles.sectionDesc}>
                        Lote {lastResult.upload_id}. Só o que estiver marcado abaixo é enviado ao servidor;
                        revise as correspondências antes de aplicar.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openWorkbench}
                      title="Abrir a Mesa de Planilhas em tela cheia (J/K navegam pelas pendências)"
                      className={cn(styles.actionSecondary, styles.actionSm, styles.headAction)}
                    >
                      <Maximize2 className="size-3.5" aria-hidden="true" />
                      Conferir em tela cheia
                    </button>
                  </div>

                  <div className={styles.panel}>
                    <div className={styles.confirmStats}>
                      <div className={styles.statBox}>
                        <p className={styles.metricLabelSm}>Correspondências marcadas</p>
                        <p className={styles.statValue}>
                          {acceptedMatchIds.size}
                          <span>de {matchedRecords.length}</span>
                        </p>
                      </div>
                      <div className={styles.statBox}>
                        <p className={styles.metricLabelSm}>Vendas p/ cancelar</p>
                        <p className={cn(styles.statValue, styles.coral)}>
                          {cancelSaleIds.size}
                          <span>de {selectableSales.length}</span>
                        </p>
                      </div>
                      <div className={styles.confirmButtons}>
                        <button
                          type="button"
                          onClick={handleSelectAllMatches}
                          disabled={matchedRecords.length === 0}
                          className={cn(styles.actionSecondary, styles.actionSm)}
                        >
                          <CheckSquare className="size-3.5" aria-hidden="true" />
                          Marcar todas
                        </button>
                        <button
                          type="button"
                          onClick={handleClearSelection}
                          disabled={acceptedMatchIds.size === 0 && cancelSaleIds.size === 0}
                          className={cn(styles.actionGhost, styles.actionSm)}
                        >
                          Limpar
                        </button>
                      </div>
                    </div>

                    <div className={styles.confirmBar}>
                      <div className={styles.confirmInfo}>
                        {acceptedMatchIds.size + cancelSaleIds.size === 0 ? (
                          <span className={styles.confirmWarning}>
                            <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                            Nenhum item marcado — a seleção vazia não será enviada.
                          </span>
                        ) : (
                          <span className={styles.confirmSummary}>
                            <ClipboardCheck className="size-3.5 shrink-0" aria-hidden="true" />
                            Serão aplicados{" "}
                            <strong>{acceptedMatchIds.size}</strong> match(es) e{" "}
                            <strong>{cancelSaleIds.size}</strong> cancelamento(s).
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={
                          isConfirming ||
                          !canConfirmMarketplace ||
                          acceptedMatchIds.size + cancelSaleIds.size === 0
                        }
                        onClick={handleConsolidate}
                        className={cn(styles.actionPrimary, styles.actionSm)}
                      >
                        {isConfirming ? (
                          <Spinner size="xs" variant="inverted" />
                        ) : (
                          <ShieldCheck className="size-3.5" aria-hidden="true" />
                        )}
                        <span>Aplicar seleção ({acceptedMatchIds.size + cancelSaleIds.size})</span>
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className={styles.panelNote}>
                      <strong>Aplicar grava</strong> frete, comissões e cancelamentos no ERP. Esta tela não
                      desfaz a aplicação: para corrigir, refaça a conferência com o lote e marque a nova
                      seleção.
                    </div>

                    {lastConfirmResult && (
                      <div className={cn(styles.notice, styles.noticeSuccess, styles.panelNotice)}>
                        {lastConfirmResult}
                      </div>
                    )}

                    {!canConfirmMarketplace && (
                      <div className={styles.panelNote}>
                        Seu perfil não tem a permissão <span className={styles.mono}>finance.marketplace_confirm</span>;
                        a conferência fica disponível, a aplicação não.
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Dados do Extrato & Painel Lateral de Saúde */}
              {lastResult && (
                <div className={styles.auditGrid}>
                  {/* Left Column: Data Viewer with Sub-tabs */}
                  <section className={cn(styles.panel, styles.auditPanel)} aria-label="Dados do extrato">
                    <div className={styles.auditHead}>
                      <h3 className={styles.panelTitle}>Dados do extrato</h3>
                      <span className={styles.countPill}>{auditCountLabel}</span>
                    </div>

                    <div className={styles.subTabsBar}>
                      <div className={styles.subTabs} role="tablist" aria-label="Visões do extrato">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={pillTab === "upload"}
                          className={cn(styles.subTab, pillTab === "upload" && styles.subTabActive)}
                          onClick={() => setPillTab("upload")}
                        >
                          <FileSpreadsheet className="size-3.5" aria-hidden="true" />
                          <span>Auditoria da Planilha</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={pillTab === "matches"}
                          className={cn(styles.subTab, pillTab === "matches" && styles.subTabActive)}
                          onClick={() => setPillTab("matches")}
                        >
                          <CheckSquare className="size-3.5" aria-hidden="true" />
                          <span>Correspondências</span>
                          <span className={styles.tabCount}>{matchedRecords.length}</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={pillTab === "divergence"}
                          className={cn(styles.subTab, pillTab === "divergence" && styles.subTabActive)}
                          onClick={() => setPillTab("divergence")}
                        >
                          <CheckCircle2 className="size-3.5" aria-hidden="true" />
                          <span>Divergências de ERP</span>
                          <span className={styles.tabCount}>{divergenceRecords.length}</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={pillTab === "gap"}
                          className={cn(styles.subTab, pillTab === "gap" && styles.subTabActive)}
                          onClick={() => setPillTab("gap")}
                        >
                          <AlertTriangle className="size-3.5" aria-hidden="true" />
                          <span>Lacunas</span>
                          <span className={styles.tabCount}>{totalGaps}</span>
                        </button>
                      </div>

                      {pillTab === "upload" && (
                        <div className={styles.searchWrap}>
                          <Search className={styles.searchIcon} aria-hidden="true" />
                          <input
                            type="search"
                            placeholder="Filtrar produtos..."
                            aria-label="Filtrar produtos"
                            value={searchTableQuery}
                            onChange={(e) => setSearchTableQuery(e.target.value)}
                            className={styles.searchInput}
                          />
                          {searchTableQuery && (
                            <button
                              type="button"
                              onClick={() => setSearchTableQuery("")}
                              className={styles.searchClear}
                              aria-label="Limpar filtro"
                            >
                              <X className="size-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className={styles.tableScroll}>
                      {/* 1. Upload Items Table */}
                      {pillTab === "upload" && (
                        <table className={styles.dataTable} data-view="upload">
                          <thead>
                            <tr>
                              <th scope="col">Produto / SKU</th>
                              <th scope="col" className={styles.num}>
                                Faturamento
                              </th>
                              <th scope="col" className={styles.num}>
                                Frete retido
                              </th>
                              <th scope="col" className={styles.num}>
                                Comissões
                              </th>
                              <th scope="col" className={styles.num}>
                                Lucro líquido
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredUploadRecords.map((row, idx) => (
                              <tr key={idx}>
                                <td className={styles.cellProduct} title={row.product_name ?? row.sku ?? "—"}>
                                  <span className={styles.cellTitle}>{row.product_name || "Sem Nome"}</span>
                                  <span className={styles.cellSubMono}>
                                    {row.sku || row.order_id || "—"}
                                  </span>
                                </td>
                                <td
                                  className={cn(styles.num, styles.mono, styles.cellStrong)}
                                  data-label="Faturamento"
                                >
                                  {safeCurrency(row.faturamento)}
                                </td>
                                <td
                                  className={cn(styles.num, styles.mono, styles.peach)}
                                  data-label="Frete retido"
                                >
                                  {safeCurrency(row.frete)}
                                </td>
                                <td
                                  className={cn(styles.num, styles.mono, styles.coral)}
                                  data-label="Comissões"
                                >
                                  {row.comissoes > 0.005 ? `-${fmt(row.comissoes)}` : fmt(0)}
                                </td>
                                <td
                                  className={cn(styles.num, styles.mono, styles.cellStrong, styles.green)}
                                  data-label="Lucro líquido"
                                >
                                  {safeCurrency(row.lucro_liquido)}
                                </td>
                              </tr>
                            ))}
                            {filteredUploadRecords.length === 0 && (
                              <tr>
                                <td colSpan={5} className={styles.emptyCell}>
                                  <TableEmpty
                                    icon={<FileSpreadsheet className="size-4" />}
                                    title="Nenhum registro encontrado"
                                    description="Ajuste o filtro de produtos ou envie um novo extrato para auditar."
                                  />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      )}

                      {/* 2. Matched Rows (seleção explícita do passo 2) */}
                      {pillTab === "matches" && (
                        <table className={styles.dataTable} data-view="matches">
                          <thead>
                            <tr>
                              <th scope="col" className={styles.checkCell}>
                                <Checkbox
                                  size="sm"
                                  aria-label="Marcar todas as correspondências"
                                  checked={
                                    matchedRecords.length > 0 &&
                                    acceptedMatchIds.size === matchedRecords.length
                                  }
                                  onCheckedChange={(checked) => {
                                    if (checked) handleSelectAllMatches();
                                    else setAcceptedMatchIds(new Set());
                                  }}
                                />
                              </th>
                              <th scope="col">Pedido ERP</th>
                              <th scope="col">Itens conciliados</th>
                              <th scope="col" className={styles.num}>
                                Frete real
                              </th>
                              <th scope="col" className={styles.num}>
                                Comissões reais
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {matchedRecords.map((row) => {
                              const isSelected = acceptedMatchIds.has(row.sale_id);
                              const realCommissionTotal =
                                row.items?.reduce((acc, i) => acc + (i.real_commission || 0), 0) ?? 0;
                              return (
                                <tr
                                  key={`match-${row.sale_id}`}
                                  onClick={() => toggleMatch(row.sale_id)}
                                  className={cn(
                                    styles.clickableRow,
                                    isSelected && styles.rowSelectedMint,
                                  )}
                                >
                                  <td
                                    className={cn(styles.checkCell, styles.center)}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Checkbox
                                      size="sm"
                                      aria-label={`Selecionar correspondência do pedido ${row.erp_order_id}`}
                                      checked={isSelected}
                                      onCheckedChange={() => toggleMatch(row.sale_id)}
                                    />
                                  </td>
                                  <td>
                                    <span className={cn(styles.cellTitle, styles.mono)}>
                                      Pedido #{row.erp_order_id}
                                    </span>
                                    <span className={styles.cellSub}>
                                      {new Date(row.issue_date + "T00:00:00").toLocaleDateString("pt-BR")} ·{" "}
                                      {row.channel}
                                    </span>
                                  </td>
                                  <td className={styles.itemsCell} data-label="Itens">
                                    <span className={styles.itemsText}>
                                      {row.items
                                        ?.map((i) => i.product_name || i.sku)
                                        .filter(Boolean)
                                        .join(", ") || "Itens mapeados"}
                                    </span>
                                  </td>
                                  <td
                                    className={cn(styles.num, styles.mono, styles.peach)}
                                    data-label="Frete real"
                                  >
                                    {safeCurrency(row.real_freight)}
                                  </td>
                                  <td
                                    className={cn(styles.num, styles.mono, styles.coral)}
                                    data-label="Comissões reais"
                                  >
                                    {realCommissionTotal > 0.005
                                      ? `-${fmt(realCommissionTotal)}`
                                      : fmt(0)}
                                  </td>
                                </tr>
                              );
                            })}
                            {matchedRecords.length === 0 && (
                              <tr>
                                <td colSpan={5} className={styles.emptyCell}>
                                  <TableEmpty
                                    icon={<CheckSquare className="size-4" />}
                                    title="Nenhuma correspondência gerada"
                                    description="A prévia não encontrou pedidos do ERP correspondentes a este extrato."
                                  />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      )}

                      {/* 3. Divergence Table */}
                      {pillTab === "divergence" && (
                        <table className={styles.dataTable} data-view="divergence">
                          <thead>
                            <tr>
                              <th scope="col">Tipo de divergência</th>
                              <th scope="col">Pedido ERP</th>
                              <th scope="col" className={styles.num}>
                                Deltas de valor
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {divergenceRecords.map((row, idx) => (
                              <tr key={`div-${idx}`}>
                                <td className={styles.alignTop}>
                                  <div className={styles.divergenceTags}>
                                    {Math.abs(row.freight_delta) > 0.05 && (
                                      <span className={cn(styles.pill, styles.pillWarn)}>Delta Frete</span>
                                    )}
                                    {row.items?.some((i) => Math.abs(i.commission_delta) > 0.05) && (
                                      <span className={cn(styles.pill, styles.pillCoral)}>
                                        Delta Comissão
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className={styles.alignTop}>
                                  <span className={cn(styles.cellTitle, styles.mono)}>
                                    Pedido #{row.erp_order_id}
                                  </span>
                                  <span className={styles.cellSubBlock}>
                                    {row.items
                                      ?.map((i) => i.product_name || i.sku)
                                      .join(", ") || "Itens mapeados"}
                                  </span>
                                </td>
                                <td className={cn(styles.num, styles.alignTop, styles.mono)}>
                                  {Math.abs(row.freight_delta) > 0.05 && (
                                    <div className={styles.deltaPeach}>
                                      Frete: {fmt(row.freight_delta)}
                                    </div>
                                  )}
                                  {row.items
                                    ?.filter((i) => Math.abs(i.commission_delta) > 0.05)
                                    .map((item, iIdx) => (
                                      <div key={iIdx} className={styles.deltaCoral}>
                                        Comissão: {fmt(item.commission_delta)}
                                      </div>
                                    ))}
                                </td>
                              </tr>
                            ))}
                            {divergenceRecords.length === 0 && (
                              <tr>
                                <td colSpan={3} className={styles.emptyCell}>
                                  <TableEmpty
                                    icon={<CheckCircle2 className="size-4" />}
                                    title="Nenhuma divergência encontrada"
                                    description="Sem divergências de frete ou comissão nos pedidos mapeados."
                                  />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      )}

                      {/* 4. Gap Table */}
                      {pillTab === "gap" && (
                        <table className={styles.dataTable} data-view="gap">
                          <thead>
                            <tr>
                              <th scope="col" className={styles.center}>
                                Cancelar
                              </th>
                              <th scope="col">Tipo de lacuna</th>
                              <th scope="col">Identificador / Produto</th>
                              <th scope="col" className={styles.num}>
                                Valor R$
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {gapUnmatchedRecords.map((row, idx) => (
                              <tr key={`unm-${idx}`}>
                                <td className={cn(styles.center, styles.mutedCell)}>—</td>
                                <td>
                                  <span className={cn(styles.pill, styles.pillCoral)}>Faltou no ERP</span>
                                </td>
                                <td>
                                  <span className={cn(styles.cellTitle, styles.mono)}>
                                    Order: {row.order_id}
                                  </span>
                                  <span className={styles.cellSubBlock}>
                                    {row.product_name || row.sku || "—"}
                                  </span>
                                </td>
                                <td
                                  className={cn(styles.num, styles.mono, styles.cellStrong, styles.coral)}
                                  data-label="Valor"
                                >
                                  {safeCurrency(row.faturamento)}
                                </td>
                              </tr>
                            ))}
                            {gapUnmatchedSales.map((row, idx) => {
                              const isSelected = cancelSaleIds.has(row.sale_id);
                              return (
                                <tr
                                  key={`gap-${idx}`}
                                  onClick={() => toggleCancelSale(row.sale_id)}
                                  className={cn(
                                    styles.clickableRow,
                                    isSelected && styles.rowSelectedRose,
                                  )}
                                >
                                  <td
                                    className={cn(styles.checkCell, styles.center)}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <Checkbox
                                      size="sm"
                                      aria-label={`Marcar venda fantasma #${row.erp_order_id} para cancelamento`}
                                      checked={isSelected}
                                      onCheckedChange={() => toggleCancelSale(row.sale_id)}
                                    />
                                  </td>
                                  <td>
                                    <span className={cn(styles.pill, styles.pillWarn)}>Fantasma ERP</span>
                                  </td>
                                  <td>
                                    <span className={cn(styles.cellTitle, styles.mono)}>
                                      ERP Order: #{row.erp_order_id}
                                    </span>
                                    <span className={styles.cellSub}>
                                      Emissão: {new Date(row.issue_date).toLocaleDateString("pt-BR")}
                                    </span>
                                  </td>
                                  <td
                                    className={cn(styles.num, styles.mono, styles.cellStrong, styles.peach)}
                                    data-label="Valor"
                                  >
                                    {safeCurrency(row.total_value)}
                                  </td>
                                </tr>
                              );
                            })}
                            {totalGaps === 0 && (
                              <tr>
                                <td colSpan={4} className={styles.emptyCell}>
                                  <TableEmpty
                                    icon={<CheckCircle2 className="size-4" />}
                                    title="Sem lacunas identificadas"
                                    description="Todos os registros entre a planilha e o ERP estão alinhados."
                                  />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </section>

                  {/* Right Column: Health Panel */}
                  <aside className={cn(styles.panel, styles.healthPanel)} aria-label="Saúde da conciliação">
                    <div className={styles.healthHead}>
                      <h3 className={styles.panelTitle}>
                        <ShieldCheck className="size-4" aria-hidden="true" />
                        <span>Saúde da Conciliação</span>
                      </h3>
                    </div>

                    <div className={styles.healthBody}>
                      <div className={styles.healthBlock}>
                        <div className={styles.healthBlockHead}>
                          <span className={styles.metricLabelSm}>Match de Pedidos</span>
                          <span className={styles.healthValue}>{matchScore}%</span>
                        </div>
                        <div className={styles.meterTrack}>
                          <div
                            className={styles.meterFillGreen}
                            style={{ width: `${matchScore}%` }}
                          />
                        </div>
                      </div>

                      <div className={styles.healthBlock}>
                        <div className={styles.healthBlockHead}>
                          <span className={styles.metricLabelSm}>Taxa de Divergências</span>
                          <span className={cn(styles.healthValue, styles.coral)}>{divergenceRate}%</span>
                        </div>
                        <div className={styles.meterTrack}>
                          <div
                            className={styles.meterFillCoral}
                            style={{ width: `${divergenceRate}%` }}
                          />
                        </div>
                      </div>

                      {lastResult && lastResult.total_faturamento > 0 && (
                        <div className={styles.insetPanel}>
                          <span className={styles.insetLabel}>Taxas praticadas na planilha</span>
                          <div className={styles.insetRow}>
                            <span>Comissão Real:</span>
                            <strong className={styles.coral}>
                              {((lastResult.total_comissoes / lastResult.total_faturamento) * 100).toFixed(1)}%
                            </strong>
                          </div>
                          <div className={styles.insetRow}>
                            <span>Frete Real:</span>
                            <strong className={styles.peach}>
                              {((lastResult.total_frete / lastResult.total_faturamento) * 100).toFixed(1)}%
                            </strong>
                          </div>
                        </div>
                      )}

                      {productStats.length > 0 && (
                        <div className={styles.productList}>
                          <span className={styles.insetLabel}>Top produtos por taxa</span>
                          <div className={styles.productScroll}>
                            {productStats.slice(0, 5).map((p, idx) => (
                              <div key={idx} className={styles.productCard}>
                                <span className={styles.productName} title={p.name}>
                                  {p.name}
                                </span>
                                <div className={styles.productRates}>
                                  <span>
                                    Comissão:{" "}
                                    <strong className={styles.coral}>
                                      {p.pctComissao.toFixed(1)}%
                                    </strong>
                                  </span>
                                  <span>
                                    Frete:{" "}
                                    <strong className={styles.peach}>{p.pctFrete.toFixed(1)}%</strong>
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </aside>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <SpreadsheetWorkbench
        open={isWorkbenchOpen}
        onClose={closeWorkbench}
        stage={workbenchStage}
        title="Conferência do extrato de marketplace"
        subtitle={
          lastResult
            ? `${lastResult.marketplace_label || lastResult.marketplace} · ${lastResult.original_filename}`
            : undefined
        }
        context={[
          `${matchedRecords.length} correspondência(s)`,
          `${selectableSales.length} venda(s) do ERP`,
          `${workbenchSelectionCount} marcada(s)`,
          "envio → conferência → confirmação",
        ]}
        fileName={lastResult?.original_filename}
        serverBatchId={lastResult?.upload_id ? String(lastResult.upload_id) : undefined}
        rows={conference.rows}
        onlyPendingDefault
        bannerCollapsed={bannerCollapsed}
        onRestoreBanner={toggleBanner}
        canConfirm={Boolean(previewData) && canConfirmMarketplace && workbenchSelectionCount > 0}
        permissionReason={
          !canConfirmMarketplace
            ? "Seu perfil não tem a permissão finance.marketplace_confirm; a conferência fica disponível, a aplicação não."
            : "Marque ao menos uma correspondência ou venda do ERP para aplicar."
        }
        confirmLabel={`Aplicar seleção (${workbenchSelectionCount})`}
        onConfirm={handleConsolidate}
        summary={
          <p className={styles.workbenchSummary}>
            {workbenchSelectionCount} de {matchedRecords.length + selectableSales.length} linha(s) marcada(s) ·
            {" "}
            {totalGaps} lacuna(s) no cruzamento entre extrato e ERP.
          </p>
        }
        renderRowAction={(row) => {
          const match = conference.matchedById.get(row.id);
          if (match) {
            const selected = acceptedMatchIds.has(match.sale_id);
            return (
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => toggleMatch(match.sale_id)}
                className={cn(
                  selected ? styles.actionPrimary : styles.actionSecondary,
                  styles.actionXs,
                )}
              >
                <CheckSquare className="size-3" aria-hidden="true" />
                {selected ? "Marcada" : "Marcar"}
              </button>
            );
          }

          const ghost = conference.ghostById.get(row.id);
          if (ghost) {
            const selected = cancelSaleIds.has(ghost.sale_id);
            return (
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => toggleCancelSale(ghost.sale_id)}
                className={cn(
                  selected ? styles.actionPrimary : styles.actionSecondary,
                  styles.actionXs,
                )}
              >
                <AlertTriangle className="size-3" aria-hidden="true" />
                {selected ? "Cancelada" : "Cancelar"}
              </button>
            );
          }

          return <span className={styles.workbenchMuted}>—</span>;
        }}
      />
    </div>
  );
}
