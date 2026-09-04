"""Provider registry for the Pareto Forecast Engine."""

from __future__ import annotations

from collections.abc import Iterable

from .providers.base import ForecastProvider
from .providers.ets import ETSProvider
from .providers.intermittent import CrostonSBAProvider
from .providers.mean_reversion import AdaptiveMeanReversionProvider
from .providers.regression import RidgeARXProvider
from .providers.statistical import MovingAverageProvider, SeasonalNaiveProvider
from .providers.timesfm import TimesFMProvider
from .schemas import ForecastRequest, ForecastResult


class ForecastEngine:
    """Route forecast requests to named, provenance-aware providers."""

    def __init__(self, providers: Iterable[ForecastProvider] | None = None) -> None:
        configured = (
            list(providers)
            if providers is not None
            else [
                SeasonalNaiveProvider(),
                MovingAverageProvider(),
                ETSProvider(),
                CrostonSBAProvider(),
                RidgeARXProvider(),
                AdaptiveMeanReversionProvider(),
                TimesFMProvider(variant="timesfm_2_5"),
                TimesFMProvider(variant="timesfm_3_research"),
            ]
        )
        if not configured:
            raise ValueError("ForecastEngine requires at least one provider")

        self._providers: dict[str, ForecastProvider] = {}
        for provider in configured:
            if provider.name in self._providers:
                raise ValueError(f"Duplicate forecast provider: {provider.name}")
            self._providers[provider.name] = provider

    @property
    def providers(self) -> tuple[str, ...]:
        """Return registered provider names in insertion order."""

        return tuple(self._providers)

    def get_provider(self, name: str) -> ForecastProvider:
        """Resolve a provider or raise a useful error."""

        try:
            return self._providers[name]
        except KeyError as exc:
            choices = ", ".join(self.providers)
            raise ValueError(
                f"Unknown forecast provider {name!r}; available: {choices}"
            ) from exc

    def describe_providers(self) -> tuple[dict[str, str], ...]:
        """Return stable capability metadata for API and agent discovery."""

        return tuple(provider.describe() for provider in self._providers.values())

    def forecast(self, request: ForecastRequest, provider: str) -> ForecastResult:
        """Generate one forecast while preserving provider provenance."""

        return self.get_provider(provider).forecast(request)
