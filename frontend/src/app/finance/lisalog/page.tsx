"use client";

import { useMemo, useState } from "react";
import { Boxes, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import api from "@/services/api";
import type {
  LisaClass,
  LisaLogApplyResponse,
  LisaLogUploadResponse,
} from "@/types/lisalog";

const CLASS_LABEL: Record<LisaClass, string> = {
  fixed: "Lisa Fixo",
  variable: "Lisa Variavel",
  ignore: "Ignorar",
};

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});

function defaultCompetenceFromDue(due: string): string {
  const dt = new Date(`${due}T00:00:00`);
  const year = dt.getMonth() === 0 ? dt.getFullYear() - 1 : dt.getFullYear();
  const month = dt.getMonth() === 0 ? 12 : dt.getMonth();
  const mm = String(month).padStart(2, "0");
  return `${year}-${mm}`;
}

function competenceMonthToDate(value: string): string {
  return `${value}-01`;
}

export default function LisaLogPage() {
  const [isUploading, setIsUploading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [competenceDate, setCompetenceDate] = useState(() => defaultCompetenceFromDue(new Date().toISOString().slice(0, 10)));
  const [uploadData, setUploadData] = useState<LisaLogUploadResponse | null>(null);
  const [lineClassMap, setLineClassMap] = useState<Record<number, LisaClass>>({});

  const totals = useMemo(() => {
    if (!uploadData) {
      return { fixed: 0, variable: 0, ignored: 0 };
    }
    let fixed = 0;
    let variable = 0;
    let ignored = 0;
    for (const line of uploadData.lines) {
      const cls = lineClassMap[line.id] ?? line.final_class ?? line.suggested_class;
      if (cls === "fixed") fixed += Number(line.line_total || 0);
      else if (cls === "variable") variable += Number(line.line_total || 0);
      else ignored += Number(line.line_total || 0);
    }
    return { fixed, variable, ignored };
  }, [uploadData, lineClassMap]);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Envie um arquivo PDF.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      setIsUploading(true);
      const { data } = await api.post<LisaLogUploadResponse>("/finance/lisalog/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUploadData(data);
      const nextMap: Record<number, LisaClass> = {};
      for (const line of data.lines) {
        nextMap[line.id] = line.final_class ?? line.suggested_class;
      }
      setLineClassMap(nextMap);
      toast.success(`Extrato processado: ${data.lines.length} linhas.`);
    } catch (err: any) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail ?? err?.response?.data?.message;
      if (status === 422 && !detail) {
        toast.error("Nao foi possivel ler o PDF. No backend, instale a dependencia pypdf e reinicie o servidor.");
      } else {
        toast.error(detail ?? "Falha ao processar extrato.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleApply = async () => {
    if (!uploadData) return;
    try {
      setIsApplying(true);
      const payload = {
        due_date: dueDate,
        competence_date: competenceMonthToDate(competenceDate),
        line_classifications: uploadData.lines.map((line) => ({
          line_id: line.id,
          final_class: lineClassMap[line.id] ?? line.final_class ?? line.suggested_class,
        })),
      };
      const { data } = await api.post<LisaLogApplyResponse>(
        `/finance/lisalog/uploads/${uploadData.upload_id}/apply`,
        payload
      );
      toast.success(data.message);
    } catch (err: any) {
      const detail = err?.response?.data?.detail ?? "Falha ao lancar no DRE.";
      toast.error(detail);
    } finally {
      setIsApplying(false);
    }
  };

  const handleExportExcel = async () => {
    if (!uploadData) return;
    try {
      setIsExporting(true);
      const payload = {
        line_classifications: uploadData.lines.map((line) => ({
          line_id: line.id,
          final_class: lineClassMap[line.id] ?? line.final_class ?? line.suggested_class,
        })),
      };
      const response = await api.post(
        `/finance/lisalog/uploads/${uploadData.upload_id}/export-xlsx`,
        payload,
        { responseType: "blob" }
      );

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const disposition = response.headers["content-disposition"] as string | undefined;
      const match = disposition?.match(/filename=\"?([^\";]+)\"?/i);
      link.href = url;
      link.download = match?.[1] ?? `lisalog_${uploadData.upload_id}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success("Excel exportado com sucesso.");
    } catch (err: any) {
      const detail = err?.response?.data?.detail ?? "Falha ao exportar Excel.";
      toast.error(detail);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
          <Boxes className="h-5 w-5 text-slate-600" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 leading-tight">Extrato LisaLog</h1>
          <p className="text-sm text-slate-500">
            Importe o PDF, classifique linhas entre Lisa Fixo e Lisa Variavel e lance direto no DRE.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
            {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
            <span className="text-sm font-medium text-slate-700">Enviar extrato PDF</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              className="hidden"
              onChange={(e) => handleUpload(e.target.files?.[0] ?? null)}
            />
          </label>

          <div className="flex items-center gap-2">
            <label className="text-sm text-slate-600">Vencimento lancamento</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => {
                const next = e.target.value;
                setDueDate(next);
                setCompetenceDate(defaultCompetenceFromDue(next));
              }}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-slate-600">Competencia DRE</label>
            <input
              type="month"
              value={competenceDate}
              onChange={(e) => setCompetenceDate(e.target.value)}
              className="h-10 rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>

          <button
            type="button"
            disabled={!uploadData || isApplying}
            onClick={handleApply}
            className="h-10 px-4 rounded-xl bg-slate-900 text-white text-sm font-medium disabled:opacity-50"
          >
            {isApplying ? "Lancando..." : "Lancar no DRE"}
          </button>
          <button
            type="button"
            disabled={!uploadData || isExporting}
            onClick={handleExportExcel}
            className="h-10 px-4 rounded-xl border border-slate-300 text-slate-700 bg-white text-sm font-medium disabled:opacity-50"
          >
            {isExporting ? "Exportando..." : "Exportar Excel"}
          </button>
        </div>

        {uploadData && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Total Extrato</p>
              <p className="text-lg font-semibold text-slate-900">{currency.format(Number(uploadData.total_services || 0))}</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <p className="text-xs text-emerald-700">Lisa Fixo</p>
              <p className="text-lg font-semibold text-emerald-800">{currency.format(totals.fixed)}</p>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
              <p className="text-xs text-blue-700">Lisa Variavel</p>
              <p className="text-lg font-semibold text-blue-800">{currency.format(totals.variable)}</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Ignorado</p>
              <p className="text-lg font-semibold text-slate-700">{currency.format(totals.ignored)}</p>
            </div>
          </div>
        )}
      </div>

      {uploadData && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 text-sm text-slate-600">
            {uploadData.original_filename} ({uploadData.lines.length} linhas)
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2 text-left">Servico</th>
                  <th className="px-4 py-2 text-right">Valor Unit.</th>
                  <th className="px-4 py-2 text-right">Quantidade</th>
                  <th className="px-4 py-2 text-right">Valor Total</th>
                  <th className="px-4 py-2 text-left">Classificacao</th>
                </tr>
              </thead>
              <tbody>
                {uploadData.lines.map((line) => {
                  const value = lineClassMap[line.id] ?? line.final_class ?? line.suggested_class;
                  return (
                    <tr key={line.id} className="border-t border-slate-100">
                      <td className="px-4 py-2 text-slate-800">{line.service_name}</td>
                      <td className="px-4 py-2 text-right text-slate-600">{currency.format(Number(line.unit_price || 0))}</td>
                      <td className="px-4 py-2 text-right text-slate-600">{Number(line.quantity || 0).toLocaleString("pt-BR")}</td>
                      <td className="px-4 py-2 text-right font-medium text-slate-900">{currency.format(Number(line.line_total || 0))}</td>
                      <td className="px-4 py-2">
                        <select
                          value={value}
                          onChange={(e) =>
                            setLineClassMap((prev) => ({
                              ...prev,
                              [line.id]: e.target.value as LisaClass,
                            }))
                          }
                          className="h-9 rounded-lg border border-slate-300 px-2 bg-white"
                        >
                          <option value="fixed">{CLASS_LABEL.fixed}</option>
                          <option value="variable">{CLASS_LABEL.variable}</option>
                          <option value="ignore">{CLASS_LABEL.ignore}</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
