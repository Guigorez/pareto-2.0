# Backend Rust do Pareto

API Axum para o frontend atual do Pareto.

## Build da imagem para homologação

Execute na raiz do repositório. O contexto inclui o extrator Rust usado pelo Financeiro.

```sh
docker build --file backend-rust/Dockerfile --tag pareto-rust:staging .
```

A imagem usa a porta 8000. Configure `DATABASE_URL`, `CLERK_ISSUER`, `CLERK_JWKS_URL` e `BACKEND_CORS_ORIGINS` no ambiente alvo. Monte o armazenamento em `/app/uploads` com acesso para o UID 10001. Os arquivos antigos devem ser conferidos pelas URLs que o frontend já usa.

Em homologação, aponte `NEXT_PUBLIC_API_URL` do build do frontend para a API Rust e valide uma sessão Clerk de desenvolvimento com acesso a duas empresas. Verifique consultas de Vendas e Estoque, gravações, arquivos e a conexão WebSocket das notas de Compras. Use um único agendador para os jobs de cada ambiente.

## Local setup

Running the API against an existing Pareto database requires the listed sales and identity tables plus Clerk public JWKS configuration. No database or Clerk secret is committed here.

PowerShell (PostgreSQL 18 instalado em `C:\Program Files\PostgreSQL\18`):

```powershell
$pg = 'C:\Program Files\PostgreSQL\18\bin'
$pgData = Join-Path $PWD '.tmp-work-pg'
& "$pg\initdb.exe" -D $pgData -U postgres --auth=trust
& "$pg\pg_ctl.exe" -D $pgData -o "-h 127.0.0.1 -p 56439" -l (Join-Path $pgData 'server.log') start
& "$pg\createdb.exe" -h 127.0.0.1 -p 56439 -U postgres pareto_sales

# Ao terminar:
& "$pg\pg_ctl.exe" -D $pgData -m fast stop
Remove-Item -LiteralPath $pgData -Recurse
```

Para executar a API com uma base Pareto já existente:

```powershell
$env:DATABASE_URL = "postgres://pareto:pareto@127.0.0.1:5432/pareto_dev"
$env:CLERK_ISSUER = "https://your-clerk-issuer"
$env:CLERK_JWKS_URL = "$($env:CLERK_ISSUER)/.well-known/jwks.json"
$env:BIND_ADDR = "127.0.0.1:8788"
cargo run
```

The URL can also be provided through a local untracked `.env`. The endpoint requires `Authorization: Bearer <Clerk JWT>` and `x-company-slug`. The latter selects a company only after the JWT subject has been resolved through `account` → `user` and an active direct or team association has been verified. There is no unauthenticated development identity or header-only authorization. `GET /health` is a liveness endpoint.

The frontend API base URL must point at this server for a local end-to-end request.

## Implemented slice and known gaps

- Reads sales and item rows from PostgreSQL using bound values, with tenant predicates on sales and normalized items. Terminal cancel/refund/return/chargeback-like states follow the expected sales query exclusions.
- Produces the dashboard response shape and accepts date range, product and channel filters, previous period, month-to-date, product inclusion, and monthly goal options. Product comparison reconciles SKU deltas against the compared product revenue. Business-day default uses UTC−3, matching `America/Bahia`'s current fixed offset.
- Uses existing order costs and item costs where available. Product grouping, geography, KPI series, and channel summaries are computed in Rust.
- Channel composition scopes product search first; a channel selector narrows KPIs and product metrics while `channel_performance` retains the full composition and denominator within that product scope.
- No Rust response cache is implemented.
- Production data/identity integration remains unverified.
