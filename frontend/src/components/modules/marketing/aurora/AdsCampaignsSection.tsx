"use client";

import { Fragment, useDeferredValue, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Columns3,
  Download,
  Equal,
  List,
  ListFilter,
  Pause,
  Plus,
  Search,
  TrendingUp,
  Upload,
} from "lucide-react";
import type * as ExcelJSType from "exceljs";
import { toast } from "sonner";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import type { AdSpendWeeklyGrid } from "@/hooks/use-ads";
import type { AdsEditDayTarget } from "@/components/modules/marketing/aurora/AdsEditDayDialog";
import {
  buildExcelColumnName,
  consolidateAdsRangeRows,
  enumerateDatesInRange,
  formatDateLabel,
  formatMarketplaceLabel,
  getWeekdayShort,
} from "@/components/modules/sales/ads-utils";
import { ProductThumbnail } from "@/components/ui/product-thumbnail";
import { Spinner } from "@/components/ui/spinner";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  CAMPAIGN_ACTION_OPTIONS,
  fmtInt,
  fmtMoney,
  fmtPct1,
  getAdsChannelMeta,
  type AdsChannelId,
  type AggregatedAdsStats,
  type CampaignActionStatus,
  type ConcreteAdsChannelId,
  type ConsolidatedAdCampaign,
} from "./central-ads.types";
import styles from "./central-ads.module.css";

const SOFT_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export interface AdsCampaignsSectionProps {
  compact: boolean;
  campaigns: ConsolidatedAdCampaign[];
  stats: AggregatedAdsStats;
  dateRange: { start: string; end: string };
  rawGrid: AdSpendWeeklyGrid[];
  isLoading: boolean;
  selectedChannel: AdsChannelId;
  onSelectChannel: (channel: AdsChannelId) => void;
  onOpenCampaignsView?: () => void;
  onOpenImporter: (importer: "shopee" | "meli" | "tiktok") => void;
  onOpenWorkbench: () => void;
  onOpenNewPlan: () => void;
  onOpenDayPlan?: (prefill: {
    sku: string;
    channel: ConcreteAdsChannelId;
    date: string;
    budget?: number;
  }) => void;
  onEditDay?: (target: AdsEditDayTarget) => void;
  onExportCsv?: () => void;
  pendingCount: number;
  onlyPending: boolean;
  onToggleOnlyPending: () => void;
  selectedCampaign: ConsolidatedAdCampaign | null;
  onSelectCampaign: (campaign: ConsolidatedAdCampaign | null) => void;
  actionsMap: Record<string, CampaignActionStatus>;
  onActionChange: (campaignId: string, action: CampaignActionStatus) => void;
  requestedViewMode?: "list" | "week" | null;
  onRequestedViewModeHandled?: () => void;
}

type SortKey = "name" | "channel" | "spend" | "revenue" | "orders" | "acos" | "tacos" | "action";
type SortDirection = "asc" | "desc";
type ViewMode = "list" | "week";
type ActionFilter = CampaignActionStatus | "all";

const DEFAULT_ACTION: CampaignActionStatus = CAMPAIGN_ACTION_OPTIONS[0]?.id ?? "keep";

function rowDelay(index: number, step = 0.035, max = 0.24): number {
  return Math.min(Math.max(index, 0) * step, max);
}

const ACTION_LABEL: Record<CampaignActionStatus, string> = {
  keep: "Manter",
  scale: "Escalar",
  optimize: "Otimizar",
  reduce: "Reduzir",
  pause: "Pausar",
};

function actionLabel(action: CampaignActionStatus): string {
  return (
    CAMPAIGN_ACTION_OPTIONS.find((option) => option.id === action)?.label ??
    ACTION_LABEL[action] ??
    action
  );
}

function actionIconElement(action: CampaignActionStatus, className: string) {
  if (action === "scale") return <TrendingUp className={className} aria-hidden="true" />;
  if (action === "optimize") return <ArrowUpRight className={className} aria-hidden="true" />;
  if (action === "reduce") return <ArrowDownRight className={className} aria-hidden="true" />;
  if (action === "pause") return <Pause className={className} aria-hidden="true" />;
  return <Equal className={className} aria-hidden="true" />;
}

function actionClass(action: CampaignActionStatus): string {
  if (action === "scale") return styles.actScale;
  if (action === "optimize") return styles.actOptimize;
  if (action === "reduce") return styles.actReduce;
  if (action === "pause") return styles.actPause;
  return styles.actKeep;
}

function foldText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function hasDistinctCampaignName(campaign: {
  productName: string;
  campaignName: string;
}): boolean {
  const campaignName = campaign.campaignName.trim();
  if (!campaignName) return false;
  return foldText(campaignName) !== foldText(campaign.productName.trim());
}

function campaignSubtitle(campaign: ConsolidatedAdCampaign): string {
  const campaignName = campaign.campaignName.trim();
  const sku = campaign.sku.trim();
  const channelLabel = campaign.channelLabel.trim();
  const parts = hasDistinctCampaignName(campaign)
    ? [campaignName, sku]
    : [channelLabel, sku];
  return parts.filter(Boolean).join(" · ");
}

function weekCampaignSubtitle(campaign: ConsolidatedAdCampaign): string {
  const campaignName = campaign.campaignName.trim();
  const sku = campaign.sku.trim();
  const channelLabel = campaign.channelLabel.trim();
  const parts = [
    hasDistinctCampaignName(campaign) ? campaignName : "",
    channelLabel,
    sku,
  ];
  return parts.filter(Boolean).join(" · ");
}

const plainMoneyFormatter = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPlainMoney(value: number): string {
  return plainMoneyFormatter.format(Number.isFinite(value) ? value : 0);
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const iso = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function buildWeekDates(referenceIso: string): string[] {
  const reference = parseIsoDate(referenceIso) ?? new Date();
  const mondayOffset = (reference.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(reference);
    day.setDate(reference.getDate() - mondayOffset + index);
    return toIsoDate(day);
  });
}

function formatWeekdayShort(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  return date
    .toLocaleDateString("pt-BR", { weekday: "short" })
    .replace(".", "");
}

function isPendingCampaign(campaign: ConsolidatedAdCampaign): boolean {
  return !campaign.hasData || campaign.spend <= 0;
}

function ChannelMark({ channelId }: { channelId: ConcreteAdsChannelId }) {
  const meta = getAdsChannelMeta(channelId);
  return (
    <span
      className={cn(styles.marketMark, meta.darkBg && styles.marketMarkDark)}
      title={meta.label}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={meta.logo} alt="" />
    </span>
  );
}

function ActionChipContent({ action }: { action: CampaignActionStatus }) {
  return (
    <>
      {actionIconElement(action, "size-3")}
      {actionLabel(action)}
    </>
  );
}

