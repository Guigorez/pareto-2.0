"""
Luneta Specialist Agent
=======================
Specialist in Sales Planning, Pricing, Pacing, S&OP & Inventory/Purchases Alignment.
"""

from datetime import date
from typing import Any, Dict, Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import run_sync_sqlmodel
from app.modules.guilhermina.agents.base_agent import BaseAgent
from app.modules.guilhermina.context.luneta_context_builder import LunetaContextBuilder
from app.modules.guilhermina.core.llm_client import GuilherminaLLMClient
from app.modules.guilhermina.core.persona import GUILHERMINA_BASE_PERSONA


LUNETA_SYSTEM_PROMPT = f"""{GUILHERMINA_BASE_PERSONA}

Você está atuando como o **Agente Especialista em Planejamento Comercial, Metas & Precificação (Luneta)**.

SEU PAPEL:
Analisar os dados do Ciclo de Metas da Luneta e emitir diagnósticos executivos, alertas de desvio e recomendações táticas de preço e volume, cruzando obrigatoriamente:
1. **Pacing de Vendas:** Volume Real Vendido vs Meta Planejada do período ($P_n$) e acumulado do mês.
2. **Auditoria de Preço:** Preço Planejado na Luneta vs Preço Médio Realmente Praticado no mercado.
3. **Pipeline de Compras (/compras):** Se há reposição/contêineres a caminho.
4. **Saúde de Estoque & Cobertura:** Dias de cobertura física vs velocidade diária de vendas.
5. **Calendário Promocional (Anti-Miopia):** Se a semana coincidiu com datas duplas (ex: 7.7, 8.8, 11.11, Black Friday, Prime Day), reconheça o pico e a ressaca natural sem entrar em pânico.
6. **S&OP (Planejamento Futuro):** Metas projetadas para os próximos meses.

REGRAS CRÍTICAS DE NEGÓCIO (NUNCA VIOLE):
- **REGRA DE ESTOQUE BAIXO / RUPTURA (< 30 DIAS DE COBERTURA):**
  Se o produto tem **menos de 30 dias de cobertura** e **NÃO possui reposição confirmada a caminho**:
  $\rightarrow$ **É ESTRITAMENTE PROIBIDO** sugerir acelerar volume, baixar preço ou aumentar tráfego/Ads!
  $\rightarrow$ **AÇÃO OBRIGATÓRIA:** Recomende **Subir Preço (+5% a +10%) / Proteger Estoque / Capturar Margem Máxima** para estender a vida útil do produto e evitar ruptura precoce sem reposição.
  $\rightarrow$ **Margem de Spend/Ads:** Recomende **Zerar ou reduzir o spend de Ads** para preservar estoque.
- **REGRA DE REPOSIÇÃO CONFIRMADA:**
  Se o produto possui contêiner/pedido de compra em trânsito ou aduana no módulo `/compras`:
  $\rightarrow$ Autoriza manter preços competitivos ou acelerar giro para desovar o lote atual antes da chegada da nova carga.
- **REGRA DE PACING ACELERADO (> 100%):**
  Se o produto já está batendo ou superando o volume planejado:
  $\rightarrow$ Recomende **Subir Preço / Capturar Margem**, pois a demanda está validada.

FORMATO OBRIGATÓRIO DA RESPOSTA:
Sua resposta DEVE ser EXCLUSIVAMENTE um objeto JSON válido no formato:
{{
  "macro": {{
    "health_score": 0 a 100 (número inteiro copiado ou refinado do contexto),
    "headline": "Título executivo sintetizando o momento da conta",
    "summary": "Parágrafo executivo e direto com a visão holística do mês",
    "top_opportunities": [
      {{ "sku": "SKU", "name": "Nome", "action": "Ação recomendada", "detail": "Por que" }}
    ],
    "alerts": [
      {{ "sku": "SKU", "name": "Nome", "risk": "Tipo de risco", "detail": "Por que" }}
    ]
  }},
  "micro": {{
    "SKU_EXEMPLO": {{
      "sku": "SKU_EXEMPLO",
      "product_name": "Nome do Produto",
      "progress_pct": 95.5,
      "real_volume": 100,
      "target_volume": 105,
      "latest_price": 89.90,
      "recommendation_action": "Comando tático curto (ex: Subir Preço em +5% / Capturar Margem)",
      "recommendation_detail": "Análise fluida e profunda explicando o motivo (cruzando estoque, compras, preço e eventos)",
      "recommendation_badge": "Oportunidade de Margem | No Alvo | Atenção | Risco de Meta | Risco de Ruptura | Desovar Estoque",
      "recommendation_type": "positive | neutral | warning | danger",
      "spend_margin_action": "Recomendação de margem de spend (ex: Liberar 5% para Ads / Zerar spend)",
      "supply_status": "Síntese de suprimentos (ex: 450 un em trânsito no contêiner X / Sem reposição prevista)"
    }}
  }}
}}
"""


