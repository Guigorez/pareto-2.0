import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import { toast } from "sonner";

// ─── Types ─────────────────────────────────────────────────────────────────

export type ChartType = "bar" | "line" | "pie" | "area" | "kpi" | "table" | "horizontal_bar" | "composed";
export type MetricCategory = "sales" | "finance" | "inventory";
export type PeriodRange = "this_month" | "last_month" | "last_3_months" | "last_6_months" | "this_year";

export interface DashboardWidget {
    id: string;
    metricKey: string;
    chartType: ChartType;
    period: PeriodRange;
    title: string;
    width: "half" | "full";
}

// ─── API Functions ─────────────────────────────────────────────────────────

const CONFIG_KEY = "meeting_dashboard_layout";

const fetchDashboardConfig = async (): Promise<DashboardWidget[]> => {
    try {
        const { data } = await api.get(`/config/${CONFIG_KEY}`);
        if (data && data.value) {
            return JSON.parse(data.value) as DashboardWidget[];
        }
        return [];
    } catch (error) {
        // Se a key ainda não existir (404), retornamos um array vazio para inicializar
        return [];
    }
};

const saveDashboardConfig = async (widgets: DashboardWidget[]) => {
    const payload = {
        key: CONFIG_KEY,
        value: JSON.stringify(widgets),
        description: "Dashboard layout for meeting page",
    };
    const { data } = await api.post("/config/", payload);
    return data;
};

// ─── Hooks ─────────────────────────────────────────────────────────────────

export function useMeetingDashboard() {
    return useQuery({
        queryKey: ["config", CONFIG_KEY],
        queryFn: fetchDashboardConfig,
    });
}

export function useSaveMeetingDashboard() {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: saveDashboardConfig,
        onMutate: async (newWidgets) => {
            // Optimistic update
            await queryClient.cancelQueries({ queryKey: ["config", CONFIG_KEY] });
            const previousWidgets = queryClient.getQueryData(["config", CONFIG_KEY]);
            queryClient.setQueryData(["config", CONFIG_KEY], newWidgets);
            return { previousWidgets };
        },
        onError: (err, newWidgets, context) => {
            if (context?.previousWidgets) {
                queryClient.setQueryData(["config", CONFIG_KEY], context.previousWidgets);
            }
            toast.error("Erro ao salvar configuração do painel.");
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["config", CONFIG_KEY] });
        },
    });
}
