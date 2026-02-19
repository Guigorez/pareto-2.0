# Better Auth — Plano de Implementação para o Pareto 2.0

## Visão Geral

Integrar o **Better Auth** como sistema de autenticação e autorização do Pareto 2.0, substituindo o sistema mock atual (hardcoded users em `UserContext.tsx`) e o JWT/OAuth2 parcialmente implementado no backend (`security.py`). O objetivo é ter login real, sessões seguras, proteção de rotas e controle de acesso granular — tudo pronto para migração futura para Neon/Supabase.

### Contexto Atual

| Componente | Estado Atual |
|-----------|-------------|
| **Frontend Auth** | 5 usuários hardcoded em `UserContext.tsx`, logout fake |
| **Backend Auth** | JWT em `security.py`, User/Role/RolePermission em SQLAlchemy, mas **nenhuma rota protegida** |
| **CORS** | `allow_origins=["*"]` — totalmente aberto |
| **Roles** | Modelo `Role` + `RolePermission` com ACL por recurso (can_view/can_edit/can_delete) |

---

## Decisões Arquiteturais

### 1. Better Auth vive no Next.js

Better Auth é TypeScript-native e roda como route handler dentro do Next.js (`/api/auth/*`). Ele gerencia:
- Registro e login (email/senha)
- Sessões (com cookies httpOnly)  
- Tabelas de auth no banco (user, session, account, verification)

### 2. Banco Único (Mesmo SQLite → Futuro Neon/Supabase)

As tabelas do Better Auth (`ba_user`, `ba_session`, `ba_account`, `ba_verification`) ficam no **mesmo banco** que as tabelas de negócio. Isso simplifica a migração futura para Neon/Supabase (um único DB).

- **Dev:** `better-sqlite3` apontando para `backend/pareto_app.db`
- **Produção futura:** PostgreSQL via `pg` (Neon/Supabase)

> [!IMPORTANT]
> As tabelas do Better Auth usam prefixo `ba_` para evitar conflito com as tabelas existentes (`users`, `roles`, etc.).

### 3. FastAPI valida sessões diretamente no DB

O FastAPI **não usa** o Better Auth diretamente (é Python). Em vez disso:
1. O frontend envia o cookie de sessão em cada request
2. O middleware FastAPI lê o cookie `better-auth.session_token`
3. Consulta a tabela `ba_session` no SQLite para validar
4. Retorna o user associado para as rotas

### 4. Roles/Permissões — Lógica Customizada Preservada

O Better Auth Admin Plugin suporta roles customizados via `createAccessControl`. A lógica existente do Pareto (can_view/can_edit/can_delete por recurso) será **migrada** para o sistema do Better Auth:

```typescript
// permissions.ts — Mapeia sua lógica atual para o Better Auth
import { createAccessControl } from "better-auth/plugins/access";

const statement = {
  dashboard: ["view", "edit", "delete"],
  sales:     ["view", "edit", "delete"],
  finance:   ["view", "edit", "delete"],
  purchases: ["view", "edit", "delete"],
  tasks:     ["view", "edit", "delete"],
  settings:  ["view", "edit", "delete"],
} as const;

export const ac = createAccessControl(statement);

export const adminRole = ac.newRole({
  dashboard: ["view", "edit", "delete"],
  sales:     ["view", "edit", "delete"],
  finance:   ["view", "edit", "delete"],
  purchases: ["view", "edit", "delete"],
  tasks:     ["view", "edit", "delete"],
  settings:  ["view", "edit", "delete"],
});

export const supervisorRole = ac.newRole({
  dashboard: ["view"],
  sales:     ["view", "edit"],
  finance:   ["view"],
  purchases: ["view", "edit"],
  tasks:     ["view", "edit", "delete"],
  settings:  ["view"],
});

export const userRole = ac.newRole({
  dashboard: ["view"],
  sales:     ["view"],
  tasks:     ["view", "edit"],
});

export const gerenteRole = ac.newRole({
  dashboard: ["view", "edit"],
  sales:     ["view", "edit"],
  finance:   ["view", "edit"],
  purchases: ["view", "edit"],
  tasks:     ["view", "edit", "delete"],
  settings:  ["view"],
});
```

### 5. Restrição de Domínio Email

Apenas emails `@animoshop.com.br` podem se registrar. Isso é enforçado no Better Auth via hook `before` no `signUpEmail`.

---

## Arquitetura Final

