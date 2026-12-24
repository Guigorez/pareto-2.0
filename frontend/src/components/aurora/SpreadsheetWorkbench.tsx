"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  FileSpreadsheet,
  HardDrive,
  ListFilter,
  Loader2,
  Lock,
  MessageSquare,
  PanelLeftOpen,
  Server,
  Upload,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { AURORA_EASE } from "./AuroraMotion";
import "./aurora-tokens.css";

/**
 * Etapas explícitas da Mesa de Planilhas.
 *
 * `local_reading` é leitura no dispositivo: nada foi transmitido.
 * `server_stored` é o arquivo já persistido no servidor.
 * Nunca misture as duas mensagens — o usuário precisa saber onde o arquivo está.
 */
export type WorkbenchStage =
  | "idle"
  | "local_reading"
  | "server_stored"
  | "preview"
  | "applying"
  | "applied"
  | "unconfirmed";

export interface WorkbenchRow {
  /** Identidade estável da linha entre recálculos de prévia. */
  id: string;
  /** Código, SKU ou etiqueta. Renderizado como texto, nunca como número. */
  identifier: string;
  /** Número da linha na planilha de origem, quando disponível. */
  sourceLine?: number | string | null;
  /** Valor atual no domínio. Preservado exatamente como texto. */
  previousValue: string;
  /** Valor proposto pela planilha. Preservado exatamente como texto. */
  proposedValue: string;
  /** Diferença já calculada pela fonte. Exibida sem reinterpretação. */
  difference?: string | null;
  /** Motivo/diagnóstico da mudança. */
  reason?: string | null;
  /** Quando omitido, a pendência é derivada da comparação texto a texto. */
  pending?: boolean;
  status?: "pending" | "unchanged" | "applied" | "error" | "ignored";
}

export type WorkbenchDirection = "next" | "prev";

export type ConfirmBlockReason = "applying" | "stage" | "permission";

export interface ConfirmGate {
  enabled: boolean;
  reason?: ConfirmBlockReason;
}

export interface SpreadsheetWorkbenchProps {
  open: boolean;
  onClose: () => void;
  stage: WorkbenchStage;
  title: string;
  /** Contexto que precisa estar visível antes de transmitir. */
  context?: ReadonlyArray<string>;
  subtitle?: string;
  /** Substitui a mensagem padrão da etapa quando o fluxo tem efeito próprio. */
  stageMessage?: string;
  multiple?: boolean;
  accept?: string;
  onFilesSelected?: (files: File[]) => void;
  /** Nome do arquivo em leitura local ou já armazenado no servidor. */
  fileName?: string;
  /** Identificador do lote devolvido pelo servidor. */
  serverBatchId?: string;
  rows?: readonly WorkbenchRow[];
  /** "Só pendências" começa ligado por padrão. */
  onlyPendingDefault?: boolean;
  summary?: ReactNode;
  canConfirm?: boolean;
  permissionReason?: string;
  confirmLabel?: string;
  onConfirm?: () => void;
  /** Consulta segura do lote após queda de conexão (etapa `unconfirmed`). */
  onRecheckResult?: () => void;
  renderRowAction?: (row: WorkbenchRow, index: number) => ReactNode;
  bannerCollapsed?: boolean;
  chatCollapsed?: boolean;
  onRestoreBanner?: () => void;
  onRestoreChat?: () => void;
}

const STAGE_RAIL = [
  { id: "idle", label: "Seleção" },
  { id: "local_reading", label: "Leitura local" },
  { id: "server_stored", label: "Arquivo no servidor" },
  { id: "preview", label: "Prévia" },
  { id: "applying", label: "Aplicação" },
  { id: "applied", label: "Resultado" },
] as const;

const STAGE_INDEX: Record<WorkbenchStage, number> = {
  idle: 0,
  local_reading: 1,
  server_stored: 2,
  preview: 3,
  applying: 4,
  applied: 5,
  unconfirmed: 5,
};

type StageTone = "violet" | "green" | "amber";

