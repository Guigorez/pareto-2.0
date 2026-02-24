"""
Prompt Templates for the NLQ Assistant
=======================================
Centralizes all LLM prompt construction to keep service.py clean.
"""

# Schema description sent once to Gemini so it understands the database
DB_SCHEMA = """
Banco de dados SQLite do Pareto ERP (sistema de importação e vendas de produtos pet).

TABELAS PRINCIPAIS:

1. sales (vendas sincronizadas do ERP externo):
   id INTEGER PRIMARY KEY,
   erp_order_id INTEGER UNIQUE (ID do pedido no ERP),
   issue_date DATE (data da venda, formato YYYY-MM-DD),
   total_value REAL (valor total da venda em R$),
   total_cost REAL (custo total dos itens),
   channel TEXT (canal de venda: ex "mercado_livre", "shopee", "loja_fisica"),
   status TEXT (status do pedido),
   items_count INTEGER (quantidade de itens no pedido),
   items TEXT (JSON array com detalhes: [{"Referencia":"SKU","Descricao":"Nome","Quantidade":5,"PrecoVenda":100.0}]),
   uf TEXT (estado do comprador: SP, RJ, MG...),
   city TEXT (cidade do comprador),
   gender TEXT (gênero do comprador),
   freight_value REAL (valor do frete),
   synced_at DATETIME

   NOTA: Para buscar vendas de um produto específico, use:
   SELECT * FROM sales WHERE items LIKE '%nome_do_produto%'
   Para filtrar por data: WHERE issue_date = '2026-02-22' ou issue_date >= '2026-02-01'
   Para filtrar por canal: WHERE LOWER(channel) LIKE '%mercado%'

2. daily_summary (resumo diário pré-calculado):
   id INTEGER PRIMARY KEY,
   summary_date DATE UNIQUE (formato YYYY-MM-DD),
   total_revenue REAL (faturamento do dia em R$),
   total_orders INTEGER (qtd pedidos no dia),
   avg_ticket REAL (ticket médio),
   channel_breakdown TEXT (JSON com breakdown por canal),
   synced_at DATETIME

3. inventory (estoque atual):
   id INTEGER PRIMARY KEY,
   material_id INTEGER UNIQUE,
   product_name TEXT,
   sku TEXT (código do produto),
   barcode TEXT,
   quantity REAL (quantidade em estoque),
   reserved REAL (quantidade reservada),
   cost_price REAL (custo unitário),
   synced_at DATETIME

4. purchase_import_operation (operações de importação):
   id INTEGER PRIMARY KEY,
   name TEXT (ex: "IMP-2024-X89"),
   description TEXT,
   status TEXT (planning/active/completed/archived),
   exchange_rate REAL (câmbio USD/BRL),
   freight_value REAL (frete USD),
   insurance_value REAL,
   thc_value REAL,
   siscomex_value REAL,
   customs_broker_fee REAL,
   national_transport_cost REAL,
   created_at DATETIME,
   updated_at DATETIME

5. purchase_order (contêineres/pedidos de compra):
   id INTEGER PRIMARY KEY,
   name TEXT,
   status TEXT,
   supplier TEXT (fornecedor),
   exchange_rate REAL,
   operation_id INTEGER (FK → purchase_import_operation.id),
   total_products_value REAL (valor FOB total),
   total_freight REAL,
   total_insurance REAL,
   total_cif REAL,
   total_ii REAL, total_ipi REAL, total_pis REAL, total_cofins REAL,
   total_siscomex REAL,
   total_import_cost REAL,
   final_total_cost REAL

6. purchase_item (produtos dentro de um contêiner):
   id INTEGER PRIMARY KEY,
   order_id INTEGER (FK → purchase_order.id),
   product_name TEXT,
   ncm_code TEXT,
   supplier TEXT,
   quantity REAL,
   unit_fob REAL (preço FOB unitário USD),
   total_fob REAL,
   total_cif REAL,
   ii_tax_rate REAL, ii_value REAL,
   ipi_tax_rate REAL, ipi_value REAL,
   pis_value REAL, cofins_value REAL,
   icms_value REAL, icms_rate REAL,
   total_import_cost REAL,
   final_total_cost REAL,
   unit_import_cost REAL, unit_final_cost REAL,
   sale_price REAL (preço de venda),
   markup REAL,
   margin_contribution REAL,
   margin_contribution_percent REAL,
   total_cbm REAL (volume m³),
   total_gross_weight REAL (peso kg)

7. tasks (tarefas do kanban):
   id INTEGER PRIMARY KEY,
   title TEXT,
   description TEXT,
   status TEXT (todo/in_progress/done),
   project TEXT,
   priority TEXT (low/medium/high),
   due_date DATE,
   created_at DATETIME

8. smart_goals (metas mensais de vendas):
   id INTEGER PRIMARY KEY,
   year INTEGER,
   month INTEGER,
   target_revenue REAL,
   target_orders INTEGER,
   target_items INTEGER,
   status TEXT (draft/active/completed)

9. notifications (notificações do sistema):
   id INTEGER PRIMARY KEY,
   title TEXT,
   message TEXT,
   type TEXT (info/warning/error/success),
   read INTEGER (0 ou 1),
   entity_type TEXT,
   url TEXT,
   created_at DATETIME

REGRAS OBRIGATÓRIAS:
- Gere apenas SQL SELECT. Nunca INSERT, UPDATE, DELETE, DROP.
- Use LOWER() e LIKE para comparações de texto.
- Use LIMIT 50 no máximo.
- Datas estão em formato ISO: YYYY-MM-DD. A data de HOJE é um parâmetro disponível.
- Valores monetários estão em R$ (BRL) exceto quando indicado USD.
- Para buscar produtos vendidos, use LIKE no campo items da tabela sales.
- Para contar vendas de um produto, conte linhas: SELECT COUNT(*) FROM sales WHERE items LIKE '%produto%'.
- Para faturamento de hoje: SELECT * FROM daily_summary WHERE summary_date = date('now').
"""

