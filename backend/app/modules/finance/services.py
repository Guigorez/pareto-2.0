import json
from datetime import date
from typing import Dict, List, Optional

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import set_committed_value
from sqlmodel import desc, select

from app.core.time import utcnow
from .models import (
    DRESubcategoryDefinition,
    FinancialCategory,
    FinancialPosting,
    FinancialPostingComment,
    PostingStatus,
    PostingType,
)
from .schemas import (
    SYSTEM_DRE_SUBCATEGORIES,
    CategoryCreate,
    CategoryUpdate,
    DRESubcategoryCreate,
    DRESubcategoryUpdate,
    PostingAuditItem,
    PostingCreate,
    PostingUpdate,
)


DEFAULT_DRE_SUBCATEGORIES = [
    {"code": "lisa_variavel", "label": "Lisa Variavel", "block": "cogs", "sort_order": 10},
    {"code": "ads", "label": "ADS (Publicidade)", "block": "variable", "sort_order": 10},
    {"code": "lisa_fixo", "label": "Logistica: Lisa Fixo", "block": "fixed", "sort_order": 10},
    {"code": "salarios", "label": "Pessoal: Salarios Animoshop", "block": "fixed", "sort_order": 20},
    {"code": "pagamento_terceiros", "label": "Pagamento de Terceiros", "block": "fixed", "sort_order": 30},
    {"code": "tecnologia_sistemas", "label": "Tecnologia e Sistemas", "block": "fixed", "sort_order": 40},
    {"code": "outras_despesas_admin", "label": "Outras Despesas Admin", "block": "fixed", "sort_order": 50},
    {"code": "juros", "label": "Juros", "block": "financial", "sort_order": 10},
    {"code": "outras_despesas_financeiras", "label": "Outros custos financeiros", "block": "financial", "sort_order": 20},
]


