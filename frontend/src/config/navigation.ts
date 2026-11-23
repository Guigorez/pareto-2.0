import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Calculator,
  Columns3,
  Container,
  Factory,
  FileSpreadsheet,
  Landmark,
  ListTodo,
  Mail,
  Megaphone,
  Package,
  PiggyBank,
  Receipt,
  Scale,
  Settings,
  Ship,
  SlidersHorizontal,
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
    // The empty category keeps the primary navigation as one cohesive vertical
    // stream while preserving collapsible sections on desktop and mobile.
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
            color: "text-indigo-500",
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
            color: "text-indigo-500",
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
            color: "text-sky-500",
          },
        ],
      },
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
      {
        label: "Operações & Logística",
        href: "/operacoes/inventario",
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
            id: "nav_correios",
            label: "Correios & Pré-Postagem",
            href: "/operacoes/correios",
            icon: Mail,
            permission: PERMISSIONS.PAGE_FINANCE_LISALOG,
            description: "Pré-postagens, logística reversa, rótulos PDF e rastreio Correios",
            synonyms: ["correios", "pre-postagem", "prepostagem", "etiqueta", "reversa", "pac", "sedex", "rastreio"],
            color: "text-amber-500",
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
            description: "Demonstrativo de resultado, balanço por SKU e fluxo operacional",
            synonyms: ["dre", "resultado", "exercicio", "lucro", "ebitda", "margem", "demonstrativo", "difal"],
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
            color: "text-zinc-500",
          },
          {
            id: "nav_settings",
            label: "Configurações gerais",
            href: "/configuracoes?tab=geral",
            icon: Settings,
            permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
            description: "Parâmetros gerais da organização",
            synonyms: ["configurações", "settings", "ajustes", "empresa"],
            color: "text-zinc-500",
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
  "/tarefas", "/tarefas/meu-dia", "/tarefas/calendario",
  "/configuracoes", "/configuracoes?tab=geral", "/configuracoes?tab=organizacao-acessos", "/marketing", "/compras", "/compras/gestao",
  "/compras/catalogo", "/compras/fabricas", "/compras/impostos", "/compras/pesquisa-importacao",
  "/compras/planejamento", "/vendas/planejamento", "/operacoes/assistencia", "/operacoes/correios",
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
  const sections = groups.flatMap((group) => {
    const hasNestedItems = group.items.some((item) => item.children?.length);
    if (!hasNestedItems) return [group];

    return group.items
      .map((item) => ({
        category: item.children?.length ? item.label : group.category,
        items: item.children?.length ? item.children : item.href ? [item] : [],
      }))
      .filter((section) => section.items.length > 0);
  });

  // Merge consecutive uncategorized sections (such as consecutive direct links)
  // so the mobile drawer keeps tight vertical rhythm without empty gaps.
  return sections.reduce<NavigationGroup[]>((acc, section) => {
    const prev = acc[acc.length - 1];
    if (prev && prev.category === "" && section.category === "") {
      prev.items = [...prev.items, ...section.items];
    } else {
      acc.push({ ...section, items: [...section.items] });
    }
    return acc;
  }, []);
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

type SearchParamsReader = {
  get(name: string): string | null;
} | null | undefined;

function matchesPathPrefix(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Canonical active-route matcher shared between desktop sidebar, mobile drawer, and header breadcrumbs. */
export function isNavigationHrefActive(
  href: string,
  pathname: string,
  searchParams?: SearchParamsReader,
): boolean {
  if (href.startsWith("/configuracoes?tab=")) {
    const tab = href.split("?tab=")[1];
    const activeTab = searchParams?.get("tab");
    return pathname === "/configuracoes" && activeTab === tab;
  }

  if (href === "/home") return pathname === "/" || matchesPathPrefix(pathname, "/home");

  if (href === "/vendas/planejamento") return matchesPathPrefix(pathname, "/vendas/planejamento");
  if (href === "/marketing") return matchesPathPrefix(pathname, "/marketing");

  if (href === "/vendas") {
    // Marketplace and Estrategia keep Comercial active as legacy aliases, while
    // legacy logistics routes under /vendas/* are routed to Operações & Logística.
    const salesSiblings = [
      "/vendas/luneta",
      "/vendas/viabilidade-margem",
      "/vendas/planejamento",
      "/vendas/inventario",
      "/vendas/lisalog",
      "/vendas/assistencia",
    ];
    return pathname === "/vendas" || (pathname.startsWith("/vendas/") && !salesSiblings.some((s) => matchesPathPrefix(pathname, s)));
  }

  if (href === "/operacoes/inventario") {
    return (
      pathname === "/operacoes" ||
      matchesPathPrefix(pathname, "/operacoes/inventario") ||
      matchesPathPrefix(pathname, "/vendas/inventario")
    );
  }

  if (href === "/operacoes/lisalog") {
    return matchesPathPrefix(pathname, "/operacoes/lisalog") || matchesPathPrefix(pathname, "/vendas/lisalog");
  }

  if (href === "/operacoes/assistencia") {
    return matchesPathPrefix(pathname, "/operacoes/assistencia") || matchesPathPrefix(pathname, "/vendas/assistencia");
  }

  if (href === "/operacoes/correios") {
    return matchesPathPrefix(pathname, "/operacoes/correios");
  }

  if (href === "/operacoes") {
    const operationsSiblings = ["/operacoes/inventario", "/operacoes/lisalog", "/operacoes/correios", "/operacoes/assistencia"];
    return pathname === "/operacoes" || (pathname.startsWith("/operacoes/") && !operationsSiblings.some((s) => matchesPathPrefix(pathname, s)));
  }

  if (href === "/compras") {
    const purchasesSiblings = [
      "/compras/pesquisa-importacao",
      "/compras/fabricas",
      "/compras/catalogo",
      "/compras/impostos",
    ];
    return pathname === "/compras" || (pathname.startsWith("/compras/") && !purchasesSiblings.some((s) => matchesPathPrefix(pathname, s)));
  }

  if (href === "/compras/catalogo") {
    // /compras/impostos remains a compatibility URL for Produtos & Catálogo.
    return matchesPathPrefix(pathname, "/compras/catalogo") || matchesPathPrefix(pathname, "/compras/impostos");
  }

  if (href === "/compras/fabricas") {
    return matchesPathPrefix(pathname, "/compras/fabricas");
  }

  if (href === "/financeiro") {
    const financeSiblings = ["/financeiro/lancamentos", "/financeiro/marketplaces"];
    return pathname === "/financeiro" || (pathname.startsWith("/financeiro/") && !financeSiblings.some((s) => matchesPathPrefix(pathname, s)));
  }

  if (href === "/tarefas") {
    const taskSiblings = ["/tarefas/meu-dia", "/tarefas/calendario"];
    return pathname === "/tarefas" || (pathname.startsWith("/tarefas/") && !taskSiblings.some((s) => matchesPathPrefix(pathname, s)));
  }

  return matchesPathPrefix(pathname, href);
}

export type ActiveNavigationBreadcrumb = {
  section?: string;
  sectionHref?: string;
  label: string;
  href: string;
};

const SETTINGS_EXTRA_TAB_BREADCRUMBS: Record<string, ActiveNavigationBreadcrumb> = {
  perfil: {
    section: "Configurações",
    sectionHref: "/configuracoes?tab=geral",
    label: "Meu Perfil",
    href: "/configuracoes?tab=perfil",
  },
  financeiro: {
    section: "Configurações",
    sectionHref: "/configuracoes?tab=geral",
    label: "Taxas & Marketplaces",
    href: "/configuracoes?tab=financeiro",
  },
  importacao: {
    section: "Configurações",
    sectionHref: "/configuracoes?tab=geral",
    label: "Importação & CBM",
    href: "/configuracoes?tab=importacao",
  },
  modulos: {
    section: "Configurações",
    sectionHref: "/configuracoes?tab=geral",
    label: "Módulos do ERP",
    href: "/configuracoes?tab=modulos",
  },
};

/** Resolve the current section & page label from the canonical navigation tree. */
export function findActiveNavigationBreadcrumb(
  groups: NavigationGroup[],
  pathname: string,
  searchParams?: SearchParamsReader,
): ActiveNavigationBreadcrumb | null {
  for (const group of groups) {
    for (const item of group.items) {
      if (item.children?.length) {
        const matchedChild = item.children.find(
          (child) => child.href && isNavigationHrefActive(child.href, pathname, searchParams),
        );
        if (matchedChild?.href) {
          return {
            section: item.label,
            sectionHref: item.href,
            label: matchedChild.label,
            href: matchedChild.href,
          };
        }
      } else if (item.href && isNavigationHrefActive(item.href, pathname, searchParams)) {
        return {
          label: item.label,
          href: item.href,
        };
      }
    }
  }

  if (pathname === "/configuracoes") {
    const activeTab = searchParams?.get("tab") || "perfil";
    return SETTINGS_EXTRA_TAB_BREADCRUMBS[activeTab] ?? SETTINGS_EXTRA_TAB_BREADCRUMBS.perfil;
  }

  return null;
}
