import { useQuery } from "@tanstack/react-query";
import api from "@/services/api";

export type AdsGuidanceState = "INVESTIGATE" | "DECIDE" | "MONITOR";
export type ActionType = "MODERATE_BUDGET" | "MAINTAIN" | "REQUEST_REVIEW" | "MONITOR_CASE";
export type GapSeverity = "NONE" | "LOW" | "MEDIUM" | "CRITICAL";

export interface SupplyGapDetail {
  current_stock: number;
  daily_sales_rate: number;
  days_until_stockout: number | null;
  stockout_date: string | null;
  next_inbound_arrival_date: string | null;
  days_until_inbound: number | null;
  supply_gap_days: number;
  has_supply_gap: boolean;
  gap_severity: GapSeverity;
}

export interface GateInfo {
  gate: string;
  status: string;
  details: string;
}

export interface AdsGuidanceSignal {
  signal_id: string;
  company_id: number;
  sku: string;
  product_name: string;
  channel: string;
  period: string;
  state: AdsGuidanceState;
  title: string;
  summary: string;
  recommended_action: string;
  action_type: ActionType;
  supply_gap: SupplyGapDetail | null;
  gate_gf: GateInfo;
  gate_gr: GateInfo;
  linked_case_id: string | null;
  linked_task_id: number | null;
  is_invalidated: boolean;
  invalidation_reason: string | null;
  evidence: string[];
  generated_at: string | null;
}

export function useAdsGuidance(sku?: string, channel = "geral", period = "2026-09") {
  return useQuery<AdsGuidanceSignal[]>({
    queryKey: ["ads-guidance", sku, channel, period],
    queryFn: async () => {
      const params: Record<string, string> = { channel, period };
      if (sku) {
        params.product_sku = sku;
      }
      const response = await api.get<AdsGuidanceSignal[]>("/sales/ads/guidance", { params });
      return response.data || [];
    },
    staleTime: 60_000,
  });
}