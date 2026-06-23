"use client";

import { useState } from "react";
import { UploadCloud, CheckCircle2, GitMerge, FileSpreadsheet, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const MARKETPLACES = [
  { id: "shopee", name: "Shopee", color: "orange", logo: "/images/shopee_logo2_cropped.png" },
  { id: "amazon", name: "Amazon", color: "yellow", logo: "/images/amazon_logo2_cropped.png" },
  { id: "mercado_livre", name: "Mercado Livre", color: "blue", logo: "/images/meli_logo_cropped.png" },
  { id: "magalu", name: "Magalu", color: "sky", logo: "/images/magalu_logo_cropped.png" },
];

const MOCK_DATA = [
  { id: "BR203948", date: "10/05/2026", total: 150.00, fee: 22.50, shipping: 15.00, net: 112.50, match: true },
  { id: "BR203949", date: "10/05/2026", total: 340.00, fee: 51.00, shipping: 0.00, net: 289.00, match: true },
];

function fmt(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

export default function SandboxMarketplaceTable() {
  const [activeSuggestion, setActiveSuggestion] = useState(1);

  return (
    <div className="min-h-screen bg-[#fafafa]">
      {/* Seletor de Sugestões Fixado no Topo */}
      <div className="sticky top-14 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200 px-6 py-4 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-800">Sandbox: Design do Logo no Card</h2>
            <p className="text-xs text-slate-500">Todas as opções usam o fluxo aprovado (Grid + Split View)</p>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-lg w-fit overflow-x-auto">
            {[1, 2, 3].map((num) => (
              <button
                key={num}
                onClick={() => setActiveSuggestion(num)}
                className={cn(
                  "px-4 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap",
                  activeSuggestion === num
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                )}
              >
                {num === 1 && "1. Logo à Esquerda (Padrão)"}
                {num === 2 && "2. Logo Central (Protagonista)"}
                {num === 3 && "3. Logo Marca D'água (Foco no Upload)"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-6 md:p-8 max-w-6xl mx-auto pb-32">
        {activeSuggestion === 1 && <LogoVariation1 />}
        {activeSuggestion === 2 && <LogoVariation2 />}
        {activeSuggestion === 3 && <LogoVariation3 />}
      </div>
    </div>
  );
}

// ============================================================================
// COMPONENTE: Tabela Padrão (Usada nas Sugestões)
// ============================================================================
function ResultsTable({ onConsolidate }: { onConsolidate?: () => void }) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold text-[#171717] flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Resultados da Extração
          </h3>
          <p className="text-[13px] text-slate-500">2 registros processados com sucesso.</p>
        </div>
        {onConsolidate && (
          <button onClick={onConsolidate} className="bg-[#171717] text-white px-4 py-2 rounded-[6px] text-[13px] font-medium hover:bg-[#333] transition-colors flex items-center gap-2 shadow-sm">
            <GitMerge className="w-4 h-4" /> Consolidar ERP
          </button>
        )}
      </div>

      <div className="border border-slate-200 rounded-[8px] overflow-hidden bg-white flex-1">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase tracking-wider font-semibold">
            <tr>
              <th className="px-4 py-3">Pedido</th>
              <th className="px-4 py-3 text-right">Venda</th>
              <th className="px-4 py-3 text-right text-emerald-600">Lucro Líquido</th>
              <th className="px-4 py-3 text-center">Validação ERP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {MOCK_DATA.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-700">{row.id}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{fmt(row.total)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-600">{fmt(row.net)}</td>
                <td className="px-4 py-2.5 text-center">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> OK
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// VARIAÇÃO 1: Logo Ícone Padrão (Alinhado à esquerda)
// O formato Vercel clássico. Muito limpo, mas a marca fica pequenininha.
// ============================================================================
function LogoVariation1() {
  const [activeMarketplace, setActiveMarketplace] = useState<string | null>(null);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">Upload e Consolidação</h1>
        <p className="text-[14px] text-[#666666] mt-1">Selecione o marketplace para integrar.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {MARKETPLACES.map((mk) => (
          <div
            key={mk.id}
            onClick={() => setActiveMarketplace(mk.id)}
            className={cn(
              "bg-white rounded-[8px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] p-5 cursor-pointer transition-all duration-300",
              activeMarketplace === mk.id ? "ring-2 ring-slate-900 shadow-md" : "hover:shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.05)]"
            )}
          >
            {/* Header: Logo pequeno à esquerda */}
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-slate-50 flex items-center justify-center border border-slate-100 p-1.5 shrink-0">
                <img src={mk.logo} alt={mk.name} className="w-full h-full object-contain" />
              </div>
              <h3 className="font-semibold text-[14px] text-[#171717]">{mk.name}</h3>
            </div>
            
            <div className="border border-dashed border-slate-200 rounded-[6px] p-4 flex flex-col items-center justify-center bg-slate-50/50 hover:bg-slate-50 hover:border-slate-300 transition-colors">
              <UploadCloud className="h-5 w-5 text-slate-400 mb-1" />
              <span className="text-[12px] font-medium text-slate-600">Arraste a planilha</span>
            </div>
          </div>
        ))}
      </div>

      {activeMarketplace && (
        <div className="border-t border-slate-200 pt-8 animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="bg-white rounded-[12px] shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_8px_24px_-4px_rgba(0,0,0,0.04)] p-6">
            <ResultsTable onConsolidate={() => alert("Efetivar")} />
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// VARIAÇÃO 2: Logo Central (Protagonista)
// Estilo "App Store" ou integração nativa. A marca ganha destaque imenso.
// ============================================================================
function LogoVariation2() {
  const [activeMarketplace, setActiveMarketplace] = useState<string | null>(null);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">Upload e Consolidação</h1>
        <p className="text-[14px] text-[#666666] mt-1">Selecione o marketplace para integrar.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {MARKETPLACES.map((mk) => (
          <div
            key={mk.id}
            onClick={() => setActiveMarketplace(mk.id)}
            className={cn(
              "bg-white rounded-[12px] shadow-[0_0_0_1px_rgba(0,0,0,0.08)] cursor-pointer transition-all duration-300 flex flex-col overflow-hidden group",
              activeMarketplace === mk.id ? "ring-2 ring-slate-900 shadow-md" : "hover:shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_8px_16px_-4px_rgba(0,0,0,0.05)]"
            )}
          >
            {/* Header: Logo grande centralizado com fundo sutil */}
            <div className="bg-slate-50/50 pt-6 pb-4 flex flex-col items-center border-b border-slate-100">
              <div className="w-14 h-14 rounded-2xl bg-white shadow-sm flex items-center justify-center border border-slate-100 p-2.5 mb-3 group-hover:-translate-y-1 transition-transform duration-300">
                <img src={mk.logo} alt={mk.name} className="w-full h-full object-contain" />
              </div>
              <h3 className="font-semibold text-[15px] text-[#171717]">{mk.name}</h3>
            </div>
            
            <div className="p-4 flex-1">
              <div className="border border-dashed border-slate-200 rounded-[8px] h-full p-4 flex flex-col items-center justify-center bg-white group-hover:border-slate-300 group-hover:bg-slate-50 transition-colors">
                <UploadCloud className="h-5 w-5 text-slate-400 mb-1" />
                <span className="text-[12px] font-medium text-slate-600">Upload Planilha</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {activeMarketplace && (
        <div className="border-t border-slate-200 pt-8 animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="bg-white rounded-[12px] shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_8px_24px_-4px_rgba(0,0,0,0.04)] p-6">
            <ResultsTable onConsolidate={() => alert("Efetivar")} />
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// VARIAÇÃO 3: Foco Extremo no Upload (Dropzone Gigante + Logo Marca D'água)
// O card vira praticamente um botão gigante de upload. A marca fica sutil no fundo.
// ============================================================================
function LogoVariation3() {
  const [activeMarketplace, setActiveMarketplace] = useState<string | null>(null);

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171717]">Upload e Consolidação</h1>
        <p className="text-[14px] text-[#666666] mt-1">Selecione o marketplace para integrar.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {MARKETPLACES.map((mk) => (
          <div
            key={mk.id}
            onClick={() => setActiveMarketplace(mk.id)}
            className={cn(
              "relative bg-white rounded-[10px] p-6 cursor-pointer transition-all duration-300 border-2 border-dashed flex flex-col items-center justify-center min-h-[140px] overflow-hidden group",
              activeMarketplace === mk.id 
                ? "border-slate-800 bg-slate-50 shadow-sm" 
                : "border-slate-200 hover:border-slate-400 hover:bg-slate-50/50"
            )}
          >
            {/* Logo como Marca D'água */}
            <div className="absolute -bottom-4 -right-4 w-24 h-24 opacity-5 pointer-events-none grayscale group-hover:grayscale-0 group-hover:opacity-10 transition-all duration-500">
              <img src={mk.logo} alt="" className="w-full h-full object-contain" />
            </div>

            {/* Conteúdo focado puramente na ação */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-5 h-5 opacity-70">
                   <img src={mk.logo} alt={mk.name} className="w-full h-full object-contain" />
                </div>
                <h3 className="font-bold text-[15px] text-slate-800 tracking-tight">{mk.name}</h3>
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-2 group-hover:bg-slate-200 transition-colors">
                <UploadCloud className="h-5 w-5 text-slate-500" />
              </div>
              <span className="text-[12px] font-medium text-slate-500">Soltar arquivo aqui</span>
            </div>
          </div>
        ))}
      </div>

      {activeMarketplace && (
        <div className="border-t border-slate-200 pt-8 animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="bg-white rounded-[12px] shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_8px_24px_-4px_rgba(0,0,0,0.04)] p-6">
            <ResultsTable onConsolidate={() => alert("Efetivar")} />
          </div>
        </div>
      )}
    </div>
  );
}
