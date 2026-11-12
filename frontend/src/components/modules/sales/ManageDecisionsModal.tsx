import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { TagBadge } from '@/components/ui/tag-badge';
import { Trash2, Edit2, Check, X } from 'lucide-react';
import { useDecisionTags, DecisionTag } from '@/hooks/use-decision-tags';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const VARIANT_OPTIONS = [
  { value: 'green', label: 'Verde' },
  { value: 'blue', label: 'Azul' },
  { value: 'purple', label: 'Índigo' },
  { value: 'red', label: 'Vermelho' },
  { value: 'neutral', label: 'Neutro' },
];

const DECISION_TAG_COLORS: Record<DecisionTag['variant'], string | null> = {
  green: '#10b981',
  blue: '#3b82f6',
  purple: '#6366f1',
  red: '#f43f5e',
  neutral: null,
};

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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-6 w-full max-w-md bg-white dark:bg-[#131316] border-zinc-200/80 dark:border-zinc-800/80">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-foreground">
            Gerenciar Tags de Ação
          </DialogTitle>
          <DialogDescription className="hidden" />
        </DialogHeader>

        <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto">
          {tags.map((tag) => (
            <div key={tag.id} className="flex flex-row items-center gap-2 p-2 bg-zinc-50/50 dark:bg-[#18181b] border border-zinc-200/80 dark:border-zinc-800/80 rounded-lg">
              {editingId === tag.id ? (
                <>
                  <Input
                    value={editLabel}
                    onChange={(e) => setEditLabel(e.target.value)}
                    className="flex-1 h-8"
                  />
                  <Select value={editVariant} onValueChange={(val) => setEditVariant(val as any)}>
                    <SelectTrigger className="w-[110px] h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VARIANT_OPTIONS.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button onClick={saveEdit} variant="ghost" size="icon" className="h-8 w-8">
                    <Check className="w-3.5 h-3.5" />
                  </Button>
                  <Button onClick={() => setEditingId(null)} variant="ghost" size="icon" className="h-8 w-8">
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex-1">
                    <TagBadge color={DECISION_TAG_COLORS[tag.variant]} className="text-xs">
                      {tag.label}
                    </TagBadge>
                  </div>
                  <Button onClick={() => startEdit(tag)} variant="ghost" size="icon" className="h-8 w-8">
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button onClick={() => removeTag(tag.id)} variant="ghost" size="icon" className="h-8 w-8 text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-500/10">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4 mt-2">
          <h3 className="text-sm font-semibold text-foreground mb-2">Nova Tag</h3>
          <div className="flex flex-col gap-2">
            <Input
              placeholder="Nome da tag"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full"
            />
            <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
              <Select value={newVariant} onValueChange={(val) => setNewVariant(val as any)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {VARIANT_OPTIONS.map(opt => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" onClick={handleAdd} disabled={!newLabel.trim()}>
                Adicionar
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
