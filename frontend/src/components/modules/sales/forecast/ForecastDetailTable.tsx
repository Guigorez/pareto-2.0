import React, { useState } from "react";
import { ForecastScenario } from "./ForecastTypes";
import { ChevronDown, ChevronRight, TrendingUp, PackageSearch, Boxes, DollarSign } from "lucide-react";

interface ForecastDetailTableProps {
  scenario: ForecastScenario;
}

const formatCurrency = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 }).format(val);
};

const formatNumber = (val: number) => {
  return new Intl.NumberFormat('pt-BR', { style: 'decimal', maximumFractionDigits: 0 }).format(val);
};

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function ForecastDetailTable({ scenario }: ForecastDetailTableProps) {
  if (!scenario.importedDetails || !scenario.importedDetails.rows || scenario.importedDetails.rows.length === 0) {
    return (
      <div className="flex-1 bg-white/[0.02] rounded-lg border border-dashed border-white/20 flex items-center justify-center text-white/40 font-medium py-12">
        Nenhum dado encontrado no S&OP. O espelhamento automático buscará os dados assim que uma planilha de S&OP for criada e configurada.
      </div>
    );
  }

  const rows = scenario.importedDetails.rows;

  return (
    <div className="flex flex-col pb-4">
      <MetricAccordion 
        title="Faturamento Bruto (Receita)"
      >
        <MatrixTable rows={rows} metric="faturamento" colorClass="text-emerald-600" />
      </MetricAccordion>

      <MetricAccordion 
        title="CMV Calculado"
      >
        <MatrixTable rows={rows} metric="cmv" colorClass="text-rose-600" />
      </MetricAccordion>

      <MetricAccordion 
        title="Pagamentos de Importação (Containers)" 
        extraBadge={scenario.importedDetails.operations_breakdown ? `${scenario.importedDetails.operations_breakdown.length} OPERAÇÕES` : undefined}
      >
        {scenario.importedDetails.operations_breakdown ? (
          <OperationsMatrixTable operations={scenario.importedDetails.operations_breakdown} colorClass="text-orange-600" />
        ) : (
          <MatrixTable rows={rows} metric="estoque" colorClass="text-orange-600" />
        )}
      </MetricAccordion>
      
      <MetricAccordion 
        title="Preços & Custos Unitários Base"
      >
        <BasePricesTable rows={rows} />
      </MetricAccordion>
    </div>
  );
}

function MetricAccordion({ title, defaultOpen = false, children, extraBadge }: any) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border border-white/5 rounded-xl overflow-hidden bg-[#050505] shadow-sm mb-6">
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between bg-black/40 cursor-pointer hover:bg-black/60 transition-colors"
      >
        <div className="flex items-center gap-3">
          <h3 className="text-white/80 font-medium text-sm">{title}</h3>
        </div>
        <div className="flex items-center gap-4">
          {extraBadge && (
            <div className="px-3 py-1 bg-white/[0.03] border border-white/10 rounded-md text-[#f5a623] text-[10px] font-mono tracking-widest uppercase shadow-[0_0_10px_rgba(245,166,35,0.1)]">
              {extraBadge}
            </div>
          )}
          {isOpen ? <ChevronDown className="text-white/30 w-4 h-4" /> : <ChevronRight className="text-white/30 w-4 h-4" />}
        </div>
      </div>
      
      {isOpen && (
        <div className="p-0 overflow-x-auto">
          {children}
        </div>
      )}
    </div>
  );
}

