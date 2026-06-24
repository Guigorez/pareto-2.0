'use client';

import React, { useState } from 'react';
import { bankAccounts, totalCash, totalCurrentBalance, totalFutureReceivables, totalMobilized, totalInvested, cashFlowData, recentTransactions } from '../mockData';
import { Eye, EyeOff, ArrowDownRight, ArrowUpRight, MoreHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export default function VersionMasterVarC() {
  const [showBalances, setShowBalances] = useState(true);
  
  // Track expanded cards
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});

  const toggleCard = (id: number) => {
    setExpandedCards(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const pctCurrent = (totalCurrentBalance / totalCash) * 100;
  const pctFuture = (totalFutureReceivables / totalCash) * 100;
  const pctMobilized = (totalMobilized / totalCash) * 100;
  const pctInvested = (totalInvested / totalCash) * 100;

  return (
    <div className="bg-[#000000] min-h-[900px] w-full font-sans text-[#ededed] animate-in fade-in duration-700">
      
      {/* Vercel App Navbar */}
      <div className="border-b border-white/[0.08] px-8 py-4 flex items-center justify-between sticky top-0 bg-black/90 backdrop-blur-md z-50">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-black font-bold">▲</div>
          <span className="font-medium">Financeiro</span>
          <span className="text-white/30">/</span>
          <span className="text-white/60">Variação C (Contas Recolhidas)</span>
        </div>
        <button onClick={() => setShowBalances(!showBalances)} className="text-white/40 hover:text-white text-sm flex items-center gap-2 transition-colors">
          {showBalances ? <EyeOff size={16} /> : <Eye size={16} />}
          {showBalances ? 'Ocultar Valores' : 'Exibir Valores'}
        </button>
      </div>

      <div className="max-w-7xl mx-auto p-8 space-y-12">
        
        {/* 1. HEADER (Unchanged from Master) */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] p-10 relative overflow-hidden shadow-2xl">
          <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-white/5 rounded-full blur-[150px] pointer-events-none -translate-y-1/2" />
          
          <div className="relative z-10 mb-10">
            <h2 className="text-white/50 text-sm font-medium uppercase tracking-widest mb-3">Patrimônio Consolidado</h2>
            <div className="flex items-baseline gap-4">
              <p className="text-6xl md:text-8xl font-semibold tracking-tighter text-[#ededed]">
                {showBalances ? formatCurrency(totalCash) : 'R$ ••••••'}
              </p>
              <div className="flex items-center gap-2 text-xs text-blue-400 bg-blue-500/10 px-3 py-1.5 rounded-full border border-blue-500/20">
                <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" /> Ao vivo
              </div>
            </div>
          </div>

          <div className="relative z-10 w-full h-4 bg-white/5 rounded-full overflow-hidden flex mb-8 border border-white/10">
            <div style={{ width: `${pctCurrent}%` }} className="h-full bg-[#ededed] border-r border-[#0a0a0a]" />
            <div style={{ width: `${pctFuture}%` }} className="h-full bg-[#4ade80] border-r border-[#0a0a0a]" />
            <div style={{ width: `${pctMobilized}%` }} className="h-full bg-[#f5a623] border-r border-[#0a0a0a]" />
            <div style={{ width: `${pctInvested}%` }} className="h-full bg-[#0070f3]" />
          </div>

          <div className="relative z-10 grid grid-cols-2 md:grid-cols-4 gap-8 pt-6 border-t border-white/5">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#ededed]" />
                <span className="text-white/60 text-sm font-medium">Atual (Bancos)</span>
              </div>
              <p className="text-3xl font-semibold text-[#ededed]">{showBalances ? formatCurrency(totalCurrentBalance) : '••••'}</p>
            </div>
            
            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#4ade80]" />
                <span className="text-white/60 text-sm font-medium">Futuro (Marketplaces)</span>
              </div>
              <p className="text-3xl font-semibold text-[#4ade80]">{showBalances ? formatCurrency(totalFutureReceivables) : '••••'}</p>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#f5a623]" />
                <span className="text-white/60 text-sm font-medium">Mobilizado (Estoque)</span>
              </div>
              <p className="text-3xl font-semibold text-[#f5a623]">{showBalances ? formatCurrency(totalMobilized) : '••••'}</p>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-3 h-3 rounded-sm bg-[#0070f3]" />
                <span className="text-white/60 text-sm font-medium">Investido (Containers)</span>
              </div>
              <p className="text-3xl font-semibold text-[#0070f3]">{showBalances ? formatCurrency(totalInvested) : '••••'}</p>
            </div>
          </div>
        </div>

        {/* 2. THE BANK CARDS (MODIFIED: ACCORDION STYLE) */}
        <div>
          <div className="flex justify-between items-end mb-6">
            <h2 className="text-xl font-semibold text-[#ededed]">Contas Vinculadas (Ativo Líquido)</h2>
            <button className="text-sm text-white/50 hover:text-white transition-colors border border-white/10 px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10">Adicionar Conta</button>
          </div>
          
          <div className="space-y-4">
            {bankAccounts.map((account) => {
              const isExpanded = expandedCards[account.id] || false;
              
              return (
                <div 
                  key={account.id} 
                  className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] transition-all cursor-pointer overflow-hidden group"
                >
                  {/* Compact Header (Always visible) */}
                  <div 
                    className="p-6 flex items-center justify-between hover:bg-white/[0.02]"
                    onClick={() => toggleCard(account.id)}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shadow-sm" style={{ backgroundColor: account.color, color: '#fff' }}>
                        {account.logo}
                      </div>
                      <span className="font-semibold text-[#ededed]">{account.bankName}</span>
                      <span className="text-white/30 font-mono text-xs tracking-widest hidden md:inline ml-4">{account.accountNumber}</span>
                    </div>
                    
                    <div className="flex items-center gap-6">
                      <div className="text-right">
                        <p className="text-white/40 text-[10px] uppercase tracking-wider mb-0.5 hidden md:block">Saldo Atual</p>
                        <p className="font-semibold text-[#ededed]">{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                      </div>
                      <button className="text-white/30 hover:text-white transition-colors">
                        {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Content */}
                  {isExpanded && (
                    <div className="p-6 pt-0 border-t border-white/[0.04] bg-[#050505] relative">
                      <div className="absolute top-0 right-0 w-32 h-32 rounded-full blur-[50px] opacity-10 pointer-events-none" style={{ backgroundColor: account.color }} />
                      
                      <div className="mt-6 flex flex-col md:flex-row gap-8 relative z-10">
                        <div>
                          <p className="text-white/40 text-xs mb-1">Limite do Cartão ({account.brand})</p>
                          <p className="font-medium text-[#ededed]">R$ 15.000,00</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-xs mb-1">Fatura Atual</p>
                          <p className="font-medium text-red-400">R$ 3.420,00</p>
                        </div>
                        <div>
                          <p className="text-white/40 text-xs mb-1">A Receber (Marketplaces)</p>
                          <p className="font-medium text-[#4ade80]">+{showBalances ? formatCurrency(account.futureReceivables) : '••••'}</p>
                        </div>
                        <div className="ml-auto flex items-center gap-4">
                           <button className="text-xs border border-white/20 px-4 py-2 rounded-lg hover:bg-white/10 transition-colors">Ver Extrato</button>
                           <button className="text-xs border border-white/20 px-4 py-2 rounded-lg hover:bg-white/10 transition-colors">Ajustar Saldo</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. FULL WIDTH BAR CHART (Unchanged) */}
        <div className="border border-white/[0.08] rounded-2xl bg-[#0a0a0a] overflow-hidden shadow-xl mt-12">
          <div className="px-8 py-6 border-b border-white/[0.08] bg-[#000]">
            <h3 className="text-white/80 font-medium text-sm">Receitas vs Despesas (6 meses)</h3>
          </div>
          <div className="p-8 h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashFlowData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(val) => `${val/1000}k`} />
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
