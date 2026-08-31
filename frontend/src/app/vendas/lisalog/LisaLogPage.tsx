"use client";

import { useMemo, useState } from "react";
import { 
  Boxes, 
  FileUp, 
  Loader2, 
  Calendar, 
  DollarSign, 
  FileText, 
  CheckCircle2, 
  TrendingUp, 
  Download, 
  Calculator, 
  Send,
  UploadCloud,
  FileSpreadsheet
} from "lucide-react";
import { toast } from "sonner";

import api from "@/services/api";
import type {
  LisaClass,
  LisaLogApplyResponse,
  LisaLogUploadResponse,
  LisaLogUnitRatesResponse,
} from "@/types/lisalog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SmartSingleDatePicker, SmartMonthPicker } from "@/components/ui/smart-calendar";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useMyCapability } from "@/hooks/use-organization";

const CLASS_LABEL: Record<LisaClass, string> = {
  fixed: "Lisa Fixo",
  variable: "Lisa Variável",
  ignore: "Ignorar",
};

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

function defaultCompetenceFromDue(due: string): string {
  const dt = new Date(`${due}T00:00:00`);
  const year = dt.getMonth() === 0 ? dt.getFullYear() - 1 : dt.getFullYear();
  const month = dt.getMonth() === 0 ? 12 : dt.getMonth();
  const mm = String(month).padStart(2, "0");
  return `${year}-${mm}`;
}

function competenceMonthToDate(value: string): string {
  return `${value}-01`;
}

