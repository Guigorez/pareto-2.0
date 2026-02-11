'use client'

import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
    MoreHorizontal,
    MoreVertical,
    Info,
    ArrowUp,
    ArrowDown,
    ChevronRight,
    Search,
    Video,
    MessageSquare,
    Plus,
    Minus,
    ChevronDown
} from "lucide-react"
import { cn } from "@/lib/utils"

// --- Types ---

export interface KpiData {
    title: string
    value: string
    trend: string
    percentage: string
    isPositive: boolean
    info?: boolean
}

export interface RevenueData {
    total: string
    change: string
    isPositive: boolean
    filters: string[]
    activeFilter: string
    chartData: number[]
    highlight: {
        month: string
        value: string
    }
}

export interface CalendarData {
    month: string
    days: {
        day: string
        date: number
        isActive?: boolean
    }[]
    events: {
        time: string
        title: string
        duration: string
        platform?: string
        attendees?: string[]
        extraAttendees?: number
        type: "meeting" | "free"
    }[]
}

export interface LeadsData {
    stages: {
        name: string
        count: number
        color: string
    }[]
}

export interface RetentionData {
    rate: string
    change: string
    breakdown: {
        name: string
        color: string
    }[]
}

export interface LocationData {
    country: string
    percentage: string
    flag: string
}

// --- Components ---

export function DashboardStatCard({ data }: { data: KpiData }) {
    return (
        <Card className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl">
            <CardContent className="p-5">
                <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-1">
                        <span className="text-sm font-medium text-slate-600 dark:text-slate-400">{data.title}</span>
                        {data.info && <Info className="h-3 w-3 text-slate-400" />}
                    </div>
                    <span className={cn(
                        "text-xs font-bold px-2 py-0.5 rounded flex items-center gap-0.5",
                        data.isPositive
                            ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400"
                            : "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400"
                    )}>
                        {data.isPositive ? <ArrowUp className="h-[10px] w-[10px]" /> : <ArrowDown className="h-[10px] w-[10px]" />}
                        {data.percentage}
                    </span>
                </div>
                <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-bold text-slate-900 dark:text-white">{data.value}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{data.trend}</span>
                </div>
            </CardContent>
        </Card>
    )
}

