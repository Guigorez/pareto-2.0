"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { CalendarDays, Columns3, Wrench, Sparkles, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"

const TABS = [
  { label: "Quadro Kanban", href: "/vendas/assistencia", icon: Columns3, enabled: true },
  { label: "Calendário de Prazos", href: "/vendas/assistencia/calendario", icon: CalendarDays, enabled: false },
]

export default function AssistenciaLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="min-h-dvh bg-white text-foreground p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 pb-[calc(4rem+env(safe-area-inset-bottom))]">
      {/* ── Header Executivo ── */}
      <div className="bg-card border border-border rounded-xl p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-foreground font-display">
                Assistência Técnica & RMA
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 flex items-center gap-1.5 shadow-2xs">
                <Wrench className="w-3 h-3 text-amber-600" />
                GESTÃO DE GARANTIAS & REPAROS
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Controle de pós-venda, triagem de devoluções, bancada de reparos e expedição de peças de reposição.
            </p>
          </div>

          {/* Segmented Tabs Navigation */}
          <div className="flex items-center gap-1.5 bg-muted/50 p-1 rounded-xl border border-border self-start sm:self-auto shadow-2xs">
            {TABS.map((tab) => {
              const Icon = tab.icon
              const active = pathname === tab.href

              return tab.enabled ? (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={cn(
                    "flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                    active
                      ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </Link>
              ) : (
                <span
                  key={tab.href}
                  className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg text-muted-foreground/50 cursor-not-allowed"
                  title="Em breve"
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </span>
              )
            })}
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
        {children}
      </div>
    </div>
  )
}

