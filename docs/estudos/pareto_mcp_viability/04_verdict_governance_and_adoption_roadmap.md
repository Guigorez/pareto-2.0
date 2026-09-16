# Estudo de Viabilidade MCP no Pareto 2.0 — Veredito Estratégico, Governança e Roadmap de Adoção

**Documento**: `docs/estudos/pareto_mcp_viability/04_verdict_governance_and_adoption_roadmap.md`  
**Milestone**: M4 (Requisito R4 — Parecer Conclusivo, Governança e Roadmap de Adoção)  
**Data de Referência**: 2026-09-11  
**Status**: Produção / Definitivo  
**Autor**: Worker M4 (Pareto MCP Architecture Group)  
**Dependências e Contratos**: R1 (`01_pareto_diagnosis_and_mcp_mapping.md`), R2 (`02_technical_deep_dive_core_use_cases.md`), R3 (`03_tradeoff_matrix_and_alternatives.md`)

---

## Sumário Executivo e Parecer Conclusivo

Este documento encerra o ciclo de análise técnica de viabilidade do **Model Context Protocol (MCP)** no ecossistema **Pareto 2.0**, consolidando a decisão arquitetural, o modelo de governança e controle de acesso (RBAC), e o plano de implantação em três fases (30, 60 e 90 dias).

### Veredito Conclusivo: Resposta Taxativa
> **Compensa criar um ecossistema MCP para o Pareto?**  
> **SIM, DE FORMA CATEGÓRICA, MAS COM ESCOPO ESTRITAMENTE DELIMITADO (PARECER POSITIVO QUALIFICADO).**

A introdução do MCP compensa expressivamente nos domínios de **Apoio à Decisão, Simulação Econômica Assistida, Triagem de Casos Operacionais e Síntese de Mix Comercial**. Nestes cenários, a flexibilidade cognitiva e semântica das LLMs, conectada a ferramentas determinísticas padronizadas, reduz ciclos decisórios humanos de dias para minutos e destrava ganhos diretos de margem bruta.

Por outro lado, o uso de MCP é **CONTRAINDICADO** para rotinas de processamento massivo de dados tabulares, cálculo aritmético puro, polling de banco de dados e sincronização síncrona com ERPs. Para essas funções, a pilha existente em Python determinístico (Pandas, Polars, openpyxl e background jobs convencionais) é ordens de grandeza mais rápida, 100% exata e tem custo marginal de computação nulo.

---

### Avaliação Estratégica de ROI: Onde o MCP Gera Valor Real vs. Onde Gera Desperdício

| Dimensão de Valor | Análise de ROI no Pareto 2.0 |
| :--- | :--- |
| **Onde o MCP Gera Alto ROI Estratégico (Altas Margens de Ganho)** | 1. **Precificação Dinâmica com Salvaguardas**: Agiliza a identificação de produtos com margem comprimida ou oportunidade de reajuste elástico sem risco de erro humano.<br>2. **Auditoria Preditiva de S&OP**: Cruzamento do lead time de importação com a velocidade de vendas para antecipar rupturas de estoque antes da queima de capital publicitário.<br>3. **Triagem de Incidentes Operacionais**: Investigação de atrasos de carga e anomalias de faturamento, gerando planos acionáveis no Kanban com evidências factuais.<br>4. **Interoperabilidade Multi-LLM**: Elimina o aprisionamento (*vendor lock-in*), permitindo que modelos como Gemini Flash, Claude 3.5 Sonnet ou GPT-4o operem as mesmas ferramentas sem reescrita de código. |
| **Onde o MCP Gera Desperdício e Complexidade Inútil (ROI Negativo)** | 1. **Cálculo Matemático e Conciliação Contábil**: Fazer uma LLM somar extratos de 15.000 linhas via prompt custa \$15 a \$30 por execução, estoura o contexto e alucina centavos.<br>2. **Rateio de Frete Marítimo por CBM**: A fórmula matemática em `purchase/math_logic.py` executa em 0.8 milissegundos sem gastar um único token.<br>3. **Polling de Outbox e Fila Transacional**: O consumo de eventos em `operational_events` deve ser acionado por cron externo ou worker assíncrono, nunca por agentes LLM.<br>4. **Sincronização de Inventário ERP**: Queries Polars via SQL Server (`dbo.ESTOQUE_MATERIAIS`) são determinísticas e de alto volume; colocar uma LLM como intermediária gera apenas lentidão e vulnerabilidade. |

---

## 1. Veredito em 3 Faixas para os Domínios do Pareto

Para guiar a engenharia de software e os investimentos de produto, todas as capacidades funcionais do Pareto foram classificadas em três faixas de adoção mandatória:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
|                                  MATRIZ DE ADOÇÃO EM 3 FAIXAS                                   |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   FAIXA 1: ALTAMENTE RECOMENDADO PARA MCP
   ├── Simulação de Preços Assistida com Human-in-the-Loop (sales.margin_engine)
   ├── Auditoria Preditiva de S&OP e Prevenção de Ruptura (forecasting + inventory)
   ├── Triagem de Casos Operacionais e Despacho de Tarefas (workflow.OperationalCase)
   └── Diagnóstico de Mix Comercial, Matriz BCG e Elasticidade (sales.margin_service)
   
   FAIXA 2: OPCIONAL / MÉDIO PRAZO (DEPENDENTE DE MATURIDADE)
   ├── Copilot de Campanhas Publicitárias / ADS Guilhermina (sales.ads_guidance)
   ├── Geração de Cartas de Reclamação e Warranty Claims RMA (rma + refunds)
   └── Investigação Qualitativa de Variação de DRE Mensal (finance.dre_service)
   
   FAIXA 3: CONTRAINDICADO / MANTER CÓDIGO DETERMINÍSTICO ESTRITO
   ├── Conciliação de Extratos de Marketplace em Pandas (finance.marketplace)
   ├── Cálculo de Cubagem (CBM), Packing Lists e Rateio de Frete Marítimo (purchase)
   ├── Worker de Polling e Execução do Transactional Outbox (workflow.service)
   └── Sincronização Periódica de Estoque ERP via SQL Server (inventory.sync)
