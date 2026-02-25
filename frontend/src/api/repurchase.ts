const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export interface RepurchaseSuggestion {
    sku: string;
    product_name: string;
    current_stock: number;
    forecast_30d: number;
    gap: number;
    suggested_quantity: number;
    avg_cif_cost: number;
    estimated_cost: number;
    days_until_stockout: number | null;
    urgency: "Crítico" | "Atenção" | "Planejável";
}

export async function fetchRepurchaseSuggestions(
    minUrgency?: string
): Promise<RepurchaseSuggestion[]> {
    const params = new URLSearchParams();
    if (minUrgency) params.append("min_urgency", minUrgency);

    const url = `${API_URL}/purchase/repurchase-suggestions${params.toString() ? `?${params.toString()}` : ""
        }`;

    const response = await fetch(url, {
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        cache: "no-store",
    });

    if (!response.ok) {
        throw new Error("Falha ao buscar sugestões de recompra");
    }

    return response.json();
}
