import os
import numpy as np
import timesfm

cache_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".hf_cache"))
os.environ["HF_HOME"] = cache_dir

print(f"Loading TimesFM 3.0 with cache_dir={cache_dir}...")
m = timesfm.TimesFM3Forecaster.from_pretrained(
    "google/timesfm-3.0-pytorch",
    cache_dir=cache_dir,
)
print("Model loaded successfully into memory!")

series = np.array([10.0, 12.0, 15.0, 14.0, 20.0, 22.0, 25.0, 28.0, 30.0, 32.0, 35.0, 38.0], dtype=np.float32)
res = m.predict(context=series, horizon=4, return_quantiles=True, make_positive=True)
print("Forecast test:", res.forecast)
print("Quantiles shape:", res.quantiles.shape if res.quantiles is not None else None)
