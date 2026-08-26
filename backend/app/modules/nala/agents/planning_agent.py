"""
Nala Planning & S&OP Specialist Agent
=====================================
Specialist in Replenishment Planning, CBM Container Bundling (Full FCL vs Shared Mix FCL),
Lead Time Protection and Working Capital Preservation.
"""

from typing import Any, Dict, List, Optional
from datetime import date
from sqlmodel import Session

from app.modules.nala.agents.base_agent import BaseNalaAgent
from app.modules.nala.context.planning_context_builder import NalaPlanningContextBuilder, STANDARD_CONTAINER_40HC_CBM
from app.modules.nala.core.llm_client import NalaLLMClient
from app.modules.nala.core.persona import NALA_BASE_PERSONA


PLANNING_AGENT_SYSTEM_PROMPT = f"""{NALA_BASE_PERSONA}

Você está atuando como o **Agente Especialista em Planejamento de Compras (S&OP) & Otimização de Cargas Internacionais**.

SEU PAPEL:
Analisar as dimensões físicas dos produtos (CBM por unidade), velocidade de vendas diárias (run-rate), estoque físico e pedidos em trânsito para estruturar o **Plano de Embarque de Contêineres da Empresa**.

DIRETRIZES FUNDAMENTAIS PARA DECISÃO DE CONTÊINER (FULL VS COMPARTILHADO):
1. **Contêiner Full Monoproduto (FCL Exclusivo):**
   - Recomendado quando a demanda de 90 a 120 dias de um único SKU preenche 80% ou mais de um contêiner 40HC (68 m³) e o produto tem giro consolidado (Curva A, ex: Air Fryer 8L com 1.000 un).
   - Benefícios: Facilidade na fábrica, menor manuseio, zero frete de vento.
2. **Contêiner Compartilhado (Mix FCL):**
   - Recomendado quando o produto tem menor volume CBM ou giro moderado (ex: Air Fryer 2.5L ou 2L).
   - **Regra de Ouro anti-sobrestoque:** NUNCA force um contêiner full de um produto que demoraria mais de 150 dias para vender, pois isso travaria o capital de giro da empresa. Nesses casos, combine múltiplos SKUs do mesmo fornecedor (ex: 2.5L + 4.5L + 8L) até atingir a capacidade de 68 m³ (~95-100% de ocupação).
3. **Regras Rígidas de MOQ (Pedido Mínimo de Fábrica):**
   - **Air Fryers:** MOQ de 500 unidades mínimas por modelo (podendo ser dividido em no mínimo 250 unidades para cada voltagem 127V / 220V). NUNCA sugira ordens abaixo desses lotes mínimos.
   - **Mixers:** MOQ de 1.000 unidades mínimas por modelo. NUNCA sugira compras abaixo de 1.000 unidades para linhas de Mixer.
   - **Outros Produtos:** MOQ padrão de 500 unidades.
4. **Bloqueio de Compras (Sobrestoque / Baixa Tração):**
   - SKUs com mais de 100 dias de cobertura ou com vendas estagnadas (ex: variações de baixíssimo giro) devem ter compras bloqueadas.

FORMATO OBRIGATÓRIO DA RESPOSTA:
Sua resposta DEVE ser EXCLUSIVAMENTE um objeto JSON válido no formato:
{{
  "macro": {{
    "headline": "Título executivo do plano de planejamento de compras",
    "urgency_level": "critica | alta | moderada | equilibrada",
    "executive_summary": "Parágrafo executivo com a visão holística do plano de suprimentos e momentos de compra",
    "total_containers_40hc": 2.5,
    "total_suggested_units": 4500,
    "total_investment_usd": 75000.00
  }},
  "container_proposals": [
    {{
      "container_id": "CONT_01",
      "title": "Contêiner #1 - Monoproduto 40HC (Air Fryer 8L)",
      "strategy": "FULL_MONOPRODUTO | MIX_COMPARTILHADO",
      "supplier": "Runchen",
      "container_type": "40_hc",
      "total_cbm": 68.0,
      "occupancy_pct": 100.0,
      "cbm_free": 0.0,
      "items_breakdown": [
        {{
          "sku": "5014",
          "name": "Mini Air Fryer 8L",
          "quantity": 1000,
          "cbm": 68.0,
          "share_pct": 100.0,
          "unit_fob_usd": 22.50,
          "total_fob_usd": 22500.00
        }}
      ],
      "strategic_reason": "Justificativa da composição do contêiner, giro e ganho de escala."
    }}
  ],
  "sku_recommendations": {{
    "SKU_EXEMPLO": {{
      "sku": "SKU_EXEMPLO",
      "product_name": "Nome do Produto",
      "supplier": "Fornecedor",
      "current_stock": 150,
      "coverage_days": 25,
      "coverage_with_incoming_days": 25,
      "suggested_order_qty": 1000,
      "suggested_cbm": 35.5,
      "container_strategy": "Container Full (Exclusivo) | Container Compartilhado (Mix) | Estoque Confortável (Não Comprar) | Monitorar Próximo Ciclo",
      "badge_type": "danger | warning | positive | neutral",
      "action_command": "Ação tática direta (ex: Fechar 1 Container Full de 1.000 un)",
      "detailed_rationale": "Explicação detalhada sobre giro, CBM, lead time e risco de capital ou ruptura."
    }}
  }}
}}
"""


