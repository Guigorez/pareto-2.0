"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import React, { useState, useRef, useCallback, useMemo } from "react";
import { 
  UploadCloud, 
  FileSpreadsheet, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  X, 
  ShieldCheck,
} from "lucide-react";
import { useExportEtiquetas } from "@/hooks/use-etiquetas";
import { useUserContext } from "@/context/UserContext";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { BareButton, Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { UnderlineTabs } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { PageShell, PageHeader, KpiCard, KpiGrid } from "@/components/layout/page";
import { TagBadge } from "@/components/ui/tag-badge";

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
      
      const ExcelJS = (await import("exceljs")).default;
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
        const empresa = r['Empresa'] || activeCompany?.name || '—';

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
        } else if (origemUpper.includes('TIKTOK') || origemUpper.includes('TIK TOK')) {
            origemCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF000000' } };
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
      if (originName.toUpperCase() === 'TIKTOK') originName = 'TikTok';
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
    <PageShell className="space-y-5 sm:space-y-6">
      
      {/* ── 1. Top Header Executivo ── */}
      <PageHeader
        title="Validação & Auditoria de Etiquetas"
      />

      {/* ── 2. Conteúdo Principal ── */}
      <div className="animate-in fade-in duration-300 space-y-6">
            
            {/* Upload Dropzone & Painel de Métricas */}
            <div className="bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs overflow-hidden flex flex-col md:flex-row">
              
              {/* Drop Area */}
              <div 
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => !isExporting && inputRef.current?.click()}
                role="button"
                tabIndex={isExporting ? -1 : 0}
                aria-label="Importar planilha de envio"
                aria-disabled={isExporting}
                onKeyDown={(event) => {
                  if (!isExporting && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault(); inputRef.current?.click();
                  }
                }}
                className={cn(
                  "md:w-1/3 p-4 sm:p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-zinc-200/80 dark:border-zinc-800/80 border-dashed transition-all cursor-pointer",
                  isDragOver
                    ? "bg-indigo-500/[0.06]"
                    : "bg-zinc-50/40 dark:bg-zinc-900/20 hover:bg-zinc-50/80 dark:hover:bg-zinc-900/40",
                  isExporting && "opacity-50 cursor-not-allowed"
                )}
              >
                <Input 
                  ref={inputRef} 
                  type="file" 
                  accept=".xlsx,.xls,.csv" 
                  className="hidden" 
                  onChange={(e) => {
                    if (e.target.files?.[0]) handleFile(e.target.files[0]);
                    e.target.value = '';
                  }} 
                />
                
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#18181b] text-foreground border border-zinc-200/80 dark:border-zinc-800/80 shadow-2xs flex items-center justify-center mb-3">
                  {isExporting ? (
                    <Spinner size="md" variant="primary" />
                  ) : (
                    <UploadCloud className="w-6 h-6 text-muted-foreground" />
                  )}
                </div>

                <p className="font-semibold text-xs text-foreground text-center">
                  {isExporting ? "Processando Validação..." : (isDragOver ? "Solte o arquivo da planilha" : "Importar Planilha de Envio")}
                </p>
                <p className="text-muted-foreground text-[11px] text-center mt-1">
                  Arraste o arquivo Excel (.xlsx) ou CSV gerado no canal
                </p>
              </div>

              {/* Resultado do Upload */}
              <div className="md:w-2/3 flex flex-col justify-between bg-white dark:bg-[#131316]">
                <div className="px-4 py-3 border-b border-zinc-200/80 dark:border-zinc-800/80 flex justify-between items-center bg-zinc-50/50 dark:bg-zinc-900/30 sm:px-6 sm:py-4">
                  <div className="flex items-center gap-2">
                    <StatusDot variant={lastResult ? "online" : "neutral"} size="sm" />
                    <h3 className="text-sm font-semibold tracking-tight text-foreground">
                      {lastResult ? "Planilha de Envio Validada com Sucesso" : "Aguardando Envio de Planilha..."}
                    </h3>
                  </div>
                  {lastResult && (
                    <Badge variant="zinc" size="xs" className="font-mono tabular-nums">
                      {lastResult.totalRecords} registros
                    </Badge>
                  )}
                </div>

                <div className="p-4 sm:p-6">
                  <KpiGrid className="mb-0 sm:mb-0">
                    <KpiCard title="Total Pedidos" value={lastResult?.totalRecords ?? "—"} subtitle="Registros identificados" />
                    <KpiCard title="Repetidos" value={lastResult ? lastResult.duplicateIds.length + lastResult.recycledIds.length : "—"}
                      subtitle="Duplicados ou reciclados" />
                    <KpiCard title="Divergentes" value={lastResult ? lastResult.records.filter(record => {
                      const validStatuses = ['READY_TO_SHIP', 'invoice_pending', 'approved', 'APPROVED', 'PRINTED', 'SHIPPED', 'INVOICED', 'AWAITING_SHIPMENT', 'awaiting_shipment', 'A ser enviado', 'Aguardando coleta'];
                      return !validStatuses.includes((record['Mktp Envio'] || '').trim());
                    }).length : "—"} subtitle="Status fora do esperado" />
                    <KpiCard title="Não no ERP" value={lastResult?.missingIds.length ?? "—"} subtitle="Pedidos não encontrados" />
                  </KpiGrid>
                </div>

                {lastResult && (
                  <div className="px-4 sm:px-6 py-3 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-muted-foreground text-[11px]">
                      Conferência finalizada com {lastResult.totalRecords} itens processados.
                    </span>
                    <Button
                      size="sm"
                      disabled={isDownloading}
                      onClick={handleDownload}
                      className="w-full sm:w-auto"
                    >
                      {isDownloading ? <Spinner size="xs" variant="inverted" /> : <Download className="w-3.5 h-3.5" />}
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
                <div className="min-w-0 lg:col-span-8 bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs overflow-hidden flex flex-col">
                  
                  {/* Toolbar & Underline Tabs (Padrão Planejamento) */}
                  <UnderlineTabs
                    layoutId="lisalog-audit-tabs"
                    activeTab={pillTab}
                    onTabChange={(id) => setPillTab(id as "upload" | "divergence" | "gap")}
                    className="px-4 sm:px-6 mb-0 border-zinc-200/80 dark:border-zinc-800/80"
                    tabs={[
                      {
                        id: "upload",
                        label: "Auditoria da Planilha",
                        icon: FileSpreadsheet,
                        count: lastResult.records.length,
                      },
                      {
                        id: "divergence",
                        label: "Pedidos Repetidos",
                        icon: CheckCircle2,
                        count: lastResult.duplicateIds.length + lastResult.recycledIds.length,
                      },
                      {
                        id: "gap",
                        label: "Lacunas",
                        icon: AlertTriangle,
                        count: lastResult.missingIds.length,
                      },
                    ]}
                    actions={
                      pillTab === "upload" ? (
                        <div className="relative py-2 sm:py-0">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            placeholder="Filtrar por cliente, pedido ou canal..."
                            value={searchTableQuery}
                            onChange={(e) => setSearchTableQuery(e.target.value)}
                            className="h-8 min-h-8 max-sm:h-10 max-sm:min-h-10 w-full sm:w-72 pl-9 pr-10 text-xs"
                            aria-label="Filtrar pedidos da auditoria"
                          />
                          {searchTableQuery && (
                            <BareButton onClick={() => setSearchTableQuery("")} aria-label="Limpar busca da auditoria" className="absolute right-1 top-1/2 -translate-y-1/2 size-8 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer">
                              <X className="w-3 h-3" />
                            </BareButton>
                          )}
                        </div>
                      ) : undefined
                    }
                  />

                  {/* Content Tables */}
                  <div className="overflow-x-auto max-h-[520px] [&_th:first-child]:sm:pl-6 [&_td:first-child]:sm:pl-6 [&_th:last-child]:sm:pr-6 [&_td:last-child]:sm:pr-6">
                    
                    {/* 1. Auditoria Geral */}
                    {pillTab === "upload" && (
                      <Table className="w-full text-left text-xs whitespace-nowrap">
                        <TableHeader className="bg-zinc-50 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 font-medium text-[11px] border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 z-10">
                          <TableRow>
                            <TableHead className="px-4 py-3 font-medium text-center w-16">Número</TableHead>
                            <TableHead className="px-4 py-3 font-medium text-center">Origem / Canal</TableHead>
                            <TableHead className="px-4 py-3 font-medium text-center">Bloco</TableHead>
                            <TableHead className="px-4 py-3 font-medium text-center">Impresso</TableHead>
                            <TableHead className="px-4 py-3 font-medium">Nome do Cliente</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                          {filteredRecords.map((row, idx) => (
                            <TableRow key={idx} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors">
                              <TableCell className="px-4 py-3 font-mono tabular-nums font-semibold text-center text-foreground">{row.Número}</TableCell>
                              <TableCell className="px-4 py-3 text-center">
                                <TagBadge color={
                                  (row.Origem || '').toUpperCase().includes('MERCADO LIVRE') ? '#d6ad00' :
                                  (row.Origem || '').toUpperCase().includes('SHOPEE') ? '#ee4d2d' :
                                  (row.Origem || '').toUpperCase().includes('TIKTOK') ? '#000000' : '#64748b'
                                }>
                                  {row.Origem || "—"}
                                </TagBadge>
                              </TableCell>
                              <TableCell className="px-4 py-3 text-center font-mono text-muted-foreground font-medium">{row.Bloco || "—"}</TableCell>
                              <TableCell className="px-4 py-3 text-center">
                                <Badge variant={row['has_etiquetas_log'] === 1 ? "emerald" : "rose"} size="xs" className="font-mono">
                                  {row['has_etiquetas_log'] === 1 ? 'SIM' : 'NÃO'}
                                </Badge>
                              </TableCell>
                              <TableCell className="px-4 py-3 text-foreground font-medium max-w-[240px] truncate" title={row['Nome Cliente']}>
                                {row['Nome Cliente'] || "—"}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}

                    {/* 2. Pedidos Repetidos */}
                    {pillTab === "divergence" && (() => {
                      const { duplicateIds, recycledIds } = lastResult;

                      if (duplicateIds.length === 0 && recycledIds.length === 0) {
                        return (
                          <EmptyState
                            size="sm"
                            icon={<CheckCircle2 className="text-emerald-500" />}
                            title="Nenhum Pedido Repetido"
                            description="A remessa analisada não contém pedidos repetidos ou duplicados."
                          />
                        );
                      }

                      return (
                        <Table className="w-full text-left text-xs whitespace-nowrap">
                          <TableHeader className="bg-zinc-50 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 font-medium text-[11px] border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 z-10">
                            <TableRow>
                              <TableHead className="px-4 py-3 font-medium w-1/4">Tipo de Repetição</TableHead>
                              <TableHead className="px-4 py-3 font-medium">Identificador / Descrição do Pedido</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                            {duplicateIds.map((id, idx) => {
                              const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                              const shortId = record ? record['Número'] : id;
                              return (
                                <TableRow key={`dup-${idx}`} className="hover:bg-amber-500/5 transition-colors">
                                  <TableCell className="px-4 py-3 align-top">
                                    <Badge variant="amber" size="sm">
                                      Planilha Duplicada
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="px-4 py-3 align-top">
                                    <span className="font-mono font-semibold text-foreground block">Pedido #{shortId}</span>
                                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                                      ID: {id} — aparece mais de uma vez na planilha enviada.
                                    </span>
                                  </TableCell>
                                </TableRow>
                              );
                            })}

                            {recycledIds.map((id, idx) => {
                              const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                              const shortId = record ? record['Número'] : id;
                              return (
                                <TableRow key={`rec-${idx}`} className="hover:bg-orange-500/5 transition-colors">
                                  <TableCell className="px-4 py-3 align-top">
                                    <TagBadge color="#ea580c" className="font-semibold">
                                      Etiqueta Reciclada
                                    </TagBadge>
                                  </TableCell>
                                  <TableCell className="px-4 py-3 align-top">
                                    <span className="font-mono font-semibold text-foreground block">Pedido #{shortId}</span>
                                    <span className="text-[10px] text-muted-foreground block mt-0.5">
                                      ID: {id} — etiqueta já havia sido gerada em data anterior.
                                    </span>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      );
                    })()}

                    {/* 3. Lacunas & Divergências */}
                    {pillTab === "gap" && (() => {
                      const validStatuses = ['READY_TO_SHIP', 'invoice_pending', 'approved', 'APPROVED', 'PRINTED', 'SHIPPED', 'INVOICED', 'AWAITING_SHIPMENT', 'awaiting_shipment', 'A ser enviado', 'Aguardando coleta'];
                      const divergentRecords = lastResult.records.filter(r => {
                        const mktp = (r['Mktp Envio'] || '').trim();
                        return mktp === '' || !validStatuses.includes(mktp);
                      });

                      const hasMissing = lastResult.missingIds.length > 0;
                      const hasDivergent = divergentRecords.length > 0;

                      if (!hasMissing && !hasDivergent) {
                        return (
                          <EmptyState
                            size="sm"
                            icon={<CheckCircle2 className="text-emerald-500" />}
                            title="Nenhuma Lacuna Identificada"
                            description="Todos os pedidos da planilha constam sincronizados e com status regulares no ERP."
                          />
                        );
                      }

                      return (
                        <Table className="w-full text-left text-xs whitespace-nowrap">
                          <TableHeader className="bg-zinc-50 dark:bg-[#18181b] text-zinc-500 dark:text-zinc-400 font-medium text-[11px] border-b border-zinc-200/80 dark:border-zinc-800/80 sticky top-0 z-10">
                            <TableRow>
                              <TableHead className="px-4 py-3 font-medium w-1/4">Tipo de Lacuna</TableHead>
                              <TableHead className="px-4 py-3 font-medium w-1/4">Status no Canal</TableHead>
                              <TableHead className="px-4 py-3 font-medium">Identificador do Pedido</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                            {divergentRecords.map((row, idx) => {
                              const mktp = (row['Mktp Envio'] || '').trim();
                              const isAlert = ['Unshipped', 'CANCELADO', 'CANCELED'].includes(mktp);
                              return (
                                <TableRow key={`div-${idx}`} className="hover:bg-rose-500/5 transition-colors">
                                  <TableCell className="px-4 py-3 align-top">
                                    <Badge variant={isAlert ? "rose" : "zinc"} size="sm">
                                      {isAlert ? "Status Alerta" : "Status em Branco"}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="px-4 py-3 font-mono text-muted-foreground align-top">
                                    {mktp || "—"}
                                  </TableCell>
                                  <TableCell className="px-4 py-3 align-top">
                                    <span className="font-mono font-semibold text-foreground block">Pedido #{row.Número}</span>
                                    <span className="text-[10px] text-muted-foreground">{row.Origem}</span>
                                  </TableCell>
                                </TableRow>
                              );
                            })}

                            {lastResult.missingIds.map((id, idx) => (
                              <TableRow key={`gap-${idx}`} className="hover:bg-rose-500/5 transition-colors">
                                <TableCell className="px-4 py-3 align-top">
                                  <Badge variant="rose" size="sm">
                                    Não Encontrado
                                  </Badge>
                                </TableCell>
                                <TableCell className="px-4 py-3 font-mono text-rose-600 dark:text-rose-400 align-top">
                                  Não Sincronizado
                                </TableCell>
                                <TableCell className="px-4 py-3 font-mono font-semibold text-foreground align-top">
                                  {id}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      );
                    })()}

                  </div>
                </div>

                {/* Right (4 cols): Health Panel */}
                <div className="min-w-0 lg:col-span-4 space-y-4">
                  <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-4 sm:p-6 space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
                      <h3 className="font-semibold text-sm tracking-tight text-foreground flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-500" />
                        <span>Saúde da Expedição</span>
                      </h3>
                    </div>

                    {/* Progress match score */}
                    <div className="space-y-4">
                      <div>
                        <div className="flex justify-between text-xs mb-1.5 font-medium">
                          <span className="text-muted-foreground">Match de Pedidos no ERP</span>
                          <span className="font-mono tabular-nums text-foreground font-semibold">
                            {Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-emerald-500 rounded-full transition-all" 
                            style={{ width: `${Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%` }} 
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs mb-1.5 font-medium">
                          <span className="text-muted-foreground">Taxa de Pedidos Repetidos</span>
                          <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400 font-semibold">
                            {Math.round(((lastResult.duplicateIds.length + lastResult.recycledIds.length) / Math.max(1, lastResult.totalUploaded)) * 100)}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-amber-500 rounded-full transition-all" 
                            style={{ width: `${Math.round(((lastResult.duplicateIds.length + lastResult.recycledIds.length) / Math.max(1, lastResult.totalUploaded)) * 100)}%` }} 
                          />
                        </div>
                      </div>
                    </div>

                    {/* Lista de repetidos se houver */}
                    {(lastResult.duplicateIds.length > 0 || lastResult.recycledIds.length > 0) && (
                      <div className="space-y-2 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
                        <span className="font-semibold text-xs text-amber-600 dark:text-amber-400 block">
                          IDs de Pedidos Repetidos ({lastResult.duplicateIds.length + lastResult.recycledIds.length})
                        </span>
                        <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                          {[...lastResult.duplicateIds, ...lastResult.recycledIds].map((id, idx) => {
                            const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                            const shortId = record ? record['Número'] : id;
                            return (
                              <div key={idx} className="p-2 bg-amber-500/5 border border-amber-500/20 rounded-lg text-xs flex justify-between items-center">
                                <span className="font-mono font-semibold text-foreground">#{shortId}</span>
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
            <div className="card-surface-elevated bg-white dark:bg-[#131316] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl shadow-xs p-6 space-y-3">
                <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-muted-foreground" />
                  <span>Fluxo de Validação de Etiquetas</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                  <div className="card-surface-elevated p-4 bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono font-semibold text-xs flex items-center justify-center">1</div>
                    <h4 className="font-semibold text-xs text-foreground">Exportar do Canal</h4>
                    <p className="text-[11px] text-muted-foreground">Baixe a planilha de envios da Shopee, Mercado Livre ou TikTok.</p>
                  </div>
                  <div className="card-surface-elevated p-4 bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono font-semibold text-xs flex items-center justify-center">2</div>
                    <h4 className="font-semibold text-xs text-foreground">Upload Automático</h4>
                    <p className="text-[11px] text-muted-foreground">Arraste a planilha (.xlsx ou .csv) na área de upload acima.</p>
                  </div>
                  <div className="card-surface-elevated p-4 bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-xl space-y-1.5">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-mono font-semibold text-xs flex items-center justify-center">3</div>
                    <h4 className="font-semibold text-xs text-foreground">Baixar com Cores</h4>
                    <p className="text-[11px] text-muted-foreground">Obtenha o Excel com legendas e pedidos repetidos em destaque.</p>
                  </div>
                </div>
              </div>
            )}
      </div>

    </PageShell>
  );
}
