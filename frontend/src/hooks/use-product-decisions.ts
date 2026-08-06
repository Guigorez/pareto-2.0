import { useState, useEffect } from 'react';

export function useProductDecisions() {
  const [decisions, setDecisions] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const saved = localStorage.getItem('pareto_product_decisions');
    if (saved) {
      try {
        setDecisions(JSON.parse(saved));
      } catch (e) {
        setDecisions({});
      }
    }
  }, []);

  const setProductDecision = (productId: string, tagLabel: string | null) => {
    setDecisions(prev => {
      const next = { ...prev, [productId]: tagLabel };
      if (tagLabel === null) {
        delete next[productId];
      }
      localStorage.setItem('pareto_product_decisions', JSON.stringify(next));
      return next;
    });
  };

  return {
    decisions,
    setProductDecision,
  };
}
