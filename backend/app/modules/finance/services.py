import json
from datetime import date
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import desc, select

from .models import FinancialCategory, FinancialPosting, PostingStatus, PostingType
from .schemas import CategoryCreate, CategoryUpdate, PostingCreate, PostingUpdate


class FinanceService:
    @staticmethod
    async def create_posting(session: AsyncSession, posting_in: PostingCreate) -> FinancialPosting:
        import uuid

        from dateutil.relativedelta import relativedelta
        
        # Check for recurrence
        if posting_in.recurrence and posting_in.recurrence.count > 1:
            recurrence_id = str(uuid.uuid4())
            main_posting = None
            
            for i in range(posting_in.recurrence.count):
                data = posting_in.model_dump(exclude={"recurrence"})
                attachments = data.pop("attachments", [])
                
                # Adjust fields for recurrence
                # 1st posting keeps original date, subsequent ones add months
                original_due = data["due_date"]
                new_due = original_due + relativedelta(months=i)
                data["due_date"] = new_due
                
                # Update title to indicate installment (e.g., "Invoice (1/3)")
                data["title"] = f"{data['title']} ({i+1}/{posting_in.recurrence.count})"
                
                data["recurrence_id"] = recurrence_id
                data["recurrence_period"] = posting_in.recurrence.period
                
                data["type"] = posting_in.type.value
                data["status"] = PostingStatus.PENDING.value
                
                db_posting = FinancialPosting(**data)
                db_posting.attachments = json.dumps([a.model_dump() for a in attachments])
                
                session.add(db_posting)
                if i == 0:
                    main_posting = db_posting
            
            await session.commit()
            if main_posting:
                await session.refresh(main_posting)
            return main_posting or FinancialPosting() # Should return the first one
            
        else:
            # Single posting (existing logic)
            data = posting_in.model_dump(exclude={"recurrence"})
            attachments = data.pop("attachments", [])
            
            data["type"] = posting_in.type.value
            data["status"] = PostingStatus.PENDING.value

            db_posting = FinancialPosting(**data)
            db_posting.attachments = json.dumps([a.model_dump() for a in attachments])
            
            session.add(db_posting)
            await session.commit()
            await session.refresh(db_posting)
            return db_posting

    @staticmethod
    async def get_posting(session: AsyncSession, posting_id: int) -> Optional[FinancialPosting]:
        return await session.get(FinancialPosting, posting_id)

    @staticmethod
    async def list_postings(
        session: AsyncSession,
        status: Optional[PostingStatus] = None,
        type: Optional[PostingType] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        offset: int = 0,
        limit: int = 50
    ) -> List[FinancialPosting]:
        query = select(FinancialPosting).order_by(desc(FinancialPosting.due_date))
        
        if status:
            query = query.where(FinancialPosting.status == status)
        if type:
            query = query.where(FinancialPosting.type == type)
        if start_date:
            query = query.where(FinancialPosting.due_date >= start_date)
        if end_date:
            query = query.where(FinancialPosting.due_date <= end_date)
            
        result = await session.execute(query.offset(offset).limit(limit))
        return result.scalars().all()

    @staticmethod
    async def update_posting(
        session: AsyncSession, db_posting: FinancialPosting, posting_in: PostingUpdate
    ) -> FinancialPosting:
        data = posting_in.model_dump(exclude_unset=True)
        
        if "attachments" in data:
            attachments = data.pop("attachments")
            # Serialize list of Attachment models to JSON string
            db_posting.attachments = json.dumps([a for a in attachments])
            
        for key, value in data.items():
            setattr(db_posting, key, value)
            
        session.add(db_posting)
        await session.commit()
        await session.refresh(db_posting)
        return db_posting

    @staticmethod
    async def delete_posting(session: AsyncSession, db_posting: FinancialPosting):
        await session.delete(db_posting)
        await session.commit()

class CategoryService:
    @staticmethod
    async def create_category(session: AsyncSession, category_in: CategoryCreate) -> FinancialCategory:
        db_category = FinancialCategory(**category_in.model_dump())
        session.add(db_category)
        await session.commit()
        await session.refresh(db_category)
        return db_category

    @staticmethod
    async def get_category(session: AsyncSession, category_id: int) -> Optional[FinancialCategory]:
        return await session.get(FinancialCategory, category_id)

    @staticmethod
    async def list_categories(session: AsyncSession) -> List[FinancialCategory]:
        query = select(FinancialCategory).order_by(FinancialCategory.name)
        result = await session.execute(query)
        return result.scalars().all()

    @staticmethod
    async def update_category(
        session: AsyncSession, db_category: FinancialCategory, category_in: CategoryUpdate
    ) -> FinancialCategory:
        data = category_in.model_dump(exclude_unset=True)
        for key, value in data.items():
            setattr(db_category, key, value)
        session.add(db_category)
        await session.commit()
        await session.refresh(db_category)
        return db_category

    @staticmethod
    async def delete_category(session: AsyncSession, db_category: FinancialCategory):
        await session.delete(db_category)
        await session.commit()
