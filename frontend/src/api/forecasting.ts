import api from '@/services/api';

export interface ForecastAlert {
  id: number;
  company_id: number;
  sku: string;
  product_name: string;
  alert_type: 'stockout_risk' | 'overstock' | 'dead_stock' | 'reorder_point' | string;
  severity: 'critical' | 'warning' | 'info' | string;
  current_stock: number;
  inbound_stock: number;
  projected_weekly_demand: number;
  coverage_days: number;
  lead_time_days: number;
  stockout_date?: string | null;
  financial_impact: number;
  revenue_at_risk: number;
  margin_at_risk?: number | null;
  capital_at_risk: number;
  price_source?: string | null;
  data_confidence?: 'high' | 'medium' | 'low' | string | null;
  suggested_action: string;
  status: 'active' | 'acknowledged' | 'resolved' | string;
  acknowledged_by?: string | null;
  created_at: string;
}

export interface InventoryScanResponse {
  company_id: number;
  scanned_at: string;
  total_skus_scanned: number;
  critical_alerts: number;
  warning_alerts: number;
  info_alerts: number;
  total_revenue_at_risk: number;
  total_idle_capital_at_risk: number;
  alerts_count: number;
  stale_skus_count: number;
}

export interface RecommendationRequestItem {
  sku: string;
  current_stock: number;
  lead_time_periods: number;
  review_period: number;
  target_service_level?: number;
  holding_cost_rate?: number;
  stockout_cost_rate?: number;
  min_order_quantity?: number;
  order_multiple?: number;
  unit_cost?: number;
  selling_price?: number;
  min_supplier_order_value?: number;
  cbm_per_unit?: number;
  weight_kg_per_unit?: number;
  master_box_qty?: number;
  max_coverage_periods?: number;
}

export interface TopUpSuggestion {
  sku: string;
  units_added: number;
  additional_value: number;
  additional_cbm: number;
  additional_weight_kg: number;
  reason: string;
}

export interface SupplierOrderConsolidationRequest {
  supplier_id: string;
  supplier_name: string;
  items: RecommendationRequestItem[];
  container_type?: '40HC' | '20DRY' | string;
  container_cbm_capacity?: number;
  container_weight_capacity_kg?: number;
  budget_ceiling?: number | null;
  max_coverage_periods?: number | null;
}

export interface SupplierOrderConsolidationResponse {
  supplier_id: string;
  supplier_name: string;
  items: RecommendationRequestItem[];
  total_quantity: number;
  total_value: number;
  min_order_value: number;
  meets_minimum_value: boolean;
  value_deficit: number;
  total_cbm: number;
  total_weight_kg: number;
  containers_required: number;
  budget_ceiling?: number | null;
  budget_exceeded: boolean;
  top_up_suggestions: TopUpSuggestion[];
  metadata: Record<string, unknown>;
}

export interface ForecastRunRequest {
  sku: string;
  start_date: string;
  end_date: string;
  horizon: number;
  provider?: string;
  frequency?: string;
  channel?: string | null;
  quantiles?: number[];
  seasonal_period?: number | null;
  run_backtest?: boolean;
}

export interface ForecastRunResponse {
  sku: string;
  provider: string;
  frequency: string;
  periods: string[];
  point_forecast: number[];
  quantiles: Record<string, number[]>;
  wape?: number | null;
  mase?: number | null;
  pinball_losses?: Record<string, number>;
  backtest_samples?: number;
  history_samples?: number;
}

export interface ForecastProviderInfo {
  name: string;
  status: 'ready' | 'experimental' | 'unavailable';
  description?: string;
}

export async function getForecastAlerts(params?: {
  severity?: string;
  sku?: string;
  limit?: number;
}): Promise<ForecastAlert[]> {
  const { data } = await api.get<ForecastAlert[]>('/forecasting/alerts', { params });
  return data;
}

export async function scanInventoryHealth(params?: {
  lead_time_days?: number;
  target_service_level?: number;
}): Promise<InventoryScanResponse> {
  const { data } = await api.post<InventoryScanResponse>('/forecasting/alerts/scan', null, { params });
  return data;
}

export async function acknowledgeForecastAlert(
  alertId: number,
  notes?: string
): Promise<ForecastAlert> {
  const { data } = await api.post<ForecastAlert>(
    `/forecasting/alerts/${alertId}/acknowledge`,
    notes ? { notes } : {}
  );
  return data;
}

