import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AppWindow,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Calculator,
  Columns3,
  Container,
  Factory,
  FileSpreadsheet,
  History,
  Home,
  Landmark,
  ListTodo,
  Map,
  Megaphone,
  Package,
  PiggyBank,
  Receipt,
  Scale,
  Settings,
  Ship,
  SlidersHorizontal,
  Sparkles,
  Store,
  TrendingUp,
  Truck,
  Users,
  Wrench,
} from "lucide-react";
import { PERMISSIONS, type PermissionResource } from "@/config/permissions";

export type NavigationItem = {
  /** Stable identifier used by favorites and the command palette. */
  id?: string;
  label: string;
  href?: string;
  icon?: LucideIcon;
  permission?: PermissionResource;
  description?: string;
  synonyms?: string[];
  color?: string;
  children?: NavigationItem[];
};

export type NavigationGroup = {
  category: string;
  items: NavigationItem[];
};

/**
 * Canonical navigation tree. Desktop renders the hierarchy; mobile derives
 * category sections from this same source so permissions and routes cannot
 * drift between the two shells.
 */
export const NAVIGATION_GROUPS: NavigationGroup[] = [
  {
    category: "",
    items: [
      {
        id: "nav_home",
        label: "Início",
        href: "/home",
        icon: Home,
        permission: PERMISSIONS.PAGE_HOME,
        description: "Visão geral e status da operação",
        synonyms: ["home", "inicio", "dashboard", "painel"],
        color: "text-slate-500",
      },
    ],
  },
  {
    // The empty category is intentional: the item labels below are the
    // process-level sections of the menu. This keeps the sidebar from
    // displaying a generic "Menu" heading while preserving collapsible
    // sections on desktop and the same hierarchy on mobile.
    category: "",
    items: [
      {
        label: "Trabalho",
        href: "/tarefas",
        icon: Columns3,
        children: [
          {
            id: "nav_work",
            label: "Kanban",
            href: "/tarefas",
            icon: Columns3,
            permission: PERMISSIONS.PAGE_TASKS,
            description: "Quadro, tabela e lista de tarefas",
            synonyms: ["tarefas", "trabalho", "kanban", "projetos", "to do"],
            color: "text-blue-500",
          },
          {
            id: "nav_my_day",
            label: "Meu Dia",
            href: "/tarefas/meu-dia",
            icon: ListTodo,
            permission: PERMISSIONS.PAGE_TASKS,
            description: "Compromissos e foco do dia",
            synonyms: ["to do", "foco", "hoje", "tarefas do dia"],
            color: "text-amber-500",
          },
          {
            id: "nav_calendar",
            label: "Calendário",
            href: "/tarefas/calendario",
            icon: CalendarDays,
            permission: PERMISSIONS.PAGE_TASKS,
            description: "Prazos e agenda unificada",
            synonyms: ["agenda", "calendario", "prazos"],
            color: "text-violet-500",
          },
          {
            id: "nav_history",
            label: "Histórico",
            href: "/tarefas/historico",
            icon: History,
            permission: PERMISSIONS.PAGE_TASKS,
            description: "Linha do tempo das atividades",
            synonyms: ["historico", "registro", "atividade"],
            color: "text-slate-500",
          },
          {
            id: "nav_widget",
            label: "Widget",
            href: "/widget",
            icon: AppWindow,
            permission: PERMISSIONS.PAGE_TASKS,
            description: "Superfície compacta para desktop",
            synonyms: ["widget", "desktop", "janela", "foco compacto"],
            color: "text-blue-500",
          },
        ],
      },
      {
        label: "Comercial",
        href: "/vendas",
        icon: TrendingUp,
        children: [
          {
            id: "nav_sales",
            label: "Dashboard Comercial",
            href: "/vendas",
            icon: BarChart3,
            permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
            description: "Análise e acompanhamento de vendas",
            synonyms: ["vendas", "comercial", "sales", "pedidos", "receita"],
            color: "text-purple-500",
          },
          {
            id: "nav_sales_goals",
            label: "Metas de Venda",
            href: "/vendas/luneta",
            icon: SlidersHorizontal,
            permission: PERMISSIONS.PAGE_SALES_GOALS,
            description: "Metas, estratégia e acompanhamento comercial",
            synonyms: ["metas de venda", "luneta", "metas", "objetivos", "estrategia"],
            color: "text-indigo-500",
          },
          {
            id: "nav_sales_margin",
            label: "Margem Rápida",
            href: "/vendas/viabilidade-margem",
            icon: Calculator,
            permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL,
            description: "Simulação de preço e margem por produto",
            synonyms: ["margem rápida", "margem rapida", "viabilidade", "preço", "simulador"],
            color: "text-cyan-500",
          },
          {
            id: "nav_sales_retrospective",
            label: "Retrospectiva do Mês",
            href: "/vendas/retrospectiva",
            icon: Sparkles,
            permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
            description: "Fechamento mensal, mapa de calor de horários e destaques",
            synonyms: ["retrospectiva", "fechamento", "wrapped", "resumo do mes", "apresentação", "slides", "mapa de calor"],
            color: "text-amber-500",
          },
          {
            id: "nav_sales_charts",
            label: "Gráficos & Regiões",
            href: "/vendas/graficos",
            icon: Map,
            permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
            description: "Desempenho por região e estados em mapa interativo",
            synonyms: ["graficos", "desempenho", "mapa", "regioes", "estados", "brasil", "kalshi"],
            color: "text-emerald-500",
          },
        ],
      },
      {
        label: "Planejamento",
        href: "/vendas/planejamento",
        icon: CalendarRange,
        children: [
          {
            id: "nav_sop",
            label: "S&OP",
            href: "/vendas/planejamento",
            icon: CalendarRange,
            permission: PERMISSIONS.PAGE_SALES_SOP,
            description: "Planejamento integrado de vendas e estoque",
            synonyms: ["s&op", "sop", "planejamento", "estoque", "demanda"],
            color: "text-emerald-500",
          },
        ],
      },
      {
        label: "Marketing",
        href: "/marketing",
        icon: Megaphone,
        children: [
          {
            id: "nav_marketing",
            label: "Central de ADS",
            href: "/marketing",
            icon: Megaphone,
            permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD,
            description: "Campanhas, anúncios e calendário comercial",
            synonyms: ["central de ads", "marketing", "ads", "campanhas", "promoções", "guilhermina", "ia"],
            color: "text-rose-500",
          },
        ],
      },
      {
        label: "Operações & Logística",
        href: "/operacoes",
        icon: Truck,
        children: [
          {
            id: "nav_inventory",
            label: "Inventário",
            href: "/operacoes/inventario",
            icon: Package,
            permission: PERMISSIONS.PAGE_SALES_INVENTORY,
            description: "Estoque físico, produtos e movimentações",
            synonyms: ["estoque", "inventario", "sku", "produtos"],
            color: "text-orange-500",
          },
          {
            id: "nav_shipping",
            label: "Expedição & Etiquetas",
            href: "/operacoes/lisalog",
            icon: Truck,
            permission: PERMISSIONS.PAGE_FINANCE_LISALOG,
            description: "Validação de pedidos e geração de etiquetas",
            synonyms: ["expedição", "etiquetas", "lisalog", "logistica"],
            color: "text-sky-500",
          },
          {
            id: "nav_support",
            label: "Assistência Técnica",
            href: "/operacoes/assistencia",
            icon: Wrench,
            permission: PERMISSIONS.PAGE_SALES_INVENTORY,
            description: "Atendimentos, chamados e pós-venda",
            synonyms: ["assistencia", "tecnica", "pos-venda", "chamados"],
            color: "text-amber-500",
          },
        ],
      },
      {
        label: "Importações",
        href: "/compras",
        icon: Ship,
        children: [
          {
            id: "nav_purchases",
            label: "Operações",
            href: "/compras",
            icon: Container,
            permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
            description: "Operações de embarque e contêineres",
            synonyms: ["operações", "operacoes", "compras", "importação", "embarques", "contêineres", "containers"],
            color: "text-blue-500",
          },
          {
            id: "nav_purchases_catalog",
            label: "Produtos & Catálogo",
            href: "/compras/catalogo",
            icon: Package,
            permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
            description: "Fichas técnicas de SKUs e tributos NCM",
            synonyms: ["produtos", "skus", "catalogo", "itens", "impostos", "tributos", "ncms", "siscomex"],
            color: "text-blue-500",
          },
          {
            id: "nav_purchases_factories",
            label: "Fábricas & Sourcing",
            href: "/compras/fabricas",
            icon: Factory,
            permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
            description: "Fábricas parceiras, contatos e moldes industriais",
            synonyms: ["fabricas", "fornecedores", "sourcing", "moldes", "ferramental", "portos", "bancos"],
            color: "text-blue-500",
          },
          {
            id: "nav_purchases_viability",
            label: "Pesquisa Rápida",
            href: "/compras/pesquisa-importacao",
            icon: Scale,
            permission: PERMISSIONS.PAGE_PURCHASES_QUICK,
            description: "Simulador de custo total e impostos",
            synonyms: ["pesquisa rápida", "pesquisa rapida", "viabilidade", "landed cost", "simulador"],
            color: "text-blue-500",
          },
          {
            id: "nav_purchases_forecast",
            label: "Previsão & Reposição",
            href: "/compras/forecast",
            icon: TrendingUp,
            permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
            description: "Alertas de ruptura, excesso e consolidação de contêiner",
            synonyms: ["previsão", "previsao", "forecast", "reposição", "reposicao", "ruptura", "estoque", "top-up"],
            color: "text-blue-500",
          },
        ],
      },
      {
        label: "Financeiro",
        href: "/financeiro",
        icon: Landmark,
        children: [
          {
            id: "nav_finance",
            label: "Posição Consolidada",
            href: "/financeiro",
            icon: PiggyBank,
            permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD,
            description: "Visão geral de caixa e tesouraria",
            synonyms: ["financeiro", "caixa", "tesouraria", "consolidado"],
            color: "text-emerald-500",
          },
          {
            id: "nav_finance_postings",
            label: "Lançamentos",
            href: "/financeiro/lancamentos",
            icon: Receipt,
            permission: PERMISSIONS.PAGE_FINANCE_POSTINGS,
            description: "Movimentações de entrada e saída de caixa",
            synonyms: ["lançamentos", "movimentações", "despesas", "entradas", "saídas"],
            color: "text-emerald-500",
          },
          {
            id: "nav_finance_marketplaces",
            label: "Conciliação de Marketplaces",
            href: "/financeiro/marketplaces",
            icon: Store,
            permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE,
            description: "Conciliação de custos por marketplace",
            synonyms: ["marketplaces", "conciliação", "extrato", "custos", "taxas"],
            color: "text-emerald-500",
          },
          {
            id: "nav_finance_dre",
            label: "DRE Gerencial",
            href: "/financeiro/dre",
            icon: FileSpreadsheet,
            permission: PERMISSIONS.PAGE_FINANCE_DRE,
            description: "Demonstrativo de resultado e fluxo operacional",
            synonyms: ["dre", "resultado", "exercicio", "lucro", "ebitda", "margem", "demonstrativo", "operacional", "saques", "giro"],
            color: "text-emerald-500",
          },
        ],
      },
      {
        label: "Administração",
        href: "/configuracoes?tab=geral",
        icon: Settings,
        children: [
          {
            id: "nav_organization_access",
            label: "Pessoas, Times & Acessos",
            href: "/configuracoes?tab=organizacao-acessos",
            icon: Users,
            permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
            description: "Pessoas, responsabilidades e coberturas",
            synonyms: ["pessoas", "times", "equipe", "usuários", "permissões", "responsabilidades"],
            color: "text-slate-500",
          },
          {
            id: "nav_settings",
            label: "Configurações gerais",
            href: "/configuracoes?tab=geral",
            icon: Settings,
            permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
            description: "Parâmetros gerais da organização",
            synonyms: ["configurações", "settings", "ajustes", "empresa"],
            color: "text-slate-500",
          },
          {
            id: "nav_technical",
            label: "Central Técnica",
            href: "/technical",
            icon: Activity,
            permission: PERMISSIONS.PAGE_SYSTEM_OBSERVABILITY,
            description: "Saúde, disponibilidade e desempenho do sistema",
            synonyms: ["saúde", "observabilidade", "sre", "desempenho", "logs", "monitor"],
            color: "text-teal-500",
          },
          {
            id: "nav_audit",
            label: "Auditoria",
            href: "/configuracoes?tab=auditoria",
            icon: History,
            permission: PERMISSIONS.PAGE_SYSTEM_AUDIT,
            description: "Ações, alterações e rastreabilidade",
            synonyms: ["auditoria", "logs", "rastreabilidade", "histórico"],
            color: "text-slate-500",
          },
        ],
      },
    ],
  },
];

