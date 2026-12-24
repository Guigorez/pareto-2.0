"use client";
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useState, useRef } from "react";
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
import { Spinner } from "@/components/ui/spinner";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  Layers,
  Copy,
  RotateCcw,
  ShieldCheck,
  Check,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { formatCurrency, formatNumber, cn } from "@/lib/utils";
import styles from "./aurora/central-ads.module.css";
import {
  evaluateImportSafety,
  formatPeriodDisplay,
  validateImportFileType,
  extractBeforeAfterUpdates,
  summarizeImportCounts,
  type ShopeeUploadSummary,
  type ShopeeAdsBeforeAfterItem,
  type ShopeeAdsMetricSet,
  type ShopeeReconciliation,
} from "./shopee-ads-import-safety";

export type { ShopeeUploadSummary, ShopeeAdsBeforeAfterItem, ShopeeAdsMetricSet, ShopeeReconciliation };

export interface ShopeeUploadPreviewMatchItem {
  shopee_product_id: string;
  ad_name: string;
  product_sku: string;
  group_id: number | null;
  spent: number;
  gmv: number;
  impressions: number;
  clicks: number;
  orders: number;
  items_sold: number;
  add_to_cart: number;
  category: string;
  status: string | null;
  shopee_acos: number | null;
  shopee_roas: number | null;
  has_manual_collision?: boolean;
  has_divergent_collision?: boolean;
  action?: string;
  provenance_status?: string;
  before_metrics?: ShopeeAdsMetricSet | null;
  after_metrics?: ShopeeAdsMetricSet;
  diff_metrics?: ShopeeAdsMetricSet | null;
}

export interface ShopeeUploadPreviewUnmappedItem {
  shopee_product_id: string;
  name: string;
  spent: number;
  gmv: number;
  impressions: number;
  clicks: number;
  reason: string;
}

export interface ShopeeUploadPreviewAggregateItem {
  name: string;
  shopee_product_id: string;
  spent: number;
  gmv: number;
  impressions: number;
  clicks: number;
  orders: number;
  note: string;
  excluded_from_spend_to_prevent_duplication: boolean;
}

export interface ShopeeUploadPreviewResponse {
  success: boolean;
  summary: ShopeeUploadSummary;
  matches: ShopeeUploadPreviewMatchItem[];
  unmapped_products: ShopeeUploadPreviewUnmappedItem[];
  aggregate_rows: ShopeeUploadPreviewAggregateItem[];
  replace_policy_options?: string[];
  reconciliation?: ShopeeReconciliation | null;
  has_updates?: boolean;
  updated_skus?: string[];
  inserted_skus?: string[];
  identical_skus?: string[];
  before_after_preview?: ShopeeAdsBeforeAfterItem[];
}

export interface ShopeeUploadConfirmResponse {
  success: boolean;
  period: string;
  report_type: string;
  inserted_count: number;
  updated_count: number;
  skipped_count: number;
  no_changes?: boolean;
  replace_policy: string;
  batch_id?: number | null;
  total_spent: number;
  total_gmv: number;
  unmapped_products: ShopeeUploadPreviewUnmappedItem[];
  overlap_notes: string[];
}

interface ShopeeAdsImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

type ShopeeResolutionMode = "update" | "merge" | "replace";

const RESOLUTION_LABELS: Record<ShopeeResolutionMode, string> = {
  update: "Atualização de origem",
  merge: "Unificação de origens distintas",
  replace: "Substituição de registros do dia",
};