class FinanceService:
    @staticmethod
    async def ensure_dre_subcategories(session: AsyncSession, company_id: int) -> List[DRESubcategoryDefinition]:
        existing = (
            await session.execute(
                select(DRESubcategoryDefinition).where(
                    DRESubcategoryDefinition.company_id == company_id
                )
            )
        ).scalars().all()

        existing_codes = {item.code for item in existing}
        created = False
        for item in DEFAULT_DRE_SUBCATEGORIES:
            if item["code"] in existing_codes:
                continue
            session.add(DRESubcategoryDefinition(company_id=company_id, **item))
            created = True

        if created:
            await session.flush()
            existing = (
                await session.execute(
                    select(DRESubcategoryDefinition).where(
                        DRESubcategoryDefinition.company_id == company_id
                    )
                )
            ).scalars().all()

        return sorted(existing, key=lambda row: (row.block, row.sort_order, row.label))

    @staticmethod
    async def list_dre_subcategories(session: AsyncSession, company_id: int) -> List[DRESubcategoryDefinition]:
        definitions = await FinanceService.ensure_dre_subcategories(session, company_id)
        return [item for item in definitions if item.is_active]

    @staticmethod
    async def get_dre_subcategory(
        session: AsyncSession, company_id: int, subcategory_id: int
    ) -> Optional[DRESubcategoryDefinition]:
        result = await session.execute(
            select(DRESubcategoryDefinition).where(
                DRESubcategoryDefinition.company_id == company_id,
                DRESubcategoryDefinition.id == subcategory_id,
            )
        )
        return result.scalars().first()

    @staticmethod
    async def create_dre_subcategory(
        session: AsyncSession, company_id: int, data: DRESubcategoryCreate
    ) -> DRESubcategoryDefinition:
        db_item = DRESubcategoryDefinition(company_id=company_id, **data.model_dump())
        session.add(db_item)
        await session.flush()
        await session.refresh(db_item)
        return db_item

    @staticmethod
    async def update_dre_subcategory(
        session: AsyncSession,
        db_item: DRESubcategoryDefinition,
        data: DRESubcategoryUpdate,
    ) -> DRESubcategoryDefinition:
        for key, value in data.model_dump(exclude_unset=True).items():
            setattr(db_item, key, value)
        db_item.updated_at = utcnow()
        session.add(db_item)
        await session.flush()
        await session.refresh(db_item)
        return db_item

    @staticmethod
    async def delete_dre_subcategory(
        session: AsyncSession,
        db_item: DRESubcategoryDefinition,
    ) -> None:
        await session.delete(db_item)
        await session.flush()

    @staticmethod
    async def validate_dre_subcategory(
        session: AsyncSession, company_id: int, dre_subcategory: Optional[str]
    ) -> None:
        if not dre_subcategory:
            return
        if dre_subcategory in SYSTEM_DRE_SUBCATEGORIES:
            return

        definitions = await FinanceService.list_dre_subcategories(session, company_id)
        allowed_codes = {item.code for item in definitions}
        if dre_subcategory not in allowed_codes:
            raise ValueError(f"dre_subcategory '{dre_subcategory}' is not configured for this company")

    @staticmethod
    def _default_competence(due_date: date) -> date:
        # Regra operacional padrao: competencia no mes anterior ao vencimento.
        year = due_date.year
        month = due_date.month - 1
        if month == 0:
            month = 12
            year -= 1
        return date(year, month, 1)

    @staticmethod
    async def create_posting(session: AsyncSession, posting_in: PostingCreate, company_id: int) -> FinancialPosting:
        import uuid

        from dateutil.relativedelta import relativedelta

        await FinanceService.validate_dre_subcategory(session, company_id, posting_in.dre_subcategory)
        
        # Check for recurrence
        if posting_in.recurrence and posting_in.recurrence.count > 1:
            recurrence_id = str(uuid.uuid4())
            main_posting = None
            
            for i in range(posting_in.recurrence.count):
                data = posting_in.model_dump(exclude={"recurrence"})
                attachments = data.pop("attachments", [])
                
                original_due = data["due_date"]
                new_due = original_due + relativedelta(months=i)
                data["due_date"] = new_due
                base_comp = data.get("competence_date") or FinanceService._default_competence(original_due)
                data["competence_date"] = base_comp + relativedelta(months=i)
                data["title"] = f"{data['title']} ({i+1}/{posting_in.recurrence.count})"
                
                data["recurrence_id"] = recurrence_id
                data["recurrence_period"] = posting_in.recurrence.period
                
                data["type"] = posting_in.type.value
                data["status"] = PostingStatus.PENDING.value
                data["company_id"] = company_id
                
                db_posting = FinancialPosting(**data)
                db_posting.attachments = json.dumps(attachments)
                
                session.add(db_posting)
                if i == 0:
                    main_posting = db_posting
            
            await session.flush()
            if main_posting:
                await session.refresh(main_posting)
            return main_posting or FinancialPosting(
                company_id=company_id,
                type=posting_in.type.value,
                title=posting_in.title,
                due_date=posting_in.due_date,
                beneficiary=posting_in.beneficiary,
            )
            
        else:
            data = posting_in.model_dump(exclude={"recurrence"})
            attachments = data.pop("attachments", [])
            if not data.get("competence_date"):
                data["competence_date"] = FinanceService._default_competence(data["due_date"])
            
            data["type"] = posting_in.type.value
            data["status"] = (
                posting_in.status.value
                if getattr(posting_in, "status", None)
                else PostingStatus.PENDING.value
            )
            if data["status"] == PostingStatus.PAID.value and not data.get("payment_date"):
                data["payment_date"] = data.get("due_date")
            data["company_id"] = company_id

            db_posting = FinancialPosting(**data)
            db_posting.attachments = json.dumps(attachments)
            
            session.add(db_posting)
            await session.flush()
            await session.refresh(db_posting)
            return db_posting

    @staticmethod
    async def get_posting(session: AsyncSession, posting_id: int, company_id: int) -> Optional[FinancialPosting]:
        result = await session.execute(
            select(FinancialPosting).where(
                FinancialPosting.id == posting_id,
                FinancialPosting.company_id == company_id
            )
        )
        return result.scalars().first()

    @staticmethod
    async def list_postings(
        session: AsyncSession,
        company_id: int,
        status: Optional[PostingStatus] = None,
        type: Optional[PostingType] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        offset: int = 0,
        limit: int = 50,
        date_basis: Optional[str] = "due_date"
    ) -> List[FinancialPosting]:
        date_col = FinancialPosting.due_date
        if date_basis == "competence_date":
            date_col = FinancialPosting.competence_date
        elif date_basis == "payment_date":
            date_col = FinancialPosting.payment_date

        query = select(FinancialPosting).where(
            FinancialPosting.company_id == company_id
        ).order_by(desc(date_col))
        
        if status:
            query = query.where(FinancialPosting.status == status)
        if type:
            query = query.where(FinancialPosting.type == type)
        if start_date:
            query = query.where(date_col >= start_date)
        if end_date:
            query = query.where(date_col <= end_date)
            
        result = await session.execute(query.offset(offset).limit(limit))
        postings = list(result.scalars().all())

        # T2: Dynamic overdue check (single bulk update)
        today = date.today()
        overdue_ids = [
            p.id
            for p in postings
            if p.id is not None
            and p.status == PostingStatus.PENDING
            and p.due_date < today
        ]
        if overdue_ids:
            now = utcnow()
            overdue_id_set = set(overdue_ids)
            await session.execute(
                update(FinancialPosting)
                .where(
                    FinancialPosting.id.in_(overdue_ids),
                    FinancialPosting.company_id == company_id,
                    FinancialPosting.status == PostingStatus.PENDING.value,
                )
                .values(status=PostingStatus.OVERDUE.value, updated_at=now)
                .execution_options(synchronize_session=False)
            )
            for p in postings:
                if p.id in overdue_id_set:
                    set_committed_value(p, "status", PostingStatus.OVERDUE.value)
                    set_committed_value(p, "updated_at", now)

        return postings

    @staticmethod
    async def get_category_map(session: AsyncSession, company_id: int) -> Dict[int, str]:
        """Return {category_id: category_name} for a company."""
        result = await session.execute(
            select(FinancialCategory.id, FinancialCategory.name).where(
                FinancialCategory.company_id == company_id
            )
        )
        return {row[0]: row[1] for row in result.all()}

    @staticmethod
    async def update_posting(
        session: AsyncSession, db_posting: FinancialPosting, posting_in: PostingUpdate
    ) -> FinancialPosting:
        data = posting_in.model_dump(exclude_unset=True)
        await FinanceService.validate_dre_subcategory(
            session,
            db_posting.company_id,
            data.get("dre_subcategory", db_posting.dre_subcategory),
        )
        if "due_date" in data and "competence_date" not in data:
            data["competence_date"] = FinanceService._default_competence(data["due_date"])
        
        if "attachments" in data:
            attachments = data.pop("attachments")
            db_posting.attachments = json.dumps([a for a in attachments])
            
        # T3: Auto-pay logic
        if "payment_date" in data and data["payment_date"] is not None:
            data["status"] = PostingStatus.PAID.value

        for key, value in data.items():
            setattr(db_posting, key, value)
            
        db_posting.updated_at = utcnow()
        session.add(db_posting)
        await session.flush()
        await session.refresh(db_posting)
        return db_posting


    @staticmethod
    async def delete_posting(session: AsyncSession, db_posting: FinancialPosting):
        await session.delete(db_posting)
        await session.flush()

    @staticmethod
    async def list_by_recurrence(session: AsyncSession, recurrence_id: str, company_id: int) -> List[FinancialPosting]:
        query = select(FinancialPosting).where(
            FinancialPosting.recurrence_id == recurrence_id,
            FinancialPosting.company_id == company_id
        ).order_by(FinancialPosting.due_date)
        result = await session.execute(query)
        return list(result.scalars().all())

    @staticmethod
    async def list_comments(
        session: AsyncSession, company_id: int, posting_id: int
    ) -> List[FinancialPostingComment]:
        query = (
            select(FinancialPostingComment)
            .where(
                FinancialPostingComment.company_id == company_id,
                FinancialPostingComment.posting_id == posting_id,
            )
            .order_by(FinancialPostingComment.created_at.asc())
        )
        result = await session.execute(query)
        return list(result.scalars().all())

    @staticmethod
    async def create_comment(
        session: AsyncSession,
        company_id: int,
        posting_id: int,
        user_id: str,
        user_name: str,
        user_avatar: Optional[str],
        content: str,
    ) -> FinancialPostingComment:
        comment = FinancialPostingComment(
            company_id=company_id,
            posting_id=posting_id,
            user_id=user_id,
            user_name=user_name,
            user_avatar=user_avatar,
            content=content,
        )
        session.add(comment)
        await session.flush()
        await session.refresh(comment)
        return comment

    @staticmethod
    async def delete_comment(
        session: AsyncSession,
        company_id: int,
        posting_id: int,
        comment_id: int,
        user_id: str,
        is_admin: bool = False,
    ) -> bool:
        query = select(FinancialPostingComment).where(
            FinancialPostingComment.id == comment_id,
            FinancialPostingComment.company_id == company_id,
            FinancialPostingComment.posting_id == posting_id,
        )
        result = await session.execute(query)
        comment = result.scalars().first()
        if not comment:
            return False
        if not is_admin and comment.user_id != user_id:
            raise PermissionError("Não autorizado a excluir comentário de outro usuário")
        await session.delete(comment)
        await session.flush()
        return True

    @staticmethod
    async def get_posting_audit_trail(
        session: AsyncSession, company_id: int, posting_id: int
    ) -> List[PostingAuditItem]:
        from app.modules.audit.models import AuditEvent

        query = (
            select(AuditEvent)
            .where(
                AuditEvent.company_id == company_id,
                AuditEvent.entity_type == "financial_posting",
                AuditEvent.entity_id == str(posting_id),
            )
            .order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc())
            .limit(50)
        )
        result = await session.execute(query)
        events = list(result.scalars().all())

        items = []
        for ev in events:
            changes = None
            if ev.changes_json:
                try:
                    changes = json.loads(ev.changes_json)
                except Exception:
                    changes = None

            items.append(
                PostingAuditItem(
                    id=ev.id,
                    occurred_at=ev.occurred_at,
                    action=ev.action,
                    actor_id=ev.actor_id,
                    actor_name=ev.actor_name_snapshot,
                    changes=changes,
                    outcome=ev.outcome,
                    reason=ev.reason,
                )
            )
        return items