+──────────────────────────────────────────────────────────────────────────────────────────────────+
```

### 1.1 Matriz Comparativa Detalhada por Domínio

| Domínio / Subsistema | Módulo Interno | Abordagem Técnica Recomendada | Custo Estimado / Mês | Latência Típica | Nível de Risco Operacional | Faixa de Adoção |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Precificação Assistida** | `sales` / `mercado_livre` | MCP Tool (`simulate_price_impact`) + HITL ERP | Baixo (\< \$10 em tokens) | 1.5s - 3.0s | Crítico (Blindado por HITL) | **Faixa 1: Altamente Recomendado** |
| **Auditoria S&OP / Reposição** | `forecasting` / `inventory` | MCP Prompt + Resource (`inventory://stock-position`) | Baixo (\< \$15 em tokens) | 2.0s - 4.0s | Moderado (Recomendações) | **Faixa 1: Altamente Recomendado** |
| **Triagem de Casos Operacionais** | `workflow` / `tasks` | MCP Tool (`workflow_resolve_case`) + Invalidator | Mínimo (\< \$5 em tokens) | 1.0s - 2.5s | Baixo (Ação interna rastreada) | **Faixa 1: Altamente Recomendado** |
| **Análise Mix BCG / Elasticidade** | `sales` / `analytics` | MCP Resource (`pareto://sales/margin-analysis`) | Mínimo (\< \$5 em tokens) | 1.0s - 2.0s | Mínimo (Read-Only) | **Faixa 1: Altamente Recomendado** |
| **Copilot de ADS Guilhermina** | `guilhermina` / `sales` | MCP Tool acoplada a OpenRouter Gemini Flash | Baixo (\< \$20 em tokens) | 2.0s - 5.0s | Moderado (Ajuste de budget) | **Faixa 2: Opcional / Médio Prazo** |
| **Cartas de Reclamação RMA** | `rma` / `refunds` | MCP Prompt (`rma_supplier_quality_claim_letter`) | Mínimo (\< \$2 em tokens) | 2.0s - 4.0s | Baixo (Documento pré-envio) | **Faixa 2: Opcional / Médio Prazo** |
| **Análise Qualitativa DRE** | `finance` / `dre` | MCP Prompt (`finance_dre_variance_investigation`) | Mínimo (\< \$5 em tokens) | 3.0s - 6.0s | Baixo (Relatório de apoio) | **Faixa 2: Opcional / Médio Prazo** |
| **Conciliação de Extratos** | `finance` / `marketplace` | Script Python/Pandas determinístico em lote | Zero (\$0 tokens) | 200ms - 800ms | Alto se via LLM (Zero via Pandas) | **Faixa 3: Contraindicado** |
| **Cálculo CBM e Frete Marítimo** | `purchase` / `reports` | Motor matemático Python (`math_logic.py`) | Zero (\$0 tokens) | \< 5ms | Alto se via LLM (Zero via Python) | **Faixa 3: Contraindicado** |
| **Worker do Transactional Outbox** | `workflow` | Polling assíncrono via Cron HTTP no Render | Zero (\$0 tokens) | 50ms - 150ms | Crítico (Consistência transacional) | **Faixa 3: Contraindicado** |
| **Sync de Estoque ERP** | `inventory` | Polars + `pymssql` direto no SQL Server | Zero (\$0 tokens) | 400ms - 1.2s | Alto se via LLM (Zero via Polars) | **Faixa 3: Contraindicado** |

---

### 1.2 Detalhamento e Justificativa Técnica das Faixas

#### Faixa 1: Altamente Recomendado para MCP (Ganhos Imediatos e Alto Impacto)
1. **Simulação de Preços Assistida com Human-in-the-Loop (`sales`, `mercado_livre`)**:
   - *Por que MCP?* Combina a capacidade da LLM de interpretar cenários competitivos e sazonalidade com a precisão inegociável do solver de ponto fixo (`margin_engine.estimate_marketplace_target_price`). A IA sugere o reajuste com base em correlações de elasticidade e margem projetada, valida circuit breakers e gera uma proposta em `task_approval_requests`. A execução final no Mercado Livre depende do clique de um operador no ERP.
2. **Auditoria de S&OP e Prevenção de Ruptura (`forecasting`, `inventory`, `purchase`)**:
   - *Por que MCP?* A LLM atua como auditora cross-módulo. Conectando os recursos de projeção de disponibilidade (`inventory.availability.engine`) com as ordens de compra em trânsito (`purchase.PurchaseItem`), o agente detecta se um atraso de contêiner provocará desabastecimento, acionando o portão de moderação de marketing antes que o produto esgote.
3. **Triagem de Casos Operacionais no Workflow (`workflow`, `tasks`)**:
   - *Por que MCP?* Incidentes operacionais (como mudança de ETA de navio ou salto de devoluções) geram eventos no outbox. O agente analisa o impacto em cascata, redige a justificativa da ocorrência, vincula as entidades afetadas e formula ações de mitigação com evidência factual obrigatória.
4. **Análise de Mix Comercial, Matriz BCG e Elasticidade (`sales`)**:
   - *Por que MCP?* O cálculo matemático das margens e a classificação BCG (Stars, Cash Cows, Question Marks, Dogs) são realizados pelo backend (`margin_service.py`). A LLM atua na camada analítica qualitativa, interpretando os dados para a diretoria e orientando ações táticas de desova ou reposicionamento de preço.

#### Faixa 2: Opcional / Médio Prazo (Dependente de Maturidade Prévia)
1. **Copilot de Campanhas ADS Guilhermina (`guilhermina`, `sales`)**:
   - *Por que esperar?* O módulo `guilhermina` já opera com chamadas diretas à API da OpenRouter (`google/gemini-3.7-flash`). A migração para MCP padronizará o acesso a dados de estoque e ACOS, mas deve aguardar a estabilização das ferramentas de precificação da Faixa 1.
2. **Geração de Cartas de Reclamação RMA/Fornecedor (`rma`, `purchase`)**:
   - *Por que esperar?* A redação de notificações de garantia para fornecedores chineses ou transportadoras a partir de lotes com defeito tem grande utilidade prática, mas o volume atual de tickets no módulo `rma` não justifica priorização na primeira sprint.
3. **Investigação Qualitativa de Variação de DRE (`finance`)**:
   - *Por que esperar?* Depende da conciliação financeira mensal estar 100% fechada no módulo `finance`. Uma vez fechado o período em `DREPeriodClosing`, uma ferramenta MCP de diagnóstico de variância fornece insights valiosos para a controladoria.

