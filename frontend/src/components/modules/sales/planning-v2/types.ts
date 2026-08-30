import type { ImportOperation } from "@/api/purchase";
import type {
  SOPFinancialsResponse,
  SOPMatrixResponse,
  SOPSheet,
} from "@/components/modules/sales/sop/types";

export type PlanningSection = "cash" | "operation" | "costs" | "results";

export interface CashMovement {
  id: string;
  type: "contribution" | "loan";
  description: string;
  date: string;
  amount: number;
}

export interface PaymentDateSet {
  first_payment: string;
  mold: string;
  nationalization: string;
}

export interface PlanningCashSettings {
  opening_balance: number;
  movements: CashMovement[];
  first_payment_lead_days: number;
  mold_lead_days: number;
  nationalization_lead_days: number;
  excluded_schedule_ids: string[];
  plan_date_overrides: Record<string, PaymentDateSet>;
}

export interface ContainerPaymentSchedule {
  id: string;
  source: "sop" | "operation";
  operation_id?: number;
  operation_name: string;
  container_name: string;
  status: string;
  units: number;
  first_payment: number;
  mold: number;
  nationalization: number;
  total: number;
  dates: PaymentDateSet;
  included: boolean;
  estimated_dates: boolean;
  has_costs: boolean;
}

export interface WeeklyCashProjection {
  week_start: string;
  label: string;
  operating_inflow: number;
  operating_outflow: number;
  contributions: number;
  loans: number;
  first_payment: number;
  mold: number;
  nationalization: number;
  import_payments: number;
  net_movement: number;
  ending_balance: number;
  events: string[];
}

export interface CashProjectionSummary {
  opening_balance: number;
  ending_balance: number;
  minimum_balance: number;
  minimum_week: string;
  required_capital: number;
  total_import_payments: number;
  unscheduled_amount: number;
  unscheduled_count: number;
}

export interface PlanningWorkspaceData {
  sheets: SOPSheet[];
  activeSheet: SOPSheet | null;
  matrix: SOPMatrixResponse | null;
  financials: SOPFinancialsResponse | null;
  operations: ImportOperation[];
  cashSettings: PlanningCashSettings;
}

export interface PlanningTargetUpdate {
  material_id: number;
  year: number;
  month: number;
  target_qty?: number;
  target_price?: number;
  planned_purchase_qty?: number;
}

