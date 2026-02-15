# 🗺️ Roadmap: Evolução do Módulo de Configurações

Este documento registra as sugestões de melhorias e expansões para o módulo de Configurações (Settings V2) do Pareto ERP, para serem implementadas conforme a maturidade do produto aumentar.

---

## 🔒 1. Autenticação e Identidade Real (Identity First)
Transformar a simulação de usuários em um sistema robusto de verdade.
- **Implementação**: Integração com bibliotecas como `Better Auth`, `NextAuth` ou `Auth.js`.
- **Funcionalidades**:
    - Convite de membros via e-mail.
    - Sessões seguras com JWT.
    - Recuperação de senha e autenticação em dois fatores (2FA).
- **Impacto**: Permite que as permissões (RBAC) controlem de fato o acesso aos módulos de Vendas e Finanças.

---

## 📜 2. Auditoria e Logs de Atividade (Transparency First)
Adicionar rastreabilidade e transparência para operações críticas.
- **Implementação**: Nova tabela no banco de dados para capturar eventos (Audit Logs).
- **Funcionalidades**:
    - Histórico de acessos (IP, data, dispositivo).
    - Log de alterações em campos sensíveis (CNPJ, Roles, Membros).
    - Visualização no perfil do usuário de suas atividades recentes.
- **Impacto**: Essencial para conformidade (LGPD/Compliance) e auditoria interna em empresas maiores.

---

## 🎨 3. Personalização de Experiência (UX First)
Permitir que o ERP se adapte ao fluxo de trabalho de cada usuário.
- **Implementação**: Configurações de UI baseadas em preferências de usuário no banco de dados.
- **Funcionalidades**:
    - **Widgets do Cockpit**: Escolher quais cartões aparecem na Sidebar (ex: Metas, Faturamento, Mensagens).
    - **Temas**: Além do Dark/Light, permitir densidade de interface (Compacto vs Confortável).
    - **Links Rápidos**: Barra de ferramentas personalizada no Header.
- **Impacto**: Aumenta a produtividade e a retenção do usuário no sistema.

---

## 🔄 4. Integrações e Webhooks (Infrastructure First)
Abrir o Pareto ERP para o ecossistema externo.
- **Implementação**: Gerenciamento de chaves de API e destinos de Webhooks.
- **Funcionalidades**:
    - Geração de API Keys para integrações de terceiros.
    - Notificações de eventos (ex: "Avisar slack quando uma tarefa for concluída").
- **Impacto**: Transforma o ERP em uma plataforma extensível.

---
*Documento gerado em 14 de Fevereiro de 2026.*
