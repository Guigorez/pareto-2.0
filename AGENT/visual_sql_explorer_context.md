# Contexto da Tarefa: Visual SQL Explorer

## Objetivo
Implementar uma interface visual (Grafo de Nós) que permita ao usuário explorar o esquema do banco de dados SQL Server (ERP) de forma intuitiva, visualizando tabelas, colunas e futuramente modelando queries.

## Estado Atual: 🚀 Concluída (Fase 1)
A infraestrutura básica e a visualização estão funcionais. O sistema já consegue ler o "cérebro" do SQL Server e renderizar as tabelas no frontend.

## Detalhes Técnicos

### Backend (FastAPI)
- **Serviço:** `app/modules/config/meta_service.py` -> Executa queries no `INFORMATION_SCHEMA` do SQL Server.
- **Endpoint:** `GET /api/v1/config/erp-meta` -> Retorna a lista de 718 tabelas capturadas do ERP.
- **Fix Crítico:** A rota foi movida para o topo do `router.py` para evitar colisão com rotas dinâmicas (shadowing).

### Frontend (Next.js 16)
- **Biblioteca:** `@xyflow/react` (Evolução do React Flow).
- **Página:** `/config/explorer` -> Canvas principal.
- **Componentes:**
  - `ExplorerCanvas.tsx`: Gerencia o estado dos nós e a busca de dados.
  - `TableNode.tsx`: Card personalizado que exibe o nome da tabela e lista de colunas com scroll.
- **UI:** Integrado com Shadcn/UI (`ScrollArea`, `Card`, `Button`).

## Desafios Resolvidos
1.  **Build Error:** Faltava o componente `ScrollArea` no projeto, que foi instalado e criado manualmente.
2.  **404 Error:** A URL no frontend estava duplicando o prefixo `/api/v1`.
3.  **Invalid Schema (null):** O backend estava retornando `null` porque a rota estava sendo "engolida" por uma rota genérica abaixo dela.

## Próximos Passos (Para o futuro)
- **Relacionamentos:** Detectar Foreign Keys e desenhar as linhas entre as colunas automaticamente.
- **Query Builder:** Permitir que o usuário selecione colunas e gere um `SELECT` real.
- **Layout Automático:** Usar `dagre` ou similar para organizar as 700+ tabelas de forma menos caótica.

---
*Documento gerado em 11/02/2026 para referência futura.*
