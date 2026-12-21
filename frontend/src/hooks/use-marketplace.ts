import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import {
  ConsolidationConfirmRequest,
  ConsolidationConfirmResponse,
  ConsolidationPreviewResponse,
  GapReportResponse,
  MarketplaceKey,
  MarketplaceSummaryItem,
  MarketplaceUploadResponse,
} from "@/types/marketplace";

// ---------------------------------------------------------------------------
// Helpers — Pydantic v2 serializa Decimal como string; normalizar para number
// ---------------------------------------------------------------------------
const toNum = (v: unknown): number => {
  const n = Number(v);
  return isNaN(n) ? 0 : n;
};

function normalizeUploadResponse(raw: MarketplaceUploadResponse): MarketplaceUploadResponse {
  return {
    ...raw,
    total_faturamento: toNum(raw.total_faturamento),
    total_frete: toNum(raw.total_frete),
    total_comissoes: toNum(raw.total_comissoes),
    total_lucro_liquido: toNum(raw.total_lucro_liquido),
    segregation: raw.segregation.map((s) => ({
      ...s,
      total_faturamento: toNum(s.total_faturamento),
      total_frete: toNum(s.total_frete),
      total_comissoes: toNum(s.total_comissoes),
      total_lucro_liquido: toNum(s.total_lucro_liquido),
    })),
    records: raw.records.map((r) => ({
      ...r,
      faturamento: toNum(r.faturamento),
      frete: toNum(r.frete),
      comissoes: toNum(r.comissoes),
      lucro_liquido: toNum(r.lucro_liquido),
    })),
  };
}

function normalizeSummaryItem(raw: MarketplaceSummaryItem): MarketplaceSummaryItem {
  return {
    ...raw,
    total_faturamento: toNum(raw.total_faturamento),
    total_frete: toNum(raw.total_frete),
    total_comissoes: toNum(raw.total_comissoes),
    total_lucro_liquido: toNum(raw.total_lucro_liquido),
  };
}

// --- Query Keys ---
export const marketplaceKeys = {
  all: ["marketplace"] as const,
  uploads: () => [...marketplaceKeys.all, "uploads"] as const,
  summary: (filters?: { mes?: string; ano?: number }) =>
    [...marketplaceKeys.all, "summary", filters ?? {}] as const,
  consolidationPreview: (uploadId: number) =>
    [...marketplaceKeys.all, "consolidation-preview", uploadId] as const,
  gapReport: (params: { marketplace: string; startDate: string; endDate: string }) =>
    [...marketplaceKeys.all, "gap-report", params] as const,
};

// --- API Functions ---
const uploadMarketplaceFile = async ({
  marketplace,
  file,
}: {
  marketplace: MarketplaceKey;
  file: File;
}): Promise<MarketplaceUploadResponse> => {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await api.post<MarketplaceUploadResponse>(
    `/finance/marketplace/upload/${marketplace}`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return normalizeUploadResponse(data);
};

const fetchMarketplaceSummary = async (filters?: {
  mes?: string;
  ano?: number;
}): Promise<MarketplaceSummaryItem[]> => {
  const params: Record<string, string | number> = {};
  if (filters?.mes) params.mes = filters.mes;
  if (filters?.ano) params.ano = filters.ano;

  const { data } = await api.get<MarketplaceSummaryItem[]>(
    "/finance/marketplace/summary",
    { params }
  );
  return data.map(normalizeSummaryItem);
};

const fetchConsolidationPreview = async (
  uploadId: number
): Promise<ConsolidationPreviewResponse> => {
  const { data } = await api.get<ConsolidationPreviewResponse>(
    `/finance/marketplace/uploads/${uploadId}/consolidation-preview`
  );
  return data;
};

const postConsolidationConfirm = async (
  payload: ConsolidationConfirmRequest
): Promise<ConsolidationConfirmResponse> => {
  const { data } = await api.post<ConsolidationConfirmResponse>(
    `/finance/marketplace/consolidation-confirm`,
    payload
  );
  return data;
};

// --- Hooks ---
export function useUploadMarketplace() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadMarketplaceFile,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: marketplaceKeys.uploads() });
      queryClient.invalidateQueries({ queryKey: marketplaceKeys.all });
    },
  });
}

export function useMarketplaceSummary(filters?: { mes?: string; ano?: number }) {
  return useQuery({
    queryKey: marketplaceKeys.summary(filters),
    queryFn: () => fetchMarketplaceSummary(filters),
  });
}

export function useConsolidationPreview(uploadId: number, enabled = true) {
  return useQuery({
    queryKey: marketplaceKeys.consolidationPreview(uploadId),
    queryFn: () => fetchConsolidationPreview(uploadId),
    enabled: enabled && uploadId > 0,
  });
}

export function useConfirmConsolidation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: postConsolidationConfirm,
    onSuccess: () => {
      // Invalidate sales analytics caches after consolidation
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: marketplaceKeys.all });
    },
  });
}

const fetchGapReport = async (params: {
  marketplace: string;
  startDate: string;
  endDate: string;
}): Promise<GapReportResponse> => {
  const { data } = await api.get<GapReportResponse>("/finance/marketplace/gap-report", {
    params: {
      marketplace: params.marketplace,
      start_date: params.startDate,
      end_date: params.endDate,
    },
  });
  return data;
};

export function useMarketplaceGapReport(
  params: { marketplace: string; startDate: string; endDate: string },
  enabled = true
) {
  return useQuery({
    queryKey: marketplaceKeys.gapReport(params),
    queryFn: () => fetchGapReport(params),
    enabled: enabled && !!params.marketplace,
  });
}
