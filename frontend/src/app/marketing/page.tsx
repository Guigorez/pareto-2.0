"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion, type MotionProps } from "framer-motion";
import { format } from "date-fns";
import { DateRange as DayPickerDateRange } from "react-day-picker";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Maximize2,
  MessageSquare,
  Plus,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/services/api";
import type { DashboardResponse } from "@/types/dashboard";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  useAdsRangeGrid,
  useUpsertAdsSpend,
  useUpsertAdsWeekly,
  type AdSpendWeeklyGrid,
} from "@/hooks/use-ads";
import {
  useProductProfileCatalog,
  type ProductProfileCatalogItem,
} from "@/hooks/use-product-profile";
import type { AdsInvestmentConferenceRow } from "@/components/modules/marketing/aurora/AdsInvestmentConferenceDialog";
import { useSpreadsheetWorkbench } from "@/components/aurora/SpreadsheetWorkbenchContext";
import type { MarketplaceEvent } from "@/data/marketplace-calendar";

const ShopeeAdsImportDialog = dynamic(
  () => import("@/components/modules/marketing/ShopeeAdsImportDialog").then((mod) => mod.ShopeeAdsImportDialog),
  { ssr: false },
);
const MercadoLivreAdsImportDialog = dynamic(
  () => import("@/components/modules/marketing/MercadoLivreAdsImportDialog").then((mod) => mod.MercadoLivreAdsImportDialog),
  { ssr: false },
);
const TikTokAdsImportDialog = dynamic(
  () => import("@/components/modules/marketing/TikTokAdsImportDialog").then((mod) => mod.TikTokAdsImportDialog),
  { ssr: false },
);
const AdsInvestmentConferenceDialog = dynamic(
  () =>
    import("@/components/modules/marketing/aurora/AdsInvestmentConferenceDialog").then(
      (mod) => mod.AdsInvestmentConferenceDialog,
    ),
  { ssr: false },
);
import {
  DateFilterPopover,
  type DateFilterApplyPayload,
  resolveActiveRange,
  resolveComparisonRange,
  formatDateRange,
  searchPresets,
  type ComparisonType,
  type DatePresetItem,
  type PeriodPresetKey,
} from "@/features/sales-dashboard";
import {
  ADS_CHANNELS,
  aggregateAdStats,
  consolidateCampaignRows,
  fmtInt,
  fmtMoney,
  fmtPct1,
  fmtRoas,
  getAdsChannelMeta,
  normalizeAdsChannel,
  type AdsChannelId,
  type AdsSection,
  type AggregatedAdsStats,
  type CampaignActionStatus,
  type ConcreteAdsChannelId,
  type ConsolidatedAdCampaign,
} from "@/components/modules/marketing/aurora/central-ads.types";
import { AdsCampaignDetailView } from "@/components/modules/marketing/aurora/AdsCampaignDetailView";
import { AdsCampaignsSection } from "@/components/modules/marketing/aurora/AdsCampaignsSection";
import { AdsJourneyPanel, AdsKpiInfoDialog } from "@/components/modules/marketing/aurora/AdsJourneyPanel";
import { AdsCommercialCalendar, AdsUpcomingPanel } from "@/components/modules/marketing/aurora/AdsCalendarViews";
import {
  AdsNewPlanDialog,
  type AdsNewPlanSubmitPayload,
} from "@/components/modules/marketing/aurora/AdsNewPlanDialog";
import {
  AdsEditDayDialog,
  type AdsEditDaySavePayload,
  type AdsEditDayTarget,
} from "@/components/modules/marketing/aurora/AdsEditDayDialog";
import styles from "@/components/modules/marketing/aurora/central-ads.module.css";
import { AURORA_EASE } from "@/components/aurora/AuroraMotion";
import { useAuroraViewportScale } from "@/features/operacoes/aurora/use-aurora-viewport-scale";

function parseAdsSection(secao: string | null): AdsSection {
  if (secao === "campanhas") return "campaigns";
  if (secao === "calendario") return "calendar";
  if (secao === "detalhe") return "detail";
  return "overview";
}

function buildAdsSectionHref(section: AdsSection): string {
  if (section === "campaigns") return "/marketing?secao=campanhas";
  if (section === "calendar") return "/marketing?secao=calendario";
  if (section === "detail") return "/marketing?secao=detalhe";
  return "/marketing";
}

interface NewPlanPrefill {
  sku?: string;
  channel?: ConcreteAdsChannelId;
  date?: string;
  budget?: number;
}

const EMPTY_ADS_GRID: AdSpendWeeklyGrid[] = [];
const ACTIONS_STORAGE_KEY = "pareto.ads.actions.v1";
const PLAN_CHANNEL_IDS: ConcreteAdsChannelId[] = ["SHOPEE", "ML", "AMAZON", "MAGALU", "TIKTOK"];

// Valores de canal aceitos pelo filtro do /sales/dashboard (nomes exibidos em channel_performance).
const SALES_DASHBOARD_CHANNEL_BY_ID: Record<ConcreteAdsChannelId, string> = {
  ML: "MERCADO LIVRE",
  SHOPEE: "SHOPEE",
  AMAZON: "AMAZON",
  MAGALU: "MAGALU",
  TIKTOK: "TIKTOK",
  SITE: "SITE",
};

type AdImporter = "shopee" | "meli" | "tiktok";

/** Canal da grade de Ads → importador que grava a planilha daquele canal. */
function resolveAdImporter(channel: string): AdImporter | null {
  const normalized = channel.toLowerCase();
  if (normalized.includes("mercado") || normalized.includes("meli") || normalized.trim() === "ml") return "meli";
  if (normalized.includes("tiktok") || normalized.includes("tik tok")) return "tiktok";
  if (normalized.includes("shopee")) return "shopee";
  return null;
}