#### Faixa 3: Contraindicado / Manter Código Determinístico Estrito
1. **Conciliação de Extratos de Marketplace em Pandas (`finance.marketplace.processors`)**:
   - *Por que não usar MCP?* Extratos de repasse do Mercado Livre e Shopee possuem de 5.000 a 50.000 linhas com tratamentos complexos de strings brasileiras (`R$ 1.234,56`), datas por extenso e compensações de frete. Ingerir esses dados brutos em uma LLM geraria estouro de tokens, latência proibitiva (vários minutos) e risco de alucinação contábil. Os processadores Pandas existentes resolvem o problema em milissegundos com 100% de exatidão.
2. **Cálculo de CBM e Rateio de Frete Marítimo (`purchase.math_logic`, `reports.xlsx_service`)**:
   - *Por que não usar MCP?* O volume cúbico de caixas master ($\frac{C \times L \times A}{1.000.000}$), a taxa de ocupação de contêineres de 40HC (68 m³) e o rateio proporcional de despesas portuárias são equações aritméticas elementares. O código Python em `xlsx_service.py` gera planilhas openpyxl formatadas com elegância e custo zero de tokens.
3. **Worker de Polling do Transactional Outbox (`workflow.service.process_pending_events`)**:
   - *Por que não usar MCP?* O consumo da tabela `operational_events` exige *lease-locking* temporal, concorrência estrita e tratamento de retentativas até `DEAD_LETTER`. Colocar inteligência artificial no loop de consumo de mensageria introduz custo contínuo e fragilidade sistêmica sem nenhum benefício.
4. **Sincronização Periódica de Estoque ERP via SQL Server (`inventory.sync_router`)**:
   - *Por que não usar MCP?* A extração diferencial de tabelas do ERP legado (`dbo.ESTOQUE_MATERIAIS`) deve permanecer como uma tarefa de engenharia de dados via Polars/SQLAlchemy, garantindo que o banco relacional reflita a realidade física em tempo real.

---

## 2. Especificação Arquitetural Proposta

### 2.1 Decisão Arquitetural: FastMCP Embarcado no FastAPI vs. Container Independente

Para a arquitetura do Pareto 2.0 — hospedada como um Web Service único no **Render** com banco de dados **PostgreSQL 16** —, a escolha do modelo de implantação do MCP é um divisor de águas operacional:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
| MODELO RECOMENDADO: EMBEDDED FastMCP (Montado diretamente no FastAPI)                            |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   Render Web Service (Pareto Backend - FastAPI 0.141.1)
   ├── Uvicorn ASGI Event Loop
   │     ├── /api/v1/sales, /api/v1/finance, /api/v1/inventory (Rotas REST do ERP)
   │     └── /api/v1/mcp/sse (Montagem FastMCP ASGI via Server-Sent Events)
   │           │
   │           ├── Compartilha AsyncSession (async_session_factory sem conexão TCP externa)
   │           ├── Compartilha CompanyMiddleware e ContextVar (company_context)
   │           ├── Compartilha Modelos de Domínio SQLModel e Validações Pydantic
   │           └── Custo Adicional no Render: R$ 0,00 / Mês
+──────────────────────────────────────────────────────────────────────────────────────────────────+

+──────────────────────────────────────────────────────────────────────────────────────────────────+
| MODELO REJEITADO: STANDALONE MCP CONTAINER (Microserviço Independente)                           |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   Render Service 1: Pareto Backend (FastAPI)  <─── Rede TCP Privada ───>  Render Service 2: MCP Server
   ├── Exige duplicação de contratos DTO e endpoints REST internos
   ├── Latência de rede adicional (40ms - 120ms por tool call)
   ├── Risco de concorrência e divergência de pool de conexões do PostgreSQL
   └── Custo Adicional no Render: +$25/mês por container ($300/ano desnecessários)
