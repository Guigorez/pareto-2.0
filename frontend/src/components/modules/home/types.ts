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
    badgeVariant: "indigo" | "success" | "info" | "warning" | "danger" | "secondary";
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
        badgeVariant: "indigo",
        defaultSize: "full",
        href: "/home",
    },
    sales_mtd: {
        id: "sales_mtd",
        title: "Vendas & Faturamento MTD",
        description: "Ritmo diário de vendas, faturamento acumulado, pedidos e curva de tendência.",
        sector: "vendas",
        sectorLabel: "Vendas",
        badgeVariant: "success",
        defaultSize: "half",
        href: "/vendas",
    },
    finance_dre: {
        id: "finance_dre",
        title: "Financeiro & DRE Sintético",
        description: "Receita líquida, margem de contribuição e vencimento de contas a pagar e receber.",
        sector: "financeiro",
        sectorLabel: "Financeiro",
        badgeVariant: "info",
        defaultSize: "half",
        href: "/financeiro",
    },
    purchase_rupture: {
        id: "purchase_rupture",
        title: "Compras & Rupturas Críticas",
        description: "Alertas de produtos com estoque zerado/baixo DOI e tracking de contêineres em trânsito.",
        sector: "compras",
        sectorLabel: "Compras / COMEX",
        badgeVariant: "warning",
        defaultSize: "half",
        href: "/compras",
    },
    operations: {
        id: "operations",
        title: "Operações & Expedição",
        description: "Chamados de assistência técnica (RMA) em bancada e pedidos pendentes de despacho.",
        sector: "operacoes",
        sectorLabel: "Operações",
        badgeVariant: "danger",
        defaultSize: "half",
        href: "/operacoes",
    },
    executive: {
        id: "executive",
        title: "Visão Executiva & Metas",
        description: "Cockpit estratégico de diretoria com EBITDA, índice de saúde do estoque e SLA global.",
        sector: "executivo",
        sectorLabel: "Executivo",
        badgeVariant: "secondary",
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
