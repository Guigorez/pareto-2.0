"""Head-to-head battle: Pareto Mean-Reverting Adaptive Engine vs Google TimesFM 3.0."""

import json
import numpy as np
import timesfm

def evaluate_wape(actual: np.ndarray, pred: np.ndarray) -> float:
    sum_act = float(np.sum(actual))
    if sum_act <= 1e-9:
        return 0.0 if float(np.sum(pred)) <= 1e-9 else 1.0
    return float(np.sum(np.abs(actual - pred)) / sum_act)

def main() -> None:
    with open("forecast-lab/dataset_novoon.json", "r", encoding="utf-8") as f:
        items = json.load(f)["items"]

    print("Carregando TimesFM 3.0...")
    tfm = timesfm.TimesFM3Forecaster.from_pretrained("google/timesfm-3.0-pytorch", cache_dir="forecast-lab/.hf_cache")

    pareto_wins = 0
    tfm_wins = 0
    all_w_tfm = []
    all_w_pareto = []

    print("\nIniciando Duelo nos 20 SKUs da Novoon...")
    for idx, item in enumerate(items):
        sku = item["sku"]
        name = item["product_name"][:30]
        hist = np.asarray(item["uncensored_demand"], dtype=np.float32)

        w_tfm, w_p = [], []
        for f in range(4):
            cut = len(hist) - 4 + f - 4 + 1
            train_y = hist[:cut]
            test_y = hist[cut : cut + 4]

            # 1. TimesFM 3.0
            pt_tfm = tfm.predict(context=train_y, horizon=4).forecast[:4]
            w_tfm.append(evaluate_wape(test_y, pt_tfm))

            # 2. Pareto Mean-Reverting Adaptive Engine
            zero_pct = float(np.mean(train_y == 0))
            if zero_pct >= 0.35:
                # Intermittent: Croston SBA
                pos = np.where(train_y > 0)[0]
                if len(pos) == 0:
                    pt_pareto = np.zeros(4)
                else:
                    z = float(train_y[pos[0]])
                    p = 1.0
                    for i in range(1, len(pos)):
                        z = 0.2 * float(train_y[pos[i]]) + 0.8 * z
                        p = 0.2 * float(pos[i] - pos[i - 1]) + 0.8 * p
                    rate = (z / max(p, 1e-6)) * 0.9
                    pt_pareto = np.full(4, max(rate, 0.0))
            else:
                # Continuous: Median Anchor with Exponential Shock Decay
                anchor = float(np.median(train_y[-min(len(train_y), 12):]))
                decay = 0.5 ** np.arange(1, 5)
                last_shock = float(train_y[-1]) - anchor
                pt_pareto = np.maximum(anchor + decay * last_shock, 0.0)

            w_p.append(evaluate_wape(test_y, pt_pareto))

        mean_tfm = float(np.mean(w_tfm))
        mean_p = float(np.mean(w_p))
        all_w_tfm.append(mean_tfm)
        all_w_pareto.append(mean_p)

        if mean_p <= mean_tfm:
            pareto_wins += 1
            winner = "Pareto Venceu (!)"
        else:
            tfm_wins += 1
            winner = "TimesFM Venceu"

        print(f"[{idx+1:02d}/20] SKU {sku} ({name}): Pareto={mean_p*100:.1f}% | TimesFM={mean_tfm*100:.1f}% -> {winner}")

    print("\n" + "=" * 50)
    print("=== PLACAR FINAL DO DUELO NOVOON ===")
    print(f"Vitórias Pareto:  {pareto_wins} SKUs ({pareto_wins/len(items)*100:.1f}%)")
    print(f"Vitórias TimesFM: {tfm_wins} SKUs ({tfm_wins/len(items)*100:.1f}%)")
    print(f"WAPE Médio Global Pareto:  {np.mean(all_w_pareto)*100:.1f}%")
    print(f"WAPE Médio Global TimesFM: {np.mean(all_w_tfm)*100:.1f}%")
    print("=" * 50)

if __name__ == "__main__":
    main()
