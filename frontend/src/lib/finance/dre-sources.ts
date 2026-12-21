import type { DREYearSummaryItem } from "@/types/dre";
import { isNovoonCompany, normalizeCompanySlug } from "./company";

export type DREDataSourceMode = "hybrid" | "erp";

/**
 * "official_sheet": linha da base oficial Novoon embutida, usada apenas em
 *                    modo híbrido explicitamente escolhido.
 * "erp":             linha calculada a partir do ERP da empresa ativa.
 * "empty":           sem movimento real no período (zero é um vazio honesto).
 * "unavailable":     a consulta ao ERP falhou e não há base oficial substituta.
 */
export type DREMonthSource = "official_sheet" | "erp" | "empty" | "unavailable";

export type DREClosingDisplayStatus =
    | "draft"
    | "in_review"
    | "changes_requested"
    | "approved"
    | "presented"
    | "not_recorded"
    | "no_period"
    | "unavailable"
    | "loading";

export const DRE_MONTH_SOURCE_LABELS: Record<DREMonthSource, string> = {
    official_sheet: "Planilha oficial",
    erp: "ERP",
    empty: "Vazio real",
    unavailable: "Indisponível",
};

export function resolveDreMonthSource(params: {
    companySlug?: string | null;
    sourceMode: DREDataSourceMode;
    hasOfficialRecord: boolean;
    hasErpMovement: boolean;
    erpUnavailable?: boolean;
}): DREMonthSource {
    const {
        companySlug,
        sourceMode,
        hasOfficialRecord,
        hasErpMovement,
        erpUnavailable = false,
    } = params;

    // A base oficial só existe para a Novoon e só entra quando o usuário
    // escolhe "Híbrido". Qualquer outro caso é ERP puro.
    if (isNovoonCompany(companySlug) && sourceMode === "hybrid" && hasOfficialRecord) {
        return "official_sheet";
    }
    if (hasErpMovement) return "erp";
    return erpUnavailable ? "unavailable" : "empty";
}

/**
 * O backend devolve `/dre/periods` para os 12 meses, mas meses sem registro
 * chegam com `status: "draft"` e `closing: null`. Só `closing` prova que há
 * registro de fechamento; sem ele o rótulo honesto é "Sem registro".
 */
export function hasClosingRecord(summary?: DREYearSummaryItem | null): boolean {
    return Boolean(summary?.closing);
}

export function resolveClosingDisplayStatus(params: {
    summary?: DREYearSummaryItem | null;
    monthSelected: boolean;
    periodsUnavailable?: boolean;
    periodsLoading?: boolean;
}): DREClosingDisplayStatus {
    const {
        summary,
        monthSelected,
        periodsUnavailable = false,
        periodsLoading = false,
    } = params;

    if (!monthSelected) return "no_period";
    if (periodsLoading) return "loading";
    if (periodsUnavailable) return "unavailable";
    if (!hasClosingRecord(summary)) return "not_recorded";

    return summary?.status ?? summary?.closing?.status ?? "not_recorded";
}

/** Intervalo solicitado para abrir um lançamento na tela de Lançamentos. */
export function buildPostingDetailHref(
    postingId: number,
    startDate: string,
    endDate: string,
): string {
    const params = new URLSearchParams({
        posting_id: String(postingId),
        start_date: startDate,
        end_date: endDate,
        date_basis: "due_date",
    });
    return `/financeiro/lancamentos?${params.toString()}`;
}

export { normalizeCompanySlug, isNovoonCompany };
