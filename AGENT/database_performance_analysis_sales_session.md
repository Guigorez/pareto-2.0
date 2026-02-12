# Análise de Performance: Real-Time vs Batch Processing

## Arquitetura Atual

```mermaid
graph LR
    Frontend["Frontend (Next.js)"] --> Backend["Backend (FastAPI)"]
    Backend --> SQLite["SQLite (App DB)"]
    Backend --> SQLServer["SQL Server (ERP)"]
    
    subgraph "Real-Time Queries"
        SQLServer
    end
```

### Queries Identificadas no ERP (SQL Server)

| Função | Tipo | Dados Retornados | Tempo Estimado |
|--------|------|------------------|----------------|
| `get_sales_by_period()` | Dashboard | Vendas agregadas | 500ms-2s |
| `get_product_performance()` | Pareto | Top produtos | 300ms-1s |
| `get_daily_sales_for_forecast()` | Forecast | Histórico completo | 2s-10s |
| `get_raw_sales_year()` | Sync | Ano inteiro detalhado | 5s-30s |
| `get_sales_summary_polars()` | Dashboard | Totais agregados | 200ms-500ms |
| `get_channel_breakdown_polars()` | Dashboard | Vendas por canal | 200ms-500ms |

---

## Comparativo: Real-Time vs Batch (4x/dia)

### Cenário Atual: Real-Time

| Métrica | Valor |
|---------|-------|
| **Latência por request** | 200ms - 10s |
| **Carga no SQL Server** | Alta (cada clique = query) |
| **Freshness dos dados** | 100% (tempo real) |
| **Custo de rede** | Alto (queries repetidas) |
| **Escalabilidade** | ⚠️ Limitada |

#### Problemas
1. **Gargalo de rede**: Cada request atravessa a LAN até o SQL Server
2. **Concorrência**: Múltiplos usuários = múltiplas conexões simultâneas
3. **Lock contention**: Queries pesadas podem bloquear o ERP
4. **Timeout risk**: Queries de forecast/sync podem falhar

---

### Cenário Proposto: Batch (4x/dia)

```mermaid
graph LR
    Scheduler["Scheduler (cron)"] --> SyncJob["Job de Sync"]
    SyncJob --> SQLServer["SQL Server"]
    SyncJob --> Cache["Cache Local (SQLite/Postgres)"]
    
    Frontend["Frontend"] --> Backend["Backend"]
    Backend --> Cache
```

| Métrica | Valor |
|---------|-------|
| **Latência por request** | 5ms - 50ms ⚡ |
| **Carga no SQL Server** | Baixa (4 conexões/dia) |
| **Freshness dos dados** | 6h (máximo) |
| **Custo de rede** | Mínimo |
| **Escalabilidade** | ✅ Alta |

#### Ganhos Estimados

| Aspecto | Real-Time | Batch (4x/dia) | Melhoria |
|---------|-----------|----------------|----------|
| Latência dashboard | 500ms | 20ms | **25x** ⚡ |
| Latência forecast | 5s | 100ms | **50x** ⚡ |
| Queries/dia p/ SQL Server | ~1000+ | 4 | **250x** ↓ |
| Conexões simultâneas | 10+ | 1 | **10x** ↓ |

---

## Impacto no PostgreSQL (Produção)

### Arquitetura Futura

```mermaid
graph TD
    Frontend["Frontend (Vercel)"] --> Backend["Backend (Cloud Run)"]
    Backend --> Postgres["PostgreSQL (Supabase/Neon)"]
    
    subgraph "Sync Engine"
        Scheduler["Cloud Scheduler"] --> SyncService["Sync Service"]
        SyncService --> VPN["VPN Tunnel"]
        VPN --> SQLServer["SQL Server (On-Prem)"]
        SyncService --> Postgres
    end
```

### Considerações PostgreSQL

| Aspecto | SQLite (Dev) | PostgreSQL (Prod) |
|---------|--------------|-------------------|
| **Conexões** | 1 (file lock) | 100+ (pool) ✅ |
| **Concorrência** | Limitada | MVCC ✅ |
| **Índices** | B-tree | B-tree + GIN + GiST ✅ |
| **Full-text search** | Não | Sim ✅ |
| **Particionamento** | Não | Sim ✅ |

### Recomendações para PostgreSQL

1. **Índices Compostos**
```sql
CREATE INDEX idx_sales_date_channel ON sales(issue_date, channel);
CREATE INDEX idx_sales_status ON sales(status) WHERE status != 'Cancelado';
```

2. **Particionamento por Data**
```sql
CREATE TABLE sales (
    id SERIAL,
    issue_date DATE,
    ...
) PARTITION BY RANGE (issue_date);

CREATE TABLE sales_2024 PARTITION OF sales
    FOR VALUES FROM ('2024-01-01') TO ('2025-01-01');
```

3. **Connection Pooling**
```
# Usar PgBouncer ou Supabase pooler
# Max connections: 25 (evitar exaustão)
```

---

## Recomendação Final

### ✅ Implementar Batch Processing

| Horário | Sincronização |
|---------|---------------|
| 06:00 | Full sync (dia anterior) |
| 12:00 | Delta sync (manhã) |
| 18:00 | Delta sync (tarde) |
| 23:00 | Full sync (dia completo) |

### Ganho Total Esperado

| Métrica | Antes | Depois |
|---------|-------|--------|
| **Latência média** | 800ms | 30ms |
| **Carga SQL Server** | Alta | Mínima |
| **Confiabilidade** | Depende rede | Resiliente |
| **UX** | Lento | Instantâneo |

> ⚠️ **Trade-off**: Dados com até 6h de atraso. Para operações críticas (estoque, pedidos), manter query real-time específica.