export async function consolidateSupplierOrders(
  payload: SupplierOrderConsolidationRequest
): Promise<SupplierOrderConsolidationResponse> {
  const { data } = await api.post<SupplierOrderConsolidationResponse>(
    '/forecasting/supplier-orders/consolidate',
    payload
  );
  return data;
}

export async function runForecast(payload: ForecastRunRequest): Promise<ForecastRunResponse> {
  const { data } = await api.post<ForecastRunResponse>('/forecasting/forecast', payload);
  return data;
}

export interface PlannedPromotionPayload {
  name: string;
  period_start: number;
  duration_periods: number;
  expected_lift: number;
  discount_percentage: number;
}

export interface PromotionalScenarioPeriodDetail {
  period_index: number;
  date: string;
  base_demand: number;
  promo_demand: number;
  lift_factor: number;
  has_active_promotion: boolean;
  projected_ending_stock: number;
  is_stockout: boolean;
}

export interface PromotionalScenarioRequest {
  sku: string;
  company_id: number;
  start_date: string;
  end_date: string;
  horizon?: number;
  channel?: string | null;
  promotions: PlannedPromotionPayload[];
  current_stock: number;
  inbound_by_period?: number[];
  lead_time_weeks?: number;
  service_level?: number;
  cost_price?: number;
  selling_price?: number;
  cbm_per_unit?: number;
  weight_kg_per_unit?: number;
}

export interface PromotionalScenarioResponse {
  sku: string;
  horizon: number;
  base_total_demand: number;
  promo_total_demand: number;
  incremental_demand_units: number;
  demand_increase_pct: number;
  base_suggested_order: number;
  promo_suggested_order: number;
  incremental_order_units: number;
  incremental_order_value: number;
  base_cbm: number;
  promo_cbm: number;
  incremental_cbm: number;
  estimated_revenue_base: number;
  estimated_revenue_promo: number;
  estimated_margin_base: number;
  estimated_margin_promo: number;
  margin_impact: number;
  stockout_risk_flag: boolean;
  stockout_week_index?: number | null;
  promotions_applied: string[];
  timeline: PromotionalScenarioPeriodDetail[];
}

export async function simulatePromoScenario(
  payload: PromotionalScenarioRequest
): Promise<PromotionalScenarioResponse> {
  const { data } = await api.post<PromotionalScenarioResponse>(
    '/forecasting/scenarios/simulate-promo',
    payload
  );
  return data;
}

export async function getForecastProviders(): Promise<ForecastProviderInfo[]> {
  const { data } = await api.get<ForecastProviderInfo[]>('/forecasting/providers');
  return data;
}

export interface SkuAccuracyMetric {
  sku: string;
  points_count: number;
  actual_units: number;
  forecast_units: number;
  wape: number;
  bias: number;
  mae: number;
  drift_status: 'stable' | 'overforecasting' | 'underforecasting' | string;
}

export interface ShadowAccuracyAuditResponse {
  company_id: number;
  evaluated_at: string;
  total_points_evaluated: number;
  total_forecast_units: number;
  total_actual_units: number;
  realized_wape: number;
  realized_bias: number;
  realized_mae: number;
  quantile_coverage_80?: number | null;
  drift_detected: boolean;
  drift_severity: 'none' | 'warning' | 'critical' | string;
  drift_summary: string;
  sku_metrics: SkuAccuracyMetric[];
  active_drift_alerts_created: number;
}

export async function getShadowAccuracyAudit(lookbackDays?: number): Promise<ShadowAccuracyAuditResponse> {
  const { data } = await api.get<ShadowAccuracyAuditResponse>('/forecasting/analytics/shadow-accuracy', {
    params: lookbackDays ? { lookback_days: lookbackDays } : undefined,
  });
  return data;
}

export async function runShadowAccuracyAudit(lookbackDays?: number): Promise<ShadowAccuracyAuditResponse> {
  const { data } = await api.post<ShadowAccuracyAuditResponse>('/forecasting/analytics/shadow-accuracy/audit', null, {
    params: lookbackDays ? { lookback_days: lookbackDays } : undefined,
  });
  return data;
}

