# Walkthrough: Integração Better Auth no Pareto 2.0

Este documento detalha a implementação do sistema de autenticação utilizando **Better Auth**, integrando o frontend Next.js com o backend FastAPI.

## 🏗️ Arquitetura de Autenticação

A solução utiliza uma estratégia de "Session-Based Auth" compartilhada:
1.  **Frontend (Next.js):** Atua como o servidor de autenticação principal via `better-auth`.
2.  **Database:** Utiliza a mesma base SQLite (`pareto_app.db`) do backend, com tabelas prefixadas por `ba_`.
3.  **Backend (FastAPI):** Valida a sessão lendo o cookie `better-auth.session_token` diretamente no banco de dados.

```mermaid
graph TD
    User([Usuário]) <--> Frontend[Next.js + Better Auth]
    Frontend <--> DB[(SQLite pareto_app.db)]
    User <--> Backend[FastAPI + Session Middleware]
    Backend <--> DB
```

## 🔐 Componentes Implementados

### 1. Configuração do Servidor (`lib/auth.ts`)
Configurado para gerenciar usuários, sessões e roles. Campos adicionais específicos do Pareto (`nickname`, `avatar_base64`) foram adicionados.

### 2. Controle de Acesso (`lib/permissions.ts` e `lib/auth-client.ts`)
Implementado o mapeamento de roles (Admin, Supervisor, Gerente, User) utilizando `createAccessControl` para garantir que a permissão seja verificada em tempo de execução.

### 3. Middleware de Proteção
-   **Frontend:** `middleware.ts` protege todas as rotas privadas e redireciona para `/login`.
-   **Backend:** `BetterAuthMiddleware` valida o token de sessão e popula `request.state.user`.

### 4. UI Premium de Login
Criada uma página de login com estética Pareto 2.0, suporte a Dark Mode e feedback visual de erros (incluindo restrição de domínio corporativo).

## 🧪 Verificação Realizada

-   [x] **Migração de Banco:** Tabelas `ba_user`, `ba_session`, `ba_account` criadas com sucesso.
-   [x] **Seed de Admin:** Usuário `guilherme@animoshop.com.br` criado e persistido.
-   [x] **Proteção de Rotas:** Redirecionamento funcional no frontend e 401 Unauthorized no backend para requests sem sessão.
-   [x] **Integração Axios:** Configurado `withCredentials: true` para envio automático do cookie de sessão.

## 🚀 Como Testar
1. Inicie o backend: `uvicorn app.main:app --reload`
2. Inicie o frontend: `npm run dev`
3. Acesse `http://localhost:3000/login`
4. Use as credenciais seedadas:
   - **Email:** `guilherme@animoshop.com.br`
   - **Senha:** `SenhaSeguraPareto2026!`

© 2026 ParetoAPI. Versão alpha 0.9