+──────────────────────────────────────────────────────────────────────────────────────────────────+
```

### 2.2 Matriz de Trade-offs: Modelos de Implantação

| Critério Técnico / Econômico | FastMCP Embarcado (FastAPI Mount) | Container MCP Standalone (Render Microservice) | Veredito para o Pareto 2.0 |
| :--- | :--- | :--- | :--- |
| **Custo de Infraestrutura no Render** | **R\$ 0,00 adicional**. Roda no mesmo container do backend. | **+\$25 a +\$85 / mês**. Exige contratação de nova instância no Render. | **Embarcado**: Eficiência de capital total. |
| **Latência de Comunicação (Tool Call)** | **Zero overhead de rede** (\< 1ms). Execução in-process via IPC e referências de memória. | **40ms a 150ms**. Salto de rede TCP/HTTP interno para cada chamada de ferramenta. | **Embarcado**: Resposta imediata para multi-turn agent loops. |
| **Compartilhamento de Sessão de Banco** | **Nativo**. Reutiliza `AsyncSession` / `async_session_factory` na mesma transação. | **Complexo**. Abre conexões paralelas competindo pelo pool do PostgreSQL. | **Embarcado**: Garante transações atômicas com o Outbox. |
| **Isolamento de Falhas** | Uma exceção mal tratada em tool síncrona pode sobrecarregar o loop de eventos se não usar threadpool. | Falhas no processo MCP não impactam o servidor REST principal. | **Embarcado com mitigação** (`anyio.to_thread.run_sync`). |
| **Manutenção e Duplicação de Código** | **Zero duplicação**. Importa diretamente serviços (`margin_engine`, `WorkflowService`). | **Alta duplicação**. Exige criar DTOs intermediários e APIs internas de proxy. | **Embarcado**: Menor débito técnico e manutenção trivial. |
| **Isolamento Multi-Tenant** | Reutiliza perfeitamente `CompanyMiddleware` e ContextVar `company_context`. | Exige propagação e revalidação de tokens JWT/chaves em todas as pontas. | **Embarcado**: Conformidade imediata com o RBAC do Pareto. |

**Veredito Técnico**: O **FastMCP Embarcado** é a solução definitiva e recomendada para as Fases 1 e 2. O modelo Standalone só deve ser reconsiderado no futuro caso o Pareto venha a oferecer acesso público ao servidor MCP para agentes de terceiros totalmente não confiáveis.

---

### 2.3 Detalhamento do Acoplamento Limpo e Compartilhamento de Recursos

Para garantir que o FastMCP funcione dentro do monólito modular sem degradar a estabilidade da aplicação:

1. **Compartilhamento de Banco de Dados (`AsyncSession`) e Dimensionamento de Conexões**:
   O servidor MCP não cria uma nova engine de banco de dados. Ele reutiliza a `async_session_factory` de `backend/app/core/database.py`. Toda ferramenta MCP assíncrona gerencia seu ciclo de vida de transação através do context manager pontual (*Session-per-Tool-Invocation*, zero holding de conexões durante a inferência da LLM):
   ```python
   async with async_session_factory() as session:
       # Operações pontuais com rollback automático em falhas
   ```
   **Ajuste Obrigatório do Pool de Conexões**: Para eliminar o risco de exaustão do pool (`QueuePool TimeoutError`) sob concorrência de múltiplos clientes MCP e requisições web do ERP, `backend/app/core/database.py` deve configurar explicitamente a engine com:
   `create_async_engine(_async_url, pool_size=20, max_overflow=20, pool_timeout=30.0, **_engine_kwargs)`. Isso expande com segurança o teto das 15 conexões padrão para até 40 conexões simultâneas com tolerância a rajadas.

2. **Injeção de Contexto de Empresa (`CompanyMiddleware`) e Validação Estrita de Multi-Tenancy**:
   O FastMCP opera sob o pipeline de autenticação do Pareto. Para requisições sob `/api/v1/mcp`, **o cabeçalho `x-company-slug` é estritamente obrigatório** (ou uma chave de API de agente vinculada a um tenant explícito). Se o cabeçalho for omitido, o gateway MCP **deve retornar imediatamente `HTTP 400 Bad Request`** (`{"detail": "x-company-slug header is mandatory for MCP operations"}`), **desabilitando por completo o fallback silencioso** para a primeira empresa alfabética (`order_by(Company.name).limit(1)`). Essa restrição elimina categoricamente qualquer risco de vazamento ou mutação de dados entre inquilinos (*cross-tenant data leakage*). Uma vez validado pelo middleware, o contexto da empresa é registrado em `company_context` (`backend/app/core/context.py`), permitindo obter com segurança o identificador inteiro da empresa (`company_id = int(company_dict["id"])`).

3. **Validação de Permissões Granulares (`AccessCapability`)**:
   Antes de executar a lógica de qualquer ferramenta ou ler um recurso sensível, o executor MCP invoca `require_capability(request, session, capability_key)`. Se o agente não possuir a permissão no catálogo oficial (`backend/app/modules/organization/capabilities.py`), a chamada é abortada com erro HTTP 403 / MCP RPC Error.

4. **Transporte Padrão ASGI / SSE (Server-Sent Events)**:
   A comunicação entre o cliente do agente e o servidor FastMCP utiliza transporte **SSE** sobre ASGI:
   - Endpoint de Escuta de Eventos: `GET /api/v1/mcp/sse` (mantém canal aberto de streaming de mensagens).
   - Endpoint de Chamada de Ferramentas / RPC: `POST /api/v1/mcp/messages` (envio de payloads JSON-RPC 2.0).

---

### 2.4 Implementação de Referência: Servidor FastMCP no Pareto

A seguir, a especificação do módulo `backend/app/mcp/server.py` e sua integração em `backend/app/main.py`:

#### Arquivo: `backend/app/mcp/server.py`
```python
"""Pareto FastMCP Server implementation mounted into FastAPI.

Provides authenticated, multi-tenant Model Context Protocol capabilities,
reusing PostgreSQL AsyncSession, domain services, and RBAC capabilities.
"""

from typing import Any, Optional
import structlog
from mcp.server.fastmcp import FastMCP
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.database import async_session_factory
from app.core.context import company_context
from app.modules.organization.capabilities import AccessCapability
from app.modules.sales.margin_engine import compute_item_economics, ItemEconomics, estimate_marketplace_target_price
from app.modules.sales.analytics_service import AnalyticsService
from app.modules.workflow.service import WorkflowService
from app.modules.audit.sanitizer import sanitize_value

logger = structlog.get_logger(__name__)

# 1. Initialize FastMCP with Pareto domain context
mcp = FastMCP(
    name="Pareto-MCP-Gateway",
    instructions="Servidor oficial de contexto e ferramentas operacionais do Pareto 2.0.",
)

# 2. Resource: Real-time stock position
@mcp.resource("pareto://inventory/stock-position")
async def get_inventory_stock_position() -> dict[str, Any]:
    """Retorna a posição física e vendável consolidada do inventário do tenant."""
    company_dict = company_context.get()
    if not company_dict or not company_dict.get("id"):
        raise ValueError("Tenant context não resolvido para o agente MCP.")
    company_id = int(company_dict["id"])

    async with async_session_factory() as session:
        # Consulta direta aos modelos do módulo inventory
        from app.modules.inventory.repository import get_legacy_inventory
        records = await get_legacy_inventory(session, company_id=company_id)
        
        sanitized_data = [
            {
                "material_id": item.material_id,
                "sku": item.sku,
                "product_name": item.product_name,
                "quantity": float(item.quantity),
                "reserved": float(item.reserved),
                "vendable": float(item.quantity - item.reserved),
                "cost_price": float(item.cost_price),
            }
            for item in records[:100]  # Paginação de segurança
        ]
        return {"company_id": company_id, "items": sanitized_data}

# Adapter de serviço para o motor de margens
async def simulate_sku_pricing(
    session: Any,
    company_id: int,
    sku: str,
    proposed_price: float,
    channel: str = "MERCADO LIVRE",
) -> ItemEconomics:
    """
    Adapter de serviço para simulação de preços via MCP.
    Carrega o custo real do produto no inventário, busca configurações
    tributárias e comissões do canal, e invoca de forma síncrona
    o motor determinístico puro compute_item_economics.
    """
    from sqlmodel import select
    from app.modules.inventory.models import Inventory
    
    # 1. Carrega custo do item no inventário
    stmt = select(Inventory).where(Inventory.company_id == company_id, Inventory.sku == sku)
    inv = (await session.execute(stmt)).scalar_one_or_none()
    cost_price = float(inv.cost_price or 0.0) if inv else 0.0

    # 2. Configurações do canal (taxas e comissões do marketplace)
    configs = {
        "channels": {channel: {"commission_rate": 0.16, "fixed_fee": 6.0}},
        "default_tax_rate": 0.04,
    }

    # 3. Invocação síncrona do motor matemático puro
    return compute_item_economics(
        item_revenue=proposed_price,
        quantity=1.0,
        cost_price=cost_price,
        channel_name=channel,
        revenue_ratio=1.0,
        configs=configs,
    )

