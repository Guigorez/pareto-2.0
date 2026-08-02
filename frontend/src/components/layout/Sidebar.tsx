"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { useState, useEffect, useMemo } from "react";
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
  SideNavCollapseButton,
} from '@astryxdesign/core/SideNav';
import { ListItem } from '@astryxdesign/core/List';
import { NavIcon } from '@astryxdesign/core/NavIcon';
import { Avatar } from '@astryxdesign/core/Avatar';
import {
  Home,
  CheckSquare,
  TrendingUp,
  Boxes,
  LineChart,
  Warehouse,
  Telescope,
  Calculator,
  Compass,
  Package,
  Wrench,
  LayoutDashboard,
  Megaphone,
  Ship,
  Factory,
  Search,
  ArrowRightLeft,
  Presentation,
  Store,
  Settings,
  HelpCircle,
  FlaskConical,
  BarChart3,
  PackageSearch,
  SlidersHorizontal,
  CalendarRange,
  Truck,
  CalendarDays,
  MousePointerClick,
  Sparkles,
  Container,
  Scale,
  Landmark,
  PiggyBank,
  Receipt,
  FileSpreadsheet,
  PieChart,
} from "lucide-react";
import { useSidebar } from "@/providers/SidebarProvider";
import { useUserContext } from "@/context/UserContext";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/config/permissions";
import { useSandbox } from "@/providers/SandboxProvider";

