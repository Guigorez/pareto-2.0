import os
import re

def process_file(filepath):
    if not os.path.exists(filepath):
        print(f"File not found: {filepath}")
        return

    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    # Create backup
    with open(filepath + '.bak', 'w', encoding='utf-8') as f:
        f.write(content)

    new_content = content

    # 1. Update Layout Backgrounds and Text
    new_content = re.sub(r'bg-white dark:bg-\[#[0-9a-fA-F]+\]', 'bg-background', new_content)
    new_content = re.sub(r'bg-slate-50 dark:bg-\[#[0-9a-fA-F]+\]/?\d*', 'bg-card', new_content)
    new_content = re.sub(r'bg-slate-100 dark:bg-white/\[\d+\.?\d*\]', 'bg-muted', new_content)
    
    # 2. Update Borders to Shadows (Vercel Style)
    new_content = re.sub(r'border border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'shadow-border border-none', new_content)
    new_content = re.sub(r'border-b border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'border-b border-border', new_content)
    new_content = re.sub(r'border-r border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'border-r border-border', new_content)
    new_content = re.sub(r'border-l border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'border-l border-border', new_content)
    new_content = re.sub(r'border-t border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'border-t border-border', new_content)
    new_content = re.sub(r'border-slate-200 dark:border-white/\[\d+\.?\d*\]', 'border-border', new_content)
    
    # 3. Text Colors
    new_content = re.sub(r'text-slate-900 dark:text-\[#[0-9a-fA-F]+\]', 'text-foreground', new_content)
    new_content = re.sub(r'text-slate-800 dark:text-white/\d+', 'text-foreground', new_content)
    new_content = re.sub(r'text-slate-700 dark:text-white/\d+', 'text-secondary-foreground', new_content)
    new_content = re.sub(r'text-slate-600 dark:text-white/\d+', 'text-muted-foreground', new_content)
    new_content = re.sub(r'text-slate-500 dark:text-white/\d+', 'text-muted-foreground', new_content)
    new_content = re.sub(r'text-slate-400 dark:text-white/\d+', 'text-muted-foreground', new_content)
    new_content = re.sub(r'text-slate-900', 'text-foreground', new_content)
    new_content = re.sub(r'text-slate-800', 'text-foreground', new_content)
    new_content = re.sub(r'text-slate-700', 'text-secondary-foreground', new_content)
    new_content = re.sub(r'text-slate-600', 'text-muted-foreground', new_content)
    new_content = re.sub(r'text-slate-500', 'text-muted-foreground', new_content)
    new_content = re.sub(r'text-slate-400', 'text-muted-foreground', new_content)
    
    # 4. Standardize Shadows
    new_content = re.sub(r'\bshadow-sm\b', 'shadow-vercel', new_content)
    new_content = re.sub(r'\bshadow-md\b', 'shadow-vercel', new_content)
    new_content = re.sub(r'\bshadow-lg\b', 'shadow-vercel', new_content)
    new_content = re.sub(r'\bshadow-xl\b', 'shadow-vercel', new_content)
    
    # 5. Fix remaining generic bg-white that aren't specific to dark mode strings
    new_content = re.sub(r'\bbg-white\b(?!\s*dark:)', 'bg-background', new_content)
    
    if new_content != content:
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f"Updated {filepath}")
    else:
        print(f"No changes needed for {filepath}")

files_to_update = [
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\app\vendas\page.tsx",
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\app\vendas\painel-produto\page.tsx",
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\app\home\page.tsx",
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\components\layout\Sidebar.tsx",
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\components\layout\Header.tsx",
    r"c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\components\layout\MainLayoutWrapper.tsx"
]

for file in files_to_update:
    process_file(file)
