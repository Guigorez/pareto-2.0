# Relatório de Limpeza de Código - Pareto ERP

## 1. Imports e Variáveis Não Utilizados Removidos
A ferramenta `ruff` foi executada em todos os arquivos `.py` do diretório `backend/app` para encontrar e remover dependências desnecessárias e variáveis locais que foram atribuídas, mas nunca utilizadas.

* **Imports não usados:** O comando `ruff check app/ --select F401 --fix` identificou e removeu automaticamente imports órfãos em **55 arquivos**. (Por exemplo: `from app.modules.tasks.schemas import TaskResponse` foi importado mas não estava sendo utilizado em `app/modules/tasks/router.py`).
* **Variáveis não utilizadas:** O comando `ruff check app/ --select F841 --fix --unsafe-fixes` identificou variáveis locais que receberam valores, mas não foram mais usadas no escopo das funções. Ao todo foram fixados os seguintes pontos:
    * `risk` em `app/modules/forecasting/service.py`
    * `user_teams` em `app/modules/home/router.py`
    * `cost_merchant_marine` em `app/modules/purchase/service.py`
    * `cost_national_transport` em `app/modules/purchase/service.py`

## 2. Arquivos Python Sem Referência (Órfãos)
Utilizei scripts de rastreamento para encontrar arquivos `.py` que não possuem referências dentro da pasta `backend/app/`. Encontrei os seguintes:

* `backend/app/scripts/seed_roles.py` (Script standalone que não precisa/deve ser deletado)
* `backend/app/core/security.py`
* `backend/app/modules/sales/insights_service.py`

*Nota: Eles **não foram apagados**, foram apenas listados conforme suas diretrizes. Eles podem ser revisados ou excluídos caso você confirme que não serão necessários nas próximas atualizações.*

## 3. Arquivos de Diagnóstico e Scripts Temporários
Fiz uma varredura procurando pelos arquivos de diagnóstico temporários listados nas instruções de limpeza.
* `backend/force_sync.py`
* `backend/check_erp_dates.py`
* `backend/test_*.py`

*Nota: **Nenhum destes arquivos** foi encontrado na raiz do `backend/`. Se eles existiam, já haviam sido removidos ou movidos anteriormente.*