```mermaid
graph TB
    subgraph BROWSER["🌐 Browser"]
        LP[Login Page]
        APP[App Pages]
    end

    subgraph NEXTJS["⚡ Next.js Server"]
        BA[Better Auth Handler<br>/api/auth/*]
        MW[Next.js Middleware<br>Route Protection]
        AC[Auth Client<br>useSession, signIn, signOut]
    end

    subgraph FASTAPI["🐍 FastAPI"]
        SM[Session Middleware<br>Lê cookie ba_session]
        API[API Routes<br>/api/v1/*]
    end

    subgraph DB["💾 SQLite / Neon"]
        AUTH_T[ba_user, ba_session<br>ba_account, ba_verification]
        BIZ_T[sales, tasks<br>finance, etc.]
    end

    LP -->|signIn| AC
    AC -->|POST| BA
    BA -->|CRUD| AUTH_T
    BA -->|Set Cookie| BROWSER
    APP -->|useSession| AC
    APP -->|API calls + cookie| SM
    SM -->|Valida session| AUTH_T
    SM -->|User context| API
    API -->|CRUD| BIZ_T
    MW -->|Check session| BA
```

---

## Mudanças Propostas

### Fase 1: Setup Better Auth no Frontend

#### [NEW] `frontend/src/lib/auth.ts`
Instância do Better Auth server-side com:
- Database (better-sqlite3 → `backend/pareto_app.db`)
- Email/password habilitado
- Admin plugin com roles customizados
- Hook para restringir domínio `@animoshop.com.br`
- `additionalFields` para nickname e avatar

#### [NEW] `frontend/src/lib/auth-client.ts`
Cliente Better Auth para React com `createAuthClient` do `better-auth/react`.

#### [NEW] `frontend/src/lib/permissions.ts`
Access control com `createAccessControl` — mapeia os recursos e roles do Pareto.

#### [NEW] `frontend/src/app/api/auth/[...all]/route.ts`
Catch-all route handler do Next.js que delega para o Better Auth.

#### [NEW] `frontend/src/middleware.ts`
Middleware do Next.js para proteger rotas. Redireciona para `/login` se não autenticado.

---

### Fase 2: Páginas de Login/Registro

#### [NEW] `frontend/src/app/(auth)/login/page.tsx`
Página de login com email/senha. Design premium seguindo o design system.

#### [NEW] `frontend/src/app/(auth)/layout.tsx`
Layout para páginas de auth (sem sidebar, design centralizado).

---

### Fase 3: Refatorar Frontend para Auth Real

#### [MODIFY] `frontend/src/context/UserContext.tsx`
- Remove usuários hardcoded
- Usa `useSession()` do Better Auth como fonte de verdade
- Mantém `updateProfile`, `updateUserRole` chamando a API do Better Auth admin
- Mantém a interface `AppUser` mas populada do Better Auth

#### [MODIFY] `frontend/src/components/layout/Sidebar.tsx`
- Botão "Sair da Conta" chama `authClient.signOut()` com redirect para `/login`
- Footer exibe dados do usuário autenticado

#### [MODIFY] `frontend/src/app/layout.tsx`
- Remove `UserProvider` da stack de providers (sessão vem do Better Auth)
- Ou adapta `UserProvider` para usar `useSession` internamente

#### [MODIFY] `frontend/src/services/api.ts`
- Configura Axios com `withCredentials: true` para enviar cookies de sessão
- Adiciona interceptor para redirect 401 → login

---

### Fase 4: Middleware de Sessão no FastAPI

#### [NEW] `backend/app/core/auth_middleware.py`
Middleware que:
1. Lê o cookie `better-auth.session_token` do request
2. Consulta `ba_session` no SQLite (mesma engine async)
3. Se válido, popula `request.state.user` com dados do `ba_user`
4. Se inválido, retorna 401

#### [MODIFY] `backend/app/main.py`
- Adiciona o `AuthMiddleware` ao app
- Restringe CORS para `http://localhost:3000` (dev) em vez de `*`
- Configura credenciais (`allow_credentials=True`)

#### [DELETE] `backend/app/core/security.py`
- Remove código JWT/bcrypt (Better Auth gerencia isso)
- Se necessário, pode manter como módulo legado temporariamente

#### [MODIFY] `backend/app/modules/auth/models.py`
- Remove `User` model (Better Auth gerencia via `ba_user`)
- Mantém `Role` e `RolePermission` se decidirmos manter o CRUD de permissões no FastAPI
- **OU** remove tudo e as permissões ficam 100% no Better Auth (recomendado)

#### [MODIFY] `backend/app/modules/auth/router.py`
- Remove endpoint `/login/access-token`
- Login agora é via `/api/auth/sign-in/email` no Next.js

#### [MODIFY] `backend/app/modules/auth/router_roles.py`
- Adapta CRUD de users para referenciar `ba_user` em vez de `users`
- Roles/permissions migram para o Better Auth Admin Plugin
- Pode manter como API de leitura se o frontend precisar listar permissões

---

### Fase 5: Seed de Usuários Iniciais

#### [NEW] `frontend/src/scripts/seed-users.ts`
Script para criar os usuários iniciais via Better Auth API:

| Nome | Email | Role | Senha Inicial |
|------|-------|------|---------------|
| Guilherme Andrade | guilherme@animoshop.com.br | admin | (definir) |
| Carla Mendes | carla@animoshop.com.br | user | (definir) |
| Rafael Souza | rafael@animoshop.com.br | user | (definir) |
| Bianca Lima | bianca@animoshop.com.br | user | (definir) |
| Pedro Alves | pedro@animoshop.com.br | user | (definir) |

