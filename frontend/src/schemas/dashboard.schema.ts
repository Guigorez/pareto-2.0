import { z } from "zod";

/**
 * Zod Schemas for Sales Dashboard
 * -------------------------------
 * These schemas provide runtime validation for API responses,
 * complementing the existing TypeScript interfaces.
 */

export const DashboardKPIsSchema = z.object({
    total_revenue: z.number().default(0),
    total_orders: z.number().int().default(0),
    average_ticket: z.number().default(0),
    average_cost: z.number().default(0),
    gross_margin_percent: z.number().default(0),
    consolidated_revenue: z.number().default(0),
    coverage_pct: z.number().default(0),
});

export const DailyMetricPointSchema = z.object({
    date: z.string(),
    value: z.number(),
});

export const KPISeriesSchema = z.object({
    total_revenue: z.array(DailyMetricPointSchema),
    total_orders: z.array(DailyMetricPointSchema),
    average_ticket: z.array(DailyMetricPointSchema),
    average_cost: z.array(DailyMetricPointSchema),
});

export const ProductPerformanceSchema = z.object({
    product_name: z.string(),
    orders_count: z.number().int(),
    items_sold: z.number().int(),
    total_revenue: z.number(),
    margin_percent: z.number(),
});

export const ChannelPerformanceSchema = z.object({
    channel_name: z.string(),
    revenue: z.number(),
    share_percent: z.number(),
});

export const DashboardResponseSchema = z.object({
    kpis: DashboardKPIsSchema,
    top_products: z.array(ProductPerformanceSchema),
    channel_performance: z.array(ChannelPerformanceSchema),
    kpi_series: KPISeriesSchema,
});

// Infer types from schemas (automatically synced with validation)
export type DashboardKPIs = z.infer<typeof DashboardKPIsSchema>;
export type DailyMetricPoint = z.infer<typeof DailyMetricPointSchema>;
export type KPISeries = z.infer<typeof KPISeriesSchema>;
export type ProductPerformance = z.infer<typeof ProductPerformanceSchema>;
export type ChannelPerformance = z.infer<typeof ChannelPerformanceSchema>;
export type DashboardResponse = z.infer<typeof DashboardResponseSchema>;
