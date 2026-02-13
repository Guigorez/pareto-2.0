import sys
import os

# Add backend directory to sys.path
sys.path.append(os.getcwd())

from app.modules.config.meta_service import get_database_schema

try:
    print("Calling get_database_schema()...")
    result = get_database_schema()
    print(f"Result type: {type(result)}")
    print(f"Result length: {len(result) if isinstance(result, list) else 'N/A'}")
    print(f"Result sample: {result[:1] if isinstance(result, list) and len(result) > 0 else result}")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
