import os
import sys
import re
import json

sys.stdout.reconfigure(encoding='utf-8')

deliverables_dir = r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\docs\estudos\pareto_mcp_viability'
doc1_path = os.path.join(deliverables_dir, '01_pareto_diagnosis_and_mcp_mapping.md')
doc2_path = os.path.join(deliverables_dir, '02_technical_deep_dive_core_use_cases.md')
doc3_path = os.path.join(deliverables_dir, '03_tradeoff_matrix_and_alternatives.md')
doc4_path = os.path.join(deliverables_dir, '04_verdict_governance_and_adoption_roadmap.md')
doc_readme = os.path.join(deliverables_dir, 'README.md')

all_docs = [doc1_path, doc2_path, doc3_path, doc4_path, doc_readme]

print("=" * 80)
print("FORENSIC AUDIT SUITE - PARETO MCP VIABILITY DELIVERABLES")
print("=" * 80)

# Check 1: JSON Schema definitions in Deliverable 01 & 02
print("\n--- AUDIT STEP 1: JSON SCHEMA SIGNATURES (AC3) ---")
all_schemas = []
for p in all_docs:
    fname = os.path.basename(p)
    with open(p, encoding='utf-8') as f:
        content = f.read()
    matches = re.findall(r'"title":\s*"([^"]+)"', content)
    for m in matches:
        all_schemas.append((fname, m))

print(f"Total JSON Schemas found across deliverables: {len(all_schemas)}")
for fname, title in all_schemas:
    print(f"  [{fname}] {title}")

# Check 2: Five Pillars Evaluation in Deliverable 03 (AC4)
print("\n--- AUDIT STEP 2: FIVE PILLARS TRADEOFF MATRIX (AC4) ---")
with open(doc3_path, encoding='utf-8') as f:
    text3 = f.read()

pillars = [
    "Segurança",
    "Desacoplamento",
    "Custo",
    "Latência",
    "Maturidade"
]
for pil in pillars:
    found = pil.lower() in text3.lower()
    print(f"  Pillar '{pil}': {'FOUND' if found else 'MISSING'}")

approaches = [
    "Servidor MCP",
    "Function Calling",
    "Background Workers"
]
for app in approaches:
    found = app.lower() in text3.lower()
    print(f"  Approach '{app}': {'FOUND' if found else 'MISSING'}")

# Check 3: Three-Tier Verdict in Deliverable 04 & README (AC5)
print("\n--- AUDIT STEP 3: THREE-TIER VERDICT CATEGORIZATION (AC5) ---")
with open(doc4_path, encoding='utf-8') as f:
    text4 = f.read()

tiers = [
    "Altamente Recomendado",
    "Opcional",
    "Contraindicado"
]
for tier in tiers:
    found = tier.lower() in text4.lower()
    print(f"  Tier '{tier}': {'FOUND' if found else 'MISSING'}")

# Check 4: Deep Dive Core Use Cases (R2)
print("\n--- AUDIT STEP 4: CORE USE CASES DEEP DIVE (R2) ---")
with open(doc2_path, encoding='utf-8') as f:
    text2 = f.read()

use_cases = [
    ("Human-in-the-loop Price Alteration", ["Human-in-the-loop", "PriceProposalPayload", "PriceApprovalPayload", "Circuit Breaker"]),
    ("Spreadsheet Consolidation vs LLM", ["openpyxl", "Pandas", "CBM", "Zero-Math"]),
    ("Cross-Module Orchestration", ["Transactional Outbox", "OperationalCase", "DecisionInvalidator", "provider-agnostic"])
]
for name, kws in use_cases:
    all_present = all(kw.lower() in text2.lower() for kw in kws)
    print(f"  Use Case '{name}': {'ALL KEYWORDS FOUND' if all_present else 'INCOMPLETE'}")
    for kw in kws:
        print(f"    - '{kw}': {'YES' if kw.lower() in text2.lower() else 'NO'}")

# Check 5: Codebase Grounding Verification
print("\n--- AUDIT STEP 5: DETAILED BACKEND PATH AUDIT ---")
backend_root = r'c:\Users\MatheusSampaio\Documents\Pareto 2.0\backend'
all_files = set()
for root, dirs, fnames in os.walk(backend_root):
    for fn in fnames:
        rel = os.path.relpath(os.path.join(root, fn), r'c:\Users\MatheusSampaio\Documents\Pareto 2.0').replace('\\', '/')
        all_files.add(rel)

print(f"Indexed {len(all_files)} backend files in repository.")

# Find all paths mentioned in docs
found_paths = set()
for p in all_docs:
    with open(p, encoding='utf-8') as f:
        c = f.read()
    for m in re.finditer(r'backend/app/[a-zA-Z0-9_\-/\.]+\.py', c):
        found_paths.add(m.group(0))

print(f"Total backend/app/*.py citations: {len(found_paths)}")
missing_files = []
for fp in sorted(found_paths):
    if fp in all_files:
        print(f"  [OK] {fp}")
    else:
        # Check if it's the proposed server.py
        if fp == 'backend/app/mcp/server.py':
            print(f"  [PROPOSED ARCHITECTURE SPEC] {fp}")
        else:
            print(f"  [MISSING!] {fp}")
            missing_files.append(fp)

print(f"\nFinal Summary of Missing Real Files: {len(missing_files)}")
