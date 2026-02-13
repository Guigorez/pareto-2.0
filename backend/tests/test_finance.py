import unittest
from datetime import date
from sqlmodel import Session, SQLModel, create_engine
from sqlmodel.pool import StaticPool
from app.modules.finance.models import FinancialPosting, PostingStatus, PostingType
from app.modules.finance.schemas import PostingCreate, PostingUpdate, RecurrenceCreate
from app.modules.finance.services import FinanceService

class TestFinanceService(unittest.TestCase):
    def setUp(self):
        self.engine = create_engine(
            "sqlite://", 
            connect_args={"check_same_thread": False}, 
            poolclass=StaticPool
        )
        SQLModel.metadata.create_all(self.engine)
        self.session = Session(self.engine)

    def tearDown(self):
        self.session.close()

    def test_create_posting(self):
        posting_in = PostingCreate(
            title="Test Invoice", 
            category="Fixed Cost", 
            due_date=date(2026, 11, 10), 
            amount=1200.0, 
            beneficiary="Acme",
            type=PostingType.PAYABLE
        )
        posting = FinanceService.create_posting(self.session, posting_in)
        
        self.assertIsNotNone(posting.id)
        self.assertEqual(posting.title, "Test Invoice")
        self.assertEqual(posting.status, PostingStatus.PENDING)
        self.assertEqual(posting.attachments, "[]")

    def test_create_recurrence(self):
        posting_in = PostingCreate(
            title="Monthly Service", 
            category="Subscription", 
            due_date=date(2026, 1, 10), 
            amount=500.0, 
            beneficiary="SaaS",
            type=PostingType.PAYABLE,
            recurrence=RecurrenceCreate(count=3, period="monthly")
        )
        
        # Should return the first posting
        first_posting = FinanceService.create_posting(self.session, posting_in)
        
        self.assertIsNotNone(first_posting.recurrence_id)
        self.assertEqual(first_posting.title, "Monthly Service (1/3)")
        
        # Verify all 3 postings created
        postings = FinanceService.list_postings(self.session)
        self.assertEqual(len(postings), 3)
        
        # Sort by title to check order (or date)
        # P3 (Mar 10), P2 (Feb 10), P1 (Jan 10) because list sorts by due_date desc
        self.assertEqual(postings[0].title, "Monthly Service (3/3)")
        self.assertEqual(str(postings[0].due_date), "2026-03-10")
        
        self.assertEqual(postings[1].title, "Monthly Service (2/3)")
        self.assertEqual(str(postings[1].due_date), "2026-02-10")
        
        self.assertEqual(postings[2].title, "Monthly Service (1/3)")
        self.assertEqual(str(postings[2].due_date), "2026-01-10")
        
        # Verify recurrence linking
        recurrence_ids = {p.recurrence_id for p in postings}
        self.assertEqual(len(recurrence_ids), 1)
        self.assertIsNotNone(list(recurrence_ids)[0])

    def test_list_postings(self):
        create_posting_1 = PostingCreate(
            title="P1", category="C", due_date=date(2026, 11, 10), 
            amount=100, beneficiary="B", type=PostingType.PAYABLE
        )
        create_posting_2 = PostingCreate(
            title="P2", category="C", due_date=date(2026, 11, 12), 
            amount=200, beneficiary="B", type=PostingType.PAYABLE
        )
        
        FinanceService.create_posting(self.session, create_posting_1)
        FinanceService.create_posting(self.session, create_posting_2)
        
        postings = FinanceService.list_postings(self.session)
        self.assertEqual(len(postings), 2)
        
        # Service: query = select(FinancialPosting).order_by(desc(FinancialPosting.due_date))
        # So P2 (Nov 12) comes before P1 (Nov 10)
        self.assertEqual(postings[0].title, "P2")
        self.assertEqual(postings[1].title, "P1")

    def test_update_posting_status(self):
        posting_in = PostingCreate(
            title="To Pay", category="C", due_date=date(2026, 11, 10), 
            amount=100, beneficiary="B", type=PostingType.PAYABLE
        )
        posting = FinanceService.create_posting(self.session, posting_in)
        
        update_data = PostingUpdate(status=PostingStatus.PAID)
        
        updated = FinanceService.update_posting(self.session, posting, update_data)
        self.assertEqual(updated.status, PostingStatus.PAID)

if __name__ == '__main__':
    unittest.main()
