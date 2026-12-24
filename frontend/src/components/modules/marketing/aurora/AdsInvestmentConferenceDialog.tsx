"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  FileSpreadsheet,
  ListFilter,
  Lock,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  fmtMoney,
  getAdsChannelMeta,
  type ConcreteAdsChannelId,
} from "./central-ads.types";
import styles from "./AdsInvestmentConferenceDialog.module.css";

export type AdsConferenceImporter = "shopee" | "meli" | "tiktok";

export interface AdsInvestmentConferenceRow {
  id: string;
  sku: string;
  productName?: string | null;
  weekStart: string;
  channelId: ConcreteAdsChannelId;
  amount: number;
  pending: boolean;
  importer: AdsConferenceImporter | null;
}

export interface AdsInvestmentConferenceDialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  rows: readonly AdsInvestmentConferenceRow[];
  onlyPendingDefault?: boolean;
  bannerCollapsed?: boolean;
  onRestoreBanner?: () => void;
  onOpenImporter?: (row: AdsInvestmentConferenceRow) => void;
  permissionNote?: string;
  zoom?: number;
}

export function countPendingConferenceRows(
  rows: readonly AdsInvestmentConferenceRow[],
): number {
  return rows.reduce((total, row) => (row.pending ? total + 1 : total), 0);
}

/**
 * Quando não há nenhuma pendência, "Só pendências" deixaria a tabela vazia.
 * Nesse caso a conferência mostra a grade inteira para continuar útil.
 */
export function visibleConferenceRows(
  rows: readonly AdsInvestmentConferenceRow[],
  onlyPending: boolean,
): AdsInvestmentConferenceRow[] {
  if (!onlyPending) return [...rows];
  const pending = rows.filter((row) => row.pending);
  return pending.length > 0 ? pending : [...rows];
}

export function nextConferenceRowId(
  rows: readonly AdsInvestmentConferenceRow[],
  activeRowId: string | null,
  direction: "next" | "prev",
): string | null {
  const pending = rows.filter((row) => row.pending);
  const pool = pending.length > 0 ? pending : rows;
  if (pool.length === 0) return null;

  const currentIndex = activeRowId ? pool.findIndex((row) => row.id === activeRowId) : -1;
  if (currentIndex === -1) {
    return direction === "next" ? pool[0].id : pool[pool.length - 1].id;
  }

  const offset = direction === "next" ? 1 : -1;
  return pool[(currentIndex + offset + pool.length) % pool.length].id;
}

const MONTHS_SHORT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

function formatWeekRange(startIso: string): string {
  if (!startIso) return "—";
  const start = new Date(`${startIso}T12:00:00`);
  if (Number.isNaN(start.getTime())) return startIso;

  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  const startMonth = MONTHS_SHORT[start.getMonth()] ?? "";
  const endMonth = MONTHS_SHORT[end.getMonth()] ?? "";
  const startDay = start.getDate();
  const endDay = end.getDate();

  if (startMonth === endMonth) {
    return startDay === endDay
      ? `${startDay} ${startMonth}`
      : `${startDay}–${endDay} ${startMonth}`;
  }
  return `${startDay} ${startMonth} – ${endDay} ${endMonth}`;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || target.isContentEditable;
}