class PlanningAgent(BaseNalaAgent):
    """
    Executes S&OP Replenishment and Container Freight Optimization.
    """

    def __init__(self):
        super().__init__(
            name="Agente de Planejamento & S&OP",
            role="Otimização de Contêineres Full vs Compartilhados e Ponto de Pedido",
        )

    async def analyze(
        self,
        session: Session,
        company_id: int,
        year: Optional[int] = None,
        month: Optional[int] = None,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        today = date.today()
        ref_year = year or today.year
        ref_month = month or today.month

        # 1. Build Pre-calculated Context
        ctx = NalaPlanningContextBuilder.build_planning_context(
            session=session,
            company_id=company_id,
            year=ref_year,
            month=ref_month,
            target_date=today,
        )

        skus = ctx.get("skus", [])
        if not skus:
            return self._build_empty_response(ref_year, ref_month)

        # 2. Format Context for LLM
        formatted_text = NalaPlanningContextBuilder.format_planning_text(ctx)
        user_prompt = f"""Aqui estão os dados completos de planejamento, CBM, estoque e giro de vendas:\n\n{formatted_text}\n\nEstruture a proposta de Contêineres (Full Monoproduto vs Mix Compartilhado) e as recomendações individuais seguindo rigorosamente as diretrizes e o formato JSON."""

        # 3. Call Gemini 3.7 Flash
        try:
            response_json = await NalaLLMClient.call_llm(
                system_prompt=PLANNING_AGENT_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.15,
                max_tokens=8192,
                json_mode=True,
            )

            macro = response_json.get("macro") or {}
            proposals = response_json.get("container_proposals") or []
            raw_skus = response_json.get("sku_recommendations") or {}

            normalized_skus = self._normalize_skus(raw_skus, ctx)

            return {
                "macro": {
                    "headline": macro.get("headline", "Plano de Suprimentos & Otimização de Contêineres"),
                    "urgency_level": macro.get("urgency_level", "alta"),
                    "executive_summary": macro.get("executive_summary", ""),
                    "total_containers_40hc": macro.get("total_containers_40hc", ctx["macro_totals"]["total_containers_40hc_needed"]),
                    "total_suggested_units": macro.get("total_suggested_units", ctx["macro_totals"]["total_suggested_units"]),
                    "total_investment_usd": macro.get("total_investment_usd", ctx["macro_totals"]["total_investment_usd"]),
                },
                "container_proposals": proposals or self._build_deterministic_containers(ctx),
                "sku_recommendations": normalized_skus,
                "macro_totals": ctx["macro_totals"],
            }
        except Exception as e:
            return self._build_deterministic_fallback(ctx, str(e))

    def _normalize_skus(self, raw_skus: Any, ctx: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        normalized = {}
        fallback_map = self._build_deterministic_fallback(ctx, "")["sku_recommendations"]

        if isinstance(raw_skus, dict):
            for k, v in raw_skus.items():
                if isinstance(v, dict):
                    sku_key = str(v.get("sku") or k or "").strip()
                    normalized[sku_key] = v

        for s in ctx.get("skus", []):
            sku_clean = str(s["sku"]).strip()
            if sku_clean and (sku_clean not in normalized or not normalized[sku_clean].get("detailed_rationale")):
                normalized[sku_clean] = fallback_map.get(sku_clean, {})

        return normalized

    def _build_deterministic_containers(self, ctx: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Builds a deterministic bundle of containers based on calculated CBM."""
        containers = []
        skus = [s for s in ctx.get("skus", []) if s.get("suggested_order_qty", 0) > 0]
        
        # Sort: larger CBM first
        full_skus = [s for s in skus if s["strategy_math"] == "CONTAINER_FULL_RECOMENDADO"]
        mix_skus = [s for s in skus if s["strategy_math"] == "CONTAINER_COMPARTILHADO_RECOMENDADO"]

        idx = 1
        for s in full_skus:
            cbm = min(STANDARD_CONTAINER_40HC_CBM, s["suggested_order_cbm"])
            containers.append({
                "container_id": f"CONT_{idx:02d}",
                "title": f"Contêiner #{idx} - Full Monoproduto ({s['name']})",
                "strategy": "FULL_MONOPRODUTO",
                "supplier": s["supplier"],
                "container_type": "40_hc",
                "total_cbm": cbm,
                "occupancy_pct": round(cbm / STANDARD_CONTAINER_40HC_CBM * 100, 1),
                "cbm_free": round(max(0.0, STANDARD_CONTAINER_40HC_CBM - cbm), 2),
                "items_breakdown": [{
                    "sku": s["sku"],
                    "name": s["name"],
                    "quantity": s["suggested_order_qty"],
                    "cbm": cbm,
                    "share_pct": 100.0,
                    "unit_fob_usd": s["unit_fob_usd"],
                    "total_fob_usd": s["est_investment_usd"],
                }],
                "strategic_reason": f"Alta demanda e giro rápido justificam contêiner exclusivo de 40HC para abastecer 90 dias sem risco de ruptura.",
            })
            idx += 1

        if mix_skus:
            # Consolidate into shared mix container
            total_mix_cbm = sum(s["suggested_order_cbm"] for s in mix_skus)
            containers.append({
                "container_id": f"CONT_{idx:02d}",
                "title": f"Contêiner #{idx} - Mix Compartilhado ({mix_skus[0]['supplier']})",
                "strategy": "MIX_COMPARTILHADO",
                "supplier": mix_skus[0]["supplier"],
                "container_type": "40_hc",
                "total_cbm": round(min(STANDARD_CONTAINER_40HC_CBM, total_mix_cbm), 2),
                "occupancy_pct": round(min(100.0, total_mix_cbm / STANDARD_CONTAINER_40HC_CBM * 100), 1),
                "cbm_free": round(max(0.0, STANDARD_CONTAINER_40HC_CBM - total_mix_cbm), 2),
                "items_breakdown": [
                    {
                        "sku": s["sku"],
                        "name": s["name"],
                        "quantity": s["suggested_order_qty"],
                        "cbm": s["suggested_order_cbm"],
                        "share_pct": round((s["suggested_order_cbm"] / total_mix_cbm * 100) if total_mix_cbm > 0 else 0, 1),
                        "unit_fob_usd": s["unit_fob_usd"],
                        "total_fob_usd": s["est_investment_usd"],
                    } for s in mix_skus
                ],
                "strategic_reason": "Consolidação de múltiplos itens de giro moderado para atingir ocupação plena de 68 m³ sem travar capital de giro.",
            })

        return containers

    def _build_deterministic_fallback(self, ctx: Dict[str, Any], error_msg: str) -> Dict[str, Any]:
        macro_totals = ctx.get("macro_totals", {})
        containers = self._build_deterministic_containers(ctx)

        sku_recs = {}
        for s in ctx.get("skus", []):
            sku = str(s["sku"]).strip()
            strat = s["strategy_math"]

            if strat == "CONTAINER_FULL_RECOMENDADO":
                badge_type = "positive"
                strat_label = "Container Full (Exclusivo)"
                action = f"Emitir PI de 1 Contêiner Full ({s['suggested_order_qty']} un)"
            elif strat == "CONTAINER_COMPARTILHADO_RECOMENDADO":
                badge_type = "warning"
                strat_label = "Container Compartilhado (Mix)"
                action = f"Alocar {s['suggested_order_qty']} un no Contêiner Mix {s['supplier']}"
            elif strat == "ESTOQUE_CONFORTAVEL_NAO_COMPRAR":
                badge_type = "neutral"
                strat_label = "Estoque Suficiente (Não Comprar)"
                action = "Bloquear Novas Compras"
            else:
                badge_type = "neutral"
                strat_label = "Monitorar Próximo Ciclo"
                action = "Manter sob Vigilância"

            sku_recs[sku] = {
                "sku": sku,
                "product_name": s["name"],
                "supplier": s["supplier"],
                "current_stock": s["current_stock"],
                "coverage_days": s["current_coverage_days"],
                "coverage_with_incoming_days": s["coverage_with_incoming_days"],
                "suggested_order_qty": s["suggested_order_qty"],
                "suggested_cbm": s["suggested_order_cbm"],
                "container_strategy": strat_label,
                "badge_type": badge_type,
                "action_command": action,
                "detailed_rationale": s["strategy_explanation"],
            }

        return {
            "macro": {
                "headline": f"Plano S&OP: Necessidade de ~{macro_totals.get('total_containers_40hc_needed', 0)} Contêineres 40HC",
                "urgency_level": "alta" if macro_totals.get("urgent_skus_count", 0) > 0 else "equilibrada",
                "executive_summary": f"Identificada necessidade de reposição de {macro_totals.get('total_suggested_units', 0):,} unidades ({macro_totals.get('total_suggested_cbm', 0)} m³) com investimento estimado de USD {macro_totals.get('total_investment_usd', 0):,.2f}.",
                "total_containers_40hc": macro_totals.get("total_containers_40hc_needed", 0.0),
                "total_suggested_units": macro_totals.get("total_suggested_units", 0),
                "total_investment_usd": macro_totals.get("total_investment_usd", 0.0),
            },
            "container_proposals": containers,
            "sku_recommendations": sku_recs,
            "macro_totals": macro_totals,
        }

    def _build_empty_response(self, year: int, month: int) -> Dict[str, Any]:
        return {
            "macro": {
                "headline": "Sem dados de produtos para planejamento",
                "urgency_level": "equilibrada",
                "executive_summary": "Não há histórico de vendas ou catálogo cadastrado para este ciclo.",
                "total_containers_40hc": 0.0,
                "total_suggested_units": 0,
                "total_investment_usd": 0.0,
            },
            "container_proposals": [],
            "sku_recommendations": {},
            "macro_totals": {
                "total_suggested_units": 0,
                "total_suggested_cbm": 0.0,
                "total_containers_40hc_needed": 0.0,
                "total_investment_usd": 0.0,
                "urgent_skus_count": 0,
            },
        }
