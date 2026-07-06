"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { SecondaryHeader } from "@/components/layout/SecondaryHeader";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useSidebar } from "@/providers/SidebarProvider";
import { cn } from "@/lib/utils";

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isLoading } = useUserContext();
    const pathname = usePathname();
    const { isCollapsed } = useSidebar();
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    if (!mounted || isLoading) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-2 border-slate-200 dark:border-white/[0.08] border-t-foreground rounded-full animate-spin" />
                    <p className="text-sm font-medium text-muted-foreground">Inicializando...</p>
                </div>
            </div>
        );
    }

    // As rotas de auth (login) não devem ter sidebar
    const isAuthRoute = pathname.startsWith('/login');

    if (isAuthRoute) {
        return <>{children}</>;
    }

    // Páginas que precisam de largura total (ALARGAAAA)
    const isFullWidth = pathname === '/financeiro/dre' || pathname.startsWith('/financeiro/lancamentos') || pathname === '/vendas' || pathname.startsWith('/vendas/') || pathname.startsWith('/configuracoes');

    // Páginas que tem SecondaryHeader 
    const isPurchases = pathname.startsWith('/compras');
    const isSales = pathname === '/vendas';
    const isForecast = pathname.startsWith('/vendas/previsao');
    const isAds = pathname === '/vendas/ads' || pathname === '/marketing/ads';
    
    const hasSecondaryHeader = isPurchases || isSales || isForecast || isAds;

    return (
        <div className="flex min-h-screen bg-background w-full max-w-[100vw] overflow-x-hidden">
            <Sidebar />
            <MobileSidebar />
            
            <div
                className={cn(
                    "pointer-events-none fixed z-20 hidden w-px bg-slate-100 dark:bg-white/[0.04] md:block",
                    "top-20",
                    isCollapsed ? "left-[80px]" : "left-[228px]",
                    "bottom-0"
                )}
                aria-hidden="true"
            />
            <div className={cn(
                "flex-1 flex flex-col transition-all duration-300 min-h-screen min-w-0",
                isCollapsed ? "md:ml-20" : "md:ml-[228px]",
                hasSecondaryHeader ? "pt-[100px] md:pt-[44px]" : "pt-14 md:pt-0"
            )}>
                <Header />

                {hasSecondaryHeader && <SecondaryHeader />}

                <main className={cn(
                    "flex-1 overflow-x-hidden",
                    isFullWidth ? "p-0" : "p-6 md:p-8"
                )}>
                    <div className={cn("mx-auto", isFullWidth ? "min-w-full" : "max-w-7xl")}>
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
