"""
Forecasting Router
==================
GET /api/v1/forecast/{sku}        → Full forecast for one SKU
GET /api/v1/forecast/top-risk     → Top 10 SKUs by stockout risk
POST /api/v1/forecast/alerts      → Scan all SKUs + create notifications
"""

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_async_session
from app.modules.forecasting.service import get_sku_forecast, get_top_risk_skus

router = APIRouter()


@router.get("/top-risk")
async def top_risk(
    limit: int = 10,
    db: AsyncSession = Depends(get_async_session),
):
    """Return top N SKUs with highest stockout risk."""
    risks = await get_top_risk_skus(db, limit=limit)
    return {"risks": risks, "total": len(risks)}


@router.post("/alerts")
async def generate_alerts(
    db: AsyncSession = Depends(get_async_session),
):
    """
    Scan all SKUs, create notifications in the database for
    any SKU with stockout predicted in < 30 days.
    """
    from app.modules.forecasting.service import _list_skus_with_sales
    from app.modules.notifications.models import Notification
    from sqlalchemy import select

    skus = await _list_skus_with_sales(db, limit=100)
    created = 0

    for sku in skus:
        try:
            result = await get_sku_forecast(sku, db)
            if "error" in result:
                continue

            stockout = result.get("stockout", {})
            days = stockout.get("days_until_stockout")
            risk = stockout.get("risk_level", "safe")

            if days is not None and days <= 30:
                notif_type = "error" if risk == "critical" else "warning"
                title = f"🚨 Stockout: {sku}" if risk == "critical" else f"⚠️ Alerta: {sku}"
                message = (
                    f"Estoque de {sku} vai esgotar em {days} dias "
                    f"(estoque atual: {result['current_stock']:.0f} un, "
                    f"previsão 30d: {result['totals']['forecast_30d']:.0f} un)"
                )

                notif = Notification(
                    title=title,
                    message=message,
                    type=notif_type,
                    entity_type="sku",
                    url=f"/sales/forecast?sku={sku}",
                )
                db.add(notif)
                created += 1
        except Exception:
            continue

    await db.commit()
    return {"alerts_created": created}


@router.get("/{sku}")
async def sku_forecast(
    sku: str,
    db: AsyncSession = Depends(get_async_session),
):
    """Full demand forecast for a single SKU."""
    result = await get_sku_forecast(sku, db)
    if result.get("error") == "no_data":
        raise HTTPException(
            status_code=404,
            detail=result.get("message", f"Nenhum dado encontrado para SKU: {sku}"),
        )
    return result
