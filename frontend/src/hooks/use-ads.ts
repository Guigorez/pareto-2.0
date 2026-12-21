import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/services/api";

export interface AdSpendEntry {
  id?: number;
  ads_group_id?: number | null;
  product_sku: string;
  channel: string;
  spend_date: string;
  budget?: number | null;
  spent?: number | null;
  orders_with_ads?: number | null;
  total_orders?: number | null;
  impressions?: number | null;
  clicks?: number | null;
  revenue?: number | null;
  items_sold?: number | null;
  add_to_cart?: number | null;
  marketplace?: string;
  ads_category?: string;
}

export interface AdSpendDailyGrid {
  date: string;
  budget: number;
  spent: number;
  orders_with_ads: number;
  total_orders: number;
  total_items?: number;
  impressions: number;
  clicks: number;
  revenue: number;
  total_sales_revenue?: number;
  sources?: AdSpendDailySource[];
  items_sold: number;
  add_to_cart: number;
  acos?: number | null;
  tacos?: number | null;
}

export interface AdSpendDailySource {
  product_sku: string;
  budget: number;
  spent: number;
  orders_with_ads: number;
  total_orders: number;
  impressions: number;
  clicks: number;
  revenue: number;
  items_sold: number;
  add_to_cart: number;
}

export interface AdSpendWeeklyGrid {
  ads_group_id?: number | null;
  group_code?: string | null;
  member_skus: string[];
  product_sku: string;
  product_name?: string;
  channel: string;
  marketplace?: string | null;
  week_start_date: string;
  weekly_budget: number;
  weekly_spent: number;
  weekly_impressions: number;
  weekly_clicks: number;
  weekly_revenue: number;
  weekly_total_sales_revenue?: number;
  weekly_items_sold: number;
  weekly_acos?: number | null;
  weekly_tacos?: number | null;
  weekly_target_margin?: number;
  weekly_real_margin?: number;
  total_orders_with_ads: number;
  total_orders: number;
  total_items?: number;
  days: AdSpendDailyGrid[];
  ads_category?: string;
}

export interface AdSpendWeeklyCreate {
  ads_group_id?: number | null;
  product_sku: string;
  channel: string;
  marketplace?: string | null;
  week_start_date: string;
  weekly_budget?: number;
  orders_with_ads?: number;
  total_orders?: number;
  impressions?: number;
  clicks?: number;
  revenue?: number;
  items_sold?: number;
  ads_category?: string;
}

export interface AdsProductGroup {
  id: number;
  code: string;
  name: string;
  channel: string;
  marketplace?: string | null;
  allocation_rule:
    | "equal_split"
    | "by_revenue"
    | "by_orders"
    | "by_units"
    | "manual_weight";
  status: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdsProductGroupItem {
  id: number;
  group_id: number;
  product_sku: string;
  allocation_weight?: number | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateAdsProductGroupPayload {
  code: string;
  name: string;
  channel?: string;
  marketplace?: string | null;
  allocation_rule?:
    | "equal_split"
    | "by_revenue"
    | "by_orders"
    | "by_units"
    | "manual_weight";
  status?: string;
  notes?: string | null;
}

export interface CreateAdsProductGroupItemPayload {
  product_sku: string;
  allocation_weight?: number | null;
  is_primary?: boolean;
}

const ADS_QUERY_KEYS = [
  ["ads-weekly-grid"],
  ["ads-spend"],
  ["ads-dashboard"],
  ["ads-by-product"],
  ["ads-daily-snapshots"],
  ["ads-safety-profiles"],
] as const;

function invalidateAdsQueries(queryClient: ReturnType<typeof useQueryClient>) {
  for (const queryKey of ADS_QUERY_KEYS) {
    queryClient.invalidateQueries({ queryKey });
  }
}

export function useAdsGroups(
  filters: { channel?: string; status?: string } = {},
) {
  const params = new URLSearchParams();
  if (filters.channel) params.append("channel", filters.channel);
  if (filters.status) params.append("status", filters.status);

  return useQuery({
    queryKey: ["ads-groups", filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const query = params.toString();
      const { data } = await api.get<AdsProductGroup[]>(
        `/ads/groups${query ? `?${query}` : ""}`,
      );
      return data;
    },
  });
}

export function useAdsGroupItems(groupId?: number | null) {
  return useQuery({
    queryKey: ["ads-group-items", groupId],
    staleTime: 5 * 60 * 1000,
    enabled: Boolean(groupId),
    queryFn: async () => {
      const { data } = await api.get<AdsProductGroupItem[]>(
        `/ads/groups/${groupId}/items`,
      );
      return data;
    },
  });
}

export function useCreateAdsGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CreateAdsProductGroupPayload) => {
      const { data } = await api.post<AdsProductGroup>("/ads/groups", payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads-groups"] });
    },
  });
}

export function useAddAdsGroupItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      groupId: number;
      payload: CreateAdsProductGroupItemPayload;
    }) => {
      const { data } = await api.post<AdsProductGroupItem>(
        `/ads/groups/${params.groupId}/items`,
        params.payload,
      );
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["ads-group-items", variables.groupId],
      });
      queryClient.invalidateQueries({ queryKey: ["ads-groups"] });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
    },
  });
}

export function useUpsertAdsSpend() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (entries: Omit<AdSpendEntry, "id">[]) => {
      const { data } = await api.post<AdSpendEntry[]>("/ads/spend/batch", {
        entries,
      });
      return data;
    },
    // A single SKU edit cannot optimistically replace the consolidated totals.
    // Refetch the authoritative bases and ratios together after the mutation.
    onSettled: () => {
      invalidateAdsQueries(queryClient);
    },
  });
}

export function useAdsRangeGrid(
  startDate: string,
  endDate: string,
  options: { enabled?: boolean } = {},
) {
  return useQuery<AdSpendWeeklyGrid[]>({
    queryKey: ["ads-weekly-grid", "range", startDate, endDate],
    staleTime: 5 * 60 * 1000,
    enabled: options.enabled ?? true,
    queryFn: async () => {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
      });
      const { data } = await api.get<AdSpendWeeklyGrid[]>(
        `/ads/spend/weekly-grid/range?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useUpsertAdsWeekly() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: AdSpendWeeklyCreate) => {
      const { data } = await api.post<AdSpendEntry[]>(
        "/ads/spend/weekly",
        payload,
      );
      return data;
    },
    onSuccess: () => {
      invalidateAdsQueries(queryClient);
    },
  });
}

export function useDeleteAdsWeekly() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      product_sku: string;
      channel: string;
      week_start_date: string;
      ads_group_id?: number | null;
    }) => {
      const query = new URLSearchParams({
        product_sku: params.product_sku.trim(),
        channel: params.channel,
        week_start_date: params.week_start_date,
      });
      if (params.ads_group_id)
        query.append("ads_group_id", String(params.ads_group_id));
      await api.delete(`/ads/spend/weekly?${query}`);
    },
    onSuccess: () => {
      invalidateAdsQueries(queryClient);
    },
  });
}

export function useDeleteAdsGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (groupId: number) => {
      await api.delete(`/ads/groups/${groupId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads-groups"] });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-grid"] });
    },
  });
}
