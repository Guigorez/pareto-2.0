# Segurança da Conexão ERP/SQL Server

Este documento descreve as estratégias de segurança para o gerenciamento de credenciais do banco de dados externo (ERP) e o roadmap de autenticação.

## 🛡️ Desafio de Segurança
Atualmente, o Pareto ERP permite configurar a conexão com o SQL Server através da interface (Settings). Embora conveniente, as credenciais (usuário e senha) são dados sensíveis que nunca devem ser expostos diretamente ao navegador (frontend).

### Medidas Atuais
1. **Ponto Cego no Front**: O frontend apenas *envia* novas configurações. Ele nunca deve receber a senha do banco em texto plano vinda do backend para preencher os campos.
2. **Persistence no Backend**: As credenciais reais são armazenadas e gerenciadas no servidor (variáveis de ambiente ou banco de dados local criptografado).
3. **Escopo de Acesso**: Somente usuários com permissão administrativa (`is_superuser`) têm acesso à aba de Modelos de Dados.

---

## 🗺️ Opções de Evolução

### 1. Hardening (Abordagem Atual Recomendada)
Manter o formulário no frontend, mas garantir:
- **Campos de Senha Cegos**: Nunca pré-preencher campos de senha. Exibir apenas como `********` ou vazio.
- **Validação no Backend**: O backend deve testar a conexão *antes* de salvar qualquer alteração.
- **Auditoria**: Logar todas as alterações de configurações sensíveis.

### 2. Gestão Estrita por `.env`
Remover o formulário da interface e exigir que a conexão seja configurada diretamente no arquivo `.env` do servidor.
- **Prós**: Máxima segurança (zero exposição via API).
- **Contras**: Exige acesso técnico à infraestrutura para qualquer mudança de banco.

### 3. Painel de Administração Isolado
Criar uma área "Super Admin" com autenticação reforçada (Multi-Factor Authentication ou re-login) específica para configurações de infraestrutura.

---

## 🚀 Roadmap: Better Auth
Futuramente, o projeto integrará o **Better Auth** para uma gestão de identidade e sessão mais robusta.

**Impacto na Segurança do ERP:**
- **RBAC Avançado**: Permissões baseadas em políticas dinâmicas.
- **MFA (Multi-Factor Authentication)**: Exigir segundo fator para acessar abas sensíveis como Conexão de Dados.
- **Audit Logs**: Rastreamento completo de quem alterou cada parâmetro do sistema.

> [!IMPORTANT]
> **Regra de Ouro**: O navegador é um ambiente inseguro por definição. Toda lógica de confiança e armazenamento de segredos (secrets) deve residir no Backend.
