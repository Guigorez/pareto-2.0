"use client";

import { BareButton } from "@/components/ui/button"
import { useState, useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ChevronRight,
  Inbox,
  Moon,
  PanelLeftOpen,
  Search,
  Sun,
} from "lucide-react";

import { useSidebar } from "@/providers/SidebarProvider";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useUserContext } from "@/context/UserContext";
import {
  NAVIGATION_GROUPS,
  filterBetaNavigation,
  findActiveNavigationBreadcrumb,
} from "@/config/navigation";
import { cn } from "@/lib/utils";
import { NotificationMenu } from "./NotificationMenu";
import { MarketSourcingHeaderTicker } from "./MarketSourcingHeaderTicker";
import { OnlineUsersPresence } from "./OnlineUsersPresence";
import { UserAccountMenu } from "./UserAccountMenu";
import { AuroraBrand } from "@/components/aurora/AuroraBrand";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useRBAC } from "@/hooks/useRBAC";
import { PERMISSIONS } from "@/config/permissions";
import { buildTarefasHref } from "@/app/tarefas/tarefas-url";
import { useAuroraWorkspace } from "@/features/aurora-work/use-aurora-work";
import styles from "./mobile-shell.module.css";

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

function MobileInbox() {
  const { channels } = useAuroraWorkspace();
  const unread = channels.reduce((total, channel) => total + channel.unreadCount, 0);
  return (
    <Link
      href={buildTarefasHref({ tab: "entrada" })}
      className={cn(
        styles.inbox,
        "transition-transform duration-150 ease-[var(--aurora-ease)] motion-safe:active:scale-90 motion-reduce:transition-none"
      )}
      aria-label={unread ? `Caixa de entrada, ${unread} nos canais sem ler` : "Caixa de entrada"}
    >
      <Inbox aria-hidden="true" />
      {unread > 0 && <span className={styles.count}>{unread > 99 ? "99+" : unread}</span>}
    </Link>
  );
}

