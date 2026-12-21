/**
 * Company switch signal shared by the workspace shell, the sidebar switcher and
 * anything that keeps company-scoped UI state. Listeners reset their own state
 * so data from the previous company never bleeds into the new one.
 */
export const COMPANY_CHANGED_EVENT = "pareto:company-changed";

/** Sonner toast id reused so the switch and the workspace reset share one notice. */
export const COMPANY_SWITCH_TOAST_ID = "pareto-company-switch";

export type CompanyChangedDetail = {
  /** Slug/id of the company the user is moving to. */
  companyId: string;
  /** Human readable company name, when available. */
  companyName?: string;
  /** Slug of the company that was active before the switch. */
  previousCompanyId?: string | null;
};

export function announceCompanyChanged(detail: CompanyChangedDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<CompanyChangedDetail>(COMPANY_CHANGED_EVENT, { detail }),
  );
}