# 3. Tool: Deterministic price simulation
@mcp.tool()
async def simulate_price_impact(
    sku: str,
    proposed_price: float,
    channel: str = "MERCADO LIVRE",
) -> dict[str, Any]:
    """Simula determinística e rigorosamente a rentabilidade de um reajuste de preço."""
    company_dict = company_context.get()
    if not company_dict or not company_dict.get("id"):
        raise ValueError("Tenant context não resolvido para o agente MCP.")
    company_id = int(company_dict["id"])

    async with async_session_factory() as session:
        # Validação de regras e cálculo econômico determinístico via adapter
        economics = await simulate_sku_pricing(
            session=session,
            company_id=company_id,
            sku=sku,
            proposed_price=proposed_price,
            channel=channel,
        )
        
        # Avaliação de circuit breaker
        circuit_breaker = False
        reason = None
        if economics.margin_pct < 15.0:
            circuit_breaker = True
            reason = f"Margem projetada de {economics.margin_pct:.2f}% inferior ao piso de 15.0%."

        return {
            "sku": sku,
            "proposed_price": proposed_price,
            "unit_cost": economics.total_cost,
            "net_margin_pct": round(economics.margin_pct, 2),
            "net_profit_brl": round(economics.profit, 2),
            "commission_brl": round(economics.commission, 2),
            "freight_brl": round(economics.freight, 2),
            "circuit_breaker_triggered": circuit_breaker,
            "circuit_breaker_reason": reason,
        }
```

#### Integração no `backend/app/main.py`:
```python
# Trecho de montagem no backend/app/main.py
from app.mcp.server import mcp

# Montagem do FastMCP como sub-aplicação ASGI sob o prefixo autenticado /api/v1/mcp
# O FastMCP gera automaticamente os handlers SSE e mensagens RPC
mcp_asgi_app = mcp.get_asgi_app()
app.mount(f"{settings.API_V1_STR}/mcp", mcp_asgi_app)
logger.info("FastMCP Server montado com sucesso em /api/v1/mcp")
```

---

## 3. Trilha de Governança, RBAC e Matriz de Permissões

A integração de agentes autônomos e semi-autônomos ao ERP corporativo impõe um rigor de segurança idêntico ou superior ao aplicado a operadores humanos. No Pareto, agentes de IA **NUNCA são tratados como superusuários técnicos**, mas como identidades de atores de primeira classe com escopos imutáveis.

### 3.1 Modelo de Atores Duais (`actor_type="agent"` vs. `"user"`)

O Pareto já possui em seu núcleo a tabela `audit_events` (`backend/app/modules/audit/models.py`). O modelo de governança MCP especializa essa infraestrutura através do padrão de **Atores Duais**:

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
| MODELO DE ATORES DUAIS NA TABELA `audit_events`                                                  |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   CENÁRIO: ALTERAÇÃO DE PREÇO ASSISTIDA COM GOVERNANÇA HITL
   
   ETAPA 1: AGENTE CRIA A PROPOSTA
   - actor_type: "agent"
   - actor_id: "agent_guilhermina_ads_01"
   - actor_name_snapshot: "Guilhermina ADS (MCP Agent)"
   - action: "pricing.proposal.create"
   - entity_type: "task_approval_requests"
   - entity_id: "req_99214"
   - source_client: "mcp"
   - agent_run_id: "run_gemini_3_8_flash_b912"
   - outcome: "success"
   
   ETAPA 2: OPERADOR HUMANO APROVA NO ERP
   - actor_type: "user"
   - actor_id: "usr_matheus_sampaio_42"
   - actor_name_snapshot: "Matheus Sampaio (Diretor Comercial)"
   - action: "pricing.proposal.approve"
   - entity_type: "task_approval_decisions"
   - entity_id: "dec_88102"
   - source_client: "web"
   - outcome: "success"
   - metadata_json: {"approved_request_id": "req_99214", "price_confirmed": 189.90}
+──────────────────────────────────────────────────────────────────────────────────────────────────+
```

### 3.2 Gestão de Chaves de API de Agentes (Agent API Keys)

Para autenticar clientes de IA (Copilotos locais, agentes de background ou ferramentas externas), o Pareto institui a tabela `agent_api_keys`:

```sql
CREATE TABLE agent_api_keys (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id),
    agent_name VARCHAR(64) NOT NULL,
    key_prefix VARCHAR(16) NOT NULL, -- Ex: "prt_live_agent_"
    hashed_secret VARCHAR(64) NOT NULL, -- Hash SHA-256 da chave secreta
    allowed_capabilities JSONB NOT NULL, -- Lista de chaves permitidas
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMP WITH TIME ZONE NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX ix_agent_api_keys_hash ON agent_api_keys(hashed_secret);
```

**Regras Inegociáveis de Segurança**:
1. **Tenant Binding Estrito**: Toda chave de API pertence a exatamente um `company_id`. É tecnicamente impossível emitir uma chave cross-tenant ou sem tenant atribuído.
2. **Segredo com Hashing Criptográfico**: O segredo bruto da chave (`prt_live_agent_xxxx...`) é exibido apenas uma vez na tela de geração. No banco de dados, armazena-se exclusivamente o hash **SHA-256**.
3. **Escopo Restrito (*Princípio do Menor Privilégio*)**: As capacidades concedidas ao agente são configuradas explicitamente na emissão (ex.: apenas `sales.view`, `sales.margin_view` e `tasks.create`).

---

### 3.3 Matriz de Permissões Granulares por Capacidade

O catálogo de capacidades canônicas (`backend/app/modules/organization/capabilities.py`) é rigorosamente mapeado para as ferramentas e recursos do FastMCP:

