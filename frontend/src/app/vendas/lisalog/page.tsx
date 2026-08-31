"use client";

import React, { useState, useRef, useCallback, useMemo } from "react";
import Link from "next/link";
import { 
  UploadCloud, 
  FileSpreadsheet, 
  Loader2, 
  Download, 
  Package, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  X, 
  Boxes, 
  Truck, 
  ShieldCheck, 
  Sparkles, 
  Layers, 
  FileText, 
  Tag
} from "lucide-react";
import { useExportEtiquetas } from "@/hooks/use-etiquetas";
import { useUserContext } from "@/context/UserContext";
import { toast } from "sonner";
import * as ExcelJS from "exceljs";
import LisaLogPage from "./LisaLogPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export default function EtiquetasPage() {
  const { activeCompany } = useUserContext();
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  
  const [lastResult, setLastResult] = useState<{ 
    totalUploaded: number; 
    totalRecords: number; 
    missingIds: string[]; 
    duplicateIds: string[]; 
    recycledIds: string[]; 
    records: any[] 
  } | null>(null);

  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");
  const [mainTab, setMainTab] = useState<"validacao" | "logistica">("validacao");
  const [isDownloading, setIsDownloading] = useState(false);
  const [searchTableQuery, setSearchTableQuery] = useState("");

  const { mutate: exportEtiquetas, isPending: isExporting } = useExportEtiquetas();

  const handleFile = useCallback((file: File) => {
    exportEtiquetas({ file }, {
      onSuccess: (data) => {
        setLastResult({ 
          totalUploaded: data?.totalUploaded || 0,
          totalRecords: data?.totalRecords || 0,
          missingIds: data?.missingIds || [],
          duplicateIds: data?.duplicateIds || [],
          recycledIds: data?.recycledIds || [],
          records: data?.records || []
        });
        setPillTab("upload");
        toast.success("Planilha validada com sucesso!");
      },
      onError: (error: any) => {
        setLastResult(null);
        toast.error("Erro ao validar planilha", { 
          description: error.message || error?.response?.data?.detail || "Ocorreu um erro desconhecido." 
        });
      }
    });
  }, [exportEtiquetas]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleDownload = async () => {
    if (!lastResult?.records?.length) return;
    setIsDownloading(true);
    try {
      const today = new Date();
      const formattedDate = `${today.getDate().toString().padStart(2, '0')}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getFullYear().toString().slice(-2)}`;
      
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Etiquetas');
      
      sheet.columns = [
        { key: 'Número', width: 8, style: { alignment: { horizontal: 'center' } } },
        { key: 'Origem', width: 20, style: { alignment: { horizontal: 'center' } } },
        { key: 'Empresa', width: 20, style: { alignment: { horizontal: 'center' } } },
        { key: 'Nome Cliente', width: 44.5 },
        { key: 'Impresso', width: 12, style: { alignment: { horizontal: 'center' } } },
      ];
      
      // Legenda (Linha 1)
      const legendDate = `${today.getDate().toString().padStart(2, '0')}/${(today.getMonth() + 1).toString().padStart(2, '0')}/${today.getFullYear()}`;
      sheet.addRow(['Legenda: Número em Vermelho = Pedidos Repetidos', '', '', legendDate]);
      sheet.mergeCells('A1:C1');
      sheet.getCell('A1').font = { color: { argb: 'FFFF0000' }, bold: true };
      sheet.getCell('A1').alignment = { horizontal: 'left' };
      sheet.getCell('D1').font = { bold: true };
      sheet.getCell('D1').alignment = { horizontal: 'center' };
      
      // Cabeçalho (Linha 2)
      const headerRow = sheet.addRow(['Número', 'Origem', 'Empresa', 'Nome Cliente', 'Impresso']);
      headerRow.font = { bold: true };
      headerRow.eachCell((cell) => {
          cell.alignment = { horizontal: 'center' };
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
      });
      
      lastResult.records.forEach(r => {
        const origemUpper = (r['Origem'] || '').toUpperCase();
        const empresa = activeCompany?.name || '—';

        const row = sheet.addRow({
           'Número': r['Número'],
           'Origem': (r['Origem'] || '').trim(),
           'Empresa': empresa,
           'Nome Cliente': r['Nome Cliente'],
           'Impresso': r['has_etiquetas_log'] === 1 ? 'SIM' : 'NÃO',
        });
        row.eachCell((cell) => {
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        });
        
        // Cor do Número (Repetidos)
        if (lastResult.duplicateIds.includes(r['SEUPEDIDO']) || lastResult.recycledIds?.includes(r['SEUPEDIDO'])) {
           row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } }; // Fundo Vermelho
           row.getCell(1).font = { color: { argb: 'FFFFFFFF' }, bold: true }; // Texto Branco
        }

        // Cor da Origem
        const origemCell = row.getCell(2);
        if (origemUpper.includes('MERCADO LIVRE') || origemUpper.includes('MELI')) {
            origemCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF159' } };
            origemCell.font = { color: { argb: 'FF000000' }, bold: true };
        } else if (origemUpper.includes('SHOPEE')) {
            origemCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEE4D2D' } };
            origemCell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
        }

        // Cor da Empresa
        const empresaCell = row.getCell(3);
        const empresaUpper = (empresa || '').toUpperCase();
        if (empresaUpper.includes('NOVOON')) {
            empresaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCDBA96' } }; // Bege/Dourado
            empresaCell.font = { color: { argb: 'FF000000' }, bold: true };
        } else if (empresaUpper.includes('ANIMO')) {
            empresaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB4C6E7' } }; // Azul Claro
            empresaCell.font = { color: { argb: 'FF000000' }, bold: true };
        }

        // Cor da Coluna Impresso
        const impressoCell = row.getCell(5);
        if (r['has_etiquetas_log'] === 1) {
            impressoCell.font = { color: { argb: 'FF00B050' }, bold: true }; // Verde
        } else {
            impressoCell.font = { color: { argb: 'FFFF0000' }, bold: true }; // Vermelho
        }
      });
      
      const buffer = await workbook.xlsx.writeBuffer();
      const link = document.createElement('a');
      link.href = window.URL.createObjectURL(new Blob([buffer]));
      
      const originSet = new Set(lastResult.records.map(r => (r.Origem || 'Desconhecida').trim().split(' ')[0]));
      let originName = originSet.size === 1 ? Array.from(originSet)[0] : 'Múltiplas';
      if (originName.toUpperCase() === 'MERCADO') originName = 'Mercado Livre';
      link.download = `Etiqueta ${formattedDate} ${originName}.xlsx`;
      
      link.click();
      toast.success("Excel gerado e baixado!");
    } catch (e) {
      toast.error("Erro ao gerar Excel");
    } finally {
      setIsDownloading(false);
    }
  };

  const filteredRecords = useMemo(() => {
    if (!lastResult?.records) return [];
    if (!searchTableQuery.trim()) return lastResult.records;
    const q = searchTableQuery.toLowerCase();
    return lastResult.records.filter(r => 
      (r['Nome Cliente'] || "").toLowerCase().includes(q) || 
      (r['Número'] || "").toString().toLowerCase().includes(q) ||
      (r['Origem'] || "").toLowerCase().includes(q) ||
      (r['SEUPEDIDO'] || "").toString().toLowerCase().includes(q)
    );
  }, [lastResult, searchTableQuery]);

  return (
    <div className="min-h-dvh bg-white text-foreground p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
      
      {/* ── 1. Top Header Executivo ── */}
      <div className="bg-card border border-border rounded-xl p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-lg font-bold tracking-tight text-foreground font-display sm:text-xl">
                LisaLog & Auditoria de Etiquetas
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 flex items-center gap-1.5 shadow-2xs">
                <Truck className="w-3 h-3 text-blue-600" />
                LOGÍSTICA & EXPEDIÇÃO
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Validação cruzada de planilhas de envio, auditoria de pedidos repetidos, extrato LisaLog e consolidação de custos logísticos.
            </p>
          </div>

          {/* Segmented Control de Abas */}
          <div className="flex w-full items-center gap-1.5 bg-muted/50 p-1 rounded-xl border border-border shadow-2xs lg:w-auto">
            <button
              type="button"
              onClick={() => setMainTab("validacao")}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer lg:min-h-8 lg:flex-none lg:px-3.5",
                mainTab === "validacao"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Validação & Auditoria</span>
            </button>

            <button
              type="button"
              onClick={() => setMainTab("logistica")}
              className={cn(
                "flex min-h-11 flex-1 items-center justify-center gap-2 px-2 text-xs font-semibold rounded-lg transition-all cursor-pointer lg:min-h-8 lg:flex-none lg:px-3.5",
                mainTab === "logistica"
                  ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Extrato LisaLog & Custos</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── 2. Conteúdo da Aba Ativa ── */}
      <div className="animate-in fade-in duration-300">
        {mainTab === "validacao" ? (
          <div className="space-y-6">
            
            {/* Upload Dropzone & Painel de Métricas */}
            <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden flex flex-col md:flex-row">
              
              {/* Drop Area */}
              <div 
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => !isExporting && inputRef.current?.click()}
                className={cn(
                  "md:w-1/3 p-5 sm:p-8 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-border border-dashed transition-all cursor-pointer",
                  isDragOver ? "bg-muted/70" : "bg-muted/20 hover:bg-muted/40",
                  isExporting && "opacity-50 cursor-not-allowed"
                )}
              >
                <input 
                  ref={inputRef} 
                  type="file" 
                  accept=".xlsx,.xls,.csv" 
                  className="hidden" 
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFile(e.target.files[0]);
                    e.target.value = '';
                  }} 
                />
                
                <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white border border-border flex items-center justify-center mb-3 shadow-2xs">
                  {isExporting ? (
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  ) : (
                    <UploadCloud className="w-6 h-6" />
                  )}
                </div>

                <p className="font-bold text-xs text-foreground text-center">
                  {isExporting ? "Processando Validação..." : (isDragOver ? "Solte o arquivo da planilha" : "Importar Planilha de Envio")}
                </p>
                <p className="text-muted-foreground text-[11px] text-center mt-1">
                  Arraste o arquivo Excel (.xlsx) ou CSV gerado no canal
                </p>
              </div>

              {/* Resultado do Upload */}
              <div className="md:w-2/3 flex flex-col justify-between bg-card">
                <div className="px-4 py-3 border-b border-border flex justify-between items-center bg-muted/20 sm:px-6 sm:py-4">
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      lastResult ? "bg-emerald-500 animate-pulse" : "bg-zinc-300 dark:bg-zinc-700"
                    )} />
                    <h3 className="font-bold text-xs text-foreground font-display">
                      {lastResult ? "Planilha de Envio Validada com Sucesso" : "Aguardando Envio de Planilha..."}
                    </h3>
                  </div>
                  {lastResult && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-100 dark:bg-zinc-800 text-foreground border border-border">
                      {lastResult.totalRecords} registros
                    </span>
                  )}
                </div>

                <div className="p-4 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 sm:p-6 items-center">
                  {/* Total de Pedidos */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Total Pedidos</p>
                    <p className="text-xl font-bold font-display text-foreground tabular-nums sm:text-2xl">
                      {lastResult?.totalRecords ?? "—"}
                    </p>
                  </div>

                  {/* Pedidos Repetidos */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">Repetidos</p>
                    <p className="text-xl font-bold font-display text-amber-600 dark:text-amber-400 tabular-nums sm:text-2xl">
                      {lastResult ? (lastResult.duplicateIds.length + lastResult.recycledIds.length) : "—"}
                    </p>
                  </div>

                  {/* Com Divergências */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">Divergentes</p>
                    <p className="text-xl font-bold font-display text-orange-600 dark:text-orange-400 tabular-nums sm:text-2xl">
                      {lastResult ? (() => {
                        const validStatuses = ['READY_TO_SHIP', 'invoice_pending', 'approved', 'APPROVED', 'PRINTED', 'SHIPPED', 'INVOICED'];
                        return lastResult.records.filter(r => {
                          const mktp = (r['Mktp Envio'] || '').trim();
                          return mktp === '' || !validStatuses.includes(mktp);
                        }).length;
                      })() : "—"}
                    </p>
                  </div>

                  {/* Não Encontrados */}
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">Não no ERP</p>
                    <p className="text-xl font-bold font-display text-rose-600 dark:text-rose-400 tabular-nums sm:text-2xl">
                      {lastResult?.missingIds.length ?? "—"}
                    </p>
                  </div>
                </div>

                {lastResult && (
                  <div className="px-6 py-3 border-t border-border bg-muted/10 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground text-[11px]">
                      Conferência finalizada com {lastResult.totalRecords} itens processados.
                    </span>
                    <Button
                      size="touch"
                      disabled={isDownloading}
                      onClick={handleDownload}
                      className="h-11 px-3 text-xs font-semibold bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 hover:bg-zinc-800 rounded-lg shadow-2xs gap-1.5 cursor-pointer sm:h-7"
                    >
                      {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      <span>Baixar Planilha Formatada (Excel)</span>
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Visualizador de Dados & Painel Lateral ── */}
            {lastResult && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Left (8 cols): Data Viewer with Sub-Tabs */}
                <div className="lg:col-span-8 bg-card border border-border rounded-xl overflow-hidden shadow-2xs flex flex-col">
                  
                  {/* Toolbar */}
                  <div className="p-3 border-b border-border bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 bg-background p-1 rounded-lg border border-border shadow-2xs">
                      <button 
                        onClick={() => setPillTab("upload")}
                        className={cn(
                          "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                          pillTab === "upload"
                            ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>Auditoria da Planilha ({lastResult.records.length})</span>
                      </button>

                      <button 
                        onClick={() => setPillTab("divergence")}
                        className={cn(
                          "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                          pillTab === "divergence"
                            ? "bg-amber-600 text-white shadow-2xs"
                            : "text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                        )}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Pedidos Repetidos ({lastResult.duplicateIds.length + lastResult.recycledIds.length})</span>
                      </button>

                      <button 
                        onClick={() => setPillTab("gap")}
                        className={cn(
                          "px-3 py-1.5 text-xs font-semibold rounded-md transition-all flex items-center gap-1.5 cursor-pointer",
                          pillTab === "gap"
                            ? "bg-rose-600 text-white shadow-2xs"
                            : "text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        )}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Lacunas ({lastResult.missingIds.length})</span>
                      </button>
                    </div>

                    {pillTab === "upload" && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-muted-foreground" />
                        <Input
                          placeholder="Filtrar por cliente, pedido ou canal..."
                          value={searchTableQuery}
                          onChange={(e) => setSearchTableQuery(e.target.value)}
                          className="h-7 w-56 pl-7 pr-7 text-xs bg-background border-border shadow-2xs"
                        />
                        {searchTableQuery && (
                          <button onClick={() => setSearchTableQuery("")} className="absolute right-2 top-1.5 text-muted-foreground hover:text-foreground">
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Content Tables */}
                  <div className="overflow-x-auto max-h-[520px]">
                    
                    {/* 1. Auditoria Geral */}
                    {pillTab === "upload" && (
                      <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-muted/40 text-muted-foreground font-bold uppercase tracking-wider text-[10px] border-b border-border sticky top-0 bg-card z-10">
                          <tr>
                            <th className="px-4 py-3 font-semibold text-center w-16">Número</th>
                            <th className="px-4 py-3 font-semibold text-center">Origem / Canal</th>
                            <th className="px-4 py-3 font-semibold text-center">Bloco</th>
                            <th className="px-4 py-3 font-semibold text-center">Impresso</th>
                            <th className="px-4 py-3 font-semibold">Nome do Cliente</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {filteredRecords.map((row, idx) => (
                            <tr key={idx} className="hover:bg-muted/30 transition-colors">
                              <td className="px-4 py-3 font-mono font-bold text-center text-foreground">{row.Número}</td>
                              <td className="px-4 py-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider inline-block",
                                  (row.Origem || '').toUpperCase().includes('MERCADO LIVRE') ? 'bg-[#FFF159]/80 text-black border border-[#E6D84F]' :
                                  (row.Origem || '').toUpperCase().includes('SHOPEE') ? 'bg-[#EE4D2D] text-white' :
                                  'bg-muted text-muted-foreground border border-border'
                                )}>
                                  {row.Origem || "—"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center font-mono text-muted-foreground font-medium">{row.Bloco || "—"}</td>
                              <td className="px-4 py-3 text-center">
                                <span className={cn(
                                  "px-2 py-0.5 rounded text-[10px] font-bold font-mono border",
                                  row['has_etiquetas_log'] === 1 
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20" 
                                    : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                )}>
                                  {row['has_etiquetas_log'] === 1 ? 'SIM' : 'NÃO'}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-foreground font-medium max-w-[240px] truncate" title={row['Nome Cliente']}>
                                {row['Nome Cliente'] || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {/* 2. Pedidos Repetidos */}
                    {pillTab === "divergence" && (() => {
                      const { duplicateIds, recycledIds } = lastResult;

                      if (duplicateIds.length === 0 && recycledIds.length === 0) {
                        return (
                          <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
                            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                            <h4 className="font-bold text-sm text-foreground">Nenhum Pedido Repetido</h4>
                            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                              A remessa analisada não contém pedidos repetidos ou duplicados.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold uppercase tracking-wider text-[10px] border-b border-amber-500/20 sticky top-0 bg-card z-10">
                            <tr>
                              <th className="px-4 py-3 font-semibold w-1/4">Tipo de Repetição</th>
                              <th className="px-4 py-3 font-semibold">Identificador / Descrição do Pedido</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {duplicateIds.map((id, idx) => {
                              const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                              const shortId = record ? record['Número'] : id;
                              return (
                                <tr key={`dup-${idx}`} className="hover:bg-amber-500/5 transition-colors">
                                  <td className="px-4 py-3 align-top">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                      Planilha Duplicada
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <span className="font-mono font-bold text-foreground block">Pedido #{shortId}</span>
                                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                                      ID: {id} — aparece mais de uma vez na planilha enviada.
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}

                            {recycledIds.map((id, idx) => {
                              const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                              const shortId = record ? record['Número'] : id;
                              return (
                                <tr key={`rec-${idx}`} className="hover:bg-orange-500/5 transition-colors">
                                  <td className="px-4 py-3 align-top">
                                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500/10 text-orange-700 dark:text-orange-300 border border-orange-500/20">
                                      Etiqueta Reciclada
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <span className="font-mono font-bold text-foreground block">Pedido #{shortId}</span>
                                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                                      ID: {id} — etiqueta já havia sido gerada em data anterior.
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      );
                    })()}

                    {/* 3. Lacunas & Divergências */}
                    {pillTab === "gap" && (() => {
                      const validStatuses = ['READY_TO_SHIP', 'invoice_pending', 'approved', 'APPROVED', 'PRINTED', 'SHIPPED', 'INVOICED'];
                      const divergentRecords = lastResult.records.filter(r => {
                        const mktp = (r['Mktp Envio'] || '').trim();
                        return mktp === '' || !validStatuses.includes(mktp);
                      });

                      const hasMissing = lastResult.missingIds.length > 0;
                      const hasDivergent = divergentRecords.length > 0;

                      if (!hasMissing && !hasDivergent) {
                        return (
                          <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
                            <CheckCircle2 className="w-8 h-8 text-emerald-500 mb-2" />
                            <h4 className="font-bold text-sm text-foreground">Nenhuma Lacuna Identificada</h4>
                            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                              Todos os pedidos da planilha constam sincronizados e com status regulares no ERP.
                            </p>
                          </div>
                        );
                      }

                      return (
                        <table className="w-full text-left text-xs whitespace-nowrap">
                          <thead className="bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold uppercase tracking-wider text-[10px] border-b border-rose-500/20 sticky top-0 bg-card z-10">
                            <tr>
                              <th className="px-4 py-3 font-semibold w-1/4">Tipo de Lacuna</th>
                              <th className="px-4 py-3 font-semibold w-1/4">Status no Canal</th>
                              <th className="px-4 py-3 font-semibold">Identificador do Pedido</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {divergentRecords.map((row, idx) => {
                              const mktp = (row['Mktp Envio'] || '').trim();
                              const isAlert = ['Unshipped', 'CANCELADO', 'CANCELED'].includes(mktp);
                              return (
                                <tr key={`div-${idx}`} className="hover:bg-rose-500/5 transition-colors">
                                  <td className="px-4 py-3 align-top">
                                    <span className={cn(
                                      "px-2 py-0.5 rounded text-[10px] font-bold border",
                                      isAlert 
                                        ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20" 
                                        : "bg-muted text-muted-foreground border-border"
                                    )}>
                                      {isAlert ? "Status Alerta" : "Status em Branco"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 font-mono text-muted-foreground align-top">
                                    {mktp || "—"}
                                  </td>
                                  <td className="px-4 py-3 align-top">
                                    <span className="font-mono font-bold text-foreground block">Pedido #{row.Número}</span>
                                    <span className="text-[10px] text-muted-foreground">{row.Origem}</span>
                                  </td>
                                </tr>
                              );
                            })}

                            {lastResult.missingIds.map((id, idx) => (
                              <tr key={`gap-${idx}`} className="hover:bg-rose-500/5 transition-colors">
                                <td className="px-4 py-3 align-top">
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                                    Não Encontrado
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-mono text-rose-600 dark:text-rose-400 align-top">
                                  Não Sincronizado
                                </td>
                                <td className="px-4 py-3 font-mono font-bold text-foreground align-top">
                                  {id}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}

                  </div>
                </div>

                {/* Right (4 cols): Health Panel */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-border">
                      <h3 className="font-bold text-xs uppercase tracking-wider text-foreground flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>Saúde da Expedição</span>
                      </h3>
                    </div>

                    {/* Progress match score */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between text-xs mb-1.5 font-medium">
                          <span className="text-muted-foreground">Match de Pedidos no ERP</span>
                          <span className="font-mono text-foreground font-bold">
                            {Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-emerald-500 rounded-full transition-all" 
                            style={{ width: `${Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%` }} 
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1.5 font-medium">
                          <span className="text-muted-foreground">Taxa de Pedidos Repetidos</span>
                          <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">
                            {Math.round(((lastResult.duplicateIds.length + lastResult.recycledIds.length) / Math.max(1, lastResult.totalUploaded)) * 100)}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-amber-500 rounded-full transition-all" 
                            style={{ width: `${Math.round(((lastResult.duplicateIds.length + lastResult.recycledIds.length) / Math.max(1, lastResult.totalUploaded)) * 100)}%` }} 
                          />
                        </div>
                      </div>
                    </div>

                    {/* Lista de repetidos se houver */}
                    {(lastResult.duplicateIds.length > 0 || lastResult.recycledIds.length > 0) && (
                      <div className="space-y-2 pt-2 border-t border-border">
                        <span className="font-bold text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
                          IDs de Pedidos Repetidos ({lastResult.duplicateIds.length + lastResult.recycledIds.length})
                        </span>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {[...lastResult.duplicateIds, ...lastResult.recycledIds].map((id, idx) => {
                            const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                            const shortId = record ? record['Número'] : id;
                            return (
                              <div key={idx} className="p-2 bg-amber-500/5 border border-amber-500/20 rounded-lg text-xs flex justify-between items-center">
                                <span className="font-mono font-bold text-foreground">#{shortId}</span>
                                <span className="text-[10px] text-muted-foreground font-mono truncate max-w-[130px]" title={id}>{id}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>
            )}

            {/* Empty State / Como Funciona */}
            {!lastResult && (
              <div className="bg-card border border-border rounded-xl p-6 shadow-2xs space-y-3">
                <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span>Fluxo de Validação de Etiquetas</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold text-xs flex items-center justify-center">1</div>
                    <h4 className="font-bold text-xs text-foreground">Exportar do Canal</h4>
                    <p className="text-[11px] text-muted-foreground">Baixe a planilha de envios da Shopee ou Mercado Livre.</p>
                  </div>
                  <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold text-xs flex items-center justify-center">2</div>
                    <h4 className="font-bold text-xs text-foreground">Upload Automático</h4>
                    <p className="text-[11px] text-muted-foreground">Arraste a planilha (.xlsx ou .csv) na área de upload acima.</p>
                  </div>
                  <div className="p-4 bg-muted/20 border border-border rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-bold text-xs flex items-center justify-center">3</div>
                    <h4 className="font-bold text-xs text-foreground">Baixar com Cores</h4>
                    <p className="text-[11px] text-muted-foreground">Obtenha o Excel com legendas e pedidos repetidos em destaque.</p>
                  </div>
                </div>
              </div>
            )}

          </div>
        ) : (
          <LisaLogPage />
        )}
      </div>

    </div>
  );
}
