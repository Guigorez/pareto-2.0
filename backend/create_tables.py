from sqlmodel import SQLModel
from app.core.database import engine
from app.modules.sales.models import Sale
# Import other models if needed to ensure metadata is complete
from app.modules.finance import models as finance_models
from app.modules.auth import models as auth_models

def create_tables():
    print("Creating tables using SQLModel metadata...")
    try:
        SQLModel.metadata.create_all(engine)
        print("Tables created successfully!")
    except Exception as e:
        print(f"Error creating tables: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    create_tables()
