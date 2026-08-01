import re
import os

with open(r'c:\Users\clara\OneDrive\Documentos\pareto\screen.html', 'r', encoding='utf-8') as f:
    html = f.read()

# Extract body contents
body_match = re.search(r'<body[^>]*>(.*?)</body>', html, re.DOTALL | re.IGNORECASE)
if body_match:
    body_content = body_match.group(1)
else:
    body_content = html

# Extract styles
style_match = re.search(r'<style[^>]*>(.*?)</style>', html, re.DOTALL | re.IGNORECASE)
styles = style_match.group(1) if style_match else ''

# Replace class= with className=
jsx = body_content.replace('class=', 'className=')
# Fix self closing tags
jsx = re.sub(r'<(input|img|br|hr)([^>]*)(?<!/)>', r'<\1\2 />', jsx)
# Replace HTML comments
jsx = re.sub(r'<!--(.*?)-->', r'{/* \1 */}', jsx, flags=re.DOTALL)
# Remove script tags in body
jsx = re.sub(r'<script.*?</script>', '', jsx, flags=re.DOTALL)

react_code = f"""\"use client\";
import React, {{ useEffect }} from "react";
import Script from "next/script";

export default function VisualPadrao() {{
  useEffect(() => {{
    // Initialization logic if necessary
  }}, []);

  return (
    <div className="flex h-screen overflow-hidden text-slate-700 bg-[#f9f9f9] gap-6 w-full">
      <style dangerouslySetInnerHTML={{{{ __html: `{styles}` }}}} />
      <Script src="https://cdn.tailwindcss.com?plugins=forms,container-queries" strategy="beforeInteractive" />
      <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet" />
      {{/* Body Content */}}
      {jsx}
    </div>
  );
}}
"""

out_path = r'c:\Users\clara\OneDrive\Documentos\pareto\frontend\src\app\visual-padrao\page.tsx'
os.makedirs(os.path.dirname(out_path), exist_ok=True)
with open(out_path, 'w', encoding='utf-8') as f:
    f.write(react_code)
print('Conversion done.')
