import sys
try:
    from app.modules.purchase.router_operation import router
    print("Imports successful. Syntax is likely valid.")
except ImportError as e:
    print(f"ImportError: {e}")
except SyntaxError as e:
    print(f"SyntaxError: {e}")
except Exception as e:
    print(f"Error: {e}")
