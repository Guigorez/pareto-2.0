"use client";

import React, { useState } from "react";
import { Proposal1_Excel } from "@/components/modules/sales/sop/sandbox/Proposal1_Excel";
import { Proposal2_Drilldown } from "@/components/modules/sales/sop/sandbox/Proposal2_Drilldown";
import { Proposal3_MasterDetail } from "@/components/modules/sales/sop/sandbox/Proposal3_MasterDetail";
import { Proposal4_VisualMatrix } from "@/components/modules/sales/sop/sandbox/Proposal4_VisualMatrix";
import { Proposal5_Cards } from "@/components/modules/sales/sop/sandbox/Proposal5_Cards";
import { Proposal6_DenseHeatmap } from "@/components/modules/sales/sop/sandbox/Proposal6_DenseHeatmap";
import { Proposal7_DenseGrouped } from "@/components/modules/sales/sop/sandbox/Proposal7_DenseGrouped";
import { Proposal8_DenseSparklines } from "@/components/modules/sales/sop/sandbox/Proposal8_DenseSparklines";
import { Proposal9_DenseFastEntry } from "@/components/modules/sales/sop/sandbox/Proposal9_DenseFastEntry";
import { Proposal10_GroupedHeatmap } from "@/components/modules/sales/sop/sandbox/Proposal10_GroupedHeatmap";
import { Proposal11_MultiLevelTree } from "@/components/modules/sales/sop/sandbox/Proposal11_MultiLevelTree";
import { Proposal12_GroupedBulkActions } from "@/components/modules/sales/sop/sandbox/Proposal12_GroupedBulkActions";
import { Beaker, LayoutGrid, List, PanelRight, Table, Rows, Activity, FolderTree, LineChart, FastForward, Zap, Layers } from "lucide-react";

export default function SandboxSOPPage() {
  const [activeTab, setActiveTab] = useState(1);

  const tabs = [
    { id: 1, name: "V1: Densa", icon: <Table className="w-4 h-4" /> },
    { id: 7, name: "V7: Grouped", icon: <FolderTree className="w-4 h-4" /> },
    { id: 10, name: "V10: Grouped Heatmap", icon: <Activity className="w-4 h-4 text-red-400" /> },
    { id: 11, name: "V11: Multi-Level", icon: <Layers className="w-4 h-4" /> },
    { id: 12, name: "V12: Bulk Actions", icon: <Zap className="w-4 h-4 text-amber-400" /> },
    { id: 6, name: "V6: Densa (Heatmap)", icon: <Activity className="w-4 h-4" /> },
    { id: 8, name: "V8: Densa (Sparklines)", icon: <LineChart className="w-4 h-4" /> },
    { id: 9, name: "V9: Densa (Fast Entry)", icon: <FastForward className="w-4 h-4" /> },
    { id: 2, name: "V2: Expansível", icon: <Rows className="w-4 h-4" /> },
    { id: 3, name: "V3: Master-Detail", icon: <PanelRight className="w-4 h-4" /> },
    { id: 4, name: "V4: Matriz Visual", icon: <List className="w-4 h-4" /> },
    { id: 5, name: "V5: Cards", icon: <LayoutGrid className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-screen w-full bg-slate-100 dark:bg-[#000000] font-sans">
      
      {/* Sandbox Header */}
      <div className="bg-slate-900 text-white p-4 shrink-0 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-emerald-500/20 text-emerald-400 p-2 rounded-lg">
            <Beaker className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold">Laboratório de UX: S&OP</h1>
            <p className="text-xs text-slate-400">5 Propostas de Layout para análise</p>
          </div>
        </div>
        
        {/* Navigation Tabs */}
        <div className="flex bg-black/30 p-1 rounded-lg">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm rounded-md transition-colors ${
                activeTab === tab.id 
                ? 'bg-emerald-600 text-white font-medium shadow-sm' 
                : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              {tab.icon}
              {tab.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden relative">
        {activeTab === 1 && <Proposal1_Excel />}
        {activeTab === 7 && <Proposal7_DenseGrouped />}
        {activeTab === 10 && <Proposal10_GroupedHeatmap />}
        {activeTab === 11 && <Proposal11_MultiLevelTree />}
        {activeTab === 12 && <Proposal12_GroupedBulkActions />}
        {activeTab === 6 && <Proposal6_DenseHeatmap />}
        {activeTab === 8 && <Proposal8_DenseSparklines />}
        {activeTab === 9 && <Proposal9_DenseFastEntry />}
        {activeTab === 2 && <Proposal2_Drilldown />}
        {activeTab === 3 && <Proposal3_MasterDetail />}
        {activeTab === 4 && <Proposal4_VisualMatrix />}
        {activeTab === 5 && <Proposal5_Cards />}
      </div>
      
    </div>
  );
}
