"use client";

import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Layers,
  Link2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import styles from "./aurora/central-ads.module.css";
import {
  useProductGroups,
  useProductProfileCatalog,
  useUpdateProductGroup,
  useUpsertProductProfile,
} from "@/hooks/use-product-profile";
import {
  evaluateImportSafety,
  extractBeforeAfterUpdates,
  formatPeriodDisplay,
  summarizeImportCounts,
  type ShopeeAdsBeforeAfterItem,
  type ShopeeAdsMetricSet,
  type ShopeeUploadSummary,
  validateImportFileType,
} from "./shopee-ads-import-safety";

export interface MercadoLivreUploadPreviewMatchItem {
  ml_product_id: string;
  ad_name: string;
  campaign_name?: string | null;
  product_sku: string;
  group_id: number | null;
  spent: number;
  gmv: number;
  impressions: number;
  clicks: number;
  orders: number;
  direct_orders?: number;
  indirect_orders?: number;
  direct_revenue?: number;
  indirect_revenue?: number;
  items_sold: number;
  add_to_cart: number;
  category: string;
  status?: string | null;
  platform_acos?: number | null;
  platform_roas?: number | null;
  has_manual_collision?: boolean;
  has_divergent_collision?: boolean;
  action?: string;
  provenance_status?: string;
  before_metrics?: ShopeeAdsMetricSet | null;
  after_metrics?: ShopeeAdsMetricSet | null;
  diff_metrics?: ShopeeAdsMetricSet | null;
}

export interface MercadoLivreUploadPreviewUnmappedItem {
  ml_product_id: string;
  name: string;
  campaign_name?: string | null;
  spent: number;
  gmv: number;
  orders: number;
  impressions: number;
  clicks: number;
  reason: string;
}

export interface MercadoLivreUploadPreviewResponse {
  success: boolean;
  summary: ShopeeUploadSummary;
  matches: MercadoLivreUploadPreviewMatchItem[];
  unmapped_products: MercadoLivreUploadPreviewUnmappedItem[];
  before_after_preview?: ShopeeAdsBeforeAfterItem[];
  preview_token?: string | null;
}

export interface MercadoLivreUploadConfirmResponse {
  success: boolean;
  period: string;
  report_type: string;
  inserted_count: number;
  updated_count?: number;
  skipped_count?: number;
  no_changes?: boolean;
  replace_policy: string;
  total_spent: number;
  total_gmv: number;
  unmapped_products: MercadoLivreUploadPreviewUnmappedItem[];
  overlap_notes?: string[];
  updated_skus?: string[];
  inserted_skus?: string[];
}

interface MercadoLivreAdsImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

function mergeMlProductIds(existing: string | null | undefined, incoming: string): string {
  const tokens = `${existing || ""},${incoming}`
    .split(/[,;\s]+/)
    .map((token) => token.trim().toUpperCase().replace(/^(ML[A-Z])-(\d+)$/, "$1$2"))
    .filter(Boolean);
  return Array.from(new Set(tokens)).join(", ");
}

