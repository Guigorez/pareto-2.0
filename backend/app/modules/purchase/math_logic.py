from app.modules.purchase.math_helpers import (
    calculate_siscomex,
    compute_item_basics,
    compute_item_profitability_and_variants,
    compute_operation_costs,
    distribute_import_costs,
    normalize_operation_inputs,
    parse_channel_config,
    resolve_channel_commission_rules,
    round_excel,
)


def calculate_operation_math(
    all_items: list,
    op,
    configs: dict,
    usd_rate: float,
    definitive_total: float = 0.0,
) -> None:
    normalize_operation_inputs(all_items, op)
    ch_cfg = parse_channel_config(configs)

    if op and getattr(op, "exchange_rate", 0) > 0:
        usd_rate = op.exchange_rate

    _, global_cbm_sum, global_nw_sum, global_payment_sum = compute_item_basics(all_items, usd_rate)
    op_costs = compute_operation_costs(all_items, op, usd_rate)
    global_enter_invoice_sum, cbm_base_to_use = distribute_import_costs(
        all_items, op, op_costs, global_cbm_sum, global_nw_sum
    )

    for item in all_items:
        compute_item_profitability_and_variants(
            item=item,
            op=op,
            op_costs=op_costs,
            ch_cfg=ch_cfg,
            usd_rate=usd_rate,
            definitive_total=definitive_total,
            global_cbm_sum=global_cbm_sum,
            global_nw_sum=global_nw_sum,
            global_payment_sum=global_payment_sum,
            global_enter_invoice_sum=global_enter_invoice_sum,
            cbm_base_to_use=cbm_base_to_use,
        )


__all__ = [
    "calculate_operation_math",
    "calculate_siscomex",
    "resolve_channel_commission_rules",
    "round_excel",
]
