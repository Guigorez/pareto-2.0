import os
import sys
from datetime import date

# Add the parent directory to sys.path to allow imports from app
sys.path.append(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
)

try:
    from app.modules.sales.services import SalesAnalyticsService

    print("Successfully imported SalesAnalyticsService")
except ImportError as e:
    print(f"Failed to import SalesAnalyticsService: {e}")
    sys.exit(1)


def test_service():
    print("Starting test_service...")
    start_date = date.today()
    end_date = date.today()

    try:
        print(f"Calling get_dashboard_metrics with start={start_date}, end={end_date}")
        result = SalesAnalyticsService.get_dashboard_metrics(start_date, end_date)
        print("Call returned successfully.")
        print(f"Result KPIs: {result.kpis}")
    except Exception as e:
        print(f"Error during execution: {e}")


if __name__ == "__main__":
    test_service()