export function AdsInvestmentConferenceDialog({
  open,
  onClose,
  title = "Conferência de investimento em Ads",
  subtitle,
  rows,
  onlyPendingDefault = true,
  bannerCollapsed = false,
  onRestoreBanner,
  onOpenImporter,
  permissionNote = "A gravação é feita pelo importador de cada canal, com prévia antes de aplicar.",
  zoom,
}: AdsInvestmentConferenceDialogProps) {
  const [onlyPending, setOnlyPending] = useState(onlyPendingDefault);
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());

  const pendingCount = useMemo(() => countPendingConferenceRows(rows), [rows]);
  const hasPending = pendingCount > 0;
  const visibleRows = useMemo(
    () => visibleConferenceRows(rows, onlyPending),
    [rows, onlyPending],
  );

  const navigationRows = useMemo(
    () => (hasPending ? rows.filter((row) => row.pending) : visibleRows),
    [hasPending, rows, visibleRows],
  );

  const activePosition = useMemo(() => {
    if (!activeRowId) return 0;
    const index = navigationRows.findIndex((row) => row.id === activeRowId);
    return index === -1 ? 0 : index + 1;
  }, [activeRowId, navigationRows]);

  const channelSummary = useMemo(() => {
    const labels = new Map<ConcreteAdsChannelId, string>();
    for (const row of rows) {
      if (!labels.has(row.channelId)) {
        labels.set(row.channelId, getAdsChannelMeta(row.channelId).label);
      }
    }
    return Array.from(labels.values()).join(" · ");
  }, [rows]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      const direction: "next" | "prev" | null =
        event.key === "j" || event.key === "J"
          ? "next"
          : event.key === "k" || event.key === "K"
            ? "prev"
            : null;
      if (!direction) return;

      const nextId = nextConferenceRowId(rows, activeRowId, direction);
      if (!nextId) return;
      event.preventDefault();
      setActiveRowId(nextId);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeRowId, open, rows]);

  useEffect(() => {
    if (!activeRowId) return;
    const node = rowRefs.current.get(activeRowId);
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ block: "nearest" });
    }
  }, [activeRowId]);

  const liveMessage =
    !activeRowId || navigationRows.length === 0
      ? hasPending
        ? "Nenhuma pendência selecionada"
        : rows.length > 0
          ? "Nenhuma linha selecionada"
          : "Nenhuma linha na conferência"
      : hasPending
        ? `Pendência ${activePosition} de ${navigationRows.length}`
        : `Linha ${activePosition} de ${navigationRows.length}`;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName={styles.overlay}
        className={cn(styles.dialog, "max-w-[780px]")}
        aria-keyshortcuts="j k Escape"
        data-ads-conference=""
        style={zoom && zoom !== 1 ? { zoom } : undefined}
      >
        <header className={styles.header}>
          <div className={styles.headerTop}>
            <DialogTitle className={styles.title}>{title}</DialogTitle>
            <div className={styles.headerActions}>
              {bannerCollapsed && onRestoreBanner ? (
                <button
                  type="button"
                  className={styles.restoreBanner}
                  onClick={onRestoreBanner}
                  aria-label="Reabrir banner"
                  title="Reabrir o banner ilustrado da Central de Ads"
                >
                  <PanelLeftOpen aria-hidden="true" />
                  <span>Reabrir banner</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar conferência de investimento em Ads"
                className={styles.iconButton}
              >
                <X aria-hidden="true" />
              </button>
            </div>
          </div>

          {subtitle ? (
            <DialogDescription className={styles.subtitle}>{subtitle}</DialogDescription>
          ) : null}

          {rows.length > 0 && <div className={styles.summary}>
            <span
              className={cn(
                styles.status,
                hasPending ? styles.statusPending : styles.statusClear,
              )}
            >
              {hasPending ? (
                <AlertTriangle aria-hidden="true" />
              ) : (
                <Check aria-hidden="true" />
              )}
              {hasPending
                ? `${pendingCount} ${
                    pendingCount === 1
                      ? "linha sem investimento registrado"
                      : "linhas sem investimento registrado"
                  }`
                : "Tudo registrado no período"}
            </span>
            <span className={styles.meta}>
              <strong>{rows.length}</strong> {rows.length === 1 ? "linha" : "linhas"}
              {channelSummary ? (
                <>
                  <span className={styles.metaSep} aria-hidden="true">
                    ·
                  </span>
                  {channelSummary}
                </>
              ) : null}
            </span>
          </div>}
        </header>

        {hasPending && <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
              <button
                type="button"
                onClick={() => setOnlyPending((current) => !current)}
                aria-pressed={onlyPending}
                aria-label={`Só pendências, ${pendingCount} ${
                  pendingCount === 1 ? "pendência" : "pendências"
                }`}
                className={cn(
                  styles.filterButton,
                  onlyPending && styles.filterButtonActive,
                )}
              >
                <ListFilter aria-hidden="true" />
                <span>Só pendências</span>
                <span className={styles.filterCount}>{pendingCount}</span>
              </button>
            <span className={styles.visibleCount}>
              {visibleRows.length} de {rows.length} {rows.length === 1 ? "linha" : "linhas"}
            </span>
          </div>

          <div className={styles.keys} aria-hidden="true">
            <kbd>j</kbd>
            <kbd>k</kbd>
            <span>navegar</span>
            <kbd>Esc</kbd>
            <span>fechar</span>
          </div>
        </div>}

        <div className={styles.body}>
          {visibleRows.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                <FileSpreadsheet />
              </span>
              <p className={styles.emptyTitle}>Nenhuma linha na grade do período</p>
              <p className={styles.emptyText}>
                Ajuste o período na Central de Ads para carregar as semanas de investimento.
              </p>
            </div>
          ) : (
            <div
              className={styles.tableWrap}
              key={onlyPending ? "only-pending" : "all-rows"}
            >
              <table className={styles.table}>
                <caption className="sr-only">
                  Linhas de investimento em Ads por produto, semana e canal, com o atalho
                  para o importador do canal.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">Semana</th>
                    <th scope="col">Canal</th>
                    <th scope="col" className={styles.alignRight}>
                      Investimento
                    </th>
                    <th scope="col" className={styles.alignRight}>
                      Ação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row) => {
                    const meta = getAdsChannelMeta(row.channelId);
                    const active = row.id === activeRowId;
                    const displayName = row.productName?.trim() || row.sku;
                    const showSku = Boolean(
                      row.productName && row.productName.trim() !== row.sku,
                    );

                    return (
                      <tr
                        key={row.id}
                        ref={(node) => {
                          if (node) rowRefs.current.set(row.id, node);
                          else rowRefs.current.delete(row.id);
                        }}
                        data-active={active || undefined}
                        data-pending={row.pending || undefined}
                        className={styles.row}
                      >
                        <td>
                          <span className={styles.productCell}>
                            <span className={styles.pendingDot} aria-hidden="true" />
                            <span className={styles.productText}>
                              <span className={styles.productName} title={displayName}>
                                {displayName}
                              </span>
                              {showSku ? (
                                <span className={styles.sku} title={row.sku}>
                                  {row.sku}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </td>
                        <td className={styles.weekCell}>{formatWeekRange(row.weekStart)}</td>
                        <td>
                          <span className={styles.channelCell}>
                            <span
                              className={cn(
                                styles.channelLogo,
                                meta.darkBg && styles.channelLogoDark,
                              )}
                              aria-hidden="true"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={meta.logo}
                                alt=""
                                className={styles.channelLogoImage}
                              />
                            </span>
                            <span>{meta.label}</span>
                          </span>
                        </td>
                        <td className={styles.alignRight}>
                          {row.pending ? (
                            <span className={styles.missing}>Sem registro</span>
                          ) : (
                            <span className={styles.amount}>{fmtMoney(row.amount)}</span>
                          )}
                        </td>
                        <td className={styles.alignRight}>
                          {row.pending && row.importer && onOpenImporter ? (
                            <button
                              type="button"
                              className={styles.importButton}
                              onClick={() => onOpenImporter(row)}
                              title={`Abrir o importador para ${meta.label}`}
                            >
                              <FileSpreadsheet aria-hidden="true" />
                              <span>Importar</span>
                            </button>
                          ) : row.pending ? (
                            <span
                              className={styles.dash}
                              aria-label="Sem importador para este canal"
                            >
                              —
                            </span>
                          ) : (
                            <span className={styles.done}>
                              <Check aria-hidden="true" />
                              Registrado
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="sr-only" aria-live="polite">
            {liveMessage}
          </p>
        </div>

        <footer className={styles.footer}>
          <p className={styles.note}>
            <Lock aria-hidden="true" />
            <span>{permissionNote}</span>
          </p>
          <button type="button" className={styles.closeButton} onClick={onClose}>
            Fechar
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export default AdsInvestmentConferenceDialog;
