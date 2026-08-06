import re

def modify_table():
    with open('frontend/src/components/modules/sales/AdsTableAstryx.tsx', 'r', encoding='utf-8') as f:
        content = f.read()

    # Import the new files
    import_statement = """import { ManageDecisionsModal } from '@/components/modules/sales/ManageDecisionsModal';
import { useDecisionTags } from '@/hooks/use-decision-tags';
"""
    if "import { ManageDecisionsModal }" not in content:
        content = content.replace("import { cn } from '@/lib/utils';", "import { cn } from '@/lib/utils';\n" + import_statement)

    # Add state for the modal
    state_hook = """  const [isDecisionsModalOpen, setIsDecisionsModalOpen] = useState(false);
  const { tags } = useDecisionTags();
"""
    content = content.replace("  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);", "  const [isPlanMenuOpen, setIsPlanMenuOpen] = useState(false);\n" + state_hook)

    # Modify the button
    btn_target = """<Button onClick={() => {}} label="Decisão" variant="secondary" size="md" style={{ fontWeight: 'normal' }} />"""
    btn_replacement = """<Button onClick={() => setIsDecisionsModalOpen(true)} label="Decisão" variant="secondary" size="md" style={{ fontWeight: 'normal' }} />"""
    content = content.replace(btn_target, btn_replacement)

    # Render the modal inside Card
    modal_render = """      {/* Modal */}
      <ManageDecisionsModal open={isDecisionsModalOpen} onOpenChange={setIsDecisionsModalOpen} />
    </Card>"""
    content = content.replace("    </Card>", modal_render)

    # Modify the decision column to use the dynamic tags
    # Since we can't easily make a custom dropdown without a good UI component,
    # let's just make the Badge look correct using the dynamic tags for now.
    col_target = """    {
      key: 'decision',
      header: 'Decisão',
      width: pixel(110),
      renderCell: item => {
        if (item[IS_GROUP_HEADER] || item.isDailyRow) return null;
        return (
          <Badge
            label={(item.decision as string) || 'Manter'}
            variant={decisionVariant[item.decision as string] ?? 'neutral'}
          />
        );
      },
    },"""
    col_replacement = """    {
      key: 'decision',
      header: 'Decisão',
      width: pixel(110),
      renderCell: item => {
        if (item[IS_GROUP_HEADER] || item.isDailyRow) return null;
        const currentLabel = (item.decision as string) || 'Manter';
        const tagMatch = tags.find(t => t.label.toLowerCase() === currentLabel.toLowerCase());
        const variant = tagMatch ? tagMatch.variant : (decisionVariant[currentLabel] ?? 'neutral');
        return (
          <Badge
            label={tagMatch ? tagMatch.label : currentLabel}
            variant={variant}
          />
        );
      },
    },"""
    content = content.replace(col_target, col_replacement)

    with open('frontend/src/components/modules/sales/AdsTableAstryx.tsx', 'w', encoding='utf-8') as f:
        f.write(content)

modify_table()
