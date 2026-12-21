/**
 * Identidade da empresa ativa no Financeiro.
 *
 * A empresa nunca é inferida por ausência de slug: enquanto o shell não
 * resolveu a empresa, a tela não deve consultar nem exibir dado financeiro.
 * Isso evita que uma resposta sem `X-Company-Slug` seja atribuída à Novoon
 * (comportamento antigo da DRE).
 */
export function normalizeCompanySlug(slug?: string | null): string | null {
    const normalized = (slug ?? "").trim().toLowerCase();
    return normalized.length > 0 ? normalized : null;
}

/** A base oficial embutida (planilha gerencial) é exclusiva da empresa Novoon. */
export function isNovoonCompany(slug?: string | null): boolean {
    return normalizeCompanySlug(slug) === "novoon";
}

/** Chave de cache sempre isolada por empresa; nunca usa "default" compartilhado. */
export function companyScopedKey<T extends readonly unknown[]>(
    key: T,
    companySlug?: string | null,
): readonly [...T, string] {
    return [...key, normalizeCompanySlug(companySlug) ?? "__no_company__"] as const;
}
