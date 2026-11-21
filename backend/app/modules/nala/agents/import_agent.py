"""
Nala Import Specialist Agent
============================
Specialist in Import Operations, Container Logistics, Freight Audit & NCM Taxation.
"""

from typing import Any, Dict, Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import run_sync_sqlmodel
from app.modules.nala.agents.base_agent import BaseNalaAgent
from app.modules.nala.context.purchase_context_builder import PurchaseContextBuilder
from app.modules.nala.core.llm_client import NalaLLMClient
from app.modules.nala.core.persona import NALA_BASE_PERSONA


IMPORT_AGENT_SYSTEM_PROMPT = f"""{NALA_BASE_PERSONA}

Você está atuando como o **Agente Especialista em Processos de Importação & Auditoria de Contêineres**.

SEU PAPEL:
Analisar a operação de importação e emitir diagnósticos executivos, pareceres de viabilidade e recomendações táticas de compras, avaliando:
1. **Otimização Cúbica (100% Contêineres 40HC de 68 m³):** A empresa opera EXCLUSIVAMENTE com contêineres 40HC (High Cube de 68 m³). NUNCA sugira contêineres menores (como 20ft) ou carga fracionada LCL. O contêiner 40HC deve estar próximo de 95-100% (65-68 m³). Se estiver com espaço livre, sugira completar com produtos Curva A de alta rotação ou peças de reposição (spare parts).
2. **Auditoria de Custo FOB & Frete:** Avalie o valor total FOB, impacto do câmbio (Dólar) e peso do frete marítimo no custo unitário.
3. **Análise de Tributos por NCM:** Verifique se as alíquotas (II, IPI, PIS, COFINS, ICMS) estão coerentes ou se há risco de custos tributários elevados.
4. **Linha do Tempo (Lead Time):** Avalie as datas das fases (Planejamento, Fabricação, Estufagem, Embarque, Aduana) e aponte gargalos ou riscos de atraso.

FORMATO OBRIGATÓRIO DA RESPOSTA:
Sua resposta DEVE ser EXCLUSIVAMENTE um objeto JSON válido no formato:
{{
  "macro": {{
    "health_score": 0 a 100 (número inteiro refletindo a saúde do processo),
    "status_badge": "Otimizado | Risco de CBM | Atraso no Lead Time | Atenção Tributária | Excelente",
    "status_type": "positive | neutral | warning | danger",
    "headline": "Título executivo sintetizando o momento da operação",
    "summary": "Parágrafo executivo e direto com a visão holística do processo de importação",
    "cbm_diagnostic": "Diagnóstico de aproveitamento cúbico do(s) contêiner(es)",
    "timeline_diagnostic": "Diagnóstico de lead time e previsão de chegada no CD",
    "cost_diagnostic": "Diagnóstico de custo FOB, frete e impacto cambial",
    "key_actions": [
      {{ "title": "Ação recomendada", "detail": "Explicação do porquê e como executar", "priority": "alta | media | baixa" }}
    ]
  }},
  "items": {{
    "SKU_EXEMPLO": {{
      "sku": "SKU_EXEMPLO",
      "product_name": "Nome do Produto",
      "quantity": 1000,
      "unit_fob_usd": 15.50,
      "total_fob_usd": 15500.00,
      "cbm_share_pct": 25.4,
      "recommendation_badge": "Carga Principal | Completar Lote | Spare Part | Revisar NCM",
      "recommendation_action": "Comando tático curto (ex: Manter Volume / Aumentar Pedido)",
      "recommendation_detail": "Análise detalhada sobre este item na composição da carga e custo"
    }}
  }}
}}
"""


