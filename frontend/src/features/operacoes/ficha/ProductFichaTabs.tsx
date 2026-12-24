"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  ClipboardList,
  History,
  Info,
  PackageCheck,
  PackageOpen,
  Pencil,
  Plus,
  Ship,
} from "lucide-react";
import { cn } from "@/lib/utils";
import opsStyles from "@/features/operacoes/aurora/operacoes-aurora.module.css";
import fichaStyles from "./product-ficha.module.css";

export type ProductFichaTab = "receipts" | "kardex" | "specs";

export interface ProductFichaReceipt {
  id: string;
  shipment: string;
  route?: string;
  eta?: string;
  status: string;
  units: number;
  volume?: string;
}

export interface ProductFichaKardexRow {
  id: string | number;
  date: string;
  type: string;
  quantity: number;
  balance?: number | null;
  note?: string | null;
}

export interface ProductFichaSpecItem {
  label: string;
  value: string;
}

export interface ProductFichaTabsProps {
  sku: string;
  activeTab: ProductFichaTab;
  onTabChange: (tab: ProductFichaTab) => void;
  receipts: ProductFichaReceipt[];
  kardex: ProductFichaKardexRow[];
  specs: ProductFichaSpecItem[];
  onEditSpecs?: () => void;
  onOpenEntry?: () => void;
  description?: string | null;
  /** @deprecated Mantido apenas para compatibilidade do chamador; não é exibido aqui. */
  ncmCode?: string | null;
  storageSpecs?: ProductFichaSpecItem[];
}

type LedgerFilter = "all" | "receipt" | "count";
type LedgerKind = "receipt" | "count" | "exit";

const TABS: Array<{
  id: ProductFichaTab;
  label: string;
  icon: typeof PackageCheck;
}> = [
  { id: "receipts", label: "Recebimentos", icon: PackageCheck },
  { id: "kardex", label: "Kardex", icon: History },
  { id: "specs", label: "Ficha técnica", icon: ClipboardList },
];

const LEDGER_FILTERS: Array<{ id: LedgerFilter; label: string }> = [
  { id: "all", label: "Tudo" },
  { id: "receipt", label: "Entradas" },
  { id: "count", label: "Contagens" },
];

const numberFormatter = new Intl.NumberFormat("pt-BR");

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return numberFormatter.format(value);
}

function formatSignedQuantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const formatted = numberFormatter.format(Math.abs(value));
  return value > 0 ? `+${formatted}` : value < 0 ? `-${formatted}` : "0";
}

