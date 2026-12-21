# Endereços de entrada e destinos visuais

Esta é uma ponte entre as entradas do Next.js e a maquete. Os fragmentos após # abrem uma superfície de demonstração. Ainda é preciso transportar empresa, filtros, permissões e identidade do registro. Alias mantêm links antigos. “Sem tela” indica que não há destino direto apropriado.

Fontes de navegação em `frontend/src/config/navigation.ts:53`, `frontend/src/features/desktop/workspace-routes.tsx:8`, `frontend/src/features/desktop/workspace-state.ts:11`, `frontend/src/app/configuracoes/page.tsx:71` e `prototipos/pareto-desktop/app.js:3`. O arquivo de cada página é obtido do caminho em frontend/src/app, terminando em page.tsx. A rota de login vem do grupo (auth).

| Rota | Família | Aurora | Condição de migração |
|---|---|---|---|
| / | Redireção | #vendas | O início atual resolve Vendas. A abertura da demonstração em Canais é uma escolha visual. |
| /login | Identidade | Sem tela | Entrada, retorno à aba solicitada e escolha de empresa antes de carregar dados. |
| /home | Trabalho | #inicio | Resumo da pessoa. O resolvedor desktop também pode redirecionar para Vendas. |
| /tarefas | Trabalho | #kanban | Conservar as outras vistas, o quadro em uso, os filtros e a privacidade. |
| /tarefas/meu-dia | Trabalho | #meu-dia | Preservar o dia, o foco e o que já foi planejado. |
| /tarefas/calendario | Trabalho | #calendario | Manter data, fuso, origem de cada evento e permissões. |
| /vendas | Comercial | #vendas | Manter período, comparação, filtros cruzados, detalhamento e exportação. |
| /vendas/luneta | Comercial | #metas | Preservar edição em lote e carregamento do S&OP no mês. |
| /vendas/luneta/[period] | Comercial | #metas | Levar o período da URL à etapa mensal. |
| /vendas/luneta/[period]/overview | Comercial | #metas | Abrir o acompanhamento do mesmo período, sem perder o plano. |
| /vendas/luneta/[period]/weekly | Comercial | #metas | Restaurar a etapa semanal. Validar distribuição, preços e margens. |
| /vendas/planejamento | S&OP | #matriz-sop | Manter planilha, versão, recorte, colagem em grade e sincronização. |
| /vendas/viabilidade-margem | Comercial | #margem | Restaurar SKU e canal de origem. Confrontar regras financeiras. |
| /marketing | Marketing | #ads | Manter filtros, planejamento e diagnósticos dos três importadores. |
| /operacoes | Redireção | #inventario | Destino efetivo é o inventário. |
| /operacoes/inventario | Operações | #inventario | Restaurar busca e seleção depois de abrir um produto. |
| /operacoes/inventario/[sku] | Operações | #ficha | Levar o SKU codificado à variante correta. |
| /operacoes/lisalog | Operações | #expedicao | Arquivo de pedidos para gerar etiquetas. Não misturar com extrato financeiro. |
| /operacoes/correios | Operações | #correios | Preservar cotação, embalagem, rastreamento e arquivos liberados. |
| /operacoes/romaneio | Operações | #romaneio | Preservar lotes, evidências, recebimentos e exportação. |
| /operacoes/assistencia | Operações | #assistencia | Manter o atendimento, a pesquisa e a ligação com o pedido. |
| /vendas/inventario | Alias | #inventario | Entrada de compatibilidade para Operações. |
| /vendas/inventario/[sku] | Alias | #ficha | Redirecionar sem perder SKU, pesquisa ou fragmento. |
| /vendas/lisalog | Alias | #expedicao | A página de Operações reutiliza a implementação de Vendas. |
| /vendas/assistencia | Alias | #assistencia | As duas entradas montam a mesma área de atendimento. |
| /compras | Importações | #importacoes | Manter navegação por operação e cronograma. |
| /compras/planejamento | Importações | #planejamento | Abrir a operação identificada na URL e a etapa em edição. |
| /compras/catalogo | Importações | #catalogo | Conservar seleção, custos, impostos e vínculos do produto. |
| /compras/impostos | Redireção | #tributos | Resolver para a aba de tributos do catálogo. |
| /compras/fabricas | Importações | #fabricas | Conservar os vínculos com fornecedores, produtos e moldes. |
| /compras/pesquisa-importacao | Importações | #pesquisa | Trazer o PDF e a conferência dos dados extraídos para o simulador. |
| /financeiro | Financeiro | #financeiro | Conferir origem, horizonte, saldos e cargas. |
| /financeiro/lancamentos | Financeiro | #lancamentos | Manter anexos, recorrência, filtros e estados de pagamento. |
| /financeiro/marketplaces | Financeiro | #marketplaces | Separar envio, auditoria, seleção, confirmação e resumo mensal. |
| /financeiro/dre | Financeiro | #dre | Preservar todas as bases de apuração e o vínculo com os lançamentos. |
| /configuracoes | Administração | #administracao | Tratar cada aba pelo parâmetro tab. O padrão web sem parâmetro é perfil, no Aurora existe #perfil. |
| /sandbox/componentes | Desenvolvimento | Sem tela | Referência interna de componentes. Manter fora da navegação operacional. |

Em Configurações, preservar perfil em #perfil, organizacao-acessos em #pessoas e geral, financeiro, importacao e modulos como abas em #configuracoes. O fragmento é o ponto de entrada mais próximo. Nos endereços antigos, manter a consulta e o fragmento quando aplicáveis. Ao receber um link sem acesso, explicar a restrição antes de resolver o registro.
