# Inverter Lógica de Cadastro de Produtos (Visão Geral)

O objetivo é concentrar todo o cadastro, edição e exclusão de produtos na aba **Visão Geral**, removendo a necessidade de entrar em cada contêiner específico para gerenciar os produtos. 

## Mudanças Propostas

1. **Permitir Cadastro na Visão Geral:**
   - O botão "+ Novo Produto" será ativado na aba "Visão Geral".
   - Quando um produto for criado a partir da "Visão Geral", ele será salvo **automaticamente no primeiro contêiner real** da operação no banco de dados.

2. **Permitir Edição e Exclusão na Visão Geral:**
   - Atualmente, os botões "Editar" e "Excluir" estão ocultos na Visão Geral. Eles serão habilitados para que você possa gerenciar tudo por lá.

3. **Bloquear Cadastro em Contêineres Específicos:**
   - Omitir o botão "+ Novo Produto" quando você estiver visualizando um contêiner específico (ex: "Container #2-CTN-01").
   - A gestão do catálogo de produtos da importação será exclusiva da Visão Geral.

> [!WARNING]
> **Open Question - Preciso da sua confirmação:**
> Se todos os produtos forem cadastrados no 1º contêiner (através da Visão Geral) e o botão de adicionar produtos for bloqueado nos outros contêineres, **os outros contêineres ficarão sem produtos vinculados no sistema**. 
> 
> Isso significa que o volume (m³) e valor ($) dos outros contêineres no sistema ficará zerado, já que eles são calculados somando os produtos dentro deles. Isso é o comportamento esperado para os seus "contêineres visuais", ou você pretendia ter uma forma de "distribuir/alocar" as quantidades dos produtos cadastrados na Visão Geral entre os contêineres 1, 2 e 3?

## Verification Plan
- Garantir que o botão "Novo Produto" apareça e funcione na aba Visão Geral.
- Garantir que "Editar" e "Excluir" funcionem para os produtos agrupados.
- Testar a criação de um novo produto e confirmar no banco de dados que ele foi salvo apontando para a ID do primeiro contêiner da operação.
