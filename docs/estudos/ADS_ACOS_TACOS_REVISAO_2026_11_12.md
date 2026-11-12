# ACOS e TACOS — pesquisa e revisão da página Marketing

Data: 12/11/2026, America/Sao_Paulo. Checkout observado: `05cf72e`, com alterações locais preexistentes, inclusive em ADS e Marketing. A análise considera os arquivos presentes no checkout, não apenas o conteúdo de HEAD. Escopo solicitado: estudar as métricas e verificar a lógica; nenhuma alteração de aplicação, publicação ou acesso a dados produtivos.

## Parecer

**A implementação está parcialmente correta.** Os cartões principais usam as fórmulas esperadas, mas a grade usa outra definição de receita para ACOS. Há também duplicação de receita em um cenário de variações, divergência no tratamento de cancelamentos e perda de receita ao consolidar percentuais. Portanto, não há consistência suficiente para tratar todos os números da página como equivalentes ou usá-los indistintamente para decisões de orçamento.

## Definições e cuidados de interpretação

| Indicador | Fórmula | Pergunta respondida |
|---|---|---|
| ACOS | gasto efetivo em anúncios / receita atribuída aos anúncios × 100 | Quanto da receita atribuída foi consumido pela publicidade? |
| TACOS | gasto efetivo em anúncios / receita total do escopo × 100 | Qual o peso da publicidade sobre todas as vendas desse escopo? |
| ROAS | receita atribuída / gasto efetivo em anúncios | Quantos reais atribuídos foram reportados por real investido? |

