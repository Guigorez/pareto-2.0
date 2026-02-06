'use client'

import React from 'react';
import { Anchor } from 'lucide-react';

export function ContainerVisualization() {
    // Dados simulados do container ativo (Lógica Visual)
    const capacidadeTotal = 67; // m³
    const itens = [
        { nome: "Eletrônicos (TVs)", cbm: 25, cor: "bg-blue-500", percent: 37 },
        { nome: "Cadeiras Gamer", cbm: 20, cor: "bg-purple-500", percent: 30 },
        { nome: "Acessórios", cbm: 10, cor: "bg-teal-400", percent: 15 },
    ];

    const ocupadoCBM = itens.reduce((acc, i) => acc + i.cbm, 0);
    const ocupadoPercent = Math.round((ocupadoCBM / capacidadeTotal) * 100);
    const espacoLivre = 100 - ocupadoPercent;

    return (
        <div className="bg-white dark:bg-card p-6 rounded-xl border border-border shadow-sm mb-8">
            {/* Header do Card Visual */}
            <div className="flex justify-between items-end mb-4">
                <div>
                    <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Anchor className="w-5 h-5 text-primary" />
                        Carga Ativa: #CNTR-2024-01
                    </h3>
                    <p className="text-sm text-muted-foreground">Chegada prevista: 15/Out • Santos/SP</p>
                </div>
                <div className="text-right">
                    <span className="text-3xl font-bold text-primary">{ocupadoPercent}%</span>
                    <span className="text-sm text-muted-foreground ml-1 font-medium">CHEIO</span>
                </div>
            </div>

            {/* A Visualização "Tetris" (O Charme) */}
            <div className="relative w-full h-24 bg-muted border-4 border-slate-700 dark:border-slate-600 rounded-lg overflow-hidden flex shadow-inner">
                {itens.map((item, index) => (
                    <div
                        key={index}
                        className={`${item.cor} h-full border-r border-white/20 relative group hover:opacity-90 transition-all cursor-pointer`}
                        style={{ width: `${(item.cbm / capacidadeTotal) * 100}%` }}
                    >
                        {/* Tooltip simples no hover */}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 text-white font-bold text-xs drop-shadow-md">
                            {item.cbm}m³
                        </div>
                    </div>
                ))}
                {/* Espaço Vazio */}
                <div className="h-full flex items-center justify-center text-muted-foreground text-[10px] font-mono tracking-widest bg-slate-100 dark:bg-slate-800" style={{ width: `${espacoLivre}%` }}>
                    LIVRE
                </div>
            </div>

            {/* Legenda */}
            <div className="mt-3 flex gap-4 text-sm flex-wrap">
                {itens.map((item, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${item.cor}`}></div>
                        <span className="text-muted-foreground font-medium">{item.nome}</span>
                    </div>
                ))}
                <div className="flex items-center gap-2 ml-auto text-muted-foreground">
                    <div className="w-3 h-3 border border-gray-400 rounded-full"></div>
                    <span>Livre: {capacidadeTotal - ocupadoCBM}m³</span>
                </div>
            </div>
        </div>
    );
};
