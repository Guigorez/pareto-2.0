import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import {
  DREResponse,
  DREComparativeResponse,
  DREYearSummaryItem,
  DREPeriodClosingResponse,
  DRESubmitReviewRequest,
  DREReviewDecisionRequest,
  DREPresentRequest,
  DRESubcategoryDefinition,
  DRESubcategoryCreate,
  DRESubcategoryUpdate,
  DRETaxesMode,
} from "@/types/dre";

// --- Query Keys ---
export const dreKeys = {
  all: ["dre"] as const,
  monthly: (params: Record<string, any>) => [...dreKeys.all, "monthly", params] as const,
  comparative: (params: Record<string, any>) => [...dreKeys.all, "comparative", params] as const,
  periods: (year: number) => [...dreKeys.all, "periods", year] as const,
  periodClosing: (year: number, month: number) => [...dreKeys.all, "period", year, month] as const,
  subcategories: () => [...dreKeys.all, "subcategories"] as const,
};

// --- API Functions ---

export interface FetchDREParams {
  year?: number;
  month?: number;
  startDate?: string;
  endDate?: string;
  taxesMode?: DRETaxesMode;
  excludeAirFryer?: boolean;
}

export const fetchDRE = async (params: FetchDREParams): Promise<DREResponse> => {
  const queryParams = new URLSearchParams();
  if (params.year != null) queryParams.set("year", String(params.year));
  if (params.month != null) queryParams.set("month", String(params.month));
  if (params.startDate) queryParams.set("start_date", params.startDate);
  if (params.endDate) queryParams.set("end_date", params.endDate);
  if (params.taxesMode) queryParams.set("taxes_mode", params.taxesMode);
  if (params.excludeAirFryer) queryParams.set("exclude_air_fryer", "true");

  const { data } = await api.get<DREResponse>("/finance/dre", { params: queryParams });
  return data;
};

export interface FetchDREComparativeParams {
  year: number;
  monthStart?: number;
  monthEnd?: number;
  taxesMode?: DRETaxesMode;
  excludeAirFryer?: boolean;
}

export const fetchDREComparative = async (
  params: FetchDREComparativeParams
): Promise<DREComparativeResponse> => {
  const queryParams = new URLSearchParams();
  queryParams.set("year", String(params.year));
  queryParams.set("month_start", String(params.monthStart ?? 1));
  queryParams.set("month_end", String(params.monthEnd ?? 12));
  if (params.taxesMode) queryParams.set("taxes_mode", params.taxesMode);
  if (params.excludeAirFryer) queryParams.set("exclude_air_fryer", "true");

  const { data } = await api.get<DREComparativeResponse>("/finance/dre/comparative", {
    params: queryParams,
  });
  return data;
};

export const fetchDREPeriods = async (year: number): Promise<DREYearSummaryItem[]> => {
  const { data } = await api.get<DREYearSummaryItem[]>("/finance/dre/periods", {
    params: { year },
  });
  return data;
};

export const fetchDREPeriodClosing = async (
  year: number,
  month: number
): Promise<DREPeriodClosingResponse> => {
  const { data } = await api.get<DREPeriodClosingResponse>(
    `/finance/dre/periods/${year}/${month}`
  );
  return data;
};

export const submitDREReview = async ({
  year,
  month,
  payload,
  excludeAirFryer,
}: {
  year: number;
  month: number;
  payload?: DRESubmitReviewRequest;
  excludeAirFryer?: boolean;
}): Promise<DREPeriodClosingResponse> => {
  const params = excludeAirFryer ? { exclude_air_fryer: true } : undefined;
  const { data } = await api.post<DREPeriodClosingResponse>(
    `/finance/dre/periods/${year}/${month}/submit-review`,
    payload || {},
    { params }
  );
  return data;
};

export const decideDREReview = async ({
  year,
  month,
  payload,
}: {
  year: number;
  month: number;
  payload: DREReviewDecisionRequest;
}): Promise<DREPeriodClosingResponse> => {
  const { data } = await api.post<DREPeriodClosingResponse>(
    `/finance/dre/periods/${year}/${month}/decide`,
    payload
  );
  return data;
};

