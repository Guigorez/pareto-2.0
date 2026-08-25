'use client'

import { useSalesDashboard, useDifalByState, useSyncStatus } from "@/hooks/use-sales"
import { useAdsDashboard } from "@/hooks/use-ads"
import { useProductProfileCatalog } from "@/hooks/use-product-profile"
import { useUserContext } from "@/context/UserContext"
import { SalesDashboardSkeleton } from "@/components/skeletons/SalesDashboardSkeleton"
import { Loader2, AlertCircle, Camera, Calendar as CalendarIcon, ArrowUpDown, ArrowUp, ArrowDown, ArrowRight, ArrowUpRight, ArrowDownRight, Eye, EyeOff, ShoppingBag, Package, Target, ChevronDown, ChevronLeft, ChevronRight, Search, MoreHorizontal, FolderUp, Info, Check } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useState, useMemo } from "react"
import { formatCurrency, formatCurrencyWithCents, formatNumber, cn } from "@/lib/utils"
import { XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Area, AreaChart, PieChart, Pie, Cell, LineChart, Line } from 'recharts'
import { subDays, startOfMonth, endOfMonth, startOfWeek, subMonths, startOfYear, endOfYear, subYears, isSameDay, format, formatDistanceToNow, differenceInCalendarDays } from "date-fns"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { ptBR } from "date-fns/locale"
import { DateRange } from "react-day-picker"
import { ProductChannelBreakdown } from "@/components/modules/sales/ProductChannelBreakdown"
import { Fragment } from "react"
import { useThemeCustomizer } from "@/providers/ThemeCustomizerProvider"
import { useSandbox } from "@/providers/SandboxProvider"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import * as htmlToImage from "html-to-image"
import { Download, Image as ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"

export interface DatePresetItem {
    label: string
    key: string
    from?: Date
    to?: Date
}

const BASE_DATE_PRESETS: DatePresetItem[] = [
    { label: 'Hoje', key: 'hoje' },
    { label: 'Ontem', key: 'ontem' },
    { label: 'Esta semana', key: 'semana' },
    { label: 'Semana passada', key: 'semana_passada' },
    { label: 'Últimos 7 dias', key: '7dias' },
    { label: 'Últimos 14 dias', key: '14dias' },
    { label: 'Últimos 30 dias', key: '30dias' },
    { label: 'Este mês', key: 'mes' },
    { label: 'Mês passado', key: 'mes_passado' },
    { label: 'Este ano', key: 'ano' },
    { label: 'Ano passado', key: 'ano_passado' },
]

type DatePresetKey = string

const NUMBER_WORDS: Record<string, number> = {
    'um': 1, 'uma': 1, 'dois': 2, 'duas': 2, 'tres': 3, 'três': 3, 'quatro': 4, 'cinco': 5,
    'seis': 6, 'sete': 7, 'oito': 8, 'nove': 9, 'dez': 10, 'quinze': 15,
    'vinte': 20, 'trinta': 30, 'quarenta': 40, 'cinquenta': 50, 'sessenta': 60,
    'noventa': 90, 'cem': 100, 'cento': 100
}

const MONTH_DEFINITIONS = [
    { name: 'Janeiro', aliases: ['janeiro', 'jan'], index: 0 },
    { name: 'Fevereiro', aliases: ['fevereiro', 'fev'], index: 1 },
    { name: 'Março', aliases: ['marco', 'março', 'mar'], index: 2 },
    { name: 'Abril', aliases: ['abril', 'abr'], index: 3 },
    { name: 'Maio', aliases: ['maio', 'mai'], index: 4 },
    { name: 'Junho', aliases: ['junho', 'jun'], index: 5 },
    { name: 'Julho', aliases: ['julho', 'jul'], index: 6 },
    { name: 'Agosto', aliases: ['agosto', 'ago'], index: 7 },
    { name: 'Setembro', aliases: ['setembro', 'set'], index: 8 },
    { name: 'Outubro', aliases: ['outubro', 'out'], index: 9 },
    { name: 'Novembro', aliases: ['novembro', 'nov'], index: 10 },
    { name: 'Dezembro', aliases: ['dezembro', 'dez'], index: 11 },
]

function normalizeSearchText(text: string): string {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
}

function formatLocationCityName(raw: string): string {
    if (!raw) return 'Outros'
    const parts = raw.split(',')
    if (parts.length === 2) {
        const city = parts[0].trim().toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        const uf = parts[1].trim().toUpperCase()
        return `${city}, ${uf}`
    }
    return raw.toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}

function GrowthBadge({ growth, comparisonLabel }: { growth: { isPositive: boolean, formatted: string, isZero: boolean }, comparisonLabel: string }) {
    if (growth.isZero) {
        return (
            <span 
                className="inline-flex items-center text-[10px] font-bold text-muted-foreground bg-muted/40 px-1.5 py-0.5 rounded-md border border-border"
                title={`Comparado ao período anterior (${comparisonLabel})`}
            >
                0.0%
            </span>
        )
    }

    if (growth.isPositive) {
        return (
            <span 
                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200/60 dark:border-emerald-800/40"
                title={`Crescimento de ${growth.formatted} ${comparisonLabel}`}
            >
                <ArrowUpRight className="w-3 h-3" />
                {growth.formatted}
            </span>
        )
    }

    return (
        <span 
            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded-md border border-rose-200/60 dark:border-rose-800/40"
            title={`Queda de ${growth.formatted} ${comparisonLabel}`}
        >
            <ArrowDownRight className="w-3 h-3" />
            {growth.formatted}
        </span>
    )
}

export default function SalesPage() {
    const { currentUser } = useUserContext()
    const { chartPalette } = useThemeCustomizer()
    const { scenario } = useSandbox()
    const firstName = currentUser?.nickname || currentUser?.name?.split(' ')[0] || 'Guilherme'
    const [dateFilter, setDateFilter] = useState<DatePresetKey>('hoje')
    const [customRange, setCustomRange] = useState<DateRange | undefined>(undefined)
    const [calendarOpen, setCalendarOpen] = useState(false)
    const [isComparing, setIsComparing] = useState(false)
    const [comparisonType, setComparisonType] = useState<'previous_period' | 'same_period_last_year' | 'custom'>('previous_period')
    const [customCompareRange, setCustomCompareRange] = useState<DateRange | undefined>(undefined)
    const [activeCalendarTab, setActiveCalendarTab] = useState<'primary' | 'compare'>('primary')
    const [presetSearchTerm, setPresetSearchTerm] = useState("")

    const filteredPresets = useMemo(() => {
        const rawTerm = presetSearchTerm.trim()
        if (!rawTerm) return BASE_DATE_PRESETS

        const norm = normalizeSearchText(rawTerm)
        const todayDate = new Date()

        const parseNum = (str: string): number | null => {
            if (!str) return null
            if (/^\d+$/.test(str)) return parseInt(str, 10)
            return NUMBER_WORDS[str] || null
        }

        const list: DatePresetItem[] = []
        const addedKeys = new Set<string>()

        const addPreset = (item: DatePresetItem) => {
            const keyTag = item.key.toLowerCase()
            const labelTag = item.label.toLowerCase()
            if (!addedKeys.has(keyTag) && !addedKeys.has(labelTag)) {
                addedKeys.add(keyTag)
                addedKeys.add(labelTag)
                list.push(item)
            }
        }

        // 1. Context Matchers
        // A) Hoje / Dia atual
        if (['hoje', 'today', 'dia atual', 'dia presente', 'atual'].some(s => norm.includes(s)) && !norm.includes('mes') && !norm.includes('ano') && !norm.includes('semana')) {
            addPreset({ label: 'Hoje', key: 'hoje' })
        }

        // B) Ontem / Dia anterior
        if (['ontem', 'yesterday', 'dia anterior', 'ultimo dia'].some(s => norm.includes(s))) {
            addPreset({ label: 'Ontem', key: 'ontem' })
        }

        // C) Anteontem / 2 dias atrás
        if (['anteontem', 'antes de ontem', 'dois dias atras', '2 dias atras'].some(s => norm.includes(s))) {
            const ante = subDays(todayDate, 2)
            const s = new Date(ante); s.setHours(0,0,0,0)
            const e = new Date(ante); e.setHours(23,59,59,999)
            addPreset({ label: 'Anteontem', key: 'anteontem', from: s, to: e })
        }

        // D) Semanas: Semana Atual / Esta Semana / Semana Passada / Fim de Semana
        if (['semana atual', 'esta semana', 'essa semana', 'semana presente', 'semana corrente', 'semana'].some(s => norm.includes(s)) && !norm.includes('passada') && !norm.includes('anterior')) {
            addPreset({ label: 'Esta semana', key: 'semana' })
        }

        if (['semana passada', 'ultima semana', 'semana anterior'].some(s => norm.includes(s))) {
            addPreset({ label: 'Semana passada', key: 'semana_passada' })
        }

        if (['fds', 'fim de semana', 'final de semana', 'ultimo fim de semana'].some(s => norm.includes(s))) {
            const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 1 })
            const sat = subDays(currentWeekStart, 2); sat.setHours(0,0,0,0)
            const sun = subDays(currentWeekStart, 1); sun.setHours(23,59,59,999)
            addPreset({ label: 'Último fim de semana', key: 'fds', from: sat, to: sun })
        }

        // E) Meses: Este Mês / Mês Atual / Mês Passado / Mês Retrasado
        if (['mes atual', 'este mes', 'esse mes', 'mes presente', 'mes corrente', 'mes'].some(s => norm.includes(s)) && !norm.includes('passado') && !norm.includes('anterior') && !norm.includes('retrasado')) {
            addPreset({ label: 'Este mês', key: 'mes' })
        }

        if (['mes passado', 'ultimo mes', 'mes anterior'].some(s => norm.includes(s))) {
            addPreset({ label: 'Mês passado', key: 'mes_passado' })
        }

        if (['mes retrasado', 'dois meses atras', '2 meses atras', 'retrasado'].some(s => norm.includes(s))) {
            const twoMonthsAgo = subMonths(todayDate, 2)
            const s = startOfMonth(twoMonthsAgo); s.setHours(0,0,0,0)
            const e = endOfMonth(twoMonthsAgo); e.setHours(23,59,59,999)
            addPreset({ label: 'Mês retrasado', key: 'mes_retrasado', from: s, to: e })
        }

        // F) Anos: Este Ano / Ano Atual / Ano Passado / Ano Retrasado
        if (['ano atual', 'este ano', 'esse ano', 'ano presente', 'ano corrente', 'ano'].some(s => norm.includes(s)) && !norm.includes('passado') && !norm.includes('anterior') && !norm.includes('retrasado')) {
            addPreset({ label: 'Este ano', key: 'ano' })
        }

        if (['ano passado', 'ultimo ano', 'ano anterior'].some(s => norm.includes(s))) {
            addPreset({ label: 'Ano passado', key: 'ano_passado' })
        }

        if (['ano retrasado', 'dois anos atras', '2 anos atras'].some(s => norm.includes(s))) {
            const twoYearsAgo = subYears(todayDate, 2)
            const s = startOfYear(twoYearsAgo); s.setHours(0,0,0,0)
            const e = endOfYear(twoYearsAgo); e.setHours(23,59,59,999)
            addPreset({ label: 'Ano retrasado', key: 'ano_retrasado', from: s, to: e })
        }

        // G) Trimestres & Semestres
        if (['1 trimestre', 'primeiro trimestre', '1t', 'q1'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 0, 1, 0, 0, 0, 0)
            const e = new Date(y, 2, 31, 23, 59, 59, 999)
            addPreset({ label: `1º Trimestre ${y}`, key: `q1_${y}`, from: s, to: e })
        }
        if (['2 trimestre', 'segundo trimestre', '2t', 'q2'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 3, 1, 0, 0, 0, 0)
            const e = new Date(y, 5, 30, 23, 59, 59, 999)
            addPreset({ label: `2º Trimestre ${y}`, key: `q2_${y}`, from: s, to: e })
        }
        if (['3 trimestre', 'terceiro trimestre', '3t', 'q3'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 6, 1, 0, 0, 0, 0)
            const e = new Date(y, 8, 30, 23, 59, 59, 999)
            addPreset({ label: `3º Trimestre ${y}`, key: `q3_${y}`, from: s, to: e })
        }
        if (['4 trimestre', 'quarto trimestre', '4t', 'q4'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 9, 1, 0, 0, 0, 0)
            const e = new Date(y, 11, 31, 23, 59, 59, 999)
            addPreset({ label: `4º Trimestre ${y}`, key: `q4_${y}`, from: s, to: e })
        }

        if (['1 semestre', 'primeiro semestre', '1s'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 0, 1, 0, 0, 0, 0)
            const e = new Date(y, 5, 30, 23, 59, 59, 999)
            addPreset({ label: `1º Semestre ${y}`, key: `s1_${y}`, from: s, to: e })
        }
        if (['2 semestre', 'segundo semestre', '2s'].some(s => norm.includes(s))) {
            const y = todayDate.getFullYear()
            const s = new Date(y, 6, 1, 0, 0, 0, 0)
            const e = new Date(y, 11, 31, 23, 59, 59, 999)
            addPreset({ label: `2º Semestre ${y}`, key: `s2_${y}`, from: s, to: e })
        }

        // H) Specific Month Names (ex: 'julho', 'agosto 2026', 'marco')
        for (const m of MONTH_DEFINITIONS) {
            if (m.aliases.some(a => norm.includes(a))) {
                const yearMatch = norm.match(/\b(20\d\d)\b/)
                const targetYear = yearMatch ? parseInt(yearMatch[1], 10) : todayDate.getFullYear()
                const mDate = new Date(targetYear, m.index, 1)
                const s = startOfMonth(mDate); s.setHours(0,0,0,0)
                const e = endOfMonth(mDate); e.setHours(23,59,59,999)
                addPreset({
                    label: `${m.name} de ${targetYear}`,
                    key: `month_${targetYear}_${m.index}`,
                    from: s,
                    to: e
                })
            }
        }

        // I) Specific 4-digit Year (ex: '2025', '2024')
        const singleYearMatch = norm.match(/^20\d\d$/)
        if (singleYearMatch) {
            const y = parseInt(singleYearMatch[0], 10)
            const s = new Date(y, 0, 1, 0, 0, 0, 0)
            const e = new Date(y, 11, 31, 23, 59, 59, 999)
            addPreset({ label: `Ano ${y}`, key: `year_${y}`, from: s, to: e })
        }

        // J) Dynamic Quantities (e.g. '15 dias', '45d', '3 semanas', '6 meses', '2 anos')
        const flexMatch = norm.match(/^(?:ultimos?\s+)?(\d+|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|quinze|vinte|trinta|quarenta|cinquenta|sessenta|noventa|cem)\s*(dias?|d|semanas?|sem|s|mes|meses|m|anos?|a|y)?$/i)
        if (flexMatch) {
            const num = parseNum(flexMatch[1])
            const unit = flexMatch[2] || 'd'
            if (num && num > 0) {
                if (/^(dias?|d)$/i.test(unit) && num <= 3650) {
                    const start = subDays(todayDate, num - 1); start.setHours(0,0,0,0)
                    const end = new Date(todayDate); end.setHours(23,59,59,999)
                    addPreset({
                        label: num === 1 ? 'Último 1 dia' : `Últimos ${num} dias`,
                        key: `dynamic_days_${num}`,
                        from: start,
                        to: end
                    })
                } else if (/^(semanas?|sem|s)$/i.test(unit) && num <= 200) {
                    const start = subDays(todayDate, (num * 7) - 1); start.setHours(0,0,0,0)
                    const end = new Date(todayDate); end.setHours(23,59,59,999)
                    addPreset({
                        label: num === 1 ? 'Última 1 semana' : `Últimas ${num} semanas`,
                        key: `dynamic_weeks_${num}`,
                        from: start,
                        to: end
                    })
                } else if (/^(mes|meses|m)$/i.test(unit) && num <= 120) {
                    const start = subMonths(todayDate, num); start.setHours(0,0,0,0)
                    const end = new Date(todayDate); end.setHours(23,59,59,999)
                    addPreset({
                        label: num === 1 ? 'Último 1 mês' : `Últimos ${num} meses`,
                        key: `dynamic_months_${num}`,
                        from: start,
                        to: end
                    })
                } else if (/^(anos?|a|y)$/i.test(unit) && num <= 10) {
                    const start = subYears(todayDate, num); start.setHours(0,0,0,0)
                    const end = new Date(todayDate); end.setHours(23,59,59,999)
                    addPreset({
                        label: num === 1 ? 'Último 1 ano' : `Últimos ${num} anos`,
                        key: `dynamic_years_${num}`,
                        from: start,
                        to: end
                    })
                }
            }
        }

        // K) Fallback substring match across base presets
        BASE_DATE_PRESETS.forEach(p => {
            const normP = normalizeSearchText(p.label)
            if (normP.includes(norm) || norm.includes(normP)) {
                addPreset(p)
            }
        })

        return list
    }, [presetSearchTerm])

    const handleSelectPreset = (preset: DatePresetItem) => {
        if (preset.from && preset.to) {
            setCustomRange({ from: preset.from, to: preset.to })
            setDateFilter(preset.key)
            return
        }

        setDateFilter(preset.key)
        setCustomRange(undefined)
    }

    const [productSearch, setProductSearch] = useState("")
    const [expandedSku, setExpandedSku] = useState<string | null>(null)
    const [viewLocation, setViewLocation] = useState<'cidades' | 'estados'>('cidades')
    const [viewChannel, setViewChannel] = useState<'faturamento' | 'pedidos'>('faturamento')
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ key: 'total_revenue', direction: 'desc' })
    const [visibleCharts, setVisibleCharts] = useState({
        trend: true,
        channels: true,
        location: true,
    })

    // Determine the date range based on the local filter
    const { startDate, endDate } = useMemo(() => {
        const todayDate = new Date()
        if (dateFilter === 'hoje') {
            const start = new Date(todayDate)
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'ontem') {
            const yesterday = subDays(new Date(), 1)
            const start = new Date(yesterday)
            start.setHours(0,0,0,0)
            const end = new Date(yesterday)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'semana') {
            const start = startOfWeek(new Date(), { weekStartsOn: 0 })
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'semana_passada') {
            const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 0 })
            const start = subDays(currentWeekStart, 7); start.setHours(0,0,0,0)
            const end = subDays(currentWeekStart, 1); end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === '7dias') {
            const start = subDays(new Date(), 7)
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === '14dias') {
            const start = subDays(todayDate, 14); start.setHours(0,0,0,0)
            const end = new Date(todayDate); end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === '28dias') {
            const start = subDays(new Date(), 28)
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === '30dias') {
            const start = subDays(todayDate, 30)
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'mes') {
            const start = startOfMonth(new Date())
            start.setHours(0,0,0,0)
            const end = endOfMonth(new Date())
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'mes_passado') {
            const prevMonth = subMonths(new Date(), 1)
            const start = startOfMonth(prevMonth)
            start.setHours(0,0,0,0)
            const end = endOfMonth(prevMonth)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'ano') {
            const start = startOfYear(new Date())
            start.setHours(0,0,0,0)
            const end = new Date(todayDate)
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        if (dateFilter === 'ano_passado') {
            const lastYear = subYears(todayDate, 1)
            const start = startOfYear(lastYear); start.setHours(0,0,0,0)
            const end = endOfYear(lastYear); end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        // Custom or Dynamic Range
        if (customRange?.from) {
            const start = new Date(customRange.from.getTime())
            start.setHours(0,0,0,0)
            const end = customRange.to ? new Date(customRange.to.getTime()) : new Date(customRange.from.getTime())
            end.setHours(23,59,59,999)
            return { startDate: start, endDate: end }
        }
        // Fallback to today
        const start = new Date(todayDate)
        start.setHours(0,0,0,0)
        const end = new Date(todayDate)
        end.setHours(23,59,59,999)
        return { startDate: start, endDate: end }
    }, [dateFilter, customRange])

    const toLocalDateString = (value: Date) => {
        const year = value.getFullYear()
        const month = String(value.getMonth() + 1).padStart(2, '0')
        const day = String(value.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    const currentFilterLabel = useMemo(() => {
        const filterStr = String(dateFilter);
        if (filterStr === 'hoje') return 'HOJE'
        if (filterStr === 'ontem') return 'ONTEM'
        if (filterStr === 'semana') return 'ESTA SEMANA'
        if (filterStr === 'semana_passada') return 'SEMANA PASSADA'
        if (filterStr === '7dias') return 'ÚLTIMOS 7 DIAS'
        if (filterStr === '14dias') return 'ÚLTIMOS 14 DIAS'
        if (filterStr === '28dias') return 'ÚLTIMOS 28 DIAS'
        if (filterStr === '30dias') return 'ÚLTIMOS 30 DIAS'
        if (filterStr === 'mes') return 'ESTE MÊS'
        if (filterStr === 'mes_passado') return 'MÊS PASSADO'
        if (filterStr === 'ano') return 'ESTE ANO'
        if (filterStr === 'ano_passado') return 'ANO PASSADO'
        if (customRange?.from) {
            const formatDay = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
            if (customRange.to && !isSameDay(customRange.from, customRange.to)) {
                return `${formatDay(customRange.from)} A ${formatDay(customRange.to)}`
            }
            return formatDay(customRange.from)
        }
        return 'PERSONALIZADO'
    }, [dateFilter, customRange])

    const formattedDateRange = useMemo(() => {
        if (!startDate || !endDate) return "Personalizar"
        const formatPart = (d: Date) => {
            const str = format(d, "dd MMM yyyy", { locale: ptBR })
            return str.replace('.', '').replace(/\b[a-z]/g, (c) => c.toUpperCase())
        }
        if (isSameDay(startDate, endDate)) {
            return formatPart(startDate)
        }
        return `${formatPart(startDate)} - ${formatPart(endDate)}`
    }, [startDate, endDate])

    const { prevStartDate, prevEndDate, comparisonLabel, formattedCompareDateRange } = useMemo(() => {
        const todayDate = new Date()
        
        const formatPart = (d: Date) => {
            const str = format(d, "dd MMM yyyy", { locale: ptBR })
            return str.replace('.', '').replace(/\b[a-z]/g, (c) => c.toUpperCase())
        }
        const formatRange = (s: Date, e: Date) => {
            if (isSameDay(s, e)) return formatPart(s)
            return `${formatPart(s)} - ${formatPart(e)}`
        }

        if (isComparing) {
            if (comparisonType === 'same_period_last_year') {
                const start = subYears(startDate, 1); start.setHours(0, 0, 0, 0)
                const end = subYears(endDate, 1); end.setHours(23, 59, 59, 999)
                return { 
                    prevStartDate: start, 
                    prevEndDate: end, 
                    comparisonLabel: 'vs. ano anterior',
                    formattedCompareDateRange: formatRange(start, end)
                }
            }

            if (comparisonType === 'custom' && customCompareRange?.from) {
                const start = new Date(customCompareRange.from); start.setHours(0, 0, 0, 0)
                const end = customCompareRange.to ? new Date(customCompareRange.to) : new Date(customCompareRange.from)
                end.setHours(23, 59, 59, 999)
                return { 
                    prevStartDate: start, 
                    prevEndDate: end, 
                    comparisonLabel: 'vs. personalizado',
                    formattedCompareDateRange: formatRange(start, end)
                }
            }

            // comparisonType === 'previous_period'
            const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
            const end = subDays(startDate, 1); end.setHours(23, 59, 59, 999)
            const start = subDays(end, diffDays - 1); start.setHours(0, 0, 0, 0)
            return { 
                prevStartDate: start, 
                prevEndDate: end, 
                comparisonLabel: 'vs. período anterior',
                formattedCompareDateRange: formatRange(start, end)
            }
        }

        // Normal auto-delta logic when not in full comparative mode
        if (dateFilter === 'hoje') {
            const yesterday = subDays(todayDate, 1)
            const start = new Date(yesterday); start.setHours(0, 0, 0, 0)
            const end = new Date(yesterday); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. ontem', formattedCompareDateRange: 'Ontem' }
        }
        
        if (dateFilter === 'ontem') {
            const dayBefore = subDays(todayDate, 2)
            const start = new Date(dayBefore); start.setHours(0, 0, 0, 0)
            const end = new Date(dayBefore); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. dia anterior', formattedCompareDateRange: 'Anteontem' }
        }
        
        if (dateFilter === 'semana') {
            const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 0 })
            const prevWeekStart = subDays(currentWeekStart, 7)
            const start = new Date(prevWeekStart); start.setHours(0, 0, 0, 0)
            const end = subDays(todayDate, 7); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. semana anterior', formattedCompareDateRange: 'Semana anterior' }
        }

        if (dateFilter === 'semana_passada') {
            const currentWeekStart = startOfWeek(todayDate, { weekStartsOn: 0 })
            const start = subDays(currentWeekStart, 14); start.setHours(0, 0, 0, 0)
            const end = subDays(currentWeekStart, 8); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. semana retrasada', formattedCompareDateRange: 'Semana retrasada' }
        }
        
        if (dateFilter === '7dias') {
            const start = subDays(todayDate, 14); start.setHours(0, 0, 0, 0)
            const end = subDays(todayDate, 7); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. 7 dias anteriores', formattedCompareDateRange: '7d anteriores' }
        }

        if (dateFilter === '14dias') {
            const start = subDays(todayDate, 28); start.setHours(0, 0, 0, 0)
            const end = subDays(todayDate, 14); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. 14 dias anteriores', formattedCompareDateRange: '14d anteriores' }
        }
        
        if (dateFilter === '28dias') {
            const start = subDays(todayDate, 56); start.setHours(0, 0, 0, 0)
            const end = subDays(todayDate, 28); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. 28 dias anteriores', formattedCompareDateRange: '28d anteriores' }
        }
        
        if (dateFilter === '30dias') {
            const start = subDays(todayDate, 60); start.setHours(0, 0, 0, 0)
            const end = subDays(todayDate, 30); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. 30 dias anteriores', formattedCompareDateRange: '30d anteriores' }
        }
        
        if (dateFilter === 'mes') {
            const prevMonthDate = subMonths(todayDate, 1)
            const start = startOfMonth(prevMonthDate); start.setHours(0, 0, 0, 0)
            const end = endOfMonth(prevMonthDate); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. mês anterior', formattedCompareDateRange: 'Mês anterior' }
        }
        
        if (dateFilter === 'mes_passado') {
            const twoMonthsAgo = subMonths(todayDate, 2)
            const start = startOfMonth(twoMonthsAgo); start.setHours(0, 0, 0, 0)
            const end = endOfMonth(twoMonthsAgo); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. mês retrasado', formattedCompareDateRange: 'Mês retrasado' }
        }
        
        if (dateFilter === 'ano') {
            const lastYear = subYears(todayDate, 1)
            const start = startOfYear(lastYear); start.setHours(0, 0, 0, 0)
            const end = endOfYear(lastYear); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. ano anterior', formattedCompareDateRange: 'Ano anterior' }
        }

        if (dateFilter === 'ano_passado') {
            const twoYearsAgo = subYears(todayDate, 2)
            const start = startOfYear(twoYearsAgo); start.setHours(0, 0, 0, 0)
            const end = endOfYear(twoYearsAgo); end.setHours(23, 59, 59, 999)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. 2 anos atrás', formattedCompareDateRange: '2 anos atrás' }
        }
        
        if (startDate && endDate) {
            const diffDays = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
            const end = subDays(startDate, 1); end.setHours(23, 59, 59, 999)
            const start = subDays(end, diffDays - 1); start.setHours(0, 0, 0, 0)
            return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. período anterior', formattedCompareDateRange: formatRange(start, end) }
        }
        
        const yesterday = subDays(todayDate, 1)
        const start = new Date(yesterday); start.setHours(0, 0, 0, 0)
        const end = new Date(yesterday); end.setHours(23, 59, 59, 999)
        return { prevStartDate: start, prevEndDate: end, comparisonLabel: 'vs. período anterior', formattedCompareDateRange: 'Período anterior' }
    }, [isComparing, comparisonType, customCompareRange, dateFilter, startDate, endDate])

    const triggerDateDisplay = useMemo(() => {
        if (!isComparing) {
            return formattedDateRange
        }
        return `${formattedDateRange} vs. ${formattedCompareDateRange}`
    }, [isComparing, formattedDateRange, formattedCompareDateRange])

    const currentMonthRange = useMemo(() => {
        const todayDate = new Date()
        const start = startOfMonth(todayDate)
        start.setHours(0, 0, 0, 0)
        const end = new Date(todayDate)
        end.setHours(23, 59, 59, 999)
        return { startDate: start, endDate: end }
    }, [])

    const { data, isLoading, error } = useSalesDashboard({ startDate, endDate })
    const { data: prevData } = useSalesDashboard({ startDate: prevStartDate, endDate: prevEndDate })
    const { data: monthData } = useSalesDashboard(dateFilter === 'mes' ? undefined : currentMonthRange)
    const { data: syncData } = useSyncStatus()
    const { data: adsDashboard } = useAdsDashboard({
        start_date: toLocalDateString(startDate),
        end_date: toLocalDateString(endDate),
    })
    const { data: difalData } = useDifalByState(startDate, endDate)
    const totalDifal = difalData?.reduce((acc, curr) => acc + curr.total_difal, 0) || 0

    const lastSyncInfo = useMemo(() => {
        if (!syncData?.last_sync) {
            return {
                text: "Atualizado recentemente",
                tooltip: "Sincronização com SQL Server ativa"
            }
        }
        try {
            const d = new Date(syncData.last_sync)
            if (isNaN(d.getTime())) {
                return {
                    text: "Atualizado recentemente",
                    tooltip: "Sincronização com SQL Server ativa"
                }
            }

            const timeAgo = formatDistanceToNow(d, { addSuffix: true, locale: ptBR })
            const exactDate = format(d, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })

            return {
                text: `Atualizado ${timeAgo}`,
                tooltip: `Última sincronização com SQL Server: ${exactDate}`
            }
        } catch {
            return {
                text: "Atualizado recentemente",
                tooltip: "Sincronização com SQL Server ativa"
            }
        }
    }, [syncData?.last_sync])

    const { data: catalogItems } = useProductProfileCatalog('', true)
    const imageMap = useMemo(() => {
        const skuMap = new Map<string, string>()
        const nameMap = new Map<string, string>()
        catalogItems?.forEach(item => {
            if (item.image_url) {
                if (item.product_sku) skuMap.set(item.product_sku.trim(), item.image_url)
                if (item.erp_name) nameMap.set(item.erp_name.trim().toLowerCase(), item.image_url)
                if (item.display_name) nameMap.set(item.display_name.trim().toLowerCase(), item.image_url)
            }
        })
        return { skuMap, nameMap }
    }, [catalogItems])

    const handleExportImage = async () => {
        const element = document.getElementById('dashboard-content')
        if (!element) return
        
        try {
            const dataUrl = await htmlToImage.toPng(element, { 
                pixelRatio: 2,
                backgroundColor: '#ffffff'
            })
            const link = document.createElement("a")
            link.download = `dashboard_${toLocalDateString(new Date())}.png`
            link.href = dataUrl
            link.click()
        } catch (err) {
            console.error("Error generating image:", err)
        }
    }

    const handleExportExcel = () => {
        if (!data?.kpis || !data?.top_products) return
        
        const avgTicketCalc = data.kpis.average_ticket || (data.kpis.total_orders > 0 ? data.kpis.total_revenue / data.kpis.total_orders : 0)
        
        const kpisTable = `<table style="border-collapse:collapse;width:100%;margin-bottom:24px;font-family:sans-serif;font-size:12px;">
            <tr><th colspan="4" style="background:#0f172a;color:#ffffff;font-size:15px;text-align:left;padding:12px 10px;border:1px solid #0f172a;">Resumo Geral</th></tr>
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Faturamento</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(data.kpis.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Ticket Médio</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(avgTicketCalc)}</td>
            </tr>
            <tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Itens Vendidos</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.total_items}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;"><strong>Margem Líquida</strong></td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${data.kpis.gross_margin_percent?.toFixed(2) || '0.00'}%</td>
            </tr>
        </table>`

        const topByRevenue = [...data.top_products].sort((a: any, b: any) => b.total_revenue - a.total_revenue)
        
        const productsRows = topByRevenue.map(p => {
            return `<tr>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.product_sku || 'S/N'} - ${p.product_name}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${formatCurrencyWithCents(p.total_revenue)}</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${p.items_sold || p.orders_count} (${p.orders_count} ped.)</td>
                <td style="border:1px solid #cbd5e1;padding:8px 10px;">${(p.margin_percent || 0).toFixed(2)}%</td>
            </tr>`
        }).join('')

        const productsTable = `<table style="border-collapse:collapse;width:100%;font-family:sans-serif;font-size:12px;">
            <tr><th colspan="4" style="background:#f8fafc;font-size:16px;text-align:left;padding:12px 10px;border:1px solid #cbd5e1;">Top Produtos</th></tr>
            <tr>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Produto / SKU</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Faturamento</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Itens</th>
                <th style="background:#e2e8f0;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">Margem</th>
            </tr>
            ${productsRows}
        </table>`

        const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head><meta charset="UTF-8" /><meta name="ProgId" content="Excel.Sheet" /><meta name="Generator" content="Pareto Dashboard" /></head>
        <body>
            <table style="border-collapse:collapse;width:100%;margin-bottom:20px;font-family:sans-serif;">
                <tr><td style="font-size:22px;font-weight:700;padding:8px 0;">Dashboard de Vendas</td></tr>
                <tr><td style="font-size:12px;color:#475569;padding-bottom:8px;">Período: ${currentFilterLabel}</td></tr>
            </table>
            ${kpisTable}
            ${productsTable}
        </body>
        </html>`

        const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `vendas-${toLocalDateString(new Date())}.xls`
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        window.URL.revokeObjectURL(url)
    }

    const BRAZIL_STATES_MAP: Record<string, string> = {
        'AC': 'Acre',
        'AL': 'Alagoas',
        'AP': 'Amapá',
        'AM': 'Amazonas',
        'BA': 'Bahia',
        'CE': 'Ceará',
        'DF': 'Distrito Federal',
        'ES': 'Espírito Santo',
        'GO': 'Goiás',
        'MA': 'Maranhão',
        'MT': 'Mato Grosso',
        'MS': 'Mato Grosso do Sul',
        'MG': 'Minas Gerais',
        'PA': 'Pará',
        'PB': 'Paraíba',
        'PR': 'Paraná',
        'PE': 'Pernambuco',
        'PI': 'Piauí',
        'RJ': 'Rio de Janeiro',
        'RN': 'Rio Grande do Norte',
        'RS': 'Rio Grande do Sul',
        'RO': 'Rondônia',
        'RR': 'Roraima',
        'SC': 'Santa Catarina',
        'SP': 'São Paulo',
        'SE': 'Sergipe',
        'TO': 'Tocantins',
    }

    const state_performance = useMemo(() => {
        if (!data?.city_performance) return []
        const states: Record<string, { revenue: number, orders_count: number }> = {}
        data.city_performance.forEach((c: any) => {
            const parts = (c.city_name || '').split(',')
            const rawSt = parts.length > 1 ? parts[parts.length - 1].trim().toUpperCase() : 'OUTROS'
            const fullName = BRAZIL_STATES_MAP[rawSt] || rawSt
            if (!states[fullName]) states[fullName] = { revenue: 0, orders_count: 0 }
            states[fullName].revenue += (c.revenue || 0)
            states[fullName].orders_count += (c.orders_count || 0)
        })
        return Object.entries(states)
            .map(([state_name, s]) => ({ state_name, revenue: s.revenue, orders_count: s.orders_count }))
            .sort((a, b) => b.revenue - a.revenue)
    }, [data?.city_performance])

    const locationList = useMemo(() => {
        if (viewLocation === 'cidades') {
            return (data?.city_performance || []).map((c: any) => ({
                name: c.city_name,
                revenue: c.revenue,
                orders_count: c.orders_count,
            }))
        }
        return state_performance.map((s: any) => ({
            name: s.state_name,
            revenue: s.revenue,
            orders_count: s.orders_count,
        }))
    }, [viewLocation, data?.city_performance, state_performance])

    const sortedChannels = useMemo(() => {
        if (!data?.channel_performance) return []
        if (viewChannel === 'pedidos') {
            return [...data.channel_performance].sort((a: any, b: any) => b.volume - a.volume)
        }
        return [...data.channel_performance].sort((a: any, b: any) => b.revenue - a.revenue)
    }, [data?.channel_performance, viewChannel])

    const kpis = data?.kpis;
    const top_products = data?.top_products;
    const channel_performance = data?.channel_performance;
    const kpi_series = data?.kpi_series;
    const city_performance = data?.city_performance;

    const filteredAndSortedProducts = useMemo(() => {
        let list = [...(top_products || [])]
        if (productSearch.trim()) {
            const query = productSearch.toLowerCase().trim()
            list = list.filter((p: any) => 
                p.product_name?.toLowerCase().includes(query) ||
                p.product_sku?.toLowerCase().includes(query)
            )
        }
        
        return list.sort((a: any, b: any) => {
            if (!sortConfig) return (b.total_revenue || 0) - (a.total_revenue || 0);
            
            let aValue = a[sortConfig.key];
            let bValue = b[sortConfig.key];
            
            if (sortConfig.key === 'items') {
                aValue = a.items_sold || a.orders_count || 0;
                bValue = b.items_sold || b.orders_count || 0;
            }
            
            if (typeof aValue === 'string') {
                return sortConfig.direction === 'asc' 
                    ? aValue.localeCompare(bValue || '')
                    : (bValue || '').localeCompare(aValue)
            }

            if ((aValue ?? 0) < (bValue ?? 0)) return sortConfig.direction === 'asc' ? -1 : 1;
            if ((aValue ?? 0) > (bValue ?? 0)) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        })
    }, [top_products, productSearch, sortConfig])

    const [currentPage, setCurrentPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)

    const totalPages = Math.max(1, Math.ceil(filteredAndSortedProducts.length / pageSize))
    const startIndex = (currentPage - 1) * pageSize
    const endIndex = Math.min(startIndex + pageSize, filteredAndSortedProducts.length)
    const paginatedProducts = useMemo(() => {
        return filteredAndSortedProducts.slice(startIndex, endIndex)
    }, [filteredAndSortedProducts, startIndex, endIndex])
    
    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
        setCurrentPage(1);
    };

    const getSortIcon = (key: string) => {
        if (!sortConfig || sortConfig.key !== key) {
            return <ArrowUpDown className="ml-1 h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />;
        }
        return sortConfig.direction === 'asc' ? 
            <ArrowUp className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" /> : 
            <ArrowDown className="ml-1 h-3 w-3 text-foreground dark:text-[#ededed]" />;
    };

    const chartSeries = useMemo(() => {
        const revPoints = kpi_series?.total_revenue || []
        const ordPoints = kpi_series?.total_orders || []

        const currMap = new Map<string, { date: string, revenue: number, orders: number, formattedDate: string }>()

        revPoints.forEach((p: any) => {
            const d = new Date(p.date)
            const formattedDate = isNaN(d.getTime()) 
                ? p.date 
                : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
            currMap.set(p.date, {
                date: p.date,
                formattedDate,
                revenue: Number(p.value) || 0,
                orders: 0
            })
        })

        ordPoints.forEach((p: any) => {
            const existing = currMap.get(p.date)
            if (existing) {
                existing.orders = Number(p.value) || 0
            } else {
                const d = new Date(p.date)
                const formattedDate = isNaN(d.getTime()) 
                    ? p.date 
                    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
                currMap.set(p.date, {
                    date: p.date,
                    formattedDate,
                    revenue: 0,
                    orders: Number(p.value) || 0
                })
            }
        })

        const currList = Array.from(currMap.values())

        if (!isComparing) {
            return currList
        }

        // Build compare list
        const prevRevPoints = prevData?.kpi_series?.total_revenue || []
        const prevOrdPoints = prevData?.kpi_series?.total_orders || []
        const prevMap = new Map<string, { date: string, revenue: number, orders: number, formattedDate: string }>()

        prevRevPoints.forEach((p: any) => {
            const d = new Date(p.date)
            const formattedDate = isNaN(d.getTime()) 
                ? p.date 
                : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
            prevMap.set(p.date, {
                date: p.date,
                formattedDate,
                revenue: Number(p.value) || 0,
                orders: 0
            })
        })

        prevOrdPoints.forEach((p: any) => {
            const existing = prevMap.get(p.date)
            if (existing) {
                existing.orders = Number(p.value) || 0
            } else {
                const d = new Date(p.date)
                const formattedDate = isNaN(d.getTime()) 
                    ? p.date 
                    : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
                prevMap.set(p.date, {
                    date: p.date,
                    formattedDate,
                    revenue: 0,
                    orders: Number(p.value) || 0
                })
            }
        })

        const prevList = Array.from(prevMap.values())
        const maxLen = Math.max(currList.length, prevList.length, 1)
        const combined = []

        for (let i = 0; i < maxLen; i++) {
            const c = currList[i]
            const p = prevList[i]
            const pointLabel = c?.formattedDate ? c.formattedDate : `D${i + 1}`

            combined.push({
                date: c?.date || `idx-${i}`,
                formattedDate: pointLabel,
                currDateLabel: c?.formattedDate || '-',
                prevDateLabel: p?.formattedDate || '-',
                revenue: c?.revenue ?? 0,
                orders: c?.orders ?? 0,
                compareRevenue: p?.revenue ?? 0,
                compareOrders: p?.orders ?? 0,
            })
        }

        return combined
    }, [kpi_series, prevData?.kpi_series, isComparing])

    const daysInPeriod = useMemo(() => {
        if (!startDate || !endDate) return 1
        return Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
    }, [startDate, endDate])

    const avgOrdersPerDay = useMemo(() => {
        const todayDate = new Date()
        const currentOrders = kpis?.total_orders || kpis?.total_items || 0
        
        // 1. Hoje / Ontem: Mostra a média diária do mês atual (ex: 51 ped./dia)
        if (dateFilter === 'hoje' || dateFilter === 'ontem') {
            const daysElapsed = Math.max(1, todayDate.getDate())
            const monthOrders = monthData?.kpis?.total_orders || monthData?.kpis?.total_items || currentOrders
            return Math.round(monthOrders / daysElapsed)
        }

        // 2. Este Mês: Divide pedidos do mês pelos dias já decorridos
        if (dateFilter === 'mes') {
            const daysElapsed = Math.max(1, todayDate.getDate())
            return Math.round(currentOrders / daysElapsed)
        }

        // 3. Mês Passado: Divide pelos dias totais do mês passado (28, 30 ou 31)
        if (dateFilter === 'mes_passado') {
            const prevMonthDate = subMonths(todayDate, 1)
            const totalDaysInPrevMonth = endOfMonth(prevMonthDate).getDate()
            return Math.round(currentOrders / totalDaysInPrevMonth)
        }

        // 4. Este Ano: Divide pelos dias decorridos no ano até hoje
        if (dateFilter === 'ano') {
            const startYear = startOfYear(todayDate)
            const daysElapsedInYear = Math.max(1, differenceInCalendarDays(todayDate, startYear) + 1)
            return Math.round(currentOrders / daysElapsedInYear)
        }

        // 5. Ano Passado: Divide pelos 365/366 dias do ano passado
        if (dateFilter === 'ano_passado') {
            const prevYear = subYears(todayDate, 1)
            const startYear = startOfYear(prevYear)
            const endYear = endOfYear(prevYear)
            const daysInPrevYear = Math.max(1, differenceInCalendarDays(endYear, startYear) + 1)
            return Math.round(currentOrders / daysInPrevYear)
        }

        // 6. Demais períodos (7 dias, 14 dias, 30 dias, semana, customizado):
        const diff = Math.max(1, differenceInCalendarDays(endDate, startDate) + 1)
        return Math.round(currentOrders / diff)
    }, [dateFilter, kpis?.total_orders, kpis?.total_items, monthData?.kpis?.total_orders, monthData?.kpis?.total_items, startDate, endDate])

    const prevKpis = prevData?.kpis

    const netProfitCalc = useMemo(() => {
        const rev = kpis?.total_revenue || 0
        const margin = kpis?.gross_margin_percent || 0
        return rev * (margin / 100)
    }, [kpis?.total_revenue, kpis?.gross_margin_percent])

    const monthRevenue = useMemo(() => {
        if (dateFilter === 'mes' || dateFilter === 'mes_passado') {
            return kpis?.total_revenue || 0
        }
        return monthData?.kpis?.total_revenue || 0
    }, [dateFilter, kpis?.total_revenue, monthData?.kpis?.total_revenue])

    const CustomLineTooltip = ({ active, payload, label }: any) => {
        if (active && payload && payload.length) {
            const primaryColor = chartPalette?.[0] || "var(--chart-1)"
            
            if (isComparing) {
                const dataPoint = payload[0]?.payload
                const rev = dataPoint?.revenue ?? 0
                const ord = dataPoint?.orders ?? 0
                const compRev = dataPoint?.compareRevenue ?? 0
                const compOrd = dataPoint?.compareOrders ?? 0
                const diffPct = compRev > 0 ? ((rev - compRev) / compRev) * 100 : (rev > 0 ? 100 : 0)
                const isPos = diffPct >= 0

                return (
                    <div className="bg-card border border-border text-foreground rounded-lg p-3 shadow-xl text-xs min-w-[230px]">
                        <div className="flex items-center justify-between pb-1.5 border-b border-border mb-2">
                            <span className="text-muted-foreground text-[11px] font-mono">{label}</span>
                            <span className={cn("text-[10px] font-bold px-1.5 py-0.5 rounded", isPos ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400")}>
                                {diffPct >= 0 ? '+' : ''}{diffPct.toFixed(1)}%
                            </span>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-foreground font-medium flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: primaryColor }} />
                                    Atual ({dataPoint?.currDateLabel}):
                                </span>
                                <span className="font-bold tabular-nums">{formatCurrency(rev)} <span className="text-[10px] text-muted-foreground font-normal">({ord} ped.)</span></span>
                            </div>
                            <div className="flex items-center justify-between text-muted-foreground">
                                <span className="flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-full inline-block border border-dashed border-muted-foreground" />
                                    Comparado ({dataPoint?.prevDateLabel}):
                                </span>
                                <span className="font-semibold tabular-nums text-foreground">{formatCurrency(compRev)} <span className="text-[10px] text-muted-foreground font-normal">({compOrd} ped.)</span></span>
                            </div>
                        </div>
                    </div>
                )
            }

            const rev = payload.find((p: any) => p.dataKey === 'revenue')?.value ?? 0
            const ord = payload.find((p: any) => p.dataKey === 'orders')?.value ?? 0

            return (
                <div className="bg-card border border-border text-foreground rounded-lg p-3 shadow-md text-xs min-w-[180px]">
                    <p className="text-muted-foreground text-[11px] font-mono mb-1">{label}</p>
                    <p className="font-bold text-sm" style={{ color: primaryColor }}>
                        Faturamento: {formatCurrency(rev)}
                    </p>
                    <p className="text-muted-foreground mt-0.5 font-medium">
                        Pedidos: {ord} un.
                    </p>
                </div>
            )
        }
        return null
    }

    // Helper to calculate percentage growth / variation
    const calcGrowth = (current: number, previous: number) => {
        if (!previous || previous <= 0) {
            if (current > 0) return { percent: 100, isPositive: true, formatted: '+100%', isZero: false }
            return { percent: 0, isPositive: true, formatted: '0.0%', isZero: true }
        }
        const diff = ((current - previous) / previous) * 100
        const isPositive = diff >= 0
        const formatted = `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`
        return { percent: diff, isPositive, formatted, isZero: Math.abs(diff) < 0.05 }
    }

    // 1. Faturamento Total
    const revenueGrowth = useMemo(() => {
        return calcGrowth(kpis?.total_revenue || 0, prevKpis?.total_revenue || 0)
    }, [kpis?.total_revenue, prevKpis?.total_revenue])

    // 2. Pedidos Consolidados
    const currentOrders = kpis?.total_orders || kpis?.total_items || 0
    const prevOrders = prevKpis?.total_orders || prevKpis?.total_items || 0
    const ordersGrowth = useMemo(() => {
        return calcGrowth(currentOrders, prevOrders)
    }, [currentOrders, prevOrders])

    // 3. Ticket Médio
    const avgTicket = kpis?.average_ticket || (currentOrders > 0 ? (kpis?.total_revenue || 0) / currentOrders : 0)
    const prevAvgTicket = prevKpis?.average_ticket || (prevOrders > 0 ? (prevKpis?.total_revenue || 0) / prevOrders : 0)
    const ticketGrowth = useMemo(() => {
        return calcGrowth(avgTicket, prevAvgTicket)
    }, [avgTicket, prevAvgTicket])

    // 4. Margem Líquida
    const currentMargin = kpis?.gross_margin_percent || 0
    const prevMargin = prevKpis?.gross_margin_percent || 0
    const marginGrowth = useMemo(() => {
        const diffPoints = currentMargin - prevMargin
        const isPositive = diffPoints >= 0
        const formatted = `${diffPoints >= 0 ? '+' : ''}${diffPoints.toFixed(1)}%`
        return { percent: diffPoints, isPositive, formatted, isZero: Math.abs(diffPoints) < 0.05 }
    }, [currentMargin, prevMargin])

    const firstCardSubtitle = useMemo(() => {
        if (isComparing) {
            return `vs. ${formatCurrency(prevKpis?.total_revenue || 0)} (${comparisonLabel})`
        }

        if (dateFilter === 'ano') {
            return `Faturamento do ano passado: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'ano_passado') {
            return `Faturamento de 2 anos atrás: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'mes') {
            return `Faturamento do mês anterior: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'mes_passado') {
            return `Faturamento do mês retrasado: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'semana') {
            return `Faturamento da semana anterior: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'semana_passada') {
            return `Faturamento da semana retrasada: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === '7dias') {
            return `7 dias anteriores: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === '14dias') {
            return `14 dias anteriores: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === '28dias') {
            return `28 dias anteriores: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === '30dias') {
            return `30 dias anteriores: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'ontem') {
            return `Faturamento de anteontem: ${formatCurrency(prevKpis?.total_revenue || 0)}`
        }
        if (dateFilter === 'hoje') {
            return `Faturamento do mês: ${formatCurrency(monthRevenue)}`
        }

        if (prevKpis?.total_revenue !== undefined && prevKpis.total_revenue > 0) {
            return `Período anterior: ${formatCurrency(prevKpis.total_revenue)}`
        }

        return `Faturamento do mês: ${formatCurrency(monthRevenue)}`
    }, [isComparing, dateFilter, prevKpis?.total_revenue, comparisonLabel, monthRevenue])

    const channelPipelineData = useMemo(() => {
        if (!data?.channel_performance || data.channel_performance.length === 0) return []
        const totalRevenue = data.channel_performance.reduce((acc: number, c: any) => acc + (c.revenue || 0), 0) || 1
        
        // Sort descending by revenue
        const sorted = [...data.channel_performance].sort((a: any, b: any) => (b.revenue || 0) - (a.revenue || 0))
        const palette = chartPalette && chartPalette.length > 0 ? chartPalette : ['#d4d4d8', '#a1a1aa', '#71717a', '#52525b', '#3f3f46', '#18181b']

        return sorted.map((c: any, index: number) => {
            const rawName = c.channel_name || 'Outros'
            const cleanName = rawName
                .toLowerCase()
                .split(' ')
                .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ')

            const rev = c.revenue || 0
            const orders = c.volume || 0
            const share = Math.max(0, (rev / totalRevenue) * 100)
            const color = palette[index % palette.length]

            return {
                name: cleanName,
                rawName,
                revenue: rev,
                orders,
                share,
                color
            }
        }).filter((item: any) => item.revenue > 0 || item.orders > 0)
    }, [data?.channel_performance, chartPalette])

    const locationPipelineData = useMemo(() => {
        if (!data?.city_performance || data.city_performance.length === 0) {
            return { stateSegments: [], cityItems: [] }
        }

        const totalRevenue = data.city_performance.reduce((acc: number, c: any) => acc + (c.revenue || 0), 0) || 1
        const palette = chartPalette && chartPalette.length > 0 ? chartPalette : ['#18181b', '#3f3f46', '#52525b', '#71717a', '#a1a1aa', '#d4d4d8']

        // 1. Group and calculate State segments for the multi-segment bar
        const stateMap = new Map<string, { name: string, uf: string, revenue: number, orders: number }>()
        data.city_performance.forEach((c: any) => {
            const parts = (c.city_name || '').split(',')
            const rawUf = parts.length > 1 ? parts[1].trim().toUpperCase() : 'OUTROS'
            const fullName = BRAZIL_STATES_MAP[rawUf] || rawUf
            
            const existing = stateMap.get(rawUf) || { name: fullName, uf: rawUf, revenue: 0, orders: 0 }
            existing.revenue += (c.revenue || 0)
            existing.orders += (c.orders_count || 0)
            stateMap.set(rawUf, existing)
        })

        const sortedStates = Array.from(stateMap.values()).sort((a, b) => b.revenue - a.revenue)
        const stateColorMap = new Map<string, string>()

        const stateSegments = sortedStates.map((st, index) => {
            const color = palette[index % palette.length]
            stateColorMap.set(st.uf, color)
            stateColorMap.set(st.name.toUpperCase(), color)
            const share = Math.max(0, (st.revenue / totalRevenue) * 100)
            return {
                ...st,
                share,
                color
            }
        })

        // 2. Format Top Cities (top 5 by revenue)
        const sortedCities = [...data.city_performance].sort((a: any, b: any) => (b.revenue || 0) - (a.revenue || 0))
        const cityItems = sortedCities.slice(0, 5).map((c: any, index: number) => {
            const parts = (c.city_name || '').split(',')
            const rawUf = parts.length > 1 ? parts[1].trim().toUpperCase() : 'OUTROS'
            const formattedName = formatLocationCityName(c.city_name)
            const color = stateColorMap.get(rawUf) || palette[index % palette.length]
            const share = Math.max(0, ((c.revenue || 0) / totalRevenue) * 100)

            return {
                name: formattedName,
                rawName: c.city_name,
                revenue: c.revenue || 0,
                orders: c.orders_count || 0,
                share,
                color,
                uf: rawUf
            }
        })

        return { stateSegments, cityItems }
    }, [data?.city_performance, chartPalette])

    const today = new Date().toLocaleDateString('pt-BR')

    if (isLoading || scenario === 'skeleton') {
        return <SalesDashboardSkeleton />
    }

    if (error || !data) {
        return (
            <div className="flex h-[80vh] items-center justify-center bg-background p-4 rounded-xl shadow-border border-none">
                <Alert variant="destructive" className="max-w-md bg-red-50 border-red-200 text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Erro ao carregar dados</AlertTitle>
                    <AlertDescription>
                        Falha ao conectar com o servidor.
                    </AlertDescription>
                </Alert>
            </div>
        )
    }

    return (
        <div className="relative overflow-hidden transition-colors">
            {/* Efeito de luz ambiente espelhado do Sandbox */}
            <div className="hidden dark:block absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-background/[0.03] rounded-full blur-[120px] pointer-events-none z-0" />
            
            <div id="dashboard-content" className="relative z-10 text-foreground animate-in fade-in duration-700 bg-transparent rounded-xl min-w-0 w-full mx-auto">
            
                {/* 1. Date Filter Bar & Title */}
                <div className="flex items-center justify-between gap-4 flex-wrap mb-6">
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-foreground">
                            E-Commerce Dashboard
                        </h1>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className={cn(
                                        "h-8 gap-2 px-3 text-xs font-medium bg-card border border-border shadow-2xs text-foreground hover:bg-muted/40 rounded-lg",
                                        isComparing && "border-primary/50 ring-1 ring-primary/20 bg-primary/[0.03]"
                                    )}
                                >
                                    <CalendarIcon className="w-3.5 h-3.5 text-foreground/80" />
                                    {triggerDateDisplay}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0 bg-card border border-border rounded-2xl shadow-2xl overflow-hidden" align="end">
                                <div className="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-border/80">
                                    {/* Left sidebar: Search Input + Dynamic Presets List + Compare Toggle */}
                                    <div className="w-full sm:w-[195px] flex flex-col justify-between shrink-0 bg-muted/10">
                                        <div>
                                            {/* Search Input Bar */}
                                            <div className="p-2.5 pb-2 border-b border-border/80 bg-muted/20">
                                                <div className="relative">
                                                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/70" />
                                                    <input
                                                        type="text"
                                                        placeholder="Buscar período..."
                                                        value={presetSearchTerm}
                                                        onChange={(e) => setPresetSearchTerm(e.target.value)}
                                                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-background border border-border rounded-lg outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all placeholder:text-muted-foreground/70"
                                                    />
                                                </div>
                                            </div>

                                            {/* Presets List */}
                                            <div className="p-2 flex flex-col gap-0.5 max-h-[250px] overflow-y-auto">
                                                {filteredPresets.map((preset) => {
                                                    const isSelected = dateFilter === preset.key
                                                    return (
                                                        <button
                                                            key={preset.key}
                                                            type="button"
                                                            onClick={() => handleSelectPreset(preset)}
                                                            className={cn(
                                                                "w-full flex items-center justify-between px-3 py-2 text-xs rounded-lg transition-all cursor-pointer select-none text-left",
                                                                isSelected
                                                                    ? "bg-primary/10 text-primary font-semibold"
                                                                    : "text-foreground/80 hover:bg-muted/50 hover:text-foreground font-normal"
                                                            )}
                                                        >
                                                            <span>{preset.label}</span>
                                                            {isSelected && <Check className="w-4 h-4 text-primary stroke-[2.5]" />}
                                                        </button>
                                                    )
                                                })}
                                                {filteredPresets.length === 0 && (
                                                    <div className="p-4 text-center text-xs text-muted-foreground">
                                                        Nenhum período encontrado
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Comparative Mode Toggle & Options */}
                                        <div className="p-2.5 pt-2 border-t border-border/80 bg-muted/20 flex flex-col gap-2">
                                            <div className="flex items-center justify-between px-1">
                                                <span className="text-xs font-semibold text-foreground">
                                                    Comparar
                                                </span>
                                                <Switch 
                                                    checked={isComparing} 
                                                    onCheckedChange={(checked) => {
                                                        setIsComparing(checked)
                                                    }}
                                                />
                                            </div>

                                            {isComparing && (
                                                <div className="flex flex-col gap-1 bg-card/60 p-1 rounded-md border border-border/80">
                                                    <button
                                                        type="button"
                                                        onClick={() => setComparisonType('previous_period')}
                                                        className={cn(
                                                            "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                                                            comparisonType === 'previous_period'
                                                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                                : "text-muted-foreground hover:text-foreground"
                                                        )}
                                                    >
                                                        Período anterior
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setComparisonType('same_period_last_year')}
                                                        className={cn(
                                                            "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                                                            comparisonType === 'same_period_last_year'
                                                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                                : "text-muted-foreground hover:text-foreground"
                                                        )}
                                                    >
                                                        Ano anterior (YoY)
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setComparisonType('custom')
                                                            setActiveCalendarTab('compare')
                                                        }}
                                                        className={cn(
                                                            "w-full text-left px-2 py-1 text-[11px] rounded transition-all cursor-pointer",
                                                            comparisonType === 'custom'
                                                                ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                                                                : "text-muted-foreground hover:text-foreground"
                                                        )}
                                                    >
                                                        Personalizado
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Right: Interactive Calendar */}
                                    <div className="p-3 bg-card flex flex-col justify-between">
                                        {isComparing && comparisonType === 'custom' && (
                                            <div className="flex items-center gap-2 mb-3 pb-2 border-b border-border">
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveCalendarTab('primary')}
                                                    className={cn(
                                                        "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                                                        activeCalendarTab === 'primary'
                                                            ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                                            : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                                    )}
                                                >
                                                    Período Principal
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveCalendarTab('compare')}
                                                    className={cn(
                                                        "flex-1 text-center py-1.5 px-2 text-xs font-semibold rounded-md transition-all border cursor-pointer",
                                                        activeCalendarTab === 'compare'
                                                            ? "bg-primary text-primary-foreground border-primary shadow-xs"
                                                            : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
                                                    )}
                                                >
                                                    Período Comparado
                                                </button>
                                            </div>
                                        )}

                                        <Calendar
                                            mode="range"
                                            numberOfMonths={2}
                                            selected={
                                                isComparing && comparisonType === 'custom' && activeCalendarTab === 'compare'
                                                    ? (customCompareRange || { from: prevStartDate, to: prevEndDate })
                                                    : (customRange || { from: startDate, to: endDate })
                                            }
                                            onSelect={(range) => {
                                                if (isComparing && comparisonType === 'custom' && activeCalendarTab === 'compare') {
                                                    if (range?.from && range?.to) {
                                                        const fromDate = new Date(range.from)
                                                        fromDate.setHours(0,0,0,0)
                                                        const toDate = new Date(range.to)
                                                        toDate.setHours(23,59,59,999)
                                                        setCustomCompareRange({ from: fromDate, to: toDate })
                                                    } else if (range?.from) {
                                                        const fromDate = new Date(range.from)
                                                        fromDate.setHours(0,0,0,0)
                                                        setCustomCompareRange({ from: fromDate, to: undefined })
                                                    } else {
                                                        setCustomCompareRange(undefined)
                                                    }
                                                    return
                                                }

                                                if (range?.from && range?.to) {
                                                    const fromDate = new Date(range.from)
                                                    fromDate.setHours(0,0,0,0)
                                                    const toDate = new Date(range.to)
                                                    toDate.setHours(23,59,59,999)
                                                    setCustomRange({ from: fromDate, to: toDate })
                                                    setDateFilter('data')
                                                } else if (range?.from) {
                                                    const fromDate = new Date(range.from)
                                                    fromDate.setHours(0,0,0,0)
                                                    setCustomRange({ from: fromDate, to: undefined })
                                                } else {
                                                    setCustomRange(undefined)
                                                }
                                            }}
                                        />
                                    </div>
                                </div>

                                {/* Bottom Full-Width Footer Bar */}
                                <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/80 bg-card">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDateFilter('hoje')
                                            setCustomRange(undefined)
                                            setCalendarOpen(false)
                                        }}
                                        className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                                    >
                                        Hoje
                                    </button>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setCalendarOpen(false)}
                                            className="px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/40 rounded-lg transition-colors cursor-pointer"
                                        >
                                            Cancelar
                                        </button>
                                        <Button 
                                            size="sm" 
                                            className="h-8 px-4 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg shadow-sm"
                                            onClick={() => setCalendarOpen(false)}
                                        >
                                            Aplicar
                                        </Button>
                                    </div>
                                </div>
                            </PopoverContent>
                        </Popover>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button 
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1.5 px-3 text-xs font-medium text-muted-foreground hover:text-foreground bg-card border border-border"
                                >
                                    <EyeOff className="w-3.5 h-3.5" />
                                    Ocultar Gráficos
                                    <ChevronDown className="w-3.5 h-3.5 text-muted-foreground ml-0.5" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56 p-1.5 bg-card border border-border rounded-lg shadow-xl">
                                <div className="px-2 py-1.5 text-xs font-semibold text-foreground">
                                    Exibição de Gráficos
                                </div>
                                <DropdownMenuSeparator className="my-1" />
                                <DropdownMenuCheckboxItem
                                    checked={visibleCharts.trend}
                                    onCheckedChange={(checked) => setVisibleCharts(prev => ({ ...prev, trend: !!checked }))}
                                    className="text-xs font-medium cursor-pointer"
                                >
                                    Desempenho de Vendas
                                </DropdownMenuCheckboxItem>
                                <DropdownMenuCheckboxItem
                                    checked={visibleCharts.channels}
                                    onCheckedChange={(checked) => setVisibleCharts(prev => ({ ...prev, channels: !!checked }))}
                                    className="text-xs font-medium cursor-pointer"
                                >
                                    Canais
                                </DropdownMenuCheckboxItem>
                                <DropdownMenuCheckboxItem
                                    checked={visibleCharts.location}
                                    onCheckedChange={(checked) => setVisibleCharts(prev => ({ ...prev, location: !!checked }))}
                                    className="text-xs font-medium cursor-pointer"
                                >
                                    Localização
                                </DropdownMenuCheckboxItem>
                                <DropdownMenuSeparator className="my-1" />
                                <div className="flex items-center justify-between px-1 pt-1 pb-0.5">
                                    <button
                                        type="button"
                                        onClick={() => setVisibleCharts({ trend: true, channels: true, location: true })}
                                        className="text-[11px] text-muted-foreground hover:text-foreground font-medium px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                                    >
                                        Mostrar todos
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setVisibleCharts({ trend: false, channels: false, location: false })}
                                        className="text-[11px] text-muted-foreground hover:text-destructive font-medium px-2 py-1 rounded hover:bg-muted transition-colors cursor-pointer"
                                    >
                                        Ocultar todos
                                    </button>
                                </div>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Export Dropdown */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button 
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1.5 px-3 text-xs font-medium text-foreground bg-card border border-border hover:bg-muted/40 shadow-2xs rounded-lg"
                                >
                                    <FolderUp className="w-3.5 h-3.5 text-primary" />
                                    Exportar Relatório
                                    <ChevronDown className="w-3.5 h-3.5 opacity-60 ml-0.5" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 p-1 bg-card border border-border rounded-lg shadow-xl">
                                <DropdownMenuItem 
                                    onClick={handleExportExcel}
                                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                                >
                                    <Download className="w-3.5 h-3.5 opacity-70" />
                                    Planilha Excel (.xls)
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                    onClick={handleExportImage}
                                    className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                                >
                                    <ImageIcon className="w-3.5 h-3.5 opacity-70" />
                                    Capturar Imagem (.png)
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {/* 2. Standardized 4-Card Hero Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full items-stretch mb-6">
                    {/* Card 1: Faturamento Total */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">
                                Faturamento Total
                            </span>
                            <GrowthBadge growth={revenueGrowth} comparisonLabel={comparisonLabel} />
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {formatCurrencyWithCents(kpis?.total_revenue || 0)}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                {firstCardSubtitle}
                            </p>
                        </div>
                    </div>

                    {/* Card 2: Pedidos Consolidados */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">
                                Pedidos Consolidados
                            </span>
                            <GrowthBadge growth={ordersGrowth} comparisonLabel={comparisonLabel} />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {formatNumber(kpis?.total_orders || kpis?.total_items || 0)} <span className="text-sm font-normal text-muted-foreground">ped.</span>
                            </div>
                            {isComparing ? (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    vs. {formatNumber(prevKpis?.total_orders || prevKpis?.total_items || 0)} ped. ({comparisonLabel})
                                </p>
                            ) : (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    {dateFilter === 'hoje' || dateFilter === 'ontem' ? 'Média do mês: ' : 'Média: '}
                                    {avgOrdersPerDay || 0} ped./dia
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Card 3: Ticket Médio */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">
                                Ticket Médio
                            </span>
                            <GrowthBadge growth={ticketGrowth} comparisonLabel={comparisonLabel} />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {formatCurrencyWithCents(avgTicket)}
                            </div>
                            {isComparing ? (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    vs. {formatCurrency(prevAvgTicket)} ({comparisonLabel})
                                </p>
                            ) : (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">Por pedido pago</p>
                            )}
                        </div>
                    </div>

                    {/* Card 4: Margem Líquida */}
                    <div className="flex flex-col justify-between bg-card border border-border rounded-lg overflow-hidden shadow-2xs">
                        <div className="px-4 py-2.5 bg-muted/20 border-b border-border flex items-center justify-between shrink-0">
                            <span className="text-xs font-medium text-muted-foreground">
                                Margem Líquida
                            </span>
                            <GrowthBadge growth={marginGrowth} comparisonLabel={comparisonLabel} />
                        </div>
                        <div className="p-4 flex-1 flex flex-col justify-between">
                            <div className="text-2xl font-bold tracking-tight text-foreground font-display tabular-nums">
                                {kpis?.gross_margin_percent?.toFixed(1) || '0.0'}%
                            </div>
                            {isComparing ? (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    vs. {prevMargin.toFixed(1)}% ({comparisonLabel})
                                </p>
                            ) : (
                                <p className="text-[11px] text-muted-foreground mt-1.5 font-mono">
                                    Lucro líq: {formatCurrency(netProfitCalc)}
                                </p>
                            )}
                        </div>
                    </div>
                </div>



            {/* 3. Line Chart on Top: Desempenho de Vendas (Full Width) */}
            {visibleCharts.trend && (
                <div className="flex flex-col justify-between border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0 w-full mb-6">
                    {/* Header Bar */}
                    <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-border bg-muted/20 flex-wrap">
                        <div>
                            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                                {isComparing ? 'Comparativo de Faturamento' : 'Curva de Faturamento & Volume'}
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xl font-bold tracking-tight text-foreground font-display">
                                    {isComparing ? 'Evolução Comparativa' : 'Evolução Diária'}
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-medium">
                            {isComparing ? (
                                <>
                                    <div className="flex items-center gap-1.5 text-foreground">
                                        <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                                            style={{ backgroundColor: chartPalette?.[0] || "var(--chart-1)" }} 
                                        />
                                        <span>Atual ({formattedDateRange})</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-muted-foreground">
                                        <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-dashed border-muted-foreground" 
                                        />
                                        <span>Comparado ({formattedCompareDateRange})</span>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="flex items-center gap-1.5 text-foreground">
                                        <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                                            style={{ backgroundColor: chartPalette?.[0] || "var(--chart-1)" }} 
                                        />
                                        <span>Faturamento (BRL)</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-muted-foreground">
                                        <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                                            style={{ backgroundColor: chartPalette?.[1] || chartPalette?.[2] || "var(--chart-2)" }} 
                                        />
                                        <span>Volume de Pedidos</span>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                    
                    {/* Multi-Line Chart */}
                    <div className="p-6 flex-1 flex flex-col justify-center min-w-0">
                        <div className="h-[240px] w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={chartSeries} margin={{ top: 10, left: 0, right: 0, bottom: 0 }}>
                                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" opacity={0.6} />
                                    <XAxis 
                                        dataKey="formattedDate" 
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontFamily: 'monospace' }} 
                                        dy={8} 
                                    />
                                    <YAxis 
                                        yAxisId="revenue"
                                        axisLine={false} 
                                        tickLine={false} 
                                        tick={{ fill: 'var(--muted-foreground)', fontSize: 11, fontFamily: 'monospace' }} 
                                        tickFormatter={(v) => `R$${v >= 1000 ? (v/1000).toFixed(0) + 'k' : v}`} 
                                        dx={-8} 
                                    />
                                    <YAxis 
                                        yAxisId="orders"
                                        orientation="right"
                                        hide
                                    />
                                    <Tooltip content={<CustomLineTooltip />} cursor={{ stroke: 'var(--border)', strokeWidth: 1 }} />
                                    {isComparing ? (
                                        <>
                                            <Line 
                                                yAxisId="revenue"
                                                type="monotone" 
                                                dataKey="revenue" 
                                                name="Faturamento Atual"
                                                stroke={chartPalette?.[0] || "var(--chart-1)"} 
                                                strokeWidth={2.5} 
                                                dot={{ fill: chartPalette?.[0] || "var(--chart-1)", r: 3 }} 
                                                activeDot={{ r: 5 }} 
                                            />
                                            <Line 
                                                yAxisId="revenue"
                                                type="monotone" 
                                                dataKey="compareRevenue" 
                                                name="Faturamento Comparado"
                                                stroke="#a1a1aa" 
                                                strokeWidth={2} 
                                                strokeDasharray="4 4"
                                                dot={{ fill: "#a1a1aa", r: 2.5 }} 
                                                activeDot={{ r: 4 }} 
                                            />
                                        </>
                                    ) : (
                                        <>
                                            <Line 
                                                yAxisId="revenue"
                                                type="monotone" 
                                                dataKey="revenue" 
                                                name="Faturamento"
                                                stroke={chartPalette?.[0] || "var(--chart-1)"} 
                                                strokeWidth={2.5} 
                                                dot={{ fill: chartPalette?.[0] || "var(--chart-1)", r: 3 }} 
                                                activeDot={{ r: 5 }} 
                                            />
                                            <Line 
                                                yAxisId="orders"
                                                type="monotone" 
                                                dataKey="orders" 
                                                name="Pedidos"
                                                stroke={chartPalette?.[1] || chartPalette?.[2] || "var(--chart-2)"} 
                                                strokeWidth={2} 
                                                strokeDasharray="4 4"
                                                dot={false} 
                                                activeDot={{ r: 4 }} 
                                            />
                                        </>
                                    )}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            )}

            {/* 4. Products Table + Side Cards (Canais & Sales by Location) */}
            {(() => {
                const hasSideCards = visibleCharts.channels || visibleCharts.location

                return (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full mb-8 items-start">
                        
                        {/* Left: Produtos Vendidos Table */}
                        <div className={cn(
                            "flex flex-col min-w-0",
                            hasSideCards ? "lg:col-span-8" : "lg:col-span-12"
                        )}>
                            <div id="products-table" className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0 w-full">
                                {/* Header Bar */}
                                <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-border bg-muted/20">
                                    <h3 className="text-sm font-semibold text-foreground tracking-tight">Produtos Vendidos</h3>
                                    <div 
                                        className="flex items-center gap-2 text-xs text-muted-foreground font-medium cursor-help select-none"
                                        title={lastSyncInfo.tooltip}
                                    >
                                        <span className={cn(
                                            "w-1.5 h-1.5 rounded-full shrink-0",
                                            syncData?.status === "offline" ? "bg-amber-500" : "bg-emerald-500"
                                        )} />
                                        <span>{lastSyncInfo.text}</span>
                                    </div>
                                </div>

                                {/* Filter / Search Bar */}
                                <div className="p-4 border-b border-border bg-card flex items-center justify-between gap-4">
                                    <div className="w-full max-w-xs sm:max-w-sm">
                                        <Input
                                            placeholder="Filtrar produtos..."
                                            value={productSearch}
                                            onChange={(e) => {
                                                setProductSearch(e.target.value)
                                                setCurrentPage(1)
                                            }}
                                            className="h-8 px-3 text-xs bg-card border border-border rounded-lg placeholder:text-muted-foreground text-foreground shadow-none"
                                        />
                                    </div>
                                </div>
                                
                                {/* Table Content */}
                                <div className="w-full overflow-x-auto">
                                    <table className="w-full text-left border-collapse font-sans">
                                        <thead>
                                            <tr className="border-b border-border text-xs font-semibold text-foreground bg-card">
                                                <th className="px-6 py-3 font-semibold text-xs text-foreground cursor-pointer select-none text-left group" onClick={() => handleSort('product_name')}>
                                                    <div className="flex items-center gap-1">
                                                        Produto {getSortIcon('product_name')}
                                                    </div>
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group" onClick={() => handleSort('total_revenue')}>
                                                    <div className="flex items-center gap-1">
                                                        Faturamento {getSortIcon('total_revenue')}
                                                    </div>
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group" onClick={() => handleSort('items')}>
                                                    <div className="flex items-center gap-1">
                                                        Itens {getSortIcon('items')}
                                                    </div>
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group" onClick={() => handleSort('acos')}>
                                                    <div className="flex items-center gap-1">
                                                        ACOS {getSortIcon('acos')}
                                                    </div>
                                                </th>
                                                <th className="px-4 py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group" onClick={() => handleSort('tacos')}>
                                                    <div className="flex items-center gap-1">
                                                        TACOS {getSortIcon('tacos')}
                                                    </div>
                                                </th>
                                                <th className="px-6 py-3 font-semibold text-xs text-foreground text-left cursor-pointer select-none group" onClick={() => handleSort('margin_percent')}>
                                                    <div className="flex items-center gap-1">
                                                        Margem {getSortIcon('margin_percent')}
                                                    </div>
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredAndSortedProducts.length === 0 ? (
                                                <tr>
                                                    <td colSpan={6} className="px-6 py-10 text-center text-xs text-muted-foreground">
                                                        Nenhum produto encontrado.
                                                    </td>
                                                </tr>
                                            ) : (
                                                paginatedProducts.map((p: any, i: number) => {
                                                    const isExpanded = expandedSku === p.product_sku
                                                    const margin = p.margin_percent || 0
                                                    const skuKey = p.product_sku ? String(p.product_sku).trim() : ''
                                                    const nameKey = p.product_name ? String(p.product_name).trim().toLowerCase() : ''
                                                    const imageUrl = p.image_url || (skuKey ? imageMap.skuMap.get(skuKey) : null) || (nameKey ? imageMap.nameMap.get(nameKey) : null)

                                                    return (
                                                        <Fragment key={p.product_sku || i}>
                                                            <tr 
                                                                onClick={() => setExpandedSku(isExpanded ? null : p.product_sku)}
                                                                className="border-b border-border/60 hover:bg-muted/40 transition-colors cursor-pointer group"
                                                            >
                                                                <td className="px-6 py-3.5 text-left">
                                                                    <div className="flex items-center gap-3">
                                                                        <div className="w-8 h-8 rounded-full bg-muted/60 border border-border flex items-center justify-center text-muted-foreground shrink-0 overflow-hidden">
                                                                            {imageUrl ? (
                                                                                <img src={imageUrl} alt={p.product_name} className="w-full h-full object-cover" />
                                                                            ) : (
                                                                                <Package className="w-4 h-4 text-muted-foreground/70" />
                                                                            )}
                                                                        </div>
                                                                        <div className="min-w-0 max-w-[280px]">
                                                                            <p className="text-xs font-semibold text-foreground truncate">{p.product_name}</p>
                                                                            <p className="text-[11px] font-mono text-muted-foreground">{p.product_sku || `SKU-${startIndex + i + 1}`}</p>
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td className="px-4 py-3.5 text-left font-bold text-xs text-foreground tabular-nums">
                                                                    {formatCurrencyWithCents(p.total_revenue)}
                                                                </td>
                                                                <td className="px-4 py-3.5 text-left">
                                                                    <p className="text-xs font-medium text-foreground tabular-nums">{formatNumber(p.items_sold || p.orders_count)}</p>
                                                                    <p className="text-[10px] text-muted-foreground tabular-nums">{formatNumber(p.orders_count)} ped.</p>
                                                                </td>
                                                                <td className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                                    {p.acos ? `${p.acos.toFixed(1)}%` : '0.0%'}
                                                                </td>
                                                                <td className="px-4 py-3.5 text-left text-xs text-muted-foreground tabular-nums">
                                                                    {p.tacos ? `${p.tacos.toFixed(1)}%` : '0.0%'}
                                                                </td>
                                                                <td className="px-6 py-3.5 text-left">
                                                                    <span className={cn(
                                                                        "inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border",
                                                                        margin >= 15
                                                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40"
                                                                            : margin > 0
                                                                                ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800/40"
                                                                                : "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/40"
                                                                    )}>
                                                                        {margin.toFixed(1)}%
                                                                    </span>
                                                                </td>
                                                            </tr>
                                                            {isExpanded && (
                                                                <ProductChannelBreakdown
                                                                    sku={p.product_sku || ""}
                                                                    productName={p.product_name}
                                                                    startDate={startDate}
                                                                    endDate={endDate}
                                                                />
                                                            )}
                                                        </Fragment>
                                                    )
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Pagination Footer */}
                                <div className="border-t border-border px-6 py-3 flex items-center justify-between flex-wrap gap-4 text-xs text-muted-foreground">
                                    {/* Rows per page */}
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground">Rows per page</span>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <button
                                                    type="button"
                                                    className="h-[26px] px-2 bg-transparent border border-border rounded-md text-xs text-foreground flex items-center gap-1.5 hover:bg-muted/40 transition-colors cursor-pointer"
                                                >
                                                    <span>{pageSize}</span>
                                                    <ChevronDown className="w-3 h-3 text-muted-foreground" />
                                                </button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="start" className="min-w-[65px] p-1 bg-popover border border-border rounded-md shadow-md">
                                                {[10, 20, 50, 100].map((size) => (
                                                    <DropdownMenuItem
                                                        key={size}
                                                        onClick={() => {
                                                            setPageSize(size)
                                                            setCurrentPage(1)
                                                        }}
                                                        className={cn(
                                                            "text-xs px-2.5 py-1 rounded cursor-pointer justify-center",
                                                            pageSize === size ? "bg-muted text-foreground font-semibold" : "text-muted-foreground"
                                                        )}
                                                    >
                                                        {size}
                                                    </DropdownMenuItem>
                                                ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    {/* Range and Page Navigation */}
                                    <div className="flex items-center gap-4">
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            {filteredAndSortedProducts.length === 0 ? '0 of 0' : `${startIndex + 1} - ${endIndex} of ${filteredAndSortedProducts.length}`}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {/* Previous */}
                                            <button
                                                type="button"
                                                disabled={currentPage <= 1}
                                                onClick={() => setCurrentPage(p => Math.max(p - 1, 1))}
                                                className="w-[26px] h-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
                                            >
                                                <ChevronLeft className="w-3 h-3" />
                                            </button>

                                            {/* Pages */}
                                            {Array.from({ length: totalPages }, (_, i) => i + 1)
                                                .filter(page => {
                                                    return page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1
                                                })
                                                .map((page, idx, arr) => {
                                                    const prevPage = arr[idx - 1]
                                                    const showEllipsis = prevPage && page - prevPage > 1

                                                    return (
                                                        <Fragment key={page}>
                                                            {showEllipsis && <span className="px-1 text-xs text-muted-foreground">...</span>}
                                                            <button
                                                                type="button"
                                                                onClick={() => setCurrentPage(page)}
                                                                className={cn(
                                                                    "w-[26px] h-[26px] text-xs rounded-md flex items-center justify-center transition-colors cursor-pointer",
                                                                    currentPage === page 
                                                                        ? "border border-border bg-transparent text-foreground font-bold" 
                                                                        : "text-muted-foreground hover:text-foreground font-normal"
                                                                )}
                                                            >
                                                                {page}
                                                            </button>
                                                        </Fragment>
                                                    )
                                                })}

                                            {/* Next */}
                                            <button
                                                type="button"
                                                disabled={currentPage >= totalPages}
                                                onClick={() => setCurrentPage(p => Math.min(p + 1, totalPages))}
                                                className="w-[26px] h-[26px] rounded-md border border-border bg-transparent hover:bg-muted/40 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-muted-foreground transition-colors cursor-pointer"
                                            >
                                                <ChevronRight className="w-3 h-3" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right: Side Cards (Canais & Localização) */}
                        {hasSideCards && (
                            <div className="lg:col-span-4 flex flex-col gap-6 min-w-0">
                                {/* Card 1: Canais (Pipeline Distribution) */}
                                {visibleCharts.channels && (
                                    <div className="flex flex-col border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0">
                                        {/* Header Bar */}
                                        <div className="px-6 py-4 flex items-center justify-between border-b border-border bg-muted/20">
                                            <h3 className="text-sm font-semibold text-foreground tracking-tight">Canais</h3>
                                        </div>

                                        {/* Content */}
                                        <div className="p-6 flex-1 flex flex-col justify-center min-w-0">
                                            {channelPipelineData.length === 0 ? (
                                                <div className="text-center py-10 text-xs text-muted-foreground">
                                                    Sem vendas por canal no período.
                                                </div>
                                            ) : (
                                                <div className="flex flex-col w-full">
                                                    {/* Top Multi-Segment Stacked Progress Bar */}
                                                    <div className="w-full h-2.5 bg-muted/40 rounded-full overflow-hidden flex mb-6">
                                                        {channelPipelineData.map((c: any) => (
                                                            <div 
                                                                key={c.name}
                                                                className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full"
                                                                style={{ 
                                                                    width: `${c.share}%`, 
                                                                    backgroundColor: c.color 
                                                                }}
                                                                title={`${c.name}: ${c.orders} ped. · ${formatCurrency(c.revenue)} (${c.share.toFixed(0)}%)`}
                                                            />
                                                        ))}
                                                    </div>

                                                    {/* Channels List */}
                                                    <div className="space-y-4">
                                                        {channelPipelineData.map((item: any) => (
                                                            <div key={item.name} className="flex items-center justify-between gap-4">
                                                                {/* Left: Indicator dot, Name and Subtitle (pedidos · faturamento) */}
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span 
                                                                        className="w-2.5 h-2.5 rounded-full shrink-0" 
                                                                        style={{ backgroundColor: item.color }} 
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="text-xs font-semibold text-foreground truncate">
                                                                            {item.name}
                                                                        </p>
                                                                        <p className="text-[11px] text-muted-foreground font-normal mt-0.5">
                                                                            {item.orders} {item.orders === 1 ? 'pedido' : 'pedidos'} · {formatCurrency(item.revenue)}
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                {/* Right: Mini progress bar and Percentage */}
                                                                <div className="flex items-center gap-3 shrink-0">
                                                                    <div className="w-14 sm:w-16 h-1.5 bg-muted/60 rounded-full overflow-hidden">
                                                                        <div 
                                                                            className="h-full rounded-full transition-all duration-500"
                                                                            style={{ 
                                                                                width: `${Math.max(item.share, 4)}%`, 
                                                                                backgroundColor: item.color 
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums w-8 text-right">
                                                                        {item.share.toFixed(0)}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Card 2: Localização (Pipeline Distribution: Estados no Topo + Cidades na Lista) */}
                                {visibleCharts.location && (
                                    <div className="flex flex-col border border-border rounded-lg bg-card overflow-hidden shadow-2xs min-w-0">
                                        {/* Header Bar */}
                                        <div className="px-6 py-4 flex items-center justify-between border-b border-border bg-muted/20">
                                            <h3 className="text-sm font-semibold text-foreground tracking-tight">Localização</h3>
                                        </div>

                                        {/* Content */}
                                        <div className="p-6 flex-1 flex flex-col justify-center min-w-0">
                                            {locationPipelineData.cityItems.length === 0 ? (
                                                <div className="text-center py-10 text-xs text-muted-foreground">
                                                    Nenhuma localização registrada no período.
                                                </div>
                                            ) : (
                                                <div className="flex flex-col w-full">
                                                    {/* Top Multi-Segment Stacked Progress Bar (Estados) with Acronyms */}
                                                    <div className="flex flex-col gap-2 mb-6">
                                                        <div className="w-full h-3.5 bg-muted/40 rounded-full overflow-hidden flex shadow-inner">
                                                            {locationPipelineData.stateSegments.map((st: any) => (
                                                                <div 
                                                                    key={st.uf}
                                                                    className="h-full transition-all duration-500 first:rounded-l-full last:rounded-r-full relative flex items-center justify-center overflow-hidden"
                                                                    style={{ 
                                                                        width: `${st.share}%`, 
                                                                        backgroundColor: st.color 
                                                                    }}
                                                                    title={`${st.name} (${st.uf}): ${st.orders} ped. · ${formatCurrency(st.revenue)} (${st.share.toFixed(0)}%)`}
                                                                >
                                                                    {st.share >= 8 && (
                                                                        <span className="text-[9px] font-bold text-white/90 font-mono tracking-tight select-none">
                                                                            {st.uf}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ))}
                                                        </div>

                                                        {/* State Acronyms Legend */}
                                                        <div className="flex items-center gap-x-3 gap-y-1.5 flex-wrap pt-0.5">
                                                            {locationPipelineData.stateSegments.slice(0, 6).map((st: any) => (
                                                                <div 
                                                                    key={st.uf} 
                                                                    className="flex items-center gap-1.5 text-[11px] cursor-default" 
                                                                    title={`${st.name}: ${st.orders} ped. · ${formatCurrency(st.revenue)} (${st.share.toFixed(1)}%)`}
                                                                >
                                                                    <span 
                                                                        className="w-2 h-2 rounded-full shrink-0" 
                                                                        style={{ backgroundColor: st.color }} 
                                                                    />
                                                                    <span className="font-semibold text-foreground">{st.uf}</span>
                                                                    <span className="text-muted-foreground font-mono text-[10px]">{st.share.toFixed(0)}%</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>

                                                    {/* Cities List */}
                                                    <div className="space-y-4">
                                                        {locationPipelineData.cityItems.map((item: any) => (
                                                            <div key={item.rawName} className="flex items-center justify-between gap-4">
                                                                {/* Left: Indicator dot, City Name and Subtitle (pedidos · faturamento) */}
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span 
                                                                        className="w-2.5 h-2.5 rounded-full shrink-0" 
                                                                        style={{ backgroundColor: item.color }} 
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="text-xs font-semibold text-foreground truncate">
                                                                            {item.name}
                                                                        </p>
                                                                        <p className="text-[11px] text-muted-foreground font-normal mt-0.5">
                                                                            {item.orders} {item.orders === 1 ? 'pedido' : 'pedidos'} · {formatCurrency(item.revenue)}
                                                                        </p>
                                                                    </div>
                                                                </div>

                                                                {/* Right: Mini progress bar and Percentage */}
                                                                <div className="flex items-center gap-3 shrink-0">
                                                                    <div className="w-14 sm:w-16 h-1.5 bg-muted/60 rounded-full overflow-hidden">
                                                                        <div 
                                                                            className="h-full rounded-full transition-all duration-500"
                                                                            style={{ 
                                                                                width: `${Math.max(item.share, 4)}%`, 
                                                                                backgroundColor: item.color 
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <span className="text-xs font-mono font-medium text-muted-foreground tabular-nums w-8 text-right">
                                                                        {item.share.toFixed(0)}%
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )
            })()}
        </div>
        </div>
    )
}
