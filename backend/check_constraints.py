from app.core.database import _sync_engine
from sqlmodel import Session, text

with Session(_sync_engine) as session:
    res = session.execute(text("SELECT conname, pg_get_constraintdef(c.oid) FROM pg_constraint c JOIN pg_class t ON c.conrelid = t.oid WHERE t.relname = 'ads_product_group_items'")).fetchall()
    for r in res:
        print(f'{r[0]}: {r[1]}')