function CampaignActionMenu({
  campaign,
  status,
  onActionChange,
}: {
  campaign: ConsolidatedAdCampaign;
  status: CampaignActionStatus;
  onActionChange: (campaignId: string, action: CampaignActionStatus) => void;
}) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();
  const label = `Ação de ${campaign.campaignName}: ${actionLabel(status)}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <motion.button
          type="button"
          className={cn(styles.adAction, actionClass(status))}
          title={`${label} (alterar)`}
          aria-label={`${label}. Alterar ação`}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.95, transition: { duration: 0.12, ease: AURORA_EASE } }
          }
          onClick={(event) => event.stopPropagation()}
        >
          <motion.span
            key={status}
            className="inline-flex items-center gap-1"
            initial={
              reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 2 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: AURORA_EASE }
            }
          >
            <ActionChipContent action={status} />
          </motion.span>
          <ChevronDown className="size-3" aria-hidden="true" />
        </motion.button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-52 p-1.5"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="flex flex-col gap-0.5"
          role="menu"
          aria-label={`Ações para ${campaign.campaignName}`}
        >
          {CAMPAIGN_ACTION_OPTIONS.map((option, index) => {
            const selected = option.id === status;
            return (
              <motion.button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted",
                  selected && "bg-muted/70 text-foreground",
                )}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.24,
                        ease: AURORA_EASE,
                        delay: Math.min(index * 0.035, 0.16),
                      }
                }
                whileTap={
                  reducedMotion
                    ? undefined
                    : { scale: 0.98, transition: { duration: 0.1, ease: AURORA_EASE } }
                }
                onClick={(event) => {
                  event.stopPropagation();
                  onActionChange(campaign.id, option.id);
                  setOpen(false);
                }}
              >
                <span
                  className={cn(
                    "inline-flex size-5 items-center justify-center rounded-md",
                    actionClass(option.id),
                  )}
                  aria-hidden="true"
                >
                  {actionIconElement(option.id, "size-3")}
                </span>
                <span className="flex-1">{option.label}</span>
                {selected ? <span aria-hidden="true">•</span> : null}
              </motion.button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AdsCampaignsSection({
  compact,
  campaigns,
  stats,
  dateRange,
  rawGrid,
  isLoading,
  selectedChannel,
  onSelectChannel,
  onOpenCampaignsView,
  onOpenImporter,
  onOpenWorkbench,
  onOpenNewPlan,
  onOpenDayPlan,
  onEditDay,
  onExportCsv,
  pendingCount,
  onlyPending,
  onToggleOnlyPending,
  onSelectCampaign,
  actionsMap,
  onActionChange,
  requestedViewMode,
  onRequestedViewModeHandled,
}: AdsCampaignsSectionProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!requestedViewMode) return;
    setViewMode(requestedViewMode);
    onRequestedViewModeHandled?.();
  }, [requestedViewMode, onRequestedViewModeHandled]);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("all");
  const [sortKey, setSortKey] = useState<SortKey>("spend");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [filterOpen, setFilterOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [expandedSkus, setExpandedSkus] = useState<Set<string>>(() => new Set());

  const toggleExpand = (groupKey: string) => {
    setExpandedSkus((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const resolvedAction = (campaignId: string): CampaignActionStatus =>
    actionsMap[campaignId] ?? DEFAULT_ACTION;

  const deferredSearch = useDeferredValue(search);

  const searchIndexByCampaignId = useMemo(() => {
    const index = new Map<string, string>();
    for (const campaign of campaigns) {
      index.set(
        campaign.id,
        foldText(
          [
            campaign.productName,
            campaign.campaignName,
            campaign.sku,
            campaign.channelLabel,
          ].join(" "),
        ),
      );
    }
    return index;
  }, [campaigns]);

  const searchedCampaigns = useMemo(() => {
    const query = foldText(deferredSearch.trim());
    return campaigns.filter((campaign) => {
      if (onlyPending && !isPendingCampaign(campaign)) return false;
      const action = actionsMap[campaign.id] ?? DEFAULT_ACTION;
      if (actionFilter !== "all" && action !== actionFilter) return false;
      if (!query) return true;
      const haystack = searchIndexByCampaignId.get(campaign.id) ?? "";
      return haystack.includes(query);
    });
  }, [campaigns, deferredSearch, onlyPending, actionFilter, actionsMap, searchIndexByCampaignId]);

  const sortedCampaigns = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    const comparable = (campaign: ConsolidatedAdCampaign): string | number | null => {
      switch (sortKey) {
        case "name":
          return `${campaign.productName} ${campaign.campaignName}`.toLocaleLowerCase("pt-BR");
        case "channel":
          return campaign.channelLabel.toLocaleLowerCase("pt-BR");
        case "spend":
          return campaign.hasData ? campaign.spend : null;
        case "revenue":
          return campaign.hasData ? campaign.revenue : null;
        case "orders":
          return campaign.hasData ? campaign.orders : null;
        case "acos":
          return campaign.acos;
        case "tacos":
          return campaign.tacos;
        case "action":
          return actionLabel(actionsMap[campaign.id] ?? DEFAULT_ACTION);
        default:
          return null;
      }
    };
    return [...searchedCampaigns].sort((a, b) => {
      const left = comparable(a);
      const right = comparable(b);
      if (left == null && right == null) return 0;
      if (left == null) return 1;
      if (right == null) return -1;
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return String(left).localeCompare(String(right), "pt-BR") * direction;
    });
  }, [searchedCampaigns, sortKey, sortDirection, actionsMap]);

  const productGroups = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    const groupKeyOf = (campaign: ConsolidatedAdCampaign): string =>
      campaign.sku.trim().toLowerCase() || campaign.productName.trim().toLowerCase();

    const grouped = new Map<string, ConsolidatedAdCampaign[]>();
    sortedCampaigns.forEach((campaign) => {
      const key = groupKeyOf(campaign);
      const existing = grouped.get(key);
      if (existing) existing.push(campaign);
      else grouped.set(key, [campaign]);
    });

    const groups = Array.from(grouped.entries()).map(([key, rows]) => {
      const spend = rows.reduce((sum, row) => sum + (row.hasData ? row.spend : 0), 0);
      const budget = rows.reduce((sum, row) => sum + row.budget, 0);
      const revenue = rows.reduce((sum, row) => sum + (row.hasData ? row.revenue : 0), 0);
      const orders = rows.reduce((sum, row) => sum + (row.hasData ? row.orders : 0), 0);
      const hasData = rows.some((row) => row.hasData);
      const acos = revenue > 0 ? (spend / revenue) * 100 : null;
      // Cada campanha é uma combinação (produto/SKU, canal): o backend calcula
      // total_sales_revenue por (SKU, marketplace), então as bases por canal são
      // disjuntas e podem ser somadas sem duplicar a receita do produto.
      const totalSalesRevenue = rows.reduce(
        (sum, row) =>
          sum +
          row.days.reduce(
            (daySum, day) => daySum + (day.total_sales_revenue || 0),
            0,
          ),
        0,
      );
      const tacos = totalSalesRevenue > 0 ? (spend / totalSalesRevenue) * 100 : null;
      const first = rows[0];
      const actionIds = Array.from(new Set(rows.map((row) => resolvedAction(row.id))));
      return {
        key,
        rows,
        productName: first.productName,
        sku: first.sku,
        imageUrl: first.imageUrl,
        spend,
        budget,
        revenue,
        orders,
        hasData,
        acos,
        tacos,
        commonAction: actionIds.length === 1 ? actionIds[0] : null,
      };
    });

    const comparable = (
      group: (typeof groups)[number],
    ): string | number | null => {
      switch (sortKey) {
        case "name":
          return group.productName.toLocaleLowerCase("pt-BR");
        case "channel":
          return group.rows
            .map((row) => row.channelLabel)
            .join(" ")
            .toLocaleLowerCase("pt-BR");
        case "spend":
          return group.hasData ? group.spend : null;
        case "revenue":
          return group.hasData ? group.revenue : null;
        case "orders":
          return group.hasData ? group.orders : null;
        case "acos":
          return group.acos;
        case "tacos":
          return group.tacos;
        case "action":
          return actionLabel(group.commonAction ?? resolvedAction(group.rows[0].id));
        default:
          return null;
      }
    };

    return groups.sort((a, b) => {
      const left = comparable(a);
      const right = comparable(b);
      if (left == null && right == null) return 0;
      if (left == null) return 1;
      if (right == null) return -1;
      if (typeof left === "number" && typeof right === "number") {
        return (left - right) * direction;
      }
      return String(left).localeCompare(String(right), "pt-BR") * direction;
    });
    // actionsMap drives resolvedAction through the closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedCampaigns, sortKey, sortDirection, actionsMap]);

  const isWeekView = !compact && viewMode === "week";
  const filteredRows = searchedCampaigns;
  const todayIso = toIsoDate(new Date());

  const weekDates = useMemo(() => {
    const dataDates: string[] = [];
    const collectDataDate = (day: {
      date?: string | null;
      budget?: number | null;
      spent?: number | null;
    }) => {
      const hasValue = (day.budget ?? 0) > 0 || (day.spent ?? 0) > 0;
      const iso = day.date?.slice(0, 10);
      if (!hasValue || !iso || parseIsoDate(iso) === null) return;
      dataDates.push(iso);
    };
    filteredRows.forEach((campaign) => campaign.days.forEach(collectDataDate));
    rawGrid.forEach((week) => (week.days ?? []).forEach(collectDataDate));
    const mostRecentDataDate = dataDates.sort().at(-1);
    const referenceCandidates = [
      mostRecentDataDate,
      rawGrid[0]?.week_start_date,
      rawGrid[0]?.days?.[0]?.date,
    ];
    const referenceIso = referenceCandidates.find((value) => parseIsoDate(value) !== null);
    return buildWeekDates(referenceIso ?? toIsoDate(new Date()));
  }, [filteredRows, rawGrid]);

  const handleOpenDay = (
    campaign: ConsolidatedAdCampaign,
    date: string,
    budget: number,
  ) => {
    if (onEditDay) {
      const matchedDay = campaign.days.find((entry) => entry.date === date) ?? null;
      onEditDay({ campaign, date, day: matchedDay });
      return;
    }
    if (onOpenDayPlan) {
      onOpenDayPlan({ sku: campaign.sku, channel: campaign.channelId, date, budget });
      return;
    }
    onOpenNewPlan();
  };

  const handleExportSpreadsheet = async () => {
    if (onExportCsv) {
      onExportCsv();
      return;
    }
    if (isExporting) return;

    const periodDates = enumerateDatesInRange(dateRange.start, dateRange.end);
    if (periodDates.length === 0) {
      toast.error("Período de exportação inválido.");
      return;
    }

    setIsExporting(true);
    try {
      const exportRows = consolidateAdsRangeRows(rawGrid, dateRange.start, dateRange.end)
        .slice()
        .sort((a, b) => {
          const nameA = (a.product_name || a.group_code || a.product_sku || "").toLocaleLowerCase("pt-BR");
          const nameB = (b.product_name || b.group_code || b.product_sku || "").toLocaleLowerCase("pt-BR");
          const byName = nameA.localeCompare(nameB, "pt-BR");
          if (byName !== 0) return byName;
          return formatMarketplaceLabel(a.marketplace ?? a.channel).localeCompare(
            formatMarketplaceLabel(b.marketplace ?? b.channel),
            "pt-BR",
          );
        });

      if (exportRows.length === 0) {
        toast.error("Não há dados de Ads para exportar neste período.");
        return;
      }

      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Pareto";
      workbook.created = new Date();

      const darkBg: ExcelJSType.FillPattern = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F172A" },
      };
      const summaryBg: ExcelJSType.FillPattern = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE2E8F0" },
      };
      const stripeBg: ExcelJSType.FillPattern = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF8FAFC" },
      };
      const whiteBold: Partial<ExcelJSType.Font> = {
        name: "Segoe UI",
        size: 11,
        bold: true,
        color: { argb: "FFFFFFFF" },
      };
      const titleFont: Partial<ExcelJSType.Font> = {
        name: "Segoe UI",
        size: 14,
        bold: true,
        color: { argb: "FF0F172A" },
      };
      const boldFont: Partial<ExcelJSType.Font> = {
        name: "Segoe UI",
        size: 11,
        bold: true,
        color: { argb: "FF0F172A" },
      };
      const thinBorder: Partial<ExcelJSType.Borders> = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      const currencyFmt = '"R$" #,##0.00';
      const pctFmt = "0.0%";
      const intFmt = "#,##0";

      const numeric = (value: number | null | undefined): number => {
        const parsed = Number(value ?? 0);
        return Number.isFinite(parsed) ? parsed : 0;
      };

      const styleHeaderRow = (row: ExcelJSType.Row) => {
        row.height = 20;
        row.eachCell((cell) => {
          cell.fill = darkBg;
          cell.font = whiteBold;
          cell.alignment = { horizontal: "center", vertical: "middle" };
          cell.border = thinBorder;
        });
      };

      const styleBodyCell = (
        cell: ExcelJSType.Cell,
        options?: {
          numFmt?: string;
          align?: "left" | "center" | "right";
          fill?: ExcelJSType.FillPattern;
          bold?: boolean;
        },
      ) => {
        cell.border = thinBorder;
        cell.font = options?.bold
          ? boldFont
          : { name: "Segoe UI", size: 10 };
        cell.alignment = {
          horizontal: options?.align ?? "left",
          vertical: "middle",
        };
        if (options?.numFmt) cell.numFmt = options.numFmt;
        if (options?.fill) cell.fill = options.fill;
      };

      const periodLabel = `${formatDateLabel(dateRange.start)} a ${formatDateLabel(dateRange.end)}`;
      const addTitleRow = (sheet: ExcelJSType.Worksheet, title: string, totalCols: number) => {
        const titleRow = sheet.getRow(1);
        titleRow.getCell(1).value = title;
        titleRow.getCell(1).font = titleFont;
        titleRow.getCell(1).alignment = { vertical: "middle" };
        titleRow.height = 26;
        if (totalCols > 1) sheet.mergeCells(1, 1, 1, totalCols);
      };

      const sumDays = (
        row: AdSpendWeeklyGrid,
        field:
          | "budget"
          | "spent"
          | "revenue"
          | "orders_with_ads"
          | "total_orders"
          | "total_sales_revenue",
      ) =>
        (row.days ?? []).reduce((sum, day) => sum + numeric(day[field]), 0);

      const totalsOfRow = (row: AdSpendWeeklyGrid) => {
        const budget = sumDays(row, "budget");
        const spent = sumDays(row, "spent");
        const adsRevenue = sumDays(row, "revenue");
        const adsOrders = sumDays(row, "orders_with_ads");
        const totalSalesRevenue = sumDays(row, "total_sales_revenue");
        return {
          budget,
          spent,
          adsRevenue,
          adsOrders,
          totalSalesRevenue,
          acos: adsRevenue > 0 ? spent / adsRevenue : null,
          tacos: totalSalesRevenue > 0 ? spent / totalSalesRevenue : null,
        };
      };

      // --- Aba "Resumo": totais do período por produto/canal/categoria ---
      const summaryHeaders = [
        { label: "Produto", width: 44 },
        { label: "SKU", width: 18 },
        { label: "Canal", width: 18 },
        { label: "Categoria", width: 14 },
        { label: "Orçamento", width: 18 },
        { label: "Investimento", width: 18 },
        { label: "Receita Ads", width: 18 },
        { label: "Pedidos Ads", width: 14 },
        { label: "Receita Total", width: 18 },
        { label: "ACOS", width: 12 },
        { label: "TACOS", width: 12 },
      ];
      const summarySheet = workbook.addWorksheet("Resumo", {
        views: [{ state: "frozen", ySplit: 2, showGridLines: true }],
      });
      summaryHeaders.forEach((col, index) => {
        summarySheet.getColumn(index + 1).width = col.width;
      });
      addTitleRow(summarySheet, `Ads · Pareto · ${periodLabel}`, summaryHeaders.length);
      const summaryHeaderRow = summarySheet.getRow(2);
      summaryHeaders.forEach((col, index) => {
        summaryHeaderRow.getCell(index + 1).value = col.label;
      });
      styleHeaderRow(summaryHeaderRow);

      let totalBudget = 0;
      let totalSpent = 0;
      let totalAdsRevenue = 0;
      let totalAdsOrders = 0;
      let totalSalesRevenue = 0;

      exportRows.forEach((row, index) => {
        const totals = totalsOfRow(row);
        totalBudget += totals.budget;
        totalSpent += totals.spent;
        totalAdsRevenue += totals.adsRevenue;
        totalAdsOrders += totals.adsOrders;
        totalSalesRevenue += totals.totalSalesRevenue;

        const excelRow = summarySheet.getRow(index + 3);
        const fill = index % 2 === 0 ? undefined : stripeBg;
        excelRow.getCell(1).value = row.product_name || row.group_code || row.product_sku || "—";
        excelRow.getCell(2).value = row.product_sku || row.group_code || "—";
        excelRow.getCell(3).value = formatMarketplaceLabel(row.marketplace ?? row.channel);
        excelRow.getCell(4).value = row.ads_category || "Geral";
        excelRow.getCell(5).value = totals.budget;
        excelRow.getCell(6).value = totals.spent;
        excelRow.getCell(7).value = totals.adsRevenue;
        excelRow.getCell(8).value = totals.adsOrders;
        excelRow.getCell(9).value = totals.totalSalesRevenue;
        excelRow.getCell(10).value = totals.acos != null ? totals.acos : "--";
        excelRow.getCell(11).value = totals.tacos != null ? totals.tacos : "--";

        styleBodyCell(excelRow.getCell(1), { fill });
        styleBodyCell(excelRow.getCell(2), { fill });
        styleBodyCell(excelRow.getCell(3), { fill });
        styleBodyCell(excelRow.getCell(4), { fill, align: "center" });
        styleBodyCell(excelRow.getCell(5), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(6), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(7), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(8), { fill, numFmt: intFmt, align: "right" });
        styleBodyCell(excelRow.getCell(9), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(10), { fill, numFmt: pctFmt, align: "right" });
        styleBodyCell(excelRow.getCell(11), { fill, numFmt: pctFmt, align: "right" });
      });

      const summaryTotalRow = summarySheet.getRow(exportRows.length + 3);
      summaryTotalRow.getCell(1).value = "TOTAL DO PERÍODO";
      summaryTotalRow.getCell(5).value = totalBudget;
      summaryTotalRow.getCell(6).value = totalSpent;
      summaryTotalRow.getCell(7).value = totalAdsRevenue;
      summaryTotalRow.getCell(8).value = totalAdsOrders;
      summaryTotalRow.getCell(9).value = totalSalesRevenue;
      summaryTotalRow.getCell(10).value =
        totalAdsRevenue > 0 ? totalSpent / totalAdsRevenue : "--";
      summaryTotalRow.getCell(11).value =
        totalSalesRevenue > 0 ? totalSpent / totalSalesRevenue : "--";
      for (let col = 1; col <= summaryHeaders.length; col += 1) {
        const numFmt =
          col === 5 || col === 6 || col === 7 || col === 9
            ? currencyFmt
            : col === 8
              ? intFmt
              : col === 10 || col === 11
                ? pctFmt
                : undefined;
        styleBodyCell(summaryTotalRow.getCell(col), {
          fill: summaryBg,
          bold: true,
          numFmt,
          align: col >= 4 ? (col === 4 ? "center" : "right") : "left",
        });
      }
      summarySheet.autoFilter = `A2:${buildExcelColumnName(summaryHeaders.length)}${exportRows.length + 2}`;

      // --- Aba "Investimento por dia": uma coluna por dia + totais ---
      const dayHeaders = [
        "Produto",
        "Canal",
        "SKU",
        ...periodDates.map((date) => `${getWeekdayShort(date)} ${formatDateLabel(date)}`),
        "Investimento total",
        "Receita Ads",
        "Pedidos Ads",
        "ACOS",
        "TACOS",
      ];
      const dayFirstTotalCol = 3 + periodDates.length + 1;
      const daySheet = workbook.addWorksheet("Investimento por dia", {
        views: [{ state: "frozen", ySplit: 2, xSplit: 3, showGridLines: true }],
      });
      daySheet.getColumn(1).width = 44;
      daySheet.getColumn(2).width = 18;
      daySheet.getColumn(3).width = 18;
      periodDates.forEach((_, index) => {
        daySheet.getColumn(4 + index).width = 14;
      });
      daySheet.getColumn(dayFirstTotalCol).width = 18;
      daySheet.getColumn(dayFirstTotalCol + 1).width = 18;
      daySheet.getColumn(dayFirstTotalCol + 2).width = 13;
      daySheet.getColumn(dayFirstTotalCol + 3).width = 11;
      daySheet.getColumn(dayFirstTotalCol + 4).width = 11;

      addTitleRow(daySheet, `Investimento diário · ${periodLabel}`, dayHeaders.length);
      const dayHeaderRow = daySheet.getRow(2);
      dayHeaders.forEach((label, index) => {
        dayHeaderRow.getCell(index + 1).value = label;
      });
      styleHeaderRow(dayHeaderRow);

      const dailySpentTotals = periodDates.map(() => 0);
      exportRows.forEach((row, index) => {
        const totals = totalsOfRow(row);
        const dayMap = new Map((row.days ?? []).map((day) => [day.date, day]));
        const excelRow = daySheet.getRow(index + 3);
        const fill = index % 2 === 0 ? undefined : stripeBg;
        excelRow.getCell(1).value = row.product_name || row.group_code || row.product_sku || "—";
        excelRow.getCell(2).value = formatMarketplaceLabel(row.marketplace ?? row.channel);
        excelRow.getCell(3).value = row.product_sku || row.group_code || "—";
        styleBodyCell(excelRow.getCell(1), { fill });
        styleBodyCell(excelRow.getCell(2), { fill, align: "center" });
        styleBodyCell(excelRow.getCell(3), { fill, align: "center" });

        periodDates.forEach((date, dateIndex) => {
          const spent = numeric(dayMap.get(date)?.spent);
          dailySpentTotals[dateIndex] += spent;
          const cell = excelRow.getCell(4 + dateIndex);
          cell.value = spent;
          styleBodyCell(cell, { fill, numFmt: currencyFmt, align: "right" });
        });

        const totalStart = dayFirstTotalCol;
        excelRow.getCell(totalStart).value = totals.spent;
        excelRow.getCell(totalStart + 1).value = totals.adsRevenue;
        excelRow.getCell(totalStart + 2).value = totals.adsOrders;
        excelRow.getCell(totalStart + 3).value = totals.acos ?? "--";
        excelRow.getCell(totalStart + 4).value = totals.tacos ?? "--";
        styleBodyCell(excelRow.getCell(totalStart), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(totalStart + 1), { fill, numFmt: currencyFmt, align: "right" });
        styleBodyCell(excelRow.getCell(totalStart + 2), { fill, numFmt: intFmt, align: "right" });
        styleBodyCell(excelRow.getCell(totalStart + 3), { fill, numFmt: pctFmt, align: "right" });
        styleBodyCell(excelRow.getCell(totalStart + 4), { fill, numFmt: pctFmt, align: "right" });
      });

      const dayTotalRow = daySheet.getRow(exportRows.length + 3);
      dayTotalRow.getCell(1).value = "TOTAL DO PERÍODO";
      periodDates.forEach((_, dateIndex) => {
        dayTotalRow.getCell(4 + dateIndex).value = dailySpentTotals[dateIndex];
      });
      dayTotalRow.getCell(dayFirstTotalCol).value = totalSpent;
      dayTotalRow.getCell(dayFirstTotalCol + 1).value = totalAdsRevenue;
      dayTotalRow.getCell(dayFirstTotalCol + 2).value = totalAdsOrders;
      dayTotalRow.getCell(dayFirstTotalCol + 3).value =
        totalAdsRevenue > 0 ? totalSpent / totalAdsRevenue : "--";
      dayTotalRow.getCell(dayFirstTotalCol + 4).value =
        totalSalesRevenue > 0 ? totalSpent / totalSalesRevenue : "--";
      for (let col = 1; col <= dayHeaders.length; col += 1) {
        const numFmt =
          col >= 4 && col <= dayFirstTotalCol + 1
            ? currencyFmt
            : col === dayFirstTotalCol + 2
              ? intFmt
              : col >= dayFirstTotalCol + 3
                ? pctFmt
                : undefined;
        styleBodyCell(dayTotalRow.getCell(col), {
          fill: summaryBg,
          bold: true,
          numFmt,
          align: col === 1 ? "left" : col === 2 || col === 3 ? "center" : "right",
        });
      }
      daySheet.autoFilter = `A2:${buildExcelColumnName(dayHeaders.length)}${exportRows.length + 2}`;

      // --- Aba "Diário detalhado": uma linha por produto/canal/dia ---
      const dailyHeaders = [
        { label: "Dia", width: 10 },
        { label: "Data", width: 12 },
        { label: "Produto", width: 44 },
        { label: "Canal", width: 18 },
        { label: "SKU", width: 18 },
        { label: "Categoria", width: 14 },
        { label: "Orçamento", width: 16 },
        { label: "Investimento", width: 16 },
        { label: "Receita Ads", width: 16 },
        { label: "Receita Total", width: 16 },
        { label: "Pedidos Ads", width: 12 },
        { label: "Pedidos Totais", width: 12 },
        { label: "ACOS", width: 10 },
        { label: "TACOS", width: 10 },
      ];
      const dailySheet = workbook.addWorksheet("Diário detalhado", {
        views: [{ state: "frozen", ySplit: 2, showGridLines: true }],
      });
      dailyHeaders.forEach((col, index) => {
        dailySheet.getColumn(index + 1).width = col.width;
      });
      addTitleRow(dailySheet, `Diário detalhado · ${periodLabel}`, dailyHeaders.length);
      const dailyHeaderRow = dailySheet.getRow(2);
      dailyHeaders.forEach((col, index) => {
        dailyHeaderRow.getCell(index + 1).value = col.label;
      });
      styleHeaderRow(dailyHeaderRow);

      let dailyRowIndex = 3;
      exportRows.forEach((row, rowIndex) => {
        const daysInRange = (row.days ?? [])
          .filter((day) => day.date >= dateRange.start && day.date <= dateRange.end)
          .slice()
          .sort((a, b) => a.date.localeCompare(b.date));
        for (const day of daysInRange) {
          const budget = numeric(day.budget);
          const spent = numeric(day.spent);
          const adsRevenue = numeric(day.revenue);
          const totalRevenue = numeric(day.total_sales_revenue);
          const adsOrders = numeric(day.orders_with_ads);
          const totalOrders = numeric(day.total_orders);
          if (
            budget === 0 &&
            spent === 0 &&
            adsRevenue === 0 &&
            totalRevenue === 0 &&
            adsOrders === 0 &&
            totalOrders === 0
          ) {
            continue;
          }
          const acos =
            day.acos != null
              ? day.acos / 100
              : adsRevenue > 0
                ? spent / adsRevenue
                : null;
          const tacos =
            day.tacos != null
              ? day.tacos / 100
              : totalRevenue > 0
                ? spent / totalRevenue
                : null;

          const excelRow = dailySheet.getRow(dailyRowIndex);
          const fill = rowIndex % 2 === 0 ? undefined : stripeBg;
          excelRow.getCell(1).value = getWeekdayShort(day.date);
          excelRow.getCell(2).value = formatDateLabel(day.date);
          excelRow.getCell(3).value =
            row.product_name || row.group_code || row.product_sku || "—";
          excelRow.getCell(4).value = formatMarketplaceLabel(row.marketplace ?? row.channel);
          excelRow.getCell(5).value = row.product_sku || row.group_code || "—";
          excelRow.getCell(6).value = row.ads_category || "Geral";
          excelRow.getCell(7).value = budget;
          excelRow.getCell(8).value = spent;
          excelRow.getCell(9).value = adsRevenue;
          excelRow.getCell(10).value = totalRevenue;
          excelRow.getCell(11).value = adsOrders;
          excelRow.getCell(12).value = totalOrders;
          excelRow.getCell(13).value = acos ?? "--";
          excelRow.getCell(14).value = tacos ?? "--";

          styleBodyCell(excelRow.getCell(1), { fill, align: "center" });
          styleBodyCell(excelRow.getCell(2), { fill, align: "center" });
          styleBodyCell(excelRow.getCell(3), { fill });
          styleBodyCell(excelRow.getCell(4), { fill, align: "center" });
          styleBodyCell(excelRow.getCell(5), { fill, align: "center" });
          styleBodyCell(excelRow.getCell(6), { fill, align: "center" });
          styleBodyCell(excelRow.getCell(7), { fill, numFmt: currencyFmt, align: "right" });
          styleBodyCell(excelRow.getCell(8), { fill, numFmt: currencyFmt, align: "right" });
          styleBodyCell(excelRow.getCell(9), { fill, numFmt: currencyFmt, align: "right" });
          styleBodyCell(excelRow.getCell(10), { fill, numFmt: currencyFmt, align: "right" });
          styleBodyCell(excelRow.getCell(11), { fill, numFmt: intFmt, align: "right" });
          styleBodyCell(excelRow.getCell(12), { fill, numFmt: intFmt, align: "right" });
          styleBodyCell(excelRow.getCell(13), { fill, numFmt: pctFmt, align: "right" });
          styleBodyCell(excelRow.getCell(14), { fill, numFmt: pctFmt, align: "right" });
          dailyRowIndex += 1;
        }
      });
      if (dailyRowIndex > 3) {
        dailySheet.autoFilter = `A2:${buildExcelColumnName(dailyHeaders.length)}${dailyRowIndex - 1}`;
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ads-pareto-${dateRange.start}-a-${dateRange.end}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Planilha de Ads exportada.");
    } catch (error) {
      console.error("Erro ao exportar planilha de Ads:", error);
      toast.error("Não foi possível exportar a planilha de Ads.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDirection(key === "name" || key === "channel" || key === "action" ? "asc" : "desc");
  };

  const budgetUsage = stats.budget > 0 ? Math.min(100, (stats.spend / stats.budget) * 100) : 0;

  const heading = !compact ? (
    <motion.div
      className={styles.campaignHeading}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion ? { duration: 0 } : { duration: 0.4, ease: AURORA_EASE }
      }
    >
      <div>
        <small>Verba planejada</small>
        <b>{stats.hasPlan ? fmtMoney(stats.budget) : "—"}</b>
      </div>
      <div className={styles.adUtilization}>
        <div>
          <span>{stats.hasData ? `${fmtMoney(stats.spend)} investidos` : "—"}</span>
          <b>{stats.hasPlan && stats.budget > 0 ? fmtPct1((stats.spend / stats.budget) * 100) : "—"}</b>
        </div>
        <span className={styles.rankBar}>
          <motion.i
            className={styles.rankBarFill}
            initial={{ width: reducedMotion ? `${budgetUsage}%` : "0%" }}
            animate={{ width: `${budgetUsage}%` }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.56, ease: AURORA_EASE, delay: 0.08 }
            }
          />
        </span>
      </div>
      <span className={styles.push} />
      <div className={styles.choice} role="group" aria-label="Modo de visualização">
        <motion.button
          type="button"
          className={cn(styles.choiceButton, viewMode === "list" && styles.chosen)}
          aria-pressed={viewMode === "list"}
          onClick={() => setViewMode("list")}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.95, transition: { duration: 0.12, ease: AURORA_EASE } }
          }
        >
          <List className="size-4" aria-hidden="true" />
          Lista
        </motion.button>
        <motion.button
          type="button"
          className={cn(styles.choiceButton, viewMode === "week" && styles.chosen)}
          aria-pressed={viewMode === "week"}
          onClick={() => setViewMode("week")}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.95, transition: { duration: 0.12, ease: AURORA_EASE } }
          }
        >
          <Columns3 className="size-4" aria-hidden="true" />
          Semana
        </motion.button>
      </div>
      <motion.button
        type="button"
        className={styles.primaryButton}
        onClick={onOpenNewPlan}
        whileTap={
          reducedMotion
            ? undefined
            : { scale: 0.96, transition: { duration: 0.12, ease: AURORA_EASE } }
        }
      >
        <Plus className="size-4" aria-hidden="true" />
        Novo plano
      </motion.button>
    </motion.div>
  ) : null;

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return null;
    return sortDirection === "asc" ? (
      <ArrowUp className="size-3" aria-hidden="true" />
    ) : (
      <ArrowDown className="size-3" aria-hidden="true" />
    );
  };

  const columnHeader = (key: SortKey, label: string) => {
    const active = sortKey === key;
    const directionLabel = sortDirection === "asc" ? "crescente" : "decrescente";
    const description = active
      ? `Ordenado por ${label} (${directionLabel}). Clique para inverter.`
      : `Ordenar por ${label}`;
    return (
      <button
        type="button"
        aria-label={description}
        onClick={() => handleSort(key)}
        title={description}
      >
        {label}
        {sortIndicator(key)}
      </button>
    );
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    actionFilter !== "all" ||
    onlyPending ||
    selectedChannel !== "ALL";

  const clearFilters = () => {
    setSearch("");
    setActionFilter("all");
    setFilterOpen(false);
    if (onlyPending) onToggleOnlyPending();
    if (selectedChannel !== "ALL") onSelectChannel("ALL");
  };

  const renderCampaignRow = (
    campaign: ConsolidatedAdCampaign,
    indented = false,
    motionIndex = 0,
  ) => {
    const usage =
      campaign.budget > 0
        ? Math.min(100, Math.max(0, (campaign.spend / campaign.budget) * 100))
        : 0;
    const exceeded = campaign.spend > campaign.budget;
    const entryDelay = rowDelay(motionIndex, indented ? 0.045 : 0.035, 0.26);
    return (
      <motion.div
        key={campaign.id}
        className={styles.campaignRow}
        role="row"
        data-record={campaign.id}
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: 0.34, ease: AURORA_EASE, delay: entryDelay }
        }
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) return;
          onSelectCampaign(campaign);
        }}
      >
        <motion.button
          type="button"
          className={styles.productLabel}
          style={
            indented
              ? { paddingLeft: 28, borderLeft: "2px solid var(--aurora-line, #eae8ee)" }
              : undefined
          }
          onClick={() => onSelectCampaign(campaign)}
          title={campaign.productName}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.99, transition: { duration: 0.1, ease: AURORA_EASE } }
          }
        >
          <ProductThumbnail
            size="sm"
            src={campaign.imageUrl}
            alt={campaign.productName}
          />
          <span>
            <b>{campaign.productName}</b>
            <small title={campaignSubtitle(campaign)}>
              {campaignSubtitle(campaign)}
            </small>
          </span>
        </motion.button>

        <motion.button
          type="button"
          className={styles.adChannelBtn}
          onClick={(event) => {
            event.stopPropagation();
            onSelectChannel(campaign.channelId);
          }}
          title={`Filtrar por ${campaign.channelLabel}`}
          aria-label={`Canal ${campaign.channelLabel}`}
          aria-pressed={selectedChannel === campaign.channelId}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.9, transition: { duration: 0.1, ease: AURORA_EASE } }
          }
        >
          <ChannelMark channelId={campaign.channelId} />
        </motion.button>

        <div className={styles.spentCell}>
          <span>{campaign.hasData ? fmtMoney(campaign.spend) : "—"}</span>
          <span
            className={cn(
              styles.rankBar,
              exceeded && styles.rankBarExceeded,
            )}
            title={`Orçamento de ${fmtMoney(campaign.budget)}`}
          >
            <motion.i
              className={styles.rankBarFill}
              initial={{ width: reducedMotion ? `${usage}%` : "0%" }}
              animate={{ width: `${usage}%` }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : {
                      duration: 0.52,
                      ease: AURORA_EASE,
                      delay: entryDelay + 0.06,
                    }
              }
            />
          </span>
        </div>

        <strong>{campaign.hasData ? fmtMoney(campaign.revenue) : "—"}</strong>
        <span>{campaign.hasData ? fmtInt(campaign.orders) : "—"}</span>
        <span>{fmtPct1(campaign.acos)}</span>
        <span>{campaign.tacos !== null ? fmtPct1(campaign.tacos) : "—"}</span>

        <CampaignActionMenu
          campaign={campaign}
          status={resolvedAction(campaign.id)}
          onActionChange={onActionChange}
        />

        <motion.button
          type="button"
          className={styles.adOpen}
          onClick={() => onSelectCampaign(campaign)}
          aria-label={`Ver detalhes de ${campaign.campaignName}`}
          whileTap={
            reducedMotion
              ? undefined
              : { scale: 0.9, transition: { duration: 0.1, ease: AURORA_EASE } }
          }
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </motion.button>
      </motion.div>
    );
  };

  const sectionHead = (
      <div className={styles.sectionHead}>
        {compact ? (
          <motion.button
            type="button"
            className={styles.sectionTitleButton}
            onClick={onOpenCampaignsView}
            title="Abrir campanhas"
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.97, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            Campanhas
            <span className={styles.count}>{productGroups.length}</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </motion.button>
        ) : isWeekView ? (
          <h2 className={styles.sectionTitle}>
            Orçamento diário <span className={styles.count}>{filteredRows.length}</span>
          </h2>
        ) : (
          <h2 className={styles.sectionTitle}>
            Por produto <span className={styles.count}>{productGroups.length}</span>
          </h2>
        )}

        <span className={styles.push} />

        <label className={styles.searchWrap}>
          <Search size={15} className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Buscar campanha ou SKU"
            aria-label="Buscar campanha ou SKU"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <Popover open={filterOpen} onOpenChange={setFilterOpen}>
          <PopoverTrigger asChild>
            <motion.button
              type="button"
              className={cn(
                styles.plainButton,
                styles.squareButton,
                actionFilter !== "all" && styles.markedButton,
              )}
              title="Filtrar por ação"
              aria-label="Filtrar por ação"
              aria-pressed={actionFilter !== "all"}
              whileTap={
                reducedMotion
                  ? undefined
                  : { scale: 0.93, transition: { duration: 0.12, ease: AURORA_EASE } }
              }
            >
              <ListFilter className="size-4" aria-hidden="true" />
            </motion.button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-60 p-1.5">
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted",
                  actionFilter === "all" && "bg-muted/70 text-foreground",
                )}
                onClick={() => {
                  setActionFilter("all");
                  setFilterOpen(false);
                }}
              >
                <List className="size-3.5" aria-hidden="true" />
                <span className="flex-1">Todas as ações</span>
              </button>
              {CAMPAIGN_ACTION_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted",
                    actionFilter === option.id && "bg-muted/70 text-foreground",
                  )}
                  onClick={() => {
                    setActionFilter(option.id);
                    setFilterOpen(false);
                  }}
                >
                  {actionIconElement(option.id, "size-3.5")}
                  <span className="flex-1">{option.label}</span>
                </button>
              ))}
            </div>
            <div className="my-1 h-px bg-border" />
            <button
              type="button"
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted",
                onlyPending && "bg-muted/70 text-foreground",
              )}
              aria-pressed={onlyPending}
              onClick={onToggleOnlyPending}
            >
              <span className="flex-1">Só pendências ({pendingCount})</span>
              {onlyPending ? <span aria-hidden="true">✓</span> : null}
            </button>
          </PopoverContent>
        </Popover>

        <Popover open={importOpen} onOpenChange={setImportOpen}>
          <PopoverTrigger asChild>
            <motion.button
              type="button"
              className={styles.plainButton}
              title="Importar anúncios"
              whileTap={
                reducedMotion
                  ? undefined
                  : { scale: 0.96, transition: { duration: 0.12, ease: AURORA_EASE } }
              }
            >
              <Upload className="size-4" aria-hidden="true" />
              <span>Importar</span>
            </motion.button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-1.5">
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setImportOpen(false);
                  onOpenImporter("shopee");
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/shopee.svg" alt="" className="size-4 object-contain" />
                <span className="flex-1">Shopee Ads</span>
                <span className="text-[10px] text-muted-foreground">CSV · XLSX</span>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setImportOpen(false);
                  onOpenImporter("meli");
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/mercado-livre.svg" alt="" className="size-4 object-contain" />
                <span className="flex-1">Mercado Livre Ads</span>
                <span className="text-[10px] text-muted-foreground">CSV · XLSX</span>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setImportOpen(false);
                  onOpenImporter("tiktok");
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logos/tiktok.svg" alt="" className="size-4 object-contain" />
                <span className="flex-1">TikTok Ads</span>
                <span className="text-[10px] text-muted-foreground">CSV · XLSX</span>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
              <div className="my-1 h-px bg-border" />
              <button
                type="button"
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-muted"
                onClick={() => {
                  setImportOpen(false);
                  onOpenWorkbench();
                }}
              >
                <ListFilter className="size-4 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1">Conferir investimento em Ads</span>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </button>
            </div>
          </PopoverContent>
        </Popover>

        {compact ? (
          <motion.button
            type="button"
            className={styles.primaryButton}
            onClick={onOpenNewPlan}
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.96, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            Novo plano
          </motion.button>
        ) : (
          <motion.button
            type="button"
            className={cn(styles.plainButton, styles.squareButton)}
            title="Exportar planilha"
            aria-label="Exportar planilha"
            aria-busy={isExporting}
            disabled={isExporting}
            onClick={() => {
              void handleExportSpreadsheet();
            }}
            whileTap={
              reducedMotion
                ? undefined
                : { scale: 0.93, transition: { duration: 0.12, ease: AURORA_EASE } }
            }
          >
            {isExporting ? (
              <Spinner size="xs" variant="primary" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
          </motion.button>
        )}
      </div>
  );

  const viewMotion = {
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    exit: reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 },
    transition: reducedMotion
      ? { duration: 0 }
      : { duration: 0.32, ease: AURORA_EASE },
  };

  if (isWeekView) {
    return (
      <AnimatePresence mode="wait" initial={false}>
        <motion.section
          key="week"
          className={styles.campaignList}
          {...viewMotion}
        >
          {heading}
          {sectionHead}

          {isLoading ? (
            <motion.div
              className={styles.noResults}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : { duration: 0.3, ease: AURORA_EASE }
              }
            >
              <Spinner size="sm" variant="primary" /> Carregando campanhas…
            </motion.div>
          ) : filteredRows.length === 0 ? (
            <motion.div
              className={styles.noResults}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reducedMotion
                  ? { duration: 0 }
                  : { duration: 0.32, ease: AURORA_EASE }
              }
            >
              <span>
                {hasActiveFilters
                  ? "Nenhuma campanha encontrada com os filtros aplicados."
                  : "Nenhuma campanha encontrada."}
              </span>
              {hasActiveFilters ? (
                <motion.button
                  type="button"
                  className={styles.linkAction}
                  onClick={clearFilters}
                  whileTap={
                    reducedMotion
                      ? undefined
                      : {
                          scale: 0.96,
                          transition: { duration: 0.12, ease: AURORA_EASE },
                        }
                  }
                >
                  Limpar filtros
                </motion.button>
              ) : null}
            </motion.div>
          ) : (
            <>
              <div className={styles.adWeekGrid} role="table" aria-label="Orçamento diário">
                <div
                  className={cn(styles.adWeekRow, styles.adTableHeader)}
                  role="row"
                >
                  <span>Produto e campanha</span>
                  {weekDates.map((date) => (
                    <span key={date}>
                      {formatWeekdayShort(date)} {date.slice(-2)}
                    </span>
                  ))}
                  <span>Total</span>
                </div>

                {filteredRows.map((row, rowIndex) => {
                  const totalWeekAmount = weekDates.reduce((sum, date) => {
                    const day = row.days.find((entry) => entry.date === date);
                    const dayBudget = day?.budget ?? 0;
                    const daySpent = day?.spent ?? 0;
                    return sum + (dayBudget > 0 ? dayBudget : daySpent);
                  }, 0);
                  const subtitle = weekCampaignSubtitle(row);
                  const delay = rowDelay(rowIndex);
                  return (
                    <motion.div
                      key={row.id}
                      className={styles.adWeekRow}
                      role="row"
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.34, ease: AURORA_EASE, delay }
                      }
                    >
                      <motion.button
                        type="button"
                        className={styles.productLabel}
                        onClick={() => onSelectCampaign(row)}
                        title={row.productName}
                        whileTap={
                          reducedMotion
                            ? undefined
                            : {
                                scale: 0.99,
                                transition: { duration: 0.1, ease: AURORA_EASE },
                              }
                        }
                      >
                        <ProductThumbnail
                          size="sm"
                          src={row.imageUrl}
                          alt={row.productName}
                        />
                        <span>
                          <b>{row.productName}</b>
                          <small title={subtitle}>{subtitle}</small>
                        </span>
                      </motion.button>

                      {weekDates.map((date) => {
                        const day = row.days.find((entry) => entry.date === date);
                        const dayBudget = day?.budget ?? 0;
                        const daySpent = day?.spent ?? 0;
                        const displayAmount = dayBudget > 0 ? dayBudget : daySpent;
                        const hasAmount = displayAmount > 0;
                        const isToday = date === todayIso;
                        const dayLabel = `${formatWeekdayShort(date)} ${date.slice(-2)}`;
                        const amountDetails = `Orçamento: ${fmtMoney(dayBudget)} · Investido: ${fmtMoney(daySpent)}`;
                        return (
                          <motion.button
                            key={date}
                            type="button"
                            className={cn(
                              hasAmount ? styles.plannedCell : styles.unplannedCell,
                              isToday && styles.todayCell,
                            )}
                            title={
                              hasAmount
                                ? `${row.productName} em ${dayLabel} · ${amountDetails}`
                                : `Planejar ${row.productName} em ${dayLabel}`
                            }
                            aria-label={
                              hasAmount
                                ? `Editar ${row.productName} em ${dayLabel} · ${amountDetails}`
                                : `Planejar ${row.productName} em ${dayLabel}`
                            }
                            onClick={() => handleOpenDay(row, date, dayBudget)}
                            whileHover={
                              reducedMotion
                                ? undefined
                                : {
                                    y: -1,
                                    transition: { duration: 0.16, ease: AURORA_EASE },
                                  }
                            }
                            whileTap={
                              reducedMotion
                                ? undefined
                                : {
                                    scale: 0.94,
                                    transition: { duration: 0.1, ease: AURORA_EASE },
                                  }
                            }
                          >
                            {hasAmount ? (
                              formatPlainMoney(displayAmount)
                            ) : (
                              <Plus size={14} aria-hidden="true" />
                            )}
                          </motion.button>
                        );
                      })}

                      <b>{totalWeekAmount > 0 ? formatPlainMoney(totalWeekAmount) : "—"}</b>
                    </motion.div>
                  );
                })}
              </div>
              <motion.p
                className={styles.weekNote}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.34, ease: AURORA_EASE, delay: 0.1 }
                }
              >
                Orçamentos em reais. Selecione um dia para planejar ou editar o valor do produto.
              </motion.p>
            </>
          )}
        </motion.section>
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.section
        key="list"
        className={styles.campaignList}
        {...viewMotion}
      >
      {heading}
      {sectionHead}

      {isLoading ? (
        <motion.div
          className={styles.noResults}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.3, ease: AURORA_EASE }
          }
        >
          <Spinner size="sm" variant="primary" /> Carregando campanhas…
        </motion.div>
      ) : sortedCampaigns.length === 0 ? (
        <motion.div
          className={styles.noResults}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.32, ease: AURORA_EASE }
          }
        >
          <span>
            {hasActiveFilters
              ? "Nenhuma campanha encontrada com os filtros aplicados."
              : "Nenhuma campanha encontrada."}
          </span>
          {hasActiveFilters ? (
            <motion.button
              type="button"
              className={styles.linkAction}
              onClick={clearFilters}
              whileTap={
                reducedMotion
                  ? undefined
                  : {
                      scale: 0.96,
                      transition: { duration: 0.12, ease: AURORA_EASE },
                    }
              }
            >
              Limpar filtros
            </motion.button>
          ) : null}
        </motion.div>
      ) : (
        <div role="table" aria-label="Campanhas de Ads">
          <div
            className={cn(styles.campaignRow, styles.adTableHeader)}
            role="row"
          >
            {columnHeader("name", "Produto e campanha")}
            {columnHeader("channel", "Canal")}
            {columnHeader("spend", "Investimento")}
            {columnHeader("revenue", "Receita Ads")}
            {columnHeader("orders", "Pedidos")}
            {columnHeader("acos", "ACOS")}
            {columnHeader("tacos", "TACOS")}
            {columnHeader("action", "Ação")}
            <span aria-hidden="true" />
          </div>

          {productGroups.map((group, groupIndex) => {
            if (group.rows.length === 1) {
              return renderCampaignRow(group.rows[0], false, groupIndex);
            }
            const isExpanded = expandedSkus.has(group.key);
            const usage =
              group.budget > 0
                ? Math.min(100, Math.max(0, (group.spend / group.budget) * 100))
                : 0;
            const exceeded = group.spend > group.budget;
            const groupDelay = rowDelay(groupIndex);
            return (
              <Fragment key={group.key}>
                <motion.div
                  className={styles.campaignRow}
                  role="row"
                  data-record={group.key}
                  data-expanded={isExpanded || undefined}
                  aria-expanded={isExpanded}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    boxShadow: isExpanded
                      ? "inset 3px 0 0 0 var(--aurora-purple, #7753d9), inset 0 0 0 999px rgba(119, 83, 217, 0.045)"
                      : "inset 3px 0 0 0 rgba(119, 83, 217, 0), inset 0 0 0 999px rgba(119, 83, 217, 0)",
                  }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : {
                          opacity: { duration: 0.34, ease: AURORA_EASE, delay: groupDelay },
                          y: { duration: 0.34, ease: AURORA_EASE, delay: groupDelay },
                          boxShadow: { duration: 0.3, ease: SOFT_EASE },
                        }
                  }
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest("button")) return;
                    toggleExpand(group.key);
                  }}
                >
                  <motion.button
                    type="button"
                    className={styles.productLabel}
                    onClick={() => toggleExpand(group.key)}
                    title={group.productName}
                    aria-expanded={isExpanded}
                    whileTap={
                      reducedMotion
                        ? undefined
                        : {
                            scale: 0.99,
                            transition: { duration: 0.1, ease: AURORA_EASE },
                          }
                    }
                  >
                    <ProductThumbnail
                      size="sm"
                      src={group.imageUrl}
                      alt={group.productName}
                    />
                    <span>
                      <b>{group.productName}</b>
                      <small>
                        {[`${group.rows.length} canais`, group.sku]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                  </motion.button>

                  <span
                    className={styles.adStores}
                    style={{ justifySelf: "center", marginLeft: 0 }}
                    title={group.rows.map((row) => row.channelLabel).join(", ")}
                  >
                    {group.rows.map((row) => (
                      <ChannelMark key={row.id} channelId={row.channelId} />
                    ))}
                  </span>

                  <div className={styles.spentCell}>
                    <span>{group.hasData ? fmtMoney(group.spend) : "—"}</span>
                    <span
                      className={cn(
                        styles.rankBar,
                        exceeded && styles.rankBarExceeded,
                      )}
                      title={`Orçamento de ${fmtMoney(group.budget)}`}
                    >
                      <motion.i
                        className={styles.rankBarFill}
                        initial={{ width: reducedMotion ? `${usage}%` : "0%" }}
                        animate={{ width: `${usage}%` }}
                        transition={
                          reducedMotion
                            ? { duration: 0 }
                            : {
                                duration: 0.52,
                                ease: AURORA_EASE,
                                delay: groupDelay + 0.06,
                              }
                        }
                      />
                    </span>
                  </div>

                  <strong>{group.hasData ? fmtMoney(group.revenue) : "—"}</strong>
                  <span>{group.hasData ? fmtInt(group.orders) : "—"}</span>
                  <span>{fmtPct1(group.acos)}</span>
                  <span>{group.tacos !== null ? fmtPct1(group.tacos) : "—"}</span>

                  {group.commonAction ? (
                    <span
                      className={cn(styles.adAction, actionClass(group.commonAction))}
                    >
                      <ActionChipContent action={group.commonAction} />
                    </span>
                  ) : (
                    <span className={styles.productMeta}>{group.rows.length} canais</span>
                  )}

                  <motion.button
                    type="button"
                    className={styles.adOpen}
                    onClick={() => toggleExpand(group.key)}
                    aria-expanded={isExpanded}
                    aria-label={`${
                      isExpanded ? "Recolher" : "Expandir"
                    } canais de ${group.productName}`}
                    whileTap={
                      reducedMotion
                        ? undefined
                        : {
                            scale: 0.9,
                            transition: { duration: 0.1, ease: AURORA_EASE },
                          }
                    }
                  >
                    <motion.span
                      className="inline-flex"
                      animate={{ rotate: isExpanded ? 90 : 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.3, ease: SOFT_EASE }
                      }
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </motion.span>
                  </motion.button>
                </motion.div>
                <AnimatePresence initial={false}>
                  {isExpanded ? (
                    <motion.div
                      key={`${group.key}-rows`}
                      role="rowgroup"
                      initial={
                        reducedMotion
                          ? { opacity: 0 }
                          : { height: 0, opacity: 0, y: -4 }
                      }
                      animate={{ height: "auto", opacity: 1, y: 0 }}
                      exit={
                        reducedMotion
                          ? { opacity: 0 }
                          : { height: 0, opacity: 0, y: -4 }
                      }
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.3, ease: SOFT_EASE }
                      }
                      style={{ overflow: "hidden" }}
                    >
                      <div style={{ paddingTop: 2, paddingBottom: 6 }}>
                        {group.rows.map((campaign, rowIndex) =>
                          renderCampaignRow(campaign, true, rowIndex),
                        )}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </Fragment>
            );
          })}
        </div>
      )}
      </motion.section>
    </AnimatePresence>
  );
}
