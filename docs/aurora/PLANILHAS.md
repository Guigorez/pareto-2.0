# Arquivos e importações · primeira revisão de uso

Preservar os banners, a tipografia, os gráficos e a hierarquia de cores. A área de dados cresce no momento da conferência. A ação inicial continua visível junto ao período e ao canal. O botão “Usar exemplo” só pertence à demonstração. Nunca confundir um envio ao servidor com leitura local.

## 01 · Como a mesa se comporta
**Entrada** · Em cada módulo, o botão descreve o resultado. “Importar gastos”, “Gerar etiquetas”, “Conferir extrato” ou “Puxar do S&OP”. Oferecer teclado e seletor de arquivos além do arraste. Mostrar empresa, fonte e competência antes de transmitir. Se mais de uma origem for compatível, exigir escolha. Abertura pela busca usa o mesmo fluxo.

**Conferência** · A tabela ocupa a largura útil. Recolher o banner e o chat temporariamente, com acesso para reabrir ambos. Congelar cabeçalho e identificador. Mostrar número da linha de origem quando disponível, valor anterior, proposto, diferença, motivo e ação. Selecionar “Só pendências”, ir à próxima por teclado e manter filtros, rolagem e rascunho ao abrir a ficha do SKU. O rodapé informa a unidade da seleção, as consequências e quem pode confirmar. Preservar texto como texto em códigos com zeros à esquerda.

**Saída** · Distinguir leitura, envio, arquivo já armazenado, prévia, aplicação e resultado. Mostrar contagens devolvidas pelo servidor, histórico e ligação ao registro afetado. Se a conexão cair após confirmar, consultar o estado antes de reenviar. Sem identificador ou consulta confiável, mostrar “Resultado ainda não confirmado”. Retentar só quando seguro. Não prometer desfazer sem suporte do domínio.

## 02 · Shopee Ads
**Hoje** · O seletor admite CSV e XLSX. O fluxo tem prévia, data, correspondência de produtos, comparação com gastos existentes e resolução de colisões. A confirmação utiliza o token da prévia. Os modos de atualização, mesclagem e substituição dependem do retorno e das validações do serviço. O Aurora atual oferece apenas relatório de exemplo.

**Mudança mínima** · Abrir a mesa a partir de Campanhas. Para cada SKU, comparar o manual, o importado e o resultado da opção disponível. Exibir arquivos de múltiplos dias, datas inválidas e produtos sem vínculo com o diagnóstico da fonte. Dar ação de corrigir ou copiar IDs, recalcular a prévia e voltar à mesma exceção. Nunca aplicar uma opção diferente da confirmada.

**Ensaio** · Alterar um gasto manual em outra aba entre prévia e confirmação. Exigir nova comparação antes de aceitar mudanças. Repetir com SKU sem vínculo, arquivo vazio, XLS legado e data divergente.

**Fonte** · `frontend/src/components/modules/marketing/ShopeeAdsImportDialog.tsx:191`, `frontend/src/components/modules/marketing/shopee-ads-import-safety.ts:259`, `backend/app/modules/sales/ads_import_service.py:309` e `prototipos/pareto-desktop/marketing/arquivos.js:8`.

## 03 · Mercado Livre e TikTok Ads
**Hoje** · Os diálogos oferecem CSV e XLSX, prévia por canal, data e correção de vínculos. Na confirmação o cliente envia a política upsert. O Mercado Livre trata o vínculo de IDs com o catálogo e os grupos. Os contratos diferem da Shopee.

**Mudança mínima** · Usar a mesma mesa com adaptadores distintos. Mostrar a conta e o identificador de origem, a correspondência escolhida, o período e o que continua sem vínculo. Se o cadastro de catálogo for alterado antes do gasto, identificar essa gravação em separado. Depois de vincular, recarregar o diagnóstico sem perder a linha. Oferecer apenas as políticas suportadas.

**Ensaio** · Mesmo nome de produto em duas voltagens, identificador já vinculado e relatório no canal errado. Falha na gravação do gasto depois de ajustar o catálogo deve explicar qual etapa persistiu.

**Fonte** · `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:219`, `frontend/src/components/modules/marketing/MercadoLivreAdsImportDialog.tsx:311` e `frontend/src/components/modules/marketing/TikTokAdsImportDialog.tsx:268`.

## 04 · Extratos de marketplaces
**Hoje** · Um arquivo XLSX, XLS ou CSV por envio, com identificação automática. O envio já persiste o extrato no Python. A conferência tem divergências, lacunas e resumo mensal. Enviar e confirmar são capacidades diferentes. A interface envia listas vazias de correspondências aceitas e vendas a cancelar. A consulta de lacunas monta o fim do período com dia 28. A grade usa dados da prévia. Verificar os dois caminhos separadamente.

**Mudança mínima** · Separar “Enviar extrato” de “Aplicar seleção”. Distinguir pedido sem venda, venda sem registro e valor divergente. Mostrar comissão e frete lado a lado. Deixar o conjunto efetivo de IDs explícito ao filtrar ou trocar de página. Tratar cancelamento em separado. Manter a referência do lote para retomar sem reenvio.

**Ensaio** · Usar uma competência com movimento nos dias 29 a 31. Enviar com perfil que pode importar e não confirmar. Retomar com perfil autorizado, selecionar um subconjunto e comparar os efeitos devolvidos pelo serviço. Lista vazia nunca deve gerar uma mensagem enganosa de alteração.

