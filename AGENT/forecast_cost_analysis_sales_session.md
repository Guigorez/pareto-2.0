# Análise de Custos e Arquitetura: Forecasting

Esta análise compara o impacto financeiro e técnico de usar a solução atual (**Pure Numpy**) versus bibliotecas de ML pesadas (**StatsForecast** ou **Prophet**).

## 1. Comparativo de Recursos

| Recurso | Solução Atual (Numpy Holt-Winters) | Solução ML (StatsForecast/Prophet) |
| :--- | :--- | :--- |
| **CPU** | Baixo (Algoritmo matemático simples) | Alto (Treinamento de modelo, otimização) |
| **Memória (RAM)** | ~100MB (Muito leve) | 500MB - 1GB+ (Carrega bibliotecas pesadas) |
| **Tamanho do Build** | Pequeno (pandas, numpy) | Grande (scipy, numba, compiladores C++) |
| **Tempo de Resposta** | ~10ms (Tempo real / On-the-fly) | 2s - 10s (Pode exigir Worker em background) |

## 2. Impacto na Hospedagem

### Opção A: Vercel (Serverless Functions)
A Vercel é otimizada para Frontend (Next.js) e funções leves.
*   **Limites:** As funções Python na Vercel têm limite de **50MB** (zipado) no plano Hobby/Pro.
*   **StatsForecast/Prophet:** ❌ **Inviável**. Só as dependências (`pandas`, `scipy`, `numpy`, `statsforecast`) já estouram o limite de 250MB (unzipped) facilamemente.
*   **Numpy (Atual):** ✅ **Viável**, mas no limite. Recomendamos manter o Backend separado do Frontend.

### Opção B: Render / Railway (Container/PaaS)
Hospedagem ideal para o Backend Python (FastAPI).

#### Cenário 1: Solução Atual (Numpy)
*   **Plano:** Free ou Starter.
*   **Custo:** **$0 a $7 / mês**.
*   **RAM:** Roda tranquilamente com 512MB.
*   **Arquitetura:** O próprio servidor web responde a previsão na hora (Síncrono).

#### Cenário 2: Solução ML (StatsForecast)
*   **Plano:** Starter ou Standard.
*   **Custo:** **$7 a $15 / mês**.
*   **RAM:** Pode precisar de mais de 512MB durante o treinamento, exigindo plano superior.
*   **Arquitetura:**
    *   Idealmente precisa de **Redis** ($5-$10/mês) e **Background Workers** para não travar o servidor principal.
    *   **Custo Total Estimado:** **$20 - $30 / mês** (Web Server + Worker + Redis).

## 3. Banco de Dados (Postgres)
O impacto no banco de dados é **baixo** em ambos os casos.
*   **Armazenamento:** Séries temporais de vendas ocupam poucos KB/MB.
*   **Custo:**
    *   **Neon.tech:** Grátis (Free Tier generoso).
    *   **Render PostgreSQL:** $7/mês (Starter).
    *   **Supabase:** Grátis até 500MB.

## 4. Conclusão e Recomendação

### 🏆 Recomendação: Manter Solução Atual (Numpy)
Para o estágio atual do projeto ("Pareto 2.0"), a solução Numpy oferece o melhor ROI (Retorno sobre Investimento):
1.  **Custo Zero/Baixo:** Roda nos planos gratuitos da maioria dos PaaS.
2.  **Performance:** Resposta instantânea no Dashboard, sem "loading" demorado.
3.  **Manutenção:** Código Python puro, fácil de debugar, sem "pesadelos de dependência" (como o que tivemos com C++ no Windows).

### 🚦 Quando migrar para StatsForecast?
Recomendamos investir na arquitetura mais cara (Workers + ML) apenas quando:
*   Tivermos **milhares de produtos** para prever individualmente (SKU level forecasting).
*   A precisão do algoritmo atual se provar insuficiente (erro > 30% constante).
*   O orçamento do projeto permitir custos fixos de infraestrutura (~$30/mês só para forecasting).
