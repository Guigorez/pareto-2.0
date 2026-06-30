import sys, os
sys.path.append('.')
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.modules.sales.models import AdsProductGroup, AdsProductGroupItem
from app.modules.inventory.models import ProductProfile

db_path = os.path.join(os.getcwd(), 'pareto.db')
engine = create_engine(f'sqlite:///{db_path}')
Session = sessionmaker(bind=engine)
db = Session()

groups = db.query(AdsProductGroup).filter(AdsProductGroup.shopee_product_id.isnot(None)).all()
print(f'Total groups with Shopee ID: {len(groups)}')
for g in groups:
    items = db.query(AdsProductGroupItem).filter(AdsProductGroupItem.group_id == g.id).all()
    primary = [i for i in items if i.is_primary]
    print(f'Group {g.id} ({g.name}): Shopee ID={g.shopee_product_id}, Items={len(items)}, Primary={len(primary)}')

profiles = db.query(ProductProfile).filter(ProductProfile.shopee_product_id.isnot(None)).all()
print(f'Total profiles with Shopee ID: {len(profiles)}')
for p in profiles:
    print(f'Profile {p.id} ({p.product_sku}): Shopee ID={p.shopee_product_id}')
