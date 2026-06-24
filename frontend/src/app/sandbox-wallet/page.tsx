'use client';

import React, { useState } from 'react';
import VersionMaster from './components/VersionMaster';
import VersionMasterVarB from './components/VersionMasterVarB';
import VersionMasterVarC from './components/VersionMasterVarC';

type TabId = 'A' | 'B' | 'C';

export default function WalletSandboxPage() {
  const [activeTab, setActiveTab] = useState<TabId>('A');

  const tabs: { id: TabId; label: string }[] = [
    { id: 'A', label: 'Master Original (Barra Empilhada + Cartões)' },
    { id: 'B', label: 'Variação B (Apenas Líquido + Gráfico Donut)' },
    { id: 'C', label: 'Variação C (Cartões Recolhidos/Accordion)' },
  ];

  return (
    <div className="p-8 space-y-8 max-w-[1600px] mx-auto bg-black text-white min-h-screen">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Carteira (Sandbox Final)</h1>
        <p className="text-white/50 text-sm">
          Ajustes finais em cima da nossa "Versão Frankenstein" vencedora.
        </p>
      </div>

      {/* Minimal pill selector */}
      <div className="flex flex-wrap gap-2">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-5 py-2 rounded-full text-sm font-medium transition-all border ${
              activeTab === tab.id
                ? 'bg-white text-black border-white shadow-md'
                : 'bg-black border-white/10 text-white/50 hover:bg-white/5 hover:text-white/80'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="border border-white/10 rounded-[2rem] overflow-hidden">
        {activeTab === 'A' && <VersionMaster />}
        {activeTab === 'B' && <VersionMasterVarB />}
        {activeTab === 'C' && <VersionMasterVarC />}
      </div>
    </div>
  );
}
