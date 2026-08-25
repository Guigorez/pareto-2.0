'use client'

import React from "react"
import { CalendarIcon } from "lucide-react"
import { DateRange } from "react-day-picker"
import { addDays, format, startOfMonth, endOfMonth, subDays, isSameDay, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { useSearchParams, useRouter, usePathname } from "next/navigation"

export function DateRangeFilter() {
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()

    const [date, setDate] = React.useState<DateRange | undefined>(() => {
        const start = searchParams.get('start_date')
        const end = searchParams.get('end_date')
        return {
            from: start ? parseISO(start) : new Date(),
            to: end ? parseISO(end) : new Date(),
        }
    })

    // Sync state with URL params
    React.useEffect(() => {
        const start = searchParams.get('start_date')
        const end = searchParams.get('end_date')
        if (start && end) {
            setDate({
                from: parseISO(start),
                to: parseISO(end)
            })
        }
    }, [searchParams])

    // Presets handlers
    const setToday = () => updateParams(new Date(), new Date())

    const setYesterday = () => {
        const y = subDays(new Date(), 1)
        updateParams(y, y)
    }

    const setMonth = () => {
        const now = new Date()
        updateParams(startOfMonth(now), endOfMonth(now))
    }

    const updateParams = (from?: Date, to?: Date) => {
        const params = new URLSearchParams(searchParams.toString())
        if (from) params.set("start_date", format(from, "yyyy-MM-dd"))
        if (to) params.set("end_date", format(to, "yyyy-MM-dd"))

        router.push(`${pathname}?${params.toString()}`)
    }

    // Active state checkers
    const isToday = React.useMemo(() => {
        if (!date?.from || !date?.to) return false
        const today = new Date()
        return isSameDay(date.from, today) && isSameDay(date.to, today)
    }, [date])

    const isYesterday = React.useMemo(() => {
        if (!date?.from || !date?.to) return false
        const yesterday = subDays(new Date(), 1)
        return isSameDay(date.from, yesterday) && isSameDay(date.to, yesterday)
    }, [date])

    const isCurrentMonth = React.useMemo(() => {
        if (!date?.from || !date?.to) return false
        const now = new Date()
        return isSameDay(date.from, startOfMonth(now)) && isSameDay(date.to, endOfMonth(now))
    }, [date])

    return (
        <div className="flex items-center gap-1 bg-card p-1 rounded-lg shadow-2xs border border-border h-9 shrink-0">
            <button
                onClick={setToday}
                className={cn(
                    "px-3 h-7 text-[11px] font-bold uppercase tracking-tight rounded-md transition-all duration-200 cursor-pointer",
                    isToday
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
            >
                Hoje
            </button>

            <button
                onClick={setYesterday}
                className={cn(
                    "px-3 h-7 text-[11px] font-bold uppercase tracking-tight rounded-md transition-all duration-200 cursor-pointer",
                    isYesterday
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
            >
                Ontem
            </button>

            <button
                onClick={setMonth}
                className={cn(
                    "px-3 h-7 text-[11px] font-bold uppercase tracking-tight rounded-md transition-all duration-200 cursor-pointer",
                    isCurrentMonth
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
            >
                Mês
            </button>

            <Popover>
                <PopoverTrigger asChild>
                    <button
                        className={cn(
                            "px-3 h-7 text-[11px] font-bold uppercase tracking-tight rounded-md transition-all duration-200 flex items-center gap-2 cursor-pointer",
                            (!isToday && !isYesterday && !isCurrentMonth)
                                ? "bg-primary text-primary-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                        )}
                    >
                        <CalendarIcon className="h-3 w-3 opacity-70" />
                        Período
                    </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-lg shadow-2xl border-border bg-popover text-popover-foreground" align="end">
                    <Calendar
                        initialFocus
                        mode="range"
                        defaultMonth={date?.from}
                        selected={date}
                        onSelect={(newDate) => updateParams(newDate?.from, newDate?.to)}
                        numberOfMonths={2}
                        locale={ptBR}
                    />
                </PopoverContent>
            </Popover>
        </div>
    )
}
