/**
 * Regras locais da validação de etiquetas LisaLog.
 *
 * Escolher a planilha não envia nada e não grava o controle de geração. O envio
 * acontece somente em "Validar planilha"; gerar o XLSX é um passo local.
 */

export interface ImportFileLike {
  name: string;
  size?: number;
  lastModified?: number;
}

export interface ImportFileCheck {
  valid: boolean;
  error?: string;
}

export interface ValidatedEtiquetasFile {
  fingerprint: string;
  totalRecords: number;
}

export const ETIQUETAS_IMPORT_EXTENSIONS = [".xlsx", ".xls", ".csv"] as const;
export const ETIQUETAS_IMPORT_ACCEPT = ETIQUETAS_IMPORT_EXTENSIONS.join(",");

export function fileExtension(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const dot = trimmed.lastIndexOf(".");
  return dot <= 0 ? "" : trimmed.slice(dot);
}

export function formatImportFileSize(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "tamanho desconhecido";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function validateEtiquetasImportFile(
  file: ImportFileLike | null | undefined,
): ImportFileCheck {
  if (!file || !file.name || file.name.trim() === "") {
    return { valid: false, error: "Selecione a planilha de envio (.xlsx, .xls ou .csv)." };
  }

  const extension = fileExtension(file.name);
  if (!extension) {
    return {
      valid: false,
      error: `O arquivo “${file.name}” não tem extensão reconhecida. Use .xlsx, .xls ou .csv.`,
    };
  }

  if (!(ETIQUETAS_IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
    return {
      valid: false,
      error: `Formato não aceito: ${extension}. Exporte a planilha de envio em .xlsx, .xls ou .csv.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: `O arquivo “${file.name}” está vazio. Exporte a planilha do canal novamente.`,
    };
  }

  return { valid: true };
}

export function importFileFingerprint(file: ImportFileLike): string {
  return `${file.name.trim().toLowerCase()}|${file.size ?? 0}|${file.lastModified ?? 0}`;
}

/**
 * A validação já registra a remessa no controle de geração do servidor.
 * Revalidar o mesmo arquivo é permitido, mas precisa ficar explícito.
 */
export function describeDuplicateEtiquetasFile(
  file: ImportFileLike | null | undefined,
  validated: ValidatedEtiquetasFile | null,
): string | null {
  if (!file || !validated) return null;
  if (importFileFingerprint(file) !== validated.fingerprint) return null;
  return `Esta mesma planilha já foi validada nesta sessão (${validated.totalRecords} registro(s) no lote anterior). Validar de novo repete a consulta ao ERP.`;
}

export function describeImportRequestError(error: unknown, fallback: string): string {
  if (typeof error === "string" && error.trim()) return error.trim();

  if (error && typeof error === "object") {
    const candidate = error as {
      message?: unknown;
      response?: { data?: { detail?: unknown; message?: unknown } };
    };
    const detail = candidate.response?.data?.detail ?? candidate.response?.data?.message;

    if (typeof detail === "string" && detail.trim()) return detail.trim();
    if (Array.isArray(detail)) {
      const parts = detail
        .map((item) =>
          item && typeof item === "object" && typeof (item as { msg?: unknown }).msg === "string"
            ? ((item as { msg: string }).msg)
            : "",
        )
        .filter(Boolean);
      if (parts.length > 0) return parts.join(" ");
    }

    if (typeof candidate.message === "string" && candidate.message.trim()) {
      return candidate.message.trim();
    }
  }

  return fallback;
}
