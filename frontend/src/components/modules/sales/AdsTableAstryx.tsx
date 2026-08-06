"use client";

import { useState, useMemo } from "react";
import {
  Table,
  proportional,
  pixel,
  useTableGroupedRows,
} from "@astryxdesign/core/Table";
import type { TableColumn } from "@astryxdesign/core/Table";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ButtonGroup } from "@astryxdesign/core/ButtonGroup";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { VStack, HStack } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { Card } from "@astryxdesign/core/Card";
import { ChevronRight, ChevronLeft, ChevronDown, Trash2 } from "lucide-react";
import { DailyMetricsPopover } from "@/components/modules/sales/DailyMetricsPopover";
import { cn } from "@/lib/utils";
import { ManageDecisionsModal } from "@/components/modules/sales/ManageDecisionsModal";
import { useDecisionTags } from "@/hooks/use-decision-tags";
import { DecisionTagSelector } from "@/components/modules/sales/DecisionTagSelector";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSubMenu,
} from "@astryxdesign/core/DropdownMenu";
import { Divider } from "@astryxdesign/core/Divider";
import {
  DAYS_SHORT,
  formatCurrency,
  formatDateLabel,
  getMonday,
} from "./ads-utils";
import type { AdSpendWeeklyGrid, AdSpendDailyGrid } from "@/hooks/use-ads";
import type { TablePlugin, BodyRowRenderProps } from "@astryxdesign/core/Table";
import {
  useTableFiltering,
  useTableFilterState,
} from "@astryxdesign/core/Table";
import type { PowerSearchConfig } from "@astryxdesign/core/PowerSearch";
export interface AdsItem extends Record<string, unknown> {
  id: string;
  category: string;
  product: string;
  sku: string;
  decision: "Escalar" | "Aumentar" | "Manter" | "Reduzir" | "Pausar" | string;
  budget: number;
  spent: number;
  usage: number;
  ads: number;
  total: number;
  acos_week: number;
  tacos_week: number;
  isDailyRow?: boolean;
  isDailyRowContainer?: boolean;
  isExpanded?: boolean;
  date?: string;
  originalRow?: any;
}

const decisionVariant: Record<
  string,
  "green" | "blue" | "purple" | "red" | "neutral"
> = {
  Escalar: "green",
  Aumentar: "blue",
  Manter: "purple",
  Reduzir: "neutral",
  Pausar: "red",
};

