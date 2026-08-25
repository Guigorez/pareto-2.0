import {
  useQuery,
  useQueries,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/services/api";
import { useSandbox } from "@/providers/SandboxProvider";
import { getSandboxAds } from "@/data/sandbox-data";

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

export interface AdsDashboardKPIs {
  total_budget: number;
  total_spent: number;
  budget_utilization: number;
  roas: number;
  tacos: number;
  acos: number;
  cpa: number;
  margin_with_ads: number;
  margin_without_ads: number;
}

export interface AdSpendByProduct {
  product_sku: string;
  product_name: string;
  channel: string;
  total_budget: number;
  total_spent: number;
  revenue: number;
  orders_count: number;
  roas: number;
  acos: number;
  margin_percent: number;
}

export interface AdSpendDailyGrid {
  date: string;
  budget: number;
  spent: number;
  orders_with_ads: number;
  total_orders: number;
  impressions: number;
  clicks: number;
  revenue: number;
  items_sold: number;
  add_to_cart: number;
  acos?: number;
  tacos?: number;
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
  weekly_items_sold: number;
  weekly_acos?: number;
  weekly_tacos?: number;
  weekly_target_margin?: number;
  weekly_real_margin?: number;
  total_orders_with_ads: number;
  total_orders: number;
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

export interface AdsDailySnapshot {
  id: number;
  snapshot_date: string;
  product_sku: string;
  channel: string;
  marketplace?: string | null;
  budget_amount: number;
  spent_amount: number;
  gross_orders: number;
  gross_orders_with_ads: number;
  gross_revenue: number;
  valid_orders: number;
  valid_orders_with_ads: number;
  valid_revenue: number;
  cancelled_orders: number;
  cancelled_revenue: number;
  acos_gross?: number | null;
  acos_valid?: number | null;
  tacos_gross?: number | null;
  tacos_valid?: number | null;
  safety_buffer_percent: number;
  acos_adjusted?: number | null;
  tacos_adjusted?: number | null;
  status: "partial" | "reprocessed" | "closed";
  calc_version: number;
  last_reprocessed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdsSafetyProfile {
  id: number;
  product_sku: string;
  channel: string;
  marketplace?: string | null;
  window_days: number;
  cancel_rate_orders: number;
  cancel_rate_revenue: number;
  suggested_buffer_percent: number;
  last_calculated_at: string;
  created_at: string;
  updated_at: string;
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

interface AdsFilters {
  start_date?: string;
  end_date?: string;
  product_sku?: string;
  channel?: string;
}

export function useAdsSpend(filters: AdsFilters = {}) {
  const params = new URLSearchParams();
  if (filters.start_date) params.append("start_date", filters.start_date);
  if (filters.end_date) params.append("end_date", filters.end_date);
  if (filters.product_sku) params.append("product_sku", filters.product_sku);
  if (filters.channel) params.append("channel", filters.channel);

  return useQuery({
    queryKey: ["ads-spend", filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await api.get<AdSpendEntry[]>(
        `/ads/spend?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useAdsDashboard(
  filters: { start_date?: string; end_date?: string } = {},
) {
  const { scenario } = useSandbox();
  const params = new URLSearchParams();
  if (filters.start_date) params.append("start_date", filters.start_date);
  if (filters.end_date) params.append("end_date", filters.end_date);

  return useQuery({
    queryKey: ["ads-dashboard", scenario !== 'off' ? `sandbox-${scenario}` : filters],
    staleTime: scenario !== 'off' ? Infinity : 5 * 60 * 1000,
    queryFn: async () => {
      if (scenario === 'skeleton') {
        return new Promise(() => {});
      }
      if (scenario !== 'off') return getSandboxAds(scenario) as any;

      const { data } = await api.get<AdsDashboardKPIs>(
        `/ads/dashboard?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useAdsByProduct(
  filters: { start_date?: string; end_date?: string } = {},
) {
  const params = new URLSearchParams();
  if (filters.start_date) params.append("start_date", filters.start_date);
  if (filters.end_date) params.append("end_date", filters.end_date);

  return useQuery({
    queryKey: ["ads-by-product", filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await api.get<AdSpendByProduct[]>(
        `/ads/by-product?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useAdsDailySnapshots(
  filters: AdsFilters & { refresh?: boolean } = {},
) {
  const params = new URLSearchParams();
  if (filters.start_date) params.append("start_date", filters.start_date);
  if (filters.end_date) params.append("end_date", filters.end_date);
  if (filters.product_sku) params.append("product_sku", filters.product_sku);
  if (filters.channel) params.append("channel", filters.channel);
  if (filters.refresh) params.append("refresh", "true");

  return useQuery({
    queryKey: ["ads-daily-snapshots", filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await api.get<AdsDailySnapshot[]>(
        `/ads/snapshots/daily?${params.toString()}`,
      );
      return data;
    },
  });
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

export function useUpdateAdsGroupItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      itemId: number;
      groupId: number;
      payload: Partial<CreateAdsProductGroupItemPayload>;
    }) => {
      const { data } = await api.patch<AdsProductGroupItem>(
        `/ads/groups/items/${params.itemId}`,
        params.payload,
      );
      return data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["ads-group-items", variables.groupId],
      });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
    },
  });
}

export function useDeleteAdsGroupItem() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: { itemId: number; groupId: number }) => {
      await api.delete(`/ads/groups/items/${params.itemId}`);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["ads-group-items", variables.groupId],
      });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
    },
  });
}

export function useAdsSafetyProfiles(
  filters: {
    window_days?: number;
    product_sku?: string;
    channel?: string;
    refresh?: boolean;
    end_date?: string;
  } = {},
) {
  const params = new URLSearchParams();
  if (filters.window_days)
    params.append("window_days", String(filters.window_days));
  if (filters.product_sku) params.append("product_sku", filters.product_sku);
  if (filters.channel) params.append("channel", filters.channel);
  if (filters.refresh) params.append("refresh", "true");
  if (filters.end_date) params.append("end_date", filters.end_date);

  return useQuery({
    queryKey: ["ads-safety-profiles", filters],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data } = await api.get<AdsSafetyProfile[]>(
        `/ads/safety-profile?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useReprocessAdsSnapshots() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      start_date: string;
      end_date: string;
      product_sku?: string;
      channel?: string;
    }) => {
      const query = new URLSearchParams();
      query.append("start_date", params.start_date);
      query.append("end_date", params.end_date);
      if (params.product_sku) query.append("product_sku", params.product_sku);
      if (params.channel) query.append("channel", params.channel);

      const { data } = await api.post<AdsDailySnapshot[]>(
        `/ads/reprocess/range?${query.toString()}`,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
      queryClient.invalidateQueries({ queryKey: ["ads-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["ads-by-product"] });
    },
  });
}

export function useRebuildAdsSafetyProfiles() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      end_date?: string;
      window_days?: number;
      product_sku?: string;
      channel?: string;
    }) => {
      const query = new URLSearchParams();
      if (params.end_date) query.append("end_date", params.end_date);
      if (params.window_days)
        query.append("window_days", String(params.window_days));
      if (params.product_sku) query.append("product_sku", params.product_sku);
      if (params.channel) query.append("channel", params.channel);

      const { data } = await api.post<AdsSafetyProfile[]>(
        `/ads/safety-profile/rebuild?${query.toString()}`,
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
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
    onMutate: async (entries) => {
      await queryClient.cancelQueries({ queryKey: ["ads-weekly-grid"] });
      const gridQueries = queryClient.getQueriesData<AdSpendWeeklyGrid[]>({
        queryKey: ["ads-weekly-grid"],
      });
      const previousGrids = gridQueries.map(([key, data]) => ({ key, data }));

      for (const entry of entries) {
        for (const [queryKey, oldData] of gridQueries) {
          if (!oldData) continue;
          const updated = oldData.map((row) => {
            const skuMatch =
              row.product_sku.trim() === entry.product_sku.trim();
            const channelMatch =
              (row.marketplace ?? row.channel) ===
              (entry.marketplace ?? entry.channel);
            if (!skuMatch || !channelMatch) return row;
            const newDays = row.days.map((day) => {
              if (day.date !== entry.spend_date) return day;
              return {
                ...day,
                spent: entry.spent ?? day.spent,
                orders_with_ads: entry.orders_with_ads ?? day.orders_with_ads,
              };
            });
            const newWeeklySpent = newDays.reduce((sum, d) => sum + d.spent, 0);
            const newOrdersWithAds = newDays.reduce(
              (sum, d) => sum + d.orders_with_ads,
              0,
            );
            return {
              ...row,
              days: newDays,
              weekly_spent: newWeeklySpent,
              total_orders_with_ads: newOrdersWithAds,
            };
          });
          queryClient.setQueryData(queryKey, updated);
        }
      }
      return { previousGrids };
    },
    onError: (_err, _entries, context) => {
      if (context?.previousGrids) {
        for (const { key, data } of context.previousGrids) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
        queryClient.invalidateQueries({ queryKey: ["ads-spend"] });
        queryClient.invalidateQueries({ queryKey: ["ads-dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["ads-by-product"] });
        queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
        queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
      }, 8000);
    },
  });
}

export function useDeleteAdSpend() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/ads/spend/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ads-spend"] });
      queryClient.invalidateQueries({ queryKey: ["ads-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["ads-by-product"] });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
    },
  });
}

export function useAdsWeeklyGrid(weekStartDate: string, productSku?: string) {
  return useQuery({
    queryKey: ["ads-weekly-grid", weekStartDate, productSku],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({ week_start_date: weekStartDate });
      if (productSku) params.append("product_sku", productSku);
      const { data } = await api.get<AdSpendWeeklyGrid[]>(
        `/ads/spend/weekly-grid?${params.toString()}`,
      );
      return data;
    },
  });
}

export function useAdsMonthlyGrid(month: Date) {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const firstWeekStart = new Date(firstDay);
  firstWeekStart.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));

  const weekStartDates: string[] = [];
  for (
    const cursor = new Date(firstWeekStart);
    cursor <= lastDay;
    cursor.setDate(cursor.getDate() + 7)
  ) {
    weekStartDates.push(cursor.toISOString().slice(0, 10));
  }

  return useQueries({
    queries: weekStartDates.map((weekStartDate) => ({
      queryKey: ["ads-weekly-grid", weekStartDate],
      staleTime: 5 * 60 * 1000,
      queryFn: async () => {
        const params = new URLSearchParams({ week_start_date: weekStartDate });
        const { data } = await api.get<AdSpendWeeklyGrid[]>(
          `/ads/spend/weekly-grid?${params.toString()}`,
        );
        return data;
      },
    })),
  });
}

export function useAdsRangeGrid(startDate: string, endDate: string) {
  const firstDay = new Date(`${startDate}T12:00:00`);
  const lastDay = new Date(`${endDate}T12:00:00`);
  const firstWeekStart = new Date(firstDay);
  firstWeekStart.setDate(firstDay.getDate() - ((firstDay.getDay() + 6) % 7));

  const weekStartDates: string[] = [];
  for (
    const cursor = new Date(firstWeekStart);
    cursor <= lastDay;
    cursor.setDate(cursor.getDate() + 7)
  ) {
    weekStartDates.push(cursor.toISOString().slice(0, 10));
  }

  return useQueries({
    queries: weekStartDates.map((weekStartDate) => ({
      queryKey: ["ads-weekly-grid", weekStartDate],
      staleTime: 5 * 60 * 1000,
      queryFn: async () => {
        const params = new URLSearchParams({ week_start_date: weekStartDate });
        const { data } = await api.get<AdSpendWeeklyGrid[]>(
          `/ads/spend/weekly-grid?${params.toString()}`,
        );
        return data;
      },
    })),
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
      queryClient.invalidateQueries({ queryKey: ["ads-spend"] });
      queryClient.invalidateQueries({ queryKey: ["ads-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["ads-by-product"] });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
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
      queryClient.invalidateQueries({ queryKey: ["ads-spend"] });
      queryClient.invalidateQueries({ queryKey: ["ads-dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["ads-by-product"] });
      queryClient.invalidateQueries({ queryKey: ["ads-weekly-grid"] });
      queryClient.invalidateQueries({ queryKey: ["ads-daily-snapshots"] });
      queryClient.invalidateQueries({ queryKey: ["ads-safety-profiles"] });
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
