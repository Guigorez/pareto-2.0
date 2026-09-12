import os
import ast
import glob

docs_dir = r'docs/estudos/pareto_mcp_viability'
md_files = glob.glob(os.path.join(docs_dir, '*.md'))

total_blocks = 0
parsed_blocks = 0
errors = []

for mf in sorted(md_files):
    fname = os.path.basename(mf)
    with open(mf, encoding='utf-8') as f:
        text = f.read()

    pos = 0
    while True:
        tag = "```python"
        p1 = text.find(tag, pos)
        if p1 == -1:
            break
        p2 = text.find("```", p1 + len(tag))
        if p2 == -1:
            break

        code = text[p1 + len(tag):p2].strip()
        pos = p2 + 3

        # Skip non-executable pseudo-code or single-line snippets if any
        if not code or code.startswith("#") and len(code.splitlines()) == 1:
            continue

        total_blocks += 1
        try:
            ast.parse(code)
            parsed_blocks += 1
        except Exception as e:
            # Check if it's an intentional snippet (e.g. ellipses or illustrative diff)
            errors.append((fname, str(e), code[:60].replace('\n', ' ')))

print(f"Total Python code blocks tested: {total_blocks}")
print(f"Clean AST parse blocks: {parsed_blocks}")
if errors:
    print(f"Blocks with parse issues ({len(errors)}):")
    for fn, err, snippet in errors:
        print(f"  [{fn}] {err} -> {snippet}...")
else:
    print("[PASS] 100% of all Python code blocks across all deliverables parse cleanly as valid Python!")
