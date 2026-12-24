"use client";

import React, { useState, useRef, useCallback, useMemo, useDeferredValue } from "react";
import Link from "next/link";
import {
  UploadCloud,
  Download,
  CheckCircle2,
  AlertTriangle,
  Search,
  X,
  ShieldCheck,
  Maximize2,
  Trash2,
  Hash,
  FileSpreadsheet,
} from "lucide-react";
import { useExportEtiquetas } from "@/hooks/use-etiquetas";
import { useUserContext } from "@/context/UserContext";
import { toast } from "sonner";
import { BareButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import {
  SpreadsheetWorkbench,
  type WorkbenchRow,
} from "@/components/aurora/SpreadsheetWorkbench";
import { useAuroraBannerConference } from "@/components/aurora/useAuroraBannerConference";
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale";
import styles from "@/features/operacoes/aurora/operacoes-aurora.module.css";
import lisalogStyles from "./lisalog-aurora.module.css";
import {
  ETIQUETAS_IMPORT_ACCEPT,
  describeDuplicateEtiquetasFile,
  describeImportRequestError,
  fileExtension,
  formatImportFileSize,
  importFileFingerprint,
  validateEtiquetasImportFile,
  type ValidatedEtiquetasFile,
} from "./import-file";

type EtiquetaRecord = Record<string, unknown>

const fieldText = (value: unknown) => (value === null || value === undefined ? "" : String(value))
// Mantém zeros à esquerda: nunca converte identificadores para Number.
const rawId = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : String(value))

const VALID_CHANNEL_STATUSES = new Set([
  'READY_TO_SHIP',
  'invoice_pending',
  'approved',
  'APPROVED',
  'PRINTED',
  'SHIPPED',
  'INVOICED',
  'AWAITING_SHIPMENT',
  'awaiting_shipment',
  'A ser enviado',
  'Aguardando coleta',
]);

// Status do canal fora do esperado é pendência de conferência, nunca erro silencioso.
const isUnexpectedStatus = (record: EtiquetaRecord) =>
  !VALID_CHANNEL_STATUSES.has(fieldText(record['Mktp Envio']).trim());

const describeChannel = (value: unknown) => {
  const text = fieldText(value).trim();
  const upper = text.toUpperCase();
  if (!text) return { label: "—", tone: "neutral" as const };
  if (upper.includes("SHOPEE")) return { label: "Shopee", tone: "shopee" as const };
  if (upper.includes("MERCADO LIVRE") || upper.includes("MERCADO") || upper.includes("MELI")) {
    return { label: "Mercado Livre", tone: "meli" as const };
  }
  if (upper.includes("TIKTOK") || upper.includes("TIK TOK")) return { label: "TikTok", tone: "tiktok" as const };
  return { label: text, tone: "neutral" as const };
};

const CHANNEL_TONE_CLASS = {
  shopee: lisalogStyles.channelShopee,
  meli: lisalogStyles.channelMeli,
  tiktok: lisalogStyles.channelTiktok,
  neutral: lisalogStyles.channelNeutral,
} as const;

