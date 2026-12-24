"use client";

import { BareButton } from "@/components/ui/button"
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { useCommandPalette } from "@/providers/CommandPaletteProvider";
import { useSidebar } from "@/providers/SidebarProvider";
import { useSandbox } from "@/providers/SandboxProvider";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { GlobalFocusBar } from "@/features/work-management/global-focus-bar";
import { localDateKey } from "@/features/work-management/my-day-api";
import { useMyDay } from "@/features/work-management/use-my-day";
import { PERMISSIONS } from "@/config/permissions";
import { useRBAC } from "@/hooks/useRBAC";
import { Spinner } from "@/components/ui/spinner";
import { StartupCurtain } from "@/components/layout/StartupCurtain";

// The command palette is heavy and only needed after the user asks for it.
const CommandPalette = dynamic(
  () => import("@/components/CommandPalette").then((mod) => mod.CommandPalette),
  { ssr: false, loading: () => null },
);

export default function MainLayoutWrapper({
  children,
  desktopTabs,
  windowControls,
  commandPalette = true,
  showSidebar = true,
  desktopShell = false,
}: {
  children: React.ReactNode;
  desktopTabs?: React.ReactNode;
  windowControls?: React.ReactNode;
  commandPalette?: boolean;
  /** The desktop workspace renders one shared rail outside the panes. */
  showSidebar?: boolean;
  /**
   * The native shell already paints the dark frame, the shared rail and the
   * tab strip. Inside a pane only the page is rendered: no second header, no
   * frame padding and no mobile chrome.
   */
  desktopShell?: boolean;
}) {
  const { isLoading, currentUser, activeCompanySlug } = useUserContext();
  const pathname = usePathname();
  const router = useRouter();
  const { isCollapsed } = useSidebar();
  const { isSandbox, setScenario, currentScenarioMeta } = useSandbox();
  const { hasPermission, isLoading: isRbacLoading } = useRBAC();
  const { isOpen: isCommandPaletteOpen } = useCommandPalette();
  const [mounted, setMounted] = useState(false);
  const [commandPaletteLoaded, setCommandPaletteLoaded] = useState(false);
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  const focusDate = localDateKey();

  // The focus query lives in the application frame so an active session remains
  // visible while the user navigates between modules. React Query shares this
  // exact cache entry with Meu Dia and the task widget.
  const isAuthRoute = pathname.startsWith("/login");
  const isUnauthenticated = mounted && !isLoading && !currentUser && !isAuthRoute;
  const canUseFocus = Boolean(
    currentUser && (currentUser.is_superuser || hasPermission(PERMISSIONS.PAGE_TASKS)),
  );
  const isFocusRoute = pathname === "/home" || pathname.startsWith("/tarefas");
  const shouldPollFocus = isFocusRoute && isDocumentVisible;
  const focusQuery = useMyDay(focusDate, {
    enabled: mounted && !isLoading && Boolean(activeCompanySlug) && canUseFocus && !isAuthRoute,
    refetchInterval: shouldPollFocus ? 30_000 : false,
    refetchOnWindowFocus: shouldPollFocus,
  });
  const focusActive = Boolean(focusQuery.data?.active_session);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (isCommandPaletteOpen && !commandPaletteLoaded) {
    setCommandPaletteLoaded(true);
  }

  useEffect(() => {
    const updateVisibility = () => setIsDocumentVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  useEffect(() => {
    if (isAuthRoute) {
      window.dispatchEvent(new Event("pareto-content-ready"));
    }
  }, [isAuthRoute]);

  useEffect(() => {
    if (isUnauthenticated && !desktopTabs && !desktopShell) {
      router.replace("/login");
    }
  }, [desktopShell, desktopTabs, isUnauthenticated, router]);

  if (isAuthRoute) {
    return <>{children}</>;
  }

  const isInitializing =
    !desktopShell &&
    (!mounted ||
      isLoading ||
      isUnauthenticated ||
      Boolean(currentUser && !currentUser.is_superuser && isRbacLoading));
  const sidebarSpacerWidth = isCollapsed ? "w-[60px]" : "w-64";

  const frame = (
    <>
      {isInitializing ? (
        <div className="min-h-dvh flex items-center justify-center bg-background">
          <Spinner size="lg" label="Inicializando Pareto…" />
        </div>
      ) : (
        <div
          data-focus-active={focusActive ? "true" : "false"}
          className={cn(
            "pareto-focus-shell flex w-full max-w-[100vw] transition-[background-color] duration-300 ease-[var(--aurora-ease)] motion-reduce:transition-none",
            desktopShell
              ? "h-full min-h-0 flex-col gap-0 bg-transparent p-0"
              : "min-h-dvh bg-[#272336] dark:bg-[#191725] p-0 md:py-2 md:pr-2 md:pl-0 md:gap-2",
          )}
        >
          {!desktopShell && showSidebar && <Sidebar />}
          {!desktopShell && showSidebar && (
            <div
              className={cn(
                "hidden md:block shrink-0 transition-[width] duration-200 motion-reduce:transition-none pointer-events-none",
                sidebarSpacerWidth
              )}
            />
          )}
          {!desktopShell && <MobileSidebar />}
          {!desktopShell && <MobileBottomNav />}

          <div
            data-slot="application-panel"
            className={cn(
              "flex-1 flex flex-col transition-[background-color,border-color,box-shadow] duration-300 ease-[var(--aurora-ease)] motion-reduce:transition-none min-w-0 relative",
              desktopShell
                ? "h-full min-h-0 overflow-hidden border-0 rounded-none bg-transparent"
                : "min-h-dvh md:min-h-[calc(100dvh-1rem)] bg-white dark:bg-[#09090b] rounded-none md:rounded-xl border-0 md:border md:border-sidebar-border pb-[var(--mobile-nav-height)] md:pb-0",
            )}
          >
            {!desktopShell && <Header desktopTabs={desktopTabs} windowControls={windowControls} />}
            {commandPalette && commandPaletteLoaded && <CommandPalette />}

            <GlobalFocusBar
              date={focusDate}
              state={focusQuery.data}
              dataUpdatedAt={focusQuery.dataUpdatedAt}
            />

            {/* Sandbox Mode Banner */}
            {isSandbox && (
              <div className="mx-3 mt-2.5 sm:mx-4 sm:mt-3 flex items-center justify-between gap-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 sm:px-4 text-foreground">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentScenarioMeta.dotColor || '#f59e0b' }}
                  />
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Modo Teste: {currentScenarioMeta.label}
                  </span>
                  <span className="text-[11px] text-amber-700/80 dark:text-amber-400/80 hidden sm:inline truncate">
                    — {currentScenarioMeta.description}
                  </span>
                </div>
                <BareButton
                  type="button"
                  onClick={() => setScenario('off')}
                  className="flex items-center gap-1.5 shrink-0 rounded-md border border-amber-500/30 bg-white dark:bg-[#131316] hover:bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>Desativar</span>
                </BareButton>
              </div>
            )}

            <main className="app-main-content flex-1 overflow-x-clip">
              <div className="mx-auto w-full min-w-full">
                {children}
              </div>
            </main>
          </div>
        </div>
      )}
    </>
  );
  return desktopTabs || desktopShell ? frame : (
    <StartupCurtain ready={!isInitializing} collapsed={isCollapsed}>
      {frame}
    </StartupCurtain>
  );
}