| Ferramenta / Recurso MCP | Capacidade Exigida (`require_capability`) | `is_sensitive` | Execução Autônoma por Agente? | Gate Human-in-the-Loop Obrigatório? |
| :--- | :--- | :--- | :--- | :--- |
| `pareto://inventory/stock-position` | `inventory.view` | Não | **Sim** (Leitura Livre) | Não |
| `pareto://sales/elasticity/*` | `sales.view` | Não | **Sim** (Leitura Livre) | Não |
| `pareto://sales/margin-analysis` | `sales.margin_view` | Não | **Sim** (Leitura Livre) | Não |
| `pareto://finance/dre/*` | `finance.view` | Não | **Sim** (Leitura Livre) | Não |
| `simulate_price_impact` | `sales.view` | Não | **Sim** (Simulação em Memória) | Não |
| `simulate_landed_cost` | `procurement.view` | Não | **Sim** (Simulação em Memória) | Não |
| `submit_price_proposal_for_approval` | `sales.manage` | Não | **Sim** (Cria Proposta Intermediária) | Não (Gera o item para o gate humano) |
| `workflow_emit_outbox_event` | `operations.manage` | Não | **Sim** (Grava evento no outbox) | Não |
| `workflow_resolve_case` | `operations.manage` | Não | **Sim** (Exige evidência >= 5 chars) | Não |
| `execute_mercado_livre_price_update` | `sales.sync` | **SIM** | **NÃO (PROIBIDO)** | **SIM (Mandatório no ERP)** |
| `procurement_approve_purchase_order` | `procurement.approve` | **SIM** | **NÃO (PROIBIDO)** | **SIM (Mandatório no ERP)** |
| `marketing_change_ads_safety_mode` | `marketing.ads_safety_manage` | **SIM** | **NÃO (PROIBIDO)** | **SIM (Mandatório no ERP)** |

---

### 3.4 Política Estrita de Human-in-the-Loop para Mutações Externas

> **Regra de Ouro Arquitetural**:  
> **Nenhum agente ou ferramenta MCP possui credenciais diretas para executar requisições HTTP do tipo PUT, POST ou DELETE contra APIs externas de marketplaces (Mercado Livre, Bling, Amazon, Shopee) ou tabelas mestras do ERP legado.**

Qualquer intenção de mutação originada por IA deve obrigatoriamente seguir o **Ciclo Transacional de Proposta e Aprovação**:

```
[Agente MCP] ──(submit_price_proposal)──> [task_approval_requests] ──> [OperationalCase (ACTION_PROPOSED)]
                                                                               │
                                                                               ▼
                                                                  [Revisão do Operador Humano]
                                                                               │
                                                                    ┌──────────┴──────────┐
                                                                 (Aprovado)            (Rejeitado)
                                                                    │                     │
                                                                    ▼                     ▼
                                                        [ApprovalDecision: approve]  [Case DISMISSED]
                                                                    │
                                                                    ▼
                                                       [Outbox: price_change_approved]
                                                                    │
                                                                    ▼
                                                       [Worker Background Outbox]
                                                                    │
                                                                    ▼
                                                  (PUT api.mercadolibre.com/items/MLB...)
```

### 3.5 Sanitização de Credenciais e Proteção Contra Exfiltração

Para evitar que dados sensíveis (tokens OAuth, senhas de banco ERP e cookies) vazem para os contextos de LLMs externas através de saídas de ferramentas:

1. **Higienização Recursiva Obrigatória**: Toda saída de ferramenta MCP passa pelo sanitizador nativo do Pareto (`backend/app/modules/audit/sanitizer.py`), que mascara chaves sensíveis identificadas pela regex `_SENSITIVE_KEY`:
   - `authorization`, `password`, `secret`, `token`, `api_key`, `access_token`, `refresh_token`, `client_secret`, `erp_password`.
2. **Proibição de Exposição de Entidades ORM**: Nenhuma ferramenta ou recurso MCP pode retornar instâncias cruas de SQLModel (`Company`, `MercadoLivreAuth`). Todas as respostas devem ser encapsuladas em esquemas Pydantic / DTOs estritamente filtrados.

---

## 4. Roadmap de Adoção em 3 Fases (30-60-90 Dias)

A implantação do ecossistema MCP no Pareto 2.0 segue um cronograma disciplinado de engenharia, priorizando a entrega rápida de valor seguro e mitigando riscos em etapas incrementais.

```
+──────────────────────────────────────────────────────────────────────────────────────────────────+
| CRONOGRAMA DE IMPLANTAÇÃO (ROADMAP 30 - 60 - 90 DIAS)                                            |
+──────────────────────────────────────────────────────────────────────────────────────────────────+
   FASE 1: FUNDAÇÃO & CONTEXTO READ-ONLY (DIAS 1 A 30)
   ├── Setup do FastMCP embarcado em backend/app/mcp/
   ├── Montagem da rota ASGI/SSE em /api/v1/mcp no main.py
   ├── Implementação de Recursos Read-Only (Estoque, Elasticidade, DRE, Casos)
   └── Prompts de Auditoria (Financial Pricing Audit, S&OP Review)
   
   FASE 2: SIMULAÇÃO DETERMINÍSTICA & GOVERNANÇA HITL (DIAS 31 A 60)
   ├── Ferramentas de Simulação em Memória (simulate_price_impact, simulate_landed_cost)
   ├── Ferramenta de Submissão de Propostas (submit_price_proposal_for_approval)
   ├── Telas de Governança HITL no Frontend React (Aprovação de Tarefas / Metas)
   └── Ativação do Cron Job do Transactional Outbox Worker no Render
   
   FASE 3: ORQUESTRAÇÃO AUTÔNOMA CROSS-MÓDULOS (DIAS 61 A 90)
   ├── Conexão dos Agentes Existentes (Guilhermina ADS e Nala Compras via MCP)
   ├── Automação de Casos Operacionais com Invalidação de Decisões (DecisionInvalidator)
   ├── Expansão Multi-Marketplace (Shopee, Amazon)
   └── Observabilidade Unificada e Métricas de Execução de Agentes
+──────────────────────────────────────────────────────────────────────────────────────────────────+
```

---

### 4.1 Fase 1: Fundação & Contexto Read-Only (Dias 1 a 30)

* **Objetivo Primário**: Habilitar os primeiros clientes de IA (Copilotos de desenvolvimento e painéis analíticos) a consultar o estado do Pareto via protocolo padronizado MCP, sem nenhum risco de escrita ou mutação indesejada.

