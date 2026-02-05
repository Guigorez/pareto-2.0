from sqlmodel import SQLModel

from app.core.database import engine

# Import other models if needed to ensure metadata is complete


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
