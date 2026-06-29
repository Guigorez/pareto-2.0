"use client";
import React from "react";
import { Variant1Classic } from "./components/Variant1Classic";
import { Variant2Flow } from "./components/Variant2Flow";
import { Variant3Split } from "./components/Variant3Split";
import { Variant4Drawer } from "./components/Variant4Drawer";
import { Variant5Terminal } from "./components/Variant5Terminal";

export default function SandboxMktPage() {
  const [activeTab, setActiveTab] = React.useState(1);

  return (
    <div className="min-h-screen bg-[#000000] text-[#ededed] font-sans selection:bg-white/20 pb-20">
      {/* Vercel-like Header */}
      <header className="sticky top-0 z-50 bg-black/90 backdrop-blur-md border-b border-white/[0.08] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-white/40">Acme Corp</span>
            <span className="text-white/40">/</span>
            <span className="font-semibold">Marketplace Sandbox</span>
          </div>
        </div>
        <div className="flex bg-[#0a0a0a] p-1 rounded-lg border border-white/[0.08]">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              onClick={() => setActiveTab(v)}
              className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${
                activeTab === v
                  ? "bg-white/10 text-white"
                  : "text-white/50 hover:text-white hover:bg-white/5"
              }`}
            >
              Variante {v}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="p-6 md:p-8 animate-in fade-in duration-700">
        {activeTab === 1 && <Variant1Classic />}
        {activeTab === 2 && <Variant2Flow />}
        {activeTab === 3 && <Variant3Split />}
        {activeTab === 4 && <Variant4Drawer />}
        {activeTab === 5 && <Variant5Terminal />}
      </main>
    </div>
  );
}
