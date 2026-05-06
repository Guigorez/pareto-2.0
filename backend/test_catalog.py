import sys
import os
sys.path.append(os.getcwd())
from app.core.dependencies import get_tenant_db_sync
from app.modules.inventory.product_profile_service import ProductProfileService

# We need a Request mock.
class MockState:
    company = {"id": 1}

class MockRequest:
    state = MockState()

session_gen = get_tenant_db_sync(request=MockRequest())
session = next(session_gen)
try:
    res = ProductProfileService.list_catalog(session, 1)
    print("Success. Found", len(res), "items.")
except Exception as e:
    import traceback
    traceback.print_exc()
finally:
    try:
        next(session_gen)
    except StopIteration:
        pass
