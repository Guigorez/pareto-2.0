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

    # ERP Connections are now managed per-tenant in the companies table.
    

    SECRET_KEY: str # Em produção, DEVE ser definida via .env
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Gemini AI
    GEMINI_API_KEY: str = ""

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"


settings = Settings()