function mondayOfIso(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.getDay();
  date.setDate(date.getDate() - day + (day === 0 ? -6 : 1));
  return format(date, "yyyy-MM-dd");
}

interface KpiDelta {
  text: string;
  negative: boolean;
}

function calcDelta(current: number | null | undefined, previous: number | null | undefined): KpiDelta | null {
  if (
    current == null ||
    previous == null ||
    !Number.isFinite(current) ||
    !Number.isFinite(previous)
  ) {
    return null;
  }
  if (previous === 0) {
    if (current === 0) return null;
    return {
      text: "100,0%",
      negative: current < 0,
    };
  }
  const diff = ((current - previous) / Math.abs(previous)) * 100;
  if (!Number.isFinite(diff)) return null;
  return {
    text: `${Math.abs(diff).toLocaleString("pt-BR", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })}%`,
    negative: diff < 0,
  };
}

function readActionsMap(): Record<string, CampaignActionStatus> {
  try {
    const raw = window.localStorage.getItem(ACTIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const allowed: CampaignActionStatus[] = ["keep", "scale", "optimize", "reduce", "pause"];
    const result: Record<string, CampaignActionStatus> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "string" && allowed.includes(value as CampaignActionStatus)) {
        result[key] = value as CampaignActionStatus;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export default function MarketingPage() {
  return (
    <Suspense fallback={<div className={styles.page} data-aurora-full-bleed="true" />}>
      <MarketingPageContent />
    </Suspense>
  );
}

function MarketingPageContent() {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const activeSection = parseAdsSection(searchParams.get("secao"));
  const setActiveSection = useCallback(
    (section: AdsSection) => {
      router.replace(buildAdsSectionHref(section), { scroll: false });
    },
    [router],
  );

  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const syncViewport = () => setIsMobileViewport(mediaQuery.matches);
    syncViewport();
    mediaQuery.addEventListener("change", syncViewport);
    return () => mediaQuery.removeEventListener("change", syncViewport);
  }, []);

  const [selectedChannel, setSelectedChannel] = useState<AdsChannelId>("ALL");
  const [calendarInitialDate, setCalendarInitialDate] = useState<string | null>(null);
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [newPlanInitialDate, setNewPlanInitialDate] = useState<string | null>(null);
  const [newPlanInitialSku, setNewPlanInitialSku] = useState<string | null>(null);
  const [newPlanInitialBudget, setNewPlanInitialBudget] = useState<number | null>(null);
  const [editDayTarget, setEditDayTarget] = useState<AdsEditDayTarget | null>(null);
  const [kpiInfoOpen, setKpiInfoOpen] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState<ConsolidatedAdCampaign | null>(null);
  const [requestedCampaignsView, setRequestedCampaignsView] = useState<"list" | "week" | null>(
    null,
  );
  const [campaignOrigin, setCampaignOrigin] = useState<AdsSection>("campaigns");
  const [actionsMap, setActionsMap] = useState<Record<string, CampaignActionStatus>>({});

  const [dateFilter, setDateFilter] = useState<PeriodPresetKey>("hoje");
  const [customRange, setCustomRange] = useState<DayPickerDateRange | undefined>(undefined);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonType, setComparisonType] = useState<ComparisonType>("previous_period");
  const [customCompareRange, setCustomCompareRange] = useState<DayPickerDateRange | undefined>(undefined);
  const [activeCalendarTab, setActiveCalendarTab] = useState<"primary" | "compare">("primary");
  const [presetSearchTerm, setPresetSearchTerm] = useState("");
  const [channelMenuOpen, setChannelMenuOpen] = useState(false);
  const [onlyPending, setOnlyPending] = useState(false);

  const [isShopeeImportOpen, setIsShopeeImportOpen] = useState(false);
  const [isMeliImportOpen, setIsMeliImportOpen] = useState(false);
  const [isTikTokImportOpen, setIsTikTokImportOpen] = useState(false);

  const [planChannel, setPlanChannel] = useState<ConcreteAdsChannelId>("SHOPEE");

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActionsMap(readActionsMap());
  }, []);

  useEffect(() => {
    if (activeSection !== "detail") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedCampaign(null);
    }
  }, [activeSection]);

  useEffect(() => {
    if (activeSection === "detail" && !selectedCampaign) {
      setActiveSection("campaigns");
    }
  }, [activeSection, selectedCampaign, setActiveSection]);

  const openCampaignDetail = useCallback(
    (campaign: ConsolidatedAdCampaign) => {
      setCampaignOrigin((previous) => {
        if (activeSection === "detail") return previous;
        return activeSection;
      });
      setSelectedCampaign(campaign);
      setActiveSection("detail");
    },
    [activeSection, setActiveSection],
  );

  const closeCampaignDetail = useCallback(() => {
    setSelectedCampaign(null);
    setActiveSection(campaignOrigin === "detail" ? "campaigns" : campaignOrigin);
  }, [campaignOrigin, setActiveSection]);

  const selectCampaign = useCallback(
    (campaign: ConsolidatedAdCampaign | null) => {
      if (campaign) {
        openCampaignDetail(campaign);
        return;
      }
      setSelectedCampaign(null);
    },
    [openCampaignDetail],
  );

  const updateAction = useCallback(
    (campaignId: string, action: CampaignActionStatus) => {
      setActionsMap((previous) => {
        const next = { ...previous, [campaignId]: action };
        try {
          window.localStorage.setItem(ACTIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Sem armazenamento disponível, a decisão segue apenas na sessão.
        }
        return next;
      });
    },
    [],
  );

  const filteredPresets = useMemo(() => searchPresets(presetSearchTerm), [presetSearchTerm]);

  const handleSelectPreset = (preset: DatePresetItem) => {
    setDateFilter(preset.key);
    if (preset.from && preset.to) {
      setCustomRange({ from: preset.from, to: preset.to });
    } else {
      setCustomRange(undefined);
    }
    setPresetSearchTerm("");
    setCalendarOpen(false);
  };

  const handleCustomRangeChange = (range: DayPickerDateRange | undefined) => {
    setCustomRange(range);
    if (range?.from) {
      setDateFilter("custom");
    }
  };

  const handleApplyFilter = (payload: DateFilterApplyPayload) => {
    setDateFilter(payload.dateFilter);
    setCustomRange(payload.customRange);
    setIsComparing(payload.isComparing);
    setComparisonType(payload.comparisonType);
    setCustomCompareRange(payload.customCompareRange);
    setPresetSearchTerm("");
    setCalendarOpen(false);
  };

  const { startDate, endDate } = useMemo(
    () => resolveActiveRange(dateFilter, customRange),
    [dateFilter, customRange],
  );

  const formattedDateRange = useMemo(
    () => formatDateRange(startDate, endDate),
    [startDate, endDate],
  );

  const {
    prevStartDate,
    prevEndDate,
    comparisonLabel,
    formattedCompareRange,
  } = useMemo(
    () =>
      resolveComparisonRange(
        isComparing,
        comparisonType,
        customCompareRange,
        dateFilter,
        startDate,
        endDate,
      ),
    [isComparing, comparisonType, customCompareRange, dateFilter, startDate, endDate],
  );

  const triggerDateDisplay = useMemo(() => {
    if (!isComparing) return formattedDateRange;
    return `${formattedDateRange} vs. ${formattedCompareRange}`;
  }, [isComparing, formattedDateRange, formattedCompareRange]);

  const performanceRange = useMemo(
    () => ({
      start: format(startDate, "yyyy-MM-dd"),
      end: format(endDate, "yyyy-MM-dd"),
    }),
    [startDate, endDate],
  );

  const comparisonRange = useMemo(
    () => ({
      start: format(prevStartDate, "yyyy-MM-dd"),
      end: format(prevEndDate, "yyyy-MM-dd"),
    }),
    [prevStartDate, prevEndDate],
  );

  const performanceQuery = useAdsRangeGrid(performanceRange.start, performanceRange.end);
  const performanceGrid = performanceQuery.data ?? EMPTY_ADS_GRID;
  const isPerformanceLoading = performanceQuery.isLoading;

  const comparisonQuery = useAdsRangeGrid(comparisonRange.start, comparisonRange.end, {
    enabled: isComparing,
  });
  const comparisonGrid = comparisonQuery.data ?? EMPTY_ADS_GRID;

  const salesChannel =
    selectedChannel === "ALL" ? null : SALES_DASHBOARD_CHANNEL_BY_ID[selectedChannel];

  const salesQuery = useQuery({
    queryKey: ["ads-sales-summary", performanceRange.start, performanceRange.end, salesChannel ?? "ALL"],
    queryFn: async () => {
      const params = new URLSearchParams({
        start_date: performanceRange.start,
        end_date: performanceRange.end,
        include_products: "false",
        include_previous: "false",
        include_month: "false",
      });
      if (salesChannel) params.set("channel", salesChannel);
      const { data } = await api.get<DashboardResponse>(`/sales/dashboard?${params.toString()}`);
      return data;
    },
  });
  const salesRevenue = salesQuery.isError ? null : (salesQuery.data?.kpis.total_revenue ?? null);
  const salesOrders = salesQuery.isError ? null : (salesQuery.data?.kpis.total_orders ?? null);

  const comparisonSalesQuery = useQuery({
    queryKey: [
      "ads-sales-summary",
      comparisonRange.start,
      comparisonRange.end,
      salesChannel ?? "ALL",
    ],
    enabled: isComparing,
    queryFn: async () => {
      const params = new URLSearchParams({
        start_date: comparisonRange.start,
        end_date: comparisonRange.end,
        include_products: "false",
        include_previous: "false",
        include_month: "false",
      });
      if (salesChannel) params.set("channel", salesChannel);
      const { data } = await api.get<DashboardResponse>(`/sales/dashboard?${params.toString()}`);
      return data;
    },
  });
  const prevSalesRevenue = comparisonSalesQuery.isError
    ? null
    : (comparisonSalesQuery.data?.kpis.total_revenue ?? null);
  const prevSalesOrders = comparisonSalesQuery.isError
    ? null
    : (comparisonSalesQuery.data?.kpis.total_orders ?? null);

  const catalogQuery = useProductProfileCatalog("", true);
  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const catalogMap = useMemo(() => {
    const map: Record<string, { name?: string; imageUrl?: string | null }> = {};
    for (const item of catalog) {
      const name = (item.display_name || item.erp_name || item.product_sku || "").trim();
      const rawImage = item.image_url ? item.image_url.split(",")[0].trim() : null;
      const imageUrl = rawImage && rawImage.length > 0 ? rawImage : null;
      const sku = item.product_sku;
      if (!sku) continue;
      map[sku] = { name, imageUrl };
      map[sku.trim()] = { name, imageUrl };
    }
    return map;
  }, [catalog]);

  const allCampaigns = useMemo(
    () => consolidateCampaignRows(performanceGrid, performanceRange, catalogMap),
    [performanceGrid, performanceRange, catalogMap],
  );

  const planCatalog = useMemo<ProductProfileCatalogItem[]>(() => {
    const fold = (value: string) =>
      value
        .toLocaleLowerCase("pt-BR")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
    const clean = (value?: string | null) => (value ?? "").trim();
    const firstImage = (value?: string | null) => {
      const raw = value ? value.split(",")[0].trim() : "";
      return raw.length > 0 ? raw : null;
    };
    const isDescriptiveName = (name: string, sku: string) =>
      name.length > 0 && fold(name) !== fold(sku);

    const skuByKey = new Map<string, string>();
    const nameByKey = new Map<string, string>();
    const imageByKey = new Map<string, string>();

    const register = (
      rawSku: string | null | undefined,
      rawName?: string | null,
      rawImage?: string | null,
    ) => {
      const sku = clean(rawSku);
      if (!sku) return;
      const key = fold(sku);
      if (!skuByKey.has(key)) skuByKey.set(key, sku);
      const name = clean(rawName);
      if (isDescriptiveName(name, sku)) {
        const existing = nameByKey.get(key);
        if (!existing || name.length > existing.length) nameByKey.set(key, name);
      }
      const image = firstImage(rawImage);
      if (image && !imageByKey.has(key)) imageByKey.set(key, image);
    };

    for (const campaign of allCampaigns) {
      register(campaign.sku, campaign.productName, campaign.imageUrl);
    }
    for (const row of performanceGrid) {
      register(row.product_sku, row.product_name);
    }

    const byKey = new Map<string, ProductProfileCatalogItem>();
    const upsert = (item: ProductProfileCatalogItem) => {
      const sku = clean(item.product_sku);
      if (!sku) return;
      const key = fold(sku);
      const ownName =
        [item.display_name, item.erp_name]
          .map((value) => clean(value))
          .find((name) => isDescriptiveName(name, sku)) ?? null;
      const ownImage = firstImage(item.image_url);
      const name = ownName ?? nameByKey.get(key) ?? null;
      const image = ownImage ?? imageByKey.get(key) ?? null;
      const existing = byKey.get(key);

      if (!existing) {
        byKey.set(key, {
          ...item,
          product_sku: clean(item.product_sku) ? item.product_sku : sku,
          display_name: name ?? item.display_name ?? null,
          image_url: image ?? item.image_url ?? null,
        });
        return;
      }

      const existingName =
        [existing.display_name, existing.erp_name]
          .map((value) => clean(value))
          .find((candidate) => isDescriptiveName(candidate, sku)) ?? null;
      const existingImage = firstImage(existing.image_url);
      byKey.set(key, {
        ...existing,
        display_name: existingName ?? name ?? existing.display_name ?? null,
        image_url: existingImage ?? image ?? existing.image_url ?? null,
      });
    };

    for (const item of catalog) upsert(item);

    for (const [key, sku] of skuByKey) {
      if (byKey.has(key)) continue;
      const name = nameByKey.get(key) ?? null;
      const image = imageByKey.get(key) ?? null;
      if (!name && !image) continue;
      byKey.set(key, {
        product_sku: sku,
        erp_name: name ?? sku,
        display_name: name,
        image_url: image,
        is_hidden: false,
        is_virtual_kit: false,
        quantity: 0,
        reserved: 0,
        cost_price: 0,
        shopee_product_id: null,
        tax_credit: 0,
      });
    }

    return Array.from(byKey.values());
  }, [allCampaigns, catalog, performanceGrid]);

  const channelCampaigns = useMemo(
    () =>
      selectedChannel === "ALL"
        ? allCampaigns
        : allCampaigns.filter((campaign) => campaign.channelId === selectedChannel),
    [allCampaigns, selectedChannel],
  );

  const stats = useMemo(
    () => aggregateAdStats(channelCampaigns, salesRevenue, salesOrders),
    [channelCampaigns, salesRevenue, salesOrders],
  );

  const prevStats = useMemo<AggregatedAdsStats | null>(() => {
    if (!isComparing || comparisonQuery.isLoading) return null;
    const previousCampaigns = consolidateCampaignRows(comparisonGrid, comparisonRange, catalogMap);
    const filtered =
      selectedChannel === "ALL"
        ? previousCampaigns
        : previousCampaigns.filter((campaign) => campaign.channelId === selectedChannel);
    return aggregateAdStats(filtered, prevSalesRevenue, prevSalesOrders);
  }, [
    isComparing,
    comparisonQuery.isLoading,
    comparisonGrid,
    comparisonRange,
    catalogMap,
    selectedChannel,
    prevSalesRevenue,
    prevSalesOrders,
  ]);

  const adsAvailable = !isPerformanceLoading && !performanceQuery.isError;
  const pendingCount = useMemo(
    () => channelCampaigns.filter((campaign) => !campaign.hasData || campaign.spend <= 0).length,
    [channelCampaigns],
  );

  const plannerGrid = useMemo(
    () =>
      selectedChannel === "ALL"
        ? performanceGrid
        : performanceGrid.filter(
            (row) => normalizeAdsChannel(row.channel, row.marketplace) === selectedChannel,
          ),
    [performanceGrid, selectedChannel],
  );

  const openImporterForChannel = useCallback((importer: AdImporter) => {
    if (importer === "meli") {
      setIsMeliImportOpen(true);
      return;
    }
    if (importer === "tiktok") {
      setIsTikTokImportOpen(true);
      return;
    }
    setIsShopeeImportOpen(true);
  }, []);

  const {
    isOpen: isWorkbenchOpen,
    bannerCollapsed,
    openWorkbench,
    closeWorkbench,
    toggleBanner,
  } = useSpreadsheetWorkbench();

  const conferenceRows = useMemo<AdsInvestmentConferenceRow[]>(
    () =>
      performanceGrid.map((row, index) => {
        const pending = !(row.weekly_spent > 0);
        return {
          id: `${row.product_sku || row.product_name || "sem-sku"}::${row.week_start_date}::${row.channel}::${index}`,
          sku: row.product_sku || row.product_name || "—",
          productName: row.product_name?.trim() || null,
          weekStart: row.week_start_date,
          channelId: normalizeAdsChannel(row.channel, row.marketplace),
          amount: row.weekly_spent,
          pending,
          importer: resolveAdImporter(row.channel),
        };
      }),
    [performanceGrid],
  );

  useEffect(() => () => closeWorkbench(), [closeWorkbench]);

  const openNewPlan = useCallback(
    (prefill?: NewPlanPrefill) => {
      const date = prefill?.date ?? performanceRange.start;
      setNewPlanInitialDate(date);
      setNewPlanInitialSku(prefill?.sku ?? null);
      setNewPlanInitialBudget(
        typeof prefill?.budget === "number" && Number.isFinite(prefill.budget)
          ? prefill.budget
          : null,
      );
      const fallbackChannel =
        selectedChannel !== "ALL" &&
        PLAN_CHANNEL_IDS.includes(selectedChannel as ConcreteAdsChannelId)
          ? (selectedChannel as ConcreteAdsChannelId)
          : "SHOPEE";
      setPlanChannel(prefill?.channel ?? fallbackChannel);
      setNewPlanOpen(true);
    },
    [performanceRange.start, selectedChannel],
  );

  const handleResetPeriod = useCallback(() => {
    setDateFilter("hoje");
    setCustomRange(undefined);
    setIsComparing(false);
  }, []);

  const handleOpenCalendar = useCallback(
    (initialDate?: string) => {
      setCalendarInitialDate(initialDate ?? null);
      setActiveSection("calendar");
    },
    [setActiveSection],
  );

  const handlePlanForEvent = useCallback(
    (event: MarketplaceEvent) => {
      const channel =
        event.marketplaces.length > 0
          ? normalizeAdsChannel(event.marketplaces[0], event.marketplaces[0])
          : undefined;
      openNewPlan({
        date: event.date,
        channel:
          channel && channel !== "SITE"
            ? (channel as ConcreteAdsChannelId)
            : undefined,
      });
    },
    [openNewPlan],
  );

  const handlePlanForDate = useCallback(
    (isoDate: string) => {
      openNewPlan({ date: isoDate });
    },
    [openNewPlan],
  );

  const handleSelectCampaignSku = useCallback(
    (sku: string) => {
      const match =
        channelCampaigns.find((campaign) => campaign.sku === sku) ??
        allCampaigns.find((campaign) => campaign.sku === sku);
      if (match) openCampaignDetail(match);
    },
    [channelCampaigns, allCampaigns, openCampaignDetail],
  );

  const upsertWeekly = useUpsertAdsWeekly();
  const upsertAdsSpend = useUpsertAdsSpend();

  const handleSaveDay = async (payload: AdsEditDaySavePayload) => {
    try {
      await upsertAdsSpend.mutateAsync([
        {
          product_sku: payload.product_sku,
          channel: payload.channel,
          marketplace: payload.marketplace,
          spend_date: payload.spend_date,
          budget: payload.budget,
          spent: payload.spent,
          revenue: payload.revenue,
          impressions: payload.impressions,
          clicks: payload.clicks,
          add_to_cart: payload.add_to_cart,
          orders_with_ads: payload.orders_with_ads,
          items_sold: payload.items_sold,
        },
      ]);
      toast.success("Dia salvo");
      setEditDayTarget(null);
    } catch {
      toast.error("Não foi possível salvar o dia.");
    }
  };

  const handleCreatePlan = async (payload: AdsNewPlanSubmitPayload) => {
    try {
      await upsertWeekly.mutateAsync({
        product_sku: payload.productSku.trim(),
        channel: payload.channel,
        marketplace: payload.channel,
        week_start_date: mondayOfIso(payload.startDate),
        weekly_budget: payload.budget,
        orders_with_ads: 0,
        total_orders: 0,
        ads_category: "DIARIO",
      });
      toast.success("Plano semanal salvo.");
      setNewPlanOpen(false);
    } catch {
      const message = "Não foi possível salvar o plano semanal.";
      toast.error(message);
      throw new Error(message);
    }
  };

  const sectionTitle = selectedCampaign
    ? "Campanha"
    : activeSection === "overview"
      ? "Marketing"
      : activeSection === "campaigns"
        ? "Campanhas"
        : activeSection === "detail"
          ? "Campanha"
          : "Calendário comercial";

  const selectedChannelMeta =
    selectedChannel === "ALL" ? null : getAdsChannelMeta(selectedChannel);

  const budgetPct =
    stats.budget > 0 ? Math.min(100, Math.max(0, (stats.spend / stats.budget) * 100)) : 0;

  const renderDelta = (
    current: number | null | undefined,
    previous: number | null | undefined,
  ) => {
    if (!isComparing || !prevStats) return null;
    const delta = calcDelta(current, previous);
    if (!delta) return null;
    const Icon = delta.negative ? ArrowDownRight : ArrowUpRight;
    return (
      <>
        <span
          className={cn(styles.adDelta, delta.negative && styles.adDeltaNegative)}
          title={comparisonLabel}
        >
          <Icon className="size-3.5" aria-hidden="true" />
          {delta.text}
        </span>{" "}
        <span>vs. período anterior</span>
      </>
    );
  };

  const renderShare = (value: number, total: number | null, suffix: string) => {
    if (!adsAvailable || !stats.hasData || total == null || total <= 0) {
      return <span>Sem base comparável</span>;
    }
    return <span>{fmtPct1((value / total) * 100)} {suffix}</span>;
  };

  const campaignSectionProps = {
    campaigns: channelCampaigns,
    stats,
    dateRange: performanceRange,
    rawGrid: plannerGrid,
    isLoading: isPerformanceLoading,
    selectedChannel,
    onSelectChannel: setSelectedChannel,
    onOpenCampaignsView: () => setActiveSection("campaigns"),
    onOpenImporter: openImporterForChannel,
    onOpenWorkbench: openWorkbench,
    onOpenNewPlan: () => openNewPlan(),
    onOpenDayPlan: (prefill: NewPlanPrefill) => openNewPlan(prefill),
    onEditDay: setEditDayTarget,
    pendingCount,
    onlyPending,
    onToggleOnlyPending: () => setOnlyPending((value) => !value),
    selectedCampaign,
    onSelectCampaign: selectCampaign,
    actionsMap,
    onActionChange: updateAction,
  };

  const auroraScale = useAuroraViewportScale();
  // Mobile must render at 1:1 CSS pixels — the desktop fit() zoom would shrink
  // filters, KPIs and touch targets on phones in the 601–767px range.
  const effectiveAuroraZoom = isMobileViewport ? 1 : auroraScale.zoom;
  const contentKey = selectedCampaign ? "detail" : activeSection;

  const enterMotion = (delay = 0): MotionProps => ({
    initial: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: reducedMotion ? { duration: 0 } : { duration: 0.32, ease: AURORA_EASE, delay },
  });

  const kpiMotion = (index: number): MotionProps => ({
    ...enterMotion(0.04 + index * 0.045),
    whileHover: reducedMotion
      ? undefined
      : { y: -2, transition: { duration: 0.18, ease: AURORA_EASE } },
    whileTap: reducedMotion
      ? undefined
      : { scale: 0.985, transition: { duration: 0.14, ease: AURORA_EASE } },
  });

  const pressMotion: MotionProps = reducedMotion
    ? {}
    : {
        whileHover: { y: -1, transition: { duration: 0.18, ease: AURORA_EASE } },
        whileTap: { scale: 0.96, transition: { duration: 0.14, ease: AURORA_EASE } },
      };

  return (
    <div
      id="dashboard-content"
      className={styles.page}
      data-aurora-full-bleed="true"
      data-size={auroraScale.size}
      style={effectiveAuroraZoom !== 1 ? { zoom: effectiveAuroraZoom } : undefined}
    >
      <header className={styles.coast}>
        <motion.div
          className={styles.coastVista}
          aria-hidden="true"
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.76, ease: AURORA_EASE }}
        >
          <div style={{ backgroundImage: "url(/aurora/paisagens/marketing-claro.svg)" }} />
          <div style={{ backgroundImage: "url(/aurora/paisagens/marketing-escuro.svg)" }} />
        </motion.div>
        <div className={styles.coastScrim} aria-hidden="true" />

        <div className={styles.coastCopy}>
          <div className={styles.coastTitle}>
            <motion.h1
              key={sectionTitle}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reducedMotion ? { duration: 0 } : { duration: 0.32, ease: AURORA_EASE }
              }
            >
              {sectionTitle}
            </motion.h1>
            <span className={styles.coastDivider} aria-hidden="true" />
            <Link
              href="/tarefas?tab=colaboracao&canal=marketing"
              className={styles.teamButton}
              title="Conversar em #marketing"
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              <span>marketing</span>
            </Link>
          </div>

          <div className={styles.coastTools}>
            {selectedCampaign ? (
              <motion.button
                {...pressMotion}
                type="button"
                className={styles.coastButton}
                onClick={closeCampaignDetail}
              >
                <ArrowLeft className="size-[15px]" aria-hidden="true" />
                <span>Campanhas</span>
              </motion.button>
            ) : activeSection !== "overview" ? (
              <motion.button
                {...pressMotion}
                type="button"
                className={styles.coastButton}
                onClick={() => setActiveSection("overview")}
              >
                <ArrowLeft className="size-[15px]" aria-hidden="true" />
                <span>Central de Ads</span>
              </motion.button>
            ) : null}

            {!selectedCampaign && activeSection !== "calendar" && (
              <>
                <DateFilterPopover
                  open={calendarOpen}
                  onOpenChange={setCalendarOpen}
                  triggerDateDisplay={triggerDateDisplay}
                  dateFilter={dateFilter}
                  customRange={customRange}
                  onSelectPreset={handleSelectPreset}
                  onCustomRangeChange={handleCustomRangeChange}
                  isComparing={isComparing}
                  onComparingChange={setIsComparing}
                  comparisonType={comparisonType}
                  onComparisonTypeChange={setComparisonType}
                  customCompareRange={customCompareRange}
                  onCustomCompareRangeChange={setCustomCompareRange}
                  presetSearchTerm={presetSearchTerm}
                  onPresetSearchChange={setPresetSearchTerm}
                  filteredPresets={filteredPresets}
                  activeCalendarTab={activeCalendarTab}
                  onActiveCalendarTabChange={setActiveCalendarTab}
                  onApplyFilter={handleApplyFilter}
                  isMobileViewport={isMobileViewport}
                  size="sm"
                />

                <Popover open={channelMenuOpen} onOpenChange={setChannelMenuOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className={styles.coastButton}
                      title="Filtrar por canal"
                      aria-label={
                        selectedChannelMeta
                          ? `Canal: ${selectedChannelMeta.label}`
                          : "Todos os canais"
                      }
                    >
                      {selectedChannelMeta ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={selectedChannelMeta.logo}
                          alt=""
                          className="size-4 object-contain"
                        />
                      ) : (
                        <Store className="size-[15px]" aria-hidden="true" />
                      )}
                      <span>{selectedChannelMeta?.label ?? "Todos os canais"}</span>
                      <ChevronDown className="size-3.5 opacity-60" aria-hidden="true" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-60 p-1.5">
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted active:scale-[0.98] motion-reduce:transform-none"
                        onClick={() => {
                          setSelectedChannel("ALL");
                          setChannelMenuOpen(false);
                        }}
                      >
                        <Store className="size-4 text-muted-foreground" aria-hidden="true" />
                        <span className="flex-1">Todos os canais</span>
                        {selectedChannel === "ALL" ? (
                          <Check className="size-3.5 text-[var(--aurora-purple)]" aria-hidden="true" />
                        ) : null}
                      </button>
                      {ADS_CHANNELS.map((meta) => (
                        <button
                          key={meta.id}
                          type="button"
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-muted active:scale-[0.98] motion-reduce:transform-none"
                          onClick={() => {
                            setSelectedChannel(meta.id);
                            setChannelMenuOpen(false);
                          }}
                        >
                          <span
                            className={cn(
                              "inline-flex size-4 items-center justify-center overflow-hidden rounded",
                              meta.darkBg && "bg-zinc-900",
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={meta.logo} alt="" className="size-4 object-contain" />
                          </span>
                          <span className="flex-1">{meta.label}</span>
                          {selectedChannel === meta.id ? (
                            <Check className="size-3.5 text-[var(--aurora-purple)]" aria-hidden="true" />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
              </>
            )}

            {activeSection === "overview" && (
              <>
                <motion.button
                  {...pressMotion}
                  type="button"
                  className={cn(
                    styles.coastButton,
                    isComparing && styles.coastButtonActive,
                  )}
                  aria-pressed={isComparing}
                  onClick={() => setIsComparing((value) => !value)}
                  title="Comparar com o período anterior"
                >
                  <ArrowLeftRight className="size-[15px]" aria-hidden="true" />
                  <span>Comparar</span>
                </motion.button>

                <motion.button
                  {...pressMotion}
                  type="button"
                  className={cn(styles.coastButton, styles.coastDemoButton)}
                  onClick={openWorkbench}
                  title="Abrir a Conferência de investimento em Ads"
                >
                  <Maximize2 className="size-[15px]" aria-hidden="true" />
                  <span>Conferir</span>
                </motion.button>
              </>
            )}

            {!selectedCampaign && activeSection === "calendar" && (
              <motion.button
                {...pressMotion}
                type="button"
                className={styles.coastButton}
                onClick={() =>
                  openNewPlan({ date: calendarInitialDate ?? performanceRange.start })
                }
              >
                <Plus className="size-[15px]" aria-hidden="true" />
                <span>Novo plano</span>
              </motion.button>
            )}
          </div>
        </div>
      </header>

      <div className={styles.adBody}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={contentKey}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    y: -6,
                    transition: { duration: 0.16, ease: AURORA_EASE },
                  }
            }
            transition={reducedMotion ? { duration: 0 } : { duration: 0.32, ease: AURORA_EASE }}
          >
        {selectedCampaign ? (
          <AdsCampaignDetailView
            campaign={selectedCampaign}
            action={actionsMap[selectedCampaign.id] ?? "keep"}
            onActionChange={updateAction}
            onPlanAnother={(prefill) => openNewPlan(prefill)}
            onEditDay={setEditDayTarget}
            onOpenWeeklyBudget={() => {
              setSelectedCampaign(null);
              setRequestedCampaignsView("week");
              setActiveSection("campaigns");
            }}
          />
        ) : (
          <>
        {activeSection === "overview" && (
          <>
            <div className={styles.adKpis}>
              <motion.button
                {...kpiMotion(0)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender Faturamento via Ads"
              >
                <span>Faturamento via Ads</span>
                <strong>
                  {adsAvailable && stats.hasData ? fmtMoney(stats.adsRevenue) : "—"}
                </strong>
                <small>
                  {isComparing && prevStats
                    ? renderDelta(stats.adsRevenue, prevStats.adsRevenue) ?? (
                        <span>Sem base comparável</span>
                      )
                    : renderShare(stats.adsRevenue, stats.salesRevenue, "das vendas")}
                </small>
              </motion.button>

              <motion.button
                {...kpiMotion(1)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender Pedidos via Ads"
              >
                <span>Pedidos via Ads</span>
                <strong>{adsAvailable && stats.hasData ? fmtInt(stats.orders) : "—"}</strong>
                <small>
                  {isComparing && prevStats
                    ? renderDelta(stats.orders, prevStats.orders) ?? (
                        <span>Sem base comparável</span>
                      )
                    : renderShare(stats.orders, stats.salesOrders, "dos pedidos")}
                </small>
              </motion.button>

              <motion.button
                {...kpiMotion(2)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender Investimento"
              >
                <span>Investimento</span>
                <strong>{adsAvailable && stats.hasData ? fmtMoney(stats.spend) : "—"}</strong>
                <small>
                  {isComparing && prevStats ? renderDelta(stats.spend, prevStats.spend) : null}
                  {stats.hasPlan ? (
                    <>
                      <span className={styles.budgetMini} aria-hidden="true">
                        <motion.i
                          className={styles.budgetMiniFill}
                          initial={{ width: reducedMotion ? `${budgetPct}%` : "0%" }}
                          animate={{ width: `${budgetPct}%` }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : { duration: 0.52, ease: AURORA_EASE }
                          }
                        />
                      </span>
                      <span>de {fmtMoney(stats.budget)}</span>
                    </>
                  ) : !isComparing ? (
                    <span>Sem verba planejada</span>
                  ) : null}
                </small>
              </motion.button>

              <motion.button
                {...kpiMotion(3)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender ROAS"
              >
                <span>ROAS</span>
                <strong>{adsAvailable ? fmtRoas(stats.roas) : "—"}</strong>
                <small>
                  {isComparing && prevStats
                    ? renderDelta(stats.roas, prevStats.roas) ?? (
                        <span>Sem base comparável</span>
                      )
                    : <span>Retorno por real</span>}
                </small>
              </motion.button>

              <motion.button
                {...kpiMotion(4)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender ACOS"
              >
                <span>ACOS</span>
                <strong>{adsAvailable ? fmtPct1(stats.acos) : "—"}</strong>
                <small>
                  {isComparing && prevStats
                    ? renderDelta(stats.acos, prevStats.acos) ?? (
                        <span>Sem base comparável</span>
                      )
                    : <span>Sobre Ads</span>}
                </small>
              </motion.button>

              <motion.button
                {...kpiMotion(5)}
                type="button"
                className={styles.adKpi}
                onClick={() => setKpiInfoOpen(true)}
                title="Entender TACOS"
              >
                <span>TACOS</span>
                <strong>{adsAvailable ? fmtPct1(stats.tacos) : "—"}</strong>
                <small>
                  {isComparing && prevStats
                    ? renderDelta(stats.tacos, prevStats.tacos) ?? (
                        <span>Sem base comparável</span>
                      )
                    : <span>Sobre o total</span>}
                </small>
              </motion.button>
            </div>

            <motion.div
              className={styles.adInsights}
              {...enterMotion(0.12)}
            >
              <AdsJourneyPanel
                campaigns={channelCampaigns}
                allChannelCampaigns={allCampaigns}
                stats={stats}
                selectedChannel={selectedChannel}
                onSelectChannel={setSelectedChannel}
                onOpenCampaignDetail={openCampaignDetail}
                onResetPeriod={handleResetPeriod}
                isLoading={isPerformanceLoading}
                auroraZoom={effectiveAuroraZoom}
              />
              <AdsUpcomingPanel
                onOpenCalendar={handleOpenCalendar}
                onPlanForEvent={handlePlanForEvent}
                auroraZoom={effectiveAuroraZoom}
              />
            </motion.div>
          </>
        )}

        {activeSection === "campaigns" && (
          <AdsCampaignsSection
            {...campaignSectionProps}
            compact={false}
            requestedViewMode={requestedCampaignsView}
            onRequestedViewModeHandled={() => setRequestedCampaignsView(null)}
          />
        )}
        {activeSection === "overview" && (
          <AdsCampaignsSection
            {...campaignSectionProps}
            compact
            requestedViewMode={requestedCampaignsView}
            onRequestedViewModeHandled={() => setRequestedCampaignsView(null)}
          />
        )}
        {activeSection === "calendar" && (
          <AdsCommercialCalendar
            initialDate={calendarInitialDate}
            performanceGrid={plannerGrid}
            onPlanForDate={handlePlanForDate}
            onSelectCampaignSku={handleSelectCampaignSku}
            auroraZoom={effectiveAuroraZoom}
          />
        )}
          </>
        )}
          </motion.div>
        </AnimatePresence>
      </div>

      <AdsNewPlanDialog
        open={newPlanOpen}
        onOpenChange={(open) => {
          setNewPlanOpen(open);
          if (!open) {
            setNewPlanInitialDate(null);
            setNewPlanInitialSku(null);
            setNewPlanInitialBudget(null);
          }
        }}
        initialDate={newPlanInitialDate ?? performanceRange.start}
        initialChannel={planChannel}
        initialSku={newPlanInitialSku}
        initialBudget={newPlanInitialBudget}
        auroraZoom={effectiveAuroraZoom}
        catalog={planCatalog}
        onSubmit={handleCreatePlan}
        isSubmitting={upsertWeekly.isPending}
      />

      <AdsEditDayDialog
        open={Boolean(editDayTarget)}
        onOpenChange={(open: boolean) => {
          if (!open) setEditDayTarget(null);
        }}
        target={editDayTarget}
        isPending={upsertAdsSpend.isPending}
        auroraZoom={effectiveAuroraZoom}
        onSave={handleSaveDay}
      />

      <AdsKpiInfoDialog
        open={kpiInfoOpen}
        onOpenChange={setKpiInfoOpen}
        stats={stats}
        auroraZoom={effectiveAuroraZoom}
      />

      {isShopeeImportOpen && (
        <ShopeeAdsImportDialog
          open
          onOpenChange={setIsShopeeImportOpen}
        />
      )}
      {isMeliImportOpen && (
        <MercadoLivreAdsImportDialog
          open
          onOpenChange={setIsMeliImportOpen}
        />
      )}
      {isTikTokImportOpen && (
        <TikTokAdsImportDialog
          open
          onOpenChange={setIsTikTokImportOpen}
        />
      )}

      {isWorkbenchOpen && (
        <AdsInvestmentConferenceDialog
          open
          onClose={closeWorkbench}
          title="Conferência de investimento em Ads"
          subtitle={formattedDateRange}
          rows={conferenceRows}
          onlyPendingDefault
          bannerCollapsed={bannerCollapsed}
          onRestoreBanner={toggleBanner}
          zoom={effectiveAuroraZoom}
          permissionNote="Os valores só são gravados após a confirmação no importador do canal."
          onOpenImporter={(row) => {
            if (!row.importer) return;
            closeWorkbench();
            openImporterForChannel(row.importer);
          }}
        />
      )}
    </div>
  );
}
