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
        <div className="flex items-center gap-1 bg-white dark:bg-[#0a0a0a] p-1 rounded-[12px] shadow-sm ring-1 ring-slate-200 dark:ring-white/10 h-9 shrink-0">
            <button
                onClick={setToday}
                className={cn(
                    "px-3 h-7 text-[11px] font-black uppercase tracking-tight rounded-[8px] transition-all duration-200",
                    isToday
                        ? "bg-slate-900 dark:bg-white text-white dark:text-black shadow-sm"
                        : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                )}
            >
                Hoje
            </button>

            <button
                onClick={setYesterday}
                className={cn(
                    "px-3 h-7 text-[11px] font-black uppercase tracking-tight rounded-[8px] transition-all duration-200",
                    isYesterday
                        ? "bg-slate-900 dark:bg-white text-white dark:text-black shadow-sm"
                        : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                )}
            >
                Ontem
            </button>

            <button
                onClick={setMonth}
                className={cn(
                    "px-3 h-7 text-[11px] font-black uppercase tracking-tight rounded-[8px] transition-all duration-200",
                    isCurrentMonth
                        ? "bg-slate-900 dark:bg-white text-white dark:text-black shadow-sm"
                        : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                )}
            >
                Mês
            </button>

            <Popover>
                <PopoverTrigger asChild>
                    <button
                        className={cn(
                            "px-3 h-7 text-[11px] font-black uppercase tracking-tight rounded-[8px] transition-all duration-200 flex items-center gap-2",
                            (!isToday && !isYesterday && !isCurrentMonth)
                                ? "bg-slate-900 dark:bg-white text-white dark:text-black shadow-sm"
                                : "text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
                        )}
                    >
                        <CalendarIcon className="h-3 w-3 opacity-70" />
                        Período
                    </button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-[16px] shadow-2xl border-slate-200 dark:border-slate-800" align="end">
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