function formatDate(value?: string): string {
  const raw = value?.trim();
  if (!raw) return "—";

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (dateOnly) {
    return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString("pt-BR");
}

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function isInTransitStatus(status: string): boolean {
  const normalized = foldText(status);
  return /embarc|transit|aduana|customs|desembar|marit|navio|a caminho/.test(
    normalized,
  );
}

function isKardexExit(type: string, quantity: number): boolean {
  const normalized = foldText(type);
  if (/saida|consumo|perda|venda|expedicao|descarte/.test(normalized)) {
    return true;
  }
  if (/entrada|recebimento|compra|devolucao/.test(normalized)) {
    return false;
  }
  return quantity < 0;
}

function kardexKind(type: string, quantity: number): LedgerKind {
  const normalized = foldText(type);
  if (/contag|count|inventario|ajuste/.test(normalized)) {
    return "count";
  }
  if (isKardexExit(type, quantity)) {
    return "exit";
  }
  return "receipt";
}

function matchesLedgerFilter(
  row: ProductFichaKardexRow,
  filter: LedgerFilter,
): boolean {
  if (filter === "all") return true;
  const kind = kardexKind(row.type, row.quantity);
  return filter === "count" ? kind === "count" : kind === "receipt";
}

function renderSpecLines(items: ProductFichaSpecItem[]) {
  return items.map((item, index) => (
    <div key={`${item.label}-${index}`} className={fichaStyles.invoiceLine}>
      <span>{item.label}</span>
      <b>{item.value?.trim() || "—"}</b>
    </div>
  ));
}

export function ProductFichaTabs({
  sku,
  activeTab,
  onTabChange,
  receipts,
  kardex,
  specs,
  onEditSpecs,
  onOpenEntry,
  description,
  storageSpecs,
}: ProductFichaTabsProps) {
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>("all");

  const filteredKardex = kardex.filter((row) =>
    matchesLedgerFilter(row, ledgerFilter),
  );

  const showShipmentsLink =
    activeTab === "receipts" || (activeTab === "specs" && !onEditSpecs);

  return (
    <section aria-label="Detalhes do produto" data-sku={sku}>
      <div className={opsStyles.inlineTabs}>
        <div
          className={opsStyles.tabBar}
          role="tablist"
          aria-label="Seções da ficha do produto"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const label =
              tab.id === "kardex" && kardex.length > 0
                ? `${tab.label} · ${kardex.length}`
                : tab.label;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`product-ficha-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`product-ficha-panel-${tab.id}`}
                className={cn(
                  opsStyles.tabButton,
                  isActive && opsStyles.tabButtonActive,
                  "group/tab",
                )}
                onClick={() => onTabChange(tab.id)}
              >
                <Icon
                  className="size-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/tab:scale-110 motion-safe:group-hover/tab:-rotate-3 motion-reduce:transition-none"
                  aria-hidden="true"
                />
                <span className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/tab:-translate-y-px motion-reduce:transition-none">
                  {label}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === "kardex" ? (
          <div
            className={fichaStyles.ledgerFilter}
            role="group"
            aria-label="Filtrar movimentações do Kardex"
          >
            {LEDGER_FILTERS.map((filter) => {
              const isActive = ledgerFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={isActive}
                  className={cn(
                    fichaStyles.ledgerFilterBtn,
                    isActive && fichaStyles.ledgerFilterBtnActive,
                  )}
                  onClick={() => setLedgerFilter(filter.id)}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        ) : null}

        {activeTab === "specs" && onEditSpecs ? (
          <button
            type="button"
            onClick={onEditSpecs}
            className="group inline-flex shrink-0 items-center gap-1 whitespace-nowrap border-0 bg-transparent p-0 text-sm font-medium transition-[opacity,transform,translate,scale,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-80 motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97] motion-reduce:transition-none"
            style={{ color: "var(--aurora-deep)" }}
          >
            Editar dados{" "}
            <span
              className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            >
              ↗
            </span>
          </button>
        ) : null}

        {showShipmentsLink ? (
          <Link
            href="/compras/planejamento"
            className="group inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium transition-[opacity,transform,translate,scale,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-80 motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0 motion-safe:active:scale-[0.97] motion-reduce:transition-none"
            style={{ color: "var(--aurora-deep)" }}
          >
            Ver embarques{" "}
            <span
              className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-reduce:transition-none"
              aria-hidden="true"
            >
              ↗
            </span>
          </Link>
        ) : null}
      </div>

      {activeTab === "receipts" ? (
        <div
          role="tabpanel"
          id="product-ficha-panel-receipts"
          aria-labelledby="product-ficha-tab-receipts"
          className="animate-enter-smooth overflow-x-auto motion-reduce:animate-none"
        >
          {receipts.length === 0 ? (
            <div className={opsStyles.emptyLedger}>
              <PackageOpen
                className="size-7"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <b>Nenhum recebimento previsto</b>
              <p>
                As chegadas previstas de importações para este SKU aparecerão
                aqui.
              </p>
              <Link
                href="/compras/planejamento"
                className={cn(opsStyles.emptyLedgerLink, "group")}
              >
                Ver embarques{" "}
                <span
                  className="inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                >
                  ↗
                </span>
              </Link>
            </div>
          ) : (
            <>
              <div
                className={cn(
                  opsStyles.hubRow,
                  opsStyles.hubTableHead,
                  fichaStyles.skuArrivalGrid,
                )}
              >
                <span>Embarque</span>
                <span>Chegada prevista</span>
                <span>Situação</span>
                <span>Unidades</span>
                <span>Volume</span>
                <span aria-hidden="true" />
              </div>

              {receipts.map((receipt) => {
                const isTransit = isInTransitStatus(receipt.status);
                return (
                  <Link
                    key={receipt.id}
                    href="/compras/planejamento"
                    className={cn(
                      opsStyles.hubRow,
                      fichaStyles.skuArrivalGrid,
                      "group/row",
                    )}
                  >
                    <span className={fichaStyles.skuCarrier}>
                      <Ship
                        className={cn(
                          "size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover/row:-translate-y-0.5 motion-safe:group-hover/row:rotate-[-4deg] motion-reduce:transition-none",
                          fichaStyles.skuCarrierIcon,
                        )}
                        aria-hidden="true"
                      />
                      <span className={fichaStyles.skuCarrierText}>
                        <b>{receipt.shipment}</b>
                        <small>{receipt.route || "Importação"}</small>
                      </span>
                    </span>
                    <span data-label="Chegada">{receipt.eta || "—"}</span>
                    <span
                      className={cn(
                        opsStyles.hubTag,
                        isTransit
                          ? opsStyles.hubTagSea
                          : opsStyles.hubTagPlum,
                      )}
                    >
                      {receipt.status}
                    </span>
                    <b data-label="Unid.">{formatNumber(receipt.units)}</b>
                    <span data-label="Volume">{receipt.volume || "—"}</span>
                    <ChevronRight
                      className={cn(
                        "size-4 transition-[transform,translate,color]! duration-200! ease-[cubic-bezier(0.22,1,0.36,1)]! motion-safe:group-hover/row:translate-x-2 motion-reduce:transition-none!",
                        opsStyles.hubChevron,
                      )}
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}

              <div className={opsStyles.hubNote}>
                <Info className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  As previsões dos manifestos ficam separadas do saldo físico.
                  Entradas e contagens locais aparecem no Kardex.
                </span>
              </div>
            </>
          )}
        </div>
      ) : null}

      {activeTab === "kardex" ? (
        <div
          role="tabpanel"
          id="product-ficha-panel-kardex"
          aria-labelledby="product-ficha-tab-kardex"
          className="animate-enter-smooth overflow-x-auto motion-reduce:animate-none"
        >
          {filteredKardex.length === 0 ? (
            <div className={opsStyles.emptyLedger}>
              <History
                className="size-7"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <b>
                {kardex.length === 0
                  ? "Sem movimentações neste produto"
                  : "Nenhum registro neste filtro"}
              </b>
              <p>
                Faça uma contagem ou registre uma nova entrada para iniciar o
                histórico.
              </p>
              <button
                type="button"
                className={cn(opsStyles.plainButton, "group mt-1")}
                onClick={() => onOpenEntry?.()}
              >
                <Plus
                  className="size-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:group-hover:rotate-90 motion-reduce:transition-none"
                  aria-hidden="true"
                />
                Nova entrada
              </button>
            </div>
          ) : (
            <>
              <div
                className={cn(
                  opsStyles.hubRow,
                  opsStyles.hubTableHead,
                  opsStyles.productLedger,
                )}
              >
                <span>Data</span>
                <span>Tipo</span>
                <span>Movimentação</span>
                <span>Saldo</span>
                <span>Observação</span>
                <span aria-hidden="true" />
              </div>

              {filteredKardex.map((row) => {
                const kind = kardexKind(row.type, row.quantity);
                const note = row.note?.trim();
                return (
                  <div
                    key={`kardex-${row.id}`}
                    className={cn(opsStyles.hubRow, opsStyles.productLedger)}
                  >
                    <span className="whitespace-nowrap tabular-nums">
                      {formatDate(row.date)}
                    </span>
                    <span
                      className={cn(
                        opsStyles.hubTag,
                        kind === "receipt"
                          ? opsStyles.hubTagSea
                          : opsStyles.hubTagPlum,
                      )}
                    >
                      {row.type}
                    </span>
                    <span className="tabular-nums" data-label="Mov.">
                      {formatSignedQuantity(row.quantity)}
                    </span>
                    <span className="tabular-nums" data-label="Saldo">
                      {typeof row.balance === "number" &&
                      Number.isFinite(row.balance)
                        ? formatNumber(row.balance)
                        : "—"}
                    </span>
                    {note ? (
                      <span className="truncate">{note}</span>
                    ) : (
                      <span className={opsStyles.hubMuted}>—</span>
                    )}
                    <ChevronRight
                      className={cn("size-4", opsStyles.hubChevron)}
                      aria-hidden="true"
                    />
                  </div>
                );
              })}

              <div className={opsStyles.hubNote}>
                <Info className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  A contagem define o saldo físico. O traço indica que não há
                  uma contagem anterior para somar à entrada.
                </span>
              </div>
            </>
          )}
        </div>
      ) : null}

      {activeTab === "specs" ? (
        <div
          role="tabpanel"
          id="product-ficha-panel-specs"
          aria-labelledby="product-ficha-tab-specs"
        >
          <div className={fichaStyles.specLayout}>
            <section className={fichaStyles.specSection}>
              <h3 className={fichaStyles.specSectionTitle}>
                Dados do produto
              </h3>
              {renderSpecLines(specs)}
              <Link href="/compras/impostos" className={fichaStyles.specLink}>
                Tributos e NCMs <span aria-hidden="true">↗</span>
              </Link>
            </section>

            <section className={fichaStyles.specSection}>
              <h3 className={fichaStyles.specSectionTitle}>Armazenagem</h3>
              {renderSpecLines(storageSpecs ?? [])}
            </section>
          </div>

          <div className={fichaStyles.specDescriptionWrap}>
            <h3 className={fichaStyles.specSectionTitle}>Descrição</h3>
            <button
              type="button"
              className={fichaStyles.specNote}
              onClick={onEditSpecs}
            >
              <span>
                {description?.trim() || "Adicionar uma descrição a esta ficha"}
              </span>
              <Pencil className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default ProductFichaTabs;
