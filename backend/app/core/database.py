from sqlmodel import Session, create_engine, SQLModel
from sqlalchemy.orm import DeclarativeBase
from app.core.config import settings
from urllib.parse import quote_plus

class Base(DeclarativeBase):
    pass

# --- 1. APP DATABASE (Hybrid: SQLite or Postgres) ---
# Used for User, Sale, Goal, etc.

if settings.DATABASE_URL.startswith("sqlite"):
    # Local Development
    engine = create_engine(
        settings.DATABASE_URL, 
        echo=False,
        connect_args={"check_same_thread": False}
    )
else:
    # Production (Render/Postgres)
    engine = create_engine(
        settings.DATABASE_URL,
        echo=False,
        pool_pre_ping=True
    )

def get_session():
    """Yields session for App DB"""
    with Session(engine) as session:
        yield session

get_db = get_session


# --- 2. ERP DATABASE (SQL Server - Read Only) ---
# Used for reading legacy data
connection_string = (
    f"DRIVER={{{settings.DB_DRIVER}}};"
    f"SERVER={settings.DB_SERVER};"
    f"DATABASE={settings.DB_NAME};"
    f"UID={settings.DB_USER};"
    f"PWD={settings.DB_PASSWORD};"
    "TrustServerCertificate=yes;"
)
mssql_url = f"mssql+pyodbc:///?odbc_connect={quote_plus(connection_string)}"

erp_engine = create_engine(
    mssql_url,
    echo=False,
    pool_pre_ping=True
)

def get_erp_session():
    """Yields session for Legacy ERP DB"""
    with Session(erp_engine) as session:
        yield session

def init_db():
    """Creates tables ONLY in Local App DB"""
    SQLModel.metadata.create_all(engine)
