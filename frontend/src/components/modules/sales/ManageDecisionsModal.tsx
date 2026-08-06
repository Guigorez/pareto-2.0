import { useState } from 'react';
import { Dialog } from '@astryxdesign/core/Dialog';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Layout';
import { Badge } from '@astryxdesign/core/Badge';
import { Trash2, Edit2, Check, X } from 'lucide-react';
import { useDecisionTags, DecisionTag } from '@/hooks/use-decision-tags';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const VARIANT_OPTIONS = [
  { value: 'green', label: 'Verde' },
  { value: 'blue', label: 'Azul' },
  { value: 'purple', label: 'Roxo' },
  { value: 'red', label: 'Vermelho' },
  { value: 'neutral', label: 'Neutro' },
];

export function ManageDecisionsModal({ open, onOpenChange }: Props) {
  const { tags, addTag, updateTag, removeTag } = useDecisionTags();
  
  const [newLabel, setNewLabel] = useState('');
  const [newVariant, setNewVariant] = useState<DecisionTag['variant']>('neutral');
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editVariant, setEditVariant] = useState<DecisionTag['variant']>('neutral');

  const handleAdd = () => {
    if (!newLabel.trim()) return;
    addTag({ label: newLabel.trim(), variant: newVariant });
    setNewLabel('');
    setNewVariant('neutral');
  };

  const startEdit = (tag: DecisionTag) => {
    setEditingId(tag.id);
    setEditLabel(tag.label);
    setEditVariant(tag.variant);
  };

  const saveEdit = () => {
    if (!editingId || !editLabel.trim()) return;
    updateTag(editingId, { label: editLabel.trim(), variant: editVariant });
    setEditingId(null);
  };

  return (
    <Dialog isOpen={open} onOpenChange={onOpenChange}>
      <VStack gap={4} style={{ padding: '24px', width: '100%' }}>
        <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#0f172a' }}>
          Gerenciar Tags (Decisões)
        </h2>

        <VStack gap={2} style={{ maxHeight: '300px', overflowY: 'auto' }}>
          {tags.map((tag) => (
            <HStack key={tag.id} gap={2} vAlign="center" style={{ padding: '8px', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
              {editingId === tag.id ? (
                <>
                  <TextInput
                    label=""
                    value={editLabel}
                    onChange={setEditLabel}
                    style={{ flex: 1 }}
                  />
                  <Selector
                    label=""
                    value={editVariant}
                    onChange={(val) => setEditVariant(val as any)}
                    options={VARIANT_OPTIONS}
                  />
                  <Button label="Salvar" isIconOnly icon={<Check style={{width: 14}}/>} onClick={saveEdit} variant="ghost" size="sm" />
                  <Button label="Cancelar" isIconOnly icon={<X style={{width: 14}}/>} onClick={() => setEditingId(null)} variant="ghost" size="sm" />
                </>
              ) : (
                <>
                  <div style={{ flex: 1 }}>
                    <Badge label={tag.label} variant={tag.variant} />
                  </div>
                  <Button label="Editar" isIconOnly icon={<Edit2 style={{width: 14}}/>} onClick={() => startEdit(tag)} variant="ghost" size="sm" />
                  <Button label="Excluir" isIconOnly icon={<Trash2 style={{width: 14}}/>} onClick={() => removeTag(tag.id)} variant="ghost" size="sm" style={{ color: '#ef4444' }} />
                </>
              )}
            </HStack>
          ))}
        </VStack>

        <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '16px', marginTop: '8px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>Nova Tag</h3>
          <VStack gap={2}>
            <TextInput
              label=""
              placeholder="Nome da tag"
              value={newLabel}
              onChange={setNewLabel}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '8px', alignItems: 'center' }}>
              <Selector
                label=""
                value={newVariant}
                onChange={(val) => setNewVariant(val as any)}
                options={VARIANT_OPTIONS}
              />
              <Button label="Adicionar" onClick={handleAdd} isDisabled={!newLabel.trim()} />
            </div>
          </VStack>
        </div>
      </VStack>
    </Dialog>
  );
}
