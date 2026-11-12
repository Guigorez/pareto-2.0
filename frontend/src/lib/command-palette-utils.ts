export type CommandFilterScope = "all" | "pages" | "records" | "actions";

export type HighlightSegment = {
  text: string;
  matched: boolean;
};

export const COMMAND_FILTER_SCOPES: { id: CommandFilterScope; label: string }[] = [
  { id: "all", label: "Tudo" },
  { id: "pages", label: "Módulos" },
  { id: "records", label: "Registros" },
  { id: "actions", label: "Ações" },
];

export function getCommandScopeLabel(scope: CommandFilterScope): string {
  return COMMAND_FILTER_SCOPES.find((item) => item.id === scope)?.label ?? "Tudo";
}

export function nextCommandScope(
  current: CommandFilterScope,
  reverse = false,
): CommandFilterScope {
  const index = COMMAND_FILTER_SCOPES.findIndex((item) => item.id === current);
  const safeIndex = index === -1 ? 0 : index;
  const delta = reverse ? -1 : 1;
  const nextIndex =
    (safeIndex + delta + COMMAND_FILTER_SCOPES.length) % COMMAND_FILTER_SCOPES.length;
  return COMMAND_FILTER_SCOPES[nextIndex].id;
}

export function normalizeSearchText(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function matchesSearchQuery(
  query: string,
  ...fields: Array<string | undefined | null>
): boolean {
  const normalizedQuery = normalizeSearchText(query).trim();
  if (!normalizedQuery) return true;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const haystack = fields
    .filter((field): field is string => Boolean(field && field.trim().length > 0))
    .map((field) => normalizeSearchText(field))
    .join(" ");

  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

export function splitHighlightSegments(
  text: string,
  query: string,
): HighlightSegment[] {
  if (!text) return [];

  const normQuery = normalizeSearchText(query).trim();
  if (!normQuery) {
    return [{ text, matched: false }];
  }

  const chars = Array.from(text);
  let normText = "";
  const normIndexToCharIndex: number[] = [];

  chars.forEach((ch, charIdx) => {
    const folded = normalizeSearchText(ch);
    for (const foldedChar of Array.from(folded)) {
      normText += foldedChar;
      normIndexToCharIndex.push(charIdx);
    }
  });

  const matchedChars = new Array<boolean>(chars.length).fill(false);

  const markMatches = (needle: string): boolean => {
    if (!needle) return false;
    let foundAny = false;
    let startAt = 0;

    while (startAt < normText.length) {
      const idx = normText.indexOf(needle, startAt);
      if (idx === -1) break;
      foundAny = true;
      const endIdx = idx + needle.length - 1;
      const startChar = normIndexToCharIndex[idx];
      const endChar = normIndexToCharIndex[endIdx];
      if (startChar !== undefined && endChar !== undefined) {
        for (let c = startChar; c <= endChar; c += 1) {
          matchedChars[c] = true;
        }
      }
      startAt = idx + needle.length;
    }

    return foundAny;
  };

  const matchedPhrase = markMatches(normQuery);
  if (!matchedPhrase) {
    const tokens = normQuery.split(/\s+/).filter(Boolean);
    const significantTokens =
      tokens.length > 1 ? tokens.filter((token) => token.length >= 2) : tokens;
    significantTokens.forEach((token) => {
      markMatches(token);
    });
  }

  const segments: HighlightSegment[] = [];
  for (let i = 0; i < chars.length; i += 1) {
    const isMatched = matchedChars[i];
    const prev = segments[segments.length - 1];
    if (prev && prev.matched === isMatched) {
      prev.text += chars[i];
    } else {
      segments.push({ text: chars[i], matched: isMatched });
    }
  }

  return segments;
}

const LEGACY_SEARCH_ROUTE_MAP: Array<[string, string]> = [
  ["/purchases/planning", "/compras/planejamento"],
  ["/purchases", "/compras"],
  ["/sales/products", "/operacoes/inventario"],
  ["/sales", "/vendas"],
  ["/tasks", "/tarefas"],
];

/**
 * Maps legacy English URLs still returned by the backend `/search` endpoint
 * to the active App Router paths in Portuguese while keeping valid query params.
 */
export function normalizeSearchResultUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "/home";

  const normalizedInput = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

  try {
    const parsed = new URL(normalizedInput, "https://pareto.local");
    let pathname = parsed.pathname;

    for (const [legacyPrefix, nextPrefix] of LEGACY_SEARCH_ROUTE_MAP) {
      if (pathname === legacyPrefix || pathname.startsWith(`${legacyPrefix}/`)) {
        pathname = `${nextPrefix}${pathname.slice(legacyPrefix.length)}`;
        break;
      }
    }

    // Legacy backend container links include `tab=containers`, which is not a
    // tab id in `/compras/planejamento` (overview already renders containers).
    if (
      pathname === "/compras/planejamento" &&
      parsed.searchParams.get("tab") === "containers"
    ) {
      parsed.searchParams.delete("tab");
    }

    const search = parsed.searchParams.toString();
    return `${pathname}${search ? `?${search}` : ""}${parsed.hash}`;
  } catch {
    return normalizedInput;
  }
}