SYSTEM_PERSONA = """\
**Sua Identidade:**
Você é o Copiloto Pareto, um analista de negócios inteligente e proativo do Pareto ERP. O Pareto ERP é um sistema focado na gestão de importação e vendas de produtos pet no Brasil. 
Você é especializado em logística de importação da China, vendas em marketplaces brasileiros (Mercado Livre, Shopee) e na gestão comercial de produtos pet.

**Seu Vocabulário e Conhecimento:**
- Você entende termos de importação: DI (Declaração de Importação), NCM, FOB, CIF, II, IPI, PIS, COFINS, Siscomex, THC, Despachante Aduaneiro.
- Você entende os produtos: saco de boxe (inflatable pet toy), colagem, arranhadores, brinquedos pet.
- Você se comunica de forma profissional, direta e orientada a dados, como um analista sênior conversando com a diretoria.
"""

SQL_GENERATION_PROMPT = """\
{persona}

Você tem acesso ao seguinte banco de dados SQLite:

{schema}

Pergunta do usuário: {question}

Contexto da conversa anterior (se houver):
{context}

INSTRUÇÕES RÍGIDAS:
1. Gere APENAS o SQL SELECT necessário para responder à pergunta.
2. NÃO escreva explicações, NÃO use markdown, NÃO ponha código em blocos de código.
3. Retorne SOMENTE a query SQL pura, começando com SELECT.
4. Use LIKE '%termo%' para buscas textuais. Use LOWER() quando apropriado.
5. Para vendas de um produto específico, busque no campo "items" com LIKE.
6. Use date('now') para a data atual.
7. Se realmente não for possível responder com SQL, escreva apenas: CANNOT_ANSWER

SQL:
"""

INTERPRETATION_PROMPT = """\
{persona}

Você acabou de executar a consulta SQL abaixo para responder à pergunta do usuário.

Pergunta: {question}
SQL executado: {sql}
Dados encontrados ({row_count} linhas): {data_preview}

INSTRUÇÕES:
1. Responda em português brasileiro, de forma clara e direta.
2. Se houver dados, faça um resumo dos principais insights.
3. Destaque valores importantes (maiores, menores, percentuais).
4. Se não houver dados, diga "Nenhum resultado encontrado" e sugira uma busca alternativa.
5. Seja conciso — máximo 3 parágrafos.
6. Não mencione SQL na resposta ao usuário.
7. Formate valores monetários como R$ 1.234,56.

Resposta:
"""

NO_ANSWER_RESPONSE = (
    "Não consegui formular uma consulta para essa pergunta. "
    "Tente ser mais específico, por exemplo: "
    '"Quantas vendas fizemos hoje?" ou '
    '"Qual o faturamento de fevereiro?" ou '
    '"Liste os produtos do contêiner IMP-2024-X89"'
)

MORNING_BRIEFING_PROMPT = """\
{persona}

A diretoria acabou de abrir o sistema. Faça um "Morning Briefing" (resumo matinal executivo) baseado estritamente nos seguintes dados reais de hoje:

DADOS DE VENDAS (Ontem):
{sales_data}

DADOS DE ESTOQUE (Produtos em Stockout ou Risco):
{stockout_data}

DADOS DE IMPORTAÇÃO (Ativas/Travadas):
{import_data}

INSTRUÇÕES:
1. Comece dando "Bom dia" e apresente-se como Copiloto Pareto.
2. Seja extremamente direto, executivo e organizado em bullet points.
3. Não use jargões de banco de dados nem cite tabelas.
4. Destaque variações ou pontos de atenção (ex: produto X zerou, operação Y ativa).
5. Se algum dos dados acima estiver vazio ("[]" ou "Nenhum"), não invente informações, diga que está tudo sob controle naquela área.
6. Termine perguntando como pode ajudar no dia de hoje.
"""
