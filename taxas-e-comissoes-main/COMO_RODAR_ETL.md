## 1. Estrutura do Projeto
Os scripts agora estão organizados por empresa para maior clareza:

| Item | Localização |
| :--- | :--- |
| **Scripts AnimoShop** | `AnimoShop/` (Ex: `shopee_as.py`) |
| **Scripts Novoon** | `Novoon/` (Ex: `shopee_nv.py`) |
| **Geral/Relatórios** | `tools/` (Ex: `run_full_update.py`) |

---

## 2. Estrutura de Pastas de Entrada
Certifique-se de que os arquivos `.xlsx` ou `.csv` originais estejam nas pastas de dados corretas:

| Empresa | Subcategoria | Caminho da Pasta |
| :--- | :--- | :--- |
| **AnimoShop** | (Geral) | `Dados\AnimoShop\planilhas\[Marketplace]` |
| **Novoon** | (Geral) | `Dados\Novoon\planilhas\[Marketplace]` |
| **Segregado** | *AirFryer na AnimoShop* | *Gerado automaticamente em AnimoShop/Novoon na AnimoShop* |

---

## 2. Rodar a Atualização Completa
Para processar **tudo** de uma vez (AnimoShop + Novoon + Segregação + Banco de Dados), execute este comando único no terminal:

```powershell
.\.venv\Scripts\python ATUALIZAR_VENDAS_COMPLETO.py
```

**O que este script faz:**
1.  **Processa AnimoShop**: Lê os arquivos brutos, limpa, calcula taxas e salva em `Dados\AnimoShop\planilhas limpas`.
2.  **Segrega AirFryers**: Se encontrar AirFryers/Mixers na AnimoShop, separa e salva automaticamente em `Dados\AnimoShop\Novoon na AnimoShop`.
3.  **Processa Novoon**: Lê os arquivos brutos da Novoon e salva em `Dados\Novoon\planilhas limpas`.
4.  **Carrega o Banco (DuckDB)**: Importa todos os CSVs gerados (incluindo os segregados) para tabelas no banco `DADOS_VENDAS.duckdb`.
5.  **Cria a View Unificada**: Recria a view `vendas` unindo as 3 origens de dados.

---

## 3. Visualizar os Dados

### Opção A: Relatório Rápido (Terminal)
Criei scripts de consulta prontos para verificar totais por mês/empresa:

**Consultar Novembro/2025 (Comissão + Frete):**
```powershell
.\.venv\Scripts\python tools/query_november_2025.py
```

### Opção B: Explorar via SQL (DBeaver ou Python)
O banco de dados é um arquivo local chamado `DADOS_VENDAS.duckdb`.
Você pode conectar nele usando qualquer cliente compatível com DuckDB ou Python:

```python
import duckdb
con = duckdb.connect("DADOS_VENDAS.duckdb")
df = con.execute("SELECT * FROM vendas WHERE mês = 'Novembro'").df()
print(df)
```



---

## 4. Estrutura dos Dados (View `vendas`)
A tabela final `vendas` possui uma coluna chamada `empresa` que classifica a origem do pedido:

1.  **`AnimoShop`**: Pedidos da conta AnimoShop (excluindo AirFryers/Mixers).
2.  **`Novoon`**: Pedidos da nova conta CNPJ Novoon.
3.  **`Novoon na AnimoShop`**: Pedidos de AirFryers/Mixers que ocorreram na conta antiga da AnimoShop.

Use essa coluna para filtrar seus relatórios financeiros corretamente.
