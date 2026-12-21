import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getMarginColorClass(margin: number): string {
  if (margin >= 20) return "text-emerald-700 bg-emerald-100" // Excelente
  if (margin >= 17) return "text-emerald-500 bg-emerald-50" // Ótimo
  if (margin >= 14) return "text-lime-600 bg-lime-100" // Bom
  if (margin >= 10) return "text-yellow-600 bg-yellow-100" // OK
  if (margin >= 5) return "text-orange-500 bg-orange-50" // Ruim
  if (margin >= 1) return "text-red-500 bg-red-50" // Muito Ruim
  return "text-red-700 bg-red-100 font-bold" // Horrível (<= 0)
}

export function getMarginTextColorClass(margin: number): string {
  if (margin >= 20) return "text-emerald-700"
  if (margin >= 17) return "text-emerald-500"
  if (margin >= 14) return "text-lime-600"
  if (margin >= 10) return "text-yellow-600"
  if (margin >= 5) return "text-orange-500"
  if (margin >= 1) return "text-red-500"
  return "text-red-700"
}

export async function downloadFile(url: string, filename: string) {
    try {
        // Resolve URL if relative
        let finalUrl = url;
        if (url.startsWith('/')) {
            const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000').replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
            finalUrl = `${baseUrl}${url}`;
        }

        const response = await fetch(finalUrl);
        const blob = await response.blob();
        const blobUrl = window.URL.createObjectURL(blob);
        
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        
        // Cleanup
        document.body.removeChild(link);
        window.URL.revokeObjectURL(blobUrl);
    } catch (error) {
        console.error("Download failed", error);
        // Fallback to window.open if fetch fails
        window.open(url, "_blank");
    }
}

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const NUMBER_FORMATTER = new Intl.NumberFormat('pt-BR');

const PERCENT_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const formatCurrency = (value: number | string | null | undefined) => {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? 0));
  const safeNum = Number.isFinite(num) ? num : 0;
  return BRL_FORMATTER.format(safeNum);
};

export const formatCurrencyWithCents = formatCurrency;

export const formatNumber = (value: number | string | null | undefined) => {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? 0));
  const safeNum = Number.isFinite(num) ? num : 0;
  return NUMBER_FORMATTER.format(safeNum);
};

export const formatPercent = (value: number | string | null | undefined) => {
  const num = typeof value === 'number' ? value : parseFloat(String(value ?? 0));
  const safeNum = Number.isFinite(num) ? num : 0;
  return PERCENT_FORMATTER.format(safeNum / 100);
};

/**
 * Parses a number entered in Brazilian format (e.g. 487737,41 or 487.737,41)
 * or international format (487737.41) into a valid JavaScript float.
 */
export function parsePtBrNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  let s = String(value).trim();
  if (!s) return 0;

  // Remove currency prefix and non-digits except comma, period, minus
  s = s.replace(/^[^\d,-]+/, "").trim();

  // If string contains both '.' and ','
  if (s.includes(".") && s.includes(",")) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) {
      // Brazilian format: 1.234,56 -> 1234.56
      s = s.replace(/\./g, "").replace(",", ".");
    } else {
      // US format: 1,234.56 -> 1234.56
      s = s.replace(/,/g, "");
    }
  } else if (s.includes(",")) {
    // Comma decimal: 487737,41 -> 487737.41
    s = s.replace(",", ".");
  }

  const parsed = parseFloat(s);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function resolveImageUrl(url?: string | null): string {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    return url;
  }
  if (url.startsWith('/uploads/')) {
    const rawApi = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
    const backendBase = rawApi.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');
    return `${backendBase}${url}`;
  }
  return url;
}
