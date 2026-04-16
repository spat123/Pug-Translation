/**
 * Простая обёртка для получения актуальных курсов (USD base) с кешированием.
 * Использует exchangerate.host (публичный, без API key).
 */
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour

let cachedAt: number | null = null;
let cachedRates: Record<string, number> | null = null; // rates as returned by API: base -> USD rates (1 USD = X currency)

export async function getUsdBaseRates(): Promise<Record<string, number>> {
    const now = Date.now();
    if (cachedRates && cachedAt && now - cachedAt < CACHE_TTL_MS) {
        return cachedRates;
    }

    try {
        const res = await fetch('https://api.exchangerate.host/latest?base=USD');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || !data.rates) throw new Error('Invalid response');
        cachedRates = data.rates as Record<string, number>;
        cachedAt = now;
        return cachedRates;
    } catch (e) {
        console.error('[exchange-rates] Failed to fetch rates:', e);
        // Fallback: minimal static rates
        // 1 USD = rate единиц валюты (как у API). KZT — ориентировочно при недоступности API.
        const fallback = { EUR: 0.85, GBP: 0.75, RUB: 90, KZT: 520, USD: 1 };
        // Note: API returns 1 USD = X currency. Our fallback follows same shape.
        cachedRates = fallback as Record<string, number>;
        cachedAt = now;
        return cachedRates;
    }
}

/**
 * Возвращает USD per unit mapping: e.g. { EUR: 1.176... } meaning 1 EUR = 1.176 USD
 */
export async function getUsdPerUnit(): Promise<Record<string, number>> {
    const rates = await getUsdBaseRates();
    const out: Record<string, number> = {};
    for (const [code, rate] of Object.entries(rates)) {
        // rate = how many units of currency = 1 USD -> 1 USD = rate * CUR
        // So 1 CUR = 1 / rate USD
        if (rate && typeof rate === 'number' && rate > 0) {
            out[code.toLowerCase()] = 1 / rate;
        }
    }
    // ensure usd present
    out['usd'] = 1;
    return out;
}

export function invalidateRatesCache(): void {
    cachedRates = null;
    cachedAt = null;
}

export async function refreshRates(): Promise<Record<string, number>> {
    invalidateRatesCache();
    return await getUsdBaseRates();
}


