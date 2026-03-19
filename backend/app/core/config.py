import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator
from typing import Union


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

    # Sentry Observability
    SENTRY_DSN: str = ""

    # CORS
    BACKEND_CORS_ORIGINS: Union[str, list[str]] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://pareto-2-0.vercel.app",
        "https://pareto-2-0-git-main-guigorezs-projects.vercel.app"
    ]

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, list[str]]) -> list[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        return v

    # Pydantic v2 style config
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
