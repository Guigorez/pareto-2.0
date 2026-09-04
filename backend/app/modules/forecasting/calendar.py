"""Deterministic retail calendar and holiday covariates for forecasting.

Provides Brazilian commercial calendar signals (Black Friday, Christmas,
Mother's Day, Valentine's Day, Father's Day, Children's Day) and national holidays
for both historical periods and future forecast horizons.
"""

from __future__ import annotations

from datetime import date, timedelta
import math
from typing import Sequence

from .series import future_periods


def _easter_date(year: int) -> date:
    """Calculate Easter Sunday using the Anonymous Gregorian (Meeus/Jones) algorithm."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l_ = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l_) // 451
    month = (h + l_ - 7 * m + 114) // 31
    day = ((h + l_ - 7 * m + 114) % 31) + 1
    return date(year, month, day)


def _brazilian_national_holidays(year: int) -> set[date]:
    """Return all fixed and mobile Brazilian national holidays for a given year."""
    easter = _easter_date(year)
    carnival = easter - timedelta(days=47)
    good_friday = easter - timedelta(days=2)
    corpus_christi = easter + timedelta(days=60)

    fixed_holidays = {
        date(year, 1, 1),  # Ano Novo
        date(year, 4, 21),  # Tiradentes
        date(year, 5, 1),  # Dia do Trabalho
        date(year, 9, 7),  # Independência do Brasil
        date(year, 10, 12),  # N. Sra. Aparecida
        date(year, 11, 2),  # Finados
        date(year, 11, 15),  # Proclamação da República
        date(year, 11, 20),  # Consciência Negra
        date(year, 12, 25),  # Natal
    }
    mobile_holidays = {carnival, good_friday, easter, corpus_christi}
    return fixed_holidays | mobile_holidays


def _black_friday_date(year: int) -> date:
    """Black Friday is the fourth Friday of November."""
    first_day = date(year, 11, 1)
    # Day of week: 0 = Mon, ..., 4 = Fri
    days_to_first_friday = (4 - first_day.weekday()) % 7
    first_friday = first_day + timedelta(days=days_to_first_friday)
    fourth_friday = first_friday + timedelta(weeks=3)
    return fourth_friday


def _mothers_day_date(year: int) -> date:
    """Mother's Day in Brazil is the second Sunday of May."""
    first_day = date(year, 5, 1)
    days_to_first_sunday = (6 - first_day.weekday()) % 7
    first_sunday = first_day + timedelta(days=days_to_first_sunday)
    return first_sunday + timedelta(weeks=1)


def _fathers_day_date(year: int) -> date:
    """Father's Day in Brazil is the second Sunday of August."""
    first_day = date(year, 8, 1)
    days_to_first_sunday = (6 - first_day.weekday()) % 7
    first_sunday = first_day + timedelta(days=days_to_first_sunday)
    return first_sunday + timedelta(weeks=1)


def _week_contains_date(
    start_date: date, target_date: date, days_in_period: int = 7
) -> bool:
    """Return True if target_date falls within [start_date, start_date + days_in_period)."""
    return start_date <= target_date < start_date + timedelta(days=days_in_period)


def build_retail_calendar_covariates(
    historical_dates: Sequence[date],
    *,
    horizon: int,
    frequency: str = "W",
) -> dict[str, list[float]]:
    """Generate deterministic retail calendar covariates for historical + future horizon.

    The length of each generated series is exactly len(historical_dates) + horizon.
    Signals produced:
      - 'retail_event_intensity': Continuous scale (0.0 to 1.0) of retail event peak.
      - 'is_holiday_week': 1.0 if the week contains a national holiday, else 0.0.
      - 'seasonality_sin': sin(2 * pi * week / 52) harmonic cycle.
      - 'seasonality_cos': cos(2 * pi * week / 52) harmonic cycle.
    """
    if not historical_dates:
        raise ValueError("historical_dates cannot be empty")
    if horizon < 0:
        raise ValueError("horizon must be non-negative")

    future_d = future_periods(historical_dates[-1], frequency, horizon)
    all_dates = list(historical_dates) + list(future_d)

    years = {d.year for d in all_dates} | {d.year + 1 for d in all_dates}
    holidays_by_year: dict[int, set[date]] = {
        year: _brazilian_national_holidays(year) for year in years
    }
    black_fridays: dict[int, date] = {year: _black_friday_date(year) for year in years}
    mothers_days: dict[int, date] = {year: _mothers_day_date(year) for year in years}
    fathers_days: dict[int, date] = {year: _fathers_day_date(year) for year in years}

    retail_event_intensity: list[float] = []
    is_holiday_week: list[float] = []
    seasonality_sin: list[float] = []
    seasonality_cos: list[float] = []

    for d in all_dates:
        y = d.year
        week_holidays = holidays_by_year.get(y, set()) | holidays_by_year.get(
            y + 1, set()
        )

        # Check holiday in this 7-day period
        has_holiday = any(
            _week_contains_date(d, hol_date, days_in_period=7)
            for hol_date in week_holidays
        )
        is_holiday_week.append(1.0 if has_holiday else 0.0)

        # Retail Event Intensity:
        # Black Friday: week of BF = 1.0, week prior = 0.5, week after (Cyber Week) = 0.6
        bf = black_fridays[y]
        is_bf_week = _week_contains_date(d, bf, 7)
        is_bf_warmup = _week_contains_date(d, bf - timedelta(days=7), 7)
        is_bf_cyber = _week_contains_date(d, bf + timedelta(days=7), 7)

        # Christmas: weeks 50 (0.5), 51 (0.9), 52 (0.7)
        iso_year, iso_week, _ = d.isocalendar()
        is_xmas_peak = iso_week == 51
        is_xmas_prep = iso_week == 50
        is_xmas_eve = iso_week == 52

        # Mother's Day: week of = 0.7, week prior = 0.4
        m_day = mothers_days[y]
        is_mothers_week = _week_contains_date(d, m_day, 7)
        is_mothers_warmup = _week_contains_date(d, m_day - timedelta(days=7), 7)

        # Father's Day: week of = 0.6
        f_day = fathers_days[y]
        is_fathers_week = _week_contains_date(d, f_day, 7)

        # Valentine's Day (12/06): week containing June 12 = 0.6
        val_day = date(y, 6, 12)
        is_val_week = _week_contains_date(d, val_day, 7)

        # Children's Day (12/10): week containing Oct 12 = 0.5
        child_day = date(y, 10, 12)
        is_child_week = _week_contains_date(d, child_day, 7)

        intensity = 0.0
        if is_bf_week:
            intensity = max(intensity, 1.0)
        elif is_xmas_peak:
            intensity = max(intensity, 0.9)
        elif is_xmas_eve:
            intensity = max(intensity, 0.7)
        elif is_mothers_week:
            intensity = max(intensity, 0.7)
        elif is_bf_cyber or is_val_week or is_fathers_week:
            intensity = max(intensity, 0.6)
        elif is_bf_warmup or is_xmas_prep or is_child_week:
            intensity = max(intensity, 0.5)
        elif is_mothers_warmup:
            intensity = max(intensity, 0.4)

        retail_event_intensity.append(intensity)

        # Harmonics
        angle = 2.0 * math.pi * (iso_week / 52.0)
        seasonality_sin.append(math.sin(angle))
        seasonality_cos.append(math.cos(angle))

    return {
        "retail_event_intensity": retail_event_intensity,
        "is_holiday_week": is_holiday_week,
        "seasonality_sin": seasonality_sin,
        "seasonality_cos": seasonality_cos,
    }


__all__ = ["build_retail_calendar_covariates"]
