'use client'

import { dashboardData } from "@/data/dashboard"
import {
  DashboardStatCard,
  RevenueChart,
  CalendarPanel,
  RetentionChart,
  CustomerLocations,
  LeadsManagement
} from "@/components/modules/dashboard/DashboardWidgets"

export default function Home() {
  return (
    <div className="max-w-[1600px] mx-auto py-2 px-1">
      {/* Main Grid Layout - Exact match to reference HTML nested grid */}
      <div className="grid grid-cols-12 gap-6">

        {/* Left Column (8 cols in LG screens) */}
        <div className="col-span-12 lg:col-span-8 grid grid-cols-3 gap-6">
          {/* 3 KPI Cards */}
          {dashboardData.kpis.map((kpi, index) => (
            <DashboardStatCard key={index} data={kpi} />
          ))}

          {/* Revenue Chart (Spans 3 cols) */}
          <div className="col-span-3">
            <RevenueChart data={dashboardData.revenue} />
          </div>
        </div>

        {/* Right Column (4 cols in LG screens) - Calendar */}
        <div className="col-span-12 lg:col-span-4 h-full">
          <CalendarPanel data={dashboardData.calendar} />
        </div>

        {/* Bottom Row - Nested Grid (12 cols) */}
        <div className="col-span-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <LeadsManagement data={dashboardData.leadsManagement} />
          <RetentionChart data={dashboardData.retention} />
          <CustomerLocations data={dashboardData.locations} />
        </div>

      </div>
    </div>
  )
}
