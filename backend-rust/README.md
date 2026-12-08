# Backend Rust do Pareto

API Axum para o frontend atual do Pareto. O inventário de rotas e os resultados da comparação com Python estão na [matriz de paridade](paridade/status.json).

## Build da imagem para homologação

Execute na raiz do repositório. O contexto inclui o extrator Rust usado pelo Financeiro.

```sh
docker build --file backend-rust/Dockerfile --tag pareto-rust:staging .
```

A imagem usa a porta 8000. Configure `DATABASE_URL`, `CLERK_ISSUER`, `CLERK_JWKS_URL` e `BACKEND_CORS_ORIGINS` no ambiente alvo. Monte o armazenamento em `/app/uploads` com acesso para o UID 10001. Os arquivos antigos devem ser conferidos pelas URLs que o frontend já usa.

Em homologação, aponte `NEXT_PUBLIC_API_URL` do build do frontend para a API Rust e valide uma sessão Clerk de desenvolvimento com acesso a duas empresas. Verifique consultas de Vendas e Estoque, gravações, arquivos e a conexão WebSocket das notas de Compras. Durante o ensaio, mantenha a configuração anterior do frontend e dos jobs disponível para voltar ao Python. Use um único agendador para os jobs de cada ambiente.

## Local setup

The parity fixture creates a disposable local PostgreSQL cluster. Running the API against an existing Pareto database also requires the listed sales and identity tables plus Clerk public JWKS configuration. No database or Clerk secret is committed here.

PowerShell (PostgreSQL 18 instalado em `C:\Program Files\PostgreSQL\18`):

```powershell
$pg = 'C:\Program Files\PostgreSQL\18\bin'
$pgData = Join-Path $PWD '.tmp-work-pg'
& "$pg\initdb.exe" -D $pgData -U postgres --auth=trust
& "$pg\pg_ctl.exe" -D $pgData -o "-h 127.0.0.1 -p 56439" -l (Join-Path $pgData 'server.log') start
& "$pg\createdb.exe" -h 127.0.0.1 -p 56439 -U postgres pareto_sales_parity
& "$pg\psql.exe" -h 127.0.0.1 -p 56439 -U postgres -d pareto_sales_parity -v ON_ERROR_STOP=1 -f paridade\fixtures\sales_dashboard.sql
..\backend\.venv\Scripts\python.exe paridade\run_http_parity.py

# Ao terminar a validação local:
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

The frontend API base URL must point at this server for a local end-to-end request; this package intentionally does not change frontend or Python configuration.

## Local Python/Rust dashboard parity fixture

The HTTP fixture covers the original approved requests, goal inclusion, filtered product-period comparison, selection of a second authorized company, a synthetic Ads group with commission bands and weight-based freight, and QA regressions for channel/product filters and repeated requests. The runner takes `--database-url`, `--python-port`, `--rust-port`, and `--jwks-port`, so it can use a dedicated disposable cluster and ports.

The runner binds both APIs and a generated RS256 JWKS test issuer to loopback, sends the same bearer token and company header to each API, runs every case in `paridade/fixtures/sales_dashboard.json`, and shuts down the local processes. It does not use production URLs or credentials.

## Organization directory read parity

On Windows with PostgreSQL 18 installed at `C:\Program Files\PostgreSQL\18`, the backend virtual environment available at `backend/.venv`, and the configured Rust toolchain, run:

```powershell
python .\paridade\run_organization_directory_http_parity.py
```

This starts a disposable PostgreSQL database, a local RS256 JWKS issuer, and both APIs on loopback. It compares non-empty `overview`, `functions`, `capabilities`, `roles`, and `responsibilities` payloads for two companies, checks the Python ordering and active/company filters, and verifies that a common company user is denied. No production credentials or endpoints are used.

## Implemented slice and known gaps

- Reads sales and item rows from PostgreSQL using bound values, with tenant predicates on sales and normalized items. Terminal cancel/refund/return/chargeback-like states follow the Python sales query exclusions.
- Produces the dashboard response shape and accepts date range, product and channel filters, previous period, month-to-date, product inclusion, and monthly goal options. Product comparison reconciles SKU deltas against the compared product revenue. Business-day default uses UTC−3, matching `America/Bahia`'s current fixed offset.
- Uses existing order costs and item costs where available. Product grouping, geography, KPI series, and channel summaries are computed in Rust.
- The HTTP fixture asserts filtered Alfa's net R$69 (excluding Beta's R$3 item logistics), April goal actual R$80 against R$500 (16%; gap −R$420), and SKU-A product-period revenue rising R$40 from R$40 to R$80. A second company returns only its synthetic R$999 order.
- Channel composition follows the Python contract: product search scopes the source rows first; a channel selector narrows KPIs and product metrics while `channel_performance` retains the full composition and denominator within that product scope. The April SHOPEE-only request therefore reports filtered revenue R$150 and channel shares of 60%/40%; with `product_search=Alfa`, it reports R$80 and only SHOPEE at 100%.
- QA regressions cover a single channel, multiple channels with March comparison, the product-plus-channel interaction, a nonexistent product, and a repeated-query cache check. The repeated request confirms Python returns `cached=true` on the hit while Rust returns `false`; only that explicit field is excluded from response-body comparison on repeat two. Assertions and the remaining response body are still checked on every request, so cache metadata cannot hide differences in business values. No Rust response cache is added in this slice.
- The Ads fixture checks two active group members sharing R$20 spend, unit-price commission bands and billed-weight freight; Python and Rust response bodies are compared exactly (with declared decimal tolerances). HTTP results against a disposable PostgreSQL database and local RS256 JWKS issuer are the verification for this checkout, not production validation.
- `DashboardService._calculate_from_daily_summary` exists in Python but is not called by the current `/sales/dashboard` request path, so it is not an applicable HTTP contract here. Production data/identity integration remains unverified.
