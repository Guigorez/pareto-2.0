"""
Nala Procurement & Replenishment Specialist Agent
=================================================
Specialist in S&OP Demand Planning, Stockout Prevention, Safety Stock & Purchase Suggestions.
"""

from typing import Any, Dict, List, Optional
from datetime import date
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import run_sync_sqlmodel
from app.modules.nala.agents.base_agent import BaseNalaAgent
from app.modules.nala.core.llm_client import NalaLLMClient
from app.modules.nala.core.persona import NALA_BASE_PERSONA
from app.modules.guilhermina.context.luneta_context_builder import LunetaContextBuilder


PROCUREMENT_AGENT_SYSTEM_PROMPT = f"""{NALA_BASE_PERSONA}

Você está atuando como o **Agente Especialista em Sugestão de Reposição & Planejamento de Compras (S&OP)**.

SEU PAPEL:
Cruzar estoque físico atual, velocidade média de vendas (run-rate), pipeline de pedidos em trânsito e metas futuras de S&OP para:
1. **Identificar Risco de Ruptura Iminente:** SKUs com menos de 45 dias de cobertura sem reposição suficiente a caminho.
2. **Sugerir Quantidades de Compra:** Considerando o Lead Time da China (90 a 120 dias entre pedido, fabricação, transporte marítimo e desembaraço aduaneiro).
3. **Calcular Volume CBM Estimado (100% Contêineres 40HC de 68 m³):** A empresa importa EXCLUSIVAMENTE contêineres 40HC. NUNCA sugira contêineres menores (como 20ft) ou carga fracionada LCL.
4. **Evitar Sobrestoque / Capital Travado:** Itens com mais de 120 dias de cobertura devem ter compras bloqueadas ou postergadas.

FORMATO OBRIGATÓRIO DA RESPOSTA:
Sua resposta DEVE ser EXCLUSIVAMENTE um objeto JSON válido no formato:
{{
  "summary": {{
    "headline": "Título executivo do plano de compras",
    "total_suggested_units": 15000,
    "estimated_containers_40hc": 2.5,
    "urgency_level": "critica | alta | moderada | equilibrada",
    "executive_overview": "Visão geral estratégica da necessidade de compras para os próximos ciclos"
  }},
  "suggestions": [
    {{
      "sku": "SKU_EXEMPLO",
      "product_name": "Nome do Produto",
      "current_stock": 150,
      "coverage_days": 25,
      "incoming_qty": 0,
      "suggested_order_qty": 2000,
      "priority": "urgente | regular | postergar",
      "reasoning": "Explicação fundamentada em giro, lead time e risco de ruptura",
      "action_command": "Emitir Proforma Invoice (PI) Imediatamente"
    }}
  ]
}}
"""


class ProcurementAgent(BaseNalaAgent):
    """
    Analyzes sales run-rate vs stock vs lead time to suggest purchase orders and prevent stockouts.
    """

    def __init__(self):
        super().__init__(name="Agente de Reposição & S&OP", role="Sugestão de Compras e Prevenção de Ruptura")

    async def analyze(
        self,
        session: AsyncSession,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        today = date.today()
        ref_year = year or today.year
        ref_month = month or today.month

        # Use LunetaContextBuilder to get pre-calculated sales, coverage, and stock
        context_data = await run_sync_sqlmodel(
            session,
            lambda sync_s: LunetaContextBuilder.build_context(
                session=sync_s,
                year=ref_year,
                month=ref_month,
                company_id=company_id,
                target_date=today,
            ),
        )

        skus = context_data.get("skus", [])
        if not skus:
            return {
                "summary": {
                    "headline": "Sem dados de estoque e vendas para o período",
                    "total_suggested_units": 0,
                    "estimated_containers_40hc": 0.0,
                    "urgency_level": "equilibrada",
                    "executive_overview": "Não há produtos configurados no ciclo para análise de compras.",
                },
                "suggestions": [],
            }

        # Build procurement summary prompt
        formatted_text = LunetaContextBuilder.format_text_context(context_data)
        user_prompt = f"""Aqui estão os dados de estoque, giro de vendas, pedidos em trânsito e metas:\n\n{formatted_text}\n\nGere as sugestões de compra para reposição de estoque considerando lead time de 90 dias da China."""

        try:
            response_json = await NalaLLMClient.call_llm(
                system_prompt=PROCUREMENT_AGENT_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.15,
                max_tokens=8192,
                json_mode=True,
            )
            return response_json
        except Exception as e:
            return self._build_deterministic_fallback(skus, str(e))

    def _build_deterministic_fallback(self, skus: List[Dict[str, Any]], error_msg: str) -> Dict[str, Any]:
        suggestions = []
        total_qty = 0

        for s in skus:
            st = s.get("stock", {})
            inc = s.get("incoming_purchases", {})
            cov = st.get("coverage_days", 999)
            has_inc = inc.get("has_incoming", False)
            drr = st.get("daily_run_rate", 0.0)

            if cov < 45 and not has_inc and drr > 0:
                # Suggest 90 days of sales
                order_qty = round(drr * 90)
                total_qty += order_qty
                suggestions.append({
                    "sku": str(s["sku"]).strip(),
                    "product_name": s["name"],
                    "current_stock": st.get("available", 0),
                    "coverage_days": cov,
                    "incoming_qty": inc.get("total_incoming_qty", 0),
                    "suggested_order_qty": order_qty,
                    "priority": "urgente",
                    "reasoning": f"Cobertura crítica ({cov} dias) sem pedidos em trânsito. Necessário pedido para 90 dias de giro.",
                    "action_command": "Emitir Pedido de Compra Urgente",
                })
            elif cov < 60 and drr > 0:
                order_qty = round(drr * 60)
                total_qty += order_qty
                suggestions.append({
                    "sku": str(s["sku"]).strip(),
                    "product_name": s["name"],
                    "current_stock": st.get("available", 0),
                    "coverage_days": cov,
                    "incoming_qty": inc.get("total_incoming_qty", 0),
                    "suggested_order_qty": order_qty,
                    "priority": "regular",
                    "reasoning": f"Cobertura em nível prudencial ({cov} dias). Planejar lote de reposição.",
                    "action_command": "Planejar Pedido de Compra",
                })

        return {
            "summary": {
                "headline": f"Sugestão de Reposição: {len(suggestions)} SKUs com necessidade de compra",
                "total_suggested_units": total_qty,
                "estimated_containers_40hc": round(total_qty / 3500, 1),
                "urgency_level": "alta" if any(s["priority"] == "urgente" for s in suggestions) else "moderada",
                "executive_overview": f"Identificada necessidade de reposição para {len(suggestions)} produtos para prevenir rupturas. (Modo de contingência)",
            },
            "suggestions": suggestions,
        }
