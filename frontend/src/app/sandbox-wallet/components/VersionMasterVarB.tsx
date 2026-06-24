'use client';

import React, { useState } from 'react';
import { bankAccounts, totalCurrentBalance, totalFutureReceivables, totalMobilized, totalInvested, cashFlowData, recentTransactions } from '../mockData';
import { Eye, EyeOff, ArrowDownRight, ArrowUpRight, MoreHorizontal } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, PieChart, Pie, Cell } from 'recharts';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export default function VersionMasterVarB() {
  const [showBalances, setShowBalances] = useState(true);

  // For this version, the big number is only Bancos + Marketplaces
  const liquidCash = totalCurrentBalance + totalFutureReceivables;

  const pieData = [
    { name: 'Atual (Bancos)', value: totalCurrentBalance, color: '#ededed' },
    { name: 'Futuro (Marketplaces)', value: totalFutureReceivables, color: '#4ade80' },
    { name: 'Mobilizado (Estoque)', value: totalMobilized, color: '#f5a623' },
    { name: 'Investido (Containers)', value: totalInvested, color: '#0070f3' },
  ];

  return (
    <div className="bg-[#000000] min-h-[900px] w-full font-sans text-[#ededed] animate-in fade-in duration-700">
      
      {/* Vercel App Navbar */}
      <div className="border-b border-white/[0.08] px-8 py-4 flex items-center justify-between sticky top-0 bg-black/90 backdrop-blur-md z-50">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black font-bold">▲</div>
          <span className="font-medium">Financeiro</span>
          <span className="text-white/30">/</span>
          <span className="text-white/60">Variação B (Gráfico de Distribuição)</span>
        </div>
        <button onClick={() => setShowBalances(!showBalances)} className="text-white/40 hover:text-white text-sm flex items-center gap-2 transition-colors">
          {showBalances ? <EyeOff size={16} /> : <Eye size={16} />}
          {showBalances ? 'Ocultar Valores' : 'Exibir Valores'}
        </button>
      </div>

      <div className="max-w-7xl mx-auto p-8 space-y-12">
        
        {/* 1. HEADER MODIFIED: Liquid Cash + Pie Chart */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-10 relative overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-2 gap-12">
          <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -translate-y-1/2" />
          
          <div className="relative z-10 flex flex-col justify-center">
            <h2 className="text-white/50 text-sm font-medium uppercase tracking-widest mb-3">Capital Líquido (Bancos + Mktplaces)</h2>
            <div className="flex items-baseline gap-4 mb-8">
              <p className="text-5xl md:text-7xl font-semibold tracking-tighter text-[#ededed]">
                {showBalances ? formatCurrency(liquidCash) : 'R$ ••••••'}
              </p>
            </div>

            <div className="flex gap-8 border-t border-white/5 pt-6">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-3 h-3 rounded-sm bg-[#ededed]" />
                  <span className="text-white/60 text-sm font-medium">Atual (Bancos)</span>
                </div>
                <p className="text-2xl font-semibold text-[#ededed]">{showBalances ? formatCurrency(totalCurrentBalance) : '••••'}</p>
              </div>
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-3 h-3 rounded-sm bg-[#4ade80]" />
                  <span className="text-white/60 text-sm font-medium">Futuro (Mktplaces)</span>
                </div>
                <p className="text-2xl font-semibold text-[#4ade80]">{showBalances ? formatCurrency(totalFutureReceivables) : '••••'}</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-end">
            <div className="w-full max-w-[300px] h-[250px] relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={70}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                    stroke="none"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip 
                    contentStyle={{ background: '#000', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }} 
                    formatter={(val: any) => formatCurrency(Number(val))} 
                  />
                </PieChart>
              </ResponsiveContainer>
              {/* Center text for the donut */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-white/40 text-xs uppercase tracking-widest">Global</span>
              </div>
            </div>
            
            <div className="flex flex-col gap-4 ml-8">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#ededed]" /> <span className="text-white/60 text-xs">Bancos</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#4ade80]" /> <span className="text-white/60 text-xs">Mktplaces</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#f5a623]" /> <span className="text-white/60 text-xs">Estoque</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#0070f3]" /> <span className="text-white/60 text-xs">Containers</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. THE BANK CARDS (Unchanged) */}
        <div>
          <div className="flex justify-between items-end mb-6">
            <h2 className="text-xl font-semibold text-[#ededed]">Contas Vinculadas (Ativo Líquido)</h2>
            <button className="text-sm text-white/50 hover:text-white transition-colors border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10">Adicionar Conta</button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {bankAccounts.map((account) => (
              <div key={account.id} className="p-8 border border-white/[0.08] rounded-2xl bg-[#0a0a0a] hover:border-white/20 transition-all cursor-pointer group relative overflow-hidden flex flex-col h-[220px]">
                <div className="absolute top-0 right-0 w-40 h-40 rounded-full blur-[70px] opacity-20 pointer-events-none transition-opacity group-hover:opacity-40" style={{ backgroundColor: account.color }} />
                
                <div className="flex items-center justify-between mb-auto z-10">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shadow-lg" style={{ backgroundColor: account.color, color: '#fff' }}>
                      {account.logo}
                    </div>
                    <span className="font-semibold text-lg text-[#ededed]">{account.bankName}</span>
                  </div>
                  <MoreHorizontal className="text-white/30 group-hover:text-white/70" size={20} />
                </div>

                <div className="z-10 mt-8">
                  <div className="text-white/30 font-mono text-sm tracking-[0.2em] mb-4">
                    {account.accountNumber}
                  </div>
                  <div>
                    <p className="text-white/40 text-[10px] uppercase tracking-wider mb-1">Atual</p>
                    <p className="font-semibold text-2xl text-[#ededed]">{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. FULL WIDTH BAR CHART (Unchanged) */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl">
          <div className="px-8 py-6 border-b border-white/[0.08] bg-[#000]">
            <h3 className="text-white/80 font-medium text-sm">Receitas vs Despesas (6 meses)</h3>
          </div>
          <div className="p-8 h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashFlowData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(val: any) => `${Number(val)/1000}k`} />
                <RechartsTooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{ background: '#000', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }} formatter={(val: any) => formatCurrency(Number(val))} />
                <Bar dataKey="receitas" fill="#ededed" radius={[4, 4, 0, 0]} maxBarSize={40} />
                <Bar dataKey="despesas" fill="#333" radius={[4, 4, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. FULL WIDTH TABLE (Unchanged) */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl mb-12">
          <div className="px-8 py-6 border-b border-white/[0.08] bg-[#000] flex justify-between items-center">
            <h3 className="text-white/80 font-medium text-sm">Log Bancário</h3>
            <button className="text-xs text-white/50 hover:text-[#ededed] transition-colors flex items-center gap-1">Ver todas &rarr;</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-white/40 border-b border-white/[0.08] bg-[#050505]">
                <tr>
                  <th className="px-8 py-4 font-medium">Status</th>
                  <th className="px-8 py-4 font-medium">Descrição</th>
                  <th className="px-8 py-4 font-medium">Conta</th>
                  <th className="px-8 py-4 font-medium">Data</th>
                  <th className="px-8 py-4 font-medium text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {recentTransactions.map(tx => (
                  <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors group">
                    <td className="px-8 py-5">
                      {tx.type === 'in' 
                        ? <div className="flex items-center gap-2"><ArrowDownRight size={16} className="text-[#4ade80]"/><span className="text-[#4ade80]">Entrada</span></div>
                        : <div className="flex items-center gap-2"><ArrowUpRight size={16} className="text-white/30"/><span className="text-white/50">Saída</span></div>
                      }
                    </td>
                    <td className="px-8 py-5 font-medium text-[#ededed]">{tx.description}</td>
                    <td className="px-8 py-5 text-white/50">{tx.account}</td>
                    <td className="px-8 py-5 text-white/50">{tx.date}</td>
                    <td className={`px-8 py-5 text-right tabular-nums text-base font-medium ${tx.type === 'in' ? 'text-[#4ade80]' : 'text-white/80'}`}>
                      {tx.type === 'in' ? '+' : '-'}{showBalances ? formatCurrency(tx.amount) : '••••'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