export function RevenueChart({ data }: { data: RevenueData }) {
    return (
        <Card className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl h-full">
            <CardContent className="p-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="text-sm font-medium text-slate-900 dark:text-white">Revenue</span>
                            <span className="text-slate-400 text-xs">↕</span>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-bold text-slate-900 dark:text-white">{data.total}</span>
                            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">{data.change}</span>
                        </div>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800 p-0.5 rounded-lg flex text-xs font-medium overflow-x-auto border border-slate-200 dark:border-slate-700">
                        {data.filters.map(filter => (
                            <button
                                key={filter}
                                className={cn(
                                    "px-3 py-1 rounded transition-all whitespace-nowrap",
                                    filter === data.activeFilter
                                        ? "bg-white dark:bg-slate-600 text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-500"
                                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                                )}
                            >
                                {filter}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Simulated Chart Area to match reference - Image Simulation for perfect fidelity as requested */}
                <div className="h-64 w-full relative bg-white dark:bg-slate-800/20 rounded-lg flex items-center justify-center border border-dashed border-slate-200">
                    <div className="absolute inset-x-0 bottom-0 h-48 flex items-end justify-between px-2 opacity-50">
                        {/* Fake bars/lines for visual structure if needed, or keeping it clean */}
                        <div className="w-full h-full relative">
                            {/* SVG Simulation of the line chart */}
                            <svg viewBox="0 0 100 40" className="w-full h-full stroke-[#1e3a8a] dark:stroke-blue-400 fill-none stroke-[0.5]" preserveAspectRatio="none">
                                <path d="M0,30 C10,30 10,20 20,25 C30,30 30,35 40,20 C50,5 60,30 70,15 C80,0 90,20 100,25" />
                            </svg>
                        </div>
                    </div>

                    {/* Floating Tooltip Simulation */}
                    <div className="absolute top-1/2 left-[60%] transform -translate-x-1/2 -translate-y-1/2 bg-slate-900 dark:bg-slate-700 text-white p-3 rounded-lg shadow-xl z-10 border border-slate-700 w-32">
                        <div className="text-xs text-slate-400 mb-1">{data.highlight.month}</div>
                        <div className="text-xl font-bold">{data.highlight.value}</div>
                        <div className="absolute top-1/2 -right-1.5 w-3 h-3 bg-slate-900 dark:bg-slate-700 transform rotate-45 -translate-y-1/2 border-t border-r border-slate-700"></div>
                    </div>

                    {/* Dashed Line */}
                    <div className="absolute top-0 bottom-0 left-[62%] border-l-2 border-dashed border-slate-800 dark:border-slate-400 opacity-20 pointer-events-none"></div>
                    <div className="absolute top-[48%] left-[61.6%] w-3 h-3 bg-white border-2 border-blue-600 rounded-full z-20"></div>
                </div>
            </CardContent>
        </Card>
    )
}

export function CalendarPanel({ data }: { data: CalendarData }) {
    return (
        <Card className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl h-full flex flex-col bg-white dark:bg-slate-900">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <h3 className="font-semibold text-slate-900 dark:text-white">Calendar</h3>
                <button className="flex items-center gap-1 text-xs font-medium border border-slate-200 dark:border-slate-800 px-2 py-1 rounded bg-slate-50 dark:bg-slate-800 hover:bg-slate-100">
                    {data.month}
                    <ChevronDown className="h-3 w-3" />
                </button>
            </div>

            {/* Days Grid */}
            <div className="px-4 py-3 grid grid-cols-7 text-center text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                {data.days.map((d, i) => (
                    <div key={i} className="flex flex-col gap-2 items-center">
                        <span className="opacity-70">{d.day}</span>
                        <div className={cn(
                            "py-1 font-medium relative w-full flex justify-center",
                            d.isActive ? "font-bold text-slate-900 dark:text-white" : ""
                        )}>
                            {d.date}
                            {d.isActive && <div className="absolute -bottom-1 w-4 h-0.5 bg-slate-900 dark:bg-white rounded-full"></div>}
                        </div>
                    </div>
                ))}
            </div>

            {/* Events List */}
            <div className="flex-1 p-4 space-y-4 overflow-y-auto max-h-[600px] scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                {data.events.map((event, i) => (
                    <div key={i} className="flex gap-4 group">
                        <div className="text-xs text-slate-500 w-10 pt-1">{event.time}</div>
                        {event.type === 'free' ? (
                            <div className="flex-1 py-1">
                                <div className="h-0.5 w-full bg-blue-100 dark:bg-blue-900/30 relative top-2"></div>
                                <div className="mt-2">
                                    <h4 className="text-sm font-medium text-slate-900 dark:text-white">{event.title}</h4>
                                    <p className="text-xs text-slate-500">{event.duration}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3 rounded-lg hover:shadow-sm transition-shadow">
                                <div className="flex justify-between items-start mb-2">
                                    <div>
                                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{event.title}</h4>
                                        <p className="text-xs text-slate-500">{event.duration}</p>
                                    </div>
                                    {/* Icon based on platform simulation */}
                                    {event.platform?.includes("Meet") && <Video className="h-3 w-3 text-rose-500" />}
                                    {event.platform?.includes("Slack") && <MessageSquare className="h-3 w-3 text-orange-500" />}
                                </div>
                                <div className="flex justify-between items-center mt-3">
                                    <div className="flex -space-x-2">
                                        {event.attendees?.map((src, idx) => (
                                            <Avatar key={idx} className="h-6 w-6 border-2 border-white dark:border-slate-800">
                                                <AvatarImage src={src} />
                                                <AvatarFallback>U</AvatarFallback>
                                            </Avatar>
                                        ))}
                                        {event.extraAttendees && (
                                            <div className="w-6 h-6 rounded-full border-2 border-white dark:border-slate-800 bg-slate-200 dark:bg-slate-600 text-[9px] flex items-center justify-center font-bold text-slate-600 dark:text-slate-200">
                                                +{event.extraAttendees}
                                            </div>
                                        )}
                                    </div>
                                    {event.platform && (
                                        <button className="flex items-center gap-1 text-[10px] px-2 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded text-slate-600 dark:text-slate-300">
                                            {event.platform}
                                            <ChevronRight className="h-2 w-2" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </Card>
    )
}

export function LeadsManagement({ data }: { data: LeadsData }) {
    return (
        <Card className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl h-full flex flex-col">
            <CardContent className="p-5 flex-1 flex flex-col">
                <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Leads Management</h3>
                <div className="bg-slate-50 dark:bg-slate-800 p-1 rounded-lg flex mb-4 text-xs font-medium border border-slate-200">
                    <button className="flex-1 bg-white dark:bg-slate-600 shadow-sm rounded py-1.5 text-slate-900 dark:text-white border border-slate-200">Status</button>
                    <button className="flex-1 text-slate-500 dark:text-slate-400 py-1.5">Sources</button>
                    <button className="flex-1 text-slate-500 dark:text-slate-400 py-1.5">Qualification</button>
                </div>

                {/* Progress Bar */}
                <div className="flex gap-2 mb-4">
                    {data.stages.map((stage, i) => (
                        <div key={i} className={cn("h-1.5 flex-1 rounded-full", stage.color)}></div>
                    ))}
                </div>

                {/* Grid */}
                <div className="grid grid-cols-2 gap-4 flex-1">
                    {data.stages.map((stage, i) => (
                        <div key={i} className="border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                            <div className={cn("w-6 h-1 rounded-full mb-2", stage.color)}></div>
                            <div className="text-xs text-slate-900 dark:text-white font-medium mb-1">{stage.name}</div>
                            <div className="text-sm">
                                <span className="font-bold text-slate-900 dark:text-white">{stage.count}</span> <span className="text-xs text-slate-500">leads</span>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}

export function RetentionChart({ data }: { data: RetentionData }) {
    return (
        <Card className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl">
            <CardContent className="p-5">
                <div className="flex justify-between items-start mb-2">
                    <h3 className="font-semibold text-slate-900 dark:text-white">Retention Rate</h3>
                    <button className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50">
                        <MoreVertical className="h-4 w-4 text-slate-500" />
                    </button>
                </div>
                <div className="mb-4">
                    <div className="flex items-baseline gap-2 mb-2">
                        <span className="text-2xl font-bold text-slate-900 dark:text-white">{data.rate}</span>
                        <span className="text-xs text-slate-500">{data.change}</span>
                    </div>
                    <div className="flex gap-4 text-[10px] text-slate-500">
                        {data.breakdown.map((item, i) => (
                            <div key={i} className="flex items-center gap-1">
                                <div className={cn("w-1.5 h-1.5 rounded-full", item.color)}></div>
                                {item.name}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Simulated Bars - Using deterministic values to avoid hydration mismatch */}
                <div className="h-32 w-full mt-4 flex items-end justify-between gap-2 px-2">
                    {[1, 2, 3, 4, 5, 6, 7].map((bar, i) => (
                        <div key={i} className="flex gap-1 items-end h-full w-full justify-center">
                            <div className="w-1.5 bg-blue-400 rounded-t-sm" style={{ height: `${(i * 5 + 20) % 40 + 20}%` }}></div>
                            <div className="w-1.5 bg-blue-600 rounded-t-sm" style={{ height: `${(i * 7 + 30) % 40 + 30}%` }}></div>
                            <div className="w-1.5 bg-blue-900 rounded-t-sm" style={{ height: `${(i * 3 + 10) % 30 + 10}%` }}></div>
                        </div>
                    ))}
                </div>
                <div className="flex justify-between text-[10px] text-slate-400 mt-2 px-1">
                    <span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span><span>Jul</span>
                </div>
            </CardContent>
        </Card>
    )
}

export function CustomerLocations({ data }: { data: LocationData[] }) {
    return (
        <Card className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-800 shadow-sm rounded-xl h-full flex flex-col relative overflow-hidden">
            <div className="p-5 flex justify-between items-start relative z-10">
                <h3 className="font-semibold text-slate-900 dark:text-white">Top Customer Locations</h3>
                <button className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 bg-white">
                    <MoreVertical className="h-4 w-4 text-slate-500" />
                </button>
            </div>

            {/* Map Placeholder */}
            <div className="h-32 w-full relative mb-4 bg-white dark:bg-slate-800/50 flex items-center justify-center border-y border-slate-100">
                <span className="text-xs text-slate-400 uppercase tracking-widest">Interactive Map</span>
                {/* Overlay simulating controls */}
                <div className="absolute top-2 left-2 flex flex-col bg-white dark:bg-slate-800 rounded border border-slate-200 shadow-sm">
                    <button className="p-1 hover:bg-slate-50 border-b border-slate-200"><Plus className="h-3 w-3" /></button>
                    <button className="p-1 hover:bg-slate-50"><Minus className="h-3 w-3" /></button>
                </div>
            </div>

            <div className="p-5 pt-0 space-y-3 relative z-10 flex-1">
                {data.map((loc, i) => (
                    <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold w-4 text-slate-500">{i + 1}.</span>
                            <span className="text-lg">{loc.flag}</span>
                            <span className="text-sm font-medium text-slate-900 dark:text-white">{loc.country}</span>
                        </div>
                        <span className={cn(
                            "text-sm font-medium",
                            i === 0 ? "text-blue-500" : "text-slate-500"
                        )}>{loc.percentage}</span>
                    </div>
                ))}
            </div>
        </Card>
    )
}
