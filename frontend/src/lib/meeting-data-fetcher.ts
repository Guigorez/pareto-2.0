import api from "@/services/api";
import { format, subMonths, startOfMonth, endOfMonth, subYears, startOfYear, endOfYear, startOfDay, endOfDay } from "date-fns";
import { TimePeriod } from "@/config/metric-catalog";

// Utility to convert period string to actual dates
export const getPeriodDates = (period: TimePeriod): { start_date: string; end_date: string } => {
    const today = new Date();

    switch (period) {
        case "this_month":
            return {
                start_date: format(startOfMonth(today), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
        case "last_month":
            const lastMonth = subMonths(today, 1);
            return {
                start_date: format(startOfMonth(lastMonth), "yyyy-MM-dd"),
                end_date: format(endOfMonth(lastMonth), "yyyy-MM-dd"),
            };
        case "last_3_months":
            return {
                start_date: format(startOfMonth(subMonths(today, 2)), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
        case "last_6_months":
            return {
                start_date: format(startOfMonth(subMonths(today, 5)), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
        case "this_year":
            return {
                start_date: format(startOfYear(today), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
        case "last_12_months":
            return {
                start_date: format(startOfMonth(subMonths(today, 11)), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
        default:
            return {
                start_date: format(startOfMonth(today), "yyyy-MM-dd"),
                end_date: format(endOfMonth(today), "yyyy-MM-dd"),
            };
    }
};

// Main dispatcher function
export async function fetchMetricData(metricKey: string, period: TimePeriod) {
    const { start_date, end_date } = getPeriodDates(period);
    const params = { start_date, end_date };

    switch (metricKey) {
        // --- 📦 SALES ---
        case "faturamento_evolucao":
        case "pedidos_evolucao":
        case "ticket_medio_evolucao":
            return fetchSalesTimeSeries(metricKey, params);

        case "faturamento_por_canal":
            return fetchSalesByChannel(params);

        case "margem_por_produto":
            return fetchMarginByProduct(params);

        case "top_produtos_receita":
            return fetchTopProducts(params);

        case "frete_medio":
            return fetchFreightAverage(params);

        // --- 💰 FINANCE ---
        case "receitas_vs_despesas":
            return fetchRevenueVsExpense(params);

        case "despesas_por_categoria":
            return fetchExpensesByCategory(params);

        case "dre_lucro_liquido":
        case "dre_ebitda":
        case "dre_margem_bruta":
            return fetchDREMetric(metricKey, params);

        // --- 🏪 INVENTORY ---
        case "investimento_estoque":
        case "aging_estoque":
        case "sell_through":
        case "gmroi":
            return fetchInventoryAnalytics(metricKey); // Inventory analytics doesn't use dates in the same way

        default:
            throw new Error(`Metric ${metricKey} not implemented`);
    }
}

// ---------------------------------------------------------------------------
// SPECIFIC FETCHERS & FORMATTERS
// ---------------------------------------------------------------------------

async function fetchSalesTimeSeries(metricKey: string, params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/sales/dashboard", { params });
    const series = data.kpi_series;

    let chartData = [];
    let seriesKey = "";
    let valueFormatter = "currency";

    if (metricKey === "faturamento_evolucao") {
        seriesKey = "Faturamento";
        valueFormatter = "currency";
        chartData = series.total_revenue.map((p: any) => ({
            name: format(new Date(p.date), "dd/MM"),
            [seriesKey]: p.value,
        }));
    } else if (metricKey === "pedidos_evolucao") {
        seriesKey = "Pedidos";
        valueFormatter = "number";
        chartData = series.total_orders.map((p: any) => ({
            name: format(new Date(p.date), "dd/MM"),
            [seriesKey]: p.value,
        }));
    } else if (metricKey === "ticket_medio_evolucao") {
        seriesKey = "Ticket Médio";
        valueFormatter = "currency";
        chartData = series.average_ticket.map((p: any) => ({
            name: format(new Date(p.date), "dd/MM"),
            [seriesKey]: p.value,
        }));
    }

    return {
        type: "chart",
        data: chartData,
        seriesKeys: [seriesKey],
        valueFormatter,
    };
}

async function fetchSalesByChannel(params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/sales/dashboard", { params });
    const channels = data.channel_performance || [];

    const chartData = channels.map((c: any) => ({
        name: c.channel_name,
        "Faturamento": c.revenue,
    })).sort((a: any, b: any) => b["Faturamento"] - a["Faturamento"]);

    return {
        type: "chart",
        data: chartData,
        seriesKeys: ["Faturamento"],
        valueFormatter: "currency",
    };
}

async function fetchMarginByProduct(params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/sales/margin-analysis", { params });

    // Sort by total revenue or volume, depending on preference. Let's do revenue here.
    const top20 = data.sort((a: any, b: any) => b.total_revenue - a.total_revenue).slice(0, 20);

    const chartData = top20.map((p: any) => ({
        name: p.product_name.substring(0, 30) + "...", // Truncate long names
        "Margem (%)": p.margin_percent,
        "Receita": p.total_revenue,
        "Quadrante": p.category_quadrant
    }));

    return {
        type: "table", // Default to table for rich data, but can be rendered as bar
        data: chartData,
        seriesKeys: ["Margem (%)", "Receita"],
        valueFormatter: "percent",
    };
}

async function fetchTopProducts(params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/sales/analytics/top-products", { params: { ...params, top_n: 10 } });

    const chartData = data.map((p: any) => ({
        name: p.product_name.substring(0, 25) + "...",
        "Receita": p.total_revenue,
        "Vendidos": p.items_sold,
    }));

    return {
        type: "chart",
        data: chartData,
        seriesKeys: ["Receita"],
        valueFormatter: "currency",
    };
}

async function fetchFreightAverage(params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/sales/analytics/buyer-profile", { params });

    return {
        type: "kpi",
        data: {
            label: "Frete Médio Nacional",
            value: data.avg_freight_national,
            prefix: "R$ ",
        }
    };
}

// ---------------------------------------------------------------------------
// FINANCE
// ---------------------------------------------------------------------------

async function fetchRevenueVsExpense(params: { start_date: string; end_date: string }) {
    // Note: The finance dashboard uses posting lists. To get aggregated by month, we fetch all for the period
    const { data } = await api.get("/finance/postings", {
        params: { start_date: params.start_date, end_date: params.end_date, limit: 5000 }
    });

    const monthlyMap: Record<string, { Receitas: number; Despesas: number }> = {};

    data.forEach((p: any) => {
        // Group by month
        const month = p.due_date.substring(0, 7); // YYYY-MM
        if (!monthlyMap[month]) monthlyMap[month] = { Receitas: 0, Despesas: 0 };

        if (p.type === "receivable") {
            monthlyMap[month].Receitas += parseFloat(p.amount);
        } else if (p.type === "payable") {
            monthlyMap[month].Despesas += parseFloat(p.amount);
        }
    });

    // Convert map to array sorted by date
    const chartData = Object.keys(monthlyMap).sort().map(month => ({
        name: month,
        Receitas: monthlyMap[month].Receitas,
        Despesas: monthlyMap[month].Despesas
    }));

    return {
        type: "chart",
        data: chartData,
        seriesKeys: ["Receitas", "Despesas"],
        colors: ["#10b981", "#f43f5e"], // Green and Red
        valueFormatter: "currency",
    };
}

async function fetchExpensesByCategory(params: { start_date: string; end_date: string }) {
    const { data } = await api.get("/finance/postings", {
        params: { start_date: params.start_date, end_date: params.end_date, type: "payable", limit: 5000 }
    });

    const categoryMap: Record<string, number> = {};

    data.forEach((p: any) => {
        const catName = p.category_name || "Sem Categoria";
        categoryMap[catName] = (categoryMap[catName] || 0) + parseFloat(p.amount);
    });

    const chartData = Object.keys(categoryMap)
        .map(name => ({
            name,
            "Valor": categoryMap[name]
        }))
        .sort((a, b) => b["Valor"] - a["Valor"])
        .slice(0, 10); // Top 10

    return {
        type: "chart",
        data: chartData,
        seriesKeys: ["Valor"],
        valueFormatter: "currency",
    };
}

export interface KPIData {
    value: number | string;
    label: string;
    prefix?: string;
    suffix?: string;
    status?: 'success' | 'warning' | 'danger';
}

async function fetchDREMetric(metricKey: string, params: { start_date: string; end_date: string }) {
    // DRE is fetched by year/month. We need to extract the target month from the end_date
    const endDateObj = new Date(params.end_date);
    const year = endDateObj.getFullYear();
    const month = endDateObj.getMonth() + 1;

    const { data } = await api.get("/finance/dre", {
        params: { year, month, taxes_mode: "auto" }
    });

    let kpiData: KPIData = { value: 0, label: "", prefix: "R$ " };

    if (metricKey === "dre_lucro_liquido") {
        kpiData = { value: data.net_income, label: `Lucro Líquido (${data.period_label})`, prefix: "R$ " };
    } else if (metricKey === "dre_ebitda") {
        kpiData = { value: data.ebitda, label: `EBITDA (${data.period_label})`, prefix: "R$ " };
    } else if (metricKey === "dre_margem_bruta") {
        const marginPct = (data.gross_profit / data.gross_revenue) * 100 || 0;
        kpiData = { value: marginPct.toFixed(1), label: `Margem Bruta (${data.period_label})`, prefix: "", suffix: "%" };
    }

    return {
        type: "kpi",
        data: kpiData
    };
}

// ---------------------------------------------------------------------------
// INVENTORY
// ---------------------------------------------------------------------------

async function fetchInventoryAnalytics(metricKey: string) {
    const { data } = await api.get("/inventory/analytics");

    if (metricKey === "investimento_estoque") {
        // We need to fetch the stock list to sum it up since analytics doesn't return absolute total value
        const { data: stockData } = await api.get("/inventory/", { params: { limit: 1000 } });
        const totalInvestment = stockData.reduce((acc: number, item: any) => acc + (item.quantity * item.cost_price), 0);

        return {
            type: "kpi",
            data: { label: "Valor em Estoque", value: totalInvestment, prefix: "R$ " }
        };
    }

    if (metricKey === "aging_estoque") {
        const chartData = [
            { name: "0-30 dias", Valor: data.aging_breakdown["0-30d"] },
            { name: "31-90 dias", Valor: data.aging_breakdown["31-90d"] },
            { name: "91-180 dias", Valor: data.aging_breakdown["91-180d"] },
            { name: "180+ dias", Valor: data.aging_breakdown["180d+"] },
        ];
        return {
            type: "chart",
            data: chartData,
            seriesKeys: ["Valor"],
            valueFormatter: "currency"
        };
    }

    if (metricKey === "sell_through") {
        return {
            type: "kpi",
            data: { label: "Sell-Through Rate", value: data.sell_through_rate.value, suffix: "%", status: data.sell_through_rate.status }
        };
    }

    if (metricKey === "gmroi") {
        return {
            type: "kpi",
            data: { label: "GMROI", value: data.gmroi.value, suffix: "x", status: data.gmroi.status }
        };
    }

    throw new Error(`Inventory metric ${metricKey} mapping failed`);
}