function MatrixTable({ rows, metric, colorClass }: { rows: any[], metric: "faturamento" | "cmv" | "estoque", colorClass: string }) {
  const colTotals = new Array(12).fill(0);
  let grandTotal = 0;

  return (
    <table className="w-full text-left text-sm min-w-[1000px]">
      <thead>
        <tr className="bg-black/20 border-b border-white/5">
          <th className="py-3 px-6 font-medium text-white/40 w-1/3 text-xs uppercase tracking-wider sticky left-0 z-20 bg-[#050505]/80 backdrop-blur">
            Produto
          </th>
          {MONTHS.map(m => (
            <th key={m} className="py-3 px-4 font-mono text-white/40 text-right text-xs min-w-[100px]">{m}</th>
          ))}
          <th className="py-3 px-6 font-mono text-white/40 text-right text-xs min-w-[120px]">Total Ano</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          let rowTotal = 0;
          return (
            <tr key={row.material_id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] transition-colors border-r border-transparent group-hover:border-white/[0.02]">
                <div className="truncate max-w-[250px] text-white/70 font-medium font-mono text-xs" title={row.product_name}>{row.product_name}</div>
                <div className="text-[10px] text-white/30 mt-0.5">{row.product_sku}</div>
              </td>
              {row.months.map((m: any, i: number) => {
                const targetQty = m.target_qty || 0;
                let cellValue = 0;
                if (metric === "faturamento") cellValue = targetQty * (m.target_price || 0);
                if (metric === "cmv") cellValue = targetQty * (row.unit_cost || 0);
                if (metric === "estoque") cellValue = (m.planned_purchase_qty || 0) * (row.unit_cost || 0);

                rowTotal += cellValue;
                colTotals[i] += cellValue;
                grandTotal += cellValue;

                return (
                  <td key={i} className={`py-3 px-4 text-right font-mono tabular-nums text-xs ${cellValue > 0 ? "text-white/50 group-hover:text-white/90" : "text-white/30 font-normal"}`}>
                    {cellValue > 0 ? formatCurrency(cellValue) : "-"}
                  </td>
                );
              })}
              <td className={`py-3 px-6 text-right font-mono tabular-nums text-xs ${rowTotal > 0 ? "text-white/70 group-hover:text-white" : "text-white/30"}`}>
                {rowTotal > 0 ? formatCurrency(rowTotal) : "-"}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="bg-[#000]">
          <td className="py-4 px-6 text-[#ededed] font-bold text-xs uppercase tracking-wider sticky left-0 bg-[#000]">
            Total Consolidado
          </td>
          {colTotals.map((tot, i) => (
             <td key={i} className={`py-4 px-4 text-right font-mono tabular-nums font-bold text-xs ${tot > 0 ? colorClass : "text-white/30"}`}>
              {tot > 0 ? formatCurrency(tot) : "-"}
            </td>
          ))}
          <td className={`py-4 px-6 text-right font-mono tabular-nums font-bold text-xs ${grandTotal > 0 ? colorClass : "text-white/30"}`}>
            {grandTotal > 0 ? formatCurrency(grandTotal) : "-"}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

function OperationsMatrixTable({ operations, colorClass }: { operations: any[], colorClass: string }) {
  const colTotals = new Array(12).fill(0);
  let grandTotal = 0;

  return (
    <table className="w-full text-left text-sm min-w-[1000px]">
      <thead>
        <tr className="bg-black/20 border-b border-white/5">
          <th className="py-3 px-6 font-medium text-white/40 w-1/3 text-xs uppercase tracking-wider sticky left-0 z-20 bg-[#050505]/80 backdrop-blur">
            Nome da Operação
          </th>
          {MONTHS.map(m => (
            <th key={m} className="py-3 px-4 font-mono text-white/40 text-right text-xs min-w-[100px]">{m}</th>
          ))}
          <th className="py-3 px-6 font-mono text-white/40 text-right text-xs min-w-[120px]">Total Ano</th>
        </tr>
      </thead>
      <tbody>
        {(!operations || operations.length === 0) && (
          <tr>
            <td colSpan={14} className="py-8 px-6 text-center text-white/30 font-mono text-xs">Nenhuma operação programada para este ano.</td>
          </tr>
        )}
        {operations.map((op, idx) => {
          let rowTotal = 0;
          return (
            <tr key={idx} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] transition-colors border-r border-transparent group-hover:border-white/[0.02]">
                <div className="truncate max-w-[250px] text-white/70 font-medium font-mono text-xs" title={op.operation_name}>{op.operation_name}</div>
              </td>
              {op.monthly_payments.map((cellValue: number, i: number) => {
                rowTotal += cellValue;
                colTotals[i] += cellValue;
                grandTotal += cellValue;

                return (
                  <td key={i} className={`py-3 px-4 text-right font-mono tabular-nums text-xs ${cellValue > 0 ? "text-white/50 group-hover:text-white/90" : "text-white/30 font-normal"}`}>
                    {cellValue > 0 ? formatCurrency(cellValue) : "-"}
                  </td>
                );
              })}
              <td className={`py-3 px-6 text-right font-mono tabular-nums text-xs ${rowTotal > 0 ? "text-white/70 group-hover:text-white" : "text-white/30"}`}>
                {rowTotal > 0 ? formatCurrency(rowTotal) : "-"}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="bg-[#000]">
          <td className="py-4 px-6 text-[#ededed] font-bold text-xs uppercase tracking-wider sticky left-0 bg-[#000]">
            Total Consolidado
          </td>
          {colTotals.map((tot, i) => (
             <td key={i} className={`py-4 px-4 text-right font-mono tabular-nums font-bold text-xs ${tot > 0 ? colorClass : "text-white/30"}`}>
              {tot > 0 ? formatCurrency(tot) : "-"}
            </td>
          ))}
          <td className={`py-4 px-6 text-right font-mono tabular-nums font-bold text-xs ${grandTotal > 0 ? colorClass : "text-white/30"}`}>
            {grandTotal > 0 ? formatCurrency(grandTotal) : "-"}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

function BasePricesTable({ rows }: { rows: any[] }) {
  return (
    <table className="w-full text-left text-sm min-w-[800px]">
      <thead>
        <tr className="bg-black/20 border-b border-white/5">
          <th className="py-3 px-6 font-medium text-white/40 w-1/3 text-xs uppercase tracking-wider sticky left-0 z-20 bg-[#050505]/80 backdrop-blur">Produto</th>
          <th className="py-3 px-6 font-mono text-white/40 text-right text-xs">Custo Unitário Base (S&OP)</th>
          <th className="py-3 px-6 font-mono text-white/40 text-right text-xs">Preço de Venda Final (Shopee)</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const refPrice = row.months[0]?.target_price || 0;
          
          return (
            <tr key={row.material_id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
              <td className="py-3 px-6 sticky left-0 bg-[#050505] group-hover:bg-[#0a0a0a] transition-colors border-r border-transparent group-hover:border-white/[0.02]">
                <div className="truncate max-w-[400px] text-white/70 font-medium font-mono text-xs" title={row.product_name}>{row.product_name}</div>
                <div className="text-[10px] text-white/30 mt-0.5">{row.product_sku}</div>
              </td>
              <td className="py-3 px-6 text-right font-mono tabular-nums text-white/50 text-xs group-hover:text-white/90 transition-colors">{formatCurrency(row.unit_cost || 0)}</td>
              <td className="py-3 px-6 text-right font-mono tabular-nums text-[#3b82f6] text-xs font-medium">{formatCurrency(refPrice)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
