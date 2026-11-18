"use client";

import { BareButton } from "@/components/ui/button"
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ChevronRight,
  Moon,
  PanelLeft,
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

const IS_BETA = process.env.NEXT_PUBLIC_BETA_MODE === "true";

export function Header() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isCollapsed, toggleSidebar, setMobileOpen } = useSidebar();
  const { open: openCommandPalette } = useCommandPalette();
  const { activeCompany } = useUserContext();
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
      className={cn(
        "sticky top-0 z-30 h-14 min-h-14 w-full shrink-0 rounded-t-[inherit] px-3 sm:px-5 flex items-center justify-between border-b border-black/[0.08] dark:border-white/[0.08] transition-[background-color,box-shadow] duration-200 pt-[env(safe-area-inset-top)]",
        isScrolled
          ? "bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md"
          : "bg-white dark:bg-[#09090b]",
      )}
    >
      {/* Left side: Expand Trigger (when collapsed/mobile) + MoleUI Breadcrumb */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        {/* Desktop Expand Button (shown when sidebar is collapsed) */}
        {showDesktopExpand && (
          <BareButton
            type="button"
            onClick={toggleSidebar}
            className="hidden md:flex h-7 w-7 items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
            title="Expandir menu lateral"
            aria-label="Expandir menu lateral"
          >
            <PanelLeftOpen className="size-4 stroke-[1.6]" />
          </BareButton>
        )}

        {/* Mobile Drawer Toggle */}
        <BareButton
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          aria-label="Abrir menu"
        >
          <PanelLeft className="size-4 stroke-[1.6]" />
        </BareButton>

        {/* Contextual MoleUI Breadcrumb */}
        <nav aria-label="Navegação estrutural" className="flex items-center gap-1.5 min-w-0">
          <Link
            href="/vendas"
            className="hidden sm:inline text-[13px] font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors truncate max-w-[150px]"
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
                      className="hidden lg:inline text-[13px] font-normal text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 transition-colors truncate max-w-[170px]"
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
              <span className="text-[13px] font-medium text-zinc-950 dark:text-zinc-50 truncate max-w-[160px] sm:max-w-[280px]">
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
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <div className="hidden md:block">
          <MarketSourcingHeaderTicker />
        </div>

        <OnlineUsersPresence />

        <div
          className="h-3.5 w-px bg-black/[0.08] dark:bg-white/[0.08] mx-0.5"
          aria-hidden="true"
        />

        <BareButton
          type="button"
          onClick={openCommandPalette}
          className="flex md:hidden h-9 w-9 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          title="Abrir busca rápida"
          aria-label="Abrir busca rápida"
        >
          <Search className="size-4 stroke-[1.6]" />
        </BareButton>

        <BareButton
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="flex h-9 w-9 md:h-8 md:w-8 items-center justify-center rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-black/[0.05] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          title="Alternar entre tema claro e escuro"
          aria-label="Alternar entre tema claro e escuro"
        >
          <Sun className="hidden size-4 stroke-[1.6] dark:block" />
          <Moon className="block size-4 stroke-[1.6] dark:hidden" />
        </BareButton>

        <NotificationMenu />

        {/* User Profile Menu fallback for Mobile */}
        <div className="flex md:hidden items-center">
          <UserAccountMenu variant="header" />
        </div>
      </div>
    </header>
  );
}
