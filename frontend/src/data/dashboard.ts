import { ArrowUpRight, ArrowDownRight, MoreHorizontal, Calendar as CalendarIcon, Video, MapPin, ChevronDown, Users, ArrowUp, ArrowDown, Info, MoreVertical, Search, Bell, Menu, Share2, Sparkles, Settings2, Check, Download, Upload, Cloud, ExternalLink } from "lucide-react"

export const dashboardData = {
    kpis: [
        {
            title: "Leads",
            value: "129",
            trend: "+24 vs last week",
            percentage: "8%",
            isPositive: true
        },
        {
            title: "Conversion Rate",
            value: "24%",
            trend: "+8 vs last week",
            percentage: "2%",
            isPositive: true
        },
        {
            title: "CLV",
            value: "14d",
            trend: "+1d vs last week",
            percentage: "4%",
            isPositive: false,
            info: true
        },
    ],
    revenue: {
        total: "$32.209",
        change: "+22% vs last month",
        isPositive: true,
        filters: ["1 D", "1 W", "1 M", "6 M", "1 Y", "ALL"],
        activeFilter: "1 Y",
        chartData: [28, 29, 25, 35, 32, 26, 28, 48, 25, 34, 48, 40, 42],
        highlight: {
            month: "Jan 2025",
            value: "$19.352"
        }
    },
    calendar: {
        month: "June",
        days: [
            { day: "Sun", date: 5 },
            { day: "Mon", date: 6 },
            { day: "Tue", date: 7 },
            { day: "Wed", date: 8, isActive: true },
            { day: "Thu", date: 9 },
            { day: "Fri", date: 10 },
            { day: "Sat", date: 11 },
        ],
        events: [
            {
                time: "9 am",
                title: "Mesh Weekly Meeting",
                duration: "9.00 am - 10.00 am",
                platform: "On Google Meet",
                attendees: [
                    "https://github.com/shadcn.png",
                    "https://github.com/shadcn.png",
                    "https://github.com/shadcn.png"
                ],
                extraAttendees: 7,
                type: "meeting" as const
            },
            {
                time: "10 am",
                title: "Available Time",
                duration: "10.00 am - 10.40 am",
                type: "free" as const
            },
            {
                time: "11 am",
                title: "Patreon Gamification Demo",
                duration: "10.45 am - 11.45 am",
                platform: "On Slack",
                attendees: [
                    "https://github.com/shadcn.png",
                    "https://github.com/shadcn.png",
                    "https://github.com/shadcn.png"
                ],
                type: "meeting" as const
            }
        ]
    },
    leadsManagement: {
        stages: [
            { name: "Open", count: 114, color: "bg-gray-300" },
            { name: "In Progress", count: 62, color: "bg-blue-500" },
            { name: "Lost", count: 47, color: "bg-blue-700" },
            { name: "Won", count: 38, color: "bg-gray-800 dark:bg-gray-400" },
        ]
    },
    retention: {
        rate: "95%",
        change: "+12% vs last month",
        breakdown: [
            { name: "SMEs", color: "bg-blue-400" },
            { name: "Startups", color: "bg-blue-600" },
            { name: "Enterprises", color: "bg-blue-900" }
        ]
    },
    locations: [
        { country: "Australia", percentage: "48%", flag: "🇦🇺" },
        { country: "Indonesia", percentage: "15%", flag: "🇮🇩" },
        { country: "Singapore", percentage: "7%", flag: "🇸🇬" },
    ]
}
