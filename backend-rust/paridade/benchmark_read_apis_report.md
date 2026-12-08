# Benchmark de Latência, Throughput, CPU e RAM — Python (`uvicorn`) vs Rust (`release`)

Execução local isolada via [`benchmark_read_apis.py`](file:///D:/Pareto/backend-rust/paridade/benchmark_read_apis.py) comparando a API Python (`FastAPI` + `uvicorn`) e o binário Rust `release` (`pareto-sales-api.exe`) em rotas representativas de leitura.

> **Ressalva importante:** Este é um **benchmark local sintético** em `127.0.0.1` com fixtures reduzidas, JWT/JWKS locais e limite de 90 amostras por fase. **Ele não substitui medição em produção**, onde volume real de dados, latência de rede, TLS/proxy, concorrência sustentada, pool de conexões e dimensionamento de workers/contêineres alteram o comportamento absoluto e relativo.

---

## 1. Ambiente Local e Configuração

- **Máquina:** `DESKTOP-ODSKO06`
- **Sistema operacional:** `Microsoft Windows 11 Enterprise` (`10.0.26300`, 64 bits)
- **CPU:** `AMD Ryzen 7 5700G with Radeon Graphics` (8 núcleos físicos / 16 threads lógicas)
- **RAM total:** `27,9 GB`
- **Banco de dados:** `PostgreSQL 18.0` (`C:\Program Files\PostgreSQL\18\bin`), instância local descartável iniciada em diretório temporário (removida no `finally`), com banco isolado por par `(endpoint, concorrência, runtime)`
- **Runtime Python:** `Python 3.14.0` (`D:\Pareto\backend\.venv\Scripts\python.exe`) executando `uvicorn app.main:app --host 127.0.0.1 --lifespan off --log-level error` (1 worker)
- **Binário Rust (`release`):** `D:\Pareto\backend-rust\target\release\pareto-sales-api.exe`
  - Timestamp do binário: `2026-12-08T00:54:39.600798+00:00` (`21:54:39-03:00`)
  - SHA-256: `e74b2e4f3c4b0ba4a52a33c34022cba7ebf137a0002a2ca85c7be1f36c6c0e40`
  - `newer_than_rust_sources`: `true` (fonte mais recente em `2026-12-08T00:21:46.372404+00:00`; rebuild `release` executado incluindo cache JWKS em memória, timeouts, CORS endurecido e graceful shutdown)

### Metodologia de Medição

- **Fase A (Paridade semântica prévia):** Antes de medir desempenho, as respostas de Python e Rust foram comparadas nas 3 rotas (`status == 200` e igualdade estrutural dos campos de negócio, ignorando `timestamp`). Todas passaram (`passed: true`).
- **Fase B (Carga isolada):** Um processo de API e um banco PostgreSQL dedicados por célula (`endpoint × concorrência × runtime`), com `8` requisições de warmup e `90` requisições medidas por fase (mantendo o total `<= 99` requisições abaixo do rate limit local padrão de `100/min`).
- **Autenticação:** JWT `RS256` sintético + servidor JWKS local (`127.0.0.1`).
- **Fixtures:** `backend-rust/paridade/fixtures/sales_dashboard.sql` e `backend-rust/paridade/fixtures/supply_api.psql`.
- **Coleta de recursos (árvore de processos):** Pico de RSS (`WorkingSetSize`) amostrado a cada `10 ms` e CPU (`user + system`, `100% = 1 núcleo`) sobre toda a árvore de processos do runtime (incluindo o processo filho real do `uvicorn` gerado pelo launcher shim do `.venv` no Windows).

---

## 2. Paridade Semântica Pré-Benchmark

| Caso | Rota | Python Status | Rust Status | Campos de negócio iguais | Resultado |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `sales_dashboard` | `/api/v1/sales/dashboard?start_date=2026-04-01&end_date=2026-04-30&include_products=true` | `200` | `200` | `true` | **PASS** |
| `inventory_analytics` | `/api/v1/inventory/analytics` | `200` | `200` | `true` | **PASS** |
| `health` | `/health` | `200` | `200` | `true` | **PASS** |

---

## 3. Tabela Comparativa (Python vs Rust Release)

| Rota | Concorrência | Runtime | p50 (ms) | p95 (ms) | p99 (ms) | Média (ms) | Throughput (req/s) | Peak RSS (MB) | CPU (s) | CPU (% 1 núcleo) |
| :--- | :---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `sales_dashboard` | `1` | Python (`uvicorn`) | **9.854** | 25.371 | 32.273 | 11.675 | 85.47 | 301.99 | 0.750 | 71.22% |
| `sales_dashboard` | `1` | Rust (`release`) | 10.540 | **24.085** | **31.719** | **11.591** | **86.01** | **17.82** | **0.547** | **52.26%** |
| `sales_dashboard` | `8` | Python (`uvicorn`) | 55.105 | 86.046 | 94.606 | 56.240 | 133.50 | 307.99 | 0.672 | 99.66% |
| `sales_dashboard` | `8` | Rust (`release`) | **13.790** | **26.927** | **30.973** | **15.135** | **486.29** | **24.25** | **0.547** | 295.49% |
| `inventory_analytics` | `1` | Python (`uvicorn`) | **4.389** | 26.468 | **28.528** | **9.127** | **109.46** | 301.66 | 0.344 | 41.81% |
| `inventory_analytics` | `1` | Rust (`release`) | 6.178 | **25.073** | 30.998 | 11.777 | 84.85 | **17.35** | **0.281** | **26.52%** |
| `inventory_analytics` | `8` | Python (`uvicorn`) | 29.169 | 38.647 | 47.376 | 29.633 | 244.77 | 306.71 | **0.359** | 97.74% |
| `inventory_analytics` | `8` | Rust (`release`) | **9.634** | **24.765** | **27.755** | **11.463** | **536.68** | **23.55** | 0.406 | 242.25% |
| `health` | `1` | Python (`uvicorn`) | 4.205 | 21.206 | 27.354 | 6.071 | 164.49 | 287.95 | 0.344 | 62.83% |
| `health` | `1` | Rust (`release`) | **2.927** | **19.542** | **24.980** | **5.159** | **193.49** | **15.25** | **0.125** | **26.87%** |
| `health` | `8` | Python (`uvicorn`) | 21.232 | 40.013 | 46.779 | 23.616 | 334.01 | 289.73 | 0.266 | 98.58% |
| `health` | `8` | Rust (`release`) | **5.727** | **16.582** | **25.286** | **6.845** | **852.82** | **17.11** | **0.094** | 88.84% |

---

## 4. Resumo dos Resultados e Limitações

- **Memória (Peak RSS):** Rust consumiu entre **15,25 MB e 24,25 MB**, enquanto Python (`uvicorn` single-worker) consumiu entre **287,95 MB e 307,99 MB** (**~12,7x a ~18,9x menor em Rust**).
- **Escalabilidade sob concorrência (`c=8`):**
  - `sales_dashboard`: Rust alcançou **486,29 req/s** (`p50 = 13,79 ms`, `p95 = 26,93 ms`, `p99 = 30,97 ms`) contra **133,50 req/s** no Python (`p50 = 55,11 ms`, `p95 = 86,05 ms`, `p99 = 94,61 ms`) — **3,64x mais throughput** e **4,00x menor p50**.
  - `inventory_analytics`: Rust alcançou **536,68 req/s** (`p50 = 9,63 ms`, `p95 = 24,77 ms`, `p99 = 27,76 ms`) contra **244,77 req/s** no Python (`p50 = 29,17 ms`, `p95 = 38,65 ms`, `p99 = 47,38 ms`) — **2,19x mais throughput** e **3,03x menor p50**.
  - `health`: Rust alcançou **852,82 req/s** (`p50 = 5,73 ms`, `p95 = 16,58 ms`, `p99 = 25,29 ms`) contra **334,01 req/s** no Python (`p50 = 21,23 ms`, `p95 = 40,01 ms`, `p99 = 46,78 ms`) — **2,55x mais throughput**.
  - Em `c=8`, o processo Python ficou saturado próximo a 1 núcleo (`97,74%–99,66%`), enquanto o binário Rust escalou para múltiplos núcleos nas rotas com banco (`242,25%–295,49%`).
- **Impacto do cache JWKS em memória (`c=1` e `c=8`, antes vs depois):**
  - **`c=1`:** Sem uma requisição HTTP ao servidor JWKS por chamada autenticada, a latência e o throughput em Rust melhoraram nas duas rotas autenticadas: `sales_dashboard` foi de `p50 = 11,55 ms` / `66,62 req/s` para **`p50 = 10,54 ms` / `86,01 req/s`** (+29,1% de throughput, igualando/superando o Python na média `11,59 ms` vs `11,68 ms`), e `inventory_analytics` caiu de `p50 = 12,17 ms` / `64,97 req/s` para **`p50 = 6,18 ms` / `84,85 req/s`** (-49,2% no `p50`, +30,6% de throughput).
  - **`c=8`:** O ganho sob concorrência foi ainda maior: `sales_dashboard` subiu de `393,47 req/s` (`p50 = 16,35 ms`) para **`486,29 req/s`** (`p50 = 13,79 ms`, +23,6% de throughput), e `inventory_analytics` saltou de `340,37 req/s` (`p50 = 21,32 ms`) para **`536,68 req/s`** (`p50 = 9,63 ms`, -54,8% no `p50` e +57,7% de throughput).
- **Limitações do teste:**
  1. Cliente HTTP baseado em `urllib.request.urlopen`, abrindo nova conexão TCP a cada requisição (sem HTTP keep-alive).
  2. Fase limitada a `90` amostras (`+ 8` warmup) para não disparar o rate limit local padrão de `100/min`, tornando o `p99` sensível a caudas de poucas requisições (1–2 outliers).
  3. Fixtures sintéticas pequenas e banco local descartável não reproduzem volume, I/O ou contenção de produção.
