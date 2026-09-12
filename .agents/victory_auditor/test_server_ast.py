import ast

with open('docs/estudos/pareto_mcp_viability/04_verdict_governance_and_adoption_roadmap.md', encoding='utf-8') as f:
    text = f.read()

idx = text.find('backend/app/mcp/server.py')
# Find the next python code block
tag = "```python"
p1 = text.find(tag, idx)
p2 = text.find("```", p1 + len(tag))

code = text[p1 + len(tag):p2].strip()

print("Code starts with:\n", code[:100])
print("\nCode ends with:\n", code[-100:])

tree = ast.parse(code)
print("\n[PASS] AST parse successful! server.py in doc 04 is 100% valid Python syntax!")