export function Header({ desktopTabs, windowControls }: { desktopTabs?: ReactNode; windowControls?: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isCollapsed, toggleSidebar } = useSidebar();
  const { open: openCommandPalette } = useCommandPalette();
  const { activeCompany, activeCompanySlug } = useUserContext();
  const mobile = useMediaQuery("(max-width: 767px)");
  const { hasPermission } = useRBAC();
  const { resolvedTheme, setTheme } = useTheme();
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 6);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const breadcrumb = useMemo(() => {
    const groups = IS_BETA ? filterBetaNavigation(NAVIGATION_GROUPS) : NAVIGATION_GROUPS;
    return findActiveNavigationBreadcrumb(groups, pathname, searchParams);
  }, [pathname, searchParams]);

  const showDesktopExpand = isCollapsed;
  const activeCompanyName = activeCompany
    ? activeCompany.trading_name || activeCompany.name || "Pareto"
    : "Pareto";

  return (
    <header
      data-tauri-drag-region={desktopTabs ? "" : undefined}
      className={cn(
        styles.topBar,
        "sticky top-0 z-30 min-h-[calc(3.5rem+env(safe-area-inset-top))] md:h-14 md:min-h-14 w-full shrink-0 rounded-t-[inherit] px-3 sm:px-5 flex items-center justify-between border-b border-black/[0.08] dark:border-white/[0.08] transition-[background-color,box-shadow,border-color,backdrop-filter] duration-300 ease-[var(--aurora-ease)] motion-reduce:transition-none pt-[env(safe-area-inset-top)]",
        isScrolled
          ? "bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md shadow-[0_1px_0_0_rgba(0,0,0,0.04),0_10px_28px_-18px_rgba(0,0,0,0.22)] dark:shadow-[0_1px_0_0_rgba(255,255,255,0.04),0_10px_28px_-18px_rgba(0,0,0,0.65)]"
          : "bg-white dark:bg-[#09090b] shadow-none",
      )}
    >
      <Link
        href="/home"
        className={cn(
          styles.brand,
          "transition-[opacity,transform] duration-200 ease-[var(--aurora-ease)] motion-safe:hover:opacity-90 motion-safe:active:scale-[0.98] motion-reduce:transition-none"
        )}
        aria-label="Pareto · Início"
      >
        <AuroraBrand product="aurora" surface="dark" height={21} decorative />
      </Link>
      <div className="hidden md:flex flex-1 items-center gap-1.5 sm:gap-2 min-w-0 pr-2">
        {/* Desktop Expand Button (shown when sidebar is collapsed) */}
        {showDesktopExpand && (
          <BareButton
            type="button"
            onClick={toggleSidebar}
            className="group hidden md:flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-[color,background-color,transform] duration-200 ease-[var(--aurora-ease)] motion-safe:active:scale-90 motion-reduce:transition-none cursor-pointer shrink-0"
            title="Expandir menu lateral"
            aria-label="Expandir menu lateral"
          >
            <PanelLeftOpen className="size-4 stroke-[1.6] transition-transform duration-300 ease-[var(--aurora-ease)] motion-safe:group-hover:scale-110 motion-safe:group-active:scale-95 motion-reduce:transform-none" />
          </BareButton>
        )}

        {desktopTabs && <div data-pareto-pane-tabs className="min-w-0 flex-1">{desktopTabs}</div>}
        <nav data-pareto-breadcrumb hidden={Boolean(desktopTabs)} aria-label="Navegação estrutural" className="flex items-center gap-1.5 min-w-0">
          <Link
            href="/vendas"
            className="hidden sm:inline text-[13px] font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors duration-200 ease-[var(--aurora-ease)] truncate max-w-[150px]"
          >
            {activeCompanyName}
          </Link>
          {breadcrumb && (
            <ChevronRight
              className="hidden sm:inline size-3.5 text-zinc-400 dark:text-zinc-600 shrink-0"
              aria-hidden="true"
            />
          )}

          {breadcrumb ? (
            <>
              {breadcrumb.section && breadcrumb.section !== breadcrumb.label && (
                <>
                  {breadcrumb.sectionHref ? (
                    <Link
                      href={breadcrumb.sectionHref}
                      className="hidden lg:inline text-[13px] font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors duration-200 ease-[var(--aurora-ease)] truncate max-w-[170px]"
                    >
                      {breadcrumb.section}
                    </Link>
                  ) : (
                    <span className="hidden lg:inline text-[13px] font-normal text-zinc-500 dark:text-zinc-400 truncate max-w-[170px]">
                      {breadcrumb.section}
                    </span>
                  )}
                  <ChevronRight
                    className="hidden lg:inline size-3.5 text-zinc-400 dark:text-zinc-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate max-w-[90px] sm:hidden">
                    {breadcrumb.section}
                  </span>
                  <ChevronRight
                    className="size-3 text-zinc-400 dark:text-zinc-600 shrink-0 sm:hidden"
                    aria-hidden="true"
                  />
                </>
              )}
              <span aria-current="page" className="text-[13px] font-medium text-zinc-950 dark:text-zinc-50 truncate min-w-0 sm:max-w-[280px]">
                {breadcrumb.label}
              </span>
            </>
          ) : (
            <span className="text-[13px] font-medium text-zinc-950 dark:text-zinc-50 truncate sm:hidden">
              {activeCompanyName}
            </span>
          )}
        </nav>
      </div>

      {/* Right side: Compact Indicators + Presence + Theme Toggle + Notifications */}
      <div className={cn(styles.topActions, "flex items-center gap-1 sm:gap-1.5 shrink-0")}>
        <div className="hidden md:block pareto-header-ticker">
          <MarketSourcingHeaderTicker />
        </div>

        <div className="hidden md:block"><OnlineUsersPresence /></div>

        <div
          className="hidden md:block h-3.5 w-px bg-black/[0.08] dark:bg-white/[0.08] mx-0.5"
          aria-hidden="true"
        />

        <BareButton
          type="button"
          onClick={openCommandPalette}
          className="group flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-[color,background-color,transform] duration-200 ease-[var(--aurora-ease)] motion-safe:active:scale-90 motion-reduce:transition-none cursor-pointer shrink-0"
          title="Abrir busca rápida"
          aria-label="Abrir busca rápida"
        >
          <Search className="size-4 stroke-[1.6] transition-transform duration-200 ease-[var(--aurora-ease)] motion-safe:group-active:scale-90 motion-reduce:transform-none" />
        </BareButton>

        <BareButton
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="group hidden md:flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-[color,background-color,transform] duration-200 ease-[var(--aurora-ease)] motion-safe:active:scale-90 motion-reduce:transition-none cursor-pointer shrink-0"
          title="Alternar entre tema claro e escuro"
          aria-label="Alternar entre tema claro e escuro"
        >
          <Sun className="hidden size-4 stroke-[1.6] dark:block transition-transform duration-300 ease-[var(--aurora-ease)] motion-safe:group-hover:rotate-[18deg] motion-safe:group-active:scale-90 motion-reduce:transform-none" />
          <Moon className="block size-4 stroke-[1.6] dark:hidden transition-transform duration-300 ease-[var(--aurora-ease)] motion-safe:group-hover:-rotate-12 motion-safe:group-active:scale-90 motion-reduce:transform-none" />
        </BareButton>

        {mobile && activeCompanySlug && hasPermission(PERMISSIONS.PAGE_TASKS) && <MobileInbox />}
        <NotificationMenu />

        {/* User Profile Menu fallback for Mobile */}
        <div className="flex md:hidden items-center">
          <UserAccountMenu variant="header" />
        </div>
      </div>
      {windowControls}
    </header>
  );
}
