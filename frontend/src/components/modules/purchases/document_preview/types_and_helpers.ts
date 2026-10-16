export interface BuyerProfile {
    id: string;
    label: string;
    company_name: string;
    tax_id: string;
    address_line1: string;
    address_line2: string;
    phone: string;
    email: string;
}

export interface MoldItemState {
    id: string;
    product_code: string;
    description: string;
    quantity: number;
    unit_type: string;
    price: number;
    amount: number;
}

export const BUYER_PRESETS: BuyerProfile[] = [
    {
        id: 'novoon_itajai',
        label: 'Novoon - Itajaí/SC Filial (PI Container)',
        company_name: 'NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA',
        tax_id: '55842202/0002-53',
        address_line1: 'Rodovia Deputado Antonio Heil, 1001. Km: 01 Sala: 102',
        address_line2: 'Itaipava, Itajaí, Santa Catarina, Brazil - 88316-000',
        phone: '+55 71 9132-0839',
        email: 'bruno.pena@animoshop.com.br',
    },
    {
        id: 'novoon_mold',
        label: 'Novoon - Itajaí/SC Matriz ARMZ G3 (Mold Padrão)',
        company_name: 'NOVOON COMERCIO VAREJISTA DE ELETRODOMÉSTICOS LTDA',
        tax_id: '55842202/0001-72',
        address_line1: 'Rodovia Deputado Antonio Heil, 1001. Km: 01 ARMZ: G3 Sala: 91',
        address_line2: 'Itajaí / SC',
        phone: 'Bruno Pena +55 71 9132-0839',
        email: 'bruno.pena@animoshop.com.br',
    },
];

// Helper: Convert USD Amount to Words in English
export function amountToWordsUSD(amount: number): string {
    if (!amount || amount <= 0) return 'SAY US DOLLARS ZERO ONLY';

    const units = [
        '', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN',
        'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN',
    ];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    function numToWords(n: number, isTop = true): string {
        if (n === 0) return '';
        const words: string[] = [];

        if (n >= 1000000) {
            const m = Math.floor(n / 1000000);
            words.push(numToWords(m, false) + ' MILLION');
            n %= 1000000;
            if (n > 0) words.push(',');
        }

        if (n >= 1000) {
            const t = Math.floor(n / 1000);
            words.push(numToWords(t, false) + ' THOUSAND');
            n %= 1000;
            if (n > 0) words.push(',');
        }

        if (n >= 100) {
            const h = Math.floor(n / 100);
            words.push(units[h] + ' HUNDRED');
            n %= 100;
            if (n > 0) words.push('AND');
        } else if (isTop && n > 0 && words.length > 0) {
            words.push('AND');
        }

        if (n > 0) {
            if (n < 20) {
                words.push(units[n]);
            } else {
                const t = Math.floor(n / 10);
                const u = n % 10;
                words.push(u > 0 ? `${tens[t]}-${units[u]}` : tens[t]);
            }
        }

        return words.join(' ').trim();
    }

    try {
        const dollars = Math.floor(amount);
        const cents = Math.round((amount - dollars) * 100);

        const dollarPart = numToWords(dollars) || 'ZERO';
        let res = `SAY US DOLLARS ${dollarPart}`;
        if (cents > 0) {
            const centPart = numToWords(cents, false);
            res += ` AND ${centPart} CENTS`;
        }
        res += ' ONLY';
        return res.replace(/\s+/g, ' ').replace(' ,', ',');
    } catch {
        return `SAY US DOLLARS ${amount.toFixed(2)} ONLY`;
    }
}

// Helper: Mold Invoice USD Amount to Words (Exact Factory Standard)
export function moldAmountToWordsUSD(amount: number): string {
    if (!amount || amount <= 0) return 'SAY US DOLLARS ZERO AND CENTS ZERO ONLY';

    const units = [
        '', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN',
        'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN',
    ];
    const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

    function numToWords(n: number, isTop = true): string {
        if (n === 0) return '';
        const words: string[] = [];

        if (n >= 1000000) {
            const m = Math.floor(n / 1000000);
            words.push(numToWords(m, false) + ' MILLION');
            n %= 1000000;
            if (n > 0) words.push(',');
        }

        if (n >= 1000) {
            const t = Math.floor(n / 1000);
            words.push(numToWords(t, false) + ' THOUSAND');
            n %= 1000;
            if (n > 0) words.push(',');
        }

        if (n >= 100) {
            const h = Math.floor(n / 100);
            words.push(units[h] + ' HUNDRED');
            n %= 100;
            if (n > 0) words.push('AND');
        } else if (isTop && n > 0 && words.length > 0) {
            words.push('AND');
        }

        if (n > 0) {
            if (n < 20) {
                words.push(units[n]);
            } else {
                const t = Math.floor(n / 10);
                const u = n % 10;
                words.push(u > 0 ? `${tens[t]}-${units[u]}` : tens[t]);
            }
        }

        return words.join(' ').trim();
    }

    try {
        const dollars = Math.floor(amount);
        const cents = Math.round((amount - dollars) * 100);

        const dollarPart = numToWords(dollars) || 'ZERO';
        let res = `SAY US DOLLARS ${dollarPart}`;
        if (cents > 0) {
            const centPart = numToWords(cents, false);
            res += ` AND ${centPart} CENTS`;
        } else {
            res += ' AND CENTS ZERO';
        }
        res += ' ONLY';
        return res.replace(/\s+/g, ' ').replace(' ,', ',');
    } catch {
        return `SAY US DOLLARS ${amount.toFixed(2)} ONLY`;
    }
}

// Helper: Mold Full English Date (e.g. "05 October 2026")
export function formatMoldFullDate(dateStr: string): string {
    if (!dateStr || dateStr === '—') return '';
    const clean = dateStr.split('T')[0].trim();
    const parts = clean.split('-');
    if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        if (!isNaN(year) && !isNaN(month) && !isNaN(day)) {
            const months = [
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December',
            ];
            const dayStr = day < 10 ? `0${day}` : `${day}`;
            return `${dayStr} ${months[month - 1]} ${year}`;
        }
    }
    return dateStr;
}
