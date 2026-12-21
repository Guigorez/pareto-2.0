import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  SpreadsheetWorkbench,
  countPendingRows,
  evaluateConfirmGate,
  filterWorkbenchRows,
  nextPendingRowId,
  runWorkbenchConfirm,
  type SpreadsheetWorkbenchProps,
  type WorkbenchRow,
} from "../SpreadsheetWorkbench";

const rows: WorkbenchRow[] = [
  {
    id: "r1",
    identifier: "00481-127V",
    sourceLine: 2,
    previousValue: "10",
    proposedValue: "12",
    difference: "+2",
    reason: "Custo corrigido",
  },
  {
    id: "r2",
    identifier: "00481-220V",
    sourceLine: 3,
    previousValue: "8",
    proposedValue: "8",
    reason: "Sem alteração",
  },
  {
    id: "r3",
    identifier: "00902-001",
    sourceLine: 7,
    previousValue: "0",
    proposedValue: "4",
    difference: "+4",
    reason: "Novo SKU",
  },
];

const baseProps: SpreadsheetWorkbenchProps = {
  open: true,
  onClose: () => {},
  stage: "preview",
  title: "Importar gastos",
  rows,
};

function renderMarkup(overrides: Partial<SpreadsheetWorkbenchProps> = {}): string {
  return renderToStaticMarkup(<SpreadsheetWorkbench {...baseProps} {...overrides} />);
}

function confirmButtonTag(html: string): string {
  const match = html.match(/<button[^>]*data-workbench-confirm[^>]*>/);
  expect(match, "botão de confirmação deve existir no rodapé").not.toBeNull();
  return match?.[0] ?? "";
}

describe("SpreadsheetWorkbench · leitura honesta", () => {
  it("preserva códigos com zeros à esquerda como texto e em fonte monoespaçada", () => {
    const html = renderMarkup({ onlyPendingDefault: false });

    expect(html).toContain(">00481-127V<");
    expect(html).toContain(">00481-220V<");
    expect(html).toContain("font-mono");
    expect(html).toContain("Linha");
    expect(html).toContain("Valor anterior");
    expect(html).toContain("Valor proposto");
    expect(html).toContain("Diferença");
    expect(html).toContain("Motivo");
  });

  it("separa leitura local de arquivo já armazenado no servidor", () => {
    const reading = renderMarkup({
      stage: "local_reading",
      serverBatchId: undefined,
    });
    expect(reading).toContain('data-workbench-stage="local_reading"');
    expect(reading).toContain("ainda não foi enviado ao servidor");

    const stored = renderMarkup({
      stage: "server_stored",
      serverBatchId: "lote-4821",
      fileName: "gastos-shopee.xlsx",
    });
    expect(stored).toContain('data-workbench-stage="server_stored"');
    expect(stored).toContain("armazenado no servidor");
    expect(stored).toContain("gastos-shopee.xlsx");
    expect(stored).toContain("lote-4821");
  });

  it("permite que o fluxo substitua a mensagem da etapa sem perder o portão", () => {
    const html = renderMarkup({
      stage: "preview",
      canConfirm: true,
      stageMessage: "A validação já registrou a remessa; gerar etiquetas monta o XLSX local.",
    });

    expect(html).toContain("A validação já registrou a remessa; gerar etiquetas monta o XLSX local.");
    expect(html).not.toContain("Nada foi aplicado ao domínio até você confirmar.");
    expect(confirmButtonTag(html)).not.toContain("disabled");
  });
});

describe("SpreadsheetWorkbench · filtro e teclado", () => {
  it("alterna Só pendências e mantém a contagem exata", () => {
    expect(countPendingRows(rows)).toBe(2);
    expect(filterWorkbenchRows(rows, true).map((row) => row.id)).toEqual(["r1", "r3"]);
    expect(filterWorkbenchRows(rows, false).map((row) => row.id)).toEqual(["r1", "r2", "r3"]);

    const onlyPending = renderMarkup({ onlyPendingDefault: true });
    expect(onlyPending).toContain(">00481-127V<");
    expect(onlyPending).not.toContain(">00481-220V<");

    const allRows = renderMarkup({ onlyPendingDefault: false });
    expect(allRows).toContain(">00481-220V<");
  });

  it("navega por j/k entre pendências, ignorando linhas iguais", () => {
    expect(nextPendingRowId(rows, null, "next")).toBe("r1");
    expect(nextPendingRowId(rows, null, "prev")).toBe("r3");
    expect(nextPendingRowId(rows, "r1", "next")).toBe("r3");
    expect(nextPendingRowId(rows, "r3", "next")).toBe("r1");
    expect(nextPendingRowId(rows, "r1", "prev")).toBe("r3");
    expect(nextPendingRowId([], null, "next")).toBeNull();
    expect(
      nextPendingRowId(
        [{ id: "only", identifier: "A", previousValue: "1", proposedValue: "1" }],
        null,
        "next",
      ),
    ).toBeNull();
  });
});

describe("SpreadsheetWorkbench · confirmação", () => {
  it("bloqueia o botão quando canConfirm é falso e mostra o motivo da permissão", () => {
    const html = renderMarkup({
      canConfirm: false,
      permissionReason: "Seu perfil importa, mas não confirma lotes.",
      confirmLabel: "Confirmar gastos",
    });

    expect(confirmButtonTag(html)).toContain("disabled");
    expect(html).toContain("Seu perfil importa, mas não confirma lotes.");
    expect(html).toContain("Confirmar gastos");
    expect(evaluateConfirmGate({ stage: "preview", canConfirm: false })).toEqual({
      enabled: false,
      reason: "permission",
    });
  });

  it("libera a confirmação somente na prévia, para quem pode confirmar", () => {
    const html = renderMarkup({ canConfirm: true, confirmLabel: "Gerar etiquetas" });
    expect(confirmButtonTag(html)).not.toContain("disabled");
    expect(html).toContain("Gerar etiquetas");

    expect(evaluateConfirmGate({ stage: "preview", canConfirm: true })).toEqual({ enabled: true });
    expect(evaluateConfirmGate({ stage: "applying", canConfirm: true })).toEqual({
      enabled: false,
      reason: "applying",
    });
    expect(evaluateConfirmGate({ stage: "server_stored", canConfirm: true })).toEqual({
      enabled: false,
      reason: "stage",
    });
  });

  it("dispara onConfirm apenas quando o portão permite", () => {
    const onConfirm = vi.fn();

    expect(runWorkbenchConfirm({ stage: "preview", canConfirm: true, onConfirm })).toBe(true);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    onConfirm.mockClear();
    expect(runWorkbenchConfirm({ stage: "preview", canConfirm: false, onConfirm })).toBe(false);
    expect(runWorkbenchConfirm({ stage: "applying", canConfirm: true, onConfirm })).toBe(false);
    expect(runWorkbenchConfirm({ stage: "applied", canConfirm: true, onConfirm })).toBe(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
