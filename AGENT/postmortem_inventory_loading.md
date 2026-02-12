# Postmortem: Carregamento Infinito e Crash do Backend

Este documento resume a investigação e resoluções aplicadas ao longo deste fluxo de trabalho (debug).

## 1. Problema de Performance (Carregamento Infinito) ⏳

**Sintoma**: Ao acessar a página de Estoque/Analytics, o sistema travava em "Carregando estoque..." por mais de 30 segundos (loading infinito).

**Causa Raiz**:
- O sistema estava tentando carregar as vendas dos últimos 30 dias para calcular a "velocidade de giro" de cada produto.
- O volume de vendas (aprox. **14.000 registros**) era muito grande para o modo padrão do ORM (SQLModel/Pydantic).
- O backend tentava criar 14.000 objetos `Sale` (modelo Python) em memória, o que é um processo muito lento (síncrono e CPU-bound). Isso causava timeout na requisição.

**Solução (Otimização)**:
- Criei uma função nova `get_raw_sales_data` em `analytics_service.py`.
- Em vez de usar o ORM pesado, essa função executa **SQL Puro** (`SELECT issue_date, items FROM sales...`).
- O retorno é uma lista simples de tuplas (muito leve), ignorando a criação de objetos complexos.
- **Resultado**: O tempo de busca caiu de >30s (timeout) para **~0.28s**. ⚡

---

## 2. Problema de Estabilidade (Erro 500 / Crash) 💥

**Sintoma**: Após aplicar a otimização acima e reiniciar o servidor, o sistema parou de responder, retornando erro `CONNECTION_REFUSED` ou `500 INTERNAL SERVER ERROR`.

**Causa Raiz**:
- Ao implementar a função de SQL Puro (`text(...)`), esqueci de adicionar a linha de importação no topo do arquivo.
- O erro técnico era: `NameError: name 'text' is not defined`.
- Como o erro acontecia durante a execução da rota, o servidor travava ou reiniciava com falha.

**Solução (Correção de Bug)**:
- Adicionei a linha `from sqlalchemy import text` no arquivo `backend/app/modules/sales/analytics_service.py`.

---

## Status Atual ✅

- **Performance**: O carregamento agora é instantâneo (sub-segundo), mesmo com 14k+ vendas.
- **Estabilidade**: O servidor está rodando (PID confirmado) e respondendo corretamente.
- **Dados**: Nenhuma perda de dados ocorreu; o problema era apenas na camada de leitura/processamento.
