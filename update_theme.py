import re

with open("frontend/src/components/modules/finance/CreatePostingSheet.tsx", "r", encoding="utf-8") as f:
    content = f.read()

replacements = [
    # Dialog content
    (r'bg-\[\#222222\]', r'bg-white dark:bg-[#222222]'),
    (r'text-gray-200', r'text-gray-700 dark:text-gray-200'),
    (r'border-\[\#333\]', r'border-gray-200 dark:border-[#333]'),
    (r'border-\[\#444\]', r'border-gray-300 dark:border-[#444]'),
    (r'border-\[\#555\]', r'border-gray-400 dark:border-[#555]'),
    (r'text-white', r'text-black dark:text-white'),
    (r'text-gray-300', r'text-gray-600 dark:text-gray-300'),
    (r'text-gray-400', r'text-gray-500 dark:text-gray-400'),
    (r'text-gray-500', r'text-gray-400 dark:text-gray-500'),
    (r'placeholder-gray-500', r'placeholder-gray-400 dark:placeholder-gray-500'),
    (r'bg-\[\#2a2a2a\]', r'bg-gray-50 dark:bg-[#2a2a2a]'),
    (r'bg-\[\#1a1a1a\]', r'bg-black dark:bg-[#1a1a1a]'),
    (r'bg-white text-black', r'bg-black text-white dark:bg-white dark:text-black'), # Submit button
    (r'hover:text-white', r'hover:text-black dark:hover:text-white'),
    (r'group-hover:text-white', r'group-hover:text-black dark:group-hover:text-white'),
    (r'\[color-scheme:dark\]', r'dark:[color-scheme:dark]'),
]

for old, new in replacements:
    content = re.sub(old, new, content)

# A few specific fixes:
# the "hover:text-black dark:hover:text-white" could have replaced "hover:text-black dark:text-white" accidentally.

with open("frontend/src/components/modules/finance/CreatePostingSheet.tsx", "w", encoding="utf-8") as f:
    f.write(content)
