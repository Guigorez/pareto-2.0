import re

with open('src/components/modules/purchases/AddProductDialog.tsx', 'r', encoding='utf-8') as f:
    add_content = f.read()

with open('src/components/modules/purchases/EditProductDialog.tsx', 'r', encoding='utf-8') as f:
    edit_content = f.read()

# 1. Add Astryx imports to EditProductDialog
astryx_imports = """
import { Modal, ModalHeader, ModalContent, ModalTitle, ModalFooter } from "@astryxdesign/core/Modal";
import { Button as AstryxButton } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { RadioList, RadioListItem } from "@astryxdesign/core/RadioList";
import { Divider } from "@astryxdesign/core/Divider";
import { Text } from "@astryxdesign/core/Text";
import { Grid, StackItem, Stack, HStack, VStack } from "@astryxdesign/core/Layout";
import { Card } from "@astryxdesign/core/Card";
import { Collapsible } from "@astryxdesign/core/Collapsible";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { useMediaQuery } from "@/hooks/use-media-query";
"""

if "@astryxdesign/core/Modal" not in edit_content:
    edit_content = edit_content.replace('import { Package, Search, Check } from "lucide-react";', 'import { Package, Search, Check } from "lucide-react";\n' + astryx_imports)

# 2. Add VOLTAGE_OPTIONS and styles
voltage_styles = """
const VOLTAGE_OPTIONS = ["127V", "220V", "BIVOLT"];

const modalContentStyle = {
    padding: 'var(--spacing-0)',
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100%',
};

const formContainerStyle = {
    flex: 1,
    overflowY: 'auto' as const,
    padding: 'var(--spacing-6)',
    paddingTop: 'var(--spacing-6)'
};

const summarySticky = {
    position: 'sticky' as const,
    top: '0',
    alignSelf: 'start',
};

const summaryMobileOrder = {
    order: -1
};

const summaryContent = {
    backgroundColor: 'var(--color-bg-base)',
    padding: 'var(--spacing-4)',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--color-border-base)'
};
"""

if "VOLTAGE_OPTIONS" not in edit_content:
    edit_content = edit_content.replace('export function EditProductDialog', voltage_styles + '\nexport function EditProductDialog')

# 3. Add isMobile
if "const isMobile = useMediaQuery" not in edit_content:
    edit_content = edit_content.replace('const purchaseConfigs = usePurchaseConfigs();', 'const purchaseConfigs = usePurchaseConfigs();\n    const isMobile = useMediaQuery("(max-width: 1024px)");')

# 4. Extract render block from AddProductDialog
match_add = re.search(r'return \(\n\s*<Dialog open=\{open\}(.*?)</Dialog >\n    \);\n}', add_content, re.DOTALL)
if match_add:
    new_render = match_add.group(0)
    
    # We need to adapt it for EditProductDialog
    new_render = new_render.replace('Adicionar Produto ao Contêiner', 'Editar Produto: {item.product_name}')
    new_render = new_render.replace('handleInitialSubmit', 'handleSubmit')
    new_render = new_render.replace('open={open}', 'open={open} onOpenChange={onOpenChange}')
    
    # Remove Smart Distribution dialog from new_render
    new_render = re.sub(r'\{/\* Smart Distribution Dialog \*/\}.*?</AlertDialog>', '', new_render, flags=re.DOTALL)
    
    # Replace render block in EditProductDialog
    edit_content = re.sub(r'return \(\n\s*<Dialog open=\{open\} onOpenChange=\{onOpenChange\}>(.*?)</Dialog>\n    \);\n}', new_render, edit_content, flags=re.DOTALL)
    
    with open('src/components/modules/purchases/EditProductDialog.tsx', 'w', encoding='utf-8') as f:
        f.write(edit_content)
    print("Successfully updated EditProductDialog.tsx")
else:
    print("Could not find render block in AddProductDialog")