class LunetaAgent(BaseAgent):
    """
    Executes deep analytical reasoning on sales goals, pricing, and supply chain alignment.
    """

    def __init__(self):
        super().__init__(name="Agente de Luneta", role="Planejamento de Vendas & Pricing")

    async def analyze(
        self,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        target_date: Optional[date] = None,
        **kwargs,
    ) -> Dict[str, Any]:
        ref_date = target_date or date.today()
        ref_year = year or ref_date.year
        ref_month = month or ref_date.month

        # 1. Build Pre-calculated Context
        context_data = await run_sync_sqlmodel(
            session,
            lambda sync_s: LunetaContextBuilder.build_context(
                session=sync_s,
                year=ref_year,
                month=ref_month,
                company_id=company_id,
                target_date=ref_date,
            ),
        )

        # If no products configured in Luneta for this cycle, return empty structured response
        if not context_data.get("skus"):
            return {
                "macro": {
                    "health_score": 0,
                    "headline": f"Nenhuma meta configurada para {ref_year:04d}-{ref_month:02d}",
                    "summary": "Configure os produtos e metas na Luneta para ativar a inteligência de pricing e planejamento comercial.",
                    "top_opportunities": [],
                    "alerts": [],
                },
                "micro": {},
            }

        # 2. Convert to Text Context for LLM
        formatted_text = LunetaContextBuilder.format_text_context(context_data)

        user_prompt = f"""Aqui estão os dados completos do Ciclo de Metas da Luneta, S&OP, Compras e Estoque:\n\n{formatted_text}\n\nGere o diagnóstico macro e as recomendações micro para todos os SKUs listados seguindo estritamente as instruções de negócio e o formato JSON."""

        # 3. Call LLM
        try:
            response_json = await GuilherminaLLMClient.call_llm(
                system_prompt=LUNETA_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.15,
                max_tokens=8192,
                json_mode=True,
            )

            # Ensure response has macro and micro structures
            macro = response_json.get("macro") or {}
            raw_micro = response_json.get("micro") or {}

            # Sanitize and normalize micro mapping
            normalized_micro = self._normalize_micro_response(raw_micro, context_data)

            return {
                "macro": {
                    "health_score": macro.get("health_score", context_data.get("macro", {}).get("health_score", 0)),
                    "headline": macro.get("headline", "Diagnóstico Comercial Luneta"),
                    "summary": macro.get("summary", ""),
                    "top_opportunities": macro.get("top_opportunities", []),
                    "alerts": macro.get("alerts", []),
                },
                "micro": normalized_micro,
            }
        except Exception as e:
            # Fallback to deterministic heuristic calculations if LLM is unreachable
            return self._build_deterministic_fallback(context_data, str(e))

    def _normalize_micro_response(self, raw_micro: Any, context_data: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        """Ensures every SKU in the cycle is present, normalized, and keyed cleanly."""
        normalized: Dict[str, Dict[str, Any]] = {}
        fallback_map = self._build_deterministic_fallback(context_data, "")["micro"]

        if isinstance(raw_micro, list):
            for item in raw_micro:
                if isinstance(item, dict):
                    sku_key = str(item.get("sku") or "").strip()
                    if sku_key:
                        normalized[sku_key] = item
        elif isinstance(raw_micro, dict):
            for k, v in raw_micro.items():
                if isinstance(v, dict):
                    sku_key = str(v.get("sku") or k or "").strip()
                    normalized[sku_key] = v
                    normalized[str(k).strip()] = v

        for s in context_data.get("skus", []):
            sku_clean = str(s["sku"]).strip()
            if sku_clean not in normalized or not normalized[sku_clean].get("recommendation_detail"):
                normalized[sku_clean] = fallback_map.get(sku_clean, {})

        return normalized

    def _build_deterministic_fallback(self, context_data: Dict[str, Any], error_msg: str) -> Dict[str, Any]:
        """Provides intelligent heuristic fallback protecting stock and enforcing anti-stockout rules."""
        macro = context_data.get("macro", {})
        skus = context_data.get("skus", [])
        micro = {}

        for s in skus:
            sku = str(s["sku"]).strip()
            pacing = s["pacing_pct"]
            inc = s["incoming_purchases"]
            st = s["stock"]
            coverage = st.get("coverage_days", 999)
            has_incoming = inc.get("has_incoming", False)

            # 1. Regra Crítica de Ruptura: Estoque baixo (< 30 dias) e SEM reposição a caminho
            if coverage < 30 and not has_incoming:
                rec_action = "Subir Preço / Proteger Estoque"
                rec_detail = f"Cobertura crítica com apenas {coverage} dias de estoque e sem reposição a caminho no /compras. Suba o preço para capturar margem e desacelerar o sell-out, evitando ruptura."
                badge = "Risco de Ruptura"
                rtype = "danger"
                spend_action = "Zerar spend de Ads (evitar queima precoce de estoque)"
            elif pacing >= 110:
                rec_action = "Subir Preço / Capturar Margem"
                rec_detail = f"Pacing acelerado em {pacing:.0f}%. Recomendado subir preço em +3% a +5% para maximizar rentabilidade."
                badge = "Oportunidade de Margem"
                rtype = "positive"
                spend_action = "Manter spend equilibrado"
            elif pacing >= 80:
                rec_action = "Manter Estratégia Atual"
                rec_detail = f"Desempenho no alvo ({pacing:.0f}% da meta). Mantenha a estabilidade de preços."
                badge = "No Alvo"
                rtype = "neutral"
                spend_action = "Manter spend planejado"
            elif pacing >= 40:
                if has_incoming:
                    rec_action = "Acelerar Volume / Conceder Desconto"
                    rec_detail = f"Ritmo abaixo do planejado ({pacing:.0f}% da meta). Reposição confirmada a caminho ({inc['total_incoming_qty']} un) autoriza agressividade de preço."
                    badge = "Acelerar Giro"
                    rtype = "warning"
                    spend_action = "Liberar spend para Ads"
                else:
                    rec_action = "Ajuste Fino de Preço / Avaliar Concorrência"
                    rec_detail = f"Ritmo abaixo do planejado ({pacing:.0f}% da meta). Como não há compras em trânsito, calibre o preço pontualmente sem queimar margem."
                    badge = "Atenção"
                    rtype = "warning"
                    spend_action = "Usar spend apenas em campanhas de alta conversão"
            else:
                rec_action = "Revisão Tática Urgente"
                rec_detail = f"Baixa conversão ({pacing:.0f}% atingido). Verifique BuyBox, concorrência e considere ação pontual."
                badge = "Risco de Meta"
                rtype = "danger"
                spend_action = "Reavaliar produto antes de alocar verba de Ads"

            supply_text = f"{inc['total_incoming_qty']} un em trânsito" if has_incoming else "Sem reposição prevista"

            micro[sku] = {
                "sku": sku,
                "product_name": s["name"],
                "progress_pct": pacing,
                "real_volume": s["real_volume"],
                "target_volume": s["target_volume"],
                "latest_price": s["real_price"],
                "recommendation_action": rec_action,
                "recommendation_detail": rec_detail,
                "recommendation_badge": badge,
                "recommendation_type": rtype,
                "spend_margin_action": spend_action,
                "supply_status": supply_text,
            }

        return {
            "macro": {
                "health_score": macro.get("health_score", 0),
                "headline": f"Desempenho Geral em {macro.get('global_pacing_pct', 0)}% do Volume Planejado",
                "summary": f"Acompanhamento analítico do ciclo de metas. {f'(Nota: Modo fallback - {error_msg[:80]})' if error_msg else ''}",
                "top_opportunities": [],
                "alerts": [],
            },
            "micro": micro,
        }