function describeStage(stage: WorkbenchStage): { tone: StageTone; message: string } {
  switch (stage) {
    case "local_reading":
      return {
        tone: "violet",
        message: "Leitura local em andamento. O arquivo ainda não foi enviado ao servidor.",
      };
    case "server_stored":
      return {
        tone: "green",
        message: "Arquivo recebido e armazenado no servidor. A conferência ainda não foi carregada.",
      };
    case "preview":
      return {
        tone: "violet",
        message: "Prévia para conferência. Nada foi aplicado ao domínio até você confirmar.",
      };
    case "applying":
      return {
        tone: "violet",
        message: "Aplicando o lote confirmado. Aguarde o retorno do servidor.",
      };
    case "applied":
      return {
        tone: "green",
        message: "Lote aplicado e confirmado pelo servidor.",
      };
    case "unconfirmed":
      return {
        tone: "amber",
        message: "Resultado ainda não confirmado. Consulte o lote antes de reenviar.",
      };
    case "idle":
    default:
      return {
        tone: "violet",
        message: "Escolha a planilha para começar. Leitura local e envio ao servidor aparecem em etapas separadas.",
      };
  }
}

/** Uma linha é pendência quando a fonte não disse o contrário e os textos divergem. */
export function isPendingRow(row: WorkbenchRow): boolean {
  if (typeof row.pending === "boolean") return row.pending;
  if (row.status === "pending" || row.status === "error") return true;
  if (row.status === "unchanged" || row.status === "ignored") return false;
  return row.previousValue !== row.proposedValue;
}

export function countPendingRows(rows: readonly WorkbenchRow[]): number {
  return rows.reduce((total, row) => (isPendingRow(row) ? total + 1 : total), 0);
}

export function filterWorkbenchRows(
  rows: readonly WorkbenchRow[],
  onlyPending: boolean,
): WorkbenchRow[] {
  return onlyPending ? rows.filter(isPendingRow) : [...rows];
}

/**
 * Próxima/anterior pendência, com retorno circular.
 * Ignora as linhas já iguais mesmo quando o filtro está desligado.
 */
export function nextPendingRowId(
  rows: readonly WorkbenchRow[],
  activeRowId: string | null,
  direction: WorkbenchDirection,
): string | null {
  const pending = rows.filter(isPendingRow);
  if (pending.length === 0) return null;

  const currentIndex = activeRowId ? pending.findIndex((row) => row.id === activeRowId) : -1;
  if (currentIndex === -1) {
    return direction === "next" ? pending[0].id : pending[pending.length - 1].id;
  }

  const offset = direction === "next" ? 1 : -1;
  const nextIndex = (currentIndex + offset + pending.length) % pending.length;
  return pending[nextIndex].id;
}

/**
 * A confirmação só existe em `preview` e apenas para quem pode aplicar.
 * `canConfirm === false` nunca pode ser contornado por atalho ou clique.
 */
export function evaluateConfirmGate(input: {
  stage: WorkbenchStage;
  canConfirm: boolean;
  applying?: boolean;
}): ConfirmGate {
  if (input.applying || input.stage === "applying") return { enabled: false, reason: "applying" };
  if (input.stage !== "preview") return { enabled: false, reason: "stage" };
  if (!input.canConfirm) return { enabled: false, reason: "permission" };
  return { enabled: true };
}

