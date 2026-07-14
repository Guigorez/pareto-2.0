# Análise da Página de Marketplaces e Backend

O funcionamento da página de **Marketplaces** (`/financeiro/marketplaces`) tem como objetivo principal fazer a **Auditoria e Consolidação** das planilhas de repasse dos marketplaces em relação às vendas registradas no ERP.

Abaixo está um resumo documentado de como a mecânica funciona de ponta a ponta e os pontos críticos de melhoria identificados no backend.

## ⚙️ Mecânica da Página

1. **Upload e Validação:**
   - O usuário arrasta uma planilha (Excel ou CSV) de um marketplace (Shopee, Mercado Livre, Amazon, etc.) para a área de upload.
   - O frontend envia esse arquivo para o backend via `POST /upload/auto`.
   - O backend tenta descobrir automaticamente de qual marketplace é a planilha lendo e concatenando o cabeçalho.
   - A planilha é lida em memória e os dados de faturamento, frete e comissões são processados. Ocorre também uma separação automática de produtos (AnimoShop vs Novoon) baseada em Expressões Regulares (Regex) nos nomes dos itens.

2. **Auditoria e Visualização:**
   - Ao finalizar o upload, o sistema aciona o endpoint `GET /uploads/{id}/consolidation-preview`.
   - O backend carrega todas as vendas do ERP no período da planilha (com uma margem elástica de +/- 45 dias) e executa o cruzamento de IDs.
   - A interface mostra o resultado nas abas:
     - **Auditoria de Planilha:** Espelho dos dados que vieram no arquivo.
     - **Divergências de ERP:** Pedidos que deram match no ID, mas cujos valores de comissão/frete diferem do estimado no sistema.
     - **Lacunas Identificadas:** Pedidos que constam na planilha mas não no ERP (Faltou no ERP) e pedidos que estão no ERP mas não vieram na planilha (Fantasma ERP).

3. **Consolidação Final:**
   - O usuário revisa e aciona "Confirmar Consolidação" (`POST /consolidation-confirm`).
   - O backend atualiza os registros do ERP, gravando o custo de frete e comissão reais.

4. **Visão Gerencial:**
   - A aba "Resumo Gerencial" consome `GET /summary` para montar os cards de lucratividade real (receita - frete - comissão) de cada marketplace.

---

## 🚨 Pontos de Atenção no Backend (Por que está "ruim"?)

Analisando o código do `MarketplaceService` (`backend/app/modules/finance/marketplace/services.py`), foram identificados os seguintes gargalos arquiteturais e de performance:

1. **Gargalo de Memória (Pandas):** 
   - O upload processa o arquivo inteiro na memória RAM com Pandas. Arquivos extensos podem estourar a memória (OOM - Out of Memory) da aplicação.
   
2. **Inserção Lenta no Banco de Dados:** 
   - O método `process_upload` utiliza um laço `for` linha a linha (`for _, row in df.iterrows():`) executando um `session.add(rec)` a cada iteração. 
   - A falta de um `bulk_insert_mappings` ou processamento em lotes atrasa massivamente a gravação.

3. **Lógica de Detecção Frágil:** 
   - A detecção automática (`detect_marketplace`) carrega e concatena as 15 primeiras linhas de todos os registros e colunas, fazendo uma busca simples com `in` (ex: `if "pedido site mm" in all_text`). É instável e pouco escalável para mudanças de leiaute.

4. **Regras de Negócio Hardcoded:** 
   - A lógica de rateio ("Novoon vs AnimoShop") está chumbada no meio do código com regex: `NOVOON_AIRFRYER_REGEX`, `NOVOON_MIXER_REGEX`.
   - Se novos produtos precisarem de regras similares, o código principal do serviço precisará ser alterado continuamente.

5. **Preview de Consolidação Lento (O(n*m)):** 
   - A função `get_consolidation_preview` extrai milhares de entidades de `Sale` do banco de dados para a memória da aplicação (`list(sales_result.scalars().all())`) apenas para fazer matches em dicionários Python.
   - Esse tipo de join deveria ser feito inteiramente no PostgreSQL.

## 🛠️ Sugestões de Refatoração Futura

1. **Performance:** Trocar o laço por `bulk_insert`, aliviar o parse inicial do Pandas com bibliotecas de stream (se possível, dependendo do Excel/CSV), e delegar os cruzamentos para queries SQL nativas.
2. **Arquitetura:** Usar _Background Tasks_ (Celery/FastAPI BackgroundTasks) para o processamento de planilhas. Isolar as lógicas das lojas/marcas em arquivos de configuração estática ou tabelas no banco de dados, ao invés de regex no Python.
