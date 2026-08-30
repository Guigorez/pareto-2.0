export interface BoletoDecoded {
    type: "bancario" | "concessionaria";
    barcode: string;
    barcode_formatted: string;
    bank_code?: string;
    bank_name?: string;
    due_date?: string; // YYYY-MM-DD
    amount?: number;
    is_valid: boolean;
}

export const BRAZILIAN_BANKS: Record<string, string> = {
    "001": "Banco do Brasil",
    "033": "Santander",
    "104": "Caixa Econômica Federal",
    "237": "Bradesco",
    "341": "Itaú",
    "077": "Banco Inter",
    "260": "Nubank",
    "212": "Banco Original",
    "422": "Banco Safra",
    "756": "Sicoob",
    "748": "Sicredi",
    "336": "C6 Bank",
    "208": "BTG Pactual",
    "380": "PicPay",
    "290": "PagBank / PagSeguro",
    "323": "Mercado Pago",
    "403": "Banco Cora",
    "655": "Banco Votorantim / BV",
    "707": "Banco Daycoval",
    "041": "Banrisul",
    "004": "Banco do Nordeste",
    "070": "BRB",
    "246": "Banco ABC Brasil",
    "021": "Banestes",
    "633": "Banco Rendimento",
    "136": "Unicred",
    "085": "Ailos",
};

export const CONCESSIONARIA_SEGMENTS: Record<string, string> = {
    "1": "Prefeitura / Tributos Municipais",
    "2": "Saneamento / Água e Esgoto",
    "3": "Energia Elétrica e Gás",
    "4": "Telecomunicações",
    "5": "Órgãos Governamentais / Tributos",
    "6": "Carnês e Outros",
    "7": "Multas de Trânsito",
    "9": "Outros",
};

export function formatBoletoCode(raw: string): string {
    const digits = (raw || "").replace(/\D/g, "");
    if (digits.length === 47) {
        return `${digits.slice(0, 5)}.${digits.slice(5, 10)} ${digits.slice(10, 15)}.${digits.slice(15, 21)} ${digits.slice(21, 26)}.${digits.slice(26, 32)} ${digits.slice(32, 33)} ${digits.slice(33, 47)}`;
    }
    if (digits.length === 48) {
        return `${digits.slice(0, 11)}-${digits.slice(11, 12)} ${digits.slice(12, 23)}-${digits.slice(23, 24)} ${digits.slice(24, 35)}-${digits.slice(35, 36)} ${digits.slice(36, 47)}-${digits.slice(47, 48)}`;
    }
    return raw;
}

export function calculateBoletoDueDate(factor: number): string | undefined {
    if (factor <= 0) return undefined;

    const currentYear = new Date().getFullYear();

    // Ciclo 2 (FEBRABAN pós 22/02/2025): base 2022-05-29
    const baseCycle2 = new Date(Date.UTC(2022, 4, 29));
    const dateCycle2 = new Date(baseCycle2.getTime() + factor * 86400000);

    // Ciclo 1 legado: base 1997-10-07
    const baseCycle1 = new Date(Date.UTC(1997, 9, 7));
    const dateCycle1 = new Date(baseCycle1.getTime() + factor * 86400000);

    let chosenDate = dateCycle1;
    if (currentYear >= 2025) {
        const year2 = dateCycle2.getUTCFullYear();
        if (year2 >= 2025 && year2 <= 2050) {
            chosenDate = dateCycle2;
        }
    }

    const y = chosenDate.getUTCFullYear();
    const m = String(chosenDate.getUTCMonth() + 1).padStart(2, "0");
    const d = String(chosenDate.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function decodeBoleto(code: string): BoletoDecoded | null {
    const digits = (code || "").replace(/\D/g, "");

    // 1. Boleto Bancário (47 dígitos)
    if (digits.length === 47) {
        const bankCode = digits.slice(0, 3);
        const bankName = BRAZILIAN_BANKS[bankCode] || `Banco ${bankCode}`;
        const factor = parseInt(digits.slice(33, 37), 10);
        const valorCents = parseInt(digits.slice(37, 47), 10);

        const dueDate = calculateBoletoDueDate(factor);
        const amount = valorCents > 0 ? valorCents / 100 : 0;

        return {
            type: "bancario",
            barcode: digits,
            barcode_formatted: formatBoletoCode(digits),
            bank_code: bankCode,
            bank_name: bankName,
            due_date: dueDate,
            amount: amount,
            is_valid: true,
        };
    }

    // 2. Concessionária / Arrecadação (48 dígitos)
    if (digits.length === 48 && digits.startsWith("8")) {
        const segCode = digits[1];
        const segName = CONCESSIONARIA_SEGMENTS[segCode] || "Concessionária / Tributos";
        const valType = digits[2];

        // Montagem do código 44 posições (removendo 12º dígito de cada bloco)
        const b1 = digits.slice(0, 11);
        const b2 = digits.slice(12, 23);
        const b3 = digits.slice(24, 35);
        const b4 = digits.slice(36, 47);
        const code44 = b1 + b2 + b3 + b4;

        let amount = 0;
        if (valType === "6" || valType === "8") {
            const rawVal = code44.slice(4, 15);
            const valNum = parseInt(rawVal, 10);
            if (!isNaN(valNum)) {
                amount = valNum / 100;
            }
        }

        return {
            type: "concessionaria",
            barcode: digits,
            barcode_formatted: formatBoletoCode(digits),
            bank_name: segName,
            amount: amount > 0 ? amount : undefined,
            is_valid: true,
        };
    }

    return null;
}