class ImportAgent(BaseNalaAgent):
    """
    Executes analytical audit on Import Operations and Containers.
    """

    def __init__(self):
        super().__init__(name="Agente de Importação & COMEX", role="Auditoria de Contêineres e Custos")

    async def analyze(
        self,
        session: AsyncSession,
        company_id: int,
        operation_id: Optional[int] = None,
        **kwargs: Any,
    ) -> Dict[str, Any]:
        if not operation_id:
            return {
                "macro": {
                    "health_score": 0,
                    "status_badge": "Nenhuma Operação",
                    "status_type": "neutral",
                    "headline": "Operação não especificada",
                    "summary": "Selecione uma operação de importação válida para gerar a análise da Nala.",
                    "cbm_diagnostic": "",
                    "timeline_diagnostic": "",
                    "cost_diagnostic": "",
                    "key_actions": [],
                },
                "items": {},
            }

        # 1. Build Pre-calculated Context
        ctx = await run_sync_sqlmodel(
            session,
            lambda sync_s: PurchaseContextBuilder.build_operation_context(
                session=sync_s,
                operation_id=operation_id,
                company_id=company_id,
            ),
        )

        if not ctx or not ctx.get("operation"):
            return {
                "macro": {
                    "health_score": 0,
                    "status_badge": "Não Encontrado",
                    "status_type": "warning",
                    "headline": f"Operação ID {operation_id} não encontrada",
                    "summary": "Verifique se a operação existe e pertence à empresa ativa.",
                    "cbm_diagnostic": "",
                    "timeline_diagnostic": "",
                    "cost_diagnostic": "",
                    "key_actions": [],
                },
                "items": {},
            }

        # 2. Format Text Context for LLM
        formatted_text = PurchaseContextBuilder.format_operation_text(ctx)
        user_prompt = f"""Aqui estão os dados completos da Operação de Importação:\n\n{formatted_text}\n\nGere o diagnóstico macro e as análises por item seguindo estritamente as instruções de COMEX e o formato JSON."""

        # 3. Call Gemini 3.8 Flash via NalaLLMClient
        try:
            response_json = await NalaLLMClient.call_llm(
                system_prompt=IMPORT_AGENT_SYSTEM_PROMPT,
                user_prompt=user_prompt,
                temperature=0.15,
                max_tokens=8192,
                json_mode=True,
            )

            macro = response_json.get("macro") or {}
            raw_items = response_json.get("items") or {}

            # Normalize items
            normalized_items = self._normalize_items(raw_items, ctx)

            return {
                "macro": {
                    "health_score": macro.get("health_score", 85),
                    "status_badge": macro.get("status_badge", "Otimizado"),
                    "status_type": macro.get("status_type", "positive"),
                    "headline": macro.get("headline", f"Análise da Operação: {ctx['operation'].get('name')}"),
                    "summary": macro.get("summary", ""),
                    "cbm_diagnostic": macro.get("cbm_diagnostic", ""),
                    "timeline_diagnostic": macro.get("timeline_diagnostic", ""),
                    "cost_diagnostic": macro.get("cost_diagnostic", ""),
                    "key_actions": macro.get("key_actions", []),
                },
                "items": normalized_items,
            }
        except Exception as e:
            return self._build_deterministic_fallback(ctx, str(e))

    def _normalize_items(self, raw_items: Any, ctx: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        normalized = {}
        fallback_map = self._build_deterministic_fallback(ctx, "")["items"]

        if isinstance(raw_items, dict):
            for k, v in raw_items.items():
                if isinstance(v, dict):
                    sku_key = str(v.get("sku") or k or "").strip()
                    normalized[sku_key] = v

        for it in ctx.get("items", []):
            sku_clean = str(it["sku"]).strip()
            if sku_clean and (sku_clean not in normalized or not normalized[sku_clean].get("recommendation_detail")):
                normalized[sku_clean] = fallback_map.get(sku_clean, {})

        return normalized

    def _build_deterministic_fallback(self, ctx: Dict[str, Any], error_msg: str) -> Dict[str, Any]:
        totals = ctx.get("totals", {})
        op = ctx.get("operation", {})
        cbm_occ = totals.get("cbm_occupancy_pct", 0.0)

        if cbm_occ < 80:
            status_badge = "Subutilização de CBM"
            status_type = "warning"
            cbm_diag = f"Ocupação cúbica baixa ({cbm_occ}%). Há {totals.get('cbm_remaining_cbm')} m³ disponíveis no contêiner para aproveitar o frete marítimo."
        elif cbm_occ > 102:
            status_badge = "Risco de Sobrecarga"
            status_type = "danger"
            cbm_diag = f"Volume CBM ({totals.get('total_cbm')} m³) excede a capacidade nominal do contêiner ({totals.get('container_capacity_cbm')} m³)."
        else:
            status_badge = "CBM Otimizado"
            status_type = "positive"
            cbm_diag = f"Excelente ocupação cúbica ({cbm_occ}%), garantindo eficiência no custo unitário de frete."

        items_map = {}
        for it in ctx.get("items", []):
            sku = str(it["sku"]).strip()
            items_map[sku] = {
                "sku": sku,
                "product_name": it["name"],
                "quantity": it["quantity"],
                "unit_fob_usd": it["unit_fob_usd"],
                "total_fob_usd": it["total_fob_usd"],
                "cbm_share_pct": it["cbm_share_pct"],
                "recommendation_badge": "Item Regular",
                "recommendation_action": "Manter Volume Planejado",
                "recommendation_detail": f"Item compõe {it['cbm_share_pct']}% da cubagem total da carga ({it['total_cbm']} m³). Custo FOB unitário de USD {it['unit_fob_usd']:.2f}.",
            }

        return {
            "macro": {
                "health_score": 80 if cbm_occ >= 85 else 60,
                "status_badge": status_badge,
                "status_type": status_type,
                "headline": f"Parecer COMEX: Operação {op.get('name')}",
                "summary": f"Auditoria de importação com FOB total de USD {totals.get('total_fob_usd', 0):,.2f} e {totals.get('total_qty_units', 0):,} unidades.",
                "cbm_diagnostic": cbm_diag,
                "timeline_diagnostic": "Acompanhe o cronograma de embarque e despacho aduaneiro.",
                "cost_diagnostic": f"Câmbio de referência: R$ {op.get('exchange_rate', 1.0):.2f}. Frete internacional: USD {op.get('freight_usd', 0):,.2f}.",
                "key_actions": [
                    {"title": "Validar Ocupação CBM", "detail": cbm_diag, "priority": "alta" if cbm_occ < 80 else "baixa"}
                ],
            },
            "items": items_map,
        }
