'use client'

import React from "react"
import { CalendarIcon } from "lucide-react"
import { DateRange } from "react-day-picker"
import { addDays, format, startOfMonth, endOfMonth, subDays } from "date-fns"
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

    const [date, setDate] = React.useState<DateRange | undefined>({
        from: new Date(),
        to: new Date(),
    })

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
        setDate({ from, to })
        const params = new URLSearchParams(searchParams.toString())
        if (from) params.set("start_date", format(from, "yyyy-MM-dd"))
        if (to) params.set("end_date", format(to, "yyyy-MM-dd"))

        router.push(`${pathname}?${params.toString()}`)
    }

    return (
        <div className="flex items-center gap-2">
            <div className="flex items-center bg-white rounded-md border p-1 shadow-sm">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setToday}
                    className="h-7 text-xs font-medium text-gray-600 px-2 hover:bg-slate-50 hover:text-emerald-600"
                >
                    Hoje
                </Button>
                <div className="h-4 w-px bg-slate-200" />
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setYesterday}
                    className="h-7 text-xs font-medium text-gray-600 px-2 hover:bg-slate-50 hover:text-emerald-600"
                >
                    Ontem
                </Button>
                <div className="h-4 w-px bg-slate-200" />
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={setMonth}
                    className="h-7 text-xs font-medium text-gray-600 px-2 hover:bg-slate-50 hover:text-emerald-600"
                >
                    Mês Atual
                </Button>
            </div>

            <Popover>
                <PopoverTrigger asChild>
                    <Button
                        id="date"
                        variant={"outline"}
                        className={cn(
                            "h-9 w-[260px] justify-start text-left font-normal",
                            !date && "text-muted-foreground"
                        )}
                    >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {date?.from ? (
                            date.to ? (
                                <>
                                    {format(date.from, "dd/MM/y", { locale: ptBR })} -{" "}
                                    {format(date.to, "dd/MM/y", { locale: ptBR })}
                                </>
                            ) : (
                                format(date.from, "dd/MM/y", { locale: ptBR })
                            )
                        ) : (
                            <span>Selecione um período</span>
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
    )
}
