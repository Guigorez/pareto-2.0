import { useState, useEffect } from 'react';

export interface DecisionTag {
  id: string;
  label: string;
  variant: 'green' | 'blue' | 'purple' | 'red' | 'neutral';
}

const DEFAULT_TAGS: DecisionTag[] = [
  { id: 'escalar', label: 'Escalar', variant: 'green' },
  { id: 'aumentar', label: 'Aumentar', variant: 'blue' },
  { id: 'manter', label: 'Manter', variant: 'purple' },
  { id: 'reduzir', label: 'Reduzir', variant: 'red' },
  { id: 'pausar', label: 'Pausar', variant: 'neutral' },
];

export function useDecisionTags() {
  const [tags, setTags] = useState<DecisionTag[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('pareto_decision_tags');
    if (saved) {
      try {
        setTags(JSON.parse(saved));
      } catch (e) {
        setTags(DEFAULT_TAGS);
      }
    } else {
      setTags(DEFAULT_TAGS);
    }
  }, []);

  const saveTags = (newTags: DecisionTag[]) => {
    setTags(newTags);
    localStorage.setItem('pareto_decision_tags', JSON.stringify(newTags));
  };

  const addTag = (tag: Omit<DecisionTag, 'id'>) => {
    const newTag = { ...tag, id: Date.now().toString() };
    saveTags([...tags, newTag]);
  };

  const updateTag = (id: string, updates: Partial<DecisionTag>) => {
    saveTags(tags.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  const removeTag = (id: string) => {
    saveTags(tags.filter(t => t.id !== id));
  };

  return {
    tags,
    addTag,
    updateTag,
    removeTag,
  };
}