---

## Dependências Novas

### Frontend
```bash
npm install better-auth better-sqlite3
npm install -D @types/better-sqlite3 @better-auth/cli
```

### Backend
Nenhuma dependência nova (lê diretamente do SQLite via SQLAlchemy).

---

## Variáveis de Ambiente

### `frontend/.env.local`
```env
BETTER_AUTH_SECRET=<openssl rand -base64 32>
BETTER_AUTH_URL=http://localhost:3000
DATABASE_URL=../backend/pareto_app.db
```

---

## Verificação — Phase X

### Testes Manuais (Passo a Passo)

#### Teste 1: Registro bloqueado para domínios não-autorizados
1. Abrir `http://localhost:3000/login`
2. Tentar registrar com `teste@gmail.com`
3. ✅ Deve receber erro "Apenas emails @animoshop.com.br são permitidos"

#### Teste 2: Login com email/senha
1. Abrir `http://localhost:3000/login`
2. Inserir credenciais de um usuário seedado (ex: `guilherme@animoshop.com.br`)
3. ✅ Deve redirecionar para `/home`
4. ✅ Sidebar deve exibir nome e avatar do usuário logado

#### Teste 3: Proteção de rotas (frontend)
1. Deslogar ou limpar cookies
2. Acessar `http://localhost:3000/home` diretamente
3. ✅ Deve ser redirecionado para `/login`

#### Teste 4: Proteção de rotas (backend)
1. Deslogar ou limpar cookies
2. Fazer `curl http://localhost:8000/api/v1/sales/dashboard` sem cookie
3. ✅ Deve retornar 401

#### Teste 5: Logout
1. Estando logado, clicar em "Sair da Conta" no footer da sidebar
2. ✅ Deve redirecionar para `/login`
3. ✅ Tentar acessar `/home` → redireciona para `/login`

#### Teste 6: Sessão válida no FastAPI
1. Logar no frontend
2. Navegar normalmente — Dashboard, Vendas, Finanças
3. ✅ Todas as requisições para o backend devem retornar dados normalmente (cookie enviado automaticamente)

### Verificação de Build
```bash
cd frontend && npm run build
# ✅ Sem erros de TypeScript
# ✅ Sem erros de build

cd backend && python -m py_compile app/main.py
# ✅ Sem erros de sintaxe
```

### Checklist Final
- [ ] Login funciona com email `@animoshop.com.br`
- [ ] Registro bloqueado para outros domínios
- [ ] Rotas do frontend protegidas (middleware Next.js)
- [ ] API do backend protegida (middleware FastAPI)
- [ ] Sessão compartilhada via cookie entre Next.js e FastAPI
- [ ] Logout limpa sessão
- [ ] Sidebar exibe usuário autenticado
- [ ] CORS restrito (não mais `*`)
- [ ] Build sem erros (frontend + backend)
- [ ] Dados de permissões/roles preservados

---

## Resumo de Arquivos

| Ação | Arquivo | Descrição |
|------|---------|-----------|
| ✨ NEW | `frontend/src/lib/auth.ts` | Better Auth server instance |
| ✨ NEW | `frontend/src/lib/auth-client.ts` | React client |
| ✨ NEW | `frontend/src/lib/permissions.ts` | Access control / roles |
| ✨ NEW | `frontend/src/app/api/auth/[...all]/route.ts` | Route handler |
| ✨ NEW | `frontend/src/middleware.ts` | Next.js route protection |
| ✨ NEW | `frontend/src/app/(auth)/login/page.tsx` | Login page |
| ✨ NEW | `frontend/src/app/(auth)/layout.tsx` | Auth layout |
| ✨ NEW | `backend/app/core/auth_middleware.py` | Session validation |
| ✨ NEW | `frontend/src/scripts/seed-users.ts` | Seed initial users |
| ✏️ MODIFY | `frontend/src/context/UserContext.tsx` | Use Better Auth session |
| ✏️ MODIFY | `frontend/src/components/layout/Sidebar.tsx` | Real logout |
| ✏️ MODIFY | `frontend/src/app/layout.tsx` | Provider stack update |
| ✏️ MODIFY | `frontend/src/services/api.ts` | withCredentials + 401 |
| ✏️ MODIFY | `backend/app/main.py` | Add middleware + fix CORS |
| 🗑️ REMOVE | `backend/app/core/security.py` | JWT replaced by Better Auth |
| 🗑️ REMOVE | `backend/app/modules/auth/router.py` | Login endpoint removed |
| ✏️ MODIFY | `backend/app/modules/auth/router_roles.py` | Adapt to ba_user |
| ✏️ MODIFY | `backend/app/modules/auth/models.py` | Remove User model |

**Total: 9 novos + 7 modificados + 2 removidos = 18 arquivos tocados**
