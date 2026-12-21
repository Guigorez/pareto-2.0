import { flattenNavigationItems, isNavigationHrefActive, type NavigationGroup } from "@/config/navigation";

/** Workspaces with dedicated mobile controls in addition to the desktop rail. */
export function mobileWorkspaceLinks(groups: NavigationGroup[]) {
  const ids = new Set(["nav_home", "nav_inbox", "nav_collaboration"]);
  return flattenNavigationItems(groups, { includeDesktopOnly: true })
    .filter(item => item.desktopOnly && item.id && ids.has(item.id))
    .map(item => item.id === "nav_collaboration" ? { ...item, label: "Canais" } : item);
}

const menuPrefixes = ["/compras", "/operacoes", "/marketing", "/configuracoes", "/vendas/inventario", "/vendas/lisalog"];
const commercialPrefixes = ["/vendas/luneta", "/vendas/viabilidade-margem"];
const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function resolveMobileTab(pathname: string, menuOpen = false): "home" | "commercial" | "work" | "finance" | "menu" {
  if (menuOpen || menuPrefixes.some((prefix) => matches(pathname, prefix))) return "menu";
  if (isNavigationHrefActive("/home", pathname)) return "home";
  if (matches(pathname, "/tarefas")) return "work";
  if (matches(pathname, "/financeiro")) return "finance";
  if (isNavigationHrefActive("/vendas", pathname) || commercialPrefixes.some((prefix) => matches(pathname, prefix))) return "commercial";
  return "menu";
}

export function isMobileSectionActive(group: NavigationGroup, pathname: string, searchParams?: { get(name: string): string | null } | null): boolean {
  return group.items.some((item) => Boolean(item.href && (isNavigationHrefActive(item.href, pathname, searchParams) || (item.href.includes("?") && item.href.split("?")[0] === pathname))));
}