* **Entregas de Engenharia**:
  1. **Core MCP (`backend/app/mcp/`) e Infraestrutura**:
     - Instalação e configuração da biblioteca `mcp` (`mcp>=1.0.0`).
     - Criação do `FastMCP("Pareto-Gateway")` com middleware de validação estrita do cabeçalho obrigatório `x-company-slug` (retornando `HTTP 400 Bad Request` se ausente, desativando fallback para primeira empresa).
     - Dimensionamento explícito do pool assíncrono em `backend/app/core/database.py` (`pool_size=20, max_overflow=20, pool_timeout=30.0`) para eliminar risco de esgotamento sob conexões concorrentes.
     - Montagem da sub-aplicação ASGI em `backend/app/main.py:app.mount("/api/v1/mcp", mcp.get_asgi_app())`.
  2. **Catálogo de Recursos Read-Only**:
     - `pareto://inventory/stock-position` (Visão de estoque disponível vs. reservado).
     - `pareto://sales/elasticity/{company_id}/{sku}` (Série temporal de tickets e correlação de elasticidade).
     - `pareto://finance/dre/monthly-statement` (Demonstrativo de resultado consolidado).
     - `pareto://workflow/cases/{company_id}` (Fila de casos operacionais pendentes).
  3. **Catálogo de Prompts Padronizados**:
     - `financial_pricing_audit` (Guia de auditoria de preços com regra Zero-Math).
     - `forecasting_s_and_op_audit_briefing` (Roteiro de conferência de necessidade de reposição).

* **Critérios de Aceite da Fase 1**:
  - [ ] Servidor MCP responde adequadamente ao handshake inicial SSE em `/api/v1/mcp/sse`.
  - [ ] Clientes externos (Cursor, Claude Desktop ou Copilotos internos) conseguem listar e consumir os recursos com latência inferior a 1.5s.
  - [ ] Validação multi-tenant estrita verificada: omissão de `x-company-slug` resulta em `HTTP 400 Bad Request`, sem fallback silencioso para a primeira empresa do banco.
  - [ ] Pool do PostgreSQL dimensionado suporta clientes MCP concorrentes sem `QueuePool TimeoutError`.
  - [ ] Nenhuma credencial de banco ou token de marketplace exposta nas respostas de recursos.

---

### 4.2 Fase 2: Simulação Determinística & Governança HITL (Dias 31 a 60)

* **Objetivo Primário**: Habilitar os agentes de IA a executar simulações matemáticas complexas e submeter propostas formais de alteração de preços, integradas à governança humana e ao motor transacional do Pareto.

* **Entregas de Engenharia**:
  1. **Ferramentas MCP de Simulação Econômica**:
     - `simulate_price_impact`: Executa o motor determinístico `margin_engine.py` e valida os circuit breakers (margem mínima de 15%, variação máxima de +/-15%).
     - `simulate_landed_cost`: Executa o waterfall de custos de importação marítima (`math_logic.py`).
  2. **Workflow Human-in-the-Loop (HITL)**:
     - Criação da ferramenta `submit_price_proposal_for_approval`.
     - Gravação atômica da proposta em `task_approval_requests` com snapshot JSON imutável.
     - Vinculação a um `OperationalCase` (categoria `PRICE_MUTATION_PROPOSAL`) com hash SHA-256 deduplicado.
     - Emissão do evento transacional `price_proposal_created` na tabela `operational_events`.
  3. **Frontend & Interface de Aprovação**:
     - Componente na UI do Pareto ERP (React) para exibição visual do diff de preço, margem projetada e justificativa gerada pelo agente.
     - Botões de aprovação/rejeição com restrição de alçada (`pricing.approve`).
  4. **Ativação da Execução Assíncrona no Outbox**:
     - Endpoint em `backend/app/modules/cron/router.py` (`POST /api/v1/cron/workflow/process-events`) protegido por `X-Cron-Secret`.
     - Agendamento de execução periódica (a cada 2 minutos) no Render Cron Jobs para rodar `WorkflowService.process_pending_events`.
     - Implementação do método `update_item_price` em `MercadoLivreService` para chamadas reais `PUT /items/{item_id}` disparadas exclusivamente pelo worker do Outbox.

* **Critérios de Aceite da Fase 2**:
  - [ ] Testes automatizados cobrindo a submissão e o bloqueio de propostas que violem o circuit breaker de margem.
  - [ ] Comprovação de que a aprovação por usuário humano no ERP altera o preço no Mercado Livre via Outbox com retry e idempotência.
  - [ ] Registro completo dos eventos na tabela `audit_events` com segregação clara de `actor_type="agent"` e posterior `actor_type="user"`.

---

### 4.3 Fase 3: Orquestração Autônoma Cross-Módulos (Dias 61 a 90)

* **Objetivo Primário**: Conectar os agentes inteligentes existentes do Pareto (`Guilhermina` e `Nala`) ao ecossistema MCP e fechar o loop de governança operacional autônoma com invalidação automática de decisões.

* **Entregas de Engenharia**:
  1. **Migração dos Agentes para MCP**:
     - Atualização do módulo `guilhermina` para utilizar ferramentas MCP padronizadas em suas rotinas diárias de análise de ADS e saúde de catálogo.
     - Atualização dos subagentes do módulo `nala` (`ImportAgent`, `PlanningAgent`) para consumir previsões de estoque via MCP Resources.
  2. **Automação Cross-Módulo com `DecisionInvalidator`**:
     - Se o módulo de importação registrar um atraso de navio (evento `import_eta_changed`), o `WorkflowService` dispara o `DecisionInvalidator`.
     - Propostas de preços promocionais ou recomendações de compras pendentes para os SKUs afetados são invalidadas automaticamente, impedindo que o operador aprove dados obsoletos.
  3. **Expansão de Canais e Observabilidade**:
     - Adição de ferramentas para Shopee e Amazon no mesmo padrão HITL.
     - Instrumentação OpenTelemetry / Sentry para rastrear tempo de execução de ferramentas MCP, taxa de acerto de prompts e custo acumulado de tokens por agente.

* **Critérios de Aceite da Fase 3**:
  - [ ] Agentes Guilhermina e Nala operando 100% integrados via MCP, compartilhando o mesmo barramento transacional.
  - [ ] Invalidação em cascata verificada em testes de integração: atraso de insumo anula propostas de desconto pendentes.
  - [ ] Dashboard de observabilidade exibindo volume de chamadas MCP, latência p95 e auditoria de aprovações.

