'use client';

import React, { useState } from 'react';
import { bankAccounts, totalCash, totalCurrentBalance, totalFutureReceivables, totalMobilized, totalInvested, cashFlowData, recentTransactions } from '../mockData';
import { Eye, EyeOff, Activity, ArrowDownRight, ArrowUpRight, MoreHorizontal, Box, Ship, CreditCard } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export default function VersionA() {
  const [showBalances, setShowBalances] = useState(true);

  return (
    <div className="bg-[#000000] min-h-[900px] w-full font-sans text-[#ededed] animate-in fade-in duration-500">
      
      {/* Navbar Simulation */}
      <div className="border-b border-white/[0.08] px-8 py-4 flex items-center justify-between sticky top-0 bg-black/80 backdrop-blur-md z-50">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black font-bold">▲</div>
          <span className="font-medium">Financeiro</span>
          <span className="text-white/30">/</span>
          <span className="text-white/60">Visão Geral</span>
        </div>
        <button onClick={() => setShowBalances(!showBalances)} className="text-white/40 hover:text-white text-sm flex items-center gap-2 transition-colors">
          {showBalances ? <EyeOff size={16} /> : <Eye size={16} />}
          {showBalances ? 'Ocultar' : 'Exibir'}
        </button>
      </div>

      <div className="max-w-7xl mx-auto p-8 space-y-8">
        
        {/* Total Wealth Header */}
        <div className="mb-2">
          <h2 className="text-white/40 text-sm font-medium uppercase tracking-widest mb-2">Patrimônio Líquido Global</h2>
          <div className="flex items-baseline gap-4">
            <p className="text-5xl font-semibold tracking-tight text-white">{showBalances ? formatCurrency(totalCash) : 'R$ ••••••'}</p>
          </div>
        </div>

        {/* Vercel Metrics Row - Now 4 blocks */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-colors group">
            <h3 className="text-white/40 text-xs font-medium uppercase tracking-widest mb-4 flex items-center gap-2">
              <CreditCard size={14} className="text-white" /> Bancos
            </h3>
            <p className="text-2xl font-medium tracking-tight text-[#ededed]">{showBalances ? formatCurrency(totalCurrentBalance) : 'R$ ••••••'}</p>
          </div>
          
          <div className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-colors group">
            <h3 className="text-[#4ade80]/50 text-xs font-medium uppercase tracking-widest mb-4 flex items-center gap-2">
              <ArrowDownRight size={14} className="text-[#4ade80]" /> Marketplaces
            </h3>
            <p className="text-2xl font-medium tracking-tight text-[#4ade80]">{showBalances ? '+' + formatCurrency(totalFutureReceivables) : 'R$ ••••••'}</p>
          </div>
          
          <div className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-colors group">
            <h3 className="text-[#f5a623]/50 text-xs font-medium uppercase tracking-widest mb-4 flex items-center gap-2">
              <Box size={14} className="text-[#f5a623]" /> Estoque
            </h3>
            <p className="text-2xl font-medium tracking-tight text-[#f5a623]">{showBalances ? formatCurrency(totalMobilized) : 'R$ ••••••'}</p>
          </div>
          
          <div className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-colors group">
            <h3 className="text-[#0070f3]/50 text-xs font-medium uppercase tracking-widest mb-4 flex items-center gap-2">
              <Ship size={14} className="text-[#0070f3]" /> Containers
            </h3>
            <p className="text-2xl font-medium tracking-tight text-[#0070f3]">{showBalances ? formatCurrency(totalInvested) : 'R$ ••••••'}</p>
          </div>
        </div>

        {/* Bank Cards */}
        <div>
          <h2 className="text-xl font-semibold mb-4 text-[#ededed]">Contas Vinculadas (Ativo Líquido)</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {bankAccounts.map((account) => (
              <div key={account.id} className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-all cursor-pointer group relative overflow-hidden flex flex-col h-[200px]">
                <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[60px] opacity-20 pointer-events-none transition-opacity group-hover:opacity-40" style={{ backgroundColor: account.color }} />
                
                <div className="flex items-center justify-between mb-auto z-10">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs" style={{ backgroundColor: account.color, color: '#fff' }}>
                      {account.logo}
                    </div>
                    <span className="font-medium text-[#ededed]">{account.bankName}</span>
                  </div>
                  <MoreHorizontal className="text-white/30 group-hover:text-white/70" size={18} />
                </div>

                <div className="z-10 mt-6">
                  <div className="text-white/30 font-mono text-sm tracking-[0.2em] mb-4">
                    {account.accountNumber}
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Atual</p>
                      <p className="font-medium text-lg text-[#ededed]">{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 50/50 Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] p-6">
            <h3 className="text-white/80 font-medium mb-6">Receitas vs Despesas (Bancos)</h3>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashFlowData} margin={{ left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="vIn" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ededed" stopOpacity={0.1}/>
                      <stop offset="100%" stopColor="#ededed" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(val) => `${val/1000}k`} />
                  <RechartsTooltip contentStyle={{ background: '#000', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', color: '#fff' }} formatter={(val: any) => formatCurrency(Number(val))} />
                  <Area type="monotone" dataKey="receitas" stroke="#ededed" strokeWidth={2} fill="url(#vIn)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] flex flex-col">
            <div className="p-6 border-b border-white/[0.08] flex justify-between items-center">
              <h3 className="text-white/80 font-medium">Atividades Bancárias Recentes</h3>
              <button className="text-xs text-white/50 hover:text-white">Ver mais</button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {recentTransactions.map(tx => (
                <div key={tx.id} className="flex items-center justify-between p-4 hover:bg-white/[0.03] rounded-lg transition-colors group">
                  <div className="flex items-center gap-4">
                    {tx.type === 'in' ? <ArrowDownRight size={16} className="text-[#4ade80]" /> : <ArrowUpRight size={16} className="text-white/30" />}
                    <div>
                      <p className="text-sm font-medium text-[#ededed]">{tx.description}</p>
                      <p className="text-xs text-white/40 mt-0.5">{tx.account} • {tx.date}</p>
                    </div>
                  </div>
                  <span className={`text-sm font-medium tabular-nums ${tx.type === 'in' ? 'text-[#ededed]' : 'text-white/50'}`}>
                    {tx.type === 'in' ? '+' : '-'}{showBalances ? formatCurrency(tx.amount) : '••••'}
                  </span>
                </div>
              ))}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
