# Pareto

Monorepo: `frontend/` (Next.js + TypeScript + Vitest), `backend/` (FastAPI + pytest + ruff), `backend-rust/` (Cargo).

## Verificação
- `frontend/`: `npm run test`, `npm run typecheck`, `npm run lint`
- `backend/`: `uv run pytest`, `uv run ruff check app scripts tests`
- Raiz: `python scripts/project.py hygiene`

## Regras não-mecânicas
- Preserve alterações alheias no checkout e mantenha o diff restrito ao escopo solicitado.
- Não invente políticas de negócio ou dados ausentes; reporte bloqueios diretamente.
- Relate apenas verificações efetivamente executadas; teste local não valida produção.
