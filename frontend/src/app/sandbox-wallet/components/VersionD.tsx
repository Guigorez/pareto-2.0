'use client';

import React, { useState } from 'react';
import { bankAccounts, totalCash, totalCurrentBalance, totalFutureReceivables, totalMobilized, totalInvested, cashFlowData, recentTransactions } from '../mockData';
import { Eye, EyeOff, ArrowDownRight, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export default function VersionD() {
  const [showBalances, setShowBalances] = useState(true);

  // Calculate percentages for the stacked bar
  const pctCurrent = (totalCurrentBalance / totalCash) * 100;
  const pctFuture = (totalFutureReceivables / totalCash) * 100;
  const pctMobilized = (totalMobilized / totalCash) * 100;
  const pctInvested = (totalInvested / totalCash) * 100;

  return (
    <div className="bg-[#000000] min-h-[900px] w-full font-sans text-[#ededed] animate-in fade-in duration-500">
      
      {/* Vercel Overview Header */}
      <div className="border-b border-white/[0.08] px-8 py-6 bg-black">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black font-bold">▲</div>
            <span className="font-medium text-lg">Composição de Caixa</span>
          </div>
          <button onClick={() => setShowBalances(!showBalances)} className="text-white/40 hover:text-white transition-colors p-2 rounded-md hover:bg-white/5 flex items-center gap-2 text-sm font-medium">
            {showBalances ? <EyeOff size={16} /> : <Eye size={16} />}
            {showBalances ? 'Ocultar' : 'Exibir'}
          </button>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-8 space-y-12">
        
        {/* Massive Usage/Storage style Breakdown */}
        <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] p-8 relative overflow-hidden">
          {/* subtle background glow */}
          <div className="absolute top-0 right-1/4 w-[500px] h-[500px] bg-white/5 rounded-full blur-[120px] pointer-events-none -translate-y-1/2" />
          
          <div className="relative z-10 mb-8">
            <h2 className="text-white/50 text-sm font-medium uppercase tracking-widest mb-2">Patrimônio Consolidado</h2>
            <div className="flex items-baseline gap-4">
              <p className="text-5xl md:text-7xl font-semibold tracking-tight text-[#ededed]">
                {showBalances ? formatCurrency(totalCash) : 'R$ ••••••'}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-white/50 bg-white/5 px-3 py-1 rounded-full border border-white/10">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" /> Ao vivo
              </div>
            </div>
          </div>

          {/* Stacked Progress Bar */}
          <div className="relative z-10 w-full h-4 bg-white/5 rounded-full overflow-hidden flex mb-8 border border-white/10 shadow-inner">
            <div style={{ width: `${pctCurrent}%` }} className="h-full bg-[#ededed] border-r border-[#0a0a0a] transition-all duration-1000" />
            <div style={{ width: `${pctFuture}%` }} className="h-full bg-[#4ade80] border-r border-[#0a0a0a] transition-all duration-1000 delay-100" />
            <div style={{ width: `${pctMobilized}%` }} className="h-full bg-[#f5a623] border-r border-[#0a0a0a] transition-all duration-1000 delay-200" />
            <div style={{ width: `${pctInvested}%` }} className="h-full bg-[#0070f3] transition-all duration-1000 delay-300" />
          </div>

          {/* Breakdown Legend Grid */}
          <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-6 pt-4 border-t border-white/5">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#ededed]" />
                <span className="text-white/60 text-sm font-medium">Atual (Bancos)</span>
              </div>
              <p className="text-2xl font-medium text-[#ededed]">{showBalances ? formatCurrency(totalCurrentBalance) : '••••'}</p>
              <p className="text-white/30 text-xs mt-1">{pctCurrent.toFixed(1)}% do total</p>
            </div>
            
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#4ade80]" />
                <span className="text-white/60 text-sm font-medium">Futuro (Marketplaces)</span>
              </div>
              <p className="text-2xl font-medium text-[#4ade80]">{showBalances ? formatCurrency(totalFutureReceivables) : '••••'}</p>
              <p className="text-white/30 text-xs mt-1">{pctFuture.toFixed(1)}% do total</p>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#f5a623]" />
                <span className="text-white/60 text-sm font-medium">Mobilizado (Estoque)</span>
              </div>
              <p className="text-2xl font-medium text-[#f5a623]">{showBalances ? formatCurrency(totalMobilized) : '••••'}</p>
              <p className="text-white/30 text-xs mt-1">{pctMobilized.toFixed(1)}% do total</p>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#0070f3]" />
                <span className="text-white/60 text-sm font-medium">Investido (Containers)</span>
              </div>
              <p className="text-2xl font-medium text-[#0070f3]">{showBalances ? formatCurrency(totalInvested) : '••••'}</p>
              <p className="text-white/30 text-xs mt-1">{pctInvested.toFixed(1)}% do total</p>
            </div>
          </div>
        </div>

        {/* Bank Cards Grid (Showing just the "Atual" / "Futuro" parts) */}
        <div>
          <h2 className="text-lg font-medium text-[#ededed] mb-4">Composição Bancária (Atual + Futuro)</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {bankAccounts.map((account) => (
              <div key={account.id} className="p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-all cursor-pointer group">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-8 h-8 rounded-md flex items-center justify-center font-bold text-xs" style={{ backgroundColor: account.color, color: '#fff' }}>
                    {account.logo}
                  </div>
                  <span className="font-medium text-[#ededed]">{account.bankName}</span>
                </div>
                <div className="text-white/30 font-mono text-sm tracking-widest mb-6">
                  {account.accountNumber}
                </div>
                <div className="flex justify-between items-end">
                  <div>
                    <p className="text-white/40 text-[10px] uppercase tracking-widest mb-1">Saldo Atual</p>
                    <p className="font-medium text-lg text-[#ededed]">{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-white/40 text-[10px] uppercase tracking-widest mb-1">A Receber</p>
                    <p className="font-medium text-sm text-[#4ade80]">+{showBalances ? formatCurrency(account.futureReceivables) : '••••'}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Chart & Log split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] p-6">
            <h3 className="text-white/80 font-medium mb-6">Fluxo de Caixa Mensal</h3>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cashFlowData} margin={{ left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="vInD" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ededed" stopOpacity={0.1}/>
                      <stop offset="100%" stopColor="#ededed" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="vOutD" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#333" stopOpacity={0.3}/>
                      <stop offset="100%" stopColor="#333" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(val) => `${val/1000}k`} />
                  <RechartsTooltip contentStyle={{ background: '#000', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', color: '#fff' }} formatter={(val: any) => formatCurrency(Number(val))} />
                  <Area type="monotone" dataKey="receitas" stroke="#ededed" strokeWidth={2} fill="url(#vInD)" />
                  <Area type="monotone" dataKey="despesas" stroke="#333" strokeWidth={2} fill="url(#vOutD)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] flex flex-col">
            <div className="p-6 border-b border-white/[0.08] flex justify-between items-center">
              <h3 className="text-white/80 font-medium">Log de Transações</h3>
              <button className="text-xs text-white/50 hover:text-white">Expandir</button>
            </div>
            <div className="flex-1 overflow-y-auto p-2">
              {recentTransactions.map(tx => (
                <div key={tx.id} className="flex items-center justify-between p-4 hover:bg-white/[0.03] rounded-lg transition-colors group">
                  <div className="flex items-center gap-4">
                    {tx.type === 'in' ? <ArrowDownRight size={16} className="text-[#4ade80]" /> : <ArrowUpRight size={16} className="text-white/30" />}
                    <div>
                      <p className="text-sm font-medium text-[#ededed]">{tx.description}</p>
                      <p className="text-[10px] text-white/40 mt-1 uppercase tracking-wider">{tx.account} • {tx.date}</p>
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
