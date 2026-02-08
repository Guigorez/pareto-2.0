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
        <div className="flex items-center gap-2">
            <div className="flex items-center bg-[#f1efea] rounded-md border border-slate-200/50 p-1">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setToday}
                    className={cn(
                        "h-7 text-xs font-medium px-3 transition-all duration-200 rounded-sm",
                        isToday
                            ? "bg-white text-primary rounded-sm shadow-none"
                            : "text-slate-500 hover:text-primary hover:bg-transparent"
                    )}
                >
                    Hoje
                </Button>
                {!isToday && !isYesterday && <div className="h-3 w-px bg-slate-200 mx-0.5" />}
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setYesterday}
                    className={cn(
                        "h-7 text-xs font-medium px-3 transition-all duration-200 rounded-sm",
                        isYesterday
                            ? "bg-white text-primary rounded-sm shadow-none"
                            : "text-slate-500 hover:text-primary hover:bg-transparent"
                    )}
                >
                    Ontem
                </Button>
                {!isYesterday && !isCurrentMonth && <div className="h-3 w-px bg-slate-200 mx-0.5" />}
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setMonth}
                    className={cn(
                        "h-7 text-xs font-medium px-3 transition-all duration-200 rounded-sm",
                        isCurrentMonth
                            ? "bg-white text-primary rounded-sm shadow-none"
                            : "text-slate-500 hover:text-primary hover:bg-transparent"
                    )}
                >
                    Mês Atual
                </Button>
            </div>

            <div className="flex items-center bg-[#f1efea] rounded-md border border-slate-200/50 p-1">
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            id="date"
                            className={cn(
                                "h-7 w-fit min-w-[140px] justify-start text-left font-medium bg-white text-primary hover:bg-white/90 transition-colors px-3 rounded-sm shadow-none",
                                !date && "text-muted-foreground"
                            )}
                        >
                            <CalendarIcon className="mr-2 h-3.5 w-3.5 text-primary/70" />
                            {date?.from ? (
                                <span className="text-primary font-medium text-[11px]">
                                    {date.to ? (
                                        <>
                                            {format(date.from, "dd/MM", { locale: ptBR })} -{" "}
                                            {format(date.to, "dd/MM/yy", { locale: ptBR })}
                                        </>
                                    ) : (
                                        format(date.from, "dd/MM/yy", { locale: ptBR })
                                    )}
                                </span>
                            ) : (
                                <span className="text-slate-400 text-xs">Selecione um período</span>
                            )}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="end">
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
        </div>
    )
}
