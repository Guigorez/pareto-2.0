"""
Marketplace Promotional Calendar
================================
Registers mega-events, double dates, and seasonal dates for Shopee, Mercado Livre, Amazon, and Magalu.
Helps the AI avoid myopic analysis of traffic/revenue spikes and post-campaign cooldowns.
"""

from datetime import date, timedelta
from typing import Dict, List


MARKETPLACE_EVENTS = [
    # Double Dates (Every month)
    {"date": "2026-01-01", "title": "1.1 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-02-02", "title": "2.2 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-02-16", "title": "Carnaval / Liquida Folia", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "seasonal"},
    {"date": "2026-03-03", "title": "3.3 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-03-15", "title": "Semana do Consumidor", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-04-04", "title": "4.4 — Data Dupla & Páscoa", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-05-05", "title": "5.5 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-05-10", "title": "Campanha Dia das Mães", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "seasonal"},
    {"date": "2026-06-06", "title": "6.6 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-06-12", "title": "Campanha Dia dos Namorados", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "seasonal"},
    {"date": "2026-07-01", "title": "Prime Day Amazon", "marketplaces": ["Amazon"], "type": "mega_event"},
    {"date": "2026-07-07", "title": "7.7 — Aniversário Shopee", "marketplaces": ["Shopee"], "type": "mega_event"},
    {"date": "2026-08-08", "title": "8.8 — Data Dupla", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "double_date"},
    {"date": "2026-08-09", "title": "Campanha Dia dos Pais", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "seasonal"},
    {"date": "2026-09-09", "title": "9.9 — Super Shopping Day Shopee", "marketplaces": ["Shopee", "Mercado Livre"], "type": "mega_event"},
    {"date": "2026-10-10", "title": "10.10 — Festival de Marcas / Dia das Crianças", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-11-11", "title": "11.11 — Maior Data Dupla Global", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-11-27", "title": "Black Friday", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-11-30", "title": "Cyber Monday", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-12-12", "title": "12.12 — Liquida Fim de Ano", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "mega_event"},
    {"date": "2026-12-25", "title": "Natal", "marketplaces": ["Shopee", "Mercado Livre", "Magalu", "Amazon"], "type": "seasonal"},
]


def get_marketplace_calendar_context(target_date: date, window_days: int = 10) -> List[Dict]:
    """
    Returns events that happened in the last `window_days` or will happen in the next `window_days`.
    """
    start_window = target_date - timedelta(days=window_days)
    end_window = target_date + timedelta(days=window_days)

    relevant = []
    for ev in MARKETPLACE_EVENTS:
        try:
            ev_date = date.fromisoformat(ev["date"])
            # Match current year or relative date
            ev_date_curr = ev_date.replace(year=target_date.year)
            if start_window <= ev_date_curr <= end_window:
                delta = (ev_date_curr - target_date).days
                if delta < 0:
                    status = f"Ocorreu há {abs(delta)} dias ({ev_date_curr.strftime('%d/%m')})"
                elif delta == 0:
                    status = f"HOJE ({ev_date_curr.strftime('%d/%m')})"
                else:
                    status = f"Em {delta} dias ({ev_date_curr.strftime('%d/%m')})"

                relevant.append({
                    "title": ev["title"],
                    "date": ev_date_curr.strftime("%d/%m/%Y"),
                    "marketplaces": ", ".join(ev["marketplaces"]),
                    "type": ev["type"],
                    "status": status,
                    "delta_days": delta,
                })
        except Exception:
            continue

    return sorted(relevant, key=lambda x: x["delta_days"])
