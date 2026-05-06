# Relatório de Correção: Desalinhamento Sistêmico de Dropdowns (Select)

## ❌ Problema
O componente `Select` (baseado em Radix UI) apresentava um desalinhamento persistente em diversos módulos do dashboard, especialmente no seletor de meses da Luneta e na busca de produtos. O menu aparecia deslocado lateralmente (offset de ~62px), quebrando a estética premium da interface.

### Causa Raiz
1.  **Modo de Posicionamento**: O Radix Select utiliza por padrão o modo `item-aligned`. Esse modo tenta alinhar o item selecionado exatamente sobre o botão disparador (trigger). Em layouts com ícones customizados e paddings específicos, esse cálculo falha sistematicamente.
2.  **Renderização via Portal**: O menu era renderizado em um `Portal` no nível do `<body>`. Em elementos dentro do Header (que possui `backdrop-blur-md` e posicionamento fixo), o portal perdia a referência correta de coordenadas devido ao novo contexto de empilhamento (stacking context) do CSS.
3.  **Persistência de Cache**: Mudanças nas propriedades do componente base muitas vezes eram ignoradas pelo hot reload do ambiente de desenvolvimento.

## ✅ Solução Aplicada

### 1. Melhoria no Componente Base
Atualizamos o arquivo `src/components/ui/select.tsx` para mudar o comportamento padrão global:
- Alteramos `position` para `"popper"` (usa lógica de posicionamento relativo ao trigger).
- Definimos `align="start"` e `sideOffset={4}` como padrões.

### 2. Solução Definitiva: Dropdown Inline (MonthPicker)
Para o seletor de meses no cabeçalho da Luneta, onde o alinhamento precisa ser milimétrico, implementamos uma abordagem **Inline**:
- **Componente**: `MonthPicker` customizado.
- **Vantagem**: Não utiliza Portals. O dropdown é um elemento `absolute` dentro de um container `relative`.
- **Resultado**: Como o menu está no mesmo fluxo do DOM que o botão, o alinhamento é garantido pelo motor de renderização do navegador, eliminando qualquer erro de cálculo de JavaScript.

## 🛠️ Arquivos Modificados
- `src/components/ui/select.tsx`: Ajuste de defaults globais.
- `src/app/sales/goals/page.tsx`: Implementação do `MonthPicker` inline e remoção do Select problemático.

---
*Documentação gerada automaticamente para registro de engenharia de UI.*
