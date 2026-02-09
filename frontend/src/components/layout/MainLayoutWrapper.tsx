'use client'

import { Sidebar } from "@/components/layout/Sidebar"
import { Header } from "@/components/layout/Header"
import { SecondaryHeader } from "@/components/layout/SecondaryHeader"
import { useSidebar } from "@/providers/SidebarProvider"
import { cn } from "@/lib/utils"

import { MobileSidebar } from "@/components/layout/MobileSidebar"

export default function MainLayoutWrapper({ children }: { children: React.ReactNode }) {
    const { isCollapsed } = useSidebar()

    return (
        <div className="flex min-h-screen bg-white">
            <Sidebar />
            <MobileSidebar />
            <div className={cn(
                "flex-1 flex flex-col transition-all duration-300 pt-[120px]",
                isCollapsed ? "md:ml-20" : "md:ml-[280px]"
            )}>
                <Header />
                <SecondaryHeader />
                <main className="flex-1 py-4">
                    {children}
                </main>
            </div>
        </div>
    )
}
