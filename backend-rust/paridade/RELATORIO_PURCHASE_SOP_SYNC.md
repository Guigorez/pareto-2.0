# Paridade da sincronização de compras com S&OP

## Diferença reproduzida

`ImportOperation.date_entregue` é `Optional[datetime]`. A referência Python filtrava também `date_entregue != ""`; no PostgreSQL isso gerava uma comparação entre `timestamp without time zone` e `character varying`, retornando HTTP 500 antes de sincronizar. Depois da consulta, o código ainda tratava o valor como texto (`split("T")`), embora o ORM entregue um `datetime`.

O runner reproduziu o defeito antes da correção: no caso de `overwrite`, Python retornou 500 e Rust retornou 200 com os itens agrupados. Rust também respondeu 200 para a operação sem data, enquanto a consulta Python falhava com o mesmo erro de tipos.

## Correção e evidência

A referência Python agora seleciona operações com data de entrega preenchida e extrai o ano e o mês diretamente do `datetime` tipado.

A comparação executa o endpoint HTTP Python e Rust contra duas bases PostgreSQL 18 temporárias, com JWT assinado e JWKS local. `sop_sync.psql` carrega empresas, permissões, inventário e alvos iniciais; o runner grava operações, pedidos e itens com os modelos SQLModel, incluindo datas `datetime` em janeiro/fevereiro de 2026 e uma operação sem data. O binário Rust foi fornecido por `--rust-bin`.

As duas APIs retornaram os status esperados para sessão ausente (401), falta de permissão (403), acesso a outra empresa (403) e payload inválido (422). Os corpos HTTP coincidiram em `overwrite`, repetição de `overwrite`, `add` e operação sem data (200). A repetição de `overwrite` manteve a quantidade gravada.

Estado final conferido diretamente em ambas as bases:

| Empresa | Material | Período | Compra planejada |
|---|---:|---|---:|
| 1 | 7001 | 2026-01 | 17 |
| 1 | 7002 | 2026-02 | 4 |
| 2 | 7001 | 2026-01 | 700 |

Os valores confirmam a sobrescrita inicial (12 em janeiro), sua repetição, a soma posterior (`add` de 5), o segundo período e a preservação do alvo da segunda empresa.

## Escopo da evidência

Verificação local em dados de fixture e bases descartáveis. Não acessou banco real nem constitui validação de produção.
