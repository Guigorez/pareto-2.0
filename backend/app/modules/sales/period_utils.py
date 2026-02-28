from datetime import date, timedelta
from typing import TypedDict


class PeriodDict(TypedDict):
    number: int
    start: str
    end: str
    days_in_month: int

# Fixed anchor: Period 283 starts 22/10/2025
ANCHOR_DATE = date(2025, 10, 22)
ANCHOR_PERIOD = 283

def get_period_number(d: date) -> int:
    """Returns the period number for a given date"""
    diff_days = (d - ANCHOR_DATE).days
    return ANCHOR_PERIOD + (diff_days // 7)

def get_period_dates(period_number: int) -> tuple[date, date]:
    """Returns the start and end dates for a given period number"""
    period_diff = period_number - ANCHOR_PERIOD
    start = ANCHOR_DATE + timedelta(days=period_diff * 7)
    end = start + timedelta(days=6)
    return start, end

def get_periods_for_month(year: int, month: int) -> list[PeriodDict]:
    """
    Returns all periods that belong to a given month.
    A period belongs to a month if the majority of its days (>= 4)
    fall within that calendar month.
    """
    first_day = date(year, month, 1)
    
    # Calculate last day of the month
    if month == 12:
        last_day = date(year + 1, 1, 1) - timedelta(days=1)
    else:
        last_day = date(year, month + 1, 1) - timedelta(days=1)
        
    first_period_num = get_period_number(first_day)
    last_period_num = get_period_number(last_day)
    
    periods: list[PeriodDict] = []
    
    for p in range(first_period_num, last_period_num + 2):
        start, end = get_period_dates(p)
        
        # Calculate overlap with the target month
        overlap_start = max(start, first_day)
        overlap_end = min(end, last_day)
        
        if overlap_start <= overlap_end:
            overlap_days = (overlap_end - overlap_start).days + 1
            if overlap_days >= 4 and start.month == (month - 1 if month > 1 else 12) or start.month == month:
                 # It belongs to this month! Wait, the exact JS logic says: 
                 # if (overlapDays >= 4 && (overlapStart.getMonth() === month - 1))
                 # In python, overlap_start.month == month
                 if overlap_days >= 4 and overlap_start.month == month:
                     periods.append({
                         "number": p,
                         "start": start.isoformat(),
                         "end": end.isoformat(),
                         "days_in_month": overlap_days
                     })
                 
    return periods

def get_current_period() -> int:
    return get_period_number(date.today())
