"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import Cookies from "js-cookie";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import {
  AlertCircle,
  BarChart3,
  CircleDollarSign,
  Loader2,
  MapPinned,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import api from "@/services/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BuyerMap } from "@/components/modules/sales/buyer/BuyerMap";

type SalesDashboardResponse = {
  kpis: {
    total_revenue: number;
    total_orders: number;
    average_ticket: number;
    gross_margin_percent: number;
  };
  channel_performance: Array<{
    channel_name: string;
    revenue: number;
    volume: number;
    share_percent: number;
  }>;
  top_products: Array<{
    product_name: string;
    total_revenue: number;
    items_sold: number;
    margin_percent: number;
  }>;
};

type SalesListItem = {
  date: string;
  channel: string;
  total_value: number;
  items_count?: number;
  uf?: string | null;
};

type MarginItem = {
  product_name: string;
  total_revenue: number;
  margin_percent: number;
  margin_brl: number;
  volume_sold: number;
  category_quadrant: string;
  avg_cif_cost?: number;
  avg_sale_price?: number;
};

type BuyerProfileResponse = {
  total_sales_gender_m: number;
  total_sales_gender_f: number;
  total_sales_gender_u: number;
  avg_freight_national: number;
  freight_share_national: number;
  top_states: Array<{
    uf: string;
    total_revenue: number;
    orders_count: number;
    share_percent: number;
  }>;
  regional_data: Array<{
    region_name: string;
    avg_ticket: number;
    avg_freight: number;
    freight_share: number;
    orders_volume: number;
  }>;
};

type DreResponse = {
  gross_revenue: number;
  contribution_margin: number;
  ebitda: number;
  net_income: number;
};

type DREMonthColumn = {
  year: number;
  month: number;
  period_label: string;
  value: number;
};

type DREComparativeResponse = {
  blocks: Array<{
    result_key: string;
    result_months: DREMonthColumn[];
    items?: Array<{
      key: string;
      months: DREMonthColumn[];
    }>;
  }>;
};

type InventoryAnalyticsResponse = {
  gmroi: { value: number };
  sell_through_rate: { value: number };
  opportunity_cost: number;
};

type GenderProductRow = {
  product_name: string;
  channel: string;
  revenue: number;
  total_qty: number;
  male_qty: number;
  female_qty: number;
  unknown_qty: number;
  male_share: number;
  female_share: number;
  unknown_share: number;
};

type CategoryMonthlyRow = {
  month_key: string;
  month_label: string;
  category: string;
  revenue: number;
  quantity: number;
  margin_brl: number;
  margin_percent: number;
};

type MonthlyMeetingData = {
  salesDashboard: SalesDashboardResponse;
  salesList: SalesListItem[];
  salesHistory: SalesListItem[];
  marginAnalysis: MarginItem[];
  buyerProfile: BuyerProfileResponse;
  dre: DreResponse;
  dreComparative?: DREComparativeResponse;
  inventory: InventoryAnalyticsResponse;
  genderRows: GenderProductRow[];
  categoryMonthlyRows: CategoryMonthlyRow[];
  dreUnavailable: boolean;
};

type MonthSeriesItem = {
  monthKey: string;
  monthLabel: string;
  revenue: number;
  orders: number;
  ticket: number;
};

type DreEvolutionItem = {
  monthLabel: string;
  contribution: number;
  ebitda: number;
  netIncome: number;
};

const PIE_COLORS = [
  "#2563eb",
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
];

const fCurrency = (value: number) =>
  `R$ ${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fCompactCurrency = (value: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);

const fNumber = (value: number) => value.toLocaleString("pt-BR");

const fPercent = (value: number) =>
  `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;

function buildMonthOptions() {
  return Array.from({ length: 18 }).map((_, offset) => {
    const date = subMonths(startOfMonth(new Date()), offset);
    const value = format(date, "yyyy-MM");
    const label = format(date, "MMMM 'de' yyyy", { locale: ptBR });
    return {
      value,
      label: label.charAt(0).toUpperCase() + label.slice(1),
    };
  });
}

