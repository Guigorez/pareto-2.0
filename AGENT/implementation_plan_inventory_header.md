# Refatoração do Cabeçalho de Estoque

Mover as abas de "Catálogo" e "Analytics" da página de estoque para o `SecondaryHeader`, seguindo o padrão visual do módulo de Vendas e removendo botões genéricos.

## 🛠️ Alterações Propostas

### 🌐 Frontend

#### [MODIFY] [SecondaryHeader.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/components/layout/SecondaryHeader.tsx)

1. Adicionar constante `isInventory` para identificar a rota `/sales/inventory`.
2. Adicionar lógica para gerenciar o `activeTab` do estoque (padrão `catalog`).
3. Implementar o retorno JSX para o caso `isInventory`, contendo:
    - Abas: "Catálogo" e "Analytics".
    - Divisor vertical.
    - Componente de Sincronização (seguindo o padrão de Vendas).

#### [MODIFY] [page.tsx](file:///c:/Users/clara/OneDrive/Documentos/Pareto%20ERP/frontend/src/app/sales/inventory/page.tsx)

1. Importar `useSearchParams` do `next/navigation`.
2. Ler o parâmetro `tab` da URL.
3. Remover o componente `<TabsList>` interno.
4. Vincular o valor do componente `<Tabs>` ao parâmetro da URL.

## ✅ Plano de Verificação

### Visual e Funcional
- [ ] Acessar `/sales/inventory` e verificar se as abas aparecem no cabeçalho fixo.
- [ ] Verificar se os botões genéricos (IA, Filtrar, Ordenar) desapareceram conforme solicitado.
- [ ] Testar a troca de abas e garantir que o conteúdo da página reflete a aba selecionada.
- [ ] Verificar se o padrão visual está idêntico ao de `/sales`.