**Fonte** · `frontend/src/app/financeiro/marketplaces/page.tsx:80`, `frontend/src/app/financeiro/marketplaces/page.tsx:146`, `backend/app/modules/finance/marketplace/router.py:44` e `backend/app/modules/finance/marketplace/services.py:1001`.

## 05 · Expedição LisaLog
**Hoje** · A tela de etiquetas recebe XLSX, XLS ou CSV, envia um arquivo ao serviço de Compras e cruza pedidos com o ERP. O resultado separa ausentes, duplicados, reciclados e registros aproveitados. A tela gera o XLSX. O extrato financeiro LisaLog é outro contrato, em PDF, com ações próprias.

**Mudança mínima** · Colocar “Gerar etiquetas” no topo de Expedição. Abrir sobre a lista atual três vistas com contagens, incluindo o resultado exportável e as exceções. Explicar as categorias no próprio pedido. Vincular a exportação ao lote que a originou e invalidar o botão se um novo processamento falhar. Dar ao PDF do Financeiro uma entrada distinta quando habilitado.

**Ensaio** · Arquivo com ID longo, zeros à esquerda, pedido não encontrado e pedido reciclado. Comparar IDs, ordem, colunas e tipos do XLSX com o resultado esperado. Simular ERP indisponível e nova seleção após sucesso.

**Fonte** · `frontend/src/app/vendas/lisalog/page.tsx:49`, `frontend/src/hooks/use-etiquetas.ts:15`, `backend/app/modules/purchase/router_etiquetas.py:19` e `backend/app/modules/finance/lisalog/router.py:23`.

## 06 · Romaneio Shopee
**Hoje** · O seletor aceita vários XLSX e XLS. O parser Python lê OOXML pela assinatura, inclusive se o nome terminar em XLS, e rejeita BIFF legado. Há registros inseridos, atualizados e ignorados com motivos. A rota Python confirma o lote. No roteador Rust examinado, importar, anexar, abrir e excluir evidências e exportar chegam ao manipulador que responde 503 após autorização.

**Mudança mínima** · Uma linha por arquivo com origem, formato reconhecido e resultado do lote. Inspecionar os ignorados e preservar o estado de recebimento e de evidências. Se o servidor ativo não oferece a operação, manter o fluxo anterior disponível onde suportado e informar a limitação. Uma prévia completa antes da gravação depende de contrato específico.

**Ensaio** · Selecionar dois arquivos com sobreposição de pedidos, um arquivo OOXML renomeado e um XLS binário. Validar a atomicidade do lote com uma falha e a integridade das evidências. Não tentar gravar automaticamente em outra API.

**Fonte** · `frontend/src/features/operacoes/romaneio/romaneio-import-dialog.tsx:13`, `backend/app/modules/romaneio/parser.py:93`, `backend/app/modules/romaneio/router.py:31` e `backend-rust/src/domains/logistics/romaneio.rs:30`.

## 07 · Luneta e S&OP
**Hoje** · “Puxar do S&OP” escolhe uma matriz interna e o mês. A Luneta considera volumes positivos, compara SKUs normalizados, atualiza os existentes e adiciona novos produtos. A aplicação modifica o plano em edição. Salvar o plano é outro gesto.

**Mudança mínima** · Preservar o gráfico de metas. Exibir as versões em uma sobreposição, com volumes anteriores e propostos, novos SKUs e itens ignorados. Indicar claramente “Aplicar ao rascunho” e manter a ação de salvar separada. Se a matriz estiver vazia, preservar o trabalho manual.

**Ensaio** · Mesma referência com letras em caixa diferente, produto novo, meta zerada, mês sem linhas e alterações locais já feitas. Conferir volumes e margens antes e depois de salvar e reabrir.

**Fonte** · `frontend/src/components/modules/sales/goals/ImportSOPDialog.tsx:44` e `frontend/src/app/vendas/luneta/page.tsx:428`.

## 08 · Documentos e saídas
**Hoje** · A Pesquisa de Importação encaminha PDF para extração. Remessas no Financeiro recebem comprovantes, e evidências de Romaneio admitem imagens e PDF. Vendas, planejamento de Ads, Compras e etiquetas têm saídas XLSX próprias. O CSV da maquete não comprova a fidelidade desses arquivos.

**Mudança mínima** · Reaproveitar seleção, progresso, erro e retomada. Para PDF, comparar campos extraídos com o documento e marcar o que ficou vazio. Para evidência, manter tipo e vínculo. Para exportação, explicitar recorte, período e formato. Conferir a permissão de baixar mesmo quando a tela é visível.

**Ensaio** · PDF sem campo obrigatório, arquivo trocado após a prévia, imagem inválida, recarregamento e exportação de uma seleção filtrada. Abrir o arquivo produzido e conferir abas, células numéricas, datas, textos, fórmulas esperadas e ausência de linhas fora da empresa.

**Fonte** · `frontend/src/app/compras/pesquisa-importacao/components/PdfUploader.tsx:28`, `frontend/src/components/modules/finance/ImportTransactionModal.tsx:489`, `frontend/src/features/operacoes/romaneio/romaneio-detail-drawer.tsx:31`, `frontend/src/features/sales-dashboard/exports.ts:204`, `frontend/src/components/modules/sales/AdsWeeklyPlanner.tsx:1297` e `frontend/src/components/modules/purchases/OperationArquivos.tsx:51`.