class CategoryService:
    @staticmethod
    async def create_category(session: AsyncSession, category_in: CategoryCreate, company_id: int) -> FinancialCategory:
        db_category = FinancialCategory(**category_in.model_dump(), company_id=company_id)
        session.add(db_category)
        await session.flush()
        await session.refresh(db_category)
        return db_category


    @staticmethod
    async def get_category(session: AsyncSession, category_id: int, company_id: int) -> Optional[FinancialCategory]:
        result = await session.execute(
            select(FinancialCategory).where(
                FinancialCategory.id == category_id,
                FinancialCategory.company_id == company_id
            )
        )
        return result.scalars().first()


    @staticmethod
    async def list_categories(session: AsyncSession, company_id: int) -> List[FinancialCategory]:
        # Return alphabetically
        query = select(FinancialCategory).where(
            FinancialCategory.company_id == company_id
        ).order_by(FinancialCategory.name)
        result = await session.execute(query)
        return list(result.scalars().all())


    @staticmethod
    async def update_category(
        session: AsyncSession, db_category: FinancialCategory, category_in: CategoryUpdate
    ) -> FinancialCategory:
        data = category_in.model_dump(exclude_unset=True)
        for key, value in data.items():
            setattr(db_category, key, value)
        
        db_category.updated_at = utcnow()
        session.add(db_category)
        await session.flush()
        await session.refresh(db_category)
        return db_category

    @staticmethod
    async def delete_category(session: AsyncSession, db_category: FinancialCategory):
        await session.delete(db_category)
        await session.flush()


