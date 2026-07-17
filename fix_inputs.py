import re

file_path = r'frontend/src/components/modules/finance/CreatePostingSheet.tsx'

with open(file_path, 'r', encoding='utf-8') as f:
    content = f.read()

# Add XCircle import
content = content.replace("    Smartphone\n} from \"lucide-react\";", "    Smartphone,\n    XCircle\n} from \"lucide-react\";")

# Input pattern
def replace_input(name, placeholder, type_, extra_props=""):
    return rf'''<Controller
                                        name="{name}"
                                        control={{form.control}}
                                        render={{({{ field, fieldState: {{ error }} }}) => (
                                            <div className="relative flex flex-col">
                                                <div className="relative">
                                                    <input {{...field}} {extra_props} type="{type_}" placeholder="{placeholder}" className={{cn("bg-transparent border rounded-md px-3 py-1 text-sm text-black dark:text-white placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-0 transition-colors w-full h-8 dark:[color-scheme:dark]", error ? "border-red-600 dark:border-red-500 pr-8 rounded-b-none" : "border-gray-300 dark:border-[#444] focus:border-gray-400 hover:border-gray-400")}} />
                                                    {{error && <XCircle className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-[#c81e1e] dark:text-red-500" />}}
                                                </div>
                                                {{error && <div className="bg-[#fde8e8] dark:bg-red-900/20 text-[#c81e1e] dark:text-red-400 text-xs px-3 py-1 rounded-b-md">{{error.message}}</div>}}
                                            </div>
                                        )}}
                                    />'''

# 1. title
old_title = r'''<Controller\s+name="title"\s+control=\{form\.control\}\s+render=\{.*?\}\s+/>'''
new_title = replace_input('title', 'Ex: Conta de Luz', 'text')
content = re.sub(old_title, new_title, content, flags=re.DOTALL)

# 2. beneficiary
old_beneficiary = r'''<Controller\s+name="beneficiary"\s+control=\{form\.control\}\s+render=\{.*?\}\s+/>'''
new_beneficiary = replace_input('beneficiary', 'Nome do favorecido ou cliente', 'text')
content = re.sub(old_beneficiary, new_beneficiary, content, flags=re.DOTALL)

# 3. due_date
old_due_date = r'''<Controller\s+name="due_date"\s+control=\{form\.control\}\s+render=\{.*?\}\s+/>'''
new_due_date = replace_input('due_date', '', 'date')
content = re.sub(old_due_date, new_due_date, content, flags=re.DOTALL)

# 4. amount
old_amount = r'''<Controller\s+name="amount"\s+control=\{form\.control\}\s+render=\{.*?\}\s+/>'''
new_amount = replace_input('amount', 'R$ 1000,00', 'tel', 'onChange={(e) => handleAmountChange(e.target.value, field.onChange)}')
content = re.sub(old_amount, new_amount, content, flags=re.DOTALL)

with open(file_path, 'w', encoding='utf-8') as f:
    f.write(content)