/** Executa a confirmação somente se o portão permitir. Retorna se disparou. */
export function runWorkbenchConfirm(input: {
  stage: WorkbenchStage;
  canConfirm: boolean;
  applying?: boolean;
  onConfirm?: () => void;
}): boolean {
  if (!evaluateConfirmGate(input).enabled) return false;
  input.onConfirm?.();
  return true;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

const TONE_CLASS: Record<StageTone, string> = {
  violet:
    "border-[color-mix(in_srgb,var(--aurora-purple)_28%,transparent)] bg-[color-mix(in_srgb,var(--aurora-purple)_9%,transparent)] text-[var(--aurora-ink)]",
  green:
    "border-[color-mix(in_srgb,var(--aurora-green)_32%,transparent)] bg-[color-mix(in_srgb,var(--aurora-green)_10%,transparent)] text-[var(--aurora-ink)]",
  amber:
    "border-[color-mix(in_srgb,#c07a1a_35%,transparent)] bg-[color-mix(in_srgb,#c07a1a_10%,transparent)] text-[var(--aurora-ink)]",
};

const TONE_ICON_CLASS: Record<StageTone, string> = {
  violet: "text-[var(--aurora-purple)]",
  green: "text-[var(--aurora-green)]",
  amber: "text-[#a9680f] dark:text-[#ffcf7a]",
};

function StageIcon({ tone, stage }: { tone: StageTone; stage: WorkbenchStage }) {
  if (tone === "amber") return <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (stage === "applying") return <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />;
  if (stage === "server_stored" || stage === "applied")
    return <Server className="h-4 w-4 shrink-0" aria-hidden="true" />;
  if (stage === "local_reading") return <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />;
  return <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

function formatSourceLine(sourceLine: WorkbenchRow["sourceLine"]): string {
  if (sourceLine === null || sourceLine === undefined || sourceLine === "") return "—";
  return String(sourceLine);
}

function differenceTone(difference: string | null | undefined): string {
  if (!difference) return "text-[var(--aurora-muted)]";
  if (difference.trim().startsWith("-")) return "text-[#b1455c] dark:text-[#ff9fb1]";
  if (difference.trim().startsWith("+")) return "text-[var(--aurora-green)]";
  return "text-[var(--aurora-ink)]";
}

export function SpreadsheetWorkbench({
  open,
  onClose,
  stage,
  title,
  context = [],
  subtitle,
  stageMessage,
  multiple = false,
  accept = ".csv,.xlsx,.xls",
  onFilesSelected,
  fileName,
  serverBatchId,
  rows = [],
  onlyPendingDefault = true,
  summary,
  canConfirm = false,
  permissionReason,
  confirmLabel = "Confirmar",
  onConfirm,
  onRecheckResult,
  renderRowAction,
  bannerCollapsed = false,
  chatCollapsed = false,
  onRestoreBanner,
  onRestoreChat,
}: SpreadsheetWorkbenchProps) {
  const reduced = useReducedMotion();
  const titleId = useId();
  const fileInputId = useId();
  const panelRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const [onlyPending, setOnlyPending] = useState(onlyPendingDefault);
  const [isDragging, setIsDragging] = useState(false);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);

  const pendingCount = useMemo(() => countPendingRows(rows), [rows]);
  const visibleRows = useMemo(() => filterWorkbenchRows(rows, onlyPending), [rows, onlyPending]);
  const gate = evaluateConfirmGate({ stage, canConfirm });
  const baseStageCopy = describeStage(stage);
  const stageCopy = stageMessage ? { ...baseStageCopy, message: stageMessage } : baseStageCopy;
  const stageIndex = STAGE_INDEX[stage];
  const showDropzone = stage === "idle" || stage === "local_reading";
  const showSessionBar = !showDropzone;
  const dropzoneDisabled = stage === "local_reading" || stage === "applying";

  const activePendingPosition = useMemo(() => {
    if (!activeRowId) return 0;
    const pending = rows.filter(isPendingRow);
    const index = pending.findIndex((row) => row.id === activeRowId);
    return index === -1 ? 0 : index + 1;
  }, [activeRowId, rows]);

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0 || !onFilesSelected) return;
      const selected = Array.from(fileList);
      onFilesSelected(multiple ? selected : selected.slice(0, 1));
    },
    [multiple, onFilesSelected],
  );

  const handleDrop = useCallback(
    (event: DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      setIsDragging(false);
      if (dropzoneDisabled) return;
      handleFiles(event.dataTransfer.files);
    },
    [dropzoneDisabled, handleFiles],
  );

  const handleConfirm = useCallback(() => {
    runWorkbenchConfirm({ stage, canConfirm, onConfirm });
  }, [canConfirm, onConfirm, stage]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      const direction: WorkbenchDirection | null =
        event.key === "j" || event.key === "J"
          ? "next"
          : event.key === "k" || event.key === "K"
            ? "prev"
            : null;
      if (!direction) return;

      const nextId = nextPendingRowId(rows, activeRowId, direction);
      if (!nextId) return;
      event.preventDefault();
      setActiveRowId(nextId);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeRowId, onClose, open, rows]);

  useEffect(() => {
    if (!activeRowId) return;
    const node = rowRefs.current.get(activeRowId);
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest" });
    }
  }, [activeRowId]);

  const panelInitial = reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.97 };
  const panelAnimate = reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 };
  const panelExit = reduced
    ? { opacity: 0, transition: { duration: 0 } }
    : {
        opacity: 0,
        y: 14,
        scale: 0.98,
        transition: { duration: 0.22, ease: AURORA_EASE },
      };
  const panelTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 360, damping: 34, mass: 0.9 };
  const swapTransition = reduced
    ? { duration: 0 }
    : { duration: 0.22, ease: AURORA_EASE };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex" role="presentation">
          <motion.div
            aria-hidden="true"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: reduced ? 0 : 0.24,
              ease: AURORA_EASE,
            }}
            style={{ background: "color-mix(in srgb, var(--aurora-edge, #191725) 48%, transparent)" }}
          />

          <motion.section
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-keyshortcuts="j k Escape"
            tabIndex={-1}
            data-workbench-stage={stage}
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            transition={panelTransition}
            className="relative z-10 m-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] border shadow-[0_30px_80px_-30px_rgba(23,18,40,0.55)] outline-none sm:m-4 lg:m-6"
            style={{
              background: "var(--aurora-canvas)",
              color: "var(--aurora-ink)",
              borderColor: "var(--aurora-line)",
            }}
          >
            <header
              className="shrink-0 border-b px-4 pb-3 pt-4 sm:px-5"
              style={{
                borderColor: "var(--aurora-line)",
                background:
                  "linear-gradient(180deg, color-mix(in srgb, var(--aurora-purple) 8%, var(--aurora-canvas)), var(--aurora-canvas))",
              }}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--aurora-muted)]">
                    Mesa de planilhas
                  </p>
                  <h2 id={titleId} className="mt-1 truncate text-lg font-semibold sm:text-xl">
                    {title}
                  </h2>
                  {subtitle ? (
                    <p className="mt-0.5 truncate text-xs text-[var(--aurora-muted)]">{subtitle}</p>
                  ) : null}

                  {context.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Contexto do lote">
                      {context.map((item) => (
                        <span
                          key={item}
                          className="inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            borderColor: "var(--aurora-line)",
                            background: "var(--aurora-neutral)",
                            color: "var(--aurora-ink)",
                          }}
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar mesa de planilhas"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[var(--aurora-muted)] transition-[color,background-color,border-color,transform] duration-200 ease-out hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]"
                  style={{ borderColor: "var(--aurora-line)" }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {bannerCollapsed || chatCollapsed ? (
                <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Áreas recolhidas">
                  {bannerCollapsed ? (
                    <button
                      type="button"
                      onClick={onRestoreBanner}
                      disabled={!onRestoreBanner}
                      data-workbench-pill="banner"
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--aurora-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-50"
                      style={{
                        borderColor: "color-mix(in srgb, var(--aurora-purple) 32%, transparent)",
                        color: "var(--aurora-purple)",
                      }}
                    >
                      <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      Banner recolhido · reabrir
                    </button>
                  ) : null}
                  {chatCollapsed ? (
                    <button
                      type="button"
                      onClick={onRestoreChat}
                      disabled={!onRestoreChat}
                      data-workbench-pill="chat"
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--aurora-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] disabled:cursor-not-allowed disabled:opacity-50"
                      style={{
                        borderColor: "color-mix(in srgb, var(--aurora-purple) 32%, transparent)",
                        color: "var(--aurora-purple)",
                      }}
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      Chat recolhido · reabrir
                    </button>
                  ) : null}
                </div>
              ) : null}
            </header>

            <div className="shrink-0 px-4 pt-3 sm:px-5">
              <ol className="flex items-center gap-1 overflow-x-auto pb-1" aria-label="Etapas do lote">
                {STAGE_RAIL.map((step, index) => {
                  const state = index < stageIndex ? "done" : index === stageIndex ? "current" : "upcoming";
                  return (
                    <li key={step.id} className="flex shrink-0 items-center gap-1">
                      <span
                        aria-current={state === "current" ? "step" : undefined}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-[border-color,background-color,color,box-shadow] duration-300 ease-out",
                          state === "current" && "border-[var(--aurora-purple)] text-[var(--aurora-purple)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--aurora-purple)_10%,transparent)]",
                          state === "done" && "text-[var(--aurora-green)]",
                          state === "upcoming" && "text-[var(--aurora-soft)]",
                        )}
                        style={{
                          borderColor:
                            state === "current"
                              ? undefined
                              : "color-mix(in srgb, var(--aurora-line) 90%, transparent)",
                          background:
                            state === "current"
                              ? "color-mix(in srgb, var(--aurora-purple) 10%, transparent)"
                              : "transparent",
                        }}
                      >
                        {state === "done" ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <span
                            className="inline-block h-1.5 w-1.5 rounded-full"
                            style={{
                              background:
                                state === "current" ? "var(--aurora-purple)" : "var(--aurora-soft)",
                            }}
                            aria-hidden="true"
                          />
                        )}
                        {step.label}
                      </span>
                      {index < STAGE_RAIL.length - 1 ? (
                        <ChevronRight className="h-3 w-3 text-[var(--aurora-soft)]" aria-hidden="true" />
                      ) : null}
                    </li>
                  );
                })}
              </ol>

              <div
                className={cn(
                  "mt-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs transition-colors duration-300 ease-out",
                  TONE_CLASS[stageCopy.tone],
                )}
                role="status"
                aria-live="polite"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={stage}
                    className="flex min-w-0 flex-1 items-start gap-2"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={swapTransition}
                  >
                    <span className={TONE_ICON_CLASS[stageCopy.tone]}>
                      <StageIcon tone={stageCopy.tone} stage={stage} />
                    </span>
                    <p className="leading-relaxed">{stageCopy.message}</p>
                    {stage === "unconfirmed" && onRecheckResult ? (
                      <button
                        type="button"
                        onClick={onRecheckResult}
                        className="ml-auto shrink-0 rounded-full border px-2.5 py-0.5 font-medium transition-[background-color,transform] duration-200 ease-out hover:bg-[var(--aurora-hover)] motion-safe:active:scale-95"
                        style={{ borderColor: "color-mix(in srgb, #c07a1a 40%, transparent)" }}
                      >
                        Consultar resultado
                      </button>
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="shrink-0 px-4 pt-3 sm:px-5">
              <AnimatePresence mode="wait" initial={false}>
                {showDropzone ? (
                  <motion.div
                    key="dropzone"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={swapTransition}
                  >
                    <motion.label
                      htmlFor={fileInputId}
                      onDragOver={(event) => {
                        event.preventDefault();
                        if (!dropzoneDisabled) setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      animate={{ scale: isDragging && !reduced ? 1.012 : 1 }}
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 30, mass: 0.7 }
                      }
                      className={cn(
                        "flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-dashed px-5 py-7 text-center transition-[border-color,background-color,opacity,box-shadow] duration-200 ease-out focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--aurora-purple)]",
                        dropzoneDisabled && "cursor-progress opacity-80",
                        isDragging
                          ? "border-[var(--aurora-purple)] bg-[color-mix(in_srgb,var(--aurora-purple)_12%,transparent)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--aurora-purple)_10%,transparent)]"
                          : "border-[color-mix(in_srgb,var(--aurora-purple)_38%,transparent)] hover:bg-[color-mix(in_srgb,var(--aurora-purple)_6%,transparent)]",
                      )}
                    >
                      {stage === "local_reading" ? (
                        <Loader2 className="h-6 w-6 animate-spin text-[var(--aurora-purple)]" aria-hidden="true" />
                      ) : (
                        <Upload className="h-6 w-6 text-[var(--aurora-purple)]" aria-hidden="true" />
                      )}
                      <span className="text-sm font-medium">
                        {stage === "local_reading"
                          ? "Lendo o arquivo no seu dispositivo…"
                          : "Arraste a planilha aqui ou selecione o arquivo"}
                      </span>
                      <span className="text-xs text-[var(--aurora-muted)]">
                        {multiple ? "CSV, XLSX ou XLS · vários arquivos aceitos" : "CSV, XLSX ou XLS · um arquivo por vez"}
                      </span>
                      <span className="text-[11px] text-[var(--aurora-soft)]">
                        Enter ou Espaço abre o seletor · a leitura acontece no dispositivo
                      </span>
                      <input
                        id={fileInputId}
                        type="file"
                        accept={accept}
                        multiple={multiple}
                        disabled={dropzoneDisabled}
                        onChange={(event) => {
                          handleFiles(event.target.files);
                          event.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </motion.label>
                  </motion.div>
                ) : null}

                {showSessionBar ? (
                  <motion.div
                    key="session-bar"
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
                    transition={swapTransition}
                    className="flex flex-wrap items-center gap-2 rounded-2xl border px-3 py-2 text-xs"
                    style={{ borderColor: "var(--aurora-line)", background: "var(--aurora-panel)" }}
                  >
                    <FileSpreadsheet className="h-4 w-4 text-[var(--aurora-purple)]" aria-hidden="true" />
                    <span className="max-w-[38ch] truncate font-medium" title={fileName}>
                      {fileName ?? "Arquivo do lote"}
                    </span>
                    {serverBatchId ? (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px]" style={{ background: "var(--aurora-mint)" }}>
                        <Server className="h-3 w-3" aria-hidden="true" />
                        lote {serverBatchId}
                      </span>
                    ) : (
                      <span className="text-[var(--aurora-muted)]">lote sem identificador</span>
                    )}
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[var(--aurora-green)]">
                      <Server className="h-3.5 w-3.5" aria-hidden="true" />
                      no servidor
                    </span>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="mt-3 flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 pb-2">
                <button
                  type="button"
                  onClick={() => setOnlyPending((current) => !current)}
                  aria-pressed={onlyPending}
                  aria-label={`Só pendências, ${pendingCount} ${pendingCount === 1 ? "pendência" : "pendências"}`}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-[color,background-color,border-color,transform] duration-200 ease-out motion-safe:active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]",
                    onlyPending
                      ? "border-[var(--aurora-purple)] bg-[color-mix(in_srgb,var(--aurora-purple)_12%,transparent)] text-[var(--aurora-purple)]"
                      : "text-[var(--aurora-muted)] hover:bg-[var(--aurora-hover)]",
                  )}
                  style={{ borderColor: onlyPending ? undefined : "var(--aurora-line)" }}
                >
                  <ListFilter className="h-3.5 w-3.5" aria-hidden="true" />
                  Só pendências
                  <span
                    className="rounded-full px-1.5 font-mono text-[11px] transition-colors duration-200 ease-out"
                    style={{
                      background: onlyPending
                        ? "color-mix(in srgb, var(--aurora-purple) 18%, transparent)"
                        : "var(--aurora-neutral)",
                    }}
                  >
                    {pendingCount}
                  </span>
                </button>

                <span className="text-[11px] text-[var(--aurora-muted)]">
                  {visibleRows.length} de {rows.length} linhas na conferência
                </span>

                <span className="ml-auto hidden items-center gap-1 text-[11px] text-[var(--aurora-muted)] sm:inline-flex">
                  <kbd className="rounded border px-1 font-mono" style={{ borderColor: "var(--aurora-line)" }}>
                    j
                  </kbd>
                  próxima
                  <kbd className="ml-1 rounded border px-1 font-mono" style={{ borderColor: "var(--aurora-line)" }}>
                    k
                  </kbd>
                  anterior
                  <kbd className="ml-1 rounded border px-1 font-mono" style={{ borderColor: "var(--aurora-line)" }}>
                    Esc
                  </kbd>
                  fechar
                </span>
              </div>

              <p className="sr-only" aria-live="polite">
                {activeRowId
                  ? `Pendência ${activePendingPosition} de ${pendingCount}`
                  : "Nenhuma pendência selecionada"}
              </p>

              <div
                className="min-h-0 flex-1 overflow-auto rounded-2xl border"
                style={{ borderColor: "var(--aurora-line)", background: "var(--aurora-canvas)" }}
              >
                <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-xs">
                  <caption className="sr-only">
                    Grade de conferência com linha de origem, valor anterior, valor proposto, diferença,
                    motivo e ação por linha.
                  </caption>
                  <colgroup>
                    <col style={{ width: "64px" }} />
                    <col style={{ width: "190px" }} />
                    <col style={{ width: "140px" }} />
                    <col style={{ width: "140px" }} />
                    <col style={{ width: "110px" }} />
                    <col />
                    <col style={{ width: "112px" }} />
                  </colgroup>
                  <thead>
                    <tr>
                      {[
                        { label: "Linha", sticky: false, align: "left" as const },
                        { label: "Código / SKU", sticky: true, align: "left" as const },
                        { label: "Valor anterior", sticky: false, align: "left" as const },
                        { label: "Valor proposto", sticky: false, align: "left" as const },
                        { label: "Diferença", sticky: false, align: "left" as const },
                        { label: "Motivo", sticky: false, align: "left" as const },
                        { label: "Ação", sticky: false, align: "right" as const },
                      ].map((column, index) => (
                        <th
                          key={column.label}
                          scope="col"
                          className={cn(
                            "sticky top-0 border-b px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--aurora-muted)]",
                            index === 0 && "left-0 z-30",
                            index === 1 && "left-[64px] z-30",
                            index > 1 && "z-20",
                            column.align === "right" && "text-right",
                          )}
                          style={{
                            borderColor: "var(--aurora-line)",
                            background:
                              "color-mix(in srgb, var(--aurora-panel) 96%, var(--aurora-purple))",
                          }}
                        >
                          {column.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-[var(--aurora-muted)]">
                          {onlyPending && rows.length > 0
                            ? "Nenhuma pendência nesta prévia."
                            : "A grade aparece quando a prévia estiver disponível."}
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row, index) => {
                        const pending = isPendingRow(row);
                        const active = row.id === activeRowId;
                        return (
                          <tr
                            key={row.id}
                            ref={(node) => {
                              if (node) rowRefs.current.set(row.id, node);
                              else rowRefs.current.delete(row.id);
                            }}
                            data-active={active || undefined}
                            data-pending={pending || undefined}
                            className="align-top transition-[background-color,box-shadow] duration-200 ease-out"
                            style={{
                              background: active
                                ? "color-mix(in srgb, var(--aurora-purple) 10%, transparent)"
                                : undefined,
                              boxShadow: active
                                ? "inset 3px 0 0 var(--aurora-purple)"
                                : undefined,
                            }}
                          >
                            <td
                              className="border-b px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--aurora-soft)]"
                              style={{ borderColor: "var(--aurora-line)" }}
                            >
                              {formatSourceLine(row.sourceLine)}
                            </td>
                            <td
                              className="sticky left-[64px] z-10 border-b px-3 py-2 transition-colors duration-200 ease-out"
                              style={{
                                borderColor: "var(--aurora-line)",
                                background: active
                                  ? "color-mix(in srgb, var(--aurora-purple) 10%, var(--aurora-canvas))"
                                  : "var(--aurora-canvas)",
                              }}
                            >
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{
                                    background: pending ? "var(--aurora-purple)" : "transparent",
                                    boxShadow: pending
                                      ? "0 0 0 1px color-mix(in srgb, var(--aurora-purple) 30%, transparent)"
                                      : undefined,
                                  }}
                                  aria-hidden="true"
                                />
                                <span className="truncate font-mono text-[12.5px] font-medium" title={row.identifier}>
                                  {row.identifier}
                                </span>
                              </span>
                            </td>
                            <td className="border-b px-3 py-2" style={{ borderColor: "var(--aurora-line)" }}>
                              <span className="font-mono text-[12.5px] tabular-nums">
                                {row.previousValue === "" ? "—" : row.previousValue}
                              </span>
                            </td>
                            <td className="border-b px-3 py-2" style={{ borderColor: "var(--aurora-line)" }}>
                              <span
                                className={cn(
                                  "font-mono text-[12.5px] tabular-nums",
                                  pending && "font-semibold text-[var(--aurora-purple)]",
                                )}
                              >
                                {row.proposedValue === "" ? "—" : row.proposedValue}
                              </span>
                            </td>
                            <td className="border-b px-3 py-2" style={{ borderColor: "var(--aurora-line)" }}>
                              <span className={cn("font-mono text-[12.5px] tabular-nums", differenceTone(row.difference))}>
                                {row.difference ? row.difference : "—"}
                              </span>
                            </td>
                            <td
                              className="border-b px-3 py-2 text-[var(--aurora-muted)]"
                              style={{ borderColor: "var(--aurora-line)" }}
                            >
                              <span className="line-clamp-2 block max-w-[34ch]" title={row.reason ?? undefined}>
                                {row.reason ?? "—"}
                              </span>
                            </td>
                            <td
                              className="border-b px-3 py-2 text-right"
                              style={{ borderColor: "var(--aurora-line)" }}
                            >
                              {renderRowAction ? (
                                renderRowAction(row, index)
                              ) : (
                                <span className="text-[var(--aurora-soft)]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <footer
              className="shrink-0 border-t px-4 py-3 sm:px-5"
              style={{ borderColor: "var(--aurora-line)", background: "var(--aurora-panel)" }}
            >
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 text-xs leading-relaxed">
                  {summary ? (
                    <div>{summary}</div>
                  ) : (
                    <p className="text-[var(--aurora-muted)]">
                      {visibleRows.length} linhas visíveis · {pendingCount}{" "}
                      {pendingCount === 1 ? "pendência" : "pendências"} · {rows.length} no lote
                    </p>
                  )}
                  {gate.reason === "permission" ? (
                    <p className="mt-0.5 flex items-start gap-1 text-[#a9680f] dark:text-[#ffcf7a]">
                      <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{permissionReason ?? "Seu perfil não permite confirmar este lote."}</span>
                    </p>
                  ) : gate.reason === "stage" && rows.length > 0 ? (
                    <p className="mt-0.5 text-[var(--aurora-muted)]">
                      A confirmação fica disponível após a prévia.
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    data-workbench-confirm
                    onClick={handleConfirm}
                    disabled={!gate.enabled}
                    title={!gate.enabled ? permissionReason : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-[opacity,transform,box-shadow,background-color] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]",
                      gate.enabled
                        ? "opacity-100 hover:opacity-90 hover:shadow-[0_8px_22px_-10px_color-mix(in_srgb,var(--aurora-purple)_75%,transparent)] motion-safe:active:scale-[0.97]"
                        : "cursor-not-allowed opacity-55",
                    )}
                    style={{
                      background:
                        gate.reason === "permission"
                          ? "var(--aurora-neutral)"
                          : "var(--aurora-purple)",
                      color:
                        gate.reason === "permission" ? "var(--aurora-muted)" : "#fff",
                    }}
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={
                          stage === "applying"
                            ? "applying"
                            : gate.reason === "permission"
                              ? "locked"
                              : "ready"
                        }
                        className="inline-flex items-center"
                        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
                        transition={
                          reduced
                            ? { duration: 0 }
                            : { duration: 0.16, ease: AURORA_EASE }
                        }
                      >
                        {stage === "applying" ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : gate.reason === "permission" ? (
                          <Lock className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        )}
                      </motion.span>
                    </AnimatePresence>
                    <span>{confirmLabel}</span>
                  </button>
                </div>
              </div>
            </footer>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}

export default SpreadsheetWorkbench;