// ---------------------------------------------------------------------------
// Navigation data
// ---------------------------------------------------------------------------
const baseNavGroups = [
  {
    category: "",
    items: [
      { label: "Home", href: "/home", icon: "menu" as const, permission: PERMISSIONS.PAGE_HOME },
      { label: "Tarefas", href: "/tarefas", icon: "checkDouble" as const, permission: PERMISSIONS.PAGE_TASKS },
    ],
  },
  {
    category: "Menu",
    items: [
      {
        label: "Vendas",
        icon: "arrowUp" as const,
        permission: PERMISSIONS.PAGE_SALES_DASHBOARD,
        children: [
          { label: "Dashboard de Vendas", href: "/vendas", icon: BarChart3, permission: PERMISSIONS.PAGE_SALES_DASHBOARD },
          { label: "Raio-X do Produto", href: "/vendas/painel-produto", icon: PackageSearch, permission: PERMISSIONS.PAGE_SALES_PRODUCT_PANEL },
          { label: "Estoque Físico", href: "/vendas/inventario", icon: Package, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
          { label: "Luneta", href: "/vendas/luneta", icon: SlidersHorizontal, permission: PERMISSIONS.PAGE_SALES_GOALS },
          { label: "Viabilidade de Margem", href: "/vendas/viabilidade-margem", icon: Calculator, permission: PERMISSIONS.PAGE_SALES_QUICK_GOAL },
          { label: "Planejamento (S&OP)", href: "/vendas/planejamento", icon: CalendarRange, permission: PERMISSIONS.PAGE_SALES_SOP },
          { label: "Expedição", href: "/vendas/lisalog", icon: Truck, permission: PERMISSIONS.PAGE_FINANCE_LISALOG },
        ],
      },
      {
        label: "Pós-Venda",
        icon: "wrench" as const,
        permission: PERMISSIONS.PAGE_SALES_INVENTORY,
        children: [
          { label: "Assistência Técnica", href: "/vendas/assistencia", icon: "wrench" as const, permission: PERMISSIONS.PAGE_SALES_INVENTORY },
        ],
      },
      {
        label: "Marketing",
        icon: Megaphone,
        permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD,
        children: [
          { label: "Calendário Promocional", href: "/marketing", icon: CalendarDays, permission: PERMISSIONS.PAGE_MARKETING_DASHBOARD },
          { label: "Performance de Ads", href: "/marketing/ads", icon: MousePointerClick, permission: PERMISSIONS.PAGE_MARKETING_ADS },
          { label: "Guilhermina AI", href: "/marketing/guilhermina", icon: Sparkles, permission: PERMISSIONS.PAGE_MARKETING_ADS },
        ],
      },
      {
        label: "Importação",
        icon: Ship,
        permission: PERMISSIONS.PAGE_PURCHASES_IMPORT,
        children: [
          { label: "Gestão de Contêineres", href: "/compras", icon: Container, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
          { label: "Viabilidade de Importação", href: "/compras/pesquisa-importacao", icon: Scale, permission: PERMISSIONS.PAGE_PURCHASES_QUICK },
          { label: "Catálogo de Fábricas", href: "/compras/fabricas", icon: Factory, permission: PERMISSIONS.PAGE_PURCHASES_IMPORT },
        ],
      },
      {
        label: "Financeiro & Gestão",
        icon: Landmark,
        permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD,
        children: [
          { label: "Posição Consolidada", href: "/financeiro", icon: PiggyBank, permission: PERMISSIONS.PAGE_FINANCE_DASHBOARD },
          { label: "Lançamentos", href: "/financeiro/lancamentos", icon: Receipt, permission: PERMISSIONS.PAGE_FINANCE_POSTINGS },
          { label: "DRE Analítico", href: "/financeiro/dre", icon: FileSpreadsheet, permission: PERMISSIONS.PAGE_FINANCE_DRE },
          { label: "DRE Gráfico", href: "/reuniao", icon: PieChart, permission: PERMISSIONS.PAGE_FINANCE_MEETING },
          { label: "Conciliação de Marketplaces", href: "/financeiro/marketplaces", icon: Store, permission: PERMISSIONS.PAGE_FINANCE_MARKETPLACE },
        ],
      },
      {
        label: "Sistema",
        icon: "wrench" as const,
        permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS,
        children: [
          { label: "Configuração", href: "/configuracoes", icon: "wrench" as const, permission: PERMISSIONS.PAGE_SYSTEM_SETTINGS },
          { label: "Suporte", href: "/suporte", icon: "info" as const, permission: PERMISSIONS.PAGE_SYSTEM_SUPPORT },
        ],
      },
    ],
  },
];

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";
const BETA_ALLOWED_ROUTES = [
  "/home", "/vendas", "/vendas/produtos", "/vendas/painel-produto", "/vendas/estrategia", "/vendas/luneta",
  "/vendas/viabilidade-margem", "/vendas/inventario", "/financeiro", "/financeiro/relatorios",
  "/financeiro/dre", "/financeiro/lancamentos", "/financeiro/marketplaces",
  "/vendas/lisalog", "/reuniao", "/tarefas", "/configuracoes", "/suporte",
  "/marketing", "/marketing/ads", "/marketing/guilhermina", "/compras", "/compras/gestao",
  "/compras/pesquisa-importacao", "/compras/fabricas", "/vendas/planejamento",
  "/vendas/assistencia",
];

const filterBetaItem = (item: any): any => {
  if (item.children && item.children.length > 0) {
    const validChildren = item.children.map(filterBetaItem).filter(Boolean);
    if (validChildren.length === 0) return null;
    return { ...item, children: validChildren };
  }
  if (item.href && !BETA_ALLOWED_ROUTES.includes(item.href)) {
    return null;
  }
  return item;
};

// Helper to resolve company logo
const getCompanyLogo = (slugOrName?: string) => {
  const name = slugOrName?.toLowerCase() || '';
  if (name.includes('animo')) return '/animoshop-logo.png';
  if (name.includes('novoon')) return '/novooon-logo.png';
  return '/novooon-logo.png';
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function Sidebar() {
  const pathname = usePathname();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { currentUser, logout, companies, activeCompany, handleCompanySwitch } = useUserContext();
  const { hasPermission } = useRBAC();
  const { isSandbox, toggleSandbox } = useSandbox();

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // ---- RBAC filtering (recursive for children) ----
  const filterRbacItem = (item: any): any => {
    if (item.children && item.children.length > 0) {
      const validChildren = item.children.map(filterRbacItem).filter(Boolean);
      if (validChildren.length === 0) return null;
      return { ...item, children: validChildren };
    }
    if (item.permission && !hasPermission(item.permission as any)) {
      return null;
    }
    return item;
  };

  const navGroups = useMemo(() => {
    return baseNavGroups
      .map((group: any) => {
        const filteredItems = group.items
          .map((item: any) => (IS_BETA ? filterBetaItem(item) : item))
          .filter(Boolean);
        if (filteredItems.length === 0) return null;
        return { ...group, items: filteredItems };
      })
      .filter(Boolean) as typeof baseNavGroups;
  }, []);

  const permittedGroups = useMemo(() => {
    return navGroups
      .map((group: any) => {
        const allowedItems = group.items.map(filterRbacItem).filter(Boolean);
        if (allowedItems.length === 0) return null;
        return { ...group, items: allowedItems };
      })
      .filter(Boolean) as typeof baseNavGroups;
  }, [navGroups, hasPermission]);

  // ---- Active route detection ----
  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/" || pathname === "/home";

    if (href === "/vendas") {
      const siblings = ["/vendas/luneta", "/vendas/viabilidade-margem", "/vendas/produtos", "/vendas/inventario", "/vendas/planejamento", "/vendas/painel-produto", "/vendas/lisalog", "/vendas/assistencia"];
      return pathname === "/vendas" || (pathname.startsWith("/vendas") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/marketing") {
      const siblings = ["/marketing/ads", "/marketing/guilhermina"];
      return pathname === "/marketing" || (pathname.startsWith("/marketing") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/compras") {
      const siblings = ["/compras/pesquisa-importacao", "/compras/fabricas"];
      return pathname === "/compras" || (pathname.startsWith("/compras") && !siblings.some(s => pathname.startsWith(s)));
    }

    if (href === "/financeiro") {
      const siblings = ["/financeiro/dre", "/financeiro/lancamentos", "/financeiro/marketplaces"];
      return pathname === "/financeiro" || (pathname.startsWith("/financeiro") && !siblings.some(s => pathname.startsWith(s)));
    }

    return pathname.startsWith(href);
  };

  if (!mounted) return null;

  // ---- Render ----
  return (
    <aside className="sticky top-0 h-screen shrink-0 z-30 hidden md:block">
      <SideNav
        collapsible={{
          isCollapsed,
          onCollapsedChange: toggleSidebar,
          hasButton: false,
        }}
        header={
          <div style={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 4, marginTop: 0 }}>
            {/* Linha Superior: Nome do Sistema e Botão de Collapse */}
            <div className="flex items-center justify-between h-11 w-full pr-2">
              {!isCollapsed && (
                <span className="text-sm font-medium text-slate-900 dark:text-[#ededed] whitespace-nowrap">
                  Pareto 2.0
                </span>
              )}
              <SideNavCollapseButton />
            </div>

            {/* Linha Inferior: Seletor de Empresa Ativa com Ícone */}
            <div style={{ paddingLeft: 0, paddingRight: isCollapsed ? 0 : 8 }}>
              <SideNavHeading
                icon={
                  <div style={{ marginLeft: isCollapsed ? 0 : -6, transform: 'scale(0.9)', transformOrigin: 'center center', display: 'inline-flex', alignItems: 'center', marginTop: -2 }}>
                    <Avatar
                      src={getCompanyLogo(activeCompany?.slug || activeCompany?.name)}
                      alt={activeCompany?.name || "Empresa"}
                      size="small"
                    />
                  </div>
                }
                heading={activeCompany ? (activeCompany.trading_name || activeCompany.name) : "Organização"}
                menu={
                  <>
                    {companies?.map((company) => (
                      <ListItem
                        key={company.id}
                        label={company.trading_name || company.name}
                        startContent={
                          <Avatar
                            src={getCompanyLogo(company.slug || company.name)}
                            alt={company.name}
                            size="xsmall"
                          />
                        }
                        onClick={() => handleCompanySwitch(company.slug)}
                      />
                    ))}
                  </>
                }
              />
            </div>
          </div>
        }
        footer={
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, width: '100%' }}>
            {/* Sandbox Toggle */}
            <div
              onClick={toggleSandbox}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: isCollapsed ? '6px 0' : '6px 8px',
                cursor: 'pointer',
                borderRadius: 6,
                marginBottom: 4,
                justifyContent: isCollapsed ? 'center' : 'flex-start',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.04)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              title="Modo Teste (Sandbox)"
            >
              <div style={{ position: 'relative', display: 'inline-flex' }}>
                <FlaskConical
                  size={16}
                  style={{
                    color: isSandbox ? '#16a34a' : '#94a3b8',
                    transition: 'color 0.2s',
                  }}
                />
                {isSandbox && (
                  <div
                    style={{
                      position: 'absolute',
                      top: -2,
                      right: -2,
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#22c55e',
                      border: '1.5px solid white',
                    }}
                  />
                )}
              </div>
              {!isCollapsed && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                  <span style={{
                    fontSize: 12,
                    fontWeight: 500,
                    color: isSandbox ? '#16a34a' : '#64748b',
                    whiteSpace: 'nowrap',
                    transition: 'color 0.2s',
                  }}>
                    Modo Teste
                  </span>
                  <div
                    style={{
                      width: 28,
                      height: 16,
                      borderRadius: 8,
                      background: isSandbox ? '#22c55e' : '#cbd5e1',
                      position: 'relative',
                      transition: 'background 0.2s',
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        background: 'white',
                        position: 'absolute',
                        top: 2,
                        left: isSandbox ? 14 : 2,
                        transition: 'left 0.2s',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* User */}
            <SideNavItem
              label={currentUser?.nickname || currentUser?.name?.split(' ')[0] || 'Usuário'}
              icon={(props: ComponentProps<'svg'>) => (
                <Avatar
                  src={currentUser?.avatar}
                  name={currentUser?.name || 'U'}
                  size="xsmall"
                />
              )}
              onClick={logout}
            />
          </div>
        }
      >
        {/* Navigation sections */}
        {permittedGroups.map((group: any, index: number) => (
          <SideNavSection
            key={index}
            title={group.category || " "}
            isHeaderHidden={!group.category}
          >
            {group.items.map((item: any) => {
              const hasChildren = item.children && item.children.length > 0;
              const isChildActive = hasChildren && item.children.some((c: any) => isActive(c.href));
              const isSelfActive = item.href ? isActive(item.href) : false;

              if (hasChildren) {
                return (
                  <SideNavItem
                    key={item.label}
                    label={item.label}
                    icon={item.icon}
                    isSelected={false}
                    collapsible={{ defaultIsCollapsed: !isChildActive }}
                  >
                    {item.children.map((child: any) => (
                      <div key={child.href} className="pl-4">
                        <SideNavItem
                          label={child.label}
                          icon={child.icon}
                          href={child.href}
                          isSelected={isActive(child.href)}
                          as={Link}
                        />
                      </div>
                    ))}
                  </SideNavItem>
                );
              }

              return (
                <SideNavItem
                  key={item.href || item.label}
                  label={item.label}
                  icon={item.icon}
                  href={item.href}
                  isSelected={isSelfActive}
                  as={Link}
                />
              );
            })}
          </SideNavSection>
        ))}
      </SideNav>
    </aside>
  );
}

