print("Starting import check...")
try:
    print("Attempting to import app.main...")
    import app.main
    print("Import successful!")
except Exception as e:
    print(f"Import failed: {e}")
    import traceback
    traceback.print_exc()
except BaseException as e:
    print(f"System error: {e}")
    import traceback
    traceback.print_exc()
