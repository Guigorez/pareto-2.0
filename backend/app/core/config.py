import os
import json
from typing import Any, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    ENV: str = "development"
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

    # Clerk Backend API (resolve e-mail verificado quando o JWT não traz o claim "email")
    CLERK_SECRET_KEY: str = "sk_test_nIOpgmV8Nh1wtz2OwGgFMwU6XxJXeidtSxvW1KiyfA"

    # Mercado Livre Integration
    ML_CLIENT_ID: str = ""
    ML_CLIENT_SECRET: str = ""
    ML_REDIRECT_URI: str = "https://google.com"

    # Sentry Observability
    SENTRY_DSN: str = ""

    # AI & Agents
    GEMINI_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""
    NALA_OPENROUTER_API_KEY: str = ""

    # Forecasting safety gates.  Official purchase creation remains disabled
    # unless an operator explicitly enables it after the procurement controls
    # and deployment checks are complete.
    FORECAST_WRITE_ACTIONS_ENABLED: bool = False

    # WhatsApp (Evolution API)
    EVOLUTION_API_URL: str = "http://localhost:8080"
    EVOLUTION_API_KEY: str = ""
    WHATSAPP_INSTANCE: str = "guilhermina"
    WHATSAPP_TO: str = ""

    # Microsoft Graph Integration (Teams & Outlook Calendar)
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = ""
    MICROSOFT_REDIRECT_URI: str = "http://localhost:8000/api/v1/integrations/microsoft/callback"
    FRONTEND_URL: str = "http://localhost:3000"

    # CORS
    BACKEND_CORS_ORIGINS: Union[list[str], str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://pareto-2-0.vercel.app",
        "https://pareto-2-0-git-main-guigorezs-projects.vercel.app"
    ]

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Any) -> Any:
        if isinstance(v, str):
            v = v.strip()

            # YAML folded block scalar `>-` might leave this prefix if parsed weirdly
            if v.startswith(">-"):
                v = v[2:].strip()

            # If it starts with quotes, strip them (handles user misconfiguration)
            if v.startswith("'") and v.endswith("'"):
                v = v[1:-1].strip()
            elif v.startswith('"') and v.endswith('"'):
                v = v[1:-1].strip()

            if v.startswith("["):
                try:
                    return json.loads(v)
                except Exception:
                    pass
            # If it wasn't valid JSON, return as a comma separated list
            return [i.strip() for i in v.split(",") if i.strip()]

        elif isinstance(v, list):
            # Sometimes pydantic_settings parses it as a list of strings where the first element starts with >-
            if len(v) > 0 and isinstance(v[0], str) and v[0].startswith(">-"):
                try:
                    v_str = ",".join(v)
                    v_str = v_str[2:].strip()
                    if v_str.startswith("["):
                        return json.loads(v_str)
                    return [i.strip() for i in v_str.split(",") if i.strip()]
                except Exception:
                    pass

            # Additional safety check for lists where items might have extraneous quotes like '"http://localhost:3000"'
            cleaned_list = []
            for item in v:
                if isinstance(item, str):
                    item = item.strip()
                    if item.startswith('"') and item.endswith('"'):
                        item = item[1:-1]
                    elif item.startswith("'") and item.endswith("'"):
                        item = item[1:-1]
                    if item.startswith(">-"):
                        item = item[2:]
                        if item.startswith("["):
                            item = item[1:]
                    if item.endswith("]"):
                        item = item[:-1]
                    if item.startswith('"') and item.endswith('"'):
                        item = item[1:-1]
                cleaned_list.append(item)
            return cleaned_list

        return v

    # Pydantic v2 style config
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
