from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    API_V1_STR: str = "/api/v1"
    DATABASE_URL: str = (
        "postgresql+asyncpg://postgres:postgres@localhost:5432/pareto_db"
    )

    # Cargos (papeis) padrao do sistema
    ROLE_OPTIONS: list[str] = [
        "Financeiro",
        "Vendas",
        "Marketing",
        "Importacao",
    ]

    # SQL Server (AtonERP)
    DB_SERVER: str = "localhost"
    DB_NAME: str = "AmbarAnimoShop"
    DB_USER: str = "sa"
    DB_PASSWORD: str = ""
    DB_DRIVER: str = "ODBC Driver 17 for SQL Server"

    SECRET_KEY: str = "supersecretkeyneedschange"  # Em produção, usar .env
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Gemini AI
    GEMINI_API_KEY: str = ""

    CORS_ORIGINS: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()
