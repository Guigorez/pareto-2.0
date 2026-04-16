import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import Cookies from "js-cookie";
import api from "@/services/api";

import {
  MonthlyMeetingData,
  DreResponse,
  DreEvolutionItem,
  MonthSeriesItem,
  DREComparativeResponse,
  DREMonthColumn,
} from "@/types/meeting";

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

export function useMeetingBI(
  selectedPeriod: string,
  genderChannelFilter: string,
  genderProductFilter: string
) {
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
        api.get("/finance/dre", {
          params: {
            year: selectedDate.getFullYear(),
            month: selectedMonthNumber,
            taxes_mode: "actual",
            exclude_air_fryer: excludeAirFryer,
          },
        }),
        api.get("/finance/dre/comparative", {
          params: {
            year: selectedDate.getFullYear(),
            month_start: dreMonthStart,
            month_end: selectedMonthNumber,
            taxes_mode: "actual",
            exclude_air_fryer: excludeAirFryer,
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

  const topProducts = useMemo(() => filteredTopProducts.slice(0, 50), [filteredTopProducts]);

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
      { name: "Não informado", value: Number(buyer?.total_sales_gender_u ?? 0) },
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
        : Number(data?.dre?.gross_revenue ?? 0) > 0
          ? Number(data?.dre?.gross_revenue ?? 0)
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
    !data?.dreUnavailable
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

  return {
    // Status
    data,
    isLoading,
    isError,
    
    // Core Dimensions
    selectedYear,
    previousYear,
    
    // Filters Opts
    genderChannelOptions,
    genderProductOptions,
    
    // KPIs
    kpiRevenue,
    kpiOrders,
    kpiTicket,
    displayedContributionMargin,
    revenueDelta,
    ordersDelta,
    ticketDelta,

    // Series
    dailySeries,
    channelSeries,
    monthSeries,
    dreEvolution,
    cmvInvestmentSeries,
    dailyVolumeValueSeries,
    ufVolumeValueSeries,
    topProductsVolumeSeries,
    channelVolumeSeries,
    dailyVolumeSeries,
    monthlyChannelSeries,
    freightTicketMonthlySeries,
    storeShareSeries,
    topStatesSeries,
    genderSeries,
    genderByProduct,
    genderByChannel,
    
    // Margins and Products
    topProducts,
    worstMargins,
    quadrantSeries,
    marginScatter,
    productMarketplaceRevenueSeries,
    
    // Ideal Ticket
    ticketIdealMetrics,
    ticketIdealBar,
    idealScatterSeries,

    // Categories Breakdown
    categoryRevenueSeries,
    categoryMarginSeries,
    categoryQtySeries,
    activeCategoryKeys,

    // Annual YoY
    annualRevenueComparisonSeries,
    annualRevenueYtd,
  };
}
