# Pareto 2.0

Monorepo do Pareto, com frontend Next.js/TypeScript, API Rust
(`backend-rust/`) e extratores nativos em Rust.

Antes de iniciar trabalho, leia as [instruções para agentes](AGENTS.md) e os
limites descritos em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Estrutura

- `frontend/`: aplicação web Next.js, React e TypeScript (testes com Vitest).
- `backend-rust/`: API Rust e persistência.
- `extratores_boleto/rust_extractor/`: biblioteca Rust de extratores de boletos usada por `backend-rust/`.
- `desktop-tauri/`: aplicação desktop Tauri.
- `technical_monitor/`: monitor técnico local, somente leitura.
- `scripts/`: comandos compartilhados de desenvolvimento e validação.
- `forecast-lab/`: laboratório de previsão; artefatos locais não são versionados.
- `docker-compose.yml`: PostgreSQL para desenvolvimento local, exposto apenas em `127.0.0.1:5432`.

Dados locais, bancos, uploads, credenciais e estados de containers não fazem parte do código-fonte.

## Primeiro uso

1. Copie `.env.example` para `.env` e preencha os valores locais do Docker.
2. Copie `backend-rust/.env.example` para `backend-rust/.env`.
3. Copie `frontend/.env.example` para `frontend/.env.local`.
4. Instale as dependências do frontend com `npm ci` em `frontend/` e compile o backend com Cargo em `backend-rust/`.

## Comandos

- `dev.ps1 --full`: inicia frontend, backend Rust e infraestrutura necessária.
- `node scripts/project.mjs hygiene`: impede que dados locais voltem ao Git.
- `frontend/`: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`.
- `backend-rust/`: `cargo test --locked --all-targets`.

O CI também bloqueia vulnerabilidades npm de severidade crítica. Alertas moderados
ou altos permanecem visíveis para correção controlada, sem atualizações forçadas.

As dependências Rust são declaradas em `backend-rust/Cargo.toml` e travadas em
`backend-rust/Cargo.lock`. O extrator nativo fica em
`extratores_boleto/rust_extractor/Cargo.toml`.

## CodeGraph

O arquivo `codegraph.json` exclui dados locais e artefatos. Para criar o índice
local de análise do código:

```powershell
npx -y @colbymchenry/codegraph init .
```

O índice fica em `.codegraph/` e não é versionado.