export default function LisaLogPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [competenceDate, setCompetenceDate] = useState(() => defaultCompetenceFromDue(new Date().toISOString().slice(0, 10)));
  const [uploadData, setUploadData] = useState<LisaLogUploadResponse | null>(null);
  const [lineClassMap, setLineClassMap] = useState<Record<number, LisaClass>>({});
  
  const [activeTab, setActiveTab] = useState("extrato");
  const [unitRates, setUnitRates] = useState<LisaLogUnitRatesResponse | null>(null);
  const [isLoadingRates, setIsLoadingRates] = useState(false);
  const [isSavingRates, setIsSavingRates] = useState(false);
  const { allowed: canManageLisaLog } = useMyCapability("finance.lisalog_manage");
  const { allowed: canExportLisaLog } = useMyCapability("finance.lisalog_export");

  const loadUnitRates = async (uploadId: number) => {
    try {
      setIsLoadingRates(true);
      const { data } = await api.get<LisaLogUnitRatesResponse>(`/finance/lisalog/uploads/${uploadId}/unit-rates`);
      setUnitRates(data);
    } catch (err) {
      toast.error("Erro ao carregar custos unitários do extrato.");
    } finally {
      setIsLoadingRates(false);
    }
  };

  const handleSaveGlobalRates = async () => {
    if (!unitRates) return;
    try {
      setIsSavingRates(true);
      const fixed_order = unitRates.impressao + unitRates.etiqueta + unitRates.expedicao;
      const fixed_item = unitRates.picking_master; // using master as base for item

      const payload = [
        { key: "logistics_fixed_per_order", value: fixed_order.toString() },
        { key: "logistics_fixed_per_item", value: fixed_item.toString() },
      ];

      await api.post("/config/batch", payload);
      toast.success("Custos logísticos aplicados com sucesso nas configurações globais!");
    } catch (err) {
      toast.error("Erro ao salvar configurações.");
    } finally {
      setIsSavingRates(false);
    }
  };

  const totals = useMemo(() => {
    if (!uploadData) {
      return { fixed: 0, variable: 0, ignored: 0 };
    }
    let fixed = 0;
    let variable = 0;
    let ignored = 0;
    for (const line of uploadData.lines) {
      const cls = lineClassMap[line.id] ?? line.final_class ?? line.suggested_class;
      if (cls === "fixed") fixed += Number(line.line_total || 0);
      else if (cls === "variable") variable += Number(line.line_total || 0);
      else ignored += Number(line.line_total || 0);
    }
    return { fixed, variable, ignored };
  }, [uploadData, lineClassMap]);

  const handleUpload = async (file: File | null) => {
    if (!canManageLisaLog) return;
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Envie um arquivo PDF.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setIsUploading(true);
      const { data } = await api.post<LisaLogUploadResponse>("/finance/lisalog/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUploadData(data);
      const nextMap: Record<number, LisaClass> = {};
      for (const line of data.lines) {
        nextMap[line.id] = line.final_class ?? line.suggested_class;
      }
      setLineClassMap(nextMap);
      toast.success(`Extrato processado: ${data.lines.length} linhas.`);
      await loadUnitRates(data.upload_id);
    } catch (err: any) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail ?? err?.response?.data?.message;
      if (status === 422 && !detail) {
        toast.error("Não foi possível ler o PDF. Verifique o backend.");
      } else {
        toast.error(detail ?? "Falha ao processar extrato.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleApply = async () => {
    if (!canManageLisaLog || !uploadData) return;
    try {
      setIsApplying(true);
      const payload = {
        due_date: dueDate,
        competence_date: competenceMonthToDate(competenceDate),
        line_classifications: uploadData.lines.map((line) => ({
          line_id: line.id,
          final_class: lineClassMap[line.id] ?? line.final_class ?? line.suggested_class,
        })),
      };
      const { data } = await api.post<LisaLogApplyResponse>(
        `/finance/lisalog/uploads/${uploadData.upload_id}/apply`,
        payload
      );
      toast.success(data.message);
    } catch (err: any) {
      const detail = err?.response?.data?.detail ?? "Falha ao lançar no DRE.";
      toast.error(detail);
    } finally {
      setIsApplying(false);
    }
  };

  const handleExportExcel = async () => {
    if (!canExportLisaLog || !uploadData) return;
    try {
      setIsExporting(true);
      const payload = {
        line_classifications: uploadData.lines.map((line) => ({
          line_id: line.id,
          final_class: lineClassMap[line.id] ?? line.final_class ?? line.suggested_class,
        })),
      };
      const response = await api.post(
        `/finance/lisalog/uploads/${uploadData.upload_id}/export-xlsx`,
        payload,
        { responseType: "blob" }
      );

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const disposition = response.headers["content-disposition"] as string | undefined;
      const match = disposition?.match(/filename=\"?([^\";]+)\"?/i);
      link.href = url;
      link.download = match?.[1] ?? `lisalog_${uploadData.upload_id}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Excel exportado com sucesso.");
    } catch (err: any) {
      const detail = err?.response?.data?.detail ?? "Falha ao exportar Excel.";
      toast.error(detail);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Sub-Tabs: Extrato DRE vs Engenharia de Custos */}
      <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-xl border border-border w-fit shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab("extrato")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer",
            activeTab === "extrato"
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Extrato DRE & Classificação</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("custos")}
          className={cn(
            "flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer",
            activeTab === "custos"
              ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>Engenharia de Custos Logísticos</span>
        </button>
      </div>

      {/* ── 1. Tab: Extrato DRE ── */}
      {activeTab === "extrato" && (
        <div className="space-y-6 animate-in fade-in duration-300">
          
          {/* Card de Configuração do Lançamento e Upload */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              
              {/* Botão de Upload PDF */}
              <label className={cn(
                "inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-muted/40 text-foreground text-xs font-semibold shadow-2xs transition-colors shrink-0",
                canManageLisaLog ? "hover:bg-muted/70 cursor-pointer" : "opacity-50 cursor-not-allowed"
              )}>
                {isUploading ? <Loader2 className="h-4 w-4 animate-spin text-primary" /> : <UploadCloud className="h-4 w-4 text-muted-foreground" />}
                <span>{!canManageLisaLog ? "Importação sem permissão" : isUploading ? "Processando PDF..." : "Importar Extrato PDF (LisaLog)"}</span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  className="hidden"
                  disabled={!canManageLisaLog || isUploading}
                  onChange={(e) => handleUpload(e.target.files?.[0] ?? null)}
                />
              </label>

              {/* Controles de Datas e Ações */}
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Vencimento:</span>
                  <div className="bg-background border border-border rounded-lg p-0.5 shadow-2xs">
                    <SmartSingleDatePicker 
                      value={dueDate ? new Date(dueDate + "T00:00:00") : undefined}
                      onChange={(d) => {
                        if (!d) return;
                        const next = format(d, "yyyy-MM-dd");
                        setDueDate(next);
                        setCompetenceDate(defaultCompetenceFromDue(next));
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-medium">Competência:</span>
                  <div className="bg-background border border-border rounded-lg p-0.5 shadow-2xs">
                    <SmartMonthPicker
                      value={competenceDate ? new Date(competenceDate + "-01T00:00:00") : undefined}
                      onChange={(d) => setCompetenceDate(format(d, "yyyy-MM"))}
                    />
                  </div>
                </div>

                {/* Botões de Ação */}
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    disabled={!uploadData || isApplying || !canManageLisaLog}
                    onClick={handleApply}
                    className="h-8 px-3.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                  >
                    {isApplying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Lançar no DRE</span>
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!uploadData || isExporting || !canExportLisaLog}
                    onClick={handleExportExcel}
                    className="h-8 px-3 text-xs font-semibold rounded-lg shadow-2xs gap-1.5 cursor-pointer"
                  >
                    {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                    <span>Exportar Excel</span>
                  </Button>
                </div>
              </div>

            </div>

            {/* 4 KPI Summary Cards */}
            {uploadData && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-border">
                <div className="bg-muted/20 border border-border rounded-xl p-4 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Extrato</p>
                  <p className="text-xl font-bold font-display text-foreground tabular-nums">
                    {currency.format(Number(uploadData.total_services || 0))}
                  </p>
                </div>

                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-4 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Lisa Fixo</p>
                  <p className="text-xl font-bold font-display text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {currency.format(totals.fixed)}
                  </p>
                </div>

                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">Lisa Variável</p>
                  <p className="text-xl font-bold font-display text-blue-600 dark:text-blue-400 tabular-nums">
                    {currency.format(totals.variable)}
                  </p>
                </div>

                <div className="bg-muted/40 border border-border rounded-xl p-4 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Ignorado</p>
                  <p className="text-xl font-bold font-display text-muted-foreground tabular-nums">
                    {currency.format(totals.ignored)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Tabela de Linhas do Extrato */}
          {uploadData ? (
            <div className="bg-card border border-border rounded-xl overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 border-b border-border bg-muted/20 flex justify-between items-center text-xs">
                <span className="font-bold text-foreground font-display flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary" />
                  <span>{uploadData.original_filename}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-muted text-muted-foreground border border-border">
                  {uploadData.lines.length} itens no extrato
                </span>
              </div>

              <div className="overflow-x-auto max-h-[500px]">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border sticky top-0 bg-card z-10">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Serviço / Operação</th>
                      <th className="px-4 py-3 font-semibold text-right">Valor Unitário</th>
                      <th className="px-4 py-3 font-semibold text-right">Quantidade</th>
                      <th className="px-4 py-3 font-semibold text-right">Valor Total</th>
                      <th className="px-4 py-3 font-semibold">Classificação no DRE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {uploadData.lines.map((line) => {
                      const value = lineClassMap[line.id] ?? line.final_class ?? line.suggested_class;
                      return (
                        <tr key={line.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 font-semibold text-foreground">{line.service_name}</td>
                          <td className="px-4 py-3 text-right font-mono text-muted-foreground">{currency.format(Number(line.unit_price || 0))}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-foreground">{Number(line.quantity || 0).toLocaleString("pt-BR")}</td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-foreground">{currency.format(Number(line.line_total || 0))}</td>
                          <td className="px-4 py-3">
                            <select
                              value={value}
                              onChange={(e) =>
                                setLineClassMap((prev) => ({
                                  ...prev,
                                  [line.id]: e.target.value as LisaClass,
                                }))
                              }
                              className={cn(
                                "h-7 rounded-lg text-xs font-semibold px-2.5 bg-background border transition-all cursor-pointer",
                                value === "fixed" && "border-emerald-500/40 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
                                value === "variable" && "border-blue-500/40 text-blue-700 dark:text-blue-300 bg-blue-500/10",
                                value === "ignore" && "border-border text-muted-foreground"
                              )}
                            >
                              <option value="fixed">{CLASS_LABEL.fixed}</option>
                              <option value="variable">{CLASS_LABEL.variable}</option>
                              <option value="ignore">{CLASS_LABEL.ignore}</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-xl p-12 text-center text-muted-foreground shadow-2xs space-y-2">
              <Boxes className="w-8 h-8 mx-auto text-muted-foreground/50" />
              <h4 className="font-bold text-sm text-foreground">Nenhum Extrato PDF Carregado</h4>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                Clique no botão acima para importar o arquivo PDF da LisaLog e realizar a conciliação contábil no DRE.
              </p>
            </div>
          )}

        </div>
      )}

      {/* ── 2. Tab: Engenharia de Custos ── */}
      {activeTab === "custos" && (
        <div className="bg-card border border-border rounded-xl p-6 space-y-6 shadow-2xs animate-in fade-in duration-300">
          <div>
            <h2 className="text-sm font-bold text-foreground font-display flex items-center gap-2">
              <Calculator className="w-4 h-4 text-primary" />
              <span>Custos Logísticos Unitários Extraídos</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Valores unitários identificados no extrato para composição de margem de contribuição.
            </p>
          </div>

          {!uploadData ? (
            <div className="p-12 text-center text-muted-foreground bg-muted/20 rounded-xl border border-dashed border-border space-y-2">
              <Boxes className="w-8 h-8 mx-auto text-muted-foreground/50" />
              <p className="text-xs font-semibold text-foreground">Faça o upload do extrato PDF primeiro</p>
              <p className="text-[11px] text-muted-foreground">O cálculo dos custos unitários depende das linhas do extrato LisaLog.</p>
            </div>
          ) : isLoadingRates ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : unitRates ? (
            <div className="space-y-6">
              
              {/* 5 Cards de Custos Unitários */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="p-4 rounded-xl border border-border bg-muted/20 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Impressão</p>
                  <p className="text-lg font-bold font-display text-foreground tabular-nums">{currency.format(unitRates.impressao)}</p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-muted/20 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Picking Master</p>
                  <p className="text-lg font-bold font-display text-foreground tabular-nums">{currency.format(unitRates.picking_master)}</p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-muted/20 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Picking Fracionado</p>
                  <p className="text-lg font-bold font-display text-foreground tabular-nums">{currency.format(unitRates.picking_fracionado)}</p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-muted/20 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Etiqueta</p>
                  <p className="text-lg font-bold font-display text-foreground tabular-nums">{currency.format(unitRates.etiqueta)}</p>
                </div>

                <div className="p-4 rounded-xl border border-border bg-muted/20 shadow-2xs space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Expedição</p>
                  <p className="text-lg font-bold font-display text-foreground tabular-nums">{currency.format(unitRates.expedicao)}</p>
                </div>
              </div>

              {/* Simulador de Pedido */}
              <div className="p-5 rounded-xl border border-blue-500/20 bg-blue-500/5 space-y-4 shadow-2xs">
                <h3 className="text-xs font-bold text-blue-900 dark:text-blue-300 font-display flex items-center gap-1.5">
                  <Boxes className="w-4 h-4" />
                  <span>Simulador de Pedido Padrão (1 Item)</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-foreground">
                  <div className="p-3 bg-background border border-border rounded-lg">
                    <span className="font-semibold text-muted-foreground block text-[11px] mb-1">Custo Fixo por Pedido:</span>
                    <span className="font-mono">
                      Impressão ({currency.format(unitRates.impressao)}) + Etiqueta ({currency.format(unitRates.etiqueta)}) + Expedição ({currency.format(unitRates.expedicao)})
                    </span>
                    <div className="text-sm font-bold font-display text-foreground mt-1.5">
                      = {currency.format(unitRates.impressao + unitRates.etiqueta + unitRates.expedicao)}
                    </div>
                  </div>

                  <div className="p-3 bg-background border border-border rounded-lg">
                    <span className="font-semibold text-muted-foreground block text-[11px] mb-1">Custo por Item Adicional:</span>
                    <span className="font-mono">
                      Picking ({currency.format(unitRates.picking_master)})
                    </span>
                    <div className="text-sm font-bold font-display text-foreground mt-1.5">
                      = {currency.format(unitRates.picking_master)}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-blue-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[11px] text-muted-foreground">
                    Esses parâmetros alimentam o cálculo automático de margem de contribuição de vendas.
                  </p>
                  <Button
                    onClick={handleSaveGlobalRates}
                    disabled={isSavingRates}
                    className="h-8 px-3.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-2xs gap-1.5 cursor-pointer shrink-0"
                  >
                    {isSavingRates ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    <span>Aplicar nas Configurações Globais</span>
                  </Button>
                </div>
              </div>

            </div>
          ) : null}

        </div>
      )}

    </div>
  );
}