A definição de ACOS e a relação com ROAS constam no [guia oficial da Amazon Ads](https://advertising.amazon.com/library/guides/acos-advertising-cost-of-sales). A definição de TACOS é confirmada no [guia oficial de mensuração da Amazon Ads](https://advertising.amazon.com/en-ca/library/guides/frontlist-advertising-guide/). Orçamento planejado não substitui gasto realizado no numerador.

Exemplo aritmético: gasto de R$ 100, receita atribuída de R$ 800 e receita total de R$ 2.000 resultam em ACOS de 12,5%, TACOS de 5% e ROAS de 8.

A Amazon esclarece que não existe um ACOS ideal universal: a interpretação depende da margem e do objetivo. ACOS isolado não comprova lucro. Para um ponto de equilíbrio calculado internamente, é necessário definir quais custos entram na margem anterior à publicidade e usar uma base de receita compatível. Não adotar 5%, 8% ou qualquer outro teto como política aprovada por inferência da pesquisa. [Fonte oficial](https://advertising.amazon.com/library/guides/acos-advertising-cost-of-sales).

### Particularidades atuais da Shopee

- Receita geral atribuída pode incluir outros produtos comprados após a interação com o anúncio. Receita direta se restringe ao produto anunciado. Ambas precisam de identificação explícita. [Métricas gerais e diretas](https://ads.shopee.com.br/learn/faq/111/1493).
- A documentação atual distingue GMV e ACOS de pedidos realizados, pagos e confirmados. Realizados podem incluir pedidos não pagos; pagos podem incluir cancelamentos/devoluções posteriores. Esses estados não significam receita financeira líquida conciliada. [Resultados da campanha](https://ads.shopee.com.br/learn/faq/336/1561).
- No GMV Max de produto, a Shopee documenta atribuição por clique em até sete dias e por visualização em até um dia. A receita atribuída não precisa coincidir com o faturamento emitido no ERP no mesmo dia. [Atribuição do GMV Max](https://ads.shopee.com.br/learn/faq/329/2205).

Consequência técnica: não se pode recuperar atribuição financeira exata apenas multiplicando a receita do ERP pela proporção de unidades/pedidos de Ads. Tampouco se pode concluir que toda a receita veio de publicidade apenas porque as contagens de Ads e ERP coincidiram. Essas são inferências, não vínculos entre pedidos.

### Contrato necessário para comparar resultados

Cada cálculo deveria identificar empresa, canal/loja, conjunto de SKUs, moeda, período e critério de data, tipo de receita atribuída, estado dos pedidos, fonte e atualização. Consolidar usando `soma(gastos) / soma(receitas)`, sem duplicar as receitas do escopo; arredondar apenas a apresentação. Gasto zero com receita positiva produz 0%; denominador zero torna a razão indefinida. Ausência de importação deve ser distinguida de zero confirmado.

TACOS da operação inteira e TACOS de um produto são recortes válidos, mas diferentes. Usar só gastos Shopee sobre vendas de todos os canais mede um peso parcial no faturamento da empresa; não representa o TACOS exclusivo da Shopee. A relação TACOS ≤ ACOS só é uma consequência aritmética quando ambos usam gasto idêntico e a receita atribuída é subconjunto da receita total comparável; não é validação universal entre relatórios de datas/atribuições diferentes.

## Caminho efetivamente usado pela página

1. [Página Marketing](../../frontend/src/app/marketing/page.tsx): `useAdsRangeGrid` carrega a grade; a função local `calculateMarketingKpis` soma os dados diários do período. O cartão ACOS usa `day.revenue`; TACOS usa receita externa de `/sales/dashboard`.
2. [Hook de ADS](../../frontend/src/hooks/use-ads.ts): consulta `/ads/spend/weekly-grid/range`.
3. [AdsService](../../backend/app/modules/sales/ads_service.py): `get_weekly_grid_range` chama `get_weekly_grid`, que calcula os índices diários e semanais.
4. [AdsWeeklyPlanner](../../frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx): agrupa as linhas e entrega os índices ao [AdsTableAstryx](../../frontend/src/components/modules/sales/AdsTableAstryx.tsx). O detalhe diário ativo é [ProductRowExpanded](../../frontend/src/components/modules/sales/ProductRow.tsx).

O cartão principal não consulta `/ads/dashboard` para esses índices. Esse endpoint foi usado nas reproduções apenas para evidenciar a divergência entre os cálculos do backend; a função real da página também foi executada separadamente.

## Problemas confirmados no caminho atual

### F01 — Alta: ACOS da grade usa estimativa, embora a receita atribuída esteja disponível

**Evidência:** `ads_service.py:1016–1026` calcula `day_ads_revenue` a partir da receita ERP e da proporção de unidades/pedidos. `:1058–1075` aplica ainda uma redistribuição semanal chamada spillover. A receita importada permanece disponível em `m["revenue"]` e é retornada em `day.revenue`, mas não é usada no ACOS da grade.

Já `marketing/page.tsx:141–153` usa essa receita importada no cartão. `AdsWeeklyPlanner.tsx:189` apresenta o índice semanal da grade; `ProductRow.tsx:509` apresenta o diário. Não se trata apenas de dois nomes para a mesma métrica.

**Reprodução com o serviço real em SQLite em memória:** gasto R$ 100; receita atribuída R$ 800; receita ERP R$ 1.000; dez unidades ERP; duas unidades Ads. A grade estima receita atribuída de R$ 200 e retorna **ACOS 50%**. O dashboard ADS retorna **12,5%**. A função real da página também retorna **12,5%**.

**Recomendação:** calcular o ACOS reportado a partir da receita atribuída correspondente ao relatório. Se uma estimativa continuar necessária, expô-la com outro nome e proveniência, sem substituir o indicador reportado. A redistribuição semanal atual não comprova atribuição nem concilia pedidos.

### F02 — Alta: variações da mesma campanha podem duplicar a receita do denominador

**Evidência:** `ads_service.py:794–854` mantém linhas de CAMPANHA por SKU, mas cada linha pode herdar todos os membros do mesmo grupo de produto. `:1012–1014` soma a receita de todos esses membros para cada linha. Depois, `AdsWeeklyPlanner.tsx:95–127` reúne as linhas e soma as receitas reconstruídas dos índices.

**Reprodução com o serviço real:** A e B pertencem ao mesmo grupo de variações; há uma linha de campanha para cada SKU; cada um vende R$ 1.000 e gasta R$ 100. As duas linhas recebem `member_skus=[A,B]`, cada uma calcula sua razão sobre R$ 2.000. Ao reuni-las, a expressão do frontend reconstrói **R$ 4.000** e resulta em **TACOS 5%**, quando R$ 200 / R$ 2.000 = **10%** para o grupo.

**Recomendação:** agregar o gasto ao mesmo nível da receita, computando a união dos SKUs uma única vez por canal/período. Não somar denominadores de grupos sobrepostos.

### F03 — Alta: cancelamentos melhoram artificialmente o TACOS da grade em relação à base válida

**Evidência:** a consulta de vendas em `ads_service.py:879–887` não filtra status. `get_dashboard` também soma vendas sem esse filtro. Por outro lado, `/sales/dashboard`, usado pelo cartão, passa por `AnalyticsService.get_sales_by_period`, cujo filtro em `analytics_service.py:347` exclui cancelados, reembolsados e outros estados inválidos.

**Reprodução com o serviço real:** gasto R$ 100 e venda válida R$ 1.000 produzem TACOS 10% na grade. Acrescentar uma venda de R$ 1.000 com status `CANCELLED` reduz o TACOS da grade para **5%**; a consulta oficial de vendas válidas continua em **R$ 1.000**.

**Recomendação:** compartilhar o filtro/contrato de receita entre os consumidores. Indicadores brutos e válidos podem coexistir, desde que tenham nomes e bases explícitos. A receita publicitária importada também deve preservar seu estado; a documentação da Shopee não permite presumir que GMV pago seja líquido de cancelamentos.

### F04 — Média: reconstruir receita usando percentuais descarta vendas com gasto zero

**Evidência:** `AdsWeeklyPlanner.tsx:98–99` reconstrói receita como `gasto / percentual` apenas quando o percentual é maior que zero. Isso também aparece nos totais e nas exportações. O serviço já arredonda os índices para uma casa decimal.

**Reprodução da expressão de agregação:** canal A: gasto R$ 100, receita R$ 1.000, TACOS 10%; canal B: gasto zero, receita R$ 1.000, TACOS 0%. Se ambos integram o grupo consultado, a receita de B desaparece e o agrupamento mostra **10%**, em vez de **5%**. Percentuais arredondados para 0,0% apresentam o mesmo risco de descarte; demais arredondamentos distorcem a recuperação dos valores.

**Recomendação:** retornar as bases monetárias explícitas da grade e somá-las antes de dividir. Primeiro resolver F02 para que essas bases sejam disjuntas ou deduplicadas.

### F05 — Média: importador não identifica inequivocamente qual GMV foi escolhido

**Evidência:** `ads_upload_service.py:295–336` escolhe a primeira coluna compatível com receita/GMV/vendas, priorizando nomes com “diret”. Não há escolha explícita entre realizado/pago/confirmado nessa função. `AdSpend.revenue` armazena um número genérico.

**Reprodução de `_parse_row_metrics`:** com despesas R$ 100 e as colunas `Placed GMV=1000`, `Paid GMV=600`, a função seleciona R$ 1.000. Inverter a ordem das mesmas colunas seleciona R$ 600. Isso corresponde a ACOS 10% ou 16,67% para os mesmos valores disponíveis no arquivo. É uma reprodução sintética do parser; não comprova que um arquivo produtivo contenha exatamente esses cabeçalhos.

**Recomendação:** mapear explicitamente a família de métricas do relatório e guardar sua identificação. Receita direta e geral precisam ser rotuladas corretamente; não presumir que todo `revenue` seja sempre receita direta apenas por ter vindo da plataforma.

## O que está correto e limites da cobertura

- O cartão ACOS soma gasto e receita reportada dentro das datas, depois divide. Não faz média simples dos percentuais diários.
- O cartão TACOS usa o faturamento de vendas consultado para o mesmo intervalo de datas solicitado. A validação de comparabilidade, porém, é apenas “valor numérico positivo”; não comprova cobertura completa de gastos, sincronização ou igualdade de escopo.
- Os cartões mostram indisponibilidade quando o denominador está ausente ou zerado. Isso evita apresentar uma divisão indefinida como eficiência de 0%.
- O detalhe diário ativo em `ProductRowExpanded` também preserva `null` na apresentação. O fallback de `getAcosDisplay` para “0%” com gasto e nenhum pedido aparece em helpers/exportação e em código auxiliar; não foi atribuído incorretamente ao detalhe diário ativo.
- [marketing-metrics.test.ts](../../frontend/src/components/modules/marketing/__tests__/marketing-metrics.test.ts) testa quatro casos de um módulo separado, [marketing-metrics.ts](../../frontend/src/components/modules/marketing/marketing-metrics.ts). A página mantém sua própria função e não importa esse módulo. Os testes aprovados não impedem divergência futura da implementação realmente usada.

## Outros caminhos encontrados, sem atribuir uso à tela atual

- `AdsService.get_by_product`, em `ads_service.py:685–686`, usa receita ERP total para os campos ROAS e ACOS. Essa razão chamada ACOS corresponde a um peso de Ads sobre vendas totais, não à definição de ACOS reportado. Não é a fonte dos cartões atuais.
- `ads_service.py:1091–1095` calcula `weekly_real_margin` subtraindo TACOS de uma **meta** de margem. Isso não comprova margem realizada; a validade depende da definição da meta e das bases de custo. O contexto legado de IA consome esse campo como margem.
- O prompt legado em `ads_agent/system_prompt.py:29–32` fixa ACOS 5% e TACOS 3%; `GuilherminaExecutiveInsights.tsx:56–63` usa limites diferentes. Esses consumidores não estão montados diretamente na página Marketing atual. A pendência de política já aparece em Q02 no baseline; não foi resolvida ou aprovada nesta revisão.
- O prompt também infere tração orgânica de “ACOS ruim/TACOS excelente”. Esses dois percentuais isolados não demonstram crescimento nem causalidade. Uma avaliação de crescimento exige série comparável e contexto.

## Verificações realizadas

| Verificação | Resultado |
|---|---|
| Backend: `.venv/Scripts/python.exe -m pytest tests/test_ads_service.py tests/test_ads_upload_service.py tests/test_shopee_ads_reconciliation_and_preview.py -q` | **30 aprovados**, 2,84 s |
| Frontend: `npm.cmd test -- src/components/modules/marketing/__tests__/marketing-metrics.test.ts` | **4 aprovados** |
| Serviço real com SQLite em memória, modelos reais e fixtures sintéticas | Confirmados F01, F02 e F03 |
| Extração AST e execução da função real da página, via TypeScript/Node | Confirmados ACOS 12,5%, TACOS 10% no caso de F01 e ausência de importação do módulo testado |
| Expressão de agregação do frontend com canal de gasto zero | Confirmado F04 |
| Execução real de `_parse_row_metrics` com ordem invertida de colunas | Confirmado F05 |

Nas reproduções do serviço, apenas consultas de metas/configurações/custos irrelevantes para as razões foram substituídas; vendas e anúncios foram gravados em bancos SQLite em memória. A primeira tentativa do harness falhou por referência de modelo não importado (`marketplace_sales_uploads`); após importar o modelo, as reproduções concluíram com asserções aprovadas. Nenhum banco do workspace ou de produção foi usado.

Os testes existentes verificam parte do comportamento atual; alguns testam explicitamente a estimativa e a redistribuição semanal, portanto seu sucesso não certifica que elas representem atribuição oficial.

**Não executados:** comparação com exportação real da conta, reconciliação pedido a pedido, inspeção no navegador, homologação em staging/produção e suíte completa. Não foram necessários build/lint de aplicação porque nenhum código foi alterado. A magnitude e frequência dos efeitos em produção permanecem não medidas.

## Ordem recomendada de correção

1. Definir e expor as bases: receita atribuída reportada, receita total válida/bruta, família de métricas Shopee e escopo. Preservar importação ausente como estado distinto de zero.
2. Unificar ACOS reportado entre cartão, grade e consumidores; remover a substituição silenciosa por atribuição estimada.
3. Deduplicar receita de grupos/variações e compartilhar o critério de vendas válidas.
4. Transportar valores monetários explícitos para agregações; arredondar somente a apresentação.
5. Fazer os testes exercitarem a função usada pela página e o serviço integrado com os cenários acima.
6. Validar com relatório real e dados ERP comparáveis antes de homologar os resultados. Políticas de teto e recomendações automáticas exigem decisão própria, não derivam das fórmulas.

Arquivo criado nesta entrega: este relatório. Aplicação e centro de operações preservados. Pendências: correções e validação com dados reais, sem implementação autorizada por inferência desta análise.

## Correções solicitadas e implementadas em 12/11/2026

Após o diagnóstico, Matheus autorizou as correções e reforçou a preservação dos grupos 127 V/220 V. O registro acima descreve o estado anterior à implementação.

- `ads_service.py`: ACOS diário/semanal usa receita reportada, sem estimativa ou redistribuição de atribuição. TACOS usa vendas válidas; cancelamentos e reembolsos seguem o filtro compartilhado de Vendas. As variações do mesmo produto são consolidadas dentro da campanha/canal, preservando produtos diferentes da campanha geral. Pedidos com as duas voltagens são contados uma vez; unidades e receitas de ambos os SKUs são somadas. Aliases de marketplace usam a normalização existente.
- A escrita mantém o SKU de origem, evitando que uma entrada de 220 V sobrescreva 127 V. A exclusão de um produto consolidado não exclui os outros produtos de uma campanha compartilhada. A resposta da grade conserva as fontes diárias por SKU e as bases monetárias explícitas (`total_sales_revenue`, `weekly_total_sales_revenue`). Não houve migração ou alteração de dados existentes.
- `ads_upload_service.py`: receita direta zero é preservada independentemente da ordem das colunas. Relatórios que misturam bases de pedidos realizados/pagos/confirmados ou colunas conflitantes são rejeitados com mensagem explícita; não foi escolhida uma nova política comercial para resolver essa ambiguidade.
- `marketing-metrics.ts` e página Marketing: a página passa a usar a função compartilhada testada; não reconstrói receitas a partir de percentuais. A receita do período de comparação é consultada com as datas efetivas desse período.
- `ads-utils.ts`, `AdsWeeklyPlanner.tsx` e `use-ads.ts`: agregações e exportação usam os valores monetários, incluindo receitas com gasto zero. Índices indisponíveis permanecem indisponíveis. Uma edição de SKU aguarda a atualização autoritativa da grade, sem substituir provisoriamente o total consolidado pelo valor de uma única voltagem.
- `AdsDailySourceEditor.tsx`: editor isolado para as fontes por SKU. O ponto de integração no `ProductRow.tsx` foi mantido pequeno porque Matheus confirmou edição paralela do layout nesse arquivo. Os pedidos totais derivados do ERP são apresentados como leitura.

Verificações desta implementação: **54 testes de backend aprovados**, abrangendo regressões, serviço ADS, importação/conciliação Shopee, catálogo e contrato de orientação; **10 testes de frontend aprovados**; `typecheck` aprovado; Ruff aprovado. ESLint dos arquivos afetados concluiu com **zero erros e 23 avisos**, usando `--pass-on-unpruned-suppressions` para preservar o arquivo de supressões já alterado no checkout. O harness do exportador real gerou e reabriu o XLSX, confirmando ACOS 10% e TACOS 5% com um canal de gasto zero. O harness do editor real confirmou que editar 220 V envia apenas esse SKU e preserva a identidade do grupo e a fonte 127 V. `git diff --check` aprovado nos arquivos alterados.

Limites preservados: o campo histórico de receita importada continua sem metadados completos de atribuição/estado; não houve reimportação ou recuperação de valores antigos eventualmente sobrescritos. Os caminhos legados de snapshots, `get_by_product` e políticas de IA descritos acima não foram reformulados nesta correção da página. Sem publicação, migração, validação produtiva ou homologação com exportação real da conta. O centro de operações não foi editado.
