'use client';

import React, { useState } from 'react';
import { bankAccounts, totalCash, totalCurrentBalance, totalFutureReceivables, totalMobilized, totalInvested, cashFlowData, recentTransactions } from '../mockData';
import { Eye, EyeOff, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
};

export default function VersionB() {
  const [showBalances, setShowBalances] = useState(true);

  return (
    <div className="bg-[#000000] min-h-[900px] w-full font-sans text-[#ededed] animate-in fade-in duration-500">
      
      {/* Vercel Project Header Style */}
      <div className="border-b border-white/[0.08] bg-black">
        <div className="max-w-7xl mx-auto px-8 pt-12 pb-8">
          <div className="flex items-start justify-between mb-8">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h1 className="text-3xl font-semibold tracking-tight text-[#ededed]">Métricas Financeiras</h1>
                <span className="px-2 py-0.5 rounded-full border border-white/[0.08] bg-white/[0.03] text-xs text-white/60">Produção</span>
              </div>
              <p className="text-white/50 text-sm">Gerencie o saldo em caixa e projeções futuras.</p>
            </div>
            <div className="flex gap-3">
              <button className="px-4 py-2 bg-white/[0.05] border border-white/[0.08] hover:bg-white/[0.08] rounded-md text-sm font-medium transition-colors">Exportar CSV</button>
              <button className="px-4 py-2 bg-[#ededed] text-black hover:bg-white rounded-md text-sm font-medium transition-colors">Nova Conta</button>
            </div>
          </div>

          <div className="flex gap-8 border-t border-white/[0.08] pt-8 overflow-x-auto scrollbar-hide pb-2">
            <div className="min-w-fit">
              <p className="text-white/40 text-xs mb-1 font-medium">Patrimônio Global</p>
              <p className="text-2xl font-semibold text-white">{showBalances ? formatCurrency(totalCash) : 'R$ ••••••'}</p>
            </div>
            <div className="w-px bg-white/[0.08] shrink-0" />
            
            <div className="min-w-fit">
              <p className="text-white/40 text-xs mb-1 font-medium">Bancos (Líquido)</p>
              <p className="text-xl font-medium text-white/80">{showBalances ? formatCurrency(totalCurrentBalance) : 'R$ ••••••'}</p>
            </div>
            
            <div className="min-w-fit">
              <p className="text-[#4ade80]/60 text-xs mb-1 font-medium">Marketplaces (A Receber)</p>
              <p className="text-xl font-medium text-[#4ade80]">+{showBalances ? formatCurrency(totalFutureReceivables) : 'R$ ••••••'}</p>
            </div>

            <div className="min-w-fit">
              <p className="text-[#f5a623]/60 text-xs mb-1 font-medium">Estoque (Mobilizado)</p>
              <p className="text-xl font-medium text-[#f5a623]">{showBalances ? formatCurrency(totalMobilized) : 'R$ ••••••'}</p>
            </div>

            <div className="min-w-fit">
              <p className="text-[#0070f3]/60 text-xs mb-1 font-medium">Containers (Investido)</p>
              <p className="text-xl font-medium text-[#0070f3]">{showBalances ? formatCurrency(totalInvested) : 'R$ ••••••'}</p>
            </div>

            <div className="ml-auto shrink-0 pl-4">
              <button onClick={() => setShowBalances(!showBalances)} className="text-white/40 hover:text-[#ededed] transition-colors p-2 rounded-md hover:bg-white/5">
                {showBalances ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-8 space-y-12">
        
        {/* Horizontal Cards */}
        <div>
          <h3 className="text-white/80 font-medium mb-4 text-sm">Contas Vinculadas</h3>
          <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide">
            {bankAccounts.map((account) => (
              <div key={account.id} className="min-w-[320px] p-6 border border-white/[0.08] rounded-xl bg-[#0a0a0a] hover:border-white/20 transition-all cursor-pointer flex flex-col relative overflow-hidden">
                <div className="absolute top-0 right-0 w-1 h-full opacity-50" style={{ backgroundColor: account.color }} />
                
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-6 h-6 rounded-md flex items-center justify-center font-bold text-[10px]" style={{ backgroundColor: account.color, color: '#fff' }}>
                    {account.logo}
                  </div>
                  <span className="font-medium text-[#ededed]">{account.bankName}</span>
                </div>

                <div className="text-white/30 font-mono text-sm tracking-[0.1em] mb-6">
                  {account.accountNumber}
                </div>

                <div className="mt-auto">
                  <p className="text-white/40 text-xs mb-1">Saldo Líquido</p>
                  <p className="font-medium text-[#ededed]">{showBalances ? formatCurrency(account.balance) : '••••'}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Full width Chart */}
        <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000]">
            <h3 className="text-white/80 font-medium text-sm">Receitas vs Despesas (6 meses)</h3>
          </div>
          <div className="p-6 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cashFlowData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 12 }} tickFormatter={(val) => `${val/1000}k`} />
                <RechartsTooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{ background: '#000', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '6px', color: '#fff' }} formatter={(val: any) => formatCurrency(Number(val))} />
                <Bar dataKey="receitas" fill="#ededed" radius={[4, 4, 0, 0]} maxBarSize={30} />
                <Bar dataKey="despesas" fill="#333" radius={[4, 4, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Full width Table */}
        <div className="border border-white/[0.08] rounded-xl bg-[#0a0a0a] overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.08] bg-[#000] flex justify-between items-center">
            <h3 className="text-white/80 font-medium text-sm">Log Bancário</h3>
            <button className="text-xs text-white/50 hover:text-[#ededed] transition-colors">Ver todas &rarr;</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-white/40 border-b border-white/[0.08]">
                <tr>
                  <th className="px-6 py-3 font-normal">Status</th>
                  <th className="px-6 py-3 font-normal">Descrição</th>
                  <th className="px-6 py-3 font-normal">Conta</th>
                  <th className="px-6 py-3 font-normal">Data</th>
                  <th className="px-6 py-3 font-normal text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {recentTransactions.map(tx => (
                  <tr key={tx.id} className="hover:bg-white/[0.02] transition-colors">
                    <td className="px-6 py-4">
                      {tx.type === 'in' 
                        ? <div className="flex items-center gap-2"><ArrowDownRight size={14} className="text-[#4ade80]"/><span className="text-[#4ade80]">Entrada</span></div>
                        : <div className="flex items-center gap-2"><ArrowUpRight size={14} className="text-white/30"/><span className="text-white/50">Saída</span></div>
                      }
                    </td>
                    <td className="px-6 py-4 font-medium text-[#ededed]">{tx.description}</td>
                    <td className="px-6 py-4 text-white/50">{tx.account}</td>
                    <td className="px-6 py-4 text-white/50">{tx.date}</td>
                    <td className={`px-6 py-4 text-right tabular-nums ${tx.type === 'in' ? 'text-[#ededed]' : 'text-white/50'}`}>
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
