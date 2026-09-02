"""Protected, read-only server metrics endpoint."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request

from app.core.dependencies import RequirePermission
from app.core.permissions import PermissionsRegistry
from app.modules.observability.metrics import http_metrics
from app.modules.observability.schemas import ObservabilityOverview


router = APIRouter()


@router.get(
    "/overview",
    response_model=ObservabilityOverview,
    dependencies=[
        Depends(
            RequirePermission(
                PermissionsRegistry.PAGE_SYSTEM_OBSERVABILITY,
                "can_view",
            )
        )
    ],
)
async def get_observability_overview(request: Request) -> ObservabilityOverview:
    """Return recent route aggregates for the authenticated active company."""

    company = getattr(request.state, "company", None)
    company_id = company.get("id") if isinstance(company, dict) else None
    if company_id is None:
        raise HTTPException(status_code=400, detail="Contexto de empresa não fornecido.")

    snapshot = http_metrics.snapshot(company_id=int(company_id))
    snapshot["generated_at"] = datetime.fromtimestamp(
        snapshot["generated_at"], tz=timezone.utc
    )
    for route in snapshot["routes"]:
        route["last_seen"] = datetime.fromtimestamp(
            route["last_seen"], tz=timezone.utc
        )
    return ObservabilityOverview.model_validate(snapshot)