function getChangePercent(current: number, previous: number) {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

function findDreResultMonths(
  dreComparative: DREComparativeResponse | undefined,
  key: string,
) {
  if (!dreComparative) return [];
  const block = dreComparative.blocks.find((item) => item.result_key === key);
  return block?.result_months ?? [];
}

function findDreItemMonths(
  dreComparative: DREComparativeResponse | undefined,
  key: string,
) {
  if (!dreComparative) return [];
  for (const block of dreComparative.blocks) {
    const item = block.items?.find((line) => line.key === key);
    if (item) return item.months ?? [];
  }
  return [];
}

export default function ReuniaoPage() {
  const monthOptions = useMemo(() => buildMonthOptions(), []);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(
    monthOptions[0]?.value ?? format(new Date(), "yyyy-MM"),
  );
  const [genderChannelFilter, setGenderChannelFilter] = useState<string>("all");
  const [genderProductFilter, setGenderProductFilter] = useState<string>("all");

  const selectedDate = useMemo(() => {
    const [year, month] = selectedPeriod.split("-").map(Number);
    return new Date(year, month - 1, 1);
  }, [selectedPeriod]);

  const startDate = format(startOfMonth(selectedDate), "yyyy-MM-dd");
  const endDate = format(endOfMonth(selectedDate), "yyyy-MM-dd");
  const historyStartDate = format(
    startOfMonth(subMonths(selectedDate, 23)),
    "yyyy-MM-dd",
  );

  const { data, isLoading, isError } = useQuery<MonthlyMeetingData>({
    queryKey: ["monthly-meeting-bi", selectedPeriod],
    queryFn: async () => {
      const companySlug = (Cookies.get("pareto_company_slug") || "")
        .toLowerCase()
        .replace(/[-_]/g, "");
      const excludeAirFryer = companySlug === "animoshop";
      const selectedMonthNumber = selectedDate.getMonth() + 1;
      const dreMonthStart = Math.max(1, selectedMonthNumber - 11);

      const [
        salesDashboardRes,
        salesListRes,
        salesHistoryRes,
        marginRes,
        buyerRes,
        genderRes,
        categoryRes,
        dreRes,
        dreComparativeRes,
        inventoryRes,
      ] = await Promise.allSettled([
        api.get("/sales/dashboard", {
          params: {
            start_date: startDate,
            end_date: endDate,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/", {
          params: {
            start_date: startDate,
            end_date: endDate,
            limit: 5000,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/", {
          params: {
            start_date: historyStartDate,
            end_date: endDate,
            limit: 50000,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/margin-analysis", {
          params: {
            start_date: startDate,
            end_date: endDate,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/analytics/buyer-profile", {
          params: {
            start_date: startDate,
            end_date: endDate,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/analytics/gender-product-marketplace", {
          params: {
            start_date: startDate,
            end_date: endDate,
            top_n: 30,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/sales/analytics/category-monthly", {
          params: {
            start_date: historyStartDate,
            end_date: endDate,
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        excludeAirFryer
          ? Promise.reject(new Error("DRE disabled for AnimoShop exclusion mode"))
          : api.get("/finance/dre", {
              params: {
                year: selectedDate.getFullYear(),
                month: selectedMonthNumber,
                taxes_mode: "auto",
              },
            }),
        excludeAirFryer
          ? Promise.reject(new Error("DRE comparative disabled for AnimoShop exclusion mode"))
          : api.get("/finance/dre/comparative", {
              params: {
                year: selectedDate.getFullYear(),
                month_start: dreMonthStart,
                month_end: selectedMonthNumber,
                taxes_mode: "auto",
              },
            }),
        excludeAirFryer
          ? Promise.resolve({
              data: {
                gmroi: { value: 0 },
                sell_through_rate: { value: 0 },
                opportunity_cost: 0,
              },
            })
          : api.get("/inventory/analytics"),
      ]);

      if (salesDashboardRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar dashboard de vendas");
      }
      if (salesListRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar lista de vendas");
      }
      if (salesHistoryRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar historico de vendas");
      }
      if (marginRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar analise de margem");
      }
      if (buyerRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar perfil de compradores");
      }
      if (inventoryRes.status !== "fulfilled") {
        throw new Error("Falha ao carregar indicadores de estoque");
      }

      const dreUnavailable = dreRes.status !== "fulfilled";
      const dreData: DreResponse =
        dreRes.status === "fulfilled"
          ? dreRes.value.data
          : {
              gross_revenue: 0,
              contribution_margin: 0,
              ebitda: 0,
              net_income: 0,
            };

      return {
        salesDashboard: salesDashboardRes.value.data,
        salesList: salesListRes.value.data,
        salesHistory: salesHistoryRes.value.data,
        marginAnalysis: marginRes.value.data,
        buyerProfile: buyerRes.value.data,
        genderRows: genderRes.status === "fulfilled" ? genderRes.value.data : [],
        categoryMonthlyRows:
          categoryRes.status === "fulfilled" ? categoryRes.value.data : [],
        dre: dreData,
        dreComparative:
          dreComparativeRes.status === "fulfilled"
            ? dreComparativeRes.value.data
            : undefined,
        inventory: inventoryRes.value.data,
        dreUnavailable,
      };
    },
    retry: 1,
  });

  const filteredSalesCurrent = useMemo(
    () =>
      (data?.salesList ?? []).filter((sale) =>
        genderChannelFilter === "all" ? true : sale.channel === genderChannelFilter,
      ),
    [data?.salesList, genderChannelFilter],
  );

  const filteredSalesHistory = useMemo(
    () =>
      (data?.salesHistory ?? []).filter((sale) =>
        genderChannelFilter === "all" ? true : sale.channel === genderChannelFilter,
      ),
    [data?.salesHistory, genderChannelFilter],
  );

  const filteredMarginAnalysis = useMemo(
    () =>
      (data?.marginAnalysis ?? []).filter((item) =>
        genderProductFilter === "all"
          ? true
          : item.product_name === genderProductFilter,
      ),
    [data?.marginAnalysis, genderProductFilter],
  );

  const filteredTopProducts = useMemo(
    () =>
      (data?.salesDashboard?.top_products ?? []).filter((item) =>
        genderProductFilter === "all"
          ? true
          : item.product_name === genderProductFilter,
      ),
    [data?.salesDashboard?.top_products, genderProductFilter],
  );

  const dailySeries = useMemo(() => {
    const grouped = new Map<string, { revenue: number; orders: number }>();
    for (const sale of filteredSalesCurrent) {
      const day = sale.date?.slice(0, 10);
      if (!day) continue;
      const current = grouped.get(day) ?? { revenue: 0, orders: 0 };
      grouped.set(day, {
        revenue: current.revenue + Number(sale.total_value ?? 0),
        orders: current.orders + 1,
      });
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, values]) => ({
        date: format(new Date(`${dateKey}T00:00:00`), "dd/MM"),
        revenue: values.revenue,
        orders: values.orders,
      }));
  }, [filteredSalesCurrent]);

  const dailyVolumeValueSeries = useMemo(() => {
    const grouped = new Map<string, { value: number; quantity: number }>();
    for (const sale of filteredSalesCurrent) {
      const day = sale.date?.slice(0, 10);
      if (!day) continue;
      const current = grouped.get(day) ?? { value: 0, quantity: 0 };
      grouped.set(day, {
        value: current.value + Number(sale.total_value ?? 0),
        quantity: current.quantity + Number(sale.items_count ?? 1),
      });
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, values]) => ({
        date: format(new Date(`${dateKey}T00:00:00`), "dd/MM"),
        value: values.value,
        quantity: values.quantity,
      }));
  }, [filteredSalesCurrent]);

  const channelVolumeSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const sale of filteredSalesCurrent) {
      const channel = sale.channel || "Outros";
      grouped.set(channel, (grouped.get(channel) ?? 0) + Number(sale.items_count ?? 1));
    }
    return Array.from(grouped.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredSalesCurrent]);

  const topProductsVolumeSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of data?.genderRows ?? []) {
      const channelOk =
        genderChannelFilter === "all" || row.channel === genderChannelFilter;
      const productOk =
        genderProductFilter === "all" || row.product_name === genderProductFilter;
      if (!channelOk || !productOk) continue;
      grouped.set(
        row.product_name,
        (grouped.get(row.product_name) ?? 0) + Number(row.total_qty ?? 0),
      );
    }
    return Array.from(grouped.entries())
      .map(([product_name, qty]) => ({ product_name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 20);
  }, [data?.genderRows, genderChannelFilter, genderProductFilter]);

  const dailyVolumeSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const sale of filteredSalesCurrent) {
      const day = sale.date?.slice(0, 10);
      if (!day) continue;
      grouped.set(day, (grouped.get(day) ?? 0) + Number(sale.items_count ?? 1));
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, qty]) => ({
        date: format(new Date(`${dateKey}T00:00:00`), "dd/MM"),
        qty,
      }));
  }, [filteredSalesCurrent]);

  const channelSeries = useMemo(() => {
    const grouped = new Map<string, { revenue: number; volume: number }>();
    for (const sale of filteredSalesCurrent) {
      const channel = sale.channel || "Outros";
      const current = grouped.get(channel) ?? { revenue: 0, volume: 0 };
      grouped.set(channel, {
        revenue: current.revenue + Number(sale.total_value ?? 0),
        volume: current.volume + 1,
      });
    }
    const totalRevenue = Array.from(grouped.values()).reduce(
      (sum, item) => sum + item.revenue,
      0,
    );
    return Array.from(grouped.entries())
      .map(([name, values]) => ({
        name,
        revenue: values.revenue,
        volume: values.volume,
        sharePercent: totalRevenue > 0 ? (values.revenue / totalRevenue) * 100 : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [filteredSalesCurrent]);

  const monthSeries = useMemo<MonthSeriesItem[]>(() => {
    const grouped = new Map<string, { revenue: number; orders: number }>();
    for (const sale of filteredSalesHistory) {
      const key = sale.date?.slice(0, 7);
      if (!key) continue;
      const current = grouped.get(key) ?? { revenue: 0, orders: 0 };
      grouped.set(key, {
        revenue: current.revenue + Number(sale.total_value ?? 0),
        orders: current.orders + 1,
      });
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, values]) => ({
        monthKey,
        monthLabel: format(new Date(`${monthKey}-01T00:00:00`), "MMM/yy", {
          locale: ptBR,
        }),
        revenue: values.revenue,
        orders: values.orders,
        ticket: values.orders > 0 ? values.revenue / values.orders : 0,
      }));
  }, [filteredSalesHistory]);

  const monthlyChannelSeries = useMemo(() => {
    if (!filteredSalesHistory.length || !channelSeries.length) return [];
    const topChannels = channelSeries.slice(0, 4).map((c) => c.name);
    const grouped = new Map<string, Record<string, number>>();
    for (const sale of filteredSalesHistory) {
      const monthKey = sale.date?.slice(0, 7);
      if (!monthKey) continue;
      const channel = sale.channel || "Sem canal";
      if (!topChannels.includes(channel)) continue;
      const monthRow = grouped.get(monthKey) ?? {};
      monthRow[channel] = (monthRow[channel] ?? 0) + Number(sale.total_value ?? 0);
      grouped.set(monthKey, monthRow);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, values]) => {
        const row: Record<string, string | number> = {
          monthLabel: format(new Date(`${monthKey}-01T00:00:00`), "MMM/yy", {
            locale: ptBR,
          }),
        };
        topChannels.forEach((channel) => {
          row[channel] = Number(values[channel] ?? 0);
        });
        return row;
      });
  }, [channelSeries, filteredSalesHistory]);

  const topStatesSeries = useMemo(
    () =>
      (data?.buyerProfile?.top_states ?? [])
        .map((state) => ({
          uf: state.uf,
          revenue: Number(state.total_revenue ?? 0),
          orders: Number(state.orders_count ?? 0),
          sharePercent: Number(state.share_percent ?? 0),
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 12),
    [data?.buyerProfile?.top_states],
  );

  const ufVolumeValueSeries = useMemo(
    () =>
      topStatesSeries.map((state) => ({
        uf: state.uf,
        quantity: Number(state.orders ?? 0),
        avgUnit:
          Number(state.orders ?? 0) > 0
            ? Number(state.revenue ?? 0) / Number(state.orders ?? 1)
            : 0,
      })),
    [topStatesSeries],
  );

  const topProducts = useMemo(() => filteredTopProducts.slice(0, 10), [filteredTopProducts]);

  const worstMargins = useMemo(
    () =>
      [...filteredMarginAnalysis]
        .filter((item) => Number(item.volume_sold ?? 0) > 0)
        .sort(
          (a, b) => Number(a.margin_percent ?? 0) - Number(b.margin_percent ?? 0),
        )
        .slice(0, 10),
    [filteredMarginAnalysis],
  );

  const quadrantSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const item of filteredMarginAnalysis) {
      const quadrant = item.category_quadrant || "Outros";
      grouped.set(
        quadrant,
        (grouped.get(quadrant) ?? 0) + Number(item.total_revenue ?? 0),
      );
    }
    return Array.from(grouped.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredMarginAnalysis]);

  const marginScatter = useMemo(
    () =>
      filteredMarginAnalysis
        .filter((item) => Number(item.volume_sold ?? 0) > 0)
        .map((item) => ({
          x: Number(item.volume_sold ?? 0),
          y: Number(item.margin_brl ?? 0),
          z: Number(item.total_revenue ?? 0),
          name: item.product_name,
        })),
    [filteredMarginAnalysis],
  );

  const genderSeries = useMemo(() => {
    const buyer = data?.buyerProfile;
    return [
      { name: "Masculino", value: Number(buyer?.total_sales_gender_m ?? 0) },
      { name: "Feminino", value: Number(buyer?.total_sales_gender_f ?? 0) },
      { name: "Nao informado", value: Number(buyer?.total_sales_gender_u ?? 0) },
    ];
  }, [data?.buyerProfile]);

  const genderChannelOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(data?.genderRows ?? []).map((row) => row.channel),
          ...(data?.salesHistory ?? []).map((sale) => sale.channel || "Outros"),
        ]),
      ).sort((a, b) => a.localeCompare(b)),
    [data?.genderRows, data?.salesHistory],
  );

  const genderProductOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...(data?.genderRows ?? []).map((row) => row.product_name),
          ...(data?.marginAnalysis ?? []).map((row) => row.product_name),
          ...(data?.salesDashboard?.top_products ?? []).map((row) => row.product_name),
        ]),
      ).sort((a, b) => a.localeCompare(b)),
    [data?.genderRows, data?.marginAnalysis, data?.salesDashboard?.top_products],
  );

  useEffect(() => {
    if (
      genderChannelFilter !== "all" &&
      !genderChannelOptions.includes(genderChannelFilter)
    ) {
      setGenderChannelFilter("all");
    }
  }, [genderChannelFilter, genderChannelOptions]);

  useEffect(() => {
    if (
      genderProductFilter !== "all" &&
      !genderProductOptions.includes(genderProductFilter)
    ) {
      setGenderProductFilter("all");
    }
  }, [genderProductFilter, genderProductOptions]);

  const filteredGenderRows = useMemo(
    () =>
      (data?.genderRows ?? []).filter((row) => {
        const channelOk =
          genderChannelFilter === "all" || row.channel === genderChannelFilter;
        const productOk =
          genderProductFilter === "all" || row.product_name === genderProductFilter;
        return channelOk && productOk;
      }),
    [data?.genderRows, genderChannelFilter, genderProductFilter],
  );

  const genderByProduct = useMemo(() => {
    const grouped = new Map<
      string,
      {
        product_name: string;
        total_qty: number;
        male_qty: number;
        female_qty: number;
        unknown_qty: number;
        revenue: number;
      }
    >();

    for (const row of filteredGenderRows) {
      const current = grouped.get(row.product_name) ?? {
        product_name: row.product_name,
        total_qty: 0,
        male_qty: 0,
        female_qty: 0,
        unknown_qty: 0,
        revenue: 0,
      };
      current.total_qty += Number(row.total_qty ?? 0);
      current.male_qty += Number(row.male_qty ?? 0);
      current.female_qty += Number(row.female_qty ?? 0);
      current.unknown_qty += Number(row.unknown_qty ?? 0);
      current.revenue += Number(row.revenue ?? 0);
      grouped.set(row.product_name, current);
    }

    return Array.from(grouped.values())
      .sort((a, b) => b.total_qty - a.total_qty)
      .slice(0, 12)
      .map((item) => ({
        ...item,
        male_share:
          item.total_qty > 0 ? (item.male_qty / item.total_qty) * 100 : 0,
        female_share:
          item.total_qty > 0 ? (item.female_qty / item.total_qty) * 100 : 0,
        unknown_share:
          item.total_qty > 0 ? (item.unknown_qty / item.total_qty) * 100 : 0,
      }));
  }, [filteredGenderRows]);

  const genderByChannel = useMemo(() => {
    const grouped = new Map<
      string,
      { channel: string; male_qty: number; female_qty: number; unknown_qty: number }
    >();
    for (const row of filteredGenderRows) {
      const current = grouped.get(row.channel) ?? {
        channel: row.channel,
        male_qty: 0,
        female_qty: 0,
        unknown_qty: 0,
      };
      current.male_qty += Number(row.male_qty ?? 0);
      current.female_qty += Number(row.female_qty ?? 0);
      current.unknown_qty += Number(row.unknown_qty ?? 0);
      grouped.set(row.channel, current);
    }
    return Array.from(grouped.values())
      .map((item) => ({
        ...item,
        total_qty: item.male_qty + item.female_qty + item.unknown_qty,
      }))
      .sort((a, b) => b.total_qty - a.total_qty)
      .slice(0, 8);
  }, [filteredGenderRows]);

  const productMarketplaceRevenueSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of filteredGenderRows) {
      const key = `${row.product_name}@@${row.channel}`;
      grouped.set(key, (grouped.get(key) ?? 0) + Number(row.revenue ?? 0));
    }
    return Array.from(grouped.entries())
      .map(([key, revenue]) => {
        const [product, channel] = key.split("@@");
        return { product, channel, revenue };
      })
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15);
  }, [filteredGenderRows]);

  const ticketIdealMetrics = useMemo(() => {
    const rows = filteredMarginAnalysis.filter(
      (row) => Number(row.volume_sold ?? 0) > 0,
    );
    const totalQty = rows.reduce((sum, row) => sum + Number(row.volume_sold ?? 0), 0);
    const totalRevenue = rows.reduce(
      (sum, row) => sum + Number(row.total_revenue ?? 0),
      0,
    );
    const weightedCost = rows.reduce(
      (sum, row) =>
        sum + Number(row.avg_cif_cost ?? 0) * Number(row.volume_sold ?? 0),
      0,
    );
    const ticketReal = totalQty > 0 ? totalRevenue / totalQty : 0;
    const avgCost = totalQty > 0 ? weightedCost / totalQty : 0;
    const idealTicket = avgCost * 1.9;
    return {
      ticketReal,
      idealTicket,
      totalQty,
      totalRevenue,
      spread: ticketReal - idealTicket,
    };
  }, [filteredMarginAnalysis]);

  const ticketIdealBar = useMemo(
    () => [
      { name: "Ticket Real", value: ticketIdealMetrics.ticketReal },
      { name: "Ticket Ideal", value: ticketIdealMetrics.idealTicket },
    ],
    [ticketIdealMetrics],
  );

  const idealScatterSeries = useMemo(
    () =>
      filteredMarginAnalysis
        .filter((row) => Number(row.volume_sold ?? 0) > 0)
        .map((row) => {
          const qty = Number(row.volume_sold ?? 0);
          const real = Number(row.avg_sale_price ?? 0);
          const cost = Number(row.avg_cif_cost ?? 0);
          const ideal = cost * 1.9;
          return {
            product: row.product_name,
            quantity: qty,
            delta: real - ideal,
            realTicket: real,
            idealTicket: ideal,
            revenue: Number(row.total_revenue ?? 0),
          };
        }),
    [filteredMarginAnalysis],
  );

  const selectedMonthKey = format(selectedDate, "yyyy-MM");
  const previousMonthKey = format(subMonths(selectedDate, 1), "yyyy-MM");
  const selectedYear = selectedDate.getFullYear();
  const previousYear = selectedYear - 1;

  const selectedMonthData = monthSeries.find((item) => item.monthKey === selectedMonthKey);
  const previousMonthData = monthSeries.find((item) => item.monthKey === previousMonthKey);

  const revenueDelta = getChangePercent(
    selectedMonthData?.revenue ?? 0,
    previousMonthData?.revenue ?? 0,
  );
  const ordersDelta = getChangePercent(
    selectedMonthData?.orders ?? 0,
    previousMonthData?.orders ?? 0,
  );
  const ticketDelta = getChangePercent(
    selectedMonthData?.ticket ?? 0,
    previousMonthData?.ticket ?? 0,
  );

  const filteredRevenueFromSales = useMemo(
    () =>
      filteredSalesCurrent.reduce(
        (sum, sale) => sum + Number(sale.total_value ?? 0),
        0,
      ),
    [filteredSalesCurrent],
  );

  const filteredRevenueFromGender = useMemo(
    () =>
      filteredGenderRows.reduce(
        (sum, row) => sum + Number(row.revenue ?? 0),
        0,
      ),
    [filteredGenderRows],
  );

  const kpiRevenue =
    genderProductFilter !== "all"
      ? filteredRevenueFromGender
      : genderChannelFilter !== "all"
        ? filteredRevenueFromSales
        : data?.salesDashboard?.kpis?.total_revenue ?? 0;
  const kpiOrders =
    genderChannelFilter !== "all"
      ? filteredSalesCurrent.length
      : data?.salesDashboard?.kpis?.total_orders ?? 0;
  const kpiTicket = kpiOrders > 0 ? kpiRevenue / kpiOrders : 0;
  const productContributionMargin = useMemo(
    () =>
      filteredMarginAnalysis.reduce(
        (sum, item) =>
          sum + Number(item.margin_brl ?? 0) * Number(item.volume_sold ?? 0),
        0,
      ),
    [filteredMarginAnalysis],
  );
  const displayedContributionMargin =
    Number(data?.dre?.contribution_margin ?? 0) !== 0
      ? Number(data?.dre?.contribution_margin ?? 0)
      : productContributionMargin;

  const dreEvolution = useMemo<DreEvolutionItem[]>(() => {
    const contributionMonths = findDreResultMonths(
      data?.dreComparative,
      "margem_contribuicao",
    );
    const ebitdaMonths = findDreResultMonths(data?.dreComparative, "ebitda");
    const netIncomeMonths = findDreResultMonths(data?.dreComparative, "lucro_liquido");

    const keys = new Set<string>();
    contributionMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));
    ebitdaMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));
    netIncomeMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));

    return Array.from(keys)
      .sort((a, b) => {
        const [aYear, aMonth] = a.split("-").map(Number);
        const [bYear, bMonth] = b.split("-").map(Number);
        const aDate = new Date(aYear, aMonth - 1, 1).getTime();
        const bDate = new Date(bYear, bMonth - 1, 1).getTime();
        return aDate - bDate;
      })
      .map((key) => {
        const [year, month] = key.split("-").map(Number);
        const contribution =
          contributionMonths.find((item) => item.year === year && item.month === month)
            ?.value ?? 0;
        const ebitda =
          ebitdaMonths.find((item) => item.year === year && item.month === month)?.value ??
          0;
        const netIncome =
          netIncomeMonths.find((item) => item.year === year && item.month === month)
            ?.value ?? 0;

        return {
          monthLabel: format(new Date(year, month - 1, 1), "MMM/yy", {
            locale: ptBR,
          }),
          contribution,
          ebitda,
          netIncome,
        };
      });
  }, [data?.dreComparative]);

  const cmvInvestmentSeries = useMemo(() => {
    const cmvMonths = findDreItemMonths(data?.dreComparative, "cmv");
    const feesMonths = findDreItemMonths(data?.dreComparative, "taxas_marketplace");
    const freightMonths = findDreItemMonths(data?.dreComparative, "frete");
    const adsMonths = findDreItemMonths(data?.dreComparative, "ads");

    const keys = new Set<string>();
    cmvMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));
    feesMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));
    freightMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));
    adsMonths.forEach((m) => keys.add(`${m.year}-${m.month}`));

    return Array.from(keys)
      .sort((a, b) => {
        const [aYear, aMonth] = a.split("-").map(Number);
        const [bYear, bMonth] = b.split("-").map(Number);
        return new Date(aYear, aMonth - 1, 1).getTime() - new Date(bYear, bMonth - 1, 1).getTime();
      })
      .map((key) => {
        const [year, month] = key.split("-").map(Number);
        const findValue = (arr: DREMonthColumn[]) =>
          arr.find((m) => m.year === year && m.month === month)?.value ?? 0;
        return {
          monthLabel: format(new Date(year, month - 1, 1), "MMM/yy", { locale: ptBR }),
          cmv: findValue(cmvMonths),
          taxas: findValue(feesMonths),
          frete: findValue(freightMonths),
          ads: findValue(adsMonths),
        };
      });
  }, [data?.dreComparative]);

  const freightTicketMonthlySeries = useMemo(() => {
    const freightMonths = findDreItemMonths(data?.dreComparative, "frete");
    const monthByKey = new Map(monthSeries.map((item) => [item.monthKey, item]));

    return monthSeries.map((item) => {
      const [year, month] = item.monthKey.split("-").map(Number);
      const freight =
        freightMonths.find((m) => m.year === year && m.month === month)?.value ?? 0;
      const ticketWithFreight = item.ticket;
      const avgFreight = item.orders > 0 ? Math.abs(freight) / item.orders : 0;
      const ticketWithoutFreight = Math.max(0, ticketWithFreight - avgFreight);
      const row = monthByKey.get(item.monthKey) ?? item;
      return {
        monthLabel: row.monthLabel,
        ticketWithFreight,
        ticketWithoutFreight,
        avgFreight,
      };
    });
  }, [data?.dreComparative, monthSeries]);

  const storeShareSeries = useMemo(() => {
    const grouped = new Map<
      string,
      { totalRevenue: number; storeRevenue: number; marketplaceRevenue: number }
    >();
    for (const sale of filteredSalesHistory) {
      const monthKey = sale.date?.slice(0, 7);
      if (!monthKey) continue;
      const channel = (sale.channel || "").toUpperCase();
      const isStore =
        channel.includes("ANIMO") ||
        channel.includes("LOJA") ||
        channel.includes("SITE");
      const current = grouped.get(monthKey) ?? {
        totalRevenue: 0,
        storeRevenue: 0,
        marketplaceRevenue: 0,
      };
      const value = Number(sale.total_value ?? 0);
      current.totalRevenue += value;
      if (isStore) {
        current.storeRevenue += value;
      } else {
        current.marketplaceRevenue += value;
      }
      grouped.set(monthKey, current);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, values]) => ({
        monthLabel: format(new Date(`${monthKey}-01T00:00:00`), "MMM/yy", {
          locale: ptBR,
        }),
        storeRevenue: values.storeRevenue,
        marketplaceRevenue: values.marketplaceRevenue,
        storeShare:
          values.totalRevenue > 0
            ? (values.storeRevenue / values.totalRevenue) * 100
            : 0,
      }));
  }, [filteredSalesHistory]);

  const annualRevenueComparisonSeries = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const sale of filteredSalesHistory) {
      const saleDate = new Date(sale.date);
      if (Number.isNaN(saleDate.getTime())) continue;
      const key = `${saleDate.getFullYear()}-${saleDate.getMonth() + 1}`;
      grouped.set(key, (grouped.get(key) ?? 0) + Number(sale.total_value ?? 0));
    }

    const monthLabels = [
      "Jan",
      "Fev",
      "Mar",
      "Abr",
      "Mai",
      "Jun",
      "Jul",
      "Ago",
      "Set",
      "Out",
      "Nov",
      "Dez",
    ];

    return Array.from({ length: 12 }).map((_, index) => {
      const month = index + 1;
      return {
        month: monthLabels[index],
        atual: Number(grouped.get(`${selectedYear}-${month}`) ?? 0),
        anterior: Number(grouped.get(`${previousYear}-${month}`) ?? 0),
      };
    });
  }, [filteredSalesHistory, selectedYear, previousYear]);

  const annualRevenueYtd = useMemo(() => {
    const selectedMonthNumber = selectedDate.getMonth() + 1;
    const values = annualRevenueComparisonSeries.slice(0, selectedMonthNumber);
    const atual = values.reduce((sum, item) => sum + item.atual, 0);
    const anterior = values.reduce((sum, item) => sum + item.anterior, 0);
    const delta = getChangePercent(atual, anterior);
    return { atual, anterior, delta };
  }, [annualRevenueComparisonSeries, selectedDate]);

  const filteredCategoryRows = useMemo(
    () => data?.categoryMonthlyRows ?? [],
    [data?.categoryMonthlyRows],
  );

  const activeCategoryKeys = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of filteredCategoryRows) {
      grouped.set(
        row.category,
        (grouped.get(row.category) ?? 0) + Number(row.revenue ?? 0),
      );
    }
    return Array.from(grouped.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([category]) => category);
  }, [filteredCategoryRows]);

  const categoryRevenueSeries = useMemo(() => {
    const grouped = new Map<string, Record<string, number | string>>();
    for (const row of filteredCategoryRows) {
      if (!activeCategoryKeys.includes(row.category)) continue;
      const current = grouped.get(row.month_key) ?? {
        monthKey: row.month_key,
        monthLabel: row.month_label,
      };
      current[row.category] = Number(row.revenue ?? 0);
      grouped.set(row.month_key, current);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => row);
  }, [filteredCategoryRows, activeCategoryKeys]);

  const categoryMarginSeries = useMemo(() => {
    const grouped = new Map<string, Record<string, number | string>>();
    for (const row of filteredCategoryRows) {
      if (!activeCategoryKeys.includes(row.category)) continue;
      const current = grouped.get(row.month_key) ?? {
        monthKey: row.month_key,
        monthLabel: row.month_label,
      };
      current[row.category] = Number(row.margin_percent ?? 0);
      grouped.set(row.month_key, current);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => row);
  }, [filteredCategoryRows, activeCategoryKeys]);

  const categoryQtySeries = useMemo(() => {
    const grouped = new Map<string, Record<string, number | string>>();
    for (const row of filteredCategoryRows) {
      if (!activeCategoryKeys.includes(row.category)) continue;
      const current = grouped.get(row.month_key) ?? {
        monthKey: row.month_key,
        monthLabel: row.month_label,
      };
      current[row.category] = Number(row.quantity ?? 0);
      grouped.set(row.month_key, current);
    }
    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, row]) => row);
  }, [filteredCategoryRows, activeCategoryKeys]);

  if (isLoading) {
    return (
      <div className="flex min-h-[calc(100vh-140px)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-[calc(100vh-140px)] items-center justify-center px-4">
        <div className="flex max-w-xl items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-700">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p className="text-sm">
            Nao foi possivel carregar os dados da reuniao mensal. Verifique as
            integracoes e tente novamente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1800px] space-y-6 p-5 lg:p-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Reuniao Mensal - BI Comercial
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Versao integrada do BI com foco em marketplace, produto, geografia e
              margem.
            </p>
          </div>

          <div className="w-full md:w-[280px]">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Competencia
            </label>
            <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o mes" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {data.dreUnavailable && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          DRE indisponivel nesta base no momento. Os blocos de vendas, canais e
          produto continuam ativos.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Filtro Global: Marketplace
          </label>
          <Select value={genderChannelFilter} onValueChange={setGenderChannelFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Todos os marketplaces" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {genderChannelOptions.map((channel) => (
                <SelectItem key={channel} value={channel}>
                  {channel}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            Filtro Global: Produto
          </label>
          <Select value={genderProductFilter} onValueChange={setGenderProductFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Todos os produtos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {genderProductOptions.map((product) => (
                <SelectItem key={product} value={product}>
                  {product}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {genderProductFilter !== "all" && (
          <p className="text-xs text-slate-500 md:col-span-2">
            Filtro de produto impacta visuais de produto/genero. Em visoes gerais
            de pedidos, o recorte pode ser parcial por limite de fonte.
          </p>
        )}
      </div>

      <Tabs defaultValue="simplificada" className="space-y-6">
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max min-w-full">
            <TabsTrigger value="simplificada">Visualizacao Simplificada</TabsTrigger>
            <TabsTrigger value="volume-local">Volume por Local</TabsTrigger>
            <TabsTrigger value="volume-marketplace">
              Volume por Marketplace
            </TabsTrigger>
            <TabsTrigger value="evolucao">Evolucao Geral</TabsTrigger>
            <TabsTrigger value="cmv-investimento">CMV x Investimento</TabsTrigger>
            <TabsTrigger value="geral-complementar">
              Geral Complementar
            </TabsTrigger>
            <TabsTrigger value="marketplaces">Marketplaces</TabsTrigger>
            <TabsTrigger value="produto-marketplace">
              Faturamento Produto x Marketplace
            </TabsTrigger>
            <TabsTrigger value="ticket-ideal">Ticket e Valor Ideal</TabsTrigger>
            <TabsTrigger value="dispersao-ideal">Dispersao Valor Ideal</TabsTrigger>
            <TabsTrigger value="geografia">Geografia e Genero</TabsTrigger>
            <TabsTrigger value="produto">Produto e Margem</TabsTrigger>
            <TabsTrigger value="genero-produto">Genero por Produto</TabsTrigger>
            <TabsTrigger value="genero-relativo">Genero Relativo</TabsTrigger>
            <TabsTrigger value="resultado-categoria">
              Resultado por Categoria
            </TabsTrigger>
            <TabsTrigger value="comparacao-anual">
              Comparacao Faturamento Anual
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="simplificada" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Faturamento"
              value={fCurrency(kpiRevenue)}
              icon={TrendingUp}
              delta={revenueDelta}
            />
            <MetricCard
              title="Pedidos"
              value={fNumber(kpiOrders)}
              icon={ShoppingCart}
              delta={ordersDelta}
            />
            <MetricCard
              title="Ticket Medio"
              value={fCurrency(kpiTicket)}
              icon={BarChart3}
              delta={ticketDelta}
            />
            <MetricCard
              title="Margem Contribuicao"
              value={fCurrency(displayedContributionMargin)}
              icon={CircleDollarSign}
              highlightClassName="text-emerald-600 dark:text-emerald-400"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Faturamento x Pedidos (dia)</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" />
                    <YAxis
                      yAxisId="left"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Faturamento"
                          ? [fCurrency(Number(value ?? 0)), String(name)]
                          : [fNumber(Number(value ?? 0)), String(name)]
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Faturamento"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="orders"
                      name="Pedidos"
                      stroke="#16a34a"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Participacao por Origem</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={channelSeries}
                      dataKey="revenue"
                      nameKey="name"
                      innerRadius={70}
                      outerRadius={120}
                    >
                      {channelSeries.map((entry, index) => (
                        <Cell
                          key={`${entry.name}-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="volume-local" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <BuyerMap data={data.buyerProfile.top_states ?? []} />

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Quantidade Vendida e Ticket Medio por UF
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[400px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={ufVolumeValueSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="uf" />
                    <YAxis yAxisId="left" tickFormatter={(v) => fNumber(Number(v))} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Ticket Medio"
                          ? [fCurrency(Number(value ?? 0)), String(name)]
                          : [fNumber(Number(value ?? 0)), String(name)]
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="quantity"
                      name="Quantidade Vendida"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="avgUnit"
                      name="Ticket Medio"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Quantidade Vendida e Valor Total por Dia
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyVolumeValueSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" />
                  <YAxis
                    yAxisId="left"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip
                    formatter={(value, name) =>
                      name === "Valor Total"
                        ? [fCurrency(Number(value ?? 0)), String(name)]
                        : [fNumber(Number(value ?? 0)), String(name)]
                    }
                  />
                  <Legend />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="value"
                    name="Valor Total"
                    stroke="#16a34a"
                    strokeWidth={2.8}
                    dot={{ r: 2 }}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="quantity"
                    name="Quantidade Vendida"
                    fill="#0ea5e9"
                    radius={[6, 6, 0, 0]}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {genderProductFilter !== "all" && (
            <p className="text-xs text-slate-500">
              Nesta aba, o filtro de produto nao altera mapas/UF por limitacao da
              base agregada por estado.
            </p>
          )}
        </TabsContent>

        <TabsContent value="volume-marketplace" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Top Produtos por Quantidade Vendida
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[420px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topProductsVolumeSeries}
                    layout="vertical"
                    margin={{ top: 10, right: 20, left: 55, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" tickFormatter={(v) => fNumber(Number(v))} />
                    <YAxis
                      dataKey="product_name"
                      type="category"
                      width={180}
                      tickFormatter={(value) => String(value).slice(0, 26)}
                    />
                    <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                    <Bar
                      dataKey="qty"
                      name="Quantidade Vendida"
                      fill="#2563eb"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Quantidade por Origem</CardTitle>
              </CardHeader>
              <CardContent className="h-[420px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={channelVolumeSeries}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={78}
                      outerRadius={128}
                    >
                      {channelVolumeSeries.map((entry, index) => (
                        <Cell
                          key={`${entry.name}-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Quantidade Vendida por Dia (Marketplace)
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyVolumeSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" />
                  <YAxis tickFormatter={(v) => fNumber(Number(v))} />
                  <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                  <Legend />
                  <Bar
                    dataKey="qty"
                    name="Quantidade Vendida"
                    fill="#ec4899"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="qty"
                    name="Tendencia"
                    stroke="#9333ea"
                    strokeWidth={2.6}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="evolucao" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Evolucao Mensal de Faturamento</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="monthLabel" />
                    <YAxis
                      yAxisId="left"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Faturamento"
                          ? [fCurrency(Number(value ?? 0)), String(name)]
                          : [fNumber(Number(value ?? 0)), String(name)]
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Faturamento"
                      fill="#0ea5e9"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="orders"
                      name="Pedidos"
                      stroke="#1d4ed8"
                      strokeWidth={2.6}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Evolucao DRE (quando disponivel)</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                {dreEvolution.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={dreEvolution}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="monthLabel" />
                      <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                      <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                      <Legend />
                      <Bar
                        dataKey="contribution"
                        name="Margem Contribuicao"
                        fill="#22c55e"
                        radius={[6, 6, 0, 0]}
                      />
                      <Line
                        type="monotone"
                        dataKey="ebitda"
                        name="EBITDA"
                        stroke="#f59e0b"
                        strokeWidth={2.6}
                      />
                      <Line
                        type="monotone"
                        dataKey="netIncome"
                        name="Lucro Liquido"
                        stroke="#6366f1"
                        strokeWidth={2.6}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
                    Sem historico de DRE para montar serie comparativa nesta competencia.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Margem Bruta % (Dashboard)"
              value={fPercent(Number(data.salesDashboard.kpis.gross_margin_percent ?? 0))}
              icon={TrendingUp}
              highlightClassName="text-emerald-600 dark:text-emerald-400"
            />
            <MetricCard
              title="Frete Medio Nacional"
              value={fCurrency(Number(data.buyerProfile.avg_freight_national ?? 0))}
              icon={MapPinned}
            />
            <MetricCard
              title="Share Frete no Ticket"
              value={fPercent(Number(data.buyerProfile.freight_share_national ?? 0))}
              icon={MapPinned}
            />
            <MetricCard
              title="Sell Through"
              value={`${Number(data.inventory.sell_through_rate.value ?? 0).toFixed(1)}%`}
              icon={TrendingUp}
            />
          </div>
        </TabsContent>

        <TabsContent value="cmv-investimento" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <MetricCard
              title="GMROI"
              value={`${Number(data.inventory.gmroi.value ?? 0).toFixed(2)}x`}
              icon={TrendingUp}
            />
            <MetricCard
              title="Sell Through"
              value={`${Number(data.inventory.sell_through_rate.value ?? 0).toFixed(1)}%`}
              icon={BarChart3}
            />
            <MetricCard
              title="Custo de Oportunidade"
              value={fCurrency(Number(data.inventory.opportunity_cost ?? 0))}
              icon={CircleDollarSign}
            />
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Evolucao de CMV, Taxas, Frete e Ads
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[420px] pt-2">
              {cmvInvestmentSeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={cmvInvestmentSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="monthLabel" />
                    <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Legend />
                    <Bar
                      dataKey="cmv"
                      name="CMV"
                      fill="#475569"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      type="monotone"
                      dataKey="taxas"
                      name="Taxas Marketplace"
                      stroke="#0ea5e9"
                      strokeWidth={2.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="frete"
                      name="Frete"
                      stroke="#16a34a"
                      strokeWidth={2.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="ads"
                      name="Ads"
                      stroke="#f59e0b"
                      strokeWidth={2.5}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
                  Sem historico de CMV/taxas/frete/ads no DRE comparativo para esta competencia.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="geral-complementar" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Faturamento x Pedidos</CardTitle>
              </CardHeader>
              <CardContent className="h-[360px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="monthLabel" />
                    <YAxis
                      yAxisId="left"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis yAxisId="right" orientation="right" />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Faturamento"
                          ? [fCurrency(Number(value ?? 0)), String(name)]
                          : [fNumber(Number(value ?? 0)), String(name)]
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Faturamento"
                      fill="#16a34a"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="orders"
                      name="Pedidos"
                      stroke="#1e3a8a"
                      strokeWidth={2.7}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Frete Medio x Ticket Medio</CardTitle>
              </CardHeader>
              <CardContent className="h-[360px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={freightTicketMonthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="monthLabel" />
                    <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="ticketWithFreight"
                      name="Ticket Medio com Frete"
                      stroke="#16a34a"
                      strokeWidth={2.6}
                    />
                    <Line
                      type="monotone"
                      dataKey="ticketWithoutFreight"
                      name="Ticket Medio sem Frete"
                      stroke="#1e3a8a"
                      strokeWidth={2.6}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgFreight"
                      name="Frete Medio"
                      stroke="#eab308"
                      strokeWidth={2.6}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Participacao da Loja Virtual</CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={storeShareSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="monthLabel" />
                  <YAxis
                    yAxisId="left"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === "Share Loja Virtual %"
                        ? [`${Number(value).toFixed(2)}%`, String(name)]
                        : [fCurrency(Number(value ?? 0)), String(name)]
                    }
                  />
                  <Legend />
                  <Bar
                    yAxisId="left"
                    dataKey="marketplaceRevenue"
                    name="Faturamento Marketplace"
                    fill="#1e3a8a"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    yAxisId="left"
                    dataKey="storeRevenue"
                    name="Faturamento Loja Virtual"
                    fill="#16a34a"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="storeShare"
                    name="Share Loja Virtual %"
                    stroke="#eab308"
                    strokeWidth={2.8}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="marketplaces" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Faturamento por Marketplace</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={channelSeries}
                    layout="vertical"
                    margin={{ top: 10, right: 20, left: 45, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis type="category" dataKey="name" width={140} />
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Bar
                      dataKey="revenue"
                      name="Faturamento"
                      fill="#2563eb"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Participacao por Marketplace</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={channelSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis
                      yAxisId="left"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                    />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "Share %"
                          ? [`${Number(value).toFixed(2)}%`, String(name)]
                          : [fCurrency(Number(value ?? 0)), String(name)]
                      }
                    />
                    <Legend />
                    <Bar
                      yAxisId="left"
                      dataKey="revenue"
                      name="Faturamento"
                      fill="#16a34a"
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="sharePercent"
                      name="Share %"
                      stroke="#f59e0b"
                      strokeWidth={2.8}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Evolucao de Faturamento dos Principais Marketplaces
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyChannelSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="monthLabel" />
                  <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                  <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                  <Legend />
                  {channelSeries.slice(0, 4).map((channel, index) => (
                    <Line
                      key={channel.name}
                      type="monotone"
                      dataKey={channel.name}
                      stroke={PIE_COLORS[index % PIE_COLORS.length]}
                      strokeWidth={2.5}
                      dot={{ r: 2 }}
                    />
                  ))}
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="produto-marketplace" className="space-y-6">
          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Faturamento por Produto x Marketplace
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[430px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={productMarketplaceRevenueSeries}
                  layout="vertical"
                  margin={{ top: 10, right: 25, left: 65, bottom: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <YAxis
                    type="category"
                    dataKey="product"
                    width={180}
                    tickFormatter={(value) => String(value).slice(0, 26)}
                  />
                  <Tooltip
                    formatter={(value, name) =>
                      name === "Faturamento"
                        ? [fCurrency(Number(value ?? 0)), "Faturamento"]
                        : [String(value), "Marketplace"]
                    }
                    labelFormatter={(_, payload) =>
                      payload && payload[0]
                        ? `${payload[0].payload.product} - ${payload[0].payload.channel}`
                        : ""
                    }
                  />
                  <Bar
                    dataKey="revenue"
                    name="Faturamento"
                    fill="#0ea5e9"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ticket-ideal" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Ticket Medio Real"
              value={fCurrency(ticketIdealMetrics.ticketReal)}
              icon={BarChart3}
            />
            <MetricCard
              title="Ticket Medio Ideal"
              value={fCurrency(ticketIdealMetrics.idealTicket)}
              icon={TrendingUp}
            />
            <MetricCard
              title="Spread Real x Ideal"
              value={fCurrency(ticketIdealMetrics.spread)}
              icon={CircleDollarSign}
              highlightClassName={
                ticketIdealMetrics.spread >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }
            />
            <MetricCard
              title="Quantidade Considerada"
              value={fNumber(ticketIdealMetrics.totalQty)}
              icon={ShoppingCart}
            />
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Ticket Medio x Valor Ideal</CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketIdealBar}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                  <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                  <Bar dataKey="value" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dispersao-ideal" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Produtos no Modelo"
              value={fNumber(idealScatterSeries.length)}
              icon={ShoppingCart}
            />
            <MetricCard
              title="Receita Analisada"
              value={fCurrency(ticketIdealMetrics.totalRevenue)}
              icon={CircleDollarSign}
            />
            <MetricCard
              title="Ticket Real Medio"
              value={fCurrency(ticketIdealMetrics.ticketReal)}
              icon={BarChart3}
            />
            <MetricCard
              title="Ticket Ideal Medio"
              value={fCurrency(ticketIdealMetrics.idealTicket)}
              icon={TrendingUp}
            />
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Dispersao do Valor Ideal (Quantidade x Delta)
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[420px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 20, left: 5, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="quantity"
                    name="Quantidade"
                    tickFormatter={(v) => fNumber(Number(v))}
                  />
                  <YAxis
                    type="number"
                    dataKey="delta"
                    name="Delta"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <ZAxis dataKey="revenue" range={[80, 420]} />
                  <Tooltip
                    formatter={(value, name) =>
                      name === "revenue"
                        ? [fCurrency(Number(value ?? 0)), "Receita"]
                        : name === "quantity"
                          ? [fNumber(Number(value ?? 0)), "Quantidade"]
                          : [fCurrency(Number(value ?? 0)), "Real - Ideal"]
                    }
                    labelFormatter={(_, payload) =>
                      payload && payload[0] ? payload[0].payload.product : ""
                    }
                  />
                  <Scatter data={idealScatterSeries} fill="#9333ea" name="Produto" />
                </ScatterChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="geografia" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Top Estados por Receita</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topStatesSeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="uf" />
                    <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Bar
                      dataKey="revenue"
                      name="Receita"
                      fill="#2563eb"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Distribuicao por Genero (receita)</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={genderSeries}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={75}
                      outerRadius={120}
                    >
                      {genderSeries.map((entry, index) => (
                        <Cell
                          key={`${entry.name}-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Dispersao Ticket Medio x Frete Medio (UF)
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 20, left: 10, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="avg_ticket"
                    name="Ticket"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <YAxis
                    type="number"
                    dataKey="avg_freight"
                    name="Frete"
                    tickFormatter={(v) => fCompactCurrency(Number(v))}
                  />
                  <ZAxis dataKey="orders_volume" range={[60, 380]} />
                  <Tooltip
                    formatter={(value, name) =>
                      name === "orders_volume"
                        ? [fNumber(Number(value ?? 0)), "Pedidos"]
                        : [fCurrency(Number(value ?? 0)), String(name)]
                    }
                    cursor={{ strokeDasharray: "3 3" }}
                  />
                  <Scatter
                    name="Estados"
                    data={data.buyerProfile.regional_data}
                    fill="#14b8a6"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="produto" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Top Produtos por Receita</CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topProducts}
                    layout="vertical"
                    margin={{ top: 10, right: 20, left: 40, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <YAxis
                      dataKey="product_name"
                      type="category"
                      width={150}
                      tickFormatter={(value) => String(value).slice(0, 20)}
                    />
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Bar
                      dataKey="total_revenue"
                      name="Receita"
                      fill="#0ea5e9"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Dispersao: Quantidade x Margem de Contribuicao
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[340px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 20, left: 5, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Quantidade"
                      tickFormatter={(v) => fNumber(Number(v))}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Margem"
                      tickFormatter={(v) => fCompactCurrency(Number(v))}
                    />
                    <ZAxis dataKey="z" range={[80, 400]} />
                    <Tooltip
                      formatter={(value, name) =>
                        name === "z"
                          ? [fCurrency(Number(value ?? 0)), "Receita"]
                          : name === "x"
                            ? [fNumber(Number(value ?? 0)), "Quantidade"]
                            : [fCurrency(Number(value ?? 0)), "Margem (R$)"]
                      }
                    />
                    <Scatter data={marginScatter} fill="#7c3aed" name="Produtos" />
                  </ScatterChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card className="border-slate-200 dark:border-slate-800 xl:col-span-1">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Quadrantes de Margem</CardTitle>
              </CardHeader>
              <CardContent className="h-[320px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={quadrantSeries}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={110}
                    >
                      {quadrantSeries.map((item, index) => (
                        <Cell
                          key={`${item.name}-${index}`}
                          fill={PIE_COLORS[index % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800 xl:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Produtos com Pior Margem %</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="py-2 text-left font-semibold">Produto</th>
                        <th className="py-2 text-right font-semibold">Margem %</th>
                        <th className="py-2 text-right font-semibold">Margem (R$)</th>
                        <th className="py-2 text-right font-semibold">Receita</th>
                      </tr>
                    </thead>
                    <tbody>
                      {worstMargins.map((item, index) => (
                        <tr
                          key={`${item.product_name}-${index}`}
                          className="border-b border-slate-100 dark:border-slate-900"
                        >
                          <td className="py-3 text-slate-900 dark:text-slate-100">
                            {item.product_name}
                          </td>
                          <td
                            className={`py-3 text-right font-medium ${
                              Number(item.margin_percent) < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {fPercent(Number(item.margin_percent))}
                          </td>
                          <td className="py-3 text-right text-slate-700 dark:text-slate-200">
                            {fCurrency(Number(item.margin_brl))}
                          </td>
                          <td className="py-3 text-right text-slate-700 dark:text-slate-200">
                            {fCurrency(Number(item.total_revenue))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="genero-produto" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Quantidade por Produto e Genero
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[380px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={genderByProduct}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="product_name"
                      tickFormatter={(value) => String(value).slice(0, 16)}
                    />
                    <YAxis tickFormatter={(v) => fNumber(Number(v))} />
                    <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                    <Legend />
                    <Bar
                      dataKey="male_qty"
                      stackId="g"
                      name="Masculino"
                      fill="#2563eb"
                    />
                    <Bar
                      dataKey="female_qty"
                      stackId="g"
                      name="Feminino"
                      fill="#ec4899"
                    />
                    <Bar
                      dataKey="unknown_qty"
                      stackId="g"
                      name="Nao informado"
                      fill="#9ca3af"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Participacao por Origem (Genero)</CardTitle>
              </CardHeader>
              <CardContent className="h-[380px] pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={genderByChannel} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" tickFormatter={(v) => fNumber(Number(v))} />
                    <YAxis dataKey="channel" type="category" width={140} />
                    <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                    <Legend />
                    <Bar
                      dataKey="male_qty"
                      stackId="g"
                      name="Masculino"
                      fill="#2563eb"
                    />
                    <Bar
                      dataKey="female_qty"
                      stackId="g"
                      name="Feminino"
                      fill="#ec4899"
                    />
                    <Bar
                      dataKey="unknown_qty"
                      stackId="g"
                      name="Nao informado"
                      fill="#9ca3af"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="genero-relativo" className="space-y-6">
          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Genero Relativo por Produto (Top 12)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2 text-left font-semibold">Produto</th>
                      <th className="py-2 text-right font-semibold">Qtd</th>
                      <th className="py-2 text-right font-semibold">% Masc</th>
                      <th className="py-2 text-right font-semibold">% Fem</th>
                      <th className="py-2 text-right font-semibold">% N/I</th>
                      <th className="py-2 text-right font-semibold">Receita</th>
                    </tr>
                  </thead>
                  <tbody>
                    {genderByProduct.map((item, index) => (
                      <tr
                        key={`${item.product_name}-${index}`}
                        className="border-b border-slate-100 dark:border-slate-900"
                      >
                        <td className="py-3 text-slate-900 dark:text-slate-100">
                          {item.product_name}
                        </td>
                        <td className="py-3 text-right">{fNumber(item.total_qty)}</td>
                        <td className="py-3 text-right text-blue-600 dark:text-blue-400">
                          {fPercent(item.male_share)}
                        </td>
                        <td className="py-3 text-right text-pink-600 dark:text-pink-400">
                          {fPercent(item.female_share)}
                        </td>
                        <td className="py-3 text-right text-slate-600 dark:text-slate-300">
                          {fPercent(item.unknown_share)}
                        </td>
                        <td className="py-3 text-right">{fCurrency(item.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="resultado-categoria" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Faturamento por Categoria</CardTitle>
              </CardHeader>
              <CardContent className="h-[360px] pt-2">
                {categoryRevenueSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={categoryRevenueSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="monthLabel" />
                      <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                      <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                      <Legend />
                      {activeCategoryKeys.map((category, index) => (
                        <Line
                          key={category}
                          type="monotone"
                          dataKey={category}
                          stroke={PIE_COLORS[index % PIE_COLORS.length]}
                          strokeWidth={2.5}
                          dot={{ r: 2 }}
                        />
                      ))}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
                    Sem dados suficientes de categoria para o periodo selecionado.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 dark:border-slate-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Margem de Contribuicao por Categoria (%)
                </CardTitle>
              </CardHeader>
              <CardContent className="h-[360px] pt-2">
                {categoryMarginSeries.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={categoryMarginSeries}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="monthLabel" />
                      <YAxis tickFormatter={(v) => `${Number(v).toFixed(0)}%`} />
                      <Tooltip
                        formatter={(value) => `${Number(value ?? 0).toFixed(2)}%`}
                      />
                      <Legend />
                      {activeCategoryKeys.map((category, index) => (
                        <Line
                          key={category}
                          type="monotone"
                          dataKey={category}
                          stroke={PIE_COLORS[index % PIE_COLORS.length]}
                          strokeWidth={2.5}
                          dot={{ r: 2 }}
                        />
                      ))}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
                    Sem dados suficientes de categoria para o periodo selecionado.
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Produtos Vendidos por Categoria</CardTitle>
            </CardHeader>
            <CardContent className="h-[360px] pt-2">
              {categoryQtySeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={categoryQtySeries}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="monthLabel" />
                    <YAxis tickFormatter={(v) => fNumber(Number(v))} />
                    <Tooltip formatter={(value) => fNumber(Number(value ?? 0))} />
                    <Legend />
                    {activeCategoryKeys.map((category, index) => (
                      <Line
                        key={category}
                        type="monotone"
                        dataKey={category}
                        stroke={PIE_COLORS[index % PIE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 2 }}
                      />
                    ))}
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-slate-700">
                  Sem dados suficientes de categoria para o periodo selecionado.
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="comparacao-anual" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <MetricCard
              title={`Faturamento ${selectedYear} (YTD)`}
              value={fCurrency(annualRevenueYtd.atual)}
              icon={TrendingUp}
              delta={annualRevenueYtd.delta}
            />
            <MetricCard
              title={`Faturamento ${previousYear} (YTD)`}
              value={fCurrency(annualRevenueYtd.anterior)}
              icon={BarChart3}
            />
            <MetricCard
              title="Diferenca Absoluta (YTD)"
              value={fCurrency(annualRevenueYtd.atual - annualRevenueYtd.anterior)}
              icon={CircleDollarSign}
              highlightClassName={
                annualRevenueYtd.atual >= annualRevenueYtd.anterior
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }
            />
          </div>

          <Card className="border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Comparacao Mensal: {selectedYear} x {previousYear}
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[420px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={annualRevenueComparisonSeries}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" />
                  <YAxis tickFormatter={(v) => fCompactCurrency(Number(v))} />
                  <Tooltip formatter={(value) => fCurrency(Number(value ?? 0))} />
                  <Legend />
                  <Bar
                    dataKey="atual"
                    name={`${selectedYear}`}
                    fill="#2563eb"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="anterior"
                    name={`${previousYear}`}
                    stroke="#f59e0b"
                    strokeWidth={2.8}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MetricCard({
  title,
  value,
  icon: Icon,
  delta,
  highlightClassName,
}: {
  title: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  delta?: number | null;
  highlightClassName?: string;
}) {
  const hasDelta = typeof delta === "number" && Number.isFinite(delta);
  const positive = (delta ?? 0) >= 0;

  return (
    <Card className="border-slate-200 dark:border-slate-800">
      <CardContent className="pt-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {title}
            </p>
            <p
              className={`mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 ${highlightClassName ?? ""}`}
            >
              {value}
            </p>
            {hasDelta && (
              <p
                className={`mt-1 text-xs font-medium ${
                  positive
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {positive ? "+" : "-"} {Math.abs(delta ?? 0).toFixed(1)}% vs mes anterior
              </p>
            )}
          </div>
          <div className="rounded-full border border-slate-200 p-2.5 dark:border-slate-700">
            <Icon className="h-4 w-4 text-slate-500" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
