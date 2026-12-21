/**
 * Regras locais da importação de extratos de marketplace.
 *
 * Selecionar o arquivo não transmite nada. Estas funções só dizem se o arquivo
 * pode ser preparado, se é repetição do último lote enviado e como traduzir o
 * erro do servidor — nenhuma delas grava no backend.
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

export interface SentMarketplaceFile {
  fingerprint: string;
  batchId: number;
}

export const MARKETPLACE_IMPORT_EXTENSIONS = [".xlsx", ".xls", ".csv"] as const;
export const MARKETPLACE_IMPORT_ACCEPT = MARKETPLACE_IMPORT_EXTENSIONS.join(",");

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

export function validateMarketplaceImportFile(
  file: ImportFileLike | null | undefined,
): ImportFileCheck {
  if (!file || !file.name || file.name.trim() === "") {
    return { valid: false, error: "Selecione um arquivo de extrato (.xlsx, .xls ou .csv)." };
  }

  const extension = fileExtension(file.name);
  if (!extension) {
    return {
      valid: false,
      error: `O arquivo “${file.name}” não tem extensão reconhecida. Use .xlsx, .xls ou .csv.`,
    };
  }

  if (!(MARKETPLACE_IMPORT_EXTENSIONS as readonly string[]).includes(extension)) {
    return {
      valid: false,
      error: `Formato não aceito: ${extension}. Envie o extrato em .xlsx, .xls ou .csv.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: `O arquivo “${file.name}” está vazio. Exporte o extrato novamente antes de enviar.`,
    };
  }

  return { valid: true };
}

/** Identidade local do arquivo: nome, tamanho e data de modificação. */
export function importFileFingerprint(file: ImportFileLike): string {
  return `${file.name.trim().toLowerCase()}|${file.size ?? 0}|${file.lastModified ?? 0}`;
}

/**
 * Aviso de repetição na mesma sessão. Não bloqueia o envio: quem decide criar
 * outro lote é o usuário, mas a tela precisa dizer que o lote será novo.
 */
export function describeDuplicateMarketplaceFile(
  file: ImportFileLike | null | undefined,
  sent: SentMarketplaceFile | null,
): string | null {
  if (!file || !sent) return null;
  if (importFileFingerprint(file) !== sent.fingerprint) return null;
  return `Este mesmo arquivo já foi enviado nesta sessão (lote ${sent.batchId}). Reenviar cria um novo lote e repete a conferência.`;
}

/** Extrai a mensagem útil de um erro de requisição sem inventar causas. */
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
