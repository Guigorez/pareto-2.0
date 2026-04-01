import json
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from .models import FinancialCategory, FinancialPosting, PostingStatus, PostingType
from .schemas import CategoryCreate, CategoryUpdate, PostingCreate, PostingUpdate


class FinanceService:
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
            
            await session.commit()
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
            data["status"] = PostingStatus.PENDING.value
            data["company_id"] = company_id

            db_posting = FinancialPosting(**data)
            db_posting.attachments = json.dumps(attachments)
            
            session.add(db_posting)
            await session.commit()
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
        limit: int = 50
    ) -> List[FinancialPosting]:
        query = select(FinancialPosting).where(
            FinancialPosting.company_id == company_id
        ).order_by(desc(FinancialPosting.due_date))
        
        if status:
            query = query.where(FinancialPosting.status == status)
        if type:
            query = query.where(FinancialPosting.type == type)
        if start_date:
            query = query.where(FinancialPosting.due_date >= start_date)
        if end_date:
            query = query.where(FinancialPosting.due_date <= end_date)
            
        result = await session.execute(query.offset(offset).limit(limit))
        postings = list(result.scalars().all())

        # T2: Dynamic overdue check
        today = date.today()
        changed = False
        for p in postings:
            if p.status == PostingStatus.PENDING and p.due_date < today:
                p.status = PostingStatus.OVERDUE
                p.updated_at = datetime.utcnow()
                session.add(p)
                changed = True
        
        if changed:
            await session.commit()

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
            
        db_posting.updated_at = datetime.utcnow()
        session.add(db_posting)
        await session.commit()
        await session.refresh(db_posting)
        return db_posting


    @staticmethod
    async def delete_posting(session: AsyncSession, db_posting: FinancialPosting):
        await session.delete(db_posting)
        await session.commit()

    @staticmethod
    async def list_by_recurrence(session: AsyncSession, recurrence_id: str, company_id: int) -> List[FinancialPosting]:
        query = select(FinancialPosting).where(
            FinancialPosting.recurrence_id == recurrence_id,
            FinancialPosting.company_id == company_id
        ).order_by(FinancialPosting.due_date)
        result = await session.execute(query)
        return list(result.scalars().all())

class CategoryService:
    @staticmethod
    async def create_category(session: AsyncSession, category_in: CategoryCreate, company_id: int) -> FinancialCategory:
        db_category = FinancialCategory(**category_in.model_dump(), company_id=company_id)
        session.add(db_category)
        await session.commit()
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
        
        db_category.updated_at = datetime.utcnow()
        session.add(db_category)
        await session.commit()
        await session.refresh(db_category)
        return db_category

    @staticmethod
    async def delete_category(session: AsyncSession, db_category: FinancialCategory):
        await session.delete(db_category)
        await session.commit()


