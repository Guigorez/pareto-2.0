import React from "react"
import {
    SlidersHorizontal,
    ChevronDown,
    TrendingUp,
    PieChart,
    MapPin,
    EyeOff,
    Check,
    type LucideIcon,
} from "lucide-react"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuCheckboxItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { BareButton, Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { VisibleChartsState } from "../types"

interface ChartsVisibilityMenuProps {
    visibleCharts: VisibleChartsState
    onChange: (updater: (prev: VisibleChartsState) => VisibleChartsState) => void
    onSetAll: (value: boolean) => void
    size?: "default" | "sm"
    /** Renderiza apenas o botão quadrado com o ícone de exibição. */
    iconOnly?: boolean
    /** Permite aplicar a superfície translúcida do banner (.coastButton). */
    triggerClassName?: string
}

const CHART_ITEMS = [
    { key: "trend", label: "Desempenho de Vendas", icon: TrendingUp },
    { key: "channels", label: "Canais", icon: PieChart },
    { key: "location", label: "Localização", icon: MapPin },
] as const satisfies ReadonlyArray<{
    key: keyof VisibleChartsState
    label: string
    icon: LucideIcon
}>

const ITEM_CLASS =
    "group relative flex cursor-pointer items-center gap-2.5 rounded-lg py-2 pr-2.5 pl-2.5 text-[13px] font-medium text-[var(--aurora-ink)] outline-hidden select-none transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] focus:bg-[var(--aurora-hover)] focus:text-[var(--aurora-ink)] motion-safe:active:scale-[0.985] motion-reduce:transition-none motion-reduce:transform-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 [&>span:first-child]:hidden max-md:min-h-11 max-md:py-2.5 max-md:text-[13px]"

const FOOTER_BUTTON_CLASS =
    "flex flex-1 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5 text-[12px] font-medium text-[var(--aurora-muted)] transition-[background-color,color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--aurora-hover)] hover:text-[var(--aurora-ink)] active:bg-[var(--aurora-neutral)] motion-safe:active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 disabled:motion-safe:active:scale-100 motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)] max-md:min-h-10 max-md:text-xs"

export function ChartsVisibilityMenu({
    visibleCharts,
    onChange,
    onSetAll,
    size = "default",
    iconOnly = false,
    triggerClassName,
}: ChartsVisibilityMenuProps) {
    const visibleCount =
        (visibleCharts.trend ? 1 : 0) +
        (visibleCharts.channels ? 1 : 0) +
        (visibleCharts.location ? 1 : 0)

    const trigger = iconOnly ? (
        <Button
            variant="unstyled"
            size="unstyled"
            type="button"
            aria-label="Exibir gráficos"
            title="Exibir gráficos"
            className={cn(
                "group relative flex size-[33px] items-center justify-center rounded-[8px] text-muted-foreground transition-[color,background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-foreground data-[state=open]:text-foreground motion-safe:active:scale-90 motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aurora-purple)]",
                triggerClassName,
            )}
        >
            <SlidersHorizontal className="size-[15px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-data-[state=open]:rotate-90 motion-reduce:transition-none motion-reduce:transform-none" aria-hidden="true" />
            {visibleCount < 3 && (
                <span
                    className="absolute right-[7px] top-[7px] size-1.5 rounded-full bg-amber-500 ring-2 ring-white/70 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[state=open]:scale-125 dark:ring-black/30 motion-reduce:transition-none"
                    aria-hidden="true"
                />
            )}
        </Button>
    ) : (
        <Button variant="outline" size={size} className={cn("group w-full sm:w-auto gap-1.5 px-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe:active:scale-[0.97] motion-reduce:transition-none motion-reduce:transform-none", triggerClassName)}>
            {visibleCount === 3 ? (
                <SlidersHorizontal className="w-3.5 h-3.5 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" />
            ) : (
                <EyeOff className="w-3.5 h-3.5 text-amber-500 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none" />
            )}
            <span>Exibição</span>
            {visibleCount < 3 && (
                <Badge variant="amber" size="xs" className="ml-0.5 tabular-nums">
                    {visibleCount}/3
                </Badge>
            )}
            <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[state=open]:rotate-180 motion-reduce:transition-none motion-reduce:transform-none" />
        </Button>
    )

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
            <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-64 max-md:w-[min(17rem,calc(100vw-36px))] overflow-hidden rounded-2xl border border-[var(--aurora-line)] bg-[var(--aurora-canvas)] p-0 text-[var(--aurora-ink)] shadow-[0_12px_32px_-12px_rgba(24,20,40,0.18),0_2px_8px_rgba(24,20,40,0.06)] dark:shadow-[0_16px_36px_-12px_rgba(0,0,0,0.55),0_2px_8px_rgba(0,0,0,0.3)]"
            >
                <div className="flex items-center justify-between gap-2 px-3.5 pb-2.5 pt-3 max-md:min-h-10">
                    <div className="flex min-w-0 items-center gap-2">
                        <SlidersHorizontal
                            className="size-3.5 shrink-0 text-[var(--aurora-muted)]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                        />
                        <span className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--aurora-ink)]">
                            Exibição de gráficos
                        </span>
                    </div>
                    <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-[var(--aurora-tint)] px-2 text-[11px] font-semibold tabular-nums text-[var(--aurora-deep)]">
                        {visibleCount} de 3
                    </span>
                </div>

                <div className="border-t border-[var(--aurora-line)]" />

                <div className="space-y-0.5 p-1.5">
                    {CHART_ITEMS.map(({ key, label, icon: Icon }) => {
                        const checked = visibleCharts[key]
                        return (
                            <DropdownMenuCheckboxItem
                                key={key}
                                checked={checked}
                                onCheckedChange={(value) =>
                                    onChange((prev) => ({ ...prev, [key]: !!value }))
                                }
                                onSelect={(e) => e.preventDefault()}
                                className={ITEM_CLASS}
                            >
                                <Icon
                                    className="size-3.5 shrink-0 text-[var(--aurora-muted)] transition-[color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[var(--aurora-deep)] group-hover:scale-110 motion-reduce:transition-none motion-reduce:transform-none"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                />
                                <span className="flex-1 text-left">{label}</span>
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        "pointer-events-none flex size-[18px] shrink-0 items-center justify-center rounded-[6px] border transition-[background-color,border-color,color,transform,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                                        checked
                                            ? "scale-100 border-[var(--aurora-purple)] bg-[var(--aurora-purple)] text-white shadow-[0_1px_2px_color-mix(in_srgb,var(--aurora-purple)_28%,transparent)]"
                                            : "scale-95 border-[var(--aurora-line)] bg-[var(--aurora-canvas)] text-transparent group-hover:scale-100 group-hover:border-[var(--aurora-purple)]",
                                    )}
                                >
                                    <Check className={cn("size-3 stroke-[3] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none", checked ? "scale-100 opacity-100" : "scale-50 opacity-0")} aria-hidden="true" />
                                </span>
                            </DropdownMenuCheckboxItem>
                        )
                    })}
                </div>

                <div className="border-t border-[var(--aurora-line)]" />

                <div className="flex items-center gap-1 p-1.5">
                    <BareButton
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(true)
                        }}
                        disabled={visibleCount === 3}
                        className={FOOTER_BUTTON_CLASS}
                    >
                        Mostrar todos
                    </BareButton>
                    <BareButton
                        type="button"
                        onClick={(e) => {
                            e.preventDefault()
                            onSetAll(false)
                        }}
                        disabled={visibleCount === 0}
                        className={FOOTER_BUTTON_CLASS}
                    >
                        Ocultar todos
                    </BareButton>
                </div>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
