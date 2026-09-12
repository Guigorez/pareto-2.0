## 2026-09-11T13:58:00Z

You are Survey Explorer 3 for the Pareto MCP Viability Study.
Your working directory is: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\survey_explorer_3
Your parent orchestrator is at: c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\orchestrator

MANDATORY INPUT: Read the full specification in:
c:\Users\MatheusSampaio\Documents\Pareto 2.0\.agents\ORIGINAL_REQUEST.md

Your Focus Areas:
1. `backend/app/main.py`, `backend/app/core/`, `backend/app/api/`:
   - Inspect FastAPI application setup, router mounting, dependency injection (db session, user auth, security), settings/config, and async lifecycle.
2. Background Processing & Event Architecture:
   - How are asynchronous tasks and events handled? Is there Celery, Redis, ARQ, Temporal, or background workers?
   - How is the Transactional Outbox polled, processed, or dispatched? Check any worker processes or scripts.
3. Existing Spreadsheet / Excel handling:
   - Check libraries in dependencies (`pyproject.toml` or `requirements.txt`): pandas, openpyxl, xlsxwriter, etc. Check how exports/imports are handled.
4. Existing AI/LLM or agent integrations in the repo (if any).
5. Architecture Analysis for MCP:
   - FastMCP in Python mounted within the existing FastAPI app (sharing database sessions, models, and auth) vs a standalone MCP container communicating via internal REST/gRPC.
   - Security and credential isolation (keeping API keys for Mercado Livre/Bling away from LLM context).
   - RBAC / Agent permission matrix: how to authenticate and authorize AI agents vs human users in Pareto.