// Nomes chegam em caixa alta do ERP; a leitura editorial usa Title Case,
// mantendo o valor original em tooltip e na exportação.
const NAME_PARTICLES = new Set(["de", "da", "do", "das", "dos", "e"]);
const formatClientName = (value: unknown) => {
  const text = fieldText(value).trim();
  if (!text) return "—";
  return text
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .map((word, index) => {
      if (index > 0 && NAME_PARTICLES.has(word)) return word;
      return word.replace(/(^|[-'])([a-zà-öø-ÿ])/g, (_, prefix: string, letter: string) =>
        `${prefix}${letter.toUpperCase()}`,
      );
    })
    .join(" ");
};

const recordSelectionKey = (record: EtiquetaRecord, index: number) =>
  `${index}:${rawId(record['SEUPEDIDO'])}:${rawId(record['Número'])}`;

const TRACKING_KEY_PATTERN = /rastre|tracking/i;
const describeTrackingCode = (record: EtiquetaRecord): string | null => {
  for (const [key, value] of Object.entries(record)) {
    if (!TRACKING_KEY_PATTERN.test(key)) continue;
    const text = fieldText(value).trim();
    if (text) return text;
  }
  return null;
};

export default function EtiquetasPage() {
  const { activeCompany } = useUserContext();
  const auroraScale = useAuroraViewportScale();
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

  const [pillTab, setPillTab] = useState<"approved" | "duplicates" | "missing">("approved");
  const [isDownloading, setIsDownloading] = useState(false);
  const [searchTableQuery, setSearchTableQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchTableQuery);
  const [loteFileName, setLoteFileName] = useState<string | null>(null);
  const [selectedRecordKey, setSelectedRecordKey] = useState<string | null>(null);

  // Planilha escolhida ≠ planilha validada: só o botão explícito envia ao servidor.
  const [stagedFile, setStagedFile] = useState<File | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [validatedFile, setValidatedFile] = useState<ValidatedEtiquetasFile | null>(null);

  const { mutate: exportEtiquetas, isPending: isExporting } = useExportEtiquetas();

  const {
    isOpen: isWorkbenchOpen,
    bannerCollapsed,
    openWorkbench,
    closeWorkbench,
    toggleBanner,
  } = useAuroraBannerConference(Boolean(lastResult));

  const handleFile = useCallback((file: File) => {
    const validation = validateEtiquetasImportFile(file);
    if (!validation.valid) {
      setStagedFile(null);
      setImportError(validation.error ?? "Planilha não aceita.");
      return;
    }
    setStagedFile(file);
    setImportError(null);
    setLastResult(null);
    setLoteFileName(null);
    setPillTab("approved");
    setSelectedRecordKey(null);
  }, []);

  const duplicateNotice = useMemo(
    () => describeDuplicateEtiquetasFile(stagedFile, validatedFile),
    [stagedFile, validatedFile],
  );

  const handleValidateStagedFile = () => {
    if (!stagedFile || isExporting) return;
    const file = stagedFile;
    setImportError(null);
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
        setPillTab("approved");
        setLoteFileName(file.name);
        setSelectedRecordKey(null);
        setValidatedFile({ fingerprint: importFileFingerprint(file), totalRecords: data?.totalRecords || 0 });
        setStagedFile(null);
        toast.success("Planilha validada e remessa registrada no servidor.", {
          description: "A validação consulta o ERP e registra a geração; baixar o XLSX não altera o ERP.",
        });
      },
      onError: (error: unknown) => {
        setImportError(
          `${describeImportRequestError(error, "Não foi possível validar a planilha.")} A planilha continua selecionada para nova tentativa.`,
        );
      }
    });
  };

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

      const repeatedIds = new Set([...(lastResult.duplicateIds ?? []), ...(lastResult.recycledIds ?? [])]);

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
        if (repeatedIds.has(r['SEUPEDIDO'])) {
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
    } catch {
      toast.error("Erro ao gerar Excel");
    } finally {
      setIsDownloading(false);
    }
  };

  // ── Buckets da auditoria pós-upload ──
  // Aproveitados: linhas válidas (não repetidas/recicladas e presentes no ERP).
  const auditBuckets = useMemo(() => {
    const records: EtiquetaRecord[] = lastResult?.records ?? [];
    const repeated = new Set(
      [...(lastResult?.duplicateIds ?? []), ...(lastResult?.recycledIds ?? [])].map((id) => String(id)),
    );
    const missing = new Set((lastResult?.missingIds ?? []).map((id) => String(id)));
    const matches = (record: EtiquetaRecord, ids: Set<string>) =>
      ids.has(fieldText(record['SEUPEDIDO'])) || ids.has(fieldText(record['Número']));
    const approved: EtiquetaRecord[] = [];
    const approvedSearchText = new Map<EtiquetaRecord, string>();

    for (const record of records) {
      if (matches(record, repeated) || matches(record, missing)) continue;
      approved.push(record);
      approvedSearchText.set(
        record,
        [
          fieldText(record['Nome Cliente']),
          fieldText(record['Número']),
          fieldText(record['Origem']),
          fieldText(record['SEUPEDIDO']),
        ].join(' ').toLowerCase(),
      );
    }

    return {
      approved,
      approvedSearchText,
      repeatedCount: repeated.size,
      missingCount: missing.size,
    };
  }, [lastResult]);

  const approvedRecords = useMemo(() => {
    if (!deferredSearchQuery.trim()) return auditBuckets.approved;
    const q = deferredSearchQuery.toLowerCase();
    return auditBuckets.approved.filter(r =>
      auditBuckets.approvedSearchText.get(r)?.includes(q) ?? false,
    );
  }, [auditBuckets, deferredSearchQuery]);

  const recordsByOrderId = useMemo(() => {
    const map = new Map<string, EtiquetaRecord>();
    for (const record of (lastResult?.records ?? []) as EtiquetaRecord[]) {
      const key = String(record['SEUPEDIDO']);
      if (!map.has(key)) map.set(key, record);
    }
    return map;
  }, [lastResult]);

  // Limpar o lote encerra a conferência e devolve o banner ao layout.
  const handleClearLote = useCallback(() => {
    setLastResult(null);
    setPillTab("approved");
    setSearchTableQuery("");
    setLoteFileName(null);
    setStagedFile(null);
    setImportError(null);
    setSelectedRecordKey(null);
    closeWorkbench();
  }, [closeWorkbench]);

  // Cada vista da auditoria vira a grade da mesa, com as pendências já filtradas.
  const conferenceRows = useMemo<WorkbenchRow[]>(() => {
    if (!lastResult) return [];

    if (pillTab === "approved") {
      return approvedRecords.map((record, index) => {
        const printed = Number(record['has_etiquetas_log']) === 1;
        const channelStatus = fieldText(record['Mktp Envio']).trim();
        const pending = isUnexpectedStatus(record);
        return {
          id: `approved-${index}-${rawId(record['SEUPEDIDO'])}`,
          identifier: `Pedido ${rawId(record['Número'])}`,
          sourceLine: index + 2,
          previousValue: printed ? "Etiqueta impressa" : "Sem etiqueta",
          proposedValue: channelStatus || "status em branco",
          difference: null,
          reason: pending
            ? `Status no canal fora do esperado (${channelStatus || "em branco"}). Confira antes de imprimir.`
            : `Aprovado: pedido no ERP, sem repetição · ${fieldText(record['Origem']) || "canal não identificado"}.`,
          pending,
        };
      });
    }

    if (pillTab === "duplicates") {
      const duplicateIds = lastResult.duplicateIds ?? [];
      const recycledIds = lastResult.recycledIds ?? [];
      return [
        ...duplicateIds.map((id, index) => ({
          id: `duplicate-${index}-${id}`,
          identifier: `Pedido ${rawId(id)}`,
          sourceLine: index + 2,
          previousValue: "Planilha do lote",
          proposedValue: "Repetido",
          difference: null,
          reason: "O mesmo pedido aparece mais de uma vez na planilha enviada: a repetição é bloqueada.",
          pending: true,
        })),
        ...recycledIds.map((id, index) => ({
          id: `recycled-${index}-${id}`,
          identifier: `Pedido ${rawId(id)}`,
          sourceLine: duplicateIds.length + index + 2,
          previousValue: "Lote anterior",
          proposedValue: "Reciclado",
          difference: null,
          reason: "Etiqueta já havia sido gerada em data anterior: a repetição é bloqueada.",
          pending: true,
        })),
      ];
    }

    const missingIds = lastResult.missingIds ?? [];
    return missingIds.map((id, index) => ({
      id: `missing-${index}-${id}`,
      identifier: `Pedido ${rawId(id)}`,
      sourceLine: index + 2,
      previousValue: "Planilha do canal",
      proposedValue: "Fora do ERP",
      difference: null,
      reason: "Pedido não localizado no ERP nesta remessa: não entra na impressão.",
      pending: true,
    }));
  }, [approvedRecords, lastResult, pillTab]);

  const conferenceLabels: Record<typeof pillTab, string> = {
    approved: "Aproveitados",
    duplicates: "Duplicados / Reciclados",
    missing: "Ausentes no ERP",
  };

  const recordStats = useMemo(() => {
    const records = (lastResult?.records ?? []) as EtiquetaRecord[];
    let divergent = 0;
    let morning = 0;
    let afternoon = 0;
    for (const record of records) {
      if (isUnexpectedStatus(record)) divergent += 1;
      const bloco = fieldText(record['Bloco']).trim().toLowerCase();
      if (bloco.startsWith("manh")) morning += 1;
      else if (bloco.startsWith("tard")) afternoon += 1;
    }
    return {
      divergentCount: lastResult ? divergent : null,
      repeatedTotal: lastResult ? lastResult.duplicateIds.length + lastResult.recycledIds.length : null,
      blockCounts: { morning, afternoon },
    };
  }, [lastResult]);
  const { divergentCount, repeatedTotal, blockCounts } = recordStats;

  const stepFileSelected = Boolean(stagedFile);
  const matchPercent = lastResult
    ? Math.round((lastResult.totalRecords / Math.max(1, lastResult.totalUploaded)) * 100)
    : 0;
  const repeatedPercent = lastResult
    ? Math.round(((lastResult.duplicateIds.length + lastResult.recycledIds.length) / Math.max(1, lastResult.totalUploaded)) * 100)
    : 0;

  const approvedEntries = useMemo(
    () =>
      auditBuckets.approved.map((record, index) => ({
        key: recordSelectionKey(record, index),
        record,
      })),
    [auditBuckets.approved],
  );
  const approvedKeyByRecord = useMemo(
    () => new Map(approvedEntries.map((entry) => [entry.record, entry.key])),
    [approvedEntries],
  );
  const approvedEntryByKey = useMemo(
    () => new Map(approvedEntries.map((entry) => [entry.key, entry])),
    [approvedEntries],
  );
  const selectedRecord = useMemo(() => {
    if (!selectedRecordKey) return null;
    return approvedEntryByKey.get(selectedRecordKey)?.record ?? null;
  }, [approvedEntryByKey, selectedRecordKey]);

  const selectedChannel = selectedRecord ? describeChannel(selectedRecord['Origem']) : null;
  const selectedTracking = selectedRecord ? describeTrackingCode(selectedRecord) : null;
  const selectedPrinted = selectedRecord ? Number(selectedRecord['has_etiquetas_log']) === 1 : false;
  const selectedChannelStatus = selectedRecord ? fieldText(selectedRecord['Mktp Envio']).trim() : "";
  const selectedPendingStatus = selectedRecord ? isUnexpectedStatus(selectedRecord) : false;

  const importErrorBanner = importError ? (
    <div role="alert" className={lisalogStyles.errorAlert}>
      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
      <div className={lisalogStyles.errorBody}>
        <p className={lisalogStyles.errorTitle}>Validação não realizada.</p>
        <p>{importError}</p>
        <p className={lisalogStyles.errorFoot}>Nenhuma etiqueta foi baixada.</p>
      </div>
    </div>
  ) : null;

  const auditTabs: Array<{
    id: "approved" | "duplicates" | "missing";
    label: string;
    count: number;
  }> = [
    { id: "approved", label: "Aproveitados", count: auditBuckets.approved.length },
    { id: "duplicates", label: "Duplicados", count: auditBuckets.repeatedCount },
    { id: "missing", label: "Ausentes no ERP", count: auditBuckets.missingCount },
  ];

  return (
    <div
      className={styles.page}
      data-aurora-full-bleed="true"
      data-size={auroraScale.size}
      style={auroraScale.zoom !== 1 ? { zoom: auroraScale.zoom } : undefined}
    >
      {/* ── Banner Aurora full-bleed ── */}
      <header className={cn(styles.coast, styles.opsCoast)}>
        <div className={styles.coastVista} aria-hidden="true">
          <div style={{ backgroundImage: "url(/aurora/paisagens/operacoes-claro.svg)" }} />
          <div style={{ backgroundImage: "url(/aurora/paisagens/operacoes-escuro.svg)" }} />
        </div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <h1>Expedição e etiquetas</h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=operacoes"
              className={styles.teamButton}
              title="Conversar em #operacoes"
            >
              <Hash className="size-3.5 shrink-0" aria-hidden="true" />
              <span>operacoes</span>
            </Link>
          </div>

          <div className={styles.coastTools}>
            {lastResult && (
              <>
                <BareButton
                  type="button"
                  onClick={openWorkbench}
                  disabled={!lastResult.records?.length}
                  title="Abrir a Mesa de Planilhas em tela cheia (J/K navegam pelas pendências)"
                  className={styles.coastButton}
                >
                  <Maximize2 className="size-[15px]" aria-hidden="true" />
                  <span className="md:hidden">Tela cheia</span>
                  <span className="hidden md:inline">Conferir em tela cheia</span>
                </BareButton>
                <BareButton
                  type="button"
                  onClick={handleClearLote}
                  title="Limpar o lote auditado e devolver o banner"
                  className={styles.coastButton}
                >
                  <Trash2 className="size-[15px]" aria-hidden="true" />
                  <span>Limpar lote</span>
                </BareButton>
              </>
            )}
            <BareButton
              type="button"
              onClick={handleDownload}
              disabled={!lastResult?.records?.length || isDownloading}
              title={lastResult?.records?.length ? "Gerar planilha de etiquetas em Excel" : "Valide uma planilha para gerar as etiquetas"}
              className={cn(styles.coastButton, styles.coastButtonPrimary)}
            >
              {isDownloading ? <Spinner size="xs" variant="current" /> : <Download className="size-[15px]" aria-hidden="true" />}
              <span>Gerar etiquetas</span>
            </BareButton>
          </div>
        </div>
      </header>

      <div id="operacoes" className={styles.opsBody}>
        {/* ── Faixa de 4 KPIs editoriais ── */}
        <div className={lisalogStyles.kpiStrip} aria-label="Resumo do lote de etiquetas">
          <div className={lisalogStyles.kpiItem}>
            <span>Total pedidos</span>
            <strong>{lastResult?.totalRecords ?? "—"}</strong>
            <small>Registros identificados</small>
          </div>
          <div className={lisalogStyles.kpiItem}>
            <span>Repetidos</span>
            <strong>{repeatedTotal ?? "—"}</strong>
            <small>Duplicados ou reciclados</small>
          </div>
          <div className={lisalogStyles.kpiItem}>
            <span>Divergentes</span>
            <strong>{divergentCount ?? "—"}</strong>
            <small>Status fora do esperado</small>
          </div>
          <div className={lisalogStyles.kpiItem}>
            <span>Não no ERP</span>
            <strong>{lastResult?.missingIds.length ?? "—"}</strong>
            <small>Pedidos não encontrados</small>
          </div>
        </div>

        {/* Seletor de arquivo único: usado pelo dropzone e pelo botão "Trocar planilha". */}
        <input
          ref={inputRef}
          type="file"
          accept={ETIQUETAS_IMPORT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleFile(e.target.files[0]);
            e.target.value = "";
          }}
        />

        {/* ── Área operacional: dois estados claros ── */}
        {!lastResult ? (
          <div className={lisalogStyles.setupGrid}>
            {/* Esquerda: upload editorial */}
            <section className={lisalogStyles.uploadPanel} aria-label="Selecionar planilha de envio">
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
                    event.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                className={cn(
                  lisalogStyles.dropzone,
                  isDragOver && lisalogStyles.dropzoneActive,
                  isExporting && lisalogStyles.dropzoneBusy,
                )}
              >
                <div className={lisalogStyles.dropzoneIcon}>
                  {isExporting ? (
                    <Spinner size="md" variant="primary" />
                  ) : (
                    <UploadCloud className="size-5" aria-hidden="true" />
                  )}
                </div>

                <p className={lisalogStyles.dropzoneTitle}>
                  {isExporting
                    ? "Validando planilha..."
                    : isDragOver
                      ? "Solte o arquivo da planilha"
                      : stagedFile
                        ? "Trocar a planilha selecionada"
                        : "Selecionar planilha de envio"}
                </p>
                <p className={lisalogStyles.dropzoneText}>
                  Escolher o arquivo não envia nada. Formatos aceitos: .xlsx, .xls ou .csv.
                </p>
              </div>

              {stagedFile ? (
                <div className={lisalogStyles.fileCard}>
                  <div className={lisalogStyles.fileRow}>
                    <div className={lisalogStyles.fileMeta}>
                      <FileSpreadsheet className={lisalogStyles.fileIcon} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className={lisalogStyles.fileName} title={stagedFile.name}>
                          {stagedFile.name}
                        </p>
                        <p className={lisalogStyles.fileSub}>
                          {formatImportFileSize(stagedFile.size)} · {fileExtension(stagedFile.name).replace(".", "").toUpperCase() || "formato desconhecido"} · nada foi validado ainda
                        </p>
                      </div>
                    </div>
                    <div className={lisalogStyles.fileActions}>
                      <button
                        type="button"
                        className={lisalogStyles.primaryAction}
                        onClick={handleValidateStagedFile}
                        disabled={isExporting}
                      >
                        {isExporting ? <Spinner size="xs" variant="current" /> : <ShieldCheck className="size-3.5" aria-hidden="true" />}
                        {isExporting ? "Validando..." : "Validar planilha"}
                      </button>
                      <button
                        type="button"
                        className={lisalogStyles.ghostAction}
                        onClick={() => {
                          setStagedFile(null);
                          setImportError(null);
                        }}
                        disabled={isExporting}
                      >
                        Remover
                      </button>
                    </div>
                  </div>

                  {duplicateNotice && (
                    <p className={lisalogStyles.notice}>
                      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>{duplicateNotice}</span>
                    </p>
                  )}

                  <p className={lisalogStyles.helperText}>
                    Validar consulta o ERP e registra esta remessa no controle de etiquetas geradas do servidor.
                    Nenhum pedido é alterado no ERP nesta etapa.
                  </p>
                </div>
              ) : (
                <p className={lisalogStyles.helperText}>
                  Selecione a planilha do canal. Ela fica apenas preparada até você clicar em “Validar planilha”.
                </p>
              )}

              {importErrorBanner}
            </section>

            {/* Direita: Como funciona, sem caixa pesada */}
            <aside className={lisalogStyles.guidePanel} aria-labelledby="lisalog-guide-title">
              <div>
                <h2 id="lisalog-guide-title" className={lisalogStyles.sideTitle}>Como funciona</h2>
                <p className={lisalogStyles.guideSub}>
                  Da exportação do canal ao Excel de etiquetas, em três passos.
                </p>
              </div>

              <ol className={lisalogStyles.guideList} aria-label="Etapas de validação e geração de etiquetas">
                <li className={cn(lisalogStyles.guideStep, stepFileSelected && lisalogStyles.guideStepDone)}>
                  <span className={lisalogStyles.guideNum} aria-hidden="true">
                    {stepFileSelected ? <CheckCircle2 className="size-3.5" /> : "1"}
                  </span>
                  <div className="min-w-0">
                    <h3 className={lisalogStyles.guideStepTitle}>Exporte a planilha do canal</h3>
                    <p className={lisalogStyles.guideStepText}>
                      Baixe a planilha de envios da Shopee, Mercado Livre ou TikTok.
                    </p>
                  </div>
                </li>

                <li className={cn(lisalogStyles.guideStep, stepFileSelected && lisalogStyles.guideStepActive)}>
                  <span className={lisalogStyles.guideNum} aria-hidden="true">2</span>
                  <div className="min-w-0">
                    <h3 className={lisalogStyles.guideStepTitle}>Selecione e valide</h3>
                    <p className={lisalogStyles.guideStepText}>
                      A validação cruza com o ERP e registra a remessa, sem alterar pedidos.
                    </p>
                  </div>
                </li>

                <li className={lisalogStyles.guideStep}>
                  <span className={lisalogStyles.guideNum} aria-hidden="true">3</span>
                  <div className="min-w-0">
                    <h3 className={lisalogStyles.guideStepTitle}>Baixe as etiquetas</h3>
                    <p className={lisalogStyles.guideStepText}>
                      O Excel é gerado localmente com cores e legendas, sem novo envio.
                    </p>
                  </div>
                </li>
              </ol>
            </aside>
          </div>
        ) : (
          <div className={lisalogStyles.workspace}>
            <main className={lisalogStyles.mainColumn}>
              {importErrorBanner}

              {/* ── Abas editoriais + tabela editorial ── */}
              <section className={lisalogStyles.results} aria-label="Registros validados do lote">
            <div className={lisalogStyles.resultsBar}>
              <div
                role="tablist"
                aria-label="Abas da auditoria de etiquetas"
                className={lisalogStyles.tabs}
              >
                {auditTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={pillTab === tab.id}
                    onClick={() => setPillTab(tab.id)}
                    className={cn(lisalogStyles.tab, pillTab === tab.id && lisalogStyles.tabActive)}
                  >
                    <span>{tab.label}</span>
                    <span className={lisalogStyles.tabCount}>{tab.count}</span>
                  </button>
                ))}
              </div>

              {pillTab === "approved" && (
                <div className={lisalogStyles.searchWrap}>
                  <Search className={lisalogStyles.searchIcon} aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Filtrar por cliente, pedido ou canal..."
                    value={searchTableQuery}
                    onChange={(e) => setSearchTableQuery(e.target.value)}
                    className={lisalogStyles.searchInput}
                    aria-label="Filtrar pedidos da auditoria"
                  />
                  {searchTableQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchTableQuery("")}
                      aria-label="Limpar busca da auditoria"
                      className={lisalogStyles.searchClear}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className={lisalogStyles.tableScroll}>
              {/* 1. Aproveitados */}
              {pillTab === "approved" && (
                approvedRecords.length === 0 ? (
                  <div className={lisalogStyles.emptyWrap}>
                    <EmptyState
                      size="sm"
                      icon={<CheckCircle2 className={lisalogStyles.emptyIcon} />}
                      title="Nenhum pedido aproveitado"
                      description="Todos os pedidos da planilha estão repetidos/reciclados ou ausentes no ERP — confira as outras abas."
                    />
                  </div>
                ) : (
                  <table className={cn(lisalogStyles.table, lisalogStyles.tableApproved)}>
                    <caption className="sr-only">Pedidos aproveitados na remessa validada</caption>
                    <thead>
                      <tr>
                        <th scope="col">Pedido</th>
                        <th scope="col">Cliente</th>
                        <th scope="col">Canal</th>
                        <th scope="col">Bloco</th>
                        <th scope="col">Impresso</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {approvedRecords.map((row, idx) => {
                        const channel = describeChannel(row.Origem);
                        const printed = Number(row['has_etiquetas_log']) === 1;
                        const pendingStatus = isUnexpectedStatus(row);
                        const channelStatus = fieldText(row['Mktp Envio']).trim();
                        const selectionKey = approvedKeyByRecord.get(row) ?? recordSelectionKey(row, idx);
                        const isSelected = selectionKey === selectedRecordKey;

                        return (
                          <tr
                            key={selectionKey}
                            className={cn(
                              lisalogStyles.clickableRow,
                              isSelected && lisalogStyles.rowSelected,
                            )}
                            tabIndex={0}
                            aria-selected={isSelected}
                            onClick={() => setSelectedRecordKey(selectionKey)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                setSelectedRecordKey(selectionKey);
                              }
                            }}
                          >
                            <td
                              className={lisalogStyles.numCell}
                              title={`ID do pedido no canal: ${rawId(row['SEUPEDIDO'])}`}
                            >
                              {rawId(row.Número)}
                            </td>
                            <td
                              className={lisalogStyles.clientCell}
                              title={fieldText(row['Nome Cliente'])}
                            >
                              {formatClientName(row['Nome Cliente'])}
                            </td>
                            <td>
                              <span className={cn(lisalogStyles.channel, CHANNEL_TONE_CLASS[channel.tone])}>
                                <span className={lisalogStyles.channelDot} aria-hidden="true" />
                                {channel.label}
                              </span>
                            </td>
                            <td>
                              <span className={lisalogStyles.blockCell}>{rawId(row.Bloco)}</span>
                            </td>
                            <td>
                              {printed ? (
                                <span className={lisalogStyles.printedYes}>Sim</span>
                              ) : (
                                <span className={lisalogStyles.printedNo}>Não</span>
                              )}
                            </td>
                            <td>
                              {pendingStatus ? (
                                <span
                                  className={lisalogStyles.statusWarn}
                                  title={`Status no canal: ${channelStatus || 'em branco'}`}
                                >
                                  <span className={lisalogStyles.statusDotWarn} aria-hidden="true" />
                                  Verificar status
                                </span>
                              ) : (
                                <span
                                  className={lisalogStyles.statusOk}
                                  title={`Status no canal: ${channelStatus || 'em branco'}`}
                                >
                                  <span className={lisalogStyles.statusDotOk} aria-hidden="true" />
                                  OK
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              )}

              {/* 2. Duplicados / Reciclados */}
              {pillTab === "duplicates" && (() => {
                const { duplicateIds, recycledIds } = lastResult;

                if (duplicateIds.length === 0 && recycledIds.length === 0) {
                  return (
                    <div className={lisalogStyles.emptyWrap}>
                      <EmptyState
                        size="sm"
                        icon={<CheckCircle2 className={lisalogStyles.emptyIcon} />}
                        title="Nenhum pedido duplicado ou reciclado"
                        description="A remessa analisada não contém etiquetas repetidas nesta ou em remessas anteriores."
                      />
                    </div>
                  );
                }

                return (
                  <table className={cn(lisalogStyles.table, lisalogStyles.tableTwo)}>
                    <caption className="sr-only">Pedidos duplicados ou reciclados na remessa</caption>
                    <thead>
                      <tr>
                        <th scope="col">Tipo de Repetição</th>
                        <th scope="col">Identificador / Descrição do Pedido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {duplicateIds.map((id, idx) => {
                        const record = recordsByOrderId.get(String(id));
                        const shortId = record ? record['Número'] : id;
                        return (
                          <tr key={`dup-${idx}`}>
                            <td>
                              <span className={cn(lisalogStyles.typePill, lisalogStyles.typeWarn)}>
                                <span className={lisalogStyles.statusDotWarn} aria-hidden="true" />
                                Planilha Duplicada
                              </span>
                            </td>
                            <td className={lisalogStyles.wrapCell}>
                              <span className={lisalogStyles.idPrimary}>Pedido #{rawId(shortId)}</span>
                              <span className={lisalogStyles.idDetail}>
                                ID: <span className={lisalogStyles.mono}>{rawId(id)}</span> — aparece mais de uma vez na planilha enviada.
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                      {recycledIds.map((id, idx) => {
                        const record = recordsByOrderId.get(String(id));
                        const shortId = record ? record['Número'] : id;
                        return (
                          <tr key={`rec-${idx}`}>
                            <td>
                              <span className={cn(lisalogStyles.typePill, lisalogStyles.typePurple)}>
                                Etiqueta Reciclada
                              </span>
                            </td>
                            <td className={lisalogStyles.wrapCell}>
                              <span className={lisalogStyles.idPrimary}>Pedido #{rawId(shortId)}</span>
                              <span className={lisalogStyles.idDetail}>
                                ID: <span className={lisalogStyles.mono}>{rawId(id)}</span> — etiqueta já havia sido gerada em data anterior.
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                );
              })()}

              {/* 3. Ausentes no ERP */}
              {pillTab === "missing" && (() => {
                if (lastResult.missingIds.length === 0) {
                  return (
                    <div className={lisalogStyles.emptyWrap}>
                      <EmptyState
                        size="sm"
                        icon={<CheckCircle2 className={lisalogStyles.emptyIcon} />}
                        title="Nenhum pedido ausente no ERP"
                        description="Todos os pedidos da planilha foram localizados no ERP."
                      />
                    </div>
                  );
                }

                return (
                  <table className={cn(lisalogStyles.table, lisalogStyles.tableThree)}>
                    <caption className="sr-only">Pedidos ausentes no ERP nesta remessa</caption>
                    <thead>
                      <tr>
                        <th scope="col">Situação</th>
                        <th scope="col">Sincronização</th>
                        <th scope="col">Identificador do Pedido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lastResult.missingIds.map((id, idx) => (
                        <tr key={`gap-${idx}`}>
                          <td>
                            <span className={cn(lisalogStyles.typePill, lisalogStyles.typeWarn)}>
                              <span className={lisalogStyles.statusDotWarn} aria-hidden="true" />
                              Não encontrado
                            </span>
                          </td>
                          <td>
                            <span className={lisalogStyles.statusWarn}>
                              <span className={lisalogStyles.statusDotWarn} aria-hidden="true" />
                              Não sincronizado
                            </span>
                          </td>
                          <td className={lisalogStyles.wrapCell}>
                            <span
                              className={cn(lisalogStyles.idPrimary, lisalogStyles.mono)}
                              title="Identificador original, com zeros à esquerda preservados"
                            >
                              {rawId(id)}
                            </span>
                            <span className={lisalogStyles.idDetail}>
                              Pedido não localizado no ERP nesta remessa.
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}
            </div>
              </section>
            </main>

            <aside className={lisalogStyles.sidePanel} aria-label="Resumo do lote e pedido selecionado">
              <section className={lisalogStyles.sideSection} aria-label="Remessa validada">
                <div className={lisalogStyles.sideHead}>
                  <h2 className={lisalogStyles.sideTitle}>Remessa validada</h2>
                  <span
                    className={lisalogStyles.remessaPill}
                    title="Limpar o lote não desfaz este registro no servidor."
                  >
                    Registrada
                  </span>
                </div>

                <div className={lisalogStyles.batchFile}>
                  <FileSpreadsheet className={lisalogStyles.fileIcon} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className={lisalogStyles.batchFileName} title={loteFileName ?? undefined}>
                      {loteFileName ?? "Lote validado"}
                    </p>
                    <p className={lisalogStyles.batchFileCount}>
                      {lastResult.totalRecords} registros validados
                    </p>
                  </div>
                </div>

                <div className={lisalogStyles.metricsStack}>
                  <div className={lisalogStyles.metric}>
                    <div className={lisalogStyles.metricHead}>
                      <span>Match no ERP</span>
                      <strong>{matchPercent}%</strong>
                    </div>
                    <div className={lisalogStyles.metricTrack} aria-hidden="true">
                      <div
                        className={lisalogStyles.metricFillMatch}
                        style={{ width: `${matchPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className={lisalogStyles.metric}>
                    <div className={lisalogStyles.metricHead}>
                      <span>Repetidos</span>
                      <strong>{repeatedPercent}%</strong>
                    </div>
                    <div className={lisalogStyles.metricTrack} aria-hidden="true">
                      <div
                        className={lisalogStyles.metricFillRepeat}
                        style={{ width: `${repeatedPercent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <p className={lisalogStyles.blockCounts} aria-label="Distribuição por bloco">
                  <span>
                    Manhã <strong>{blockCounts.morning}</strong>
                  </span>
                  <i aria-hidden="true" />
                  <span>
                    Tarde <strong>{blockCounts.afternoon}</strong>
                  </span>
                </p>

                <div className={lisalogStyles.sideActions}>
                  <button
                    type="button"
                    className={lisalogStyles.primaryAction}
                    disabled={isDownloading || !lastResult.records?.length}
                    onClick={handleDownload}
                  >
                    {isDownloading ? (
                      <Spinner size="xs" variant="current" />
                    ) : (
                      <Download className="size-3.5" aria-hidden="true" />
                    )}
                    <span>Baixar etiquetas (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    className={lisalogStyles.sideLink}
                    onClick={() => inputRef.current?.click()}
                    disabled={isExporting}
                    title="Selecionar outra planilha de envio"
                  >
                    <UploadCloud className="size-3.5" aria-hidden="true" />
                    <span>Trocar planilha</span>
                  </button>
                </div>
              </section>

              <section
                className={cn(lisalogStyles.sideSection, lisalogStyles.sideSelected)}
                aria-label="Pedido selecionado"
              >
                <h2 className={lisalogStyles.sideTitle}>Pedido selecionado</h2>

                {selectedRecord ? (
                  <dl key={selectedRecordKey ?? undefined} className={lisalogStyles.detailList}>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Número</dt>
                      <dd title={`ID do pedido no canal: ${rawId(selectedRecord['SEUPEDIDO'])}`}>
                        {rawId(selectedRecord['Número'])}
                      </dd>
                    </div>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Cliente</dt>
                      <dd
                        className={lisalogStyles.detailClient}
                        title={fieldText(selectedRecord['Nome Cliente'])}
                      >
                        {formatClientName(selectedRecord['Nome Cliente'])}
                      </dd>
                    </div>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Canal</dt>
                      <dd>
                        <span
                          className={cn(
                            lisalogStyles.channel,
                            selectedChannel ? CHANNEL_TONE_CLASS[selectedChannel.tone] : undefined,
                          )}
                        >
                          <span className={lisalogStyles.channelDot} aria-hidden="true" />
                          {selectedChannel?.label ?? "—"}
                        </span>
                      </dd>
                    </div>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Bloco</dt>
                      <dd>{rawId(selectedRecord['Bloco'])}</dd>
                    </div>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Impresso</dt>
                      <dd>
                        {selectedPrinted ? (
                          <span className={lisalogStyles.printedYes}>Sim</span>
                        ) : (
                          <span className={lisalogStyles.printedNo}>Não</span>
                        )}
                      </dd>
                    </div>
                    <div className={lisalogStyles.detailRow}>
                      <dt>Status no canal</dt>
                      <dd>
                        <span
                          className={
                            selectedPendingStatus ? lisalogStyles.statusWarn : lisalogStyles.statusOk
                          }
                        >
                          <span
                            className={
                              selectedPendingStatus
                                ? lisalogStyles.statusDotWarn
                                : lisalogStyles.statusDotOk
                            }
                            aria-hidden="true"
                          />
                          {selectedChannelStatus || "em branco"}
                        </span>
                      </dd>
                    </div>
                    {selectedTracking && (
                      <div className={lisalogStyles.detailRow}>
                        <dt>Código de rastreio</dt>
                        <dd className={lisalogStyles.mono} title={selectedTracking}>
                          {selectedTracking}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className={lisalogStyles.detailHint}>
                    Clique em um pedido da lista para ver os detalhes.
                  </p>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>

      <SpreadsheetWorkbench
        open={isWorkbenchOpen}
        onClose={closeWorkbench}
        stage={isDownloading ? "applying" : "preview"}
        stageMessage={
          isDownloading
            ? "Gerando o XLSX neste dispositivo. Nenhuma nova gravação é enviada ao servidor."
            : "Conferência do resultado. A validação já registrou a remessa no controle de etiquetas geradas; “Gerar etiquetas” apenas monta o XLSX local."
        }
        title={`Auditoria de etiquetas · ${conferenceLabels[pillTab]}`}
        subtitle={`${lastResult?.totalRecords ?? 0} registro(s) no lote · ${auditBuckets.approved.length} aproveitado(s) · ${auditBuckets.repeatedCount} repetido(s) · ${auditBuckets.missingCount} ausente(s)`}
        context={[
          conferenceLabels[pillTab],
          `${conferenceRows.length} linha(s) nesta vista`,
          `${lastResult?.totalUploaded ?? 0} linha(s) na planilha`,
        ]}
        rows={conferenceRows}
        onlyPendingDefault={false}
        fileName={loteFileName ?? undefined}
        bannerCollapsed={bannerCollapsed}
        onRestoreBanner={toggleBanner}
        canConfirm={Boolean(lastResult?.records?.length)}
        permissionReason="Valide uma planilha de envio para liberar a geração das etiquetas."
        confirmLabel="Gerar etiquetas"
        onConfirm={handleDownload}
        summary={
          <p className="text-muted-foreground">
            {conferenceRows.length} linha(s) em {conferenceLabels[pillTab].toLowerCase()} · a mesa segue a
            vista escolhida na auditoria, e a geração usa os mesmos registros validados.
          </p>
        }
      />
    </div>
  );
}