export function MercadoLivreAdsImportDialog({
  open,
  onOpenChange,
  onSuccess,
}: MercadoLivreAdsImportDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [manualDate, setManualDate] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [preview, setPreview] = useState<MercadoLivreUploadPreviewResponse | null>(null);
  const [uploadResult, setUploadResult] = useState<MercadoLivreUploadConfirmResponse | null>(null);
  const [selectedSkuByMlId, setSelectedSkuByMlId] = useState<Record<string, string>>({});
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [savedLinks, setSavedLinks] = useState<Array<{ id: string; target: string }>>([]);

  const { data: catalog = [] } = useProductProfileCatalog(undefined, true, 2000);
  const { data: productGroups = [] } = useProductGroups();
  const upsertProfileMutation = useUpsertProductProfile();
  const updateProductGroupMutation = useUpdateProductGroup();

  const sortedCatalog = useMemo(
    () =>
      [...catalog].sort((a, b) =>
        (a.display_name || a.erp_name || a.product_sku).localeCompare(
          b.display_name || b.erp_name || b.product_sku,
          "pt-BR",
        ),
      ),
    [catalog],
  );

  const catalogBySku = useMemo(
    () => new Map(catalog.map((item) => [item.product_sku, item])),
    [catalog],
  );

  const groupById = useMemo(
    () => new Map(productGroups.map((group) => [group.id, group])),
    [productGroups],
  );

  const resetState = () => {
    setSelectedFile(null);
    setManualDate("");
    setPreview(null);
    setParseError(null);
    setUploadResult(null);
    setSelectedSkuByMlId({});
    setLinkingId(null);
    setSavedLinks([]);
    setIsDragging(false);
    setIsPreviewLoading(false);
    setIsUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDialogChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetState();
    }
    onOpenChange(nextOpen);
  };

  const runPreview = async (file: File, dateOverride?: string) => {
    setIsPreviewLoading(true);
    setParseError(null);
    setUploadResult(null);

    const formData = new FormData();
    formData.append("file", file);

    const effectiveDate = dateOverride !== undefined ? dateOverride : manualDate;
    const query = effectiveDate ? `?spend_date=${encodeURIComponent(effectiveDate)}` : "";

    try {
      const { data } = await api.post<MercadoLivreUploadPreviewResponse>(
        `/ads/upload/mercadolivre/preview${query}`,
        formData,
      );
      if (!data.summary || data.summary.valid_data_rows === 0) {
        setParseError(
          "A planilha não contém linhas válidas de investimento do Mercado Livre Ads (verifique as colunas 'Código do anúncio', 'Título do anúncio patrocinado', 'Investimento (Moeda local)', 'Receita (Moeda local)').",
        );
        setPreview(null);
      } else {
        setPreview(data);
        if (!effectiveDate && data.summary.period_start && !data.summary.is_multi_day) {
          setManualDate(data.summary.period_start);
        }
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      const msg =
        axiosErr?.response?.data?.detail ||
        "Falha ao processar prévia da planilha Mercado Livre no servidor.";
      setParseError(msg);
      setPreview(null);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const processFile = async (file: File) => {
    const validation = validateImportFileType(file.name);
    if (!validation.valid) {
      setParseError(validation.error || "Formato de arquivo não suportado.");
      setPreview(null);
      return;
    }

    setSelectedFile(file);
    setManualDate("");
    setSelectedSkuByMlId({});
    await runPreview(file, "");
  };

  const handleDateChange = async (nextDate: string) => {
    setManualDate(nextDate);
    if (selectedFile && !summary?.is_multi_day) {
      await runPreview(selectedFile, nextDate);
    }
  };

  const handleLinkSku = async (mlProductId: string) => {
    const productSku = selectedSkuByMlId[mlProductId];
    if (!productSku) {
      toast.error("Selecione um SKU do catálogo para vincular.");
      return;
    }

    const catalogItem = catalogBySku.get(productSku);
    const groupId = catalogItem?.product_group_id;
    const group = groupId ? groupById.get(groupId) : undefined;

    setLinkingId(mlProductId);
    try {
      if (group) {
        const mergedIds = mergeMlProductIds(group.ml_product_id, mlProductId);
        await updateProductGroupMutation.mutateAsync({
          groupId: group.id,
          payload: { ml_product_id: mergedIds },
        });
        toast.success(`Código ${mlProductId} gravado no grupo "${group.name}" do catálogo.`);
      } else {
        const mergedIds = mergeMlProductIds(catalogItem?.ml_product_id, mlProductId);
        await upsertProfileMutation.mutateAsync({
          productSku,
          payload: { ml_product_id: mergedIds },
        });
        toast.success(`Código ${mlProductId} gravado no SKU ${productSku} do catálogo.`);
      }
      setSavedLinks((prev) => [
        ...prev.filter((item) => item.id !== mlProductId),
        { id: mlProductId, target: group ? `grupo ${group.name}` : `SKU ${productSku}` },
      ]);
      if (selectedFile) {
        await runPreview(selectedFile, manualDate);
      }
    } catch {
      toast.error("Não foi possível salvar o vínculo do código Mercado Livre.");
    } finally {
      setLinkingId(null);
    }
  };

  const handleConfirmUpload = async () => {
    if (!selectedFile || !safety.isSafe) return;
    const previewToken = preview?.preview_token ?? "";
    if (!previewToken) {
      setParseError(
        "A prévia não devolveu o token de integridade. Gere uma nova prévia antes de confirmar a gravação.",
      );
      return;
    }
    setIsUploading(true);

    const formData = new FormData();
    formData.append("file", selectedFile);

    const params = new URLSearchParams({ replace_policy: "upsert", preview_token: previewToken });
    if (manualDate && summary?.date_source === "manual") {
      params.set("spend_date", manualDate);
    } else if (manualDate && manualDate !== summary?.period_start) {
      params.set("spend_date", manualDate);
    }

    try {
      const { data } = await api.post<MercadoLivreUploadConfirmResponse>(
        `/ads/upload/mercadolivre?${params.toString()}`,
        formData,
      );
      setUploadResult(data);
      toast.success(
        `${(data.inserted_count || 0) + (data.updated_count || 0)} registro(s) Mercado Livre gravado(s) com sucesso!`,
      );
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-range-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-sales-summary"] });
      onSuccess?.();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { detail?: string } } };
      const msg =
        axiosErr?.response?.data?.detail ||
        "Erro ao confirmar gravação dos anúncios Mercado Livre no servidor.";
      toast.error(msg);
      setParseError(`Erro do servidor: ${msg}`);
      if (axiosErr?.response?.status === 409 && selectedFile) {
        await runPreview(selectedFile, manualDate);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const copyUnmappedIds = () => {
    if (!preview?.unmapped_products?.length) return;
    const ids = preview.unmapped_products.map((p) => p.ml_product_id).join("\n");
    navigator.clipboard.writeText(ids);
    toast.success("Códigos MLB não mapeados copiados!");
  };

  const summary = preview?.summary;
  const hasItems = Boolean(preview?.matches && preview.matches.length > 0);
  const safety = evaluateImportSafety(summary, hasItems);
  const beforeAfterUpdates = extractBeforeAfterUpdates(
    summary,
    preview?.before_after_preview,
  );
  const importCounts = summarizeImportCounts(summary, uploadResult);
  const hasPreviewToken = Boolean(preview?.preview_token);

  const estimatedAcos =
    summary && (summary.total_gmv || 0) > 0
      ? ((summary.total_spent || 0) / (summary.total_gmv || 1)) * 100
      : null;

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xl duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
        {(isPreviewLoading || isUploading) && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] text-amber-500 dark:text-amber-400",
              styles.dialogBusyBar,
            )}
          />
        )}
        <DialogHeader className="p-5 pb-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                Importação de Relatórios Mercado Livre Ads
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Lê planilhas exportadas do Mercado Ads (CSV ou XLSX), identifica o período automaticamente e vincula por <strong>Código do anúncio (MLB)</strong>.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <Input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".csv,.xlsx"
            onChange={(e) => {
              if (e.target.files?.[0]) {
                processFile(e.target.files[0]);
              }
            }}
          />

          {uploadResult ? (
            <div className={cn("py-8 flex flex-col items-center text-center space-y-4", styles.dialogRise)}>
              <div
                className={cn(
                  "p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-full border border-emerald-200/60 dark:border-emerald-800/60",
                  styles.dialogPop,
                )}
              >
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">
                  {uploadResult.no_changes
                    ? "Arquivo conferido — nada foi gravado"
                    : "Importação Mercado Livre Concluída!"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  Dados consolidados para o dia{" "}
                  <span className="font-mono font-medium text-foreground">
                    {formatPeriodDisplay(uploadResult.period, uploadResult.period)}
                  </span>.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 w-full max-w-md pt-2">
                <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 text-center">
                  <div className="text-[11px] text-muted-foreground">Novos SKUs</div>
                  <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {uploadResult.inserted_count}
                  </div>
                </div>
                <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 text-center">
                  <div className="text-[11px] text-muted-foreground">Investimento no arquivo</div>
                  <div className="text-base font-bold font-mono text-foreground">
                    {formatCurrency(uploadResult.total_spent)}
                  </div>
                </div>
                <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/50 text-center">
                  <div className="text-[11px] text-muted-foreground">Receita no arquivo</div>
                  <div className="text-base font-bold font-mono text-foreground">
                    {formatCurrency(uploadResult.total_gmv)}
                  </div>
                </div>
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full max-w-xl">
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2">
                  <dt className="text-[10px] uppercase text-muted-foreground">Linhas lidas</dt>
                  <dd className="text-sm font-semibold tabular-nums text-foreground">
                    {importCounts.readRows ?? "—"}
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2">
                  <dt className="text-[10px] uppercase text-muted-foreground">Aplicadas</dt>
                  <dd className="text-sm font-semibold tabular-nums text-foreground">
                    {importCounts.appliedRows}
                  </dd>
                  <dd className="text-[10px] text-muted-foreground">
                    {importCounts.insertedRows} nova(s) · {importCounts.updatedRows} atualizada(s)
                  </dd>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2">
                  <dt className="text-[10px] uppercase text-muted-foreground">Ignoradas</dt>
                  <dd className="text-sm font-semibold tabular-nums text-foreground">
                    {importCounts.skippedRows}
                  </dd>
                  <dd className="text-[10px] text-muted-foreground">sem alteração ou pausadas</dd>
                </div>
                <div className="rounded-lg border border-zinc-200/80 dark:border-zinc-800/80 p-2">
                  <dt className="text-[10px] uppercase text-muted-foreground">Sem vínculo</dt>
                  <dd className="text-sm font-semibold tabular-nums text-foreground">
                    {importCounts.rejectedRows}
                  </dd>
                  <dd className="text-[10px] text-muted-foreground">não gravadas</dd>
                </div>
              </dl>
            </div>
          ) : (
            <>
              {!preview && !isPreviewLoading && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!isDragging) setIsDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                    setIsDragging(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    if (e.dataTransfer.files?.[0]) {
                      processFile(e.dataTransfer.files[0]);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "border-2 border-dashed rounded-xl p-10 text-center cursor-pointer",
                    styles.importDropzone,
                    isDragging
                      ? cn(
                          "border-primary bg-primary/5 ring-4 ring-primary/10",
                          styles.importDropzoneActive,
                        )
                      : "border-zinc-200 dark:border-zinc-800 hover:border-amber-400/70 dark:hover:border-amber-500/60 bg-zinc-50/40 dark:bg-zinc-900/20 hover:bg-amber-50/30 dark:hover:bg-amber-950/10",
                  )}
                >
                  <div className="flex flex-col items-center gap-3">
                    <div
                      className={cn(
                        "p-3 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400",
                        styles.importDropIcon,
                      )}
                    >
                      <UploadCloud className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        {isDragging
                          ? "Solte a planilha do Mercado Livre Ads aqui"
                          : "Arraste a planilha do Mercado Livre Ads ou clique para selecionar"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Suporta arquivos <strong>.csv</strong> ou <strong>.xlsx</strong> exportados do relatório de anúncios patrocinados (Product Ads).
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {isPreviewLoading && (
                <div
                  className={cn(
                    "py-12 flex flex-col items-center justify-center space-y-3 text-muted-foreground",
                    styles.dialogRise,
                  )}
                >
                  <Spinner size="md" />
                  <p className="text-xs font-medium">Lendo planilha Mercado Livre e validando códigos MLB...</p>
                  <div
                    aria-hidden="true"
                    className={cn(
                      "mt-1 h-1 w-48 text-amber-500 dark:text-amber-400",
                      styles.dialogBusyBar,
                    )}
                  />
                </div>
              )}

              {parseError && (
                <div className={cn("p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5", styles.dialogRise)}>
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">Erro na análise do arquivo</div>
                    <div>{parseError}</div>
                  </div>
                </div>
              )}

              {preview && summary && !isPreviewLoading && (
                <div className={cn("space-y-4", styles.dialogRise)}>
                  {/* Barra do arquivo + Data detectada/manual */}
                  <div className="card-surface-elevated p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="amber" className="text-[10px] font-mono uppercase">
                          MERCADO LIVRE • {summary.format}
                        </Badge>
                        <span className="text-xs font-medium text-foreground truncate" title={summary.filename}>
                          {summary.filename}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {summary.date_source === "metadata" || summary.date_source === "row_dates"
                            ? "Período detectado automaticamente na planilha:"
                            : summary.date_source === "manual"
                              ? "Data definida manualmente:"
                              : "Informe a data referente aos dados:"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Input
                        type="date"
                        value={manualDate}
                        disabled={Boolean(summary.is_multi_day)}
                        onChange={(e) => handleDateChange(e.target.value)}
                        aria-label="Data dos dados Mercado Livre"
                        className="h-8 w-[148px] text-xs font-mono bg-white dark:bg-[#131316]"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => resetState()}
                        className="h-8 text-xs text-muted-foreground"
                        title="Trocar arquivo"
                      >
                        <RotateCcw className="w-3.5 h-3.5 mr-1" />
                        Trocar
                      </Button>
                    </div>
                  </div>

                  {/* Alertas de bloqueio ou segurança */}
                  {!safety.isSafe && safety.blockingReason && (
                    <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-semibold">Importação bloqueada</div>
                        <div>{safety.blockingReason}</div>
                      </div>
                    </div>
                  )}

                  {safety.isSafe && (
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>
                        Prévia validada para{" "}
                        <strong className="font-mono">
                          {formatPeriodDisplay(summary.period_start, summary.period_end)}
                        </strong>
                        . {preview.matches.length} anúncio(s) vinculado(s) pronto(s) para gravação.
                      </span>
                    </div>
                  )}

                  {preview && !hasPreviewToken && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-800 dark:text-rose-200"
                    >
                      <strong className="font-semibold">Prévia sem token de integridade.</strong>{" "}
                      Gere novamente a prévia antes de confirmar; sem o token não é possível garantir
                      que o estado do catálogo e dos anúncios não mudou desde a conferência. Se o
                      aviso persistir, a API conectada não oferece essa verificação.
                    </div>
                  )}

                  {safety.isSafe && safety.warningNotes.length > 0 && (
                    <div
                      role="status"
                      className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/15 text-xs text-amber-800 dark:text-amber-200 space-y-1.5"
                    >
                      <div className="font-semibold flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                        <span>Alertas de Validação da Planilha</span>
                      </div>
                      <ul className="space-y-1 list-disc pl-4 text-[11px] leading-relaxed">
                        {safety.warningNotes.map((note, idx) => (
                          <li key={idx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* KPIs da prévia */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[11px] text-muted-foreground">Investimento</div>
                      <div className="text-sm font-bold font-mono mt-0.5 text-foreground">
                        {formatCurrency(summary.total_spent || 0)}
                      </div>
                    </div>
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[11px] text-muted-foreground">Receita Ads</div>
                      <div className="text-sm font-bold font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(summary.total_gmv || 0)}
                      </div>
                    </div>
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[11px] text-muted-foreground">Vendas Ads</div>
                      <div className="text-sm font-bold font-mono mt-0.5 text-foreground">
                        {formatNumber(summary.total_orders || 0)}
                      </div>
                    </div>
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[11px] text-muted-foreground">ACOS Estimado</div>
                      <div className="text-sm font-bold font-mono mt-0.5 text-foreground">
                        {estimatedAcos !== null
                          ? `${estimatedAcos.toFixed(1).replace(".", ",")}%`
                          : "--"}
                      </div>
                    </div>
                  </div>

                  {/* Comparativo Antes x Depois (atualizações) */}
                  {beforeAfterUpdates.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Atualização incremental detectada ({beforeAfterUpdates.length} SKU(s))</span>
                      </div>
                      <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 overflow-hidden bg-card">
                        <div className="overflow-x-auto max-h-48">
                          <Table className="w-full text-xs text-left border-collapse">
                            <TableHeader className="bg-indigo-50/70 dark:bg-indigo-950/40 sticky top-0 border-b border-indigo-200/80 dark:border-indigo-900/60 text-[11px]">
                              <TableRow>
                                <TableHead className="p-2 pl-3">SKU / Anúncio</TableHead>
                                <TableHead className="p-2 text-right">Investimento</TableHead>
                                <TableHead className="p-2 text-right">Receita Ads</TableHead>
                                <TableHead className="p-2 text-right pr-3">Vendas Ads</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border/60">
                              {beforeAfterUpdates.map((item, idx) => (
                                <TableRow key={idx}>
                                  <TableCell className="p-2 pl-3">
                                    <div className="font-mono font-semibold text-primary">{item.product_sku}</div>
                                    <div className="text-[11px] text-muted-foreground truncate max-w-[220px]" title={item.ad_name}>
                                      {item.ad_name}
                                    </div>
                                  </TableCell>
                                  <TableCell className="p-2 text-right tabular-nums">
                                    <div className="text-[11px] text-muted-foreground line-through">
                                      {formatCurrency(item.before?.spent ?? 0)}
                                    </div>
                                    <div className="font-medium">{formatCurrency(item.after?.spent ?? 0)}</div>
                                  </TableCell>
                                  <TableCell className="p-2 text-right tabular-nums">
                                    <div className="text-[11px] text-muted-foreground line-through">
                                      {formatCurrency(item.before?.revenue ?? 0)}
                                    </div>
                                    <div className="font-medium text-emerald-600 dark:text-emerald-400">
                                      {formatCurrency(item.after?.revenue ?? 0)}
                                    </div>
                                  </TableCell>
                                  <TableCell className="p-2 text-right pr-3 tabular-nums">
                                    <div className="text-[11px] text-muted-foreground line-through">
                                      {formatNumber(item.before?.orders ?? 0)}
                                    </div>
                                    <div className="font-medium">{formatNumber(item.after?.orders ?? 0)}</div>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Anúncios Vinculados */}
                  {preview.matches.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          Anúncios Vinculados ({preview.matches.length})
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          Vínculo por Código MLB
                        </span>
                      </div>
                      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-card">
                        <div className="overflow-x-auto max-h-48">
                          <Table className="w-full text-xs text-left border-collapse">
                            <TableHeader className="bg-muted/40 sticky top-0 border-b border-border/80 text-[11px] text-muted-foreground">
                              <TableRow>
                                <TableHead className="p-2 pl-3">Código MLB</TableHead>
                                <TableHead className="p-2">SKU Pareto</TableHead>
                                <TableHead className="p-2">Anúncio</TableHead>
                                <TableHead className="p-2">Campanha</TableHead>
                                <TableHead className="p-2 text-right">Invest.</TableHead>
                                <TableHead className="p-2 text-right">Vendas</TableHead>
                                <TableHead className="p-2 text-right pr-3">Receita</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border/60">
                              {preview.matches.map((m, idx) => (
                                <TableRow key={idx} className="hover:bg-muted/20">
                                  <TableCell className="p-2 pl-3 font-mono text-[11px] text-muted-foreground">
                                    {m.ml_product_id}
                                  </TableCell>
                                  <TableCell className="p-2 font-mono font-semibold text-primary">
                                    {m.product_sku}
                                  </TableCell>
                                  <TableCell className="p-2 truncate max-w-[180px]" title={m.ad_name}>
                                    {m.ad_name}
                                  </TableCell>
                                  <TableCell className="p-2 text-[11px] text-muted-foreground truncate max-w-[110px]" title={m.campaign_name || undefined}>
                                    {m.campaign_name || "—"}
                                  </TableCell>
                                  <TableCell className="p-2 text-right tabular-nums">
                                    {formatCurrency(m.spent)}
                                  </TableCell>
                                  <TableCell className="p-2 text-right tabular-nums">
                                    {formatNumber(m.orders)}
                                  </TableCell>
                                  <TableCell className="p-2 text-right pr-3 tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                                    {formatCurrency(m.gmv)}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Anúncios sem vínculo — permite vincular diretamente ao SKU */}
                  {preview.unmapped_products.length > 0 && (
                    <div className="space-y-2 p-3.5 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                            Anúncios sem vínculo de SKU ({preview.unmapped_products.length})
                          </div>
                          <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                            Vincule cada código MLB a um SKU do catálogo para incluí-lo automaticamente na importação.
                          </p>
                          <p className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                            Salvar o vínculo grava imediatamente no cadastro (grupo do produto ou perfil do SKU), antes de confirmar a importação. Fechar este diálogo não desfaz um vínculo salvo.
                          </p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={copyUnmappedIds}
                          className="h-7 text-[11px] gap-1 bg-white dark:bg-[#131316]"
                        >
                          <Copy className="w-3 h-3" />
                          Copiar MLBs
                        </Button>
                      </div>

                      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                        {preview.unmapped_products.map((item) => {
                          const selectedSku = selectedSkuByMlId[item.ml_product_id] || "";
                          const isLinking = linkingId === item.ml_product_id;
                          return (
                            <div
                              key={item.ml_product_id}
                              className="p-2.5 rounded-lg bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-medium text-foreground truncate" title={item.name}>
                                  {item.name}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono flex-wrap">
                                  <span>{item.ml_product_id}</span>
                                  {item.campaign_name && (
                                    <>
                                      <span>•</span>
                                      <span className="font-sans">{item.campaign_name}</span>
                                    </>
                                  )}
                                  <span>•</span>
                                  <span>Invest.: {formatCurrency(item.spent)}</span>
                                  <span>•</span>
                                  <span>Vendas: {item.orders}</span>
                                  <span>•</span>
                                  <span>Receita: {formatCurrency(item.gmv)}</span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <select
                                  value={selectedSku}
                                  onChange={(e) =>
                                    setSelectedSkuByMlId((prev) => ({
                                      ...prev,
                                      [item.ml_product_id]: e.target.value,
                                    }))
                                  }
                                  aria-label={`Selecionar SKU para ${item.name}`}
                                  className="h-8 max-w-[200px] rounded-md border border-input bg-background px-2 text-xs text-foreground"
                                >
                                  <option value="">Selecionar SKU...</option>
                                  {sortedCatalog.map((c) => (
                                    <option key={c.product_sku} value={c.product_sku}>
                                      {c.product_sku} — {c.display_name || c.erp_name}
                                    </option>
                                  ))}
                                </select>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={!selectedSku || isLinking}
                                  onClick={() => handleLinkSku(item.ml_product_id)}
                                  className="h-8 text-xs gap-1"
                                >
                                  {isLinking ? (
                                    <Spinner size="xs" />
                                  ) : (
                                    <Link2 className="w-3.5 h-3.5" />
                                  )}
                                  Salvar vínculo
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {savedLinks.length > 0 && (
                    <div
                      role="status"
                      className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 dark:bg-emerald-500/10 p-3 text-[11px] text-emerald-900 dark:text-emerald-200"
                    >
                      <p className="font-semibold">
                        Vínculos já gravados no catálogo nesta sessão ({savedLinks.length})
                      </p>
                      <ul className="mt-1 space-y-0.5 font-mono">
                        {savedLinks.map((link) => (
                          <li key={link.id}>
                            {link.id} → {link.target}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1 text-emerald-800/80 dark:text-emerald-300/80">
                        Essas gravações foram imediatas e não dependem da confirmação da planilha.
                      </p>
                    </div>
                  )}

                  {/* Política de gravação */}
                  <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-muted/20 text-[11px] text-muted-foreground space-y-1">
                    <p className="font-semibold text-foreground flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-500" />
                      Política de Gravação: Upsert Seguro
                    </p>
                    <p>
                      A confirmação grava os resultados do canal <strong>Mercado Livre</strong> para o dia{" "}
                      <span className="font-mono text-foreground font-medium">
                        {formatPeriodDisplay(summary.period_start, summary.period_end)}
                      </span>{" "}
                      sem alterar dados de Shopee, TikTok ou outros marketplaces.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="p-4 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex flex-row items-center justify-between">
          {uploadResult ? (
            <div className="flex items-center justify-between w-full">
              <Button
                variant="outline"
                size="sm"
                onClick={() => resetState()}
                className="text-xs motion-safe:active:scale-[0.98]"
              >
                Importar outro arquivo
              </Button>
              <Button
                size="sm"
                variant="default"
                onClick={() => handleDialogChange(false)}
                className="text-xs motion-safe:active:scale-[0.98]"
              >
                Concluir
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-2 w-full">
              <Button
                variant="outline"
                size="sm"
                disabled={isUploading || isPreviewLoading}
                onClick={() => handleDialogChange(false)}
                className="text-xs motion-safe:active:scale-[0.98]"
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                variant={safety.isSafe ? "default" : "secondary"}
                disabled={!preview || isUploading || isPreviewLoading || !safety.isSafe || !hasPreviewToken}
                title={!hasPreviewToken ? "Gere novamente a prévia para obter o token de integridade." : undefined}
                onClick={handleConfirmUpload}
                className="text-xs gap-1.5 motion-safe:active:scale-[0.98]"
              >
                {isUploading ? (
                  <>
                    <Spinner size="xs" variant="inverted" />
                    Gravando dados...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Confirmar e Gravar
                  </>
                )}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
