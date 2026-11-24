from typing import List, Optional

from sqlmodel import Session, select
from sqlalchemy import func

from app.core.time import utcnow
from app.modules.sales.models import (
    AdsProductGroup,
    AdsProductGroupItem,
    AdSpend,
    AdsPlan,
    AdsDailySnapshot,
    AdsAllocationAudit,
    AdsSafetyProfile,
)
from app.modules.sales.schemas import (
    AdsProductGroupCreate,
    AdsProductGroupItemCreate,
    AdsProductGroupItemUpdate,
    AdsProductGroupUpdate,
)


class AdsGroupService:
    @staticmethod
    def _clear_primary_flag(session: Session, company_id: int, group_id: int, ignore_item_id: Optional[int] = None) -> None:
        query = select(AdsProductGroupItem).where(
            AdsProductGroupItem.company_id == company_id,
            AdsProductGroupItem.group_id == group_id,
            AdsProductGroupItem.is_primary == True,  # noqa: E712
        )
        current_primary_items = session.execute(query).scalars().all()
        for current_item in current_primary_items:
            if ignore_item_id is not None and current_item.id == ignore_item_id:
                continue
            current_item.is_primary = False
            current_item.updated_at = utcnow()
            session.add(current_item)

    @staticmethod
    def list_groups(
        session: Session,
        company_id: int,
        channel: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[AdsProductGroup]:
        query = select(AdsProductGroup).where(AdsProductGroup.company_id == company_id)
        if channel:
            query = query.where(AdsProductGroup.channel == channel.upper())
        if status:
            query = query.where(AdsProductGroup.status == status)
        query = query.order_by(AdsProductGroup.name.asc())
        return list(session.execute(query).scalars().all())

    @staticmethod
    def create_group(
        session: Session,
        company_id: int,
        payload: AdsProductGroupCreate,
        commit: bool = True,
    ) -> AdsProductGroup:
        clean_code = payload.code.strip().upper()
        existing = session.execute(
            select(AdsProductGroup).where(
                AdsProductGroup.company_id == company_id,
                func.upper(func.trim(AdsProductGroup.code)) == clean_code,
                AdsProductGroup.channel == payload.channel.upper(),
            )
        ).scalar_one_or_none()
        if existing:
            raise ValueError("Ja existe um grupo ADS com esse codigo nesse canal")

        group = AdsProductGroup(
            company_id=company_id,
            code=clean_code,
            name=payload.name.strip(),
            channel=payload.channel.upper(),
            marketplace=payload.marketplace.upper() if payload.marketplace else None,
            allocation_rule=payload.allocation_rule,
            status=payload.status,
            notes=payload.notes,
            shopee_product_id=payload.shopee_product_id.strip() if getattr(payload, 'shopee_product_id', None) else None,
            tiktok_product_id=payload.tiktok_product_id.strip() if getattr(payload, 'tiktok_product_id', None) else None,
            ml_product_id=payload.ml_product_id.strip() if getattr(payload, 'ml_product_id', None) else None,
        )
        session.add(group)
        session.flush()
        if commit:
            session.commit()
            session.refresh(group)
        return group

    @staticmethod
    def update_group(
        session: Session,
        company_id: int,
        group_id: int,
        payload: AdsProductGroupUpdate,
        commit: bool = True,
    ) -> AdsProductGroup:
        group = session.get(AdsProductGroup, group_id)
        if not group or group.company_id != company_id:
            raise ValueError("Grupo ADS nao encontrado")

        if payload.name is not None:
            group.name = payload.name.strip()
        if payload.marketplace is not None:
            group.marketplace = payload.marketplace.upper() if payload.marketplace else None
        if payload.allocation_rule is not None:
            group.allocation_rule = payload.allocation_rule
        if payload.status is not None:
            group.status = payload.status
        if payload.notes is not None:
            group.notes = payload.notes
        if "shopee_product_id" in payload.model_fields_set:
            val = payload.shopee_product_id
            group.shopee_product_id = val.strip() if val else None
        if "tiktok_product_id" in payload.model_fields_set:
            val = payload.tiktok_product_id
            group.tiktok_product_id = val.strip() if val else None
        if "ml_product_id" in payload.model_fields_set:
            val = payload.ml_product_id
            group.ml_product_id = val.strip() if val else None
        group.updated_at = utcnow()

        session.add(group)
        session.flush()
        if commit:
            session.commit()
            session.refresh(group)
        return group

    @staticmethod
    def list_group_items(session: Session, company_id: int, group_id: int) -> List[AdsProductGroupItem]:
        query = (
            select(AdsProductGroupItem)
            .where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id == group_id,
            )
            .order_by(AdsProductGroupItem.is_primary.desc(), AdsProductGroupItem.product_sku.asc())
        )
        return list(session.execute(query).scalars().all())

    @staticmethod
    def add_group_item(
        session: Session,
        company_id: int,
        group_id: int,
        payload: AdsProductGroupItemCreate,
        commit: bool = True,
    ) -> AdsProductGroupItem:
        group = session.get(AdsProductGroup, group_id)
        if not group or group.company_id != company_id:
            raise ValueError("Grupo ADS nao encontrado")

        clean_sku = payload.product_sku.strip()
        existing = session.execute(
            select(AdsProductGroupItem).where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id == group_id,
                func.trim(AdsProductGroupItem.product_sku) == clean_sku,
            )
        ).scalar_one_or_none()
        if existing:
            raise ValueError("SKU ja vinculado a esse grupo")

        # Permite que um SKU participe de multiplos grupos (ex: grupo permanente + campanha temporaria)

        if payload.is_primary:
            AdsGroupService._clear_primary_flag(session, company_id, group_id)

        item = AdsProductGroupItem(
            company_id=company_id,
            group_id=group_id,
            product_sku=clean_sku,
            allocation_weight=payload.allocation_weight,
            is_primary=payload.is_primary,
        )
        session.add(item)
        session.flush()
        if commit:
            session.commit()
            session.refresh(item)
        return item

    @staticmethod
    def update_group_item(
        session: Session,
        company_id: int,
        item_id: int,
        payload: AdsProductGroupItemUpdate,
        commit: bool = True,
    ) -> AdsProductGroupItem:
        item = session.get(AdsProductGroupItem, item_id)
        if not item or item.company_id != company_id:
            raise ValueError("Item do grupo ADS nao encontrado")

        if payload.allocation_weight is not None:
            item.allocation_weight = payload.allocation_weight
        if payload.is_primary is not None:
            if payload.is_primary:
                AdsGroupService._clear_primary_flag(session, company_id, item.group_id, ignore_item_id=item.id)
            item.is_primary = payload.is_primary
        item.updated_at = utcnow()

        session.add(item)
        session.flush()
        if commit:
            session.commit()
            session.refresh(item)
        return item

    @staticmethod
    def delete_group_item(
        session: Session,
        company_id: int,
        item_id: int,
        commit: bool = True,
    ) -> bool:
        item = session.get(AdsProductGroupItem, item_id)
        if not item or item.company_id != company_id:
            return False
        session.delete(item)
        session.flush()
        if commit:
            session.commit()
        return True

    @staticmethod
    def delete_group(
        session: Session,
        company_id: int,
        group_id: int,
        commit: bool = True,
    ) -> bool:
        group = session.get(AdsProductGroup, group_id)
        if not group or group.company_id != company_id:
            return False

        # 1. Delete group items
        items = session.execute(
            select(AdsProductGroupItem).where(
                AdsProductGroupItem.company_id == company_id,
                AdsProductGroupItem.group_id == group_id
            )
        ).scalars().all()
        for item in items:
            session.delete(item)

        # 2. Delete planning entries (AdsPlan)
        plans = session.execute(
            select(AdsPlan).where(
                AdsPlan.company_id == company_id,
                AdsPlan.ads_group_id == group_id
            )
        ).scalars().all()
        for plan in plans:
            session.delete(plan)

        # 3. Delete daily execution (AdSpend)
        spends = session.execute(
            select(AdSpend).where(
                AdSpend.company_id == company_id,
                AdSpend.ads_group_id == group_id
            )
        ).scalars().all()
        for spend in spends:
            session.delete(spend)

        # 4. Nullify other references
        snapshots = session.execute(
            select(AdsDailySnapshot).where(
                AdsDailySnapshot.company_id == company_id,
                AdsDailySnapshot.ads_group_id == group_id
            )
        ).scalars().all()
        for snapshot in snapshots:
            snapshot.ads_group_id = None
            session.add(snapshot)

        audits = session.execute(
            select(AdsAllocationAudit).where(
                AdsAllocationAudit.company_id == company_id,
                AdsAllocationAudit.ads_group_id == group_id
            )
        ).scalars().all()
        for audit in audits:
            audit.ads_group_id = None
            session.add(audit)

        safeties = session.execute(
            select(AdsSafetyProfile).where(
                AdsSafetyProfile.company_id == company_id,
                AdsSafetyProfile.ads_group_id == group_id
            )
        ).scalars().all()
        for safety in safeties:
            safety.ads_group_id = None
            session.add(safety)

        # 5. Delete the group itself
        session.delete(group)
        session.flush()
        if commit:
            session.commit()
        return True
