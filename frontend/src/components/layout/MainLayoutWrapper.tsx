"use client";

import { usePathname } from "next/navigation";
import { useUserContext } from "@/context/UserContext";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { SecondaryHeader } from "@/components/layout/SecondaryHeader";
import { MobileSidebar } from "@/components/layout/MobileSidebar";
import { useSidebar } from "@/providers/SidebarProvider";
import { cn } from "@/lib/utils";

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isLoading, currentUser } = useUserContext();
    const pathname = usePathname();
    const { isCollapsed } = useSidebar();

    // Se estiver carregando a sessão, mostra um loader bonito
    if (isLoading) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
                    <p className="text-sm font-medium text-slate-500 animate-pulse">Carregando ambiente...</p>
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
    const isFullWidth = pathname === '/finance/dre' || pathname === '/sales' || pathname.startsWith('/sales/goals') || pathname.startsWith('/sales/ads') || pathname.startsWith('/sales/products') || pathname.startsWith('/settings');

    // Páginas que não tem SecondaryHeader (precisam de menos padding topo)
    const hasSecondaryHeader = 
        pathname !== '/sales/ads' && 
        pathname !== '/sales/products' &&
        pathname !== '/sales/simulator' && 
        pathname !== '/sales' && 
        !pathname.startsWith('/settings') &&
        !pathname.includes('/finance/dre') && 
        !pathname.includes('/finance/marketplace') &&
        !pathname.includes('/finance/postings') &&
        !pathname.includes('/finance/lisalog');

    return (
        <div className="flex min-h-screen bg-background">
            <Sidebar />
            <MobileSidebar />
            
            {/* Top curtain to mask leaking scrolling content behind the floating header gap */}
            <div className="fixed top-0 left-0 right-0 z-10 h-3 bg-background" />

            <div
                className={cn(
                    "pointer-events-none fixed z-20 hidden w-px bg-[#ececf1] md:block",
                    // Starts where the header's left border becomes straight,
                    // so divider + header read as one continuous element.
                    "top-[30px]",
                    isCollapsed ? "left-[108px]" : "left-[284px]",
                    "bottom-0"
                )}
                aria-hidden="true"
            />
            <div className={cn(
                "flex-1 flex flex-col transition-all duration-300 min-h-screen",
                isCollapsed ? "md:ml-24" : "md:ml-[272px]",
                hasSecondaryHeader ? "pt-[144px]" : "pt-[76px]"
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
