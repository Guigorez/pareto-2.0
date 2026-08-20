import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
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

const getBadgeStyles = (variant: string) => {
  switch (variant) {
    case 'green': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'blue': return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'purple': return 'bg-purple-100 text-purple-800 border-purple-200';
    case 'red': return 'bg-red-100 text-red-800 border-red-200';
    case 'neutral': default: return 'bg-slate-100 text-slate-800 border-slate-200';
  }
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
      <DialogContent className="p-6 w-full max-w-md">
        <DialogHeader>
          <DialogTitle className="text-[18px] font-semibold text-slate-900">
            Gerenciar Tags (Decisões)
          </DialogTitle>
          <DialogDescription className="hidden" />
        </DialogHeader>

        <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto">
          {tags.map((tag) => (
            <div key={tag.id} className="flex flex-row items-center gap-2 p-2 border border-slate-200 rounded-md">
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
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${getBadgeStyles(tag.variant)}`}>
                      {tag.label}
                    </span>
                  </div>
                  <Button onClick={() => startEdit(tag)} variant="ghost" size="icon" className="h-8 w-8">
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button onClick={() => removeTag(tag.id)} variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:text-red-600 hover:bg-red-50">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="border-t border-slate-200 pt-4 mt-2">
          <h3 className="text-sm font-semibold text-slate-700 mb-2">Nova Tag</h3>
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
              <Button onClick={handleAdd} disabled={!newLabel.trim()}>
                Adicionar
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