export function ShopeeAdsImportDialog({
  open,
  onOpenChange,
  onSuccess,
}: ShopeeAdsImportDialogProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ShopeeUploadPreviewResponse | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<ShopeeUploadConfirmResponse | null>(null);
  const [resolution, setResolution] = useState<ShopeeResolutionMode>("update");
  const [distinctConfirmed, setDistinctConfirmed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const resetState = () => {
    setSelectedFile(null);
    setPreview(null);
    setParseError(null);
    setIsPreviewLoading(false);
    setIsUploading(false);
    setUploadResult(null);
    setResolution("update");
    setDistinctConfirmed(false);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDialogChange = (isOpen: boolean) => {
    if (!isOpen && !isUploading && !isPreviewLoading) {
      resetState();
    }
    onOpenChange(isOpen);
  };

  const fetchPreview = async (
    file: File,
    nextResolution: ShopeeResolutionMode,
    nextDistinct: boolean,
  ) => {
    setIsPreviewLoading(true);
    setParseError(null);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const params = new URLSearchParams({
        resolution: nextResolution,
        distinct: String(nextDistinct),
      });
      const { data } = await api.post<ShopeeUploadPreviewResponse>(
        `/ads/upload/shopee/preview?${params.toString()}`,
        formData,
      );
      if (!data || !data.success) {
        setParseError("O backend não conseguiu reconhecer o layout da planilha Shopee.");
      } else {
        setPreview(data);
        setResolution(nextResolution);
        setDistinctConfirmed(nextDistinct);
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      const msg =
        axiosErr?.response?.data?.detail ||
        "Falha ao processar prévia do arquivo no servidor.";
      setParseError(msg);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const processFile = async (file: File) => {
    resetState();
    setSelectedFile(file);

    const typeValidation = validateImportFileType(file);
    if (!typeValidation.valid) {
      setParseError(typeValidation.error || "Formato de arquivo não suportado.");
      return;
    }

    await fetchPreview(file, "update", false);
  };

  const handleResolutionChange = async (
    nextResolution: ShopeeResolutionMode,
    nextDistinct: boolean = false,
  ) => {
    if (!selectedFile || isPreviewLoading || isUploading) return;
    await fetchPreview(selectedFile, nextResolution, nextDistinct);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleConfirmUpload = async () => {
    if (!selectedFile || !safety.isSafe) return;
    const previewToken = preview?.reconciliation?.preview_token ?? "";
    if (!previewToken) {
      setParseError(
        "A prévia não devolveu o token de integridade. Gere uma nova prévia antes de confirmar a gravação.",
      );
      return;
    }
    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const params = new URLSearchParams({
        resolution,
        distinct: String(distinctConfirmed),
        preview_token: previewToken,
      });
      const { data } = await api.post<ShopeeUploadConfirmResponse>(
        `/ads/upload/shopee?${params.toString()}`,
        formData,
      );
      setUploadResult(data);
      toast.success(
        data.no_changes
          ? "Arquivo conferido: nenhuma alteração necessária."
          : `${(data.inserted_count || 0) + (data.updated_count || 0)} registro(s) gravados com sucesso!`,
      );
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-range-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-sales-summary"] });
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { detail?: string } } };
      const msg =
        axiosErr?.response?.data?.detail ||
        "Erro ao confirmar gravação dos anúncios no servidor.";
      toast.error(msg);
      setParseError(`Erro do servidor: ${msg}`);
      if (axiosErr?.response?.status === 409 && selectedFile) {
        await fetchPreview(selectedFile, resolution, distinctConfirmed);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const copyUnmappedIds = () => {
    if (!preview?.unmapped_products) return;
    const ids = preview.unmapped_products.map((p) => p.shopee_product_id).join("\n");
    navigator.clipboard.writeText(ids);
    toast.success("IDs dos produtos não mapeados copiados!");
  };

  const summary = preview?.summary;
  const reconciliation = preview?.reconciliation ?? null;
  const isGmvMax = summary?.report_type === "GMV_MAX";
  const reportTypeLabel = isGmvMax
    ? "GMV Max da Loja (Campanha)"
    : "Dados Gerais de Anúncios Shopee (Diário)";
  const hasItems = Boolean(preview?.matches && preview.matches.length > 0);
  const safety = evaluateImportSafety(summary, hasItems, reconciliation);
  const beforeAfterUpdates = extractBeforeAfterUpdates(
    summary,
    preview?.before_after_preview,
    reconciliation,
  );
  const importCounts = summarizeImportCounts(summary, uploadResult);
  const hasPreviewToken = Boolean(reconciliation?.preview_token);
  const showResolutionChoices = Boolean(
    reconciliation &&
      (safety.conflictType === "cross_source" ||
        safety.conflictType === "distinct_confirmation_required" ||
        safety.conflictType === "same_source_in_merge" ||
        resolution !== "update"),
  );

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl shadow-2xl duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-0">
        {(isPreviewLoading || isUploading) && (
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] text-indigo-500 dark:text-indigo-400",
              styles.dialogBusyBar,
            )}
          />
        )}
        <DialogHeader className="p-5 pb-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200/60 dark:border-indigo-800/60">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold tracking-tight text-foreground">
                Importação de Relatórios Shopee Ads
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Prévia real do motor de Ads para planilhas <strong>GMV Max da Loja</strong> e <strong>Dados Gerais</strong> (XLSX ou CSV).
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <Input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".xlsx,.csv"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                processFile(e.target.files[0]);
              }
            }}
          />

          {/* Resultado P\u00f3s-Grava\u00e7\u00e3o Conclu\u00edda */}
          {uploadResult ? (
            <div className={cn("space-y-4 py-2", styles.dialogRise)}>
              <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-500/10 flex items-start gap-3">
                <CheckCircle2 className={cn("w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5", styles.dialogPop)} />
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                    {uploadResult.no_changes
                      ? "Arquivo conferido — nada foi gravado"
                      : "Importação Gravada com Sucesso"}
                  </h3>
                  <p className="text-xs text-emerald-700/90 dark:text-emerald-300/90 mt-1">
                    {uploadResult.no_changes ? (
                      <>
                        Arquivo validado para o período{" "}
                        <span className="font-mono font-medium">{uploadResult.period}</span> — nenhuma alteração foi necessária.
                      </>
                    ) : (
                      <>
                        Foram processados{" "}
                        <strong>{uploadResult.inserted_count + uploadResult.updated_count}</strong> registros para o período{" "}
                        <span className="font-mono font-medium">{uploadResult.period}</span> via{" "}
                        <strong>
                          {RESOLUTION_LABELS[uploadResult.replace_policy as ShopeeResolutionMode] ||
                            uploadResult.replace_policy}
                        </strong>
                        .
                      </>
                    )}
                  </p>
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                    Total gasto gravado: {formatCurrency(uploadResult.total_spent)} | GMV registrado: {formatCurrency(uploadResult.total_gmv)}
                  </p>
                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                    <div className="rounded-lg border border-emerald-500/20 bg-white/60 dark:bg-zinc-900/40 p-2">
                      <dt className="text-[10px] uppercase text-muted-foreground">Linhas lidas</dt>
                      <dd className="text-sm font-semibold tabular-nums text-foreground">
                        {importCounts.readRows ?? "—"}
                      </dd>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-white/60 dark:bg-zinc-900/40 p-2">
                      <dt className="text-[10px] uppercase text-muted-foreground">Aplicadas</dt>
                      <dd className="text-sm font-semibold tabular-nums text-foreground">
                        {importCounts.appliedRows}
                      </dd>
                      <dd className="text-[10px] text-muted-foreground">
                        {importCounts.insertedRows} nova(s) · {importCounts.updatedRows} atualizada(s)
                      </dd>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-white/60 dark:bg-zinc-900/40 p-2">
                      <dt className="text-[10px] uppercase text-muted-foreground">Ignoradas</dt>
                      <dd className="text-sm font-semibold tabular-nums text-foreground">
                        {importCounts.skippedRows}
                      </dd>
                      <dd className="text-[10px] text-muted-foreground">sem alteração ou pausadas</dd>
                    </div>
                    <div className="rounded-lg border border-emerald-500/20 bg-white/60 dark:bg-zinc-900/40 p-2">
                      <dt className="text-[10px] uppercase text-muted-foreground">Sem vínculo</dt>
                      <dd className="text-sm font-semibold tabular-nums text-foreground">
                        {importCounts.rejectedRows}
                      </dd>
                      <dd className="text-[10px] text-muted-foreground">não gravadas</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Se houver notas de sobreposi\u00e7\u00e3o */}
              {uploadResult.overlap_notes && uploadResult.overlap_notes.length > 0 && (
                <div className="p-3.5 rounded-xl border border-blue-500/30 bg-blue-500/5 dark:bg-blue-500/10 text-xs text-blue-800 dark:text-blue-300 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Proteção Anti-Duplicação Confirmada
                  </div>
                  {uploadResult.overlap_notes.map((note, idx) => (
                    <p key={idx} className="text-[11px] leading-relaxed">
                      {note}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Dropzone de Arquivo */}
              {!selectedFile && (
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
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "card-surface-elevated border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer",
                    styles.importDropzone,
                    isDragging
                      ? cn(
                          "border-indigo-500 bg-indigo-500/10 ring-4 ring-indigo-500/10",
                          styles.importDropzoneActive,
                        )
                      : "border-zinc-200 dark:border-zinc-800 hover:border-indigo-500/50 dark:hover:border-indigo-500/50 bg-zinc-50/50 dark:bg-zinc-900/20 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/10",
                  )}
                >
                  <div
                    className={cn(
                      "p-3 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 mb-3",
                      styles.importDropIcon,
                    )}
                  >
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    {isDragging
                      ? "Solte a planilha Shopee Ads aqui"
                      : "Clique para selecionar ou arraste a planilha Shopee Ads"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                    Suporta arquivos <strong>.xlsx</strong> e <strong>.csv</strong> exportados diretamente do Seller Center da Shopee.
                  </p>
                  <div className="flex items-center gap-2 mt-4">
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      Dados Gerais de Anúncios (XLSX/CSV)
                    </Badge>
                    <Badge variant="secondary" className="text-[11px] font-normal">
                      GMV Max da Loja (XLSX/CSV)
                    </Badge>
                  </div>
                </div>
              )}

              {/* Spinner de Pr\u00e9via Real */}
              {isPreviewLoading && (
                <div
                  className={cn(
                    "flex flex-col items-center justify-center py-8 gap-2",
                    styles.dialogRise,
                  )}
                >
                  <Spinner size="md" variant="primary" />
                  <span className="text-xs text-muted-foreground">
                    Consultando motor de Ads e gerando prévia sem escrita no banco...
                  </span>
                  <div
                    aria-hidden="true"
                    className={cn(
                      "mt-1 h-1 w-48 text-indigo-500 dark:text-indigo-400",
                      styles.dialogBusyBar,
                    )}
                  />
                </div>
              )}

              {/* Alerta de Erro */}
              {parseError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  aria-atomic="true"
                  className={cn(
                    "p-3.5 rounded-xl border border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-2.5 text-xs",
                    styles.dialogRise,
                  )}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold">Aviso de Importação:</span> {parseError}
                  </div>
                </div>
              )}

              {/* Card de Pr\u00e9via Real do Backend */}
              {preview && summary && (
                <div className={cn("space-y-4", styles.dialogRise)}>
                  {/* Cabe\u00e7alho do arquivo detectado */}
                  <div className="card-surface-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-indigo-500 shrink-0" />
                      <div className="truncate">
                        <div className="text-xs font-semibold text-foreground truncate">
                          {summary.filename}
                        </div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] px-1.5 py-0 font-medium",
                              isGmvMax
                                ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20"
                                : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
                            )}
                          >
                            {reportTypeLabel}
                          </Badge>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <Calendar className="w-3 h-3 text-muted-foreground" />
                            {formatPeriodDisplay(summary.period_start, summary.period_end)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={resetState}
                      className="text-[11px] gap-1 text-muted-foreground hover:text-foreground shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Trocar arquivo
                    </Button>
                  </div>

                  {/* Alerta de Bloqueio de Seguran\u00e7a / Colis\u00e3o / Data Inv\u00e1lida */}
                  {!safety.isSafe && safety.blockingReason && (
                    <div
                      role="alert"
                      aria-live="assertive"
                      aria-atomic="true"
                      className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 dark:bg-rose-500/15 text-xs text-rose-800 dark:text-rose-200 space-y-2.5"
                    >
                      <div className="font-semibold flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />
                        <span>Gravação Bloqueada por Segurança</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                        {safety.blockingReason}
                      </p>

                      {/* SKUs com Conflito Divergente */}
                      {safety.divergentSkus && safety.divergentSkus.length > 0 && (
                        <div className="pt-2 border-t border-rose-200/80 dark:border-rose-900/40 space-y-1">
                          <span className="font-medium text-[11px] text-rose-800 dark:text-rose-200">
                            SKUs com conflito divergente detectados ({safety.divergentSkus.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {safety.divergentSkus.map((sku) => (
                              <Badge
                                key={sku}
                                variant="destructive"
                                className="text-[10px] font-mono px-2 py-0.5 bg-rose-600/90 hover:bg-rose-600 dark:bg-rose-600 text-white border-0"
                              >
                                {sku}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* SKUs com Conflito Manual */}
                      {safety.manualSkus && safety.manualSkus.length > 0 && (
                        <div className="pt-2 border-t border-rose-200/80 dark:border-rose-900/40 space-y-1">
                          <span className="font-medium text-[11px] text-rose-800 dark:text-rose-200">
                            SKUs com conflito manual ({safety.manualSkus.length}):
                          </span>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {safety.manualSkus.map((sku) => (
                              <Badge
                                key={sku}
                                variant="destructive"
                                className="text-[10px] font-mono px-2 py-0.5 bg-amber-600/90 hover:bg-amber-600 dark:bg-amber-600 text-white border-0"
                              >
                                {sku}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Orientação Concreta ao Usuário */}
                      {safety.guidance && (
                        <div className="pt-2 border-t border-rose-200/80 dark:border-rose-900/40">
                          <p className="text-[11px] leading-relaxed text-rose-700/90 dark:text-rose-300/90">
                            <strong className="font-medium">Como proceder:</strong> {safety.guidance}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Alertas não-bloqueantes de validação (ex.: gasto > 0 e receita zerada com vizinhos com receita) */}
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

                  {/* Resumo de M\u00e9tricas Gerais Detectadas */}
                  {showResolutionChoices && (
                    <div className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/5 dark:bg-indigo-500/10 space-y-3 text-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="font-semibold text-foreground">
                            Como deseja conciliar estas planilhas nesta data?
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {reconciliation?.existing_sources?.length
                              ? `Origem existente no banco: ${reconciliation.existing_sources.join(", ")}. `
                              : ""}
                            Reenvios idênticos nunca são somados duas vezes.
                          </p>
                        </div>
                        {safety.conflictType === "same_source_in_merge" && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => handleResolutionChange("update", false)}
                            disabled={isPreviewLoading}
                            className="shrink-0 text-[11px]"
                          >
                            Atualizar esta origem
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleResolutionChange("merge", distinctConfirmed)}
                          disabled={isPreviewLoading}
                          className={cn(
                            "text-left p-3 rounded-xl border space-y-1 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transition-none",
                            resolution === "merge"
                              ? "border-indigo-500 bg-indigo-500/10 dark:bg-indigo-500/20 shadow-xs"
                              : "border-zinc-200/80 dark:border-zinc-800/80 bg-card hover:border-indigo-400/60",
                          )}
                        >
                          <div className="font-semibold text-foreground flex items-center justify-between gap-2">
                            <span>Unificar origens distintas</span>
                            <Badge variant={resolution === "merge" ? "default" : "outline"} className="text-[10px]">
                              Juntar relatórios
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            Mantém o relatório anterior e soma esta planilha como campanha separada (ex.: GMV Max + Dados Gerais/CPC).
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleResolutionChange("replace", false)}
                          disabled={isPreviewLoading}
                          className={cn(
                            "text-left p-3 rounded-xl border space-y-1 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.99] motion-reduce:transition-none",
                            resolution === "replace"
                              ? "border-amber-500 bg-amber-500/10 dark:bg-amber-500/20 shadow-xs"
                              : "border-zinc-200/80 dark:border-zinc-800/80 bg-card hover:border-amber-400/60",
                          )}
                        >
                          <div className="font-semibold text-foreground flex items-center justify-between gap-2">
                            <span>Sobrescrever existentes</span>
                            <Badge variant={resolution === "replace" ? "default" : "outline"} className="text-[10px]">
                              Substituir dia
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground leading-relaxed">
                            Substitui os dados importados anteriores destes SKUs nesta data mantendo apenas os valores desta planilha.
                          </p>
                        </button>
                      </div>

                      {resolution === "merge" && (
                        <label className="flex items-start gap-2 pt-1 text-[11px] text-foreground cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={distinctConfirmed}
                            disabled={isPreviewLoading}
                            onChange={(e) => handleResolutionChange("merge", e.target.checked)}
                            className="mt-0.5 rounded border-zinc-400 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span>
                            Confirmo que estas duas planilhas são campanhas distintas e não contêm valores sobrepostos.
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Resumo de M\u00e9tricas Gerais Detectadas */}
                  {((summary.ignored_rows_count ?? 0) > 0 || safety.noChanges) && (
                    <div role="status" className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-muted/20 p-4 text-sm dark:border-zinc-800/80">
                      <h3 className="font-semibold text-foreground">
                        {safety.noChanges ? "Arquivo reconhecido — sem novos dados" : "Anúncios pausados preservados"}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {safety.noChanges
                          ? safety.guidance
                          : `${summary.ignored_rows_count} anúncio(s) pausado(s), sem gastos ou conversões, serão ignorados. Os resultados já registrados do GMV Max permanecem preservados; as demais linhas serão avaliadas normalmente.`}
                      </p>
                    </div>
                  )}

                  {preview && !hasPreviewToken && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-800 dark:text-rose-200"
                    >
                      <strong className="font-semibold">Prévia sem token de integridade.</strong>{" "}
                      Gere novamente a prévia antes de confirmar; sem o token, a gravação não pode
                      garantir que os dados não mudaram desde a conferência. Se o aviso persistir, a
                      API conectada não oferece essa verificação.
                    </div>
                  )}

                  {(reconciliation?.skipped_count ?? 0) > 0 && (
                    <div
                      role="status"
                      className="card-surface-elevated rounded-xl border border-zinc-200/80 bg-muted/20 p-3 text-xs dark:border-zinc-800/80"
                    >
                      <span className="font-semibold text-foreground">
                        {reconciliation?.skipped_count} linha(s) sem alteração
                      </span>{" "}
                      <span className="text-muted-foreground">
                        — os valores já coincidem com o banco e serão contados como ignorados, sem nova gravação.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[10px] font-medium text-muted-foreground uppercase">
                        Investimento Total
                      </div>
                      <div className="text-base font-semibold tabular-nums mt-0.5 text-foreground">
                        {formatCurrency(summary.total_spent ?? 0)}
                      </div>
                    </div>
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[10px] font-medium text-muted-foreground uppercase">
                        Receita / GMV Shopee
                      </div>
                      <div className="text-base font-semibold tabular-nums mt-0.5 text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(summary.total_gmv ?? 0)}
                      </div>
                    </div>
                    <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-card">
                      <div className="text-[10px] font-medium text-muted-foreground uppercase">
                        ACOS Shopee do Lote
                      </div>
                      <div className="text-base font-semibold tabular-nums mt-0.5 font-mono">
                        {(summary.total_gmv ?? 0) > 0
                          ? `${(((summary.total_spent ?? 0) / (summary.total_gmv ?? 1)) * 100).toFixed(1).replace(".", ",") }%`
                          : "-"}
                      </div>
                    </div>
                  </div>

                  {/* PR\u00c9VIA DE ATUALIZA\u00c7\u00d5ES ANTES / DEPOIS POR SKU */}
                  {beforeAfterUpdates.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground flex items-center gap-1.5">
                            <RefreshCw className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            Prévia de Atualizações (Antes / Depois)
                          </span>
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 font-mono bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20"
                          >
                            {beforeAfterUpdates.length} SKU{beforeAfterUpdates.length > 1 ? "s" : ""} a atualizar
                          </Badge>
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          Valores no banco vs. novos dados da planilha
                        </span>
                      </div>

                      <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 overflow-hidden bg-card shadow-xs">
                        <div className="overflow-x-auto max-h-56">
                          <Table className="w-full text-xs text-left border-collapse">
                            <TableHeader className="bg-indigo-50/70 dark:bg-indigo-950/40 sticky top-0 border-b border-indigo-200/80 dark:border-indigo-900/60 text-[11px] text-indigo-950 dark:text-indigo-200 font-medium">
                              <TableRow>
                                <TableHead className="p-2 pl-3">SKU / Anúncio</TableHead>
                                <TableHead className="p-2 text-right">Investimento</TableHead>
                                <TableHead className="p-2 text-right">Receita (GMV)</TableHead>
                                <TableHead className="p-2 text-right">Cliques</TableHead>
                                <TableHead className="p-2 text-right pr-3">Pedidos</TableHead>
                                <TableHead className="p-2 text-right">Impressões</TableHead>
                                <TableHead className="p-2 text-right">Itens vendidos</TableHead>
                                <TableHead className="p-2 text-right pr-3">Adições ao carrinho</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border/60">
                              {beforeAfterUpdates.map((item, idx) => {
                                const beforeSpent = item.before?.spent ?? 0;
                                const afterSpent = item.after?.spent ?? 0;
                                const diffSpent = item.diff?.spent ?? (afterSpent - beforeSpent);

                                const beforeRev = item.before?.revenue ?? 0;
                                const afterRev = item.after?.revenue ?? 0;
                                const diffRev = item.diff?.revenue ?? (afterRev - beforeRev);

                                const beforeClicks = item.before?.clicks ?? 0;
                                const afterClicks = item.after?.clicks ?? 0;
                                const diffClicks = item.diff?.clicks ?? (afterClicks - beforeClicks);

                                const beforeOrders = item.before?.orders ?? 0;
                                const afterOrders = item.after?.orders ?? 0;
                                const diffOrders = item.diff?.orders ?? (afterOrders - beforeOrders);

                                const beforeImpressions = item.before?.impressions;
                                const afterImpressions = item.after?.impressions;
                                const diffImpressions =
                                  item.diff?.impressions ??
                                  (beforeImpressions != null && afterImpressions != null
                                    ? afterImpressions - beforeImpressions
                                    : undefined);

                                const beforeItemsSold = item.before?.items_sold;
                                const afterItemsSold = item.after?.items_sold;
                                const diffItemsSold =
                                  item.diff?.items_sold ??
                                  (beforeItemsSold != null && afterItemsSold != null
                                    ? afterItemsSold - beforeItemsSold
                                    : undefined);

                                const beforeAddToCart = item.before?.add_to_cart;
                                const afterAddToCart = item.after?.add_to_cart;
                                const diffAddToCart =
                                  item.diff?.add_to_cart ??
                                  (beforeAddToCart != null && afterAddToCart != null
                                    ? afterAddToCart - beforeAddToCart
                                    : undefined);

                                return (
                                  <TableRow key={idx} className="hover:bg-muted/20 transition-colors">
                                    <TableCell className="p-2 pl-3">
                                      <div className="font-mono font-semibold text-primary">
                                        {item.product_sku}
                                      </div>
                                      <div
                                        className="text-[11px] text-muted-foreground truncate max-w-[200px]"
                                        title={item.ad_name}
                                      >
                                        {item.ad_name}
                                      </div>
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {formatCurrency(beforeSpent)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {formatCurrency(afterSpent)}
                                      </div>
                                      {diffSpent !== 0 && (
                                        <div className="text-[10px] font-mono font-medium text-indigo-600 dark:text-indigo-400">
                                          {diffSpent > 0 ? `+${formatCurrency(diffSpent)}` : formatCurrency(diffSpent)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {formatCurrency(beforeRev)}
                                      </div>
                                      <div className="font-medium text-emerald-600 dark:text-emerald-400">
                                        {formatCurrency(afterRev)}
                                      </div>
                                      {diffRev !== 0 && (
                                        <div className="text-[10px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
                                          {diffRev > 0 ? `+${formatCurrency(diffRev)}` : formatCurrency(diffRev)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {formatNumber(beforeClicks)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {formatNumber(afterClicks)}
                                      </div>
                                      {diffClicks !== 0 && (
                                        <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                          {diffClicks > 0 ? `+${formatNumber(diffClicks)}` : formatNumber(diffClicks)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right pr-3 tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {formatNumber(beforeOrders)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {formatNumber(afterOrders)}
                                      </div>
                                      {diffOrders !== 0 && (
                                        <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                                          {diffOrders > 0 ? `+${formatNumber(diffOrders)}` : formatNumber(diffOrders)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {beforeImpressions == null ? "—" : formatNumber(beforeImpressions)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {afterImpressions == null ? "—" : formatNumber(afterImpressions)}
                                      </div>
                                      {diffImpressions != null && (
                                        <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                          {diffImpressions > 0 ? `+${formatNumber(diffImpressions)}` : formatNumber(diffImpressions)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {beforeItemsSold == null ? "—" : formatNumber(beforeItemsSold)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {afterItemsSold == null ? "—" : formatNumber(afterItemsSold)}
                                      </div>
                                      {diffItemsSold != null && (
                                        <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                                          {diffItemsSold > 0 ? `+${formatNumber(diffItemsSold)}` : formatNumber(diffItemsSold)}
                                        </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="p-2 text-right pr-3 tabular-nums">
                                      <div className="text-[11px] text-muted-foreground line-through">
                                        {beforeAddToCart == null ? "—" : formatNumber(beforeAddToCart)}
                                      </div>
                                      <div className="font-medium text-foreground">
                                        {afterAddToCart == null ? "—" : formatNumber(afterAddToCart)}
                                      </div>
                                      {diffAddToCart != null && (
                                        <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">
                                          {diffAddToCart > 0 ? `+${formatNumber(diffAddToCart)}` : formatNumber(diffAddToCart)}
                                        </div>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Detalhamento de Mapeamento: SKUs Mapeados vs N\u00e3o Mapeados */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Anúncios Mapeados com SKUs ({preview.matches.length})
                      </span>
                      <span className="text-[11px]">ProductProfile prioritário; fallback: catálogo Ads/SKUs</span>
                    </div>

                    {preview.matches.length > 0 ? (
                      <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-card">
                        <div className="overflow-x-auto max-h-48">
                          <Table className="w-full text-xs text-left border-collapse">
                            <TableHeader className="bg-muted/40 sticky top-0 border-b border-border/80 text-[11px] text-muted-foreground">
                              <TableRow>
                                <TableHead className="p-2 pl-3">ID Shopee</TableHead>
                                <TableHead className="p-2">SKU Pareto</TableHead>
                                <TableHead className="p-2">Anúncio</TableHead>
                                <TableHead className="p-2 text-right">Despesas</TableHead>
                                <TableHead className="p-2 text-right">GMV</TableHead>
                                <TableHead className="p-2 text-right pr-3">ACOS</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-border/60">
                              {preview.matches.slice(0, 15).map((m, idx) => {
                                const isDivergent = Boolean(
                                  m.has_divergent_collision ||
                                    summary?.divergent_collision_skus?.includes(m.product_sku) ||
                                    reconciliation?.cross_source_skus?.includes(m.product_sku) ||
                                    reconciliation?.same_source_skus?.includes(m.product_sku),
                                );
                                const isManual = Boolean(
                                  m.has_manual_collision ||
                                    summary?.manual_collision_skus?.includes(m.product_sku) ||
                                    reconciliation?.manual_or_unproven_skus?.includes(m.product_sku),
                                );
                                const isUpdate = Boolean(
                                  m.action === "update" ||
                                    safety.updatedSkus?.includes(m.product_sku),
                                );

                                return (
                                  <TableRow
                                    key={idx}
                                    className={cn(
                                      "hover:bg-muted/20 transition-colors",
                                      (isDivergent || isManual) && "bg-rose-500/5 dark:bg-rose-500/10",
                                      isUpdate && !isDivergent && !isManual && "bg-indigo-500/5 dark:bg-indigo-950/20",
                                    )}
                                  >
                                    <TableCell className="p-2 pl-3 font-mono text-[11px] text-muted-foreground">
                                      {m.shopee_product_id}
                                    </TableCell>
                                    <TableCell className="p-2 font-mono font-semibold text-primary">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span>{m.product_sku}</span>
                                        {m.action === "ignore_paused_without_activity" && (
                                          <Badge variant="outline" className="text-[9px] px-1.5 py-0 leading-tight font-sans">
                                            Sem atividade — preservado
                                          </Badge>
                                        )}
                                        {isDivergent && (
                                          <Badge
                                            variant="destructive"
                                            className="text-[9px] px-1.5 py-0 leading-tight bg-rose-600 hover:bg-rose-700 font-sans"
                                          >
                                            Conflito Divergente
                                          </Badge>
                                        )}
                                        {isManual && (
                                          <Badge
                                            variant="destructive"
                                            className="text-[9px] px-1.5 py-0 leading-tight bg-amber-600 hover:bg-amber-700 font-sans"
                                          >
                                            Colisão Manual
                                          </Badge>
                                        )}
                                        {isUpdate && !isDivergent && !isManual && (
                                          <Badge
                                            variant="outline"
                                            className="text-[9px] px-1.5 py-0 leading-tight bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 font-sans"
                                          >
                                            Atualização
                                          </Badge>
                                        )}
                                      </div>
                                    </TableCell>
                                    <TableCell className="p-2 truncate max-w-[200px]" title={m.ad_name}>
                                      {m.ad_name}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums">
                                      {formatCurrency(m.spent)}
                                    </TableCell>
                                    <TableCell className="p-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                                      {formatCurrency(m.gmv)}
                                    </TableCell>
                                    <TableCell className="p-2 text-right pr-3 tabular-nums font-mono">
                                      {m.shopee_acos != null ? `${m.shopee_acos.toFixed(1)}%` : "-"}
                                    </TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </div>
                      </div>
                    ) : (
                      <div className="card-surface-elevated p-3 text-center text-xs text-muted-foreground bg-muted/20 rounded-xl border border-border">
                        Nenhum SKU do catálogo foi correspondido diretamente neste lote.
                      </div>
                    )}
                  </div>

                  {/* An\u00fancios N\u00e3o Mapeados */}
                  {preview.unmapped_products.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-500/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>
                            {preview.unmapped_products.length} anúncio(s) sem vínculo de SKU no catálogo
                          </span>
                        </div>
                        <Button
                          size="xs"
                          variant="outline"
                          className="gap-1 text-[11px] h-6"
                          onClick={copyUnmappedIds}
                        >
                          <Copy className="w-3 h-3" />
                          Copiar IDs
                        </Button>
                      </div>
                      <p className="text-[11px] text-amber-700/90 dark:text-amber-300/90">
                        Linhas sem vínculo de SKU podem aparecer na prévia, mas não serão gravadas. Vincule os IDs a um SKU na aba Catálogo para importá-las.
                      </p>
                      <div className="max-h-32 overflow-y-auto rounded-lg border border-amber-200 dark:border-amber-900/60 bg-white/60 dark:bg-zinc-900/60 p-2 divide-y divide-amber-100 dark:divide-amber-900/40">
                        {preview.unmapped_products.map((item, idx) => (
                          <div key={idx} className="py-1 flex items-center justify-between text-xs">
                            <span className="font-medium text-foreground truncate max-w-[280px]">
                              {item.name}
                            </span>
                            <span className="font-mono text-muted-foreground text-[11px]">
                              {item.shopee_product_id}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Pol\u00edtica de Substitui\u00e7\u00e3o e Concilia\u00e7\u00e3o */}
                  <div className="card-surface-elevated p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-muted/20 text-[11px] text-muted-foreground space-y-1">
                    <p className="font-semibold text-foreground flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-500" />
                      Política de Gravação: {RESOLUTION_LABELS[resolution]}
                    </p>
                    <p>
                      {safety.noChanges ? (
                        <>Nenhum registro será alterado. Os resultados já gravados e os grupos 127V/220V permanecem preservados.</>
                      ) : resolution === "merge" ? (
                        <>
                          As duas origens serão somadas como parcelas independentes no período{" "}
                          <span className="font-mono text-foreground font-medium">
                            {formatPeriodDisplay(summary.period_start, summary.period_end)}
                          </span>{" "}
                          sem apagar outras origens e preservando grupos de voltagem 127V/220V.
                        </>
                      ) : resolution === "replace" ? (
                        <>
                          Os registros importados anteriores dos SKUs deste lote no dia{" "}
                          <span className="font-mono text-foreground font-medium">
                            {formatPeriodDisplay(summary.period_start, summary.period_end)}
                          </span>{" "}
                          serão substituídos por esta planilha (lançamentos manuais continuam protegidos).
                        </>
                      ) : beforeAfterUpdates.length > 0 ? (
                        <>
                          A confirmação atualizará somente esta origem para{" "}
                          <strong className="text-foreground font-semibold">
                            {beforeAfterUpdates.length} SKU(s)
                          </strong>{" "}
                          no período{" "}
                          <span className="font-mono text-foreground font-medium">
                            {formatPeriodDisplay(summary.period_start, summary.period_end)}
                          </span>{" "}
                          preservando quaisquer outras origens já unificadas e os grupos 127V/220V.
                        </>
                      ) : (
                        <>
                          A confirmação gravará os gastos desta origem no período{" "}
                          <span className="font-mono text-foreground font-medium">
                            {formatPeriodDisplay(summary.period_start, summary.period_end)}
                          </span>{" "}
                          sem duplicar reenvios e preservando grupos 127V/220V.
                        </>
                      )}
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
                {safety.noChanges ? "Fechar" : "Cancelar"}
              </Button>
              <Button
                size="sm"
                variant={safety.isSafe ? "default" : "secondary"}
                disabled={!preview || isUploading || isPreviewLoading || !safety.isSafe || !hasPreviewToken}
                aria-disabled={!preview || isUploading || isPreviewLoading || !safety.isSafe || !hasPreviewToken}
                title={!hasPreviewToken ? "Gere novamente a prévia para obter o token de integridade." : undefined}
                onClick={handleConfirmUpload}
                className="text-xs gap-1.5 motion-safe:active:scale-[0.98]"
              >
                {isUploading ? (
                  <>
                    <Spinner size="xs" variant="inverted" />
                    Gravando dados...
                  </>
                ) : safety.noChanges ? (
                  "Sem novos dados"
                ) : beforeAfterUpdates.length > 0 ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {resolution === "merge"
                      ? "Confirmar Unificação"
                      : resolution === "replace"
                        ? "Confirmar Substituição"
                        : "Confirmar Atualização"}{" "}
                    ({beforeAfterUpdates.length} SKU{beforeAfterUpdates.length > 1 ? "s" : ""})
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
