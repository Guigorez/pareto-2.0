import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import {
  ConsolidationConfirmRequest,
  ConsolidationConfirmResponse,
  ConsolidationCoverageResponse,
  ConsolidationPreviewResponse,
  GapReportResponse,
  MarketplaceKey,
  MarketplaceSummaryItem,
  MarketplaceUploadListItem,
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

function normalizeUploadListItem(raw: MarketplaceUploadListItem): MarketplaceUploadListItem {
  return {
    ...raw,
    total_faturamento: toNum(raw.total_faturamento),
    total_frete: toNum(raw.total_frete),
    total_comissoes: toNum(raw.total_comissoes),
    total_lucro_liquido: toNum(raw.total_lucro_liquido),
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
  uploadList: (marketplace?: MarketplaceKey) =>
    [...marketplaceKeys.uploads(), { marketplace }] as const,
  upload: (id: number) => [...marketplaceKeys.uploads(), id] as const,
  summary: (filters?: { mes?: string; ano?: number }) =>
    [...marketplaceKeys.all, "summary", filters ?? {}] as const,
  consolidationPreview: (uploadId: number) =>
    [...marketplaceKeys.all, "consolidation-preview", uploadId] as const,
  coverage: (params: { startDate: string; endDate: string; marketplace?: string }) =>
    [...marketplaceKeys.all, "coverage", params] as const,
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

const fetchMarketplaceUploads = async (
  marketplace?: MarketplaceKey
): Promise<MarketplaceUploadListItem[]> => {
  const params = marketplace ? { marketplace } : {};
  const { data } = await api.get<MarketplaceUploadListItem[]>(
    "/finance/marketplace/uploads",
    { params }
  );
  return data.map(normalizeUploadListItem);
};

const fetchMarketplaceUpload = async (
  id: number
): Promise<MarketplaceUploadResponse> => {
  const { data } = await api.get<MarketplaceUploadResponse>(
    `/finance/marketplace/uploads/${id}`
  );
  return normalizeUploadResponse(data);
};

const deleteMarketplaceUpload = async (id: number): Promise<void> => {
  await api.delete(`/finance/marketplace/uploads/${id}`);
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

export function useMarketplaceUploads(marketplace?: MarketplaceKey) {
  return useQuery({
    queryKey: marketplaceKeys.uploadList(marketplace),
    queryFn: () => fetchMarketplaceUploads(marketplace),
  });
}

export function useMarketplaceUploadDetail(id: number, enabled = true) {
  return useQuery({
    queryKey: marketplaceKeys.upload(id),
    queryFn: () => fetchMarketplaceUpload(id),
    enabled,
  });
}

export function useDeleteMarketplaceUpload() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteMarketplaceUpload,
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

const fetchConsolidationCoverage = async (params: {
  startDate: string;
  endDate: string;
  marketplace?: string;
}): Promise<ConsolidationCoverageResponse> => {
  const qParams: Record<string, string> = {
    start_date: params.startDate,
    end_date: params.endDate,
  };
  if (params.marketplace) qParams.marketplace = params.marketplace;
  const { data } = await api.get<ConsolidationCoverageResponse>(
    "/finance/marketplace/coverage",
    { params: qParams }
  );
  return data;
};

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

export function useConsolidationCoverage(
  params: { startDate: string; endDate: string; marketplace?: string },
  enabled = true
) {
  return useQuery({
    queryKey: marketplaceKeys.coverage(params),
    queryFn: () => fetchConsolidationCoverage(params),
    enabled,
  });
}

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

