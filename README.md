# Pareto 2.0

Monorepo poliglota do Pareto, com frontend Next.js/TypeScript, API FastAPI,
API Rust (`backend-rust/`) e extratores nativos em Rust.

Antes de iniciar trabalho, leia as [instruções para agentes](AGENTS.md) e os
limites descritos em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Estrutura

- `frontend/`: aplicação web Next.js, React e TypeScript (testes com Vitest).
- `backend/`: API FastAPI, integrações, migrações Alembic e persistência.
- `backend-rust/`: API Rust para o corte gradual do backend.
- `extratores_boleto/rust_extractor/`: extratores nativos em Rust usados pelo backend Python.
- `desktop-tauri/`: aplicação desktop Tauri.
- `technical_monitor/`: monitor técnico local, somente leitura.
- `scripts/`: comandos compartilhados de desenvolvimento e validação.
- `forecast-lab/`: laboratório de previsão; artefatos locais não são versionados.
- `docker-compose.yml`: PostgreSQL para desenvolvimento local, exposto apenas em `127.0.0.1:5432`.

Dados locais, bancos, uploads, credenciais e estados de containers não fazem parte do código-fonte.

## Primeiro uso

1. Copie `.env.example` para `.env` e preencha os valores locais do Docker.
2. Copie `backend/.env.example` para `backend/.env`.
3. Copie `frontend/.env.example` para `frontend/.env.local`.
4. Execute `python scripts/project.py setup`.

## Comandos

- `dev.ps1 --full`: inicia frontend, backend e infraestrutura necessária.
- `python scripts/project.py lint`: valida Python e TypeScript/React.
- `python scripts/project.py lint-full`: exibe também o débito histórico de estilo.
- `python scripts/project.py test`: executa testes ou o smoke test da API.
- `python scripts/project.py migrate`: aplica as migrações Alembic pendentes.
- `python scripts/project.py openapi`: atualiza `openapi.json` e os tipos TypeScript.
- `python scripts/project.py typecheck`: valida os tipos do frontend.
- `python scripts/project.py build`: gera o build do frontend.
- `python scripts/project.py hygiene`: impede que dados locais voltem ao Git.
- `python scripts/project.py check`: executa todas as verificações acima.

O CI também bloqueia vulnerabilidades npm de severidade crítica. Alertas moderados
ou altos permanecem visíveis para correção controlada, sem atualizações forçadas.

As dependências Python são declaradas em `backend/pyproject.toml` e travadas em
`backend/uv.lock`. Use UV para instalar ou atualizar o ambiente. O backend Rust
usa Cargo (`backend-rust/Cargo.toml`) e o extrator nativo fica em
`extratores_boleto/rust_extractor/Cargo.toml`.

## CodeGraph

O arquivo `codegraph.json` exclui dados locais e artefatos. Para criar o índice
local de análise do código:

```powershell
npx -y @colbymchenry/codegraph init .
```

O índice fica em `.codegraph/` e não é versionado.
