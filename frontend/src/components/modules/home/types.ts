/**
 * Types & Contracts for Pareto Home Cockpit
 * Path: frontend/src/components/modules/home/types.ts
 */

export type WidgetId =
    | "my_day"
    | "sales_mtd"
    | "finance_dre"
    | "purchase_rupture"
    | "operations"
    | "executive";

export type WidgetSize = "full" | "half";

export type SectorType =
    | "produtividade"
    | "vendas"
    | "financeiro"
    | "compras"
    | "operacoes"
    | "executivo";

export interface WidgetConfig {
    id: WidgetId | string;
    visible: boolean;
    order: number;
    size: WidgetSize;
}

export interface WidgetCatalogItem {
    id: WidgetId;
    title: string;
    description: string;
    sector: SectorType;
    sectorLabel: string;
    badgeClass: string;
    defaultSize: WidgetSize;
    href: string;
}

export interface HomePreferencesResponse {
    version: number;
    widgets: WidgetConfig[];
    preset: string;
    updated_at?: string | null;
}

export interface HomePreferencesUpdateRequest {
    widgets: WidgetConfig[];
    preset?: string;
    version?: number;
}

export const STORAGE_KEY = "pareto_home_layout_v1";

export const WIDGET_CATALOG: Record<WidgetId, WidgetCatalogItem> = {
    my_day: {
        id: "my_day",
        title: "Meu Dia & Produtividade",
        description: "Tarefas prioritárias do dia, notificações críticas, menções e atalhos operacionais rápidos.",
        sector: "produtividade",
        sectorLabel: "Meu Dia",
        badgeClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20",
        defaultSize: "full",
        href: "/home",
    },
    sales_mtd: {
        id: "sales_mtd",
        title: "Vendas & Faturamento MTD",
        description: "Ritmo diário de vendas, faturamento acumulado, pedidos e curva de tendência.",
        sector: "vendas",
        sectorLabel: "Vendas",
        badgeClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
        defaultSize: "half",
        href: "/vendas",
    },
    finance_dre: {
        id: "finance_dre",
        title: "Financeiro & DRE Sintético",
        description: "Receita líquida, margem de contribuição e vencimento de contas a pagar e receber.",
        sector: "financeiro",
        sectorLabel: "Financeiro",
        badgeClass: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
        defaultSize: "half",
        href: "/financeiro",
    },
    purchase_rupture: {
        id: "purchase_rupture",
        title: "Compras & Rupturas Críticas",
        description: "Alertas de produtos com estoque zerado/baixo DOI e tracking de contêineres em trânsito.",
        sector: "compras",
        sectorLabel: "Compras / COMEX",
        badgeClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
        defaultSize: "half",
        href: "/compras",
    },
    operations: {
        id: "operations",
        title: "Operações & Expedição",
        description: "Chamados de assistência técnica (RMA) em bancada e pedidos pendentes de despacho.",
        sector: "operacoes",
        sectorLabel: "Operações",
        badgeClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
        defaultSize: "half",
        href: "/operacoes",
    },
    executive: {
        id: "executive",
        title: "Visão Executiva & Metas",
        description: "Cockpit estratégico de diretoria com EBITDA, índice de saúde do estoque e SLA global.",
        sector: "executivo",
        sectorLabel: "Executivo",
        badgeClass: "bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20",
        defaultSize: "full",
        href: "/vendas",
    },
};

export const DEFAULT_HOME_WIDGETS: readonly WidgetConfig[] = Object.freeze([
    { id: "my_day", visible: true, order: 0, size: "full" as WidgetSize },
    { id: "sales_mtd", visible: true, order: 1, size: "half" as WidgetSize },
    { id: "finance_dre", visible: true, order: 2, size: "half" as WidgetSize },
    { id: "purchase_rupture", visible: true, order: 3, size: "half" as WidgetSize },
    { id: "operations", visible: true, order: 4, size: "half" as WidgetSize },
    { id: "executive", visible: false, order: 5, size: "full" as WidgetSize },
]);

export function cloneDefaultLayout(): WidgetConfig[] {
    return DEFAULT_HOME_WIDGETS.map((w) => ({ ...w }));
}
