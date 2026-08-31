import React, { useState } from "react";
import { 
  Ship, Anchor, Calendar, ArrowRight, DollarSign, 
  Package, Boxes, RefreshCw, Sparkles, Filter, CheckCircle, Clock
} from "lucide-react";
import { 
  SANDBOX_CONTAINERS, 
  SandboxContainer 
} from "@/data/cashflow-sandbox-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function ContainersGanttTimeline() {
  const [containers, setContainers] = useState<SandboxContainer[]>(SANDBOX_CONTAINERS);
  const [selectedContainer, setSelectedContainer] = useState<SandboxContainer>(SANDBOX_CONTAINERS[0]);

  // Formatter
  const formatBrl = (val: number) => {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="space-y-4">
      {/* HEADER DA VISÃO GANTT */}
      <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Ship className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-bold text-foreground font-display">
              Linha do Tempo Gantt dos 22 Contêineres (Supply Chain & Desembolsos)
            </h3>
          </div>
          <p className="text-xs text-muted-foreground">
            Acompanhe a esteira de pedidos na China (Sinal 30%), saída dos navios (Embarque 70%) e atracação em Itajaí (Desembaraço LisaLog).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20 px-2.5 py-1 text-xs font-semibold">
            22 Contêineres (Total: R$ 6.275.022)
          </Badge>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5 cursor-pointer">
            <Filter className="w-3.5 h-3.5" /> Filtrar Portos
          </Button>
        </div>
      </div>

      {/* GRID: LISTA DE CONTÊINERES + TIMELINE + PAINEL DE DETALHES */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* COLUNA ESQUERDA: LISTA & ESTEIRA GANTT (8 COLS) */}
        <div className="lg:col-span-8 space-y-3">
          {containers.map((c) => {
            const isSelected = selectedContainer.id === c.id;

            return (
              <div 
                key={c.id} 
                onClick={() => setSelectedContainer(c)}
                className={`border rounded-xl p-4 bg-card shadow-2xs transition-all cursor-pointer hover:border-primary/50 ${
                  isSelected ? "border-primary ring-2 ring-primary/20 bg-primary/2" : "border-border/80"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-foreground font-bold font-mono text-xs">
                      #{c.id}
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-foreground">{c.title}</h4>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        <span>🏢 {c.supplier}</span>
                        <span>•</span>
                        <span>📦 {c.totalCbm} CBM (40HC)</span>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-bold text-foreground font-mono">
                      {formatBrl(c.totalCostBrl)}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      US$ {c.totalCostUsd.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* TIMELINE VISUAL GANTT (PEDIDO -> MAR -> PORTO) */}
                <div className="relative pt-2 pb-1">
                  <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden flex">
                    <div className="w-1/3 bg-amber-500 rounded-l-full" title="30% Sinal Fábrica" />
                    <div className="w-1/3 bg-purple-500" title="70% Embarque Marítimo" />
                    <div className="w-1/3 bg-emerald-500 rounded-r-full" title="Desembaraço LisaLog" />
                  </div>

                  <div className="flex items-center justify-between mt-2 text-[10px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500" />
                      <strong>ETD:</strong> {c.etdDate} ({c.departurePort})
                    </span>
                    <span className="flex items-center gap-1 text-primary font-medium">
                      <Ship className="w-3 h-3" /> ~45 dias mar
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      <strong>ETA:</strong> {c.etaDate} ({c.arrivalPort})
                    </span>
                  </div>
                </div>

                {/* TRANCHES DE PAGAMENTO RESUMIDAS */}
                <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-border/60">
                  {c.payments.map((p) => {
                    const badgeColor = {
                      signal_30: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
                      shipping_70: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
                      nationalization: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                    }[p.type];

                    return (
                      <div key={p.weekId} className={`p-2 rounded-lg border text-center ${badgeColor}`}>
                        <div className="text-[10px] font-semibold uppercase">{p.label}</div>
                        <div className="text-xs font-mono font-bold mt-0.5">{formatBrl(p.amountBrl)}</div>
                        <div className="text-[9px] text-muted-foreground mt-0.5">{p.weekId}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* COLUNA DIREITA: INSPEÇÃO DETALHADA DO CONTÊINER SELECIONADO (4 COLS) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="border border-border/80 rounded-xl bg-card p-4 shadow-2xs sticky top-4 space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Boxes className="w-4 h-4 text-primary" />
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wide">
                  Detalhamento do Contêiner
                </h4>
              </div>
              <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 text-xs font-mono font-semibold">
                {selectedContainer.code}
              </Badge>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold text-foreground text-sm">
                {selectedContainer.title}
              </div>
              <p className="text-xs text-muted-foreground">
                Fornecedor oficial homologado na China. Embarque programado via contêiner 40HC dedicado.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs pt-1">
              <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                <span className="text-[10px] text-muted-foreground block uppercase">Custo Total FOB</span>
                <span className="font-mono font-bold text-foreground">{formatBrl(selectedContainer.totalCostBrl)}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-muted/50 border border-border">
                <span className="text-[10px] text-muted-foreground block uppercase">Cubagem CBM</span>
                <span className="font-mono font-bold text-foreground">{selectedContainer.totalCbm} m³</span>
              </div>
            </div>

            {/* LISTAGEM DOS PRODUTOS / SKUS NO CONTÊINER */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground font-semibold">
                <span>SKUs Inclusos no Pedido</span>
                <span>Unidades</span>
              </div>
              <div className="divide-y divide-border/60 border border-border rounded-lg bg-background overflow-hidden">
                {selectedContainer.skus.map((s) => (
                  <div key={s.sku} className="p-2.5 flex items-center justify-between text-xs hover:bg-muted/20">
                    <div>
                      <div className="font-semibold text-foreground">{s.name}</div>
                      <div className="text-[10px] text-muted-foreground font-mono">{s.sku} • {s.cbm} CBM</div>
                    </div>
                    <div className="font-mono font-bold text-primary">
                      {s.qty} un
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* AÇÃO SIMULADOR WHAT-IF */}
            <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 space-y-2">
              <div className="flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-bold text-xs">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Simulador de Postergação Nala</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Se postergar este contêiner em <strong>+2 semanas</strong>, o saldo de caixa em Agosto aumentará em <strong>+R$ 122.638</strong>.
              </p>
              <Button size="sm" className="w-full h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer shadow-xs">
                Simular Nova Data de Embarque
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
