"""Availability Service — Read sources and coordinate availability projection.

Pareto 3.0 — L1-02.
Safely interfaces with ORM models (Inventory, PurchaseItem, PurchaseOrder, ImportOperation)
enforcing strict tenant isolation, canonical SKU matching, and qualification auditing.
"""

from __future__ import annotations

import logging
from datetime import date
from typing import Any, Optional, Sequence

from sqlalchemy.exc import SQLAlchemyError
from sqlmodel import Session, select

from app.modules.inventory.models import Inventory, ProductProfile
from app.modules.purchase.models import ImportOperation, PurchaseItem, PurchaseOrder

from .contracts import (
    AvailabilityProjectionResult,
    DemandPeriod,
    DisqualificationReason,
    InboundEntry,
    PhysicalStockPosition,
    ReadingState,
    StockLevelState,
)
from .engine import project_availability

logger = logging.getLogger(__name__)


class AvailabilityService:
    """Service layer for querying inventory positions, purchase inbounds, and projecting availability."""

    @classmethod
    def get_stock_position(
        cls,
        session: Session,
        *,
        company_id: int,
        sku: str,
        allow_unverified_blocked: bool = False,
    ) -> tuple[ReadingState, PhysicalStockPosition]:
        """Fetch verified stock position for a SKU within a specific company tenant.

        Respects tenant boundary (company_id) and recognizes that the Inventory table
        only persists physical quantity and reserved quantity, but lacks a blocked quantity column.
        """
        clean_sku = str(sku).strip()
        if not clean_sku:
            return (
                ReadingState.PARTIAL,
                PhysicalStockPosition(
                    physical_quantity=None,
                    reserved_quantity=None,
                    blocked_quantity=None,
                    vendable_quantity=None,
                    state=StockLevelState.UNKNOWN,
                    unavailability_reason="EMPTY_SKU_PROVIDED",
                ),
            )

        try:
            stmt = select(Inventory).where(
                Inventory.company_id == company_id,
                Inventory.sku == clean_sku,
            )
            inv = session.exec(stmt).first()

            if inv is None:
                # Check if the SKU exists in ProductProfile to verify whether it's a valid product with 0 stock
                prof_stmt = select(ProductProfile).where(
                    ProductProfile.company_id == company_id,
                    ProductProfile.product_sku == clean_sku,
                )
                prof = session.exec(prof_stmt).first()
                if prof is not None:
                    # Known product with no stock record in ERP
                    pos = PhysicalStockPosition.from_quantities(
                        physical=0.0,
                        reserved=0.0,
                        blocked=0.0 if allow_unverified_blocked else None,
                        allow_unverified_blocked=allow_unverified_blocked,
                    )
                    return (ReadingState.EMPTY_VALID, pos)

                return (
                    ReadingState.EMPTY_VALID,
                    PhysicalStockPosition(
                        physical_quantity=None,
                        reserved_quantity=None,
                        blocked_quantity=None,
                        vendable_quantity=None,
                        state=StockLevelState.UNKNOWN,
                        unavailability_reason="SKU_NOT_FOUND_IN_TENANT",
                    ),
                )

            physical_val = float(inv.quantity or 0.0)
            reserved_val = float(inv.reserved or 0.0)

            # Blocked stock is not tracked in the current Inventory table schema
            pos = PhysicalStockPosition.from_quantities(
                physical=physical_val,
                reserved=reserved_val,
                blocked=None,
                allow_unverified_blocked=allow_unverified_blocked,
            )
            state = ReadingState.SUCCESS if allow_unverified_blocked else ReadingState.PARTIAL
            return (state, pos)

        except SQLAlchemyError as exc:
            logger.error(
                "SQLAlchemyError querying inventory for SKU %s (company_id=%s): %s",
                clean_sku,
                company_id,
                exc,
            )
            return (
                ReadingState.SOURCE_ERROR,
                PhysicalStockPosition(
                    physical_quantity=None,
                    reserved_quantity=None,
                    blocked_quantity=None,
                    vendable_quantity=None,
                    state=StockLevelState.UNKNOWN,
                    unavailability_reason=f"DATABASE_ERROR: {exc.__class__.__name__}",
                ),
            )
        except Exception as exc:
            logger.exception("Unexpected error querying inventory: %s", exc)
            return (
                ReadingState.SOURCE_ERROR,
                PhysicalStockPosition(
                    physical_quantity=None,
                    reserved_quantity=None,
                    blocked_quantity=None,
                    vendable_quantity=None,
                    state=StockLevelState.UNKNOWN,
                    unavailability_reason=f"UNEXPECTED_ERROR: {str(exc)}",
                ),
            )

    @classmethod
    def get_inbound_entries(
        cls,
        session: Session,
        *,
        company_id: int,
        sku: str,
        variant_sku: Optional[str] = None,
    ) -> tuple[ReadingState, list[InboundEntry]]:
        """Query purchase orders and import operations for a SKU, evaluating qualification.

        Rules:
        - Strict tenant isolation: company_id must match across PurchaseItem, PurchaseOrder, ImportOperation.
        - Canonical SKU matching: matches by product_sku or voltage variant SKUs; NEVER by item product_name.
        - Stage and milestone qualification:
          * Operation draft, in_review, or cancelled -> DISQUALIFIED.
          * Delivered items -> DISQUALIFIED from future inbound to prevent double-counting with physical stock.
          * Aduana only -> DISQUALIFIED per open decision Q01 (aduana is customs clearance, not vendable inventory).
        """
        clean_sku = str(sku).strip()
        clean_variant = str(variant_sku).strip() if variant_sku else None

        if not clean_sku:
            return (ReadingState.PARTIAL, [])

        try:
            stmt = (
                select(PurchaseItem, PurchaseOrder, ImportOperation)
                .join(PurchaseOrder, PurchaseItem.order_id == PurchaseOrder.id)
                .join(ImportOperation, PurchaseOrder.operation_id == ImportOperation.id)
                .where(
                    PurchaseItem.company_id == company_id,
                    PurchaseOrder.company_id == company_id,
                    ImportOperation.company_id == company_id,
                )
            )

            # Match specifically on SKU columns, not on product_name
            if clean_variant:
                stmt = stmt.where(
                    (PurchaseItem.product_sku == clean_variant)
                    | (PurchaseItem.sku_127v == clean_variant)
                    | (PurchaseItem.sku_220v == clean_variant)
                    | (PurchaseItem.sku_bivolt == clean_variant)
                )
            else:
                stmt = stmt.where(
                    (PurchaseItem.product_sku == clean_sku)
                    | (PurchaseItem.sku_127v == clean_sku)
                    | (PurchaseItem.sku_220v == clean_sku)
                    | (PurchaseItem.sku_bivolt == clean_sku)
                )

            rows = session.exec(stmt).all()

            if not rows:
                return (ReadingState.EMPTY_VALID, [])

            entries: list[InboundEntry] = []
            today = date.today()

            for item, order, op in rows:
                ordered_qty = float(item.quantity or 0.0)

                # Check 1: Cancelled or Draft operations
                if op.status == "archived" or op.status == "cancelled":
                    entries.append(
                        InboundEntry(
                            item_id=item.id,
                            order_id=order.id,
                            operation_id=op.id,
                            operation_name=op.name,
                            sku=clean_sku,
                            variant_sku=clean_variant,
                            stage=op.status,
                            ordered_quantity=ordered_qty,
                            is_qualified=False,
                            disqualification_reason=DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED,
                            notes="Operação cancelada ou arquivada",
                        )
                    )
                    continue

                if op.approval_status in {"draft", "in_review"}:
                    entries.append(
                        InboundEntry(
                            item_id=item.id,
                            order_id=order.id,
                            operation_id=op.id,
                            operation_name=op.name,
                            sku=clean_sku,
                            variant_sku=clean_variant,
                            stage=op.status,
                            ordered_quantity=ordered_qty,
                            is_qualified=False,
                            disqualification_reason=DisqualificationReason.OPERATION_DRAFT_OR_CANCELLED,
                            notes=f"Aprovação formal pendente ({op.approval_status})",
                        )
                    )
                    continue

                # Check 2: Already delivered items (already physically in warehouse)
                if op.date_entregue is not None and op.date_entregue.date() <= today:
                    entries.append(
                        InboundEntry(
                            item_id=item.id,
                            order_id=order.id,
                            operation_id=op.id,
                            operation_name=op.name,
                            sku=clean_sku,
                            variant_sku=clean_variant,
                            stage=op.status,
                            ordered_quantity=ordered_qty,
                            milestone_date=op.date_entregue.date(),
                            milestone_type="ENTREGUE",
                            is_qualified=False,
                            disqualification_reason=DisqualificationReason.ALREADY_DELIVERED_PREVENT_DOUBLE_COUNTING,
                            notes="Carga já entregue no armazém; incorporada ao estoque físico",
                        )
                    )
                    continue

                # Check 3: Check milestone date
                # In current Pareto schema: date_entregue (future), date_aduana, date_transporte, date_embarcado
                milestone_date: Optional[date] = None
                milestone_type = "UNKNOWN"

                if op.date_entregue is not None and op.date_entregue.date() > today:
                    milestone_date = op.date_entregue.date()
                    milestone_type = "PREVISAO_ENTREGA"
                elif op.date_aduana is not None:
                    # Q01: Aduana date exists, but warehouse arrival date is NOT decided by business
                    milestone_date = op.date_aduana.date()
                    milestone_type = "ADUANA"

                if milestone_date is None:
                    entries.append(
                        InboundEntry(
                            item_id=item.id,
                            order_id=order.id,
                            operation_id=op.id,
                            operation_name=op.name,
                            sku=clean_sku,
                            variant_sku=clean_variant,
                            stage=op.status,
                            ordered_quantity=ordered_qty,
                            is_qualified=False,
                            disqualification_reason=DisqualificationReason.MISSING_MILESTONE_DATE,
                            notes="Nenhuma data de marco registrada para a importação",
                        )
                    )
                    continue

                # Check 4: Q01 evaluation
                if milestone_type == "ADUANA":
                    entries.append(
                        InboundEntry(
                            item_id=item.id,
                            order_id=order.id,
                            operation_id=op.id,
                            operation_name=op.name,
                            sku=clean_sku,
                            variant_sku=clean_variant,
                            stage=op.status,
                            ordered_quantity=ordered_qty,
                            milestone_date=milestone_date,
                            milestone_type="ADUANA",
                            is_qualified=False,
                            disqualification_reason=DisqualificationReason.Q01_ADUANA_NOT_VENDABLE,
                            notes="Data de aduana pendente de decisão Q01 para conversão em estoque vendável",
                        )
                    )
                    continue

                # Qualified confirmed future inbound
                entries.append(
                    InboundEntry(
                        item_id=item.id,
                        order_id=order.id,
                        operation_id=op.id,
                        operation_name=op.name,
                        sku=clean_sku,
                        variant_sku=clean_variant,
                        stage=op.status,
                        ordered_quantity=ordered_qty,
                        remaining_quantity=ordered_qty,
                        milestone_date=milestone_date,
                        milestone_type=milestone_type,
                        is_qualified=True,
                        confidence="CONFIRMED",
                        notes="Entrada qualificada com data prevista de entrega",
                    )
                )

            return (ReadingState.SUCCESS, entries)

        except SQLAlchemyError as exc:
            logger.error(
                "SQLAlchemyError querying purchase pipeline for SKU %s (company_id=%s): %s",
                clean_sku,
                company_id,
                exc,
            )
            return (ReadingState.SOURCE_ERROR, [])
        except Exception as exc:
            logger.exception("Unexpected error querying purchase pipeline: %s", exc)
            return (ReadingState.SOURCE_ERROR, [])

    @classmethod
    def get_projection(
        cls,
        session: Session,
        *,
        company_id: int,
        sku: str,
        reference_date: date,
        demand_series: Sequence[DemandPeriod],
        variant_sku: Optional[str] = None,
        frequency: str = "D",
        allow_unverified_blocked: bool = False,
    ) -> AvailabilityProjectionResult:
        """Fetch stock position and inbound entries from database, then project availability deterministically."""
        stock_state, stock_pos = cls.get_stock_position(
            session,
            company_id=company_id,
            sku=sku,
            allow_unverified_blocked=allow_unverified_blocked,
        )

        inbound_state, inbounds = cls.get_inbound_entries(
            session,
            company_id=company_id,
            sku=sku,
            variant_sku=variant_sku,
        )

        overall_metadata = {
            "stock_reading_state": stock_state.value,
            "inbound_reading_state": inbound_state.value,
            "allow_unverified_blocked": allow_unverified_blocked,
        }

        # If either query suffered a source database error, reflect it in the result
        if stock_state == ReadingState.SOURCE_ERROR or inbound_state == ReadingState.SOURCE_ERROR:
            result = project_availability(
                company_id=company_id,
                sku=sku,
                reference_date=reference_date,
                initial_stock=stock_pos,
                inbounds=inbounds,
                demand_series=demand_series,
                frequency=frequency,
                variant_sku=variant_sku,
                metadata=overall_metadata,
            )
            # Override reading state to SOURCE_ERROR so consumer knows the DB failed
            object.__setattr__(result, "reading_state", ReadingState.SOURCE_ERROR)
            return result

        return project_availability(
            company_id=company_id,
            sku=sku,
            reference_date=reference_date,
            initial_stock=stock_pos,
            inbounds=inbounds,
            demand_series=demand_series,
            frequency=frequency,
            variant_sku=variant_sku,
            metadata=overall_metadata,
        )