export const BETA_ALLOWED_ROUTES = [
  "/home", "/vendas", "/vendas/marketplace", "/vendas/estrategia", "/vendas/luneta",
  "/vendas/viabilidade-margem", "/operacoes", "/operacoes/inventario", "/financeiro", "/financeiro/relatorios",
  "/financeiro/lancamentos", "/financeiro/marketplaces", "/financeiro/dre", "/operacoes/lisalog",
  "/tarefas", "/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico", "/widget",
  "/configuracoes", "/configuracoes?tab=geral", "/configuracoes?tab=organizacao-acessos", "/configuracoes?tab=auditoria", "/technical", "/marketing", "/compras", "/compras/gestao",
  "/compras/catalogo", "/compras/fabricas", "/compras/impostos", "/compras/pesquisa-importacao",
  "/compras/planejamento", "/vendas/planejamento", "/operacoes/assistencia",
] as const;

export function filterBetaNavigation(groups: NavigationGroup[]): NavigationGroup[] {
  const filterItem = (item: NavigationItem): NavigationItem | null => {
    if (item.children?.length) {
      const children = item.children.map(filterItem).filter(Boolean) as NavigationItem[];
      return children.length ? { ...item, children } : null;
    }
    return item.href && BETA_ALLOWED_ROUTES.includes(item.href as (typeof BETA_ALLOWED_ROUTES)[number]) ? item : null;
  };

  return groups
    .map((group) => ({ ...group, items: group.items.map(filterItem).filter(Boolean) as NavigationItem[] }))
    .filter((group) => group.items.length > 0);
}

/** Convert the desktop tree into the grouped flat list used by the mobile drawer. */
export function toMobileNavigation(groups: NavigationGroup[]): NavigationGroup[] {
  return groups.flatMap((group) => {
    const hasNestedItems = group.items.some((item) => item.children?.length);
    if (!hasNestedItems) return [group];

    return group.items
      .map((item) => ({
        category: item.children?.length ? item.label : group.category,
        items: item.children?.length ? item.children : item.href ? [item] : [],
      }))
      .filter((section) => section.items.length > 0);
  });
}

/** Flatten the canonical tree for search, favorites and other navigation surfaces. */
export function flattenNavigationItems(groups: NavigationGroup[]): NavigationItem[] {
  const leaves: NavigationItem[] = [];

  const visit = (items: NavigationItem[]) => {
    items.forEach((item) => {
      if (item.children?.length) visit(item.children);
      else if (item.href) leaves.push(item);
    });
  };

  groups.forEach((group) => visit(group.items));
  return leaves;
}
