"use client";
import React, { useState, useRef, useCallback } from "react";
import { UploadCloud, FileSpreadsheet, Loader2, Download, Package, CheckCircle2, AlertTriangle } from "lucide-react";
import { useExportEtiquetas } from "@/hooks/use-etiquetas";
import { useUserContext } from "@/context/UserContext";
import { toast } from "sonner";
import * as ExcelJS from "exceljs";
import LisaLogPage from "./LisaLogPage";

export default function EtiquetasPage() {
  const { activeCompany } = useUserContext();
  const [isDragOver, setIsDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  
  const [lastResult, setLastResult] = useState<{ totalUploaded: number; totalRecords: number; missingIds: string[]; duplicateIds: string[]; recycledIds: string[]; records: any[] } | null>(null);
  const [pillTab, setPillTab] = useState<"upload" | "divergence" | "gap">("upload");
  const [mainTab, setMainTab] = useState<"validacao" | "logistica">("validacao");
  const [isDownloading, setIsDownloading] = useState(false);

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
        toast.success("Sucesso", { description: "Planilha validada com sucesso!" });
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
      const recordsByBloco = lastResult.records.reduce((acc: Record<string, any[]>, r) => {
          const bloco = (r.Bloco || 'Sem NF').toUpperCase();
          if (!acc[bloco]) acc[bloco] = [];
          acc[bloco].push(r);
          return acc;
      }, {});
      
      const today = new Date();
      const formattedDate = `${today.getDate().toString().padStart(2, '0')}-${(today.getMonth() + 1).toString().padStart(2, '0')}-${today.getFullYear().toString().slice(-2)}`;
      
      for (const [bloco, records] of Object.entries(recordsByBloco)) {
          const originSet = new Set(records.map(r => (r.Origem || 'Desconhecida').trim().split(' ')[0]));
          let originName = originSet.size === 1 ? Array.from(originSet)[0] : 'Múltiplas';
          if (originName.toUpperCase() === 'MERCADO') originName = 'Mercado Livre';
          
          const fileName = `Etiqueta ${formattedDate} ${originName} ${bloco}.xlsx`;
          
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
          
          records.forEach(r => {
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
          link.download = fileName;
          link.click();
          
          await new Promise(resolve => setTimeout(resolve, 300));
      }
    } catch (e) {
      toast.error("Erro ao gerar Excel");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-slate-200/50 dark:bg-white/5 rounded-full blur-[150px] pointer-events-none -z-10" />

      {/* Título */}
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-[#ededed]">Etiquetas</h1>
      </div>

      {/* Abas Estáticas */}
      <div className="flex gap-6 border-b border-slate-200 dark:border-white/[0.08]">
        <button
          onClick={() => setMainTab("validacao")}
          className={`pb-3 text-sm font-medium transition-colors border-b-2 ${
            mainTab === "validacao"
              ? "border-slate-900 text-slate-900 dark:border-white dark:text-[#ededed]"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:text-white/40 dark:hover:text-[#ededed]"
          }`}
        >
          Validação & Auditoria
        </button>
        <button
          onClick={() => setMainTab("logistica")}
          className={`pb-3 text-sm font-medium transition-colors border-b-2 ${
            mainTab === "logistica"
              ? "border-slate-900 text-slate-900 dark:border-white dark:text-[#ededed]"
              : "border-transparent text-slate-500 hover:text-slate-700 dark:text-white/40 dark:hover:text-[#ededed]"
          }`}
        >
          Extrato LisaLog
        </button>
      </div>

      {/* Conteúdo */}
      <div className="animate-in fade-in slide-in-from-bottom-2 duration-500">
        {mainTab === "validacao" ? (
          <div className="flex flex-col gap-6">
            {/* Upload & Resultado Combinados */}
            <div className="border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] shadow-sm flex flex-col md:flex-row overflow-hidden">
             
             {/* Upload Area (Lateral) */}
             <div 
                onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                onClick={() => !isExporting && inputRef.current?.click()}
                className={`md:w-1/3 p-6 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/10 transition-colors border-dashed ${
                  isDragOver ? "bg-slate-100 dark:bg-white/[0.05]" : "bg-slate-50 dark:bg-[#050505] hover:bg-slate-100 dark:hover:bg-white/[0.02]"
                } ${isExporting ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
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
                
                {isExporting ? (
                   <Loader2 className="w-6 h-6 animate-spin text-slate-400 dark:text-white/40 mb-3" />
                ) : (
                   <UploadCloud className="w-6 h-6 text-slate-400 dark:text-white/40 mb-3" />
                )}
                <p className="text-slate-900 dark:text-[#ededed] font-medium text-sm text-center">
                  {isExporting ? "Processando validação..." : (isDragOver ? "Solte o arquivo" : "Arraste a planilha aqui")}
                </p>
                <p className="text-slate-500 dark:text-white/40 text-xs mt-1">Excel ou CSV</p>
             </div>

             {/* Resultado do Upload */}
             <div className="md:w-2/3 flex flex-col min-h-[160px]">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] flex justify-between items-center bg-white dark:bg-[#050505]">
                   <h3 className="text-slate-900 dark:text-[#ededed] font-medium flex items-center gap-2 text-sm">
                      <CheckCircle2 className={`w-4 h-4 ${lastResult ? 'text-emerald-500 dark:text-[#4ade80]' : 'text-slate-300 dark:text-white/20'}`} />
                      {lastResult ? "Upload Validado com Sucesso" : "Aguardando Upload..."}
                   </h3>
                   {lastResult && <span className="text-slate-500 dark:text-white/40 text-xs">{lastResult.totalRecords} registros validados</span>}
                </div>
                <div className="p-6 flex-1 flex items-center gap-6 md:gap-8 bg-white dark:bg-transparent overflow-x-auto">
                   <div className={lastResult ? "" : "opacity-30"}>
                      <p className="text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider mb-1">Total de Pedidos</p>
                      <p className="text-4xl tabular-nums font-semibold text-slate-900 dark:text-[#ededed]">{lastResult?.totalRecords ?? "-"}</p>
                   </div>

                   {lastResult && (() => {
                      const validStatuses = ['READY_TO_SHIP', 'invoice_pending', 'approved', 'APPROVED', 'PRINTED', 'SHIPPED', 'INVOICED'];
                      const divergentCount = lastResult.records.filter(r => {
                         const mktp = (r['Mktp Envio'] || '').trim();
                         return mktp === '' || !validStatuses.includes(mktp);
                      }).length;
                      const repeatedCount = lastResult.duplicateIds.length + lastResult.recycledIds.length;
                      const missingCount = lastResult.missingIds.length;

                      return (
                         <>
                            <div className="h-10 w-px bg-slate-200 dark:bg-white/10 hidden sm:block shrink-0"></div>
                            
                            <div className="shrink-0">
                               <p className="text-amber-600/80 dark:text-amber-500/70 text-[10px] uppercase tracking-wider mb-1">Pedidos Repetidos</p>
                               <p className="text-3xl tabular-nums font-medium text-amber-500 dark:text-amber-400">
                                  {repeatedCount}
                               </p>
                            </div>
                            
                            <div className="h-10 w-px bg-slate-200 dark:bg-white/10 hidden sm:block shrink-0"></div>
                            
                            <div className="shrink-0">
                               <p className="text-orange-600/80 dark:text-orange-500/70 text-[10px] uppercase tracking-wider mb-1">Com Divergências</p>
                               <p className="text-3xl tabular-nums font-medium text-orange-500 dark:text-orange-400">
                                  {divergentCount}
                               </p>
                            </div>
                            
                            <div className="h-10 w-px bg-slate-200 dark:bg-white/10 hidden sm:block shrink-0"></div>
                            
                            <div className="shrink-0">
                               <p className="text-red-600/80 dark:text-red-500/70 text-[10px] uppercase tracking-wider mb-1">Não Encontrados</p>
                               <p className="text-3xl tabular-nums font-medium text-red-500 dark:text-red-400">
                                  {missingCount}
                               </p>
                            </div>
                         </>
                      );
                   })()}
                </div>
             </div>
          </div>

          {/* Data Viewer & Health Panel */}
          {lastResult && (
            <div className="flex flex-col md:flex-row gap-6">
               
               {/* Left side: Data Viewer (flex-1) */}
               <div className="flex-1 border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#0a0a0a] overflow-hidden shadow-sm flex flex-col">
                  {/* Pill Tabs Toolbar */}
                  <div className="px-6 py-4 border-b border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#050505] flex items-center justify-between shrink-0 overflow-x-auto">
                     <div className="flex bg-white dark:bg-[#000] p-1 rounded-lg border border-slate-200 dark:border-white/[0.08] shadow-sm dark:shadow-none min-w-max">
                        <button 
                           onClick={() => setPillTab("upload")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "upload" ? "bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                        >
                           <FileSpreadsheet className="w-3.5 h-3.5" />
                           Auditoria de Planilha
                        </button>
                        <button 
                           onClick={() => setPillTab("divergence")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "divergence" ? "bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                        >
                           <CheckCircle2 className="w-3.5 h-3.5" />
                           Pedidos Repetidos
                        </button>
                        <button 
                           onClick={() => setPillTab("gap")}
                           className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors flex items-center gap-2 ${pillTab === "gap" ? "bg-red-50 dark:bg-red-500/20 text-red-600 dark:text-red-400 shadow-sm dark:shadow-none" : "text-slate-500 dark:text-white/50 hover:text-slate-900 dark:hover:text-white"}`}
                        >
                           <AlertTriangle className="w-3.5 h-3.5" />
                           Lacunas Identificadas
                        </button>
                     </div>
                     <button 
                        disabled={isDownloading}
                        onClick={handleDownload}
                        className="ml-4 bg-slate-900 dark:bg-white text-white dark:text-black font-semibold px-4 py-2 rounded-lg hover:bg-slate-800 dark:hover:bg-white/90 transition-colors text-xs shadow-sm dark:shadow-none disabled:opacity-50 flex items-center gap-2 shrink-0"
                     >
                        {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Baixar Excel"}
                     </button>
                  </div>

                  {/* Tabela de Resultados */}
                  <div className="p-6 overflow-auto max-h-[500px]">
                     {pillTab === "upload" && (
                        <table className="w-full text-sm text-left">
                           <thead className="bg-slate-50 dark:bg-[#050505] text-slate-500 dark:text-white/40 text-[10px] uppercase tracking-wider border-b border-slate-100 dark:border-transparent">
                              <tr>
                                 <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md w-[10%] text-center">Número</th>
                                 <th className="px-4 py-2 font-medium dark:font-normal w-[15%] text-center">Origem</th>
                                 <th className="px-4 py-2 font-medium dark:font-normal w-[10%] text-center">Bloco</th>
                                 <th className="px-4 py-2 font-medium dark:font-normal w-[15%] text-center">Impresso</th>
                                 <th className="px-4 py-2 font-medium dark:font-normal rounded-r-md w-[50%]">Nome Cliente</th>
                              </tr>
                           </thead>
                           <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                              {lastResult.records.map((row, idx) => (
                                 <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                    <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-medium text-xs truncate text-center" title={row.Número}>
                                        {row.Número}
                                    </td>
                                    <td className="px-4 py-3 text-xs align-middle text-center">
                                        <span className={`px-2 py-0.5 rounded font-medium text-[10px] uppercase tracking-wider ${
                                            (row.Origem || '').toUpperCase().includes('MERCADO LIVRE') ? 'bg-[#FFF159] text-black' :
                                            (row.Origem || '').toUpperCase().includes('SHOPEE') ? 'bg-[#EE4D2D] text-white' :
                                            'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-white/80'
                                        }`}>
                                            {row.Origem || "—"}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-xs align-middle text-center font-medium text-slate-600 dark:text-white/70">
                                        {row.Bloco || "—"}
                                    </td>
                                    <td className="px-4 py-3 text-xs align-middle text-center">
                                        <span className={`px-2 py-0.5 rounded font-medium text-[10px] uppercase tracking-wider ${
                                            row['has_etiquetas_log'] === 1 ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-400' : 'bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-400'
                                        }`}>
                                            {row['has_etiquetas_log'] === 1 ? 'SIM' : 'NÃO'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-slate-700 dark:text-white/90 text-xs max-w-[200px] truncate" title={row['Nome Cliente']}>
                                       {row['Nome Cliente'] || "—"}
                                    </td>
                                 </tr>
                              ))}
                           </tbody>
                        </table>
                     )}

                     {pillTab === "divergence" && (() => {
                        const { duplicateIds, recycledIds } = lastResult;

                        if (duplicateIds.length === 0 && recycledIds.length === 0) {
                           return (
                              <div className="flex flex-col items-center justify-center py-12 text-center">
                                 <CheckCircle2 className="w-8 h-8 text-emerald-500 dark:text-[#4ade80] mb-3" />
                                 <h4 className="text-slate-900 dark:text-[#ededed] font-medium text-sm">Nenhum Pedido Repetido</h4>
                                 <p className="text-slate-500 dark:text-white/40 text-xs mt-1 max-w-sm">
                                   Sua planilha não possui pedidos duplicados. Excelente!
                                 </p>
                              </div>
                           );
                        }

                        return (
                           <table className="w-full text-sm text-left">
                              <thead className="bg-amber-50 dark:bg-[#050505] text-amber-600 dark:text-amber-400/60 text-[10px] uppercase tracking-wider border-b border-amber-100 dark:border-transparent">
                                 <tr>
                                    <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md w-1/4">Tipo de Problema</th>
                                    <th className="px-4 py-2 font-medium dark:font-normal rounded-r-md">Pedido Repetido</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-amber-100 dark:divide-amber-500/10">
                                 {duplicateIds.map((id, idx) => {
                                    const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                                    const shortId = record ? record['Número'] : id;
                                    return (
                                    <tr key={`dup-${idx}`} className="hover:bg-amber-50/50 dark:hover:bg-amber-500/5">
                                       <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                          <span className="text-amber-600 dark:text-amber-400 text-[9px] uppercase tracking-wider font-semibold bg-amber-50 dark:bg-amber-500/10 px-1.5 py-0.5 rounded w-fit">
                                              Planilha Duplicada
                                          </span>
                                       </td>
                                       <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                           <div className="font-semibold text-slate-800 dark:text-white/90">{shortId}</div>
                                           <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5">
                                               O pedido (Id: {id}) aparece mais de uma vez na planilha enviada. O sistema consolidou no envio.
                                           </div>
                                       </td>
                                    </tr>
                                 )})}
                                 
                                 {recycledIds.map((id, idx) => {
                                    const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                                    const shortId = record ? record['Número'] : id;
                                    return (
                                    <tr key={`rec-${idx}`} className="hover:bg-amber-50/50 dark:hover:bg-amber-500/5">
                                       <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                          <span className="text-orange-600 dark:text-orange-400 text-[9px] uppercase tracking-wider font-semibold bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded w-fit">
                                              Etiqueta Reciclada
                                          </span>
                                       </td>
                                       <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                           <div className="font-semibold text-slate-800 dark:text-white/90">{shortId}</div>
                                           <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5">
                                               O pedido (Id: {id}) já teve etiqueta gerada em um dia anterior. Pode ter ficado para trás na logística.
                                           </div>
                                       </td>
                                    </tr>
                                 )})}
                              </tbody>
                           </table>
                        );
                     })()}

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
                              <div className="flex flex-col items-center justify-center py-12 text-center">
                                 <CheckCircle2 className="w-8 h-8 text-emerald-500 dark:text-[#4ade80] mb-3" />
                                 <h4 className="text-slate-900 dark:text-[#ededed] font-medium text-sm">Nenhuma lacuna ou erro identificado!</h4>
                                 <p className="text-slate-500 dark:text-white/40 text-xs mt-1 max-w-sm">
                                   Todos os pedidos da planilha estão perfeitamente sincronizados no ERP.
                                 </p>
                              </div>
                           );
                        }

                        return (
                           <table className="w-full text-sm text-left">
                              <thead className="bg-red-50 dark:bg-[#050505] text-red-600 dark:text-red-400/60 text-[10px] uppercase tracking-wider border-b border-red-100 dark:border-transparent">
                                 <tr>
                                    <th className="px-4 py-2 font-medium dark:font-normal rounded-l-md w-1/4">Tipo de Lacuna</th>
                                    <th className="px-4 py-2 font-medium dark:font-normal w-1/4">Problema</th>
                                    <th className="px-4 py-2 font-medium dark:font-normal rounded-r-md">Pedido / Informação</th>
                                 </tr>
                              </thead>
                              <tbody className="divide-y divide-red-100 dark:divide-red-500/10">
                                 {divergentRecords.map((row, idx) => {
                                    const mktp = (row['Mktp Envio'] || '').trim();
                                    const isAlert = ['Unshipped', 'CANCELADO', 'CANCELED'].includes(mktp);
                                    
                                    return (
                                       <tr key={`div-${idx}`} className="hover:bg-red-50/50 dark:hover:bg-red-500/5">
                                          <td className="px-4 py-3 align-top">
                                             <div className="flex items-center gap-2">
                                                {isAlert ? (
                                                   <span className="flex items-center gap-1.5 text-orange-600 dark:text-orange-400 text-[9px] uppercase tracking-wider font-semibold bg-orange-50 dark:bg-orange-500/10 px-1.5 py-0.5 rounded w-fit">
                                                       <AlertTriangle className="w-3 h-3" /> Status Alerta
                                                   </span>
                                                ) : (
                                                   <span className="flex items-center gap-1.5 text-slate-500 dark:text-white/50 text-[9px] uppercase tracking-wider font-semibold bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded w-fit">
                                                       Status Em Branco
                                                   </span>
                                                )}
                                             </div>
                                          </td>
                                          <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                             <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5">
                                                 Mktp Envio: {mktp || "—"}
                                             </div>
                                          </td>
                                          <td className="px-4 py-3 align-top">
                                              <div className="text-slate-900 dark:text-[#ededed] font-mono font-medium text-xs truncate">{row.Número}</div>
                                              <div className="text-[10px] text-slate-500 dark:text-white/40">{row.Origem}</div>
                                          </td>
                                       </tr>
                                    );
                                 })}

                                 {lastResult.missingIds.map((id, idx) => (
                                    <tr key={`gap-${idx}`} className="hover:bg-red-50/50 dark:hover:bg-red-500/5">
                                       <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                          <span className="text-red-600 dark:text-red-400 text-[9px] uppercase tracking-wider font-semibold bg-red-50 dark:bg-red-500/10 px-1.5 py-0.5 rounded w-fit">
                                              Faltou no ERP
                                          </span>
                                       </td>
                                       <td className="px-4 py-3 text-slate-700 dark:text-white/80 align-top">
                                          <div className="text-[10px] text-slate-500 dark:text-white/40 font-sans mt-0.5">
                                              Não sincronizado
                                          </div>
                                       </td>
                                       <td className="px-4 py-3 text-slate-900 dark:text-[#ededed] font-mono text-xs align-top">
                                           <div className="font-semibold text-slate-800 dark:text-white/90">{id}</div>
                                       </td>
                                    </tr>
                                 ))}
                              </tbody>
                           </table>
                        );
                     })()}
                  </div>
               </div>

               {/* Right side: Health Panel */}
               <div className="w-[320px] shrink-0 border border-slate-200 dark:border-white/[0.08] rounded-2xl bg-white dark:bg-[#050505] p-6 shadow-sm flex flex-col">
                  <h3 className="text-slate-900 dark:text-white/80 font-medium mb-6 flex items-center gap-2">
                     <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400" />
                     Saúde da Integração
                  </h3>

                  {/* Health Score Visual */}
                  <div className="space-y-6 mb-8">
                     <div>
                        <div className="flex justify-between text-xs mb-1.5">
                           <span className="text-slate-500 dark:text-white/50">Match de Pedidos</span>
                           <span className="text-slate-700 dark:text-white/80 font-mono font-medium dark:font-normal">
                              {Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%
                           </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                           <div className="h-full bg-emerald-500 dark:bg-[#4ade80]" style={{ width: `${Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)}%`}} />
                        </div>
                     </div>
                     <div>
                        <div className="flex justify-between text-xs mb-1.5">
                           <span className="text-slate-500 dark:text-white/50">Divergências</span>
                           <span className="text-red-600 dark:text-red-400 font-mono font-medium dark:font-normal">
                              {Math.round((lastResult.missingIds.length / Math.max(1, lastResult.totalUploaded)) * 100)}%
                           </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 dark:bg-white/5 rounded-full overflow-hidden">
                           <div className="h-full bg-red-500 dark:bg-red-400" style={{ width: `${Math.round((lastResult.missingIds.length / Math.max(1, lastResult.totalUploaded)) * 100)}%`}} />
                        </div>
                     </div>
                  </div>

                  <div className="border-t border-slate-100 dark:border-white/[0.08] pt-6 flex-1 flex flex-col">
                     <p className="text-slate-900 dark:text-[#ededed] font-medium text-sm mb-2">Ação Recomendada</p>
                     <p className="text-xs text-slate-500 dark:text-white/50 mb-6">Você tem <span className="text-amber-600 dark:text-amber-400 font-medium">{lastResult.duplicateIds.length + (lastResult.recycledIds?.length || 0)} pedidos repetidos</span> nesta remessa.</p>
                     
                     {(lastResult.duplicateIds.length > 0 || (lastResult.recycledIds && lastResult.recycledIds.length > 0)) && (
                         <div className="mb-6 flex-1 min-h-0 flex flex-col space-y-3 bg-amber-50 dark:bg-amber-500/10 p-3 rounded-lg border border-amber-100 dark:border-amber-500/20">
                            <p className="text-xs font-medium text-amber-700 dark:text-amber-400 shrink-0">Pedidos Repetidos</p>
                            <div className="overflow-y-auto pr-1 space-y-2 flex-1 scrollbar-thin scrollbar-thumb-amber-200 dark:scrollbar-thumb-amber-500/30">
                               {[...lastResult.duplicateIds, ...(lastResult.recycledIds || [])].map((id, idx) => {
                                  const record = lastResult.records.find(r => r['SEUPEDIDO'] === id);
                                  const shortId = record ? record['Número'] : id;
                                  return (
                                  <div key={idx} className="bg-white dark:bg-[#0a0a0a] border border-amber-100 dark:border-amber-500/20 p-2 rounded shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                                     <p className="text-[10px] font-mono text-amber-600 dark:text-amber-400 truncate" title={id}>{shortId}</p>
                                  </div>
                               )})}
                            </div>
                         </div>
                     )}
                  </div>
               </div>
            </div>
          )}

          {/* Instruções (only show if no result yet) */}
          {!lastResult && (
             <div className="bg-white dark:bg-[#0a0a0a] border border-slate-200 dark:border-white/[0.08] rounded-2xl p-6 shadow-sm">
               <h3 className="font-medium text-slate-900 dark:text-white mb-2 text-sm">Como funciona?</h3>
               <ul className="space-y-3 text-xs text-slate-600 dark:text-white/60">
                 <li className="flex items-start gap-2">
                   <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] font-medium shrink-0 mt-0.5">1</span>
                   <span>Faça o download do relatório de envio diretamente na plataforma da <strong>Shopee</strong> ou <strong>Mercado Livre</strong>.</span>
                 </li>
                 <li className="flex items-start gap-2">
                   <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] font-medium shrink-0 mt-0.5">2</span>
                   <span>Arraste o arquivo original (.xlsx ou .csv) para a área acima.</span>
                 </li>
                 <li className="flex items-start gap-2">
                   <span className="flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] font-medium shrink-0 mt-0.5">3</span>
                   <span>O sistema fará a validação automática no banco de dados. Após a validação, clique em <strong>Baixar Excel</strong> para obter a planilha consolidada.</span>
                 </li>
               </ul>
             </div>
          )}
          </div>
        ) : (
          <div className="-mx-6 md:-mx-8 -mt-6">
             <LisaLogPage />
          </div>
        )}
      </div>
    </div>
  );
}
