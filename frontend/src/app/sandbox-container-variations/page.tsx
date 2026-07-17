"use client";

import React from "react";

const products = [
  { name: "Air Fryer 2l", volume: "17.3 m³", percent: 26 },
  { name: "Air Fryer 2.5l", volume: "29.3 m³", percent: 45 },
  { name: "Air Fryer 4,5l Digital", volume: "18.9 m³", percent: 30 },
];

const colors = ["#d4a574", "#8faabe", "#a3a3c2"];
const borders = ["#b8885a", "#6b8a9e", "#8080a8"];

export default function SandboxContainerVariations() {
  return (
    <div className="min-h-screen bg-slate-50 p-8 pb-32">
      <div className="max-w-3xl mx-auto space-y-3 mb-10">
        <h1 className="text-2xl font-bold text-slate-800">Visual do Container</h1>
        <p className="text-sm text-slate-400">Trabalhando no design escolhido: Corrugado neutro.</p>
      </div>
      
      <div className="max-w-3xl mx-auto space-y-10">
        <section className="space-y-3">
          <div className="bg-white border border-slate-200 p-5 rounded shadow-sm">
            
            {/* Cabeçalho */}
            <div className="flex justify-between items-center mb-6">
              <div>
                <p className="font-semibold text-slate-700 text-lg">Visão Geral (Todos)</p>
                <p className="text-sm text-slate-400">1 container · 3 produtos</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Ocupação</p>
                <p className="text-2xl font-bold text-red-600">101%</p>
              </div>
            </div>
            
            {/* Visual do Container */}
            <div className="relative border-2 border-slate-500 bg-slate-200 h-48 overflow-hidden rounded-sm">
              {/* Textura do corrugado */}
              <div className="absolute inset-0 opacity-[0.06]" style={{
                backgroundImage: "repeating-linear-gradient(90deg, transparent, transparent 16px, #000 16px, #000 17px)",
              }} />
              
              {/* Trilhos e marcações */}
              <div className="absolute top-0 inset-x-0 h-2 bg-slate-400" />
              <div className="absolute bottom-0 inset-x-0 h-2 bg-slate-400" />
              <div className="absolute top-3 left-3 text-[10px] text-slate-500 font-mono font-bold tracking-widest">
                PARETO · 40&apos;HC
              </div>

              {/* Produtos internos */}
              <div className="absolute top-4 bottom-4 left-2 right-2 flex gap-[2px]">
                {products.map((p, i) => (
                  <div
                    key={i}
                    className="h-full flex flex-col items-center justify-center transition-opacity hover:opacity-90 cursor-pointer"
                    style={{ width: `${p.percent}%`, background: colors[i], border: `1px solid ${borders[i]}` }}
                  >
                    <span className="font-semibold text-sm text-white drop-shadow-sm">{p.name}</span>
                    <span className="text-xs text-white/90 font-medium mt-1">{p.volume}</span>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Pés de apoio */}
            <div className="flex justify-between px-2">
              <div className="w-8 h-2.5 bg-slate-500 rounded-b-sm" />
              <div className="w-8 h-2.5 bg-slate-500 rounded-b-sm" />
              <div className="w-8 h-2.5 bg-slate-500 rounded-b-sm" />
              <div className="w-8 h-2.5 bg-slate-500 rounded-b-sm" />
            </div>
            
          </div>
        </section>
      </div>
    </div>
  );
}