const formatBRL = (val: number) =>
  `R$ ${Number(val || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatPct = (val: number) =>
  `${Number(val || 0)
    .toFixed(1)
    .replace(".", ",")}%`;

export interface AdsTableAstryxProps {
  data: AdsItem[];
  currentMonday: Date;
  onNextWeek: () => void;
  onPreviousWeek: () => void;
  onSelectWeek?: (date: Date) => void;
  onExportExcel: () => void;
  onImportCsv: () => void;
  onNewPlan: () => void;
  onBatchDelete: () => void;
  onToggleExpand?: (id: string) => void;
  renderExpandedRow?: (item: AdsItem) => React.ReactNode;
  onDeleteProduct?: (item: AdsItem) => void;
  isDeleting?: boolean;
  onToggleDeleteMode?: () => void;
}

// Marker to identify group-header rows
const IS_GROUP_HEADER = "__isGroupHeader";

const adsSearchConfig: PowerSearchConfig = {
  name: "adsSearch",
  fields: [
    {
      key: "product",
      label: "Produto",
      defaultOperator: "contains",
      operators: [
        { key: "contains", value: { type: "string" }, label: "Contém" },
      ],
    },
    {
      key: "decision",
      label: "Decisão",
      defaultOperator: "is_any",
      operators: [
        {
          key: "is_any",
          value: { type: "string_list" },
          label: "É qualquer de",
        },
      ],
    },
  ],
};

export default function AdsTableAstryx({
  data,
  currentMonday,
  onNextWeek,
  onPreviousWeek,
  onSelectWeek,
  onExportExcel,
  onImportCsv,
  onNewPlan,
  onBatchDelete,
  onToggleExpand,
  renderExpandedRow,
  onDeleteProduct,
  isDeleting,
  onToggleDeleteMode,
}: AdsTableAstryxProps) {
  const { filters, onFilterChange } = useTableFilterState();
  const filterPlugin = useTableFiltering<AdsItem>({
    filters,
    onFilterChange,
    searchConfig: adsSearchConfig,
    variant: "popover",
  });
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    new Set(),
  );
  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);
  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);

  const { tags } = useDecisionTags();

  const weekEnd = useMemo(() => {
    const end = new Date(currentMonday);
    end.setDate(end.getDate() + 6);
    return end;
  }, [currentMonday]);

  const columns = useMemo<TableColumn<AdsItem>[]>(
    () => [
      {
        key: "product",
        header: "Produto",
        width: proportional(1),
        filter: "product",
        renderCell: (item) => {
          if (item[IS_GROUP_HEADER]) {
            const isCollapsed = collapsedGroups.has(item.category as string);
            return (
              <HStack gap={2} vAlign="center">
                {isCollapsed ? (
                  <ChevronRight
                    style={{ width: 14, height: 14, color: "#64748b" }}
                  />
                ) : (
                  <ChevronDown
                    style={{ width: 14, height: 14, color: "#64748b" }}
                  />
                )}
                <Text type="body" weight="bold">
                  {item.category as string}
                </Text>
                <Badge label={String(item.__count ?? "")} variant="neutral" />
              </HStack>
            );
          }
          if (item.isDailyRow) {
            return (
              <div style={{ paddingLeft: "28px" }}>
                <Text type="body" color="secondary" weight="bold">
                  {item.product as string}
                </Text>
              </div>
            );
          }
          return (
            <HStack
              gap={2}
              vAlign="center"
              className="group"
              style={{ width: "100%" }}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleExpand?.(item.id);
                }}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  padding: 0,
                }}
              >
                {item.isExpanded ? (
                  <ChevronDown
                    style={{ width: 14, height: 14, color: "#64748b" }}
                  />
                ) : (
                  <ChevronRight
                    style={{ width: 14, height: 14, color: "#64748b" }}
                  />
                )}
              </button>
              <VStack gap={0} style={{ flex: 1, minWidth: 0 }}>
                <Text type="body" weight="bold">
                  {item.product as string}
                </Text>
              </VStack>
              {onDeleteProduct && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteProduct(item);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-all cursor-pointer shrink-0"
                  title="Excluir produto da tabela"
                >
                  <Trash2 style={{ width: 14, height: 14 }} />
                </button>
              )}
            </HStack>
          );
        },
      },
      {
        key: "decision",
        header: "Decisão",
        width: pixel(110),
        filter: "decision",
        renderCell: (item) => {
          if (item[IS_GROUP_HEADER] || item.isDailyRow) return null;
          const currentLabel = (item.decision as string) || "Manter";
          const tagMatch = tags.find(
            (t) => t.label.toLowerCase() === currentLabel.toLowerCase(),
          );
          const variant = tagMatch
            ? tagMatch.variant
            : (decisionVariant[currentLabel] ?? "neutral");
          return (
            <DecisionTagSelector
              productId={item.id as string}
              defaultDecision={currentLabel}
              defaultVariant={variant}
            />
          );
        },
      },
      {
        key: "budget",
        header: "Orçamento",
        width: pixel(130),
        renderCell: (item) => (
          <Text type="body" color="secondary">
            {formatBRL(item.budget as number)}
          </Text>
        ),
      },
      {
        key: "ads",
        header: "Ads",
        width: pixel(80),
        renderCell: (item) => (
          <Text type="body" weight="bold">
            {item.ads as number}
          </Text>
        ),
      },
      {
        key: "total",
        header: "Total",
        width: pixel(80),
        renderCell: (item) => {
          if (item.isDailyRow) {
            return (
              <Text type="body" color="secondary">
                -
              </Text>
            );
          }
          return (
            <Text type="body" color="primary">
              {item.total as number}
            </Text>
          );
        },
      },
      {
        key: "acos_week",
        header: "ACOS Médio",
        width: pixel(120),
        renderCell: (item) => {
          if (item.isDailyRow) {
            return (
              <Text type="body" color="secondary">
                -
              </Text>
            );
          }
          return (
            <Text type="body" weight="bold" style={{ color: "#3b82f6" }}>
              {formatPct(item.acos_week as number)}
            </Text>
          );
        },
      },
      {
        key: "tacos_week",
        header: "TACOS Médio",
        width: pixel(120),
        renderCell: (item) => {
          if (item.isDailyRow) {
            return (
              <Text type="body" color="secondary">
                -
              </Text>
            );
          }
          return (
            <Text type="body" weight="bold" style={{ color: "#22c55e" }}>
              {formatPct(item.tacos_week as number)}
            </Text>
          );
        },
      },
    ],
    [collapsedGroups, onToggleExpand],
  );

  const filteredData = useMemo(() => {
    return data.filter((item) => {
      let matches = true;
      if (filters["product"]) {
        const productVal = String(item.product || "").toLowerCase();
        const skuVal = String(item.sku || "").toLowerCase();
        const searchVal = String(filters["product"]).toLowerCase();
        if (!productVal.includes(searchVal) && !skuVal.includes(searchVal)) {
          matches = false;
        }
      }
      if (filters["decision"]) {
        const decisions = Array.isArray(filters["decision"])
          ? filters["decision"]
          : [filters["decision"]];
        if (decisions.length > 0) {
          const itemDecision = (item.decision as string) || "Manter";
          if (!decisions.includes(itemDecision)) {
            matches = false;
          }
        }
      }
      return matches;
    });
  }, [data, filters]);

  // Pre-compute totals per group and inject group-header rows
  const dataWithGroupHeaders = useMemo(() => {
    const groups = new Map<string, AdsItem[]>();
    for (const item of filteredData) {
      const bucket = groups.get(item.category);
      if (bucket) bucket.push(item);
      else groups.set(item.category, [item]);
    }

    const rows: AdsItem[] = [];
    for (const [groupKey, items] of groups) {
      const budget = items.reduce((acc, i) => acc + i.budget, 0);
      const spent = items.reduce((acc, i) => acc + i.spent, 0);
      const ads = items.reduce((acc, i) => acc + i.ads, 0);
      const total = items.reduce((acc, i) => acc + i.total, 0);
      const usage = budget > 0 ? (spent / budget) * 100 : 0;

      const totalAdsRevenue = items.reduce((acc, i) => {
        const rev =
          i.acos_week && i.acos_week > 0 ? i.spent / (i.acos_week / 100) : 0;
        return acc + rev;
      }, 0);

      const totalGrossRevenue = items.reduce((acc, i) => {
        const rev =
          i.tacos_week && i.tacos_week > 0 ? i.spent / (i.tacos_week / 100) : 0;
        return acc + rev;
      }, 0);

      const acos = totalAdsRevenue > 0 ? (spent / totalAdsRevenue) * 100 : 0;
      const tacos =
        totalGrossRevenue > 0 ? (spent / totalGrossRevenue) * 100 : 0;

      // Group header row — same shape as AdsItem so renderCell sees it
      const headerRow: AdsItem = {
        id: `__group_${groupKey}`,
        [IS_GROUP_HEADER]: true,
        __count: items.length,
        category: groupKey,
        product: groupKey,
        sku: "",
        decision: "",
        budget,
        spent,
        usage,
        ads,
        total,
        acos_week: acos,
        tacos_week: tacos,
      };

      rows.push(headerRow);
      if (!collapsedGroups.has(groupKey)) {
        rows.push(...items);
      }
    }
    return rows;
  }, [filteredData, collapsedGroups]);

  // Custom plugin: handle group headers and daily containers
  const rowPlugin = useMemo<TablePlugin<AdsItem>>(
    () => ({
      transformBodyRow(props: BodyRowRenderProps, item: AdsItem) {
        if (item.isDailyRowContainer && renderExpandedRow) {
          return {
            ...props,
            children: (
              <td colSpan={columns.length} style={{ padding: 0 }}>
                {renderExpandedRow(item)}
              </td>
            ),
          };
        }
        if (!item[IS_GROUP_HEADER]) return props;
        const groupKey = item.category;
        const collapsed = collapsedGroups.has(groupKey);
        return {
          ...props,
          htmlProps: {
            ...((props.htmlProps as Record<string, unknown>) ?? {}),
            onClick: () =>
              setCollapsedGroups((prev) => {
                const next = new Set(prev);
                next.has(groupKey) ? next.delete(groupKey) : next.add(groupKey);
                return next;
              }),
            "aria-expanded": !collapsed,
            style: {
              cursor: "pointer",
              backgroundColor: "var(--color-surface-raised, #f8fafc)",
            },
          },
        };
      },
    }),
    [collapsedGroups, renderExpandedRow],
  );

  return (
    <Card
      className="font-sans text-slate-900"
      style={{
        padding: "16px",
        overflow: "hidden",
        fontFamily: "var(--font-geist), ui-sans-serif, system-ui, sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          paddingBottom: "16px",
          borderBottom: "1px solid #e2e8f0",
          marginBottom: "16px",
        }}
      >
        <HStack gap={4} vAlign="center">
          {/* Seletor de Período via DropdownMenu Astryx */}
          <DropdownMenu
            button={{
              variant: "ghost",
              label: `${currentMonday.toLocaleDateString("pt-BR")} - ${weekEnd.toLocaleDateString("pt-BR")}`,
            }}
          >
            {(() => {
              const todayMonday = getMonday(new Date());
              const formatRange = (monday: Date) => {
                const sunday = new Date(monday);
                sunday.setDate(sunday.getDate() + 6);
                return `${monday.toLocaleDateString("pt-BR")} - ${sunday.toLocaleDateString("pt-BR")}`;
              };

              const dates = [
                new Date(todayMonday.getTime() - 7 * 3 * 24 * 60 * 60 * 1000), // -3
                new Date(todayMonday.getTime() - 7 * 2 * 24 * 60 * 60 * 1000), // -2
                new Date(todayMonday.getTime() - 7 * 1 * 24 * 60 * 60 * 1000), // -1
                todayMonday, // atual
                new Date(todayMonday.getTime() + 7 * 1 * 24 * 60 * 60 * 1000), // +1
              ];

              const historyDates = Array.from(
                { length: 52 },
                (_, i) =>
                  new Date(
                    todayMonday.getTime() - 7 * (i + 4) * 24 * 60 * 60 * 1000,
                  ),
              );

              const groupedHistory: Record<number, Record<string, Date[]>> = {};
              historyDates.forEach((date) => {
                const year = date.getFullYear();
                const month = date.toLocaleDateString("pt-BR", {
                  month: "long",
                });
                const monthCap = month.charAt(0).toUpperCase() + month.slice(1);

                if (!groupedHistory[year]) groupedHistory[year] = {};
                if (!groupedHistory[year][monthCap])
                  groupedHistory[year][monthCap] = [];
                groupedHistory[year][monthCap].push(date);
              });

              return (
                <>
                  {dates.map((date, idx) => (
                    <DropdownMenuItem
                      key={idx}
                      onClick={() => onSelectWeek && onSelectWeek(date)}
                      label={
                        <span
                          style={{
                            fontWeight:
                              currentMonday.getTime() === date.getTime()
                                ? "bold"
                                : "normal",
                          }}
                        >
                          {formatRange(date)}
                        </span>
                      }
                    />
                  ))}
                  <Divider />
                  <DropdownMenuSubMenu label="Histórico">
                    {Object.entries(groupedHistory).map(([year, months]) => (
                      <DropdownMenuSubMenu key={year} label={year}>
                        {Object.entries(months).map(([month, monthDates]) => (
                          <DropdownMenuSubMenu key={month} label={month}>
                            {monthDates.map((date, idx) => (
                              <DropdownMenuItem
                                key={idx}
                                onClick={() =>
                                  onSelectWeek && onSelectWeek(date)
                                }
                                label={
                                  <span
                                    style={{
                                      fontWeight:
                                        currentMonday.getTime() ===
                                        date.getTime()
                                          ? "bold"
                                          : "normal",
                                    }}
                                  >
                                    {formatRange(date)}
                                  </span>
                                }
                              />
                            ))}
                          </DropdownMenuSubMenu>
                        ))}
                      </DropdownMenuSubMenu>
                    ))}
                  </DropdownMenuSubMenu>
                </>
              );
            })()}
          </DropdownMenu>
        </HStack>

        <HStack gap={2} vAlign="center">
          <ButtonGroup label="Ações de planilha">
            <Button
              onClick={() => setIsDecisionsModalOpen(true)}
              label="Decisão"
              variant="secondary"
              size="md"
              style={{ fontWeight: "normal" }}
            />
            <Button
              onClick={onImportCsv}
              label="Importar Planilha"
              variant="secondary"
              size="md"
              style={{ fontWeight: "normal" }}
            />
            <Button
              onClick={onExportExcel}
              label="Exportar Planilha"
              variant="secondary"
              size="md"
              style={{ fontWeight: "normal" }}
            />
          </ButtonGroup>

          <div style={{ position: "relative" }}>
            <ButtonGroup label="Ações de planejamento">
              <Button
                onClick={onNewPlan}
                label="Novo planejamento"
                size="md"
                style={{
                  backgroundColor: "#18181b",
                  color: "#ffffff",
                  borderColor: "#18181b",
                  fontWeight: "normal",
                  borderRight: "1px solid rgba(255, 255, 255, 0.2)",
                }}
              />
              <Button
                label="Abrir menu de opções"
                isIconOnly
                icon={<ChevronDown style={{ width: 14, height: 14 }} />}
                size="md"
                style={{
                  backgroundColor: "#18181b",
                  color: "#ffffff",
                  borderColor: "#18181b",
                }}
                onClick={() => setIsPlanMenuOpen((prev) => !prev)}
              />
            </ButtonGroup>

            {isPlanMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 4px)",
                  right: 0,
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "6px",
                  boxShadow:
                    "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
                  zIndex: 100,
                  minWidth: "130px",
                  padding: "4px 0",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setIsPlanMenuOpen(false);
                    if (onToggleDeleteMode) {
                      onToggleDeleteMode();
                    } else {
                      onBatchDelete();
                    }
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 12px",
                    fontSize: "13px",
                    fontWeight: 400,
                    color: "#ef4444",
                    backgroundColor: "transparent",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.backgroundColor = "#fef2f2")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.backgroundColor = "transparent")
                  }
                >
                  <Trash2 style={{ width: 14, height: 14 }} />
                  {isDeleting ? "Concluir Exclusão" : "Excluir"}
                </button>
              </div>
            )}
          </div>
        </HStack>
      </div>

      {/* Main Table */}
      <Table
        data={dataWithGroupHeaders}
        columns={columns}
        density="compact"
        verticalAlign="middle"
        dividers="rows"
        hasHover
        plugins={{ groupedRows: rowPlugin, filter: filterPlugin }}
      />
      {/* Modal */}
      <ManageDecisionsModal
        open={isDecisionsModalOpen}
        onOpenChange={setIsDecisionsModalOpen}
      />
    </Card>
  );
}