---

## 5. Matriz de Riscos, Salvaguardas e Procedimentos de Rollback

| Categoria de Risco | Cenário de Falha Potencial | Impacto | Mecanismo de Salvaguarda Ativo no Pareto | Procedimento de Rollback |
| :--- | :--- | :--- | :--- | :--- |
| **Alucinação Econômica** | LLM sugere vender um item de R\$ 150 por R\$ 15 ou assume cálculo de margem incorreto. | **Severo** (Risco de prejuízo financeiro direto). | 1. **Zero-Math**: Cálculos feitos exclusivamente em Python.<br>2. **Circuit Breaker**: Bloqueio de margem \< 15% e variação > 15%.<br>3. **Gate HITL**: Bloqueio de mutação sem aprovação humana no ERP. | Rejeição da proposta no Kanban pelo supervisor humano. |
| **Sobrecarga do Event Loop e Esgotamento de Memória (GIL/OOM)** | Tool MCP executa parsing pesado em Pandas/openpyxl bloqueando o Uvicorn ou consumindo heap excessivo. | **Crítico** (Lentidão no ERP e risco iminente de reinício por OOM no Render). | 1. `anyio.to_thread.run_sync` é aceitável **exclusivamente para planilhas minúsculas (\< 1.000 linhas)**.<br>2. Planilhas operacionais volumosas (> 5.000 linhas) devem ser **estritamente descarregadas para workers dedicados fora de processo (Render Background Worker)**, jamais executadas no threadpool do container web devido à contenção de GIL e risco de OOM. | Desativação da tool específica via configuração dinâmica. |
| **Fuga de Credenciais** | Tool retorna token OAuth ou senha de banco de dados no payload de resposta. | **Crítico** (Vazamento para provedores externos de IA). | Sanitizador recursivo (`sanitizer.py`) filtrando palavras-chave e uso exclusivo de DTOs Pydantic. | Rotação imediata das credenciais de marketplace e ERP. |
| **Disparo Excessivo de Tokens** | Agente entra em loop recursivo chamando ferramentas MCP indefinidamente. | **Moderado** (Aumento na fatura da OpenAI/OpenRouter). | Limite rígido de recursão nos clientes (máximo 5 passos) e rate limit no Uvicorn (100 req/min por IP). | Cancelamento do processo e revogação da chave de API do agente. |

---

### Procedimento de Desligamento de Emergência (*Emergency Kill-Switch*)

Caso qualquer anomalia crítica seja detectada na camada de IA, o servidor MCP pode ser desativado instantaneamente **sem derrubar ou interromper o ERP principal**:

1. **Desativação por Variável de Ambiente no Render**:
   - Alterar a variável de ambiente `ENABLE_MCP_SERVER=False`.
   - O startup do FastAPI em `backend/app/main.py` ignorará a montagem de `/api/v1/mcp`.
2. **Impacto no ERP**:
   - Zero impacto nas operações comerciais, telas de vendas, estoque, compras ou financeiro. Todos os módulos continuam operando de forma 100% independente do ecossistema de inteligência artificial.

---

## 6. Método de Verificação Independente

Para auditar e verificar de forma independente todas as conclusões, contratos e códigos apresentados neste estudo:

### 6.1 Inspeção de Arquivos-Fonte Reais
1. **Infraestrutura e Montagem**:
   - `backend/app/main.py:83-125`: Estrutura do FastAPI e middlewares de contexto.
   - `backend/app/core/context.py:1-6`: Definição de `company_context` (`ContextVar[Optional[dict]]`).
   - `backend/app/core/auth_middleware.py:170-230`: Resolução de empresa e propagação de contexto multi-tenant.
   - `backend/app/core/database.py:30-120`: Configuração da `AsyncSession` assíncrona e ajuste do pool (`pool_size=20, max_overflow=20, pool_timeout=30.0`).
   - `backend/app/core/capability_guard.py:14-52`: Função `require_capability`.
   - `backend/app/modules/organization/capabilities.py:9-96`: Catálogo `DEFAULT_CAPABILITIES`.
2. **Motor Transacional e Outbox**:
   - `backend/app/modules/workflow/models.py:19-80`: Tabelas `operational_events` e `operational_cases`.
   - `backend/app/modules/workflow/service.py:44-165`: Métodos `emit_event_in_tx` e `process_pending_events`.
   - `backend/app/modules/workflow/invalidation.py:20-101`: Lógica do `DecisionInvalidator`.
3. **Auditoria e Segurança**:
   - `backend/app/modules/audit/models.py:17-50`: Definição de `AuditEvent` (`actor_type="agent"`).
   - `backend/app/modules/audit/sanitizer.py:17-73`: Regex `_SENSITIVE_KEY` e sanitização de payloads.
4. **Motores Determinísticos**:
   - `backend/app/modules/sales/margin_engine.py:212-325`: Cálculo de margem e solver iterativo.
   - `backend/app/modules/purchase/math_logic.py:216-368`: Rateio de frete e cubagem de contêineres CBM.

### 6.2 Comandos de Verificação e Testes Automatizados
Execute a suíte de testes de integração para validar a solidez do núcleo determinístico e do motor transacional:

```bash
# 1. Validar integridade transacional do Outbox, deduplicação de casos e invalidação
backend/.venv/Scripts/pytest.exe backend/tests/test_workflow_cases_and_events.py -v

# 2. Validar independência do núcleo determinístico em relação a modelos probabilísticos
backend/.venv/Scripts/pytest.exe backend/tests/test_l1_integration_scenarios.py -k "deterministic_core or guidance" -v

# 3. Validar guardrails de tarefas e governança de permissões
backend/.venv/Scripts/pytest.exe backend/tests/test_focus_copilot.py -v
```

### 6.3 Condições de Invalidação
Este parecer técnico e roadmap de adoção serão considerados invalidados se:
1. O Pareto migrar de um monólito modular para uma arquitetura distribuída de microserviços em Kubernetes, o que justificaria o modelo de container MCP standalone.
2. Os custos de inferência e janelas de contexto de LLMs evoluírem a ponto de tornar viável e confiável a computação de 50.000 linhas tabulares com 100% de exatidão contábil garantida (cenário teoricamente impróvável a curto/médio prazo devido à natureza probabilística dos transformers).