export const presentDRE = async ({
  year,
  month,
  payload,
}: {
  year: number;
  month: number;
  payload?: DREPresentRequest;
}): Promise<DREPeriodClosingResponse> => {
  const { data } = await api.post<DREPeriodClosingResponse>(
    `/finance/dre/periods/${year}/${month}/present`,
    payload || {}
  );
  return data;
};

export const fetchDRESubcategories = async (): Promise<DRESubcategoryDefinition[]> => {
  const { data } = await api.get<DRESubcategoryDefinition[]>("/finance/dre/subcategories");
  return data;
};

export const createDRESubcategory = async (
  payload: DRESubcategoryCreate
): Promise<DRESubcategoryDefinition> => {
  const { data } = await api.post<DRESubcategoryDefinition>("/finance/dre/subcategories", payload);
  return data;
};

export const updateDRESubcategory = async ({
  id,
  payload,
}: {
  id: number;
  payload: DRESubcategoryUpdate;
}): Promise<DRESubcategoryDefinition> => {
  const { data } = await api.put<DRESubcategoryDefinition>(
    `/finance/dre/subcategories/${id}`,
    payload
  );
  return data;
};

export const deleteDRESubcategory = async (id: number): Promise<{ message: string }> => {
  const { data } = await api.delete<{ message: string }>(`/finance/dre/subcategories/${id}`);
  return data;
};

// --- Custom Hooks ---

export function useDRE(params: FetchDREParams, enabled = true) {
  return useQuery({
    queryKey: dreKeys.monthly(params),
    queryFn: () => fetchDRE(params),
    enabled,
    staleTime: 60_000,
  });
}

export function useDREComparative(params: FetchDREComparativeParams, enabled = true) {
  return useQuery({
    queryKey: dreKeys.comparative(params),
    queryFn: () => fetchDREComparative(params),
    enabled,
    staleTime: 60_000,
  });
}

export function useDREPeriods(year: number, enabled = true) {
  return useQuery({
    queryKey: dreKeys.periods(year),
    queryFn: () => fetchDREPeriods(year),
    enabled,
    staleTime: 30_000,
  });
}

export function useDREPeriodClosing(year: number, month: number, enabled = true) {
  return useQuery({
    queryKey: dreKeys.periodClosing(year, month),
    queryFn: () => fetchDREPeriodClosing(year, month),
    enabled: enabled && month >= 1 && month <= 12,
    staleTime: 30_000,
  });
}

export function useSubmitDREReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitDREReview,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: dreKeys.periods(variables.year) });
      queryClient.invalidateQueries({
        queryKey: dreKeys.periodClosing(variables.year, variables.month),
      });
    },
  });
}

export function useDecideDREReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: decideDREReview,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: dreKeys.periods(variables.year) });
      queryClient.invalidateQueries({
        queryKey: dreKeys.periodClosing(variables.year, variables.month),
      });
    },
  });
}

export function usePresentDRE() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: presentDRE,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: dreKeys.periods(variables.year) });
      queryClient.invalidateQueries({
        queryKey: dreKeys.periodClosing(variables.year, variables.month),
      });
    },
  });
}

export function useDRESubcategories() {
  return useQuery({
    queryKey: dreKeys.subcategories(),
    queryFn: fetchDRESubcategories,
    staleTime: 5 * 60_000,
  });
}

export function useCreateDRESubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createDRESubcategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: dreKeys.subcategories() });
      queryClient.invalidateQueries({ queryKey: dreKeys.all });
    },
  });
}

export function useUpdateDRESubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateDRESubcategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: dreKeys.subcategories() });
      queryClient.invalidateQueries({ queryKey: dreKeys.all });
    },
  });
}

export function useDeleteDRESubcategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDRESubcategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: dreKeys.subcategories() });
      queryClient.invalidateQueries({ queryKey: dreKeys.all });
    },
  });
}
