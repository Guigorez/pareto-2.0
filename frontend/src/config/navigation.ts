import type { LucideIcon } from "lucide-react";
import {
  AppWindow,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Calculator,
  Columns3,
  Container,
  History,
  Home,
  Landmark,
  ListTodo,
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
  Wrench,
} from "lucide-react";
import { PERMISSIONS, type PermissionResource } from "@/config/permissions";

export type NavigationItem = {
  label: string;
  href?: string;
  icon?: LucideIcon;
  permission?: PermissionResource;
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
      { label: "Home", href: "/home", icon: Home, permission: PERMISSIONS.PAGE_HOME },
    ],
  },
  {
    category: "Menu",
    items: [
      {
        label: "Tarefas",
        href: "/tarefas",
        icon: Columns3,
        permission: PERMISSIONS.PAGE_TASKS,
        children: [
          { label: "Kanban", href: "/tarefas", icon: Columns3, permission: PERMISSIONS.PAGE_TASKS },
          { label: "To Do / Meu dia", href: "/tarefas/meu-dia", icon: ListTodo, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Calendário", href: "/tarefas/calendario", icon: CalendarDays, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Histórico", href: "/tarefas/historico", icon: History, permission: PERMISSIONS.PAGE_TASKS },
          { label: "Widget", href: "/widget", icon: AppWindow, permission: PERMISSIONS.PAGE_TASKS },
        ],
      },
      {
        label: "Vendas",
        icon: TrendingUp,
        permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
        children: [
          { label: "Dashboard de Vendas", href: "/vendas", icon: BarChart3, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
          { label: "Marketplace", href: "/vendas/marketplace", icon: Store, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
          { label: "Estoque Físico", href: "/vendas/inventario", icon: Package, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
          { label: "Luneta", href: "/vendas/luneta", icon: SlidersHorizontal, permission: PERMISSIONS.PAGE_SALES_GOALS },
          { label: "Viabilidade de Margem", href: "/vendas/viabilidade-margem", icon: Calculator, permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL },
          { label: "Planejamento (S&OP)", href: "/vendas/planejamento", icon: CalendarRange, permission: PERMISSIONS.PAGE_SALES_SOP },
          { label: "Expedição", href: "/vendas/lisalog", icon: Truck, permission: PERMISSIONS.PAGE_FINANCE_LISALOG },
        ],
      },
      {
        label: "Pós-Venda",
        icon: Wrench,
        permission: PERMISSIONS.PAGE_SALES_INVENTORY,
        children: [
          { label: "Assistência Técnica", href: "/vendas/assistencia", icon: Wrench, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
        ],
      },
      {
        label: "Marketing",
        icon: Megaphone,
        permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD,
        children: [
          { label: "Dashboard (Ads & Promos)", href: "/marketing", icon: CalendarDays, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
        ],
      },
      {
        label: "Importação",
        icon: Ship,
        permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
        children: [
          { label: "Gestão de Contêineres", href: "/compras", icon: Container, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Catálogos & Sourcing", href: "/compras/catalogo", icon: Package, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Fábricas", href: "/compras/fabricas", icon: Landmark, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Tributos & NCMs", href: "/compras/impostos", icon: Receipt, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Viabilidade de Importação", href: "/compras/pesquisa-importacao", icon: Scale, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
          { label: "Planejamento", href: "/compras/planejamento", icon: CalendarRange, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
        ],
      },
      {
        label: "Financeiro & Gestão",
        icon: Landmark,
        permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD,
        children: [
          { label: "Posição Consolidada", href: "/financeiro", icon: PiggyBank, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
          { label: "Lançamentos", href: "/financeiro/lancamentos", icon: Receipt, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
          { label: "Conciliação de Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
        ],
      },
      {
        label: "Sistema",
        icon: Settings,
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
        children: [
          { label: "Configuração", href: "/configuracoes", icon: Settings, permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS },
          { label: "Auditoria", href: "/configuracoes?tab=auditoria", icon: History, permission: PERMISSIONS.PAGE_SYSTEM_AUDIT },
        ],
      },
    ],
  },
];

export const BETA_ALLOWED_ROUTES = [
  "/home", "/vendas", "/vendas/marketplace", "/vendas/estrategia", "/vendas/luneta",
  "/vendas/viabilidade-margem", "/vendas/inventario", "/financeiro", "/financeiro/relatorios",
  "/financeiro/lancamentos", "/financeiro/marketplaces", "/vendas/lisalog",
  "/tarefas", "/tarefas/meu-dia", "/tarefas/calendario", "/tarefas/historico", "/widget",
  "/configuracoes", "/configuracoes?tab=auditoria", "/marketing", "/compras", "/compras/gestao",
  "/compras/catalogo", "/compras/fabricas", "/compras/impostos", "/compras/pesquisa-importacao",
  "/compras/planejamento", "/vendas/planejamento", "/vendas/assistencia",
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
    if (group.category !== "Menu") return [group];
    return group.items.map((item) => ({
      category: item.children?.length ? item.label : group.category,
      items: item.children?.length ? item.children : [item],
    }));
  });
}
