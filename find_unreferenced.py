import os
import glob
import re

backend_app_dir = "backend/app"
all_py_files = []
for root, dirs, files in os.walk(backend_app_dir):
    for f in files:
        if f.endswith(".py") and f != "__init__.py":
            all_py_files.append(os.path.join(root, f))

# Extract module names to search for
modules_to_find = []
for file in all_py_files:
    rel_path = os.path.relpath(file, "backend")
    module_path = rel_path.replace(os.path.sep, ".").replace(".py", "")
    modules_to_find.append((file, module_path, os.path.basename(file).replace('.py', '')))

unreferenced = []
for file, mod_path, base_name in modules_to_find:
    # Look for mod_path or base_name in all files
    found = False

    # Exclude files that are naturally entry points or standalone
    if base_name in ['main', 'database', 'config', 'router', 'models', 'schemas', 'service']:
        continue

    # check if 'base_name' is imported or used somewhere
    for other_file in all_py_files:
        if file == other_file: continue
        with open(other_file, 'r', encoding='utf-8') as f:
            content = f.read()
            if base_name in content or mod_path in content:
                found = True
                break

    if not found:
        unreferenced.append(file)

print("Possibly unreferenced files:")
for f in unreferenced:
    print(f)
